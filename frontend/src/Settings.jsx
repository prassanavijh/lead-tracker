import { useState, useEffect } from 'react';
import axios from 'axios';

function Settings({ onBack }) {
  const [emailSettings, setEmailSettings] = useState({ configured: false, gmailEmail: '' });
  const [formData, setFormData] = useState({ gmailEmail: '', appPassword: '' });
  const [loading, setLoading] = useState(false);
  const [testLoading, setTestLoading] = useState(false);
  const [message, setMessage] = useState(null);
  const [testMessage, setTestMessage] = useState(null);

  useEffect(() => {
    fetchEmailSettings();
  }, []);

  const fetchEmailSettings = async () => {
    try {
      const response = await axios.get('/api/email-settings');
      setEmailSettings(response.data);
      if (response.data.configured) {
        setFormData({ gmailEmail: response.data.gmailEmail, appPassword: '' });
      }
    } catch (error) {
      console.error('Error fetching email settings:', error);
    }
  };

  const handleInputChange = (e) => {
    const { name, value } = e.target;
    setFormData({ ...formData, [name]: value });
  };

  const handleSave = async (e) => {
    e.preventDefault();
    setLoading(true);
    setMessage(null);

    try {
      const response = await axios.post('/api/email-settings', formData);
      setEmailSettings(response.data);
      setMessage({ type: 'success', text: 'Email settings saved successfully' });
      setFormData({ ...formData, appPassword: '' });
    } catch (error) {
      setMessage({ type: 'error', text: error.response?.data?.error || 'Failed to save email settings' });
    } finally {
      setLoading(false);
    }
  };

  const handleTestEmail = async () => {
    if (!formData.gmailEmail || !formData.appPassword) {
      setTestMessage({ type: 'error', text: 'Please enter Gmail email and app password to test' });
      return;
    }

    setTestLoading(true);
    setTestMessage(null);

    try {
      const response = await axios.post('/api/email-settings/test', formData);
      setTestMessage({ type: 'success', text: response.data.message });
    } catch (error) {
      setTestMessage({ type: 'error', text: error.response?.data?.error || 'Failed to send test email' });
    } finally {
      setTestLoading(false);
    }
  };

  return (
    <div className="container">
      <div className="header">
        <h1>Email Settings</h1>
        <button className="btn-secondary" onClick={onBack} style={{ marginTop: '10px' }}>
          ← Back to Leads
        </button>
      </div>

      <div className="settings-container" style={{ backgroundColor: '#fff', padding: '30px', borderRadius: '8px', boxShadow: '0 2px 4px rgba(0,0,0,0.1)' }}>
        {!emailSettings.configured && (
          <div style={{ backgroundColor: '#fff3cd', color: '#856404', padding: '15px', borderRadius: '4px', marginBottom: '20px' }}>
            <strong>Warning:</strong> Email settings are not configured. Reminder emails will not be sent until you configure email settings.
          </div>
        )}

        <form onSubmit={handleSave}>
          <div className="form-group">
            <label>Sender Gmail Address *</label>
            <input
              type="email"
              name="gmailEmail"
              value={formData.gmailEmail}
              onChange={handleInputChange}
              placeholder="your-email@gmail.com"
              required
            />
          </div>

          <div className="form-group">
            <label>Gmail App Password *</label>
            <input
              type="password"
              name="appPassword"
              value={formData.appPassword}
              onChange={handleInputChange}
              placeholder="Enter your Gmail app password"
              required={!emailSettings.configured}
            />
            <small style={{ color: '#666', display: 'block', marginTop: '5px' }}>
              Generate app password at: Google Account → Security → App Passwords
            </small>
          </div>

          {message && (
            <div
              style={{
                padding: '10px',
                borderRadius: '4px',
                marginBottom: '15px',
                backgroundColor: message.type === 'success' ? '#d4edda' : '#f8d7da',
                color: message.type === 'success' ? '#155724' : '#721c24',
              }}
            >
              {message.text}
            </div>
          )}

          <div className="modal-buttons">
            <button
              type="button"
              className="btn-secondary"
              onClick={handleTestEmail}
              disabled={testLoading}
            >
              {testLoading ? 'Sending...' : 'Test Email'}
            </button>
            <button type="submit" className="btn-primary" disabled={loading}>
              {loading ? 'Saving...' : 'Save Settings'}
            </button>
          </div>

          {testMessage && (
            <div
              style={{
                marginTop: '15px',
                padding: '10px',
                borderRadius: '4px',
                backgroundColor: testMessage.type === 'success' ? '#d4edda' : '#f8d7da',
                color: testMessage.type === 'success' ? '#155724' : '#721c24',
              }}
            >
              {testMessage.text}
            </div>
          )}
        </form>
      </div>
    </div>
  );
}

export default Settings;
