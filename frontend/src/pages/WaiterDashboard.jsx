import React, { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { apiUrl } from '../config/api';
import WaiterTableModal from '../components/WaiterTableModal';
import { LogOut, Bell, CheckCircle, Smartphone, MapPin, Coffee, Clipboard, Receipt, Plus } from 'lucide-react';

const NOTIF_META = {
  request_bill: { label: 'Bill Request', color: 'var(--color-warning)', bg: 'rgba(245,158,11,0.07)', border: 'rgba(245,158,11,0.28)', btnBg: 'var(--color-warning)' },
  order_ready: { label: 'Kitchen Ready', color: 'var(--color-success)', bg: 'rgba(16,185,129,0.07)', border: 'rgba(16,185,129,0.28)', btnBg: 'var(--color-success)' },
  new_order: { label: 'New Order', color: 'var(--color-primary-light)', bg: 'rgba(212,175,55,0.07)', border: 'rgba(212,175,55,0.28)', btnBg: 'var(--color-primary)' },
  call_waiter: { label: 'Call Waiter', color: 'var(--color-danger)', bg: 'rgba(239,68,68,0.07)', border: 'rgba(239,68,68,0.28)', btnBg: 'var(--color-danger)' }
};

const WaiterDashboard = () => {
  const { user, token, loading: authLoading, logout } = useAuth();
  const navigate = useNavigate();

  const [myTables, setMyTables] = useState([]);
  const [notifications, setNotifications] = useState([]);
  const [readyToServe, setReadyToServe] = useState([]);
  const [selectedTableId, setSelectedTableId] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Auto-redirect if not logged in as waiter
  useEffect(() => {
    if (authLoading) return;
    if (!token) {
      navigate('/login');
    } else if (user && user.role !== 'waiter') {
      navigate('/login');
    }
  }, [authLoading, token, user, navigate]);

  const fetchDashboardData = useCallback(async () => {
    if (!token) return;
    try {
      const res = await fetch(apiUrl('/api/waiter/dashboard'), {
        headers: { 'Authorization': `Bearer ${token}` }
      });
      if (!res.ok) {
        if (res.status === 401 || res.status === 403) {
          logout();
          navigate('/login');
        }
        throw new Error('Failed to load dashboard metrics');
      }
      const data = await res.json();
      setMyTables(data.myTables || []);
      setNotifications(data.notifications || []);
      setReadyToServe(data.readyToServe || []);
      setError('');
    } catch (err) {
      console.error(err);
      setError('Connection to server lost. Retrying...');
    } finally {
      setLoading(false);
    }
  }, [token, logout, navigate]);

  useEffect(() => {
    if (!token) return undefined;
    fetchDashboardData();
    const interval = setInterval(fetchDashboardData, 4000);
    return () => clearInterval(interval);
  }, [token, fetchDashboardData]);

  const handleServeItem = async (itemId) => {
    try {
      const res = await fetch(apiUrl(`/api/waiter/serve/${itemId}`), {
        method: 'POST',
        headers: { 'Authorization': `Bearer ${token}` }
      });
      if (res.ok) {
        setReadyToServe(prev => prev.filter(item => item.id !== itemId));
        fetchDashboardData();
      }
    } catch (err) {
      console.error(err);
    }
  };

  const handleAcknowledgeNotification = async (notifId) => {
    try {
      const res = await fetch(apiUrl(`/api/waiter/acknowledge/${notifId}`), {
        method: 'POST',
        headers: { 'Authorization': `Bearer ${token}` }
      });
      if (res.ok) {
        setNotifications(prev => prev.filter(n => n.id !== notifId));
      }
    } catch (err) {
      console.error(err);
    }
  };

  const handleLogout = () => {
    logout();
    navigate('/login');
  };

  if (loading || authLoading) {
    return (
      <div style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', backgroundColor: 'var(--color-bg-deep)' }}>
        <div className="loading-spinner" style={{ width: '40px', height: '40px' }}></div>
      </div>
    );
  }

  return (
    <div style={{
      backgroundColor: 'var(--color-bg-deep)',
      minHeight: '100vh',
      padding: '16px',
      maxWidth: '520px',
      margin: '0 auto',
      position: 'relative'
    }}>
      {/* Waiter Header */}
      <header style={{
        display: 'flex',
        flexDirection: 'column',
        gap: '12px',
        paddingBottom: '16px',
        borderBottom: '1px solid rgba(212,175,55,0.2)',
        marginBottom: '20px'
      }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '10px' }}>
          <img
            src="/five-guyz-logo.png"
            alt="Five Guyz – Mandi & Family Restaurant"
            style={{ height: '38px', width: 'auto', maxWidth: '185px', objectFit: 'contain', display: 'block' }}
          />
          <button onClick={handleLogout} className="btn-secondary" style={{ padding: '8px 12px', border: '1px solid rgba(239,68,68,0.25)', color: 'var(--color-danger)' }} title="Log out">
            <LogOut size={16} />
          </button>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
          <div style={{
            width: '34px',
            height: '34px',
            borderRadius: '50%',
            background: 'linear-gradient(135deg, var(--color-primary) 0%, var(--color-primary-dark) 100%)',
            color: '#000',
            fontWeight: 'bold',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            fontSize: '0.95rem'
          }}>
            {user?.name?.charAt(0) || 'W'}
          </div>
          <div>
            <h2 style={{ fontSize: '0.98rem', color: '#fff', fontWeight: 'bold', margin: 0 }}>{user?.name}</h2>
            <span style={{ fontSize: '0.72rem', color: 'var(--color-primary-light)', textTransform: 'uppercase', letterSpacing: '1px' }}>Waiter Service Dashboard</span>
          </div>
        </div>
      </header>

      {error && (
        <div style={{
          background: 'rgba(239, 68, 68, 0.1)',
          border: '1px solid rgba(239, 68, 68, 0.25)',
          color: 'var(--color-danger)',
          padding: '8px 12px',
          borderRadius: '8px',
          fontSize: '0.8rem',
          marginBottom: '16px',
          textAlign: 'center'
        }}>
          {error}
        </div>
      )}

      {/* Assigned Tables Panel with Occupancy, Order Status, Running Bill & Add Order */}
      <section style={{ marginBottom: '24px' }}>
        <h3 className="font-luxury" style={{ color: '#fff', fontSize: '1.1rem', marginBottom: '12px', display: 'flex', alignItems: 'center', gap: '6px' }}>
          <Smartphone size={16} style={{ color: 'var(--color-primary)' }} />
          Assigned Tables ({myTables.length})
        </h3>
        {myTables.length === 0 ? (
          <span style={{ fontSize: '0.85rem', color: 'var(--color-text-muted)' }}>No tables assigned currently.</span>
        ) : (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(min(210px, 100%), 1fr))', gap: '12px' }}>
            {myTables.map(t => {
              const occ = t.occupancy || 'vacant';
              const summary = t.orderSummary || { totalItems: 0, pending: 0, preparing: 0, ready_to_serve: 0, served: 0 };
              return (
                <div
                  key={t.id}
                  style={{
                    background: occ !== 'vacant' ? 'rgba(212,175,55,0.05)' : 'rgba(255,255,255,0.02)',
                    border: occ === 'bill_requested'
                      ? '1px solid rgba(245,158,11,0.45)'
                      : occ === 'occupied'
                        ? '1px solid rgba(212,175,55,0.3)'
                        : '1px solid rgba(255,255,255,0.07)',
                    padding: '14px',
                    borderRadius: '12px',
                    display: 'flex',
                    flexDirection: 'column',
                    justifyContent: 'space-between',
                    gap: '10px'
                  }}
                >
                  <div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '6px' }}>
                      <strong style={{ color: '#fff', fontSize: '0.95rem' }}>{t.name}</strong>
                      <span
                        className={`status-tag ${occ === 'vacant' ? 'active' : occ === 'bill_requested' ? 'ready' : 'pending'}`}
                        style={{ fontSize: '0.65rem', padding: '2px 7px' }}
                      >
                        {occ === 'bill_requested' ? 'Bill Requested' : occ === 'occupied' ? 'Occupied' : 'Vacant'}
                      </span>
                    </div>
                    <span style={{ fontSize: '0.74rem', color: 'var(--color-text-secondary)', display: 'block', marginTop: '2px' }}>
                      {t.floor_name} &bull; Table #{t.table_number}
                    </span>

                    {t.openBill && (
                      <div style={{ marginTop: '8px' }}>
                        <div style={{ color: 'var(--color-primary-light)', fontSize: '1rem', fontWeight: 'bold' }}>
                          ₹{parseFloat(t.openBill.grand_total).toFixed(2)}
                        </div>
                        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '4px', marginTop: '4px', fontSize: '0.68rem', color: 'var(--color-text-secondary)' }}>
                          {summary.pending > 0 && <span style={{ color: '#F59E0B' }}>{summary.pending} pending</span>}
                          {summary.preparing > 0 && <span style={{ color: 'var(--color-primary-light)' }}>{summary.preparing} cooking</span>}
                          {summary.ready_to_serve > 0 && <span style={{ color: '#60A5FA', fontWeight: 'bold' }}>{summary.ready_to_serve} ready</span>}
                          {summary.served > 0 && <span style={{ color: 'var(--color-success)' }}>{summary.served} served</span>}
                        </div>
                      </div>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={() => setSelectedTableId(t.id)}
                    className={t.openBill ? 'btn-primary' : 'btn-outline-gold'}
                    style={{ width: '100%', padding: '8px 0', fontSize: '0.78rem', borderRadius: '8px' }}
                  >
                    {t.openBill ? (
                      <><Receipt size={13} /> Bill / Add Order</>
                    ) : (
                      <><Plus size={13} /> Take Order</>
                    )}
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Live Service & Kitchen Notifications */}
      <section style={{ marginBottom: '24px' }}>
        <h3 className="font-luxury" style={{ color: '#fff', fontSize: '1.1rem', marginBottom: '12px', display: 'flex', alignItems: 'center', gap: '6px' }}>
          <Bell size={16} style={{ color: 'var(--color-danger)' }} />
          Table &amp; Kitchen Alerts
          {notifications.length > 0 && (
            <span style={{
              background: 'var(--color-danger)',
              color: '#fff',
              fontSize: '0.7rem',
              fontWeight: 'bold',
              borderRadius: '50%',
              width: '18px',
              height: '18px',
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center'
            }}>
              {notifications.length}
            </span>
          )}
        </h3>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
          {notifications.length === 0 ? (
            <div style={{
              background: 'rgba(255,255,255,0.01)',
              border: '1px dashed rgba(255,255,255,0.08)',
              padding: '24px',
              textAlign: 'center',
              borderRadius: 'var(--border-radius-md)',
              color: 'var(--color-text-muted)'
            }}>
              <CheckCircle size={24} style={{ color: 'var(--color-success)', opacity: 0.3, marginBottom: '8px' }} />
              <p style={{ fontSize: '0.85rem' }}>No pending alerts for your assigned tables.</p>
            </div>
          ) : (
            notifications.map(notif => {
              const meta = NOTIF_META[notif.type] || NOTIF_META.call_waiter;
              return (
                <div
                  key={notif.id}
                  className="animate-fade-in"
                  style={{
                    background: meta.bg,
                    border: `1px solid ${meta.border}`,
                    borderRadius: 'var(--border-radius-md)',
                    padding: '14px',
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    gap: '10px'
                  }}
                >
                  <div style={{ minWidth: 0, flex: 1 }}>
                    <span style={{
                      fontSize: '0.7rem',
                      fontWeight: '700',
                      color: meta.color,
                      textTransform: 'uppercase',
                      letterSpacing: '0.6px',
                      display: 'block',
                      marginBottom: '3px'
                    }}>
                      {meta.label}
                    </span>
                    <div style={{ display: 'flex', alignItems: 'flex-start', gap: '6px' }}>
                      <MapPin size={14} style={{ color: 'var(--color-primary)', marginTop: '2px', flexShrink: 0 }} />
                      <strong style={{ color: '#fff', fontSize: '0.86rem', lineHeight: 1.35 }}>
                        {notif.message}
                      </strong>
                    </div>
                    <span style={{ fontSize: '0.7rem', color: 'var(--color-text-muted)', display: 'block', marginTop: '4px' }}>
                      {new Date(notif.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })}
                    </span>
                  </div>

                  <button
                    onClick={() => handleAcknowledgeNotification(notif.id)}
                    style={{
                      background: meta.btnBg,
                      color: '#000',
                      fontWeight: '600',
                      padding: '8px 14px',
                      borderRadius: '6px',
                      fontSize: '0.78rem',
                      flexShrink: 0
                    }}
                  >
                    Clear
                  </button>
                </div>
              );
            })
          )}
        </div>
      </section>

      {/* Ready To Serve checklist */}
      <section>
        <h3 className="font-luxury" style={{ color: '#fff', fontSize: '1.1rem', marginBottom: '12px', display: 'flex', alignItems: 'center', gap: '6px' }}>
          <Coffee size={16} style={{ color: 'var(--color-success)' }} />
          Ready To Serve
          {readyToServe.length > 0 && (
            <span style={{
              background: 'var(--color-success)',
              color: '#000',
              fontSize: '0.7rem',
              fontWeight: 'bold',
              borderRadius: '50%',
              width: '18px',
              height: '18px',
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center'
            }}>
              {readyToServe.length}
            </span>
          )}
        </h3>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
          {readyToServe.length === 0 ? (
            <div style={{
              background: 'rgba(255,255,255,0.01)',
              border: '1px dashed rgba(255,255,255,0.08)',
              padding: '30px',
              textAlign: 'center',
              borderRadius: 'var(--border-radius-md)',
              color: 'var(--color-text-muted)'
            }}>
              <Clipboard size={28} style={{ color: 'var(--color-primary)', opacity: 0.2, marginBottom: '8px' }} />
              <p style={{ fontSize: '0.85rem' }}>No ready dishes in the window.</p>
            </div>
          ) : (
            readyToServe.map(item => (
              <div
                key={item.id}
                className="animate-fade-in"
                style={{
                  background: 'rgba(16,185,129,0.03)',
                  border: '1px solid rgba(16,185,129,0.25)',
                  borderRadius: 'var(--border-radius-md)',
                  padding: '14px',
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center'
                }}
              >
                <div style={{ flex: 1, marginRight: '12px' }}>
                  <span style={{
                    fontSize: '0.7rem',
                    fontWeight: 'bold',
                    background: 'rgba(212,175,55,0.1)',
                    color: 'var(--color-primary-light)',
                    padding: '2px 8px',
                    borderRadius: '4px',
                    display: 'inline-block',
                    marginBottom: '4px'
                  }}>
                    {item.floor_name} &bull; {item.table_name}
                  </span>

                  <h4 style={{ color: '#fff', fontSize: '0.95rem', fontWeight: 'bold' }}>
                    {item.menu_item_name}
                    {item.variant_label && item.variant_label !== 'Regular' && (
                      <span style={{ color: 'var(--color-primary-light)', fontSize: '0.82rem', marginLeft: '5px' }}>
                        ({item.variant_label})
                      </span>
                    )}{' '}
                    <span style={{ color: 'var(--color-success)' }}>x{item.quantity}</span>
                  </h4>

                  {Array.isArray(item.addons) && item.addons.length > 0 && (
                    <p style={{ color: '#FCD34D', fontSize: '0.75rem', fontWeight: '600', marginTop: '2px' }}>
                      + {item.addons.map((a) => a.name).join(', ')}
                    </p>
                  )}

                  {item.special_instructions && (
                    <p style={{ color: 'var(--color-warning)', fontSize: '0.75rem', fontStyle: 'italic', marginTop: '2px' }}>
                      Instructions: &ldquo;{item.special_instructions}&rdquo;
                    </p>
                  )}
                </div>

                <button
                  onClick={() => handleServeItem(item.id)}
                  style={{
                    background: 'linear-gradient(135deg, var(--color-success) 0%, #059669 100%)',
                    color: '#000',
                    fontWeight: 'bold',
                    padding: '10px 14px',
                    borderRadius: '6px',
                    fontSize: '0.8rem',
                    whiteSpace: 'nowrap'
                  }}
                >
                  Served
                </button>
              </div>
            ))
          )}
        </div>
      </section>

      {/* Assigned Table Running Bill & Order Modal */}
      {selectedTableId && (
        <WaiterTableModal
          tableId={selectedTableId}
          token={token}
          onClose={() => setSelectedTableId(null)}
          onUpdated={fetchDashboardData}
          onServeItem={handleServeItem}
        />
      )}
    </div>
  );
};

export default WaiterDashboard;
