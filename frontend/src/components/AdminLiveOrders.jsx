import React, { useState } from 'react';
import { Clock, Utensils, AlertCircle, CheckCircle2, Flame, Coffee } from 'lucide-react';

const STATUS_META = {
  pending: { label: 'Pending', bg: 'rgba(245,158,11,0.12)', color: '#F59E0B', border: 'rgba(245,158,11,0.3)' },
  preparing: { label: 'Preparing', bg: 'rgba(212,175,55,0.14)', color: '#F3E5AB', border: 'rgba(212,175,55,0.35)' },
  ready_to_serve: { label: 'Ready to Serve', bg: 'rgba(59,130,246,0.14)', color: '#60A5FA', border: 'rgba(59,130,246,0.35)' },
  served: { label: 'Served', bg: 'rgba(16,185,129,0.12)', color: '#10B981', border: 'rgba(16,185,129,0.3)' }
};

const AdminLiveOrders = ({ orders, counts, onOpenInvoice }) => {
  const [filter, setFilter] = useState('active'); // 'active' | 'all'

  const visibleOrders = filter === 'active'
    ? orders.filter((o) => o.bill_status !== 'paid' && o.status !== 'completed')
    : orders;

  const summaryCards = [
    { key: 'pending', label: 'Pending Kitchen', value: counts?.pending || 0, color: '#F59E0B', icon: Clock },
    { key: 'preparing', label: 'Preparing', value: counts?.preparing || 0, color: '#D4AF37', icon: Flame },
    { key: 'ready_to_serve', label: 'Ready to Serve', value: counts?.ready_to_serve || 0, color: '#3B82F6', icon: Coffee },
    { key: 'served', label: 'Served (Active Bills)', value: counts?.served || 0, color: '#10B981', icon: CheckCircle2 }
  ];

  return (
    <div className="animate-fade-in" style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px' }}>
        <div>
          <h3 className="font-luxury" style={{ color: 'var(--color-primary-light)', fontSize: '1.3rem', margin: 0 }}>
            Live Dine-In Orders Monitor
          </h3>
          <span style={{ fontSize: '0.8rem', color: 'var(--color-text-secondary)' }}>
            Real-time order tracking from table placement through kitchen preparation and serving (auto-refreshes every 5s)
          </span>
        </div>

        <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', background: 'rgba(255,255,255,0.03)', padding: '4px', borderRadius: '10px', border: '1px solid rgba(255,255,255,0.06)' }}>
          {[
            { id: 'active', label: `Active Orders (${orders.filter((o) => o.bill_status !== 'paid' && o.status !== 'completed').length})` },
            { id: 'all', label: `All Recent (${orders.length})` }
          ].map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => setFilter(opt.id)}
              style={{
                padding: '7px 14px',
                borderRadius: '8px',
                fontSize: '0.82rem',
                fontWeight: '600',
                background: filter === opt.id ? 'linear-gradient(135deg, var(--color-primary) 0%, var(--color-primary-dark) 100%)' : 'transparent',
                color: filter === opt.id ? '#000' : 'var(--color-text-secondary)'
              }}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>

      {/* Live dish pipeline counters */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '16px' }}>
        {summaryCards.map((card) => {
          const Icon = card.icon;
          return (
            <div key={card.key} className="glass-card" style={{ padding: '16px 20px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
                <span style={{ fontSize: '0.8rem', color: 'var(--color-text-secondary)', fontWeight: '600' }}>{card.label}</span>
                <Icon size={16} style={{ color: card.color }} />
              </div>
              <div style={{ fontSize: '1.65rem', fontWeight: 'bold', color: '#fff' }}>{card.value}</div>
            </div>
          );
        })}
      </div>

      {/* Orders list */}
      {visibleOrders.length === 0 ? (
        <div className="glass-card" style={{ textAlign: 'center', padding: '48px 24px', color: 'var(--color-text-muted)' }}>
          <Utensils size={40} style={{ color: 'var(--color-primary)', opacity: 0.25, marginBottom: '12px' }} />
          <h4 className="font-luxury" style={{ color: 'var(--color-text-secondary)', fontSize: '1.15rem', marginBottom: '6px' }}>
            {filter === 'active' ? 'No Active Dine-In Orders' : 'No Orders Recorded Yet'}
          </h4>
          <p style={{ fontSize: '0.85rem' }}>
            {filter === 'active'
              ? 'New table orders placed via QR menu will appear here automatically.'
              : 'Orders will appear here as customers begin dining.'}
          </p>
        </div>
      ) : (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(min(300px, 100%), 1fr))', gap: '18px' }}>
          {visibleOrders.map((order) => {
            const allServed = order.items.length > 0 && order.items.every((i) => i.status === 'served');
            const anyReady = order.items.some((i) => i.status === 'ready_to_serve');
            const anyPrep = order.items.some((i) => i.status === 'preparing');
            const overallLabel = order.bill_status === 'paid'
              ? 'Paid & Closed'
              : allServed
                ? 'Served'
                : anyReady
                  ? 'Ready to Serve'
                  : anyPrep
                    ? 'Preparing'
                    : 'Pending';
            const overallClass = order.bill_status === 'paid' || allServed ? 'active' : anyReady ? 'ready' : 'pending';

            return (
              <div
                key={order.id}
                className="glass-card"
                style={{
                  padding: '20px',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '14px',
                  border: order.bill_status !== 'paid' && !allServed
                    ? '1px solid rgba(212,175,55,0.28)'
                    : '1px solid rgba(255,255,255,0.06)'
                }}
              >
                {/* Order header */}
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '10px', borderBottom: '1px solid rgba(255,255,255,0.06)', paddingBottom: '12px' }}>
                  <div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                      <strong style={{ color: 'var(--color-primary-light)', fontSize: '1rem' }}>
                        Order #{order.id}
                      </strong>
                      <span style={{ fontSize: '0.72rem', color: 'var(--color-text-muted)' }}>
                        Bill #{order.bill_id}
                      </span>
                    </div>
                    <div style={{ fontSize: '0.88rem', color: '#fff', fontWeight: '600', marginTop: '3px' }}>
                      {order.table_name || 'Table'}{order.table_number ? ` (#${order.table_number})` : ''} &bull;{' '}
                      <span style={{ color: 'var(--color-text-secondary)', fontWeight: '400' }}>
                        {order.floor_name || 'Dining Section'}
                      </span>
                    </div>
                    <div style={{ fontSize: '0.74rem', color: 'var(--color-text-muted)', marginTop: '3px', display: 'flex', alignItems: 'center', gap: '5px' }}>
                      <Clock size={12} />
                      <span>{new Date(order.created_at).toLocaleString()}</span>
                    </div>
                  </div>

                  <span className={`status-tag ${overallClass}`} style={{ fontSize: '0.7rem', padding: '3px 10px', whiteSpace: 'nowrap' }}>
                    {overallLabel}
                  </span>
                </div>

                {/* Dish items */}
                <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', flex: 1 }}>
                  {order.items.map((item) => {
                    const meta = STATUS_META[item.status] || STATUS_META.pending;
                    const isVeg = item.is_veg !== false && item.is_veg !== 0;
                    const dotColor = isVeg ? '#10B981' : '#EF4444';
                    return (
                      <div
                        key={item.id}
                        style={{
                          background: 'rgba(255,255,255,0.02)',
                          border: '1px solid rgba(255,255,255,0.04)',
                          borderRadius: '8px',
                          padding: '9px 12px',
                          display: 'flex',
                          justifyContent: 'space-between',
                          alignItems: 'flex-start',
                          gap: '10px'
                        }}
                      >
                        <div style={{ minWidth: 0, flex: 1 }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                            <span
                              title={isVeg ? 'Vegetarian' : 'Non-Vegetarian'}
                              style={{
                                width: '11px', height: '11px', borderRadius: '2px', border: `1.5px solid ${dotColor}`,
                                display: 'inline-flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0
                              }}
                            >
                              <span style={{ width: '5px', height: '5px', borderRadius: '50%', background: dotColor }} />
                            </span>
                            <span style={{ color: '#fff', fontSize: '0.88rem', fontWeight: '600' }}>
                              {item.name}
                              {item.variant_label && item.variant_label !== 'Regular' && (
                                <span style={{ color: 'var(--color-primary-light)', fontSize: '0.78rem', marginLeft: '5px' }}>
                                  ({item.variant_label})
                                </span>
                              )}
                            </span>
                            <span style={{ color: 'var(--color-primary)', fontSize: '0.84rem', fontWeight: 'bold' }}>
                              &times;{item.quantity}
                            </span>
                          </div>
                          {Array.isArray(item.addons) && item.addons.length > 0 && (
                            <div style={{ marginTop: '3px', fontSize: '0.74rem', color: '#FCD34D', fontWeight: '600' }}>
                              + {item.addons.map((a) => `${a.name} (₹${a.price})`).join(', ')}
                            </div>
                          )}
                          {item.special_instructions && (
                            <div style={{ display: 'flex', alignItems: 'center', gap: '5px', marginTop: '4px', fontSize: '0.74rem', color: 'var(--color-warning)', fontStyle: 'italic' }}>
                              <AlertCircle size={12} style={{ flexShrink: 0 }} />
                              <span>&ldquo;{item.special_instructions}&rdquo;</span>
                            </div>
                          )}
                        </div>

                        <span style={{
                          fontSize: '0.68rem',
                          fontWeight: '600',
                          padding: '2px 8px',
                          borderRadius: '9999px',
                          background: meta.bg,
                          color: meta.color,
                          border: `1px solid ${meta.border}`,
                          whiteSpace: 'nowrap'
                        }}>
                          {meta.label}
                        </span>
                      </div>
                    );
                  })}
                </div>

                {/* Footer */}
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', paddingTop: '6px', borderTop: '1px solid rgba(255,255,255,0.04)' }}>
                  <span style={{ fontSize: '0.75rem', color: 'var(--color-text-muted)' }}>
                    {order.items.reduce((sum, i) => sum + i.quantity, 0)} dish(es) &bull; Bill {order.bill_status}
                  </span>
                  <button
                    type="button"
                    onClick={() => onOpenInvoice(order.bill_id)}
                    className="btn-secondary"
                    style={{ padding: '5px 12px', fontSize: '0.76rem', borderRadius: '6px' }}
                  >
                    View Bill #{order.bill_id}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};

export default AdminLiveOrders;
