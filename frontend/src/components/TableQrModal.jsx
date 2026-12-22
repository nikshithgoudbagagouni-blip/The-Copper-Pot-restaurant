import React, { useEffect, useState } from 'react';
import { Download, Printer, X, ExternalLink, Copy, Check, Wifi } from 'lucide-react';
import {
  buildTableQrUrl,
  generateQrDataUrl,
  downloadTableQrPng,
  printTableQrCard
} from '../utils/qr';

const TableQrModal = ({ table, floorName, qrBaseUrl, onClose, onNotify }) => {
  const [qrDataUrl, setQrDataUrl] = useState('');
  const [qrError, setQrError] = useState(false);
  const [copied, setCopied] = useState(false);
  const [busy, setBusy] = useState(false);

  const qrUrl = table ? buildTableQrUrl(qrBaseUrl, table.qr_code_key) : '';
  const isLocalhost = /^https?:\/\/(localhost|127\.0\.0\.1)(:|\/|$)/i.test(qrUrl);

  useEffect(() => {
    let active = true;
    if (!qrUrl) return undefined;
    setQrError(false);
    generateQrDataUrl(qrUrl, 512)
      .then((url) => { if (active) setQrDataUrl(url); })
      .catch(() => { if (active) setQrError(true); });
    return () => { active = false; };
  }, [qrUrl]);

  if (!table) return null;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(qrUrl);
      setCopied(true);
      if (onNotify) onNotify('Table QR URL copied to clipboard', 'success');
      setTimeout(() => setCopied(false), 2000);
    } catch {
      if (onNotify) onNotify('Could not copy URL', 'danger');
    }
  };

  const handleDownload = async () => {
    setBusy(true);
    try {
      await downloadTableQrPng(table, floorName, qrUrl);
      if (onNotify) onNotify(`Downloaded QR PNG for ${table.name}`, 'success');
    } catch {
      if (onNotify) onNotify('Failed to download QR PNG', 'danger');
    } finally {
      setBusy(false);
    }
  };

  const handlePrint = async () => {
    setBusy(true);
    try {
      await printTableQrCard(table, floorName, qrUrl);
    } catch (err) {
      if (onNotify) onNotify(err.message || 'Failed to open print dialog', 'danger');
    } finally {
      setBusy(false);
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
        style={{
          width: '100%', maxWidth: '430px', border: '1px solid var(--color-primary)',
          textAlign: 'center', padding: '28px 24px', maxHeight: '92vh', overflowY: 'auto'
        }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '16px', gap: '10px' }}>
          <div style={{ textAlign: 'left' }}>
            <img
              src="/five-guyz-logo.png"
              alt="Five Guyz – Mandi & Family Restaurant"
              style={{ height: '32px', width: 'auto', maxWidth: '175px', objectFit: 'contain', display: 'block', marginBottom: '6px' }}
            />
            <span style={{ fontSize: '0.68rem', color: 'var(--color-primary)', letterSpacing: '1.4px', textTransform: 'uppercase', fontWeight: 'bold', display: 'block' }}>
              Dine-In Table QR
            </span>
            <h3 className="font-luxury" style={{ color: '#fff', fontSize: '1.35rem', margin: '2px 0 0 0' }}>
              {table.name}
            </h3>
            <span style={{ fontSize: '0.8rem', color: 'var(--color-text-secondary)' }}>
              {floorName || 'Dining Section'} &bull; Table #{table.table_number}
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            style={{ background: 'rgba(255,255,255,0.06)', padding: '6px', borderRadius: '50%', color: 'var(--color-text-secondary)' }}
            aria-label="Close QR Modal"
          >
            <X size={18} />
          </button>
        </div>

        {/* Scannable QR Code Container */}
        <div style={{
          background: '#FFFFFF',
          borderRadius: '14px',
          padding: '16px',
          display: 'inline-block',
          border: '2px solid var(--color-primary)',
          marginBottom: '16px'
        }}>
          {qrError ? (
            <div style={{ width: '240px', height: '240px', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#b91c1c', fontSize: '0.85rem' }}>
              Failed to render QR code
            </div>
          ) : qrDataUrl ? (
            <img
              src={qrDataUrl}
              alt={`QR Code for ${table.name}`}
              style={{ width: '240px', maxWidth: '100%', height: 'auto', aspectRatio: '1 / 1', display: 'block' }}
            />
          ) : (
            <div style={{ width: '240px', height: '240px', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <div className="loading-spinner" />
            </div>
          )}
        </div>

        {/* Table URL & Wi-Fi notice */}
        <div style={{
          background: 'rgba(255,255,255,0.03)',
          border: '1px solid rgba(255,255,255,0.08)',
          borderRadius: '10px',
          padding: '10px 12px',
          marginBottom: '16px',
          textAlign: 'left'
        }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px' }}>
            <span style={{ fontSize: '0.75rem', fontFamily: 'monospace', color: 'var(--color-primary-light)', wordBreak: 'break-all' }}>
              {qrUrl}
            </span>
            <button
              type="button"
              onClick={handleCopy}
              className="btn-secondary"
              style={{ padding: '6px 8px', fontSize: '0.75rem', flexShrink: 0 }}
              title="Copy QR URL"
            >
              {copied ? <Check size={14} style={{ color: 'var(--color-success)' }} /> : <Copy size={14} />}
            </button>
          </div>
          {isLocalhost ? (
            <p style={{ fontSize: '0.72rem', color: 'var(--color-warning)', marginTop: '6px' }}>
              Warning: URL uses localhost. Set a LAN Wi-Fi IP in the QR Base URL bar so phones can scan it.
            </p>
          ) : (
            <p style={{ fontSize: '0.72rem', color: 'var(--color-text-muted)', marginTop: '6px', display: 'flex', alignItems: 'center', gap: '5px' }}>
              <Wifi size={12} style={{ color: 'var(--color-success)' }} />
              Ready for mobile scanning on the restaurant Wi-Fi
            </p>
          )}
        </div>

        {/* Actions */}
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px', marginBottom: '10px' }}>
          <button
            type="button"
            onClick={handleDownload}
            disabled={busy || !qrDataUrl}
            className="btn-primary"
            style={{ width: '100%', padding: '11px 12px', fontSize: '0.85rem' }}
          >
            <Download size={16} /> Download PNG
          </button>
          <button
            type="button"
            onClick={handlePrint}
            disabled={busy || !qrDataUrl}
            className="btn-outline-gold"
            style={{ width: '100%', padding: '11px 12px', fontSize: '0.85rem' }}
          >
            <Printer size={16} /> Print QR
          </button>
        </div>

        <a
          href={qrUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="btn-secondary"
          style={{ width: '100%', padding: '10px 12px', fontSize: '0.82rem' }}
        >
          <ExternalLink size={14} /> Open Customer Menu
        </a>
      </div>
    </div>
  );
};

export default TableQrModal;
