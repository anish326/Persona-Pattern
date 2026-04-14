import { useState } from 'react';

/**
 * GDPRControls — Privacy controls with delete profile and data export simulation.
 */
export default function GDPRControls({ userId, onDeleted }) {
  const [showConfirm, setShowConfirm] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [deleted, setDeleted] = useState(false);

  const handleDelete = async () => {
    setDeleting(true);
    try {
      const res = await fetch(`http://localhost:8000/api/profile/${userId}`, {
        method: 'DELETE',
      });
      if (res.ok) {
        setDeleted(true);
        setTimeout(() => {
          onDeleted?.();
        }, 2000);
      }
    } catch (err) {
      console.error('Delete failed:', err);
    }
    setDeleting(false);
  };

  const handleExport = () => {
    // Simulate data export
    const exportData = {
      user_id: userId,
      exported_at: new Date().toISOString(),
      data_types: [
        'Behavioral feature vectors (anonymized)',
        'Anomaly score history',
        'Session metadata',
      ],
      note: 'No raw keystrokes or mouse coordinates are stored.',
    };
    
    const blob = new Blob([JSON.stringify(exportData, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `persona-pattern-data-${userId}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  if (deleted) {
    return (
      <div className="card gdpr-section" id="gdpr-controls">
        <div className="card-header">
          <span className="card-title">🗑️ Data & Privacy</span>
        </div>
        <p style={{ color: 'var(--status-normal)', fontSize: '14px', textAlign: 'center' }}>
          ✓ All your data has been permanently deleted.
        </p>
      </div>
    );
  }

  return (
    <div className="card gdpr-section" id="gdpr-controls">
      <div className="card-header">
        <span className="card-title">🔒 Data & Privacy</span>
        <span className="card-badge">GDPR</span>
      </div>

      <div className="gdpr-content">
        <div className="gdpr-info">
          <p>
            Your behavioral biometrics are processed locally in your browser.
            Only anonymized feature vectors are transmitted — <strong>no raw keystrokes,
            mouse coordinates, or personal content is stored</strong>.
          </p>
          <p className="privacy-note">
            Data is processed under legitimate interest for identity verification.
            You can request deletion at any time under GDPR Article 17.
          </p>
        </div>

        <div className="gdpr-actions">
          <button
            className="btn-gdpr btn-export"
            onClick={handleExport}
            id="btn-export-data"
          >
            📥 Export Data
          </button>
          <button
            className="btn-gdpr btn-delete"
            onClick={() => setShowConfirm(true)}
            id="btn-delete-data"
          >
            🗑️ Delete My Data
          </button>
        </div>
      </div>

      {showConfirm && (
        <div className="confirm-dialog">
          <p>
            ⚠️ This will permanently delete your behavioral profile, baseline data,
            and all score history. This action cannot be undone.
          </p>
          <div className="confirm-buttons">
            <button
              className="btn-confirm-delete"
              onClick={handleDelete}
              disabled={deleting}
              id="btn-confirm-delete"
            >
              {deleting ? 'Deleting...' : 'Yes, Delete Everything'}
            </button>
            <button
              className="btn-cancel"
              onClick={() => setShowConfirm(false)}
              id="btn-cancel-delete"
            >
              Cancel
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
