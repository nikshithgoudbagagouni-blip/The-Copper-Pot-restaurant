import React, { useState } from 'react';
import { KeyRound, X, Check } from 'lucide-react';
import { apiUrl } from '../config/api';

const ResetPinModal = ({ staffMember, token, onClose, onSaved, onNotify }) => {
  const [newPin, setNewPin] = useState('');
  const [confirmPin, setConfirmPin] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  if (!staffMember) return null;

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');

    if (!/^\d{4}$/.test(newPin)) {
      setError('PIN must be exactly 4 numeric digits.');
      return;
    }
    if (newPin !== confirmPin) {
      setError('PIN confirmation does not match.');
      return;
    }

    setSaving(true);
    try {
      const res = await fetch(apiUrl(`/api/staff/${staffMember.id}/reset-pin`), {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({ pin: newPin })
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Failed to reset PIN');
      }
      if (onNotify) onNotify(data.message || `PIN reset for ${staffMember.name}`, 'success');
      if (onSaved) onSaved();
      onClose();
    } catch (err) {
      setError(err.message || 'Could not reset staff PIN');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      style={{
        position: 'fixed', top: 0, left: 0, right: 0, bottom: 0,
        backgroundColor: 'rgba(0,0,0,0.85)', display: 'flex',
        alignItems: 'center', justifyContent: 'center', zIndex: 600, padding: '20px'
      }}
      onClick={onClose}
    >
      <div
        className="glass-card animate-fade-in"
        style={{ width: '100%', maxWidth: '400px', border: '1px solid var(--color-primary)', padding: '24px' }}
        onClick={(e) => e.stopPropagation()}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '16px' }}>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '6px', color: 'var(--color-primary)', fontSize: '0.72rem', letterSpacing: '1.2px', textTransform: 'uppercase', fontWeight: 'bold' }}>
              <KeyRound size={13} /> Secure PIN Reset
            </div>
            <h3 className="font-luxury" style={{ color: '#fff', fontSize: '1.3rem', margin: '2px 0 0 0' }}>
              {staffMember.name}
            </h3>
            <span style={{ fontSize: '0.78rem', color: 'var(--color-text-secondary)', textTransform: 'capitalize' }}>
              {staffMember.role} Account
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            style={{ background: 'rgba(255,255,255,0.06)', padding: '6px', borderRadius: '50%', color: 'var(--color-text-secondary)' }}
            aria-label="Close PIN Reset Modal"
          >
            <X size={18} />
          </button>
        </div>

        <p style={{ fontSize: '0.8rem', color: 'var(--color-text-secondary)', marginBottom: '16px' }}>
          The new 4-digit PIN is hashed securely with bcrypt before saving. The previous PIN will stop working immediately.
        </p>

        {error && (
          <div style={{
            background: 'rgba(239,68,68,0.1)', border: '1px solid rgba(239,68,68,0.25)',
            color: 'var(--color-danger)', padding: '10px 12px', borderRadius: '8px',
            fontSize: '0.82rem', marginBottom: '14px'
          }}>
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
          <div>
            <label style={{ fontSize: '0.82rem', color: 'var(--color-text-secondary)', display: 'block', marginBottom: '6px' }}>
              New 4-Digit PIN *
            </label>
            <input
              type="password"
              inputMode="numeric"
              pattern="\d{4}"
              maxLength={4}
              className="form-input"
              placeholder="Enter 4 digits"
              value={newPin}
              onChange={(e) => setNewPin(e.target.value.replace(/\D/g, '').slice(0, 4))}
              required
              autoFocus
            />
          </div>

          <div>
            <label style={{ fontSize: '0.82rem', color: 'var(--color-text-secondary)', display: 'block', marginBottom: '6px' }}>
              Confirm New PIN *
            </label>
            <input
              type="password"
              inputMode="numeric"
              pattern="\d{4}"
              maxLength={4}
              className="form-input"
              placeholder="Re-enter 4 digits"
              value={confirmPin}
              onChange={(e) => setConfirmPin(e.target.value.replace(/\D/g, '').slice(0, 4))}
              required
            />
          </div>

          <div style={{ display: 'flex', gap: '10px', marginTop: '6px' }}>
            <button
              type="button"
              onClick={onClose}
              className="btn-secondary"
              style={{ flex: 1, padding: '11px 0', fontSize: '0.85rem' }}
              disabled={saving}
            >
              Cancel
            </button>
            <button
              type="submit"
              className="btn-primary"
              style={{ flex: 2, padding: '11px 0', fontSize: '0.88rem' }}
              disabled={saving || newPin.length !== 4 || confirmPin.length !== 4}
            >
              {saving ? <div className="loading-spinner" /> : <><Check size={16} /> Update PIN</>}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

export default ResetPinModal;
