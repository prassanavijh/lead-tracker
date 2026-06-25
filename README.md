# Lead Tracker

A simple lead tracking application with automatic follow-up reminders.

## Tech Stack

- **Frontend**: React + Vite
- **Backend**: Node.js + Express
- **Database**: PostgreSQL
- **ORM**: Prisma
- **Queue**: Redis + BullMQ
- **Email**: Nodemailer (Gmail SMTP)

## Prerequisites

- Node.js (v18 or higher)
- PostgreSQL
- Redis

## Setup Instructions

### 1. Database Setup

Create a PostgreSQL database:

```sql
CREATE DATABASE lead_tracker;
```

### 2. Backend Setup

```bash
cd backend
npm install
cp .env.example .env
```

Edit `.env` file with your credentials:

```env
DATABASE_URL="postgresql://username:password@localhost:5432/lead_tracker?schema=public"
REDIS_HOST="localhost"
REDIS_PORT="6379"
GMAIL_EMAIL="your-email@gmail.com"
GMAIL_APP_PASSWORD="your-app-password"
PORT=5000
```

Generate Prisma client and run migrations:

```bash
npx prisma generate
npx prisma migrate dev --name init
```

Start the backend server:

```bash
npm run dev
```

### 3. Frontend Setup

```bash
cd frontend
npm install
npm run dev
```

The frontend will run on `http://localhost:3000`

### 4. Redis Setup

Make sure Redis is running:

```bash
redis-server
```

## Gmail App Password

To use Gmail SMTP, you need to generate an app password:

1. Go to Google Account settings
2. Enable 2-factor authentication
3. Go to Security > App passwords
4. Generate a new app password for "Mail"
5. Use this password in `GMAIL_APP_PASSWORD` environment variable

## Excel Import Format

The Excel file supports multiple column formats. The application will automatically map columns where possible.

**Standard Format:**
- Lead Name (required)
- Company Name
- Contact Person
- Contact Number
- Address
- Pincode
- Lead Type (Residential, Commercial, Industrial)
- Salesperson Name (required)
- Salesperson Email
- Status
- Remarks

**Alternative Format (e.g., Lead Dashboard):**
- Customer Name or Prospect → Lead Name (required)
- Branch → Company Name
- CSE → Salesperson Name (required)
- Submitter → Contact Person
- iCABS Status → Status
- Lead Origin → Lead Type
- Regional_Manager → Remarks
- Divisional_Manager → Remarks

Missing optional columns will be left blank. If Salesperson Email is missing, a placeholder will be used.

## Features

1. **Manual Lead Entry**: Create, edit, delete leads
2. **Excel Import**: Bulk import leads from Excel file
3. **Excel Export**: Export filtered leads to Excel
4. **Automatic Reminders**: Email reminders sent at 1, 3, and 5 days
5. **Search & Filter**: Search by name/company, filter by status
6. **Stop Reminders**: Reminders stop for Converted, ClosedWon, ClosedLost, NotInterested statuses

## API Endpoints

- `POST /api/leads` - Create a lead
- `GET /api/leads` - Get all leads (with search and status filter)
- `PUT /api/leads/:id` - Update a lead
- `DELETE /api/leads/:id` - Delete a lead
- `POST /api/leads/import` - Import leads from Excel
- `GET /api/leads/export` - Export leads to Excel
