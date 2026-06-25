require('dotenv').config();
const express = require('express');
const cors = require('cors');
const { PrismaClient } = require('@prisma/client');
const multer = require('multer');
const xlsx = require('xlsx');
const { Queue, Worker } = require('bullmq');
const IORedis = require('ioredis');
const nodemailer = require('nodemailer');
const { encrypt, decrypt } = require('./utils/crypto');

const app = express();
const prisma = new PrismaClient();
const upload = multer({ storage: multer.memoryStorage() });

app.use(cors());
app.use(express.json());
const redis = process.env.REDIS_URL
  ? new IORedis(process.env.REDIS_URL, {
      maxRetriesPerRequest: null,
    })
  : new IORedis({
      host: process.env.REDIS_HOST || "localhost",
      port: parseInt(process.env.REDIS_PORT || "6379"),
      maxRetriesPerRequest: null,
    });
const reminderQueue = new Queue('reminder-queue', { connection: redis });

async function getEmailTransporter() {
  try {
    const emailSettings = await prisma.emailSettings.findFirst();
    if (!emailSettings) {
      return null;
    }

    const decryptedPassword = decrypt(emailSettings.encryptedAppPassword);

    return nodemailer.createTransport({
      service: 'gmail',
      auth: {
        user: emailSettings.gmailEmail,
        pass: decryptedPassword,
      },
    });
  } catch (error) {
    console.error('Error creating email transporter:', error);
    return null;
  }
}

const STOP_REMINDER_STATUSES = ['Converted', 'ClosedWon', 'ClosedLost', 'NotInterested'];

async function scheduleReminders(leadId, leadName, salespersonEmail, status) {
  if (STOP_REMINDER_STATUSES.includes(status)) {
    return;
  }

  const delays = [1, 3, 5];
  const now = new Date();

  for (let i = 0; i < delays.length; i++) {
    const scheduledTime = new Date(now);
    scheduledTime.setDate(scheduledTime.getDate() + delays[i]);

    const reminder = await prisma.reminder.create({
      data: {
        leadId,
        reminderNumber: i + 1,
        scheduledTime,
        status: 'Pending',
      },
    });

    const job = await reminderQueue.add(
      'send-reminder',
      {
        reminderId: reminder.id,
        leadId,
        leadName,
        salespersonEmail,
      },
      {
        delay: delays[i] * 24 * 60 * 60 * 1000,
      }
    );

    await prisma.reminder.update({
      where: { id: reminder.id },
      data: { queueJobId: job.id },
    });
  }
}

async function cancelReminders(leadId) {
  const reminders = await prisma.reminder.findMany({
    where: { leadId, status: 'Pending' },
  });

  for (const reminder of reminders) {
    if (reminder.queueJobId) {
      try {
        const job = await reminderQueue.getJob(reminder.queueJobId);
        if (job) {
          await job.remove();
        }
      } catch (error) {
        console.error('Error removing job:', error);
      }
    }

    await prisma.reminder.update({
      where: { id: reminder.id },
      data: { status: 'Cancelled' },
    });
  }
}

const reminderWorker = new Worker(
  'reminder-queue',
  async (job) => {
    const { reminderId, leadId, leadName, salespersonEmail } = job.data;

    const lead = await prisma.lead.findUnique({ where: { id: leadId } });
    if (!lead || STOP_REMINDER_STATUSES.includes(lead.status)) {
      await prisma.reminder.update({
        where: { id: reminderId },
        data: { status: 'Cancelled' },
      });
      return;
    }

    const transporter = await getEmailTransporter();
    if (!transporter) {
      console.error('Email settings not configured. Skipping reminder email.');
      await prisma.reminder.update({
        where: { id: reminderId },
        data: { status: 'Failed' },
      });
      return;
    }

    const emailSettings = await prisma.emailSettings.findFirst();
    const mailOptions = {
      from: emailSettings.gmailEmail,
      to: salespersonEmail,
      subject: 'Lead Follow-Up Reminder',
      text: `Hello,

Please provide an update on the following lead.

Lead Name: ${leadName}
Current Status: ${lead.status}

Kindly update the lead tracker with the latest progress.

Thank you.`,
    };

    try {
      await transporter.sendMail(mailOptions);
      await prisma.reminder.update({
        where: { id: reminderId },
        data: { status: 'Sent', sentTime: new Date() },
      });
    } catch (error) {
      await prisma.reminder.update({
        where: { id: reminderId },
        data: { status: 'Failed' },
      });
      console.error('Error sending email:', error);
    }
  },
  { connection: redis }
);

reminderWorker.on('completed', (job) => {
  console.log(`Reminder job ${job.id} completed`);
});

reminderWorker.on('failed', (job, err) => {
  console.error(`Reminder job ${job?.id} failed:`, err);
});

app.post('/api/leads', async (req, res) => {
  try {
    const {
      leadName,
      companyName,
      contactPerson,
      contactNumber,
      address,
      pincode,
      leadType,
      salespersonName,
      salespersonEmail,
      status,
      remarks,
    } = req.body;

    const lead = await prisma.lead.create({
      data: {
        leadName,
        companyName,
        contactPerson,
        contactNumber,
        address,
        pincode,
        leadType,
        salespersonName,
        salespersonEmail,
        status,
        remarks,
      },
    });

    await scheduleReminders(lead.id, leadName, salespersonEmail, status);

    res.status(201).json(lead);
  } catch (error) {
    console.error('Error creating lead:', error);
    res.status(500).json({ error: 'Failed to create lead' });
  }
});

app.get('/api/leads', async (req, res) => {
  try {
    const { search, status } = req.query;

    const where = {};
    if (search) {
      where.OR = [
        { leadName: { contains: search, mode: 'insensitive' } },
        { companyName: { contains: search, mode: 'insensitive' } },
        { contactPerson: { contains: search, mode: 'insensitive' } },
        { salespersonName: { contains: search, mode: 'insensitive' } },
      ];
    }
    if (status) {
      where.status = status;
    }

    const leads = await prisma.lead.findMany({
      where,
      include: {
        reminders: {
          orderBy: { reminderNumber: 'asc' },
        },
      },
      orderBy: { createdDate: 'desc' },
    });

    res.json(leads);
  } catch (error) {
    console.error('Error fetching leads:', error);
    res.status(500).json({ error: 'Failed to fetch leads' });
  }
});

app.put('/api/leads/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const {
      leadName,
      companyName,
      contactPerson,
      contactNumber,
      address,
      pincode,
      leadType,
      salespersonName,
      salespersonEmail,
      status,
      remarks,
    } = req.body;

    const existingLead = await prisma.lead.findUnique({ where: { id: parseInt(id) } });
    if (!existingLead) {
      return res.status(404).json({ error: 'Lead not found' });
    }

    const lead = await prisma.lead.update({
      where: { id: parseInt(id) },
      data: {
        leadName,
        companyName,
        contactPerson,
        contactNumber,
        address,
        pincode,
        leadType,
        salespersonName,
        salespersonEmail,
        status,
        remarks,
      },
    });

    if (STOP_REMINDER_STATUSES.includes(status) && !STOP_REMINDER_STATUSES.includes(existingLead.status)) {
      await cancelReminders(lead.id);
    }

    res.json(lead);
  } catch (error) {
    console.error('Error updating lead:', error);
    res.status(500).json({ error: 'Failed to update lead' });
  }
});

app.delete('/api/leads/:id', async (req, res) => {
  try {
    const { id } = req.params;

    await cancelReminders(parseInt(id));

    await prisma.lead.delete({
      where: { id: parseInt(id) },
    });

    res.status(204).send();
  } catch (error) {
    console.error('Error deleting lead:', error);
    res.status(500).json({ error: 'Failed to delete lead' });
  }
});

app.post('/api/leads/import', upload.single('file'), async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ error: 'No file uploaded' });
    }

    const workbook = xlsx.read(req.file.buffer, { type: 'buffer' });
    const sheetName = workbook.SheetNames[0];
    const worksheet = workbook.Sheets[sheetName];
    const data = xlsx.utils.sheet_to_json(worksheet);

    const columnMap = {
      'Lead Name': 'leadName',
      'Company Name': 'companyName',
      'Contact Person': 'contactPerson',
      'Contact Number': 'contactNumber',
      'Address': 'address',
      'Pincode': 'pincode',
      'Lead Type': 'leadType',
      'Salesperson Name': 'salespersonName',
      'Salesperson Email': 'salespersonEmail',
      'Status': 'status',
      'Remarks': 'remarks',
      'Customer Name': 'leadName',
      'Branch': 'companyName',
      'Submitter': 'contactPerson',
      'CSE': 'salespersonName',
      'iCABS Status': 'status',
      'Lead Origin': 'leadType',
      'Regional_Manager': 'remarks',
      'Divisional_Manager': 'remarks',
      'Prospect': 'leadName',
    };

    const leads = [];
    for (const row of data) {
      const leadData = {};
      for (const [key, value] of Object.entries(row)) {
        const mappedKey = columnMap[key];
        if (mappedKey) {
          leadData[mappedKey] = value;
        }
      }

      if (!leadData.leadName || !leadData.salespersonName) {
        continue;
      }

      leadData.leadType = leadData.leadType || 'Residential';
      leadData.status = leadData.status || 'New';
      
      if (!leadData.salespersonEmail) {
        leadData.salespersonEmail = 'no-email@example.com';
      }

      const lead = await prisma.lead.create({
        data: leadData,
      });

      await scheduleReminders(lead.id, lead.leadName, lead.salespersonEmail, lead.status);
      leads.push(lead);
    }

    res.status(201).json(leads);
  } catch (error) {
    console.error('Error importing leads:', error);
    res.status(500).json({ error: 'Failed to import leads' });
  }
});

app.get('/api/leads/export', async (req, res) => {
  try {
    const { search, status } = req.query;

    const where = {};
    if (search) {
      where.OR = [
        { leadName: { contains: search, mode: 'insensitive' } },
        { companyName: { contains: search, mode: 'insensitive' } },
        { contactPerson: { contains: search, mode: 'insensitive' } },
        { salespersonName: { contains: search, mode: 'insensitive' } },
      ];
    }
    if (status) {
      where.status = status;
    }

    const leads = await prisma.lead.findMany({
      where,
      orderBy: { createdDate: 'desc' },
    });

    const exportData = leads.map((lead) => ({
      'Lead Name': lead.leadName,
      'Company Name': lead.companyName || '',
      'Contact Person': lead.contactPerson || '',
      'Contact Number': lead.contactNumber || '',
      'Address': lead.address || '',
      'Pincode': lead.pincode || '',
      'Lead Type': lead.leadType,
      'Salesperson Name': lead.salespersonName,
      'Salesperson Email': lead.salespersonEmail,
      'Status': lead.status,
      'Remarks': lead.remarks || '',
      'Created Date': lead.createdDate.toISOString(),
      'Updated Date': lead.updatedDate.toISOString(),
    }));

    const worksheet = xlsx.utils.json_to_sheet(exportData);
    const workbook = xlsx.utils.book_new();
    xlsx.utils.book_append_sheet(workbook, worksheet, 'Leads');
    const buffer = xlsx.write(workbook, { type: 'buffer', bookType: 'xlsx' });

    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', 'attachment; filename=leads.xlsx');
    res.send(buffer);
  } catch (error) {
    console.error('Error exporting leads:', error);
    res.status(500).json({ error: 'Failed to export leads' });
  }
});

app.get('/api/email-settings', async (req, res) => {
  try {
    const emailSettings = await prisma.emailSettings.findFirst();
    if (!emailSettings) {
      return res.json({ configured: false });
    }

    res.json({
      configured: true,
      gmailEmail: emailSettings.gmailEmail,
    });
  } catch (error) {
    console.error('Error fetching email settings:', error);
    res.status(500).json({ error: 'Failed to fetch email settings' });
  }
});

app.post('/api/email-settings', async (req, res) => {
  try {
    const { gmailEmail, appPassword } = req.body;

    if (!gmailEmail || !appPassword) {
      return res.status(400).json({ error: 'Gmail email and app password are required' });
    }

    const emailRegex = /^[a-zA-Z0-9._%+-]+@gmail\.com$/;
    if (!emailRegex.test(gmailEmail)) {
      return res.status(400).json({ error: 'Invalid Gmail address' });
    }

    const encryptedPassword = encrypt(appPassword);

    const existingSettings = await prisma.emailSettings.findFirst();
    let emailSettings;

    if (existingSettings) {
      emailSettings = await prisma.emailSettings.update({
        where: { id: existingSettings.id },
        data: {
          gmailEmail,
          encryptedAppPassword: encryptedPassword,
        },
      });
    } else {
      emailSettings = await prisma.emailSettings.create({
        data: {
          gmailEmail,
          encryptedAppPassword: encryptedPassword,
        },
      });
    }

    res.json({
      configured: true,
      gmailEmail: emailSettings.gmailEmail,
    });
  } catch (error) {
    console.error('Error saving email settings:', error);
    res.status(500).json({ error: 'Failed to save email settings' });
  }
});

app.post('/api/email-settings/test', async (req, res) => {
  try {
    const { gmailEmail, appPassword } = req.body;

    if (!gmailEmail || !appPassword) {
      return res.status(400).json({ error: 'Gmail email and app password are required' });
    }

    const transporter = nodemailer.createTransport({
      service: 'gmail',
      auth: {
        user: gmailEmail,
        pass: appPassword,
      },
    });

    const mailOptions = {
      from: gmailEmail,
      to: gmailEmail,
      subject: 'Lead Tracker - Test Email',
      text: `This is a test email from Lead Tracker.

If you received this email, your email configuration is working correctly.

Thank you.`,
    };

    await transporter.sendMail(mailOptions);

    res.json({ success: true, message: 'Test email sent successfully' });
  } catch (error) {
    console.error('Error sending test email:', error);
    res.status(500).json({ success: false, error: error.message });
  }
});

const PORT = process.env.PORT || 5000;
app.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`);
});
