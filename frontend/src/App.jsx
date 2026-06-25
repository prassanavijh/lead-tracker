import { useState, useEffect } from 'react';
import axios from 'axios';
import Settings from './Settings';

const API_BASE = '/api/leads';

const LEAD_TYPES = ['Residential', 'Commercial', 'Industrial'];
const STATUSES = ['New', 'Contacted', 'FollowUpPending', 'MeetingScheduled', 'ProposalSent', 'Negotiation', 'Converted', 'ClosedWon', 'ClosedLost', 'NotInterested'];

function App() {
  const [currentView, setCurrentView] = useState('leads');
  const [leads, setLeads] = useState([]);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [showModal, setShowModal] = useState(false);
  const [editingLead, setEditingLead] = useState(null);
  const [emailConfigured, setEmailConfigured] = useState(false);
  const [formData, setFormData] = useState({
    leadName: '',
    companyName: '',
    contactPerson: '',
    contactNumber: '',
    address: '',
    pincode: '',
    leadType: 'Residential',
    salespersonName: '',
    salespersonEmail: '',
    status: 'New',
    remarks: '',
  });

  useEffect(() => {
    fetchLeads();
    fetchEmailStatus();
  }, [search, statusFilter]);

  const fetchEmailStatus = async () => {
    try {
      const response = await axios.get('/api/email-settings');
      setEmailConfigured(response.data.configured);
    } catch (error) {
      console.error('Error fetching email status:', error);
    }
  };

  const fetchLeads = async () => {
    try {
      const params = {};
      if (search) params.search = search;
      if (statusFilter) params.status = statusFilter;
      const response = await axios.get(API_BASE, { params });
      setLeads(response.data);
    } catch (error) {
      console.error('Error fetching leads:', error);
    }
  };

  const handleInputChange = (e) => {
    const { name, value } = e.target;
    setFormData({ ...formData, [name]: value });
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    try {
      if (editingLead) {
        await axios.put(`${API_BASE}/${editingLead.id}`, formData);
      } else {
        await axios.post(API_BASE, formData);
      }
      setShowModal(false);
      setEditingLead(null);
      setFormData({
        leadName: '',
        companyName: '',
        contactPerson: '',
        contactNumber: '',
        address: '',
        pincode: '',
        leadType: 'Residential',
        salespersonName: '',
        salespersonEmail: '',
        status: 'New',
        remarks: '',
      });
      fetchLeads();
    } catch (error) {
      console.error('Error saving lead:', error);
    }
  };

  const handleEdit = (lead) => {
    setEditingLead(lead);
    setFormData({
      leadName: lead.leadName,
      companyName: lead.companyName || '',
      contactPerson: lead.contactPerson || '',
      contactNumber: lead.contactNumber || '',
      address: lead.address || '',
      pincode: lead.pincode || '',
      leadType: lead.leadType,
      salespersonName: lead.salespersonName,
      salespersonEmail: lead.salespersonEmail,
      status: lead.status,
      remarks: lead.remarks || '',
    });
    setShowModal(true);
  };

  const handleDelete = async (id) => {
    if (window.confirm('Are you sure you want to delete this lead?')) {
      try {
        await axios.delete(`${API_BASE}/${id}`);
        fetchLeads();
      } catch (error) {
        console.error('Error deleting lead:', error);
      }
    }
  };

  const handleImport = async (e) => {
    const file = e.target.files[0];
    if (!file) return;

    const formData = new FormData();
    formData.append('file', file);

    try {
      await axios.post(`${API_BASE}/import`, formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      fetchLeads();
      e.target.value = '';
    } catch (error) {
      console.error('Error importing leads:', error);
    }
  };

  const handleExport = async () => {
    try {
      const params = {};
      if (search) params.search = search;
      if (statusFilter) params.status = statusFilter;
      const response = await axios.get(`${API_BASE}/export`, {
        params,
        responseType: 'blob',
      });
      const url = window.URL.createObjectURL(new Blob([response.data]));
      const link = document.createElement('a');
      link.href = url;
      link.setAttribute('download', 'leads.xlsx');
      document.body.appendChild(link);
      link.click();
      link.remove();
    } catch (error) {
      console.error('Error exporting leads:', error);
    }
  };

  const closeModal = () => {
    setShowModal(false);
    setEditingLead(null);
    setFormData({
      leadName: '',
      companyName: '',
      contactPerson: '',
      contactNumber: '',
      address: '',
      pincode: '',
      leadType: 'Residential',
      salespersonName: '',
      salespersonEmail: '',
      status: 'New',
      remarks: '',
    });
  };

  if (currentView === 'settings') {
    return <Settings onBack={() => setCurrentView('leads')} />;
  }

  return (
    <div className="container">
      <div className="header">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <h1>Lead Tracker</h1>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <span style={{ fontSize: '14px', color: emailConfigured ? '#28a745' : '#dc3545', fontWeight: '600' }}>
              {emailConfigured ? 'Email Configured ✅' : 'Email Not Configured ❌'}
            </span>
            <button className="btn-secondary" onClick={() => setCurrentView('settings')}>
              Settings
            </button>
          </div>
        </div>
      </div>

      <div className="controls">
        <input
          type="text"
          placeholder="Search leads..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
          <option value="">All Statuses</option>
          {STATUSES.map((status) => (
            <option key={status} value={status}>
              {status}
            </option>
          ))}
        </select>
        <button className="btn-primary" onClick={() => setShowModal(true)}>
          Add Lead
        </button>
        <label className="btn-success">
          Import Excel
          <input type="file" accept=".xlsx,.xls" className="file-input" onChange={handleImport} />
        </label>
        <button className="btn-secondary" onClick={handleExport}>
          Export Excel
        </button>
      </div>

      <div className="table-container">
        <table>
          <thead>
            <tr>
              <th>Lead Name</th>
              <th>Company Name</th>
              <th>Contact Person</th>
              <th>Contact Number</th>
              <th>Address</th>
              <th>Pincode</th>
              <th>Lead Type</th>
              <th>Salesperson Name</th>
              <th>Salesperson Email</th>
              <th>Status</th>
              <th>Remarks</th>
              <th>Created Date</th>
              <th>Reminders</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            {leads.map((lead) => (
              <tr key={lead.id}>
                <td>{lead.leadName}</td>
                <td>{lead.companyName || '-'}</td>
                <td>{lead.contactPerson || '-'}</td>
                <td>{lead.contactNumber || '-'}</td>
                <td>{lead.address || '-'}</td>
                <td>{lead.pincode || '-'}</td>
                <td>{lead.leadType}</td>
                <td>{lead.salespersonName}</td>
                <td>{lead.salespersonEmail}</td>
                <td>{lead.status}</td>
                <td>{lead.remarks || '-'}</td>
                <td>{new Date(lead.createdDate).toLocaleDateString()}</td>
                <td>
                  <div className="reminders">
                    {lead.reminders && lead.reminders.length > 0 ? (
                      lead.reminders.map((reminder) => (
                        <div key={reminder.id} className="reminders">
                          <input
                            type="checkbox"
                            className="reminder-checkbox"
                            checked={reminder.status === 'Sent'}
                            readOnly
                          />
                          <span
                            className={`reminder-label ${
                              reminder.status === 'Sent'
                                ? 'reminder-sent'
                                : reminder.status === 'Pending'
                                ? 'reminder-pending'
                                : 'reminder-failed'
                            }`}
                          >
                            R{reminder.reminderNumber}
                          </span>
                        </div>
                      ))
                    ) : (
                      <span className="reminder-label">No reminders</span>
                    )}
                  </div>
                </td>
                <td className="actions">
                  <button className="btn-primary" onClick={() => handleEdit(lead)}>
                    Edit
                  </button>
                  <button className="btn-danger" onClick={() => handleDelete(lead.id)}>
                    Delete
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {showModal && (
        <div className="modal-overlay" onClick={closeModal}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <h2>{editingLead ? 'Edit Lead' : 'Add Lead'}</h2>
            <form onSubmit={handleSubmit}>
              <div className="form-group">
                <label>Lead Name *</label>
                <input
                  type="text"
                  name="leadName"
                  value={formData.leadName}
                  onChange={handleInputChange}
                  required
                />
              </div>
              <div className="form-group">
                <label>Company Name</label>
                <input
                  type="text"
                  name="companyName"
                  value={formData.companyName}
                  onChange={handleInputChange}
                />
              </div>
              <div className="form-group">
                <label>Contact Person</label>
                <input
                  type="text"
                  name="contactPerson"
                  value={formData.contactPerson}
                  onChange={handleInputChange}
                />
              </div>
              <div className="form-group">
                <label>Contact Number</label>
                <input
                  type="text"
                  name="contactNumber"
                  value={formData.contactNumber}
                  onChange={handleInputChange}
                />
              </div>
              <div className="form-group">
                <label>Address</label>
                <input
                  type="text"
                  name="address"
                  value={formData.address}
                  onChange={handleInputChange}
                />
              </div>
              <div className="form-group">
                <label>Pincode</label>
                <input
                  type="text"
                  name="pincode"
                  value={formData.pincode}
                  onChange={handleInputChange}
                />
              </div>
              <div className="form-group">
                <label>Lead Type</label>
                <select name="leadType" value={formData.leadType} onChange={handleInputChange}>
                  {LEAD_TYPES.map((type) => (
                    <option key={type} value={type}>
                      {type}
                    </option>
                  ))}
                </select>
              </div>
              <div className="form-group">
                <label>Salesperson Name *</label>
                <input
                  type="text"
                  name="salespersonName"
                  value={formData.salespersonName}
                  onChange={handleInputChange}
                  required
                />
              </div>
              <div className="form-group">
                <label>Salesperson Email *</label>
                <input
                  type="email"
                  name="salespersonEmail"
                  value={formData.salespersonEmail}
                  onChange={handleInputChange}
                  required
                />
              </div>
              <div className="form-group">
                <label>Status</label>
                <select name="status" value={formData.status} onChange={handleInputChange}>
                  {STATUSES.map((status) => (
                    <option key={status} value={status}>
                      {status}
                    </option>
                  ))}
                </select>
              </div>
              <div className="form-group">
                <label>Remarks</label>
                <textarea
                  name="remarks"
                  value={formData.remarks}
                  onChange={handleInputChange}
                />
              </div>
              <div className="modal-buttons">
                <button type="button" className="btn-secondary" onClick={closeModal}>
                  Cancel
                </button>
                <button type="submit" className="btn-primary">
                  {editingLead ? 'Update' : 'Create'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

export default App;
