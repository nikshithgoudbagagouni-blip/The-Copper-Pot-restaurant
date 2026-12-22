import React, { useState } from 'react';
import { Receipt, Eye } from 'lucide-react';

const AdminPaymentHistory = ({ bills, onOpenInvoice }) => {
  const [statusFilter, setStatusFilter] = useState('paid'); // 'paid' | 'all' | 'open'

  const filteredBills = bills.filter((b) => {
    if (statusFilter === 'paid') return b.status === 'paid';
    if (statusFilter === 'open') return b.status !== 'paid';
    return true;
  });

  const paidBills = bills.filter((b) => b.status === 'paid');
  const totalCollected = paidBills.reduce((sum, b) => sum + parseFloat(b.grand_total || 0), 0);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '16px', marginTop: '12px' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px' }}>
        <div>
          <h3 className="font-luxury" style={{ color: 'var(--color-primary-light)', fontSize: '1.3rem', margin: 0 }}>
            Bills &amp; Payment History
          </h3>
          <span style={{ fontSize: '0.8rem', color: 'var(--color-text-secondary)' }}>
            {paidBills.length} paid bill(s) &bull; Total settled: <strong style={{ color: 'var(--color-primary-light)' }}>₹{totalCollected.toFixed(2)}</strong> (manual collection)
          </span>
        </div>

        <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap', background: 'rgba(255,255,255,0.03)', padding: '4px', borderRadius: '10px', border: '1px solid rgba(255,255,255,0.06)' }}>
          {[
            { id: 'paid', label: `Paid History (${paidBills.length})` },
            { id: 'open', label: `Active Bills (${bills.length - paidBills.length})` },
            { id: 'all', label: `All Bills (${bills.length})` }
          ].map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => setStatusFilter(opt.id)}
              style={{
                padding: '6px 12px',
                borderRadius: '8px',
                fontSize: '0.8rem',
                fontWeight: '600',
                background: statusFilter === opt.id ? 'linear-gradient(135deg, var(--color-primary) 0%, var(--color-primary-dark) 100%)' : 'transparent',
                color: statusFilter === opt.id ? '#000' : 'var(--color-text-secondary)'
              }}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>

      <div className="glass-card" style={{ padding: 0, overflowX: 'auto' }}>
        {filteredBills.length === 0 ? (
          <div style={{ textAlign: 'center', padding: '40px 24px', color: 'var(--color-text-muted)' }}>
            <Receipt size={32} style={{ color: 'var(--color-primary)', opacity: 0.25, marginBottom: '8px' }} />
            <p style={{ fontSize: '0.88rem' }}>No bills match this filter.</p>
          </div>
        ) : (
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.85rem' }}>
            <thead>
              <tr style={{ background: 'rgba(255,255,255,0.02)', borderBottom: '1px solid rgba(255,255,255,0.06)', color: 'var(--color-text-secondary)', textAlign: 'left' }}>
                <th style={{ padding: '14px 16px' }}>Bill #</th>
                <th style={{ padding: '14px 16px' }}>Table</th>
                <th style={{ padding: '14px 16px' }}>Floor</th>
                <th style={{ padding: '14px 16px', textAlign: 'right' }}>Subtotal</th>
                <th style={{ padding: '14px 16px', textAlign: 'right' }}>CGST (2.5%)</th>
                <th style={{ padding: '14px 16px', textAlign: 'right' }}>SGST (2.5%)</th>
                <th style={{ padding: '14px 16px', textAlign: 'right' }}>Total</th>
                <th style={{ padding: '14px 16px' }}>Payment Method</th>
                <th style={{ padding: '14px 16px' }}>Status</th>
                <th style={{ padding: '14px 16px' }}>Closed Date / Time</th>
                <th style={{ padding: '14px 16px', textAlign: 'right' }}>Invoice</th>
              </tr>
            </thead>
            <tbody>
              {filteredBills.map((b) => (
                <tr key={b.id} style={{ borderBottom: '1px solid rgba(255,255,255,0.03)' }}>
                  <td style={{ padding: '12px 16px', color: 'var(--color-primary-light)', fontWeight: 'bold' }}>#{b.id}</td>
                  <td style={{ padding: '12px 16px', color: '#fff', fontWeight: '500' }}>
                    {b.table_number ? `Table #${b.table_number}` : (b.table_name || 'Dine In')}
                  </td>
                  <td style={{ padding: '12px 16px', color: 'var(--color-text-secondary)' }}>
                    {b.floor_name || '—'}
                  </td>
                  <td style={{ padding: '12px 16px', textAlign: 'right', color: '#fff' }}>
                    ₹{parseFloat(b.subtotal || 0).toFixed(2)}
                  </td>
                  <td style={{ padding: '12px 16px', textAlign: 'right', color: 'var(--color-text-secondary)' }}>
                    ₹{parseFloat(b.cgst || 0).toFixed(2)}
                  </td>
                  <td style={{ padding: '12px 16px', textAlign: 'right', color: 'var(--color-text-secondary)' }}>
                    ₹{parseFloat(b.sgst || 0).toFixed(2)}
                  </td>
                  <td style={{ padding: '12px 16px', textAlign: 'right', color: 'var(--color-primary-light)', fontWeight: 'bold' }}>
                    ₹{parseFloat(b.grand_total || 0).toFixed(2)}
                  </td>
                  <td style={{ padding: '12px 16px', textTransform: 'uppercase', color: '#fff', fontSize: '0.78rem', fontWeight: '600' }}>
                    {b.payment_method ? b.payment_method : (b.status === 'paid' ? 'CASH' : '—')}
                  </td>
                  <td style={{ padding: '12px 16px' }}>
                    <span className={`status-tag ${b.status === 'paid' ? 'active' : b.status === 'bill_requested' ? 'ready' : 'pending'}`} style={{ fontSize: '0.7rem', padding: '2px 8px' }}>
                      {b.status === 'bill_requested' ? 'Bill Requested' : b.status}
                    </span>
                  </td>
                  <td style={{ padding: '12px 16px', color: 'var(--color-text-secondary)', fontSize: '0.78rem', whiteSpace: 'nowrap' }}>
                    {b.closed_at ? new Date(b.closed_at).toLocaleString() : '—'}
                  </td>
                  <td style={{ padding: '12px 16px', textAlign: 'right' }}>
                    <button
                      type="button"
                      onClick={() => onOpenInvoice(b.id)}
                      className="btn-secondary"
                      style={{ padding: '5px 10px', fontSize: '0.76rem', borderRadius: '6px' }}
                    >
                      <Eye size={13} /> Invoice
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
};

export default AdminPaymentHistory;
