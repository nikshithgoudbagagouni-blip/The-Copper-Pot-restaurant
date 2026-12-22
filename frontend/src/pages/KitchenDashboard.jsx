import React, { useState, useEffect, useRef, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { apiUrl } from '../config/api';
import { LogOut, Flame, Clock, AlertCircle, Check, Play, CheckCircle2 } from 'lucide-react';

const KitchenDashboard = () => {
  const { user, token, loading: authLoading, logout } = useAuth();
  const navigate = useNavigate();

  const [queueItems, setQueueItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [busyItemId, setBusyItemId] = useState(null);

  // Track previously seen pending item IDs so chime triggers strictly on newly arriving orders
  const prevPendingIds = useRef(null);

  // Redirect if not authenticated as kitchen staff
  useEffect(() => {
    if (authLoading) return;
    if (!token) {
      navigate('/login');
    } else if (user && user.role !== 'kitchen') {
      navigate('/login');
    }
  }, [authLoading, token, user, navigate]);

  // Synthesize notification sound using Web Audio API
  const playNewOrderChime = () => {
    try {
      const audioCtx = new (window.AudioContext || window.webkitAudioContext)();

      const playTone = (freq, duration, delay) => {
        const osc = audioCtx.createOscillator();
        const gainNode = audioCtx.createGain();

        osc.connect(gainNode);
        gainNode.connect(audioCtx.destination);

        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, audioCtx.currentTime + delay);

        gainNode.gain.setValueAtTime(0.12, audioCtx.currentTime + delay);
        gainNode.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + delay + duration);

        osc.start(audioCtx.currentTime + delay);
        osc.stop(audioCtx.currentTime + delay + duration);
      };

      // Double-tone electronic chime (F5 then C6)
      playTone(698.46, 0.15, 0);
      playTone(1046.50, 0.35, 0.12);
    } catch (e) {
      console.warn('Audio Context block or unsupported:', e);
    }
  };

  const fetchKitchenOrders = useCallback(async () => {
    if (!token) return;
    try {
      const res = await fetch(apiUrl('/api/kitchen/orders'), {
        headers: { 'Authorization': `Bearer ${token}` }
      });
      if (!res.ok) {
        if (res.status === 401 || res.status === 403) {
          logout();
          navigate('/login');
        }
        throw new Error('Failed to load kitchen queue');
      }
      const data = await res.json();
      const items = Array.isArray(data) ? data : [];

      // Trigger chime only when a new pending dish arrives after initial load
      const currentPendingIds = new Set(items.filter(i => i.status === 'pending').map(i => i.id));
      if (prevPendingIds.current !== null) {
        for (const id of currentPendingIds) {
          if (!prevPendingIds.current.has(id)) {
            playNewOrderChime();
            break;
          }
        }
      }
      prevPendingIds.current = currentPendingIds;

      setQueueItems(items);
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
    fetchKitchenOrders();
    const interval = setInterval(fetchKitchenOrders, 3500);
    return () => clearInterval(interval);
  }, [token, fetchKitchenOrders]);

  const handleStartPreparing = async (itemId) => {
    setBusyItemId(itemId);
    try {
      const res = await fetch(apiUrl(`/api/kitchen/prepare/${itemId}`), {
        method: 'POST',
        headers: { 'Authorization': `Bearer ${token}` }
      });
      if (res.ok) {
        setQueueItems(prev => prev.map(item => (item.id === itemId ? { ...item, status: 'preparing' } : item)));
        if (prevPendingIds.current) prevPendingIds.current.delete(itemId);
      } else {
        const d = await res.json().catch(() => ({}));
        setError(d.error || 'Could not move dish to Preparing');
      }
    } catch (err) {
      console.error(err);
      setError('Network error updating order status');
    } finally {
      setBusyItemId(null);
    }
  };

  const handleMarkReady = async (itemId) => {
    setBusyItemId(itemId);
    try {
      const res = await fetch(apiUrl(`/api/kitchen/complete/${itemId}`), {
        method: 'POST',
        headers: { 'Authorization': `Bearer ${token}` }
      });
      if (res.ok) {
        setQueueItems(prev => prev.map(item => (item.id === itemId ? { ...item, status: 'ready_to_serve' } : item)));
        if (prevPendingIds.current) prevPendingIds.current.delete(itemId);
      } else {
        const d = await res.json().catch(() => ({}));
        setError(d.error || 'Could not mark dish Ready to Serve');
      }
    } catch (err) {
      console.error(err);
      setError('Network error updating order status');
    } finally {
      setBusyItemId(null);
    }
  };

  const handleLogout = () => {
    logout();
    navigate('/login');
  };

  const getElapsedTime = (createdTime) => {
    const elapsedMs = Date.now() - new Date(createdTime).getTime();
    const elapsedMins = Math.max(0, Math.floor(elapsedMs / 60000));
    if (elapsedMins < 1) return 'Just now';
    return `${elapsedMins} min ago`;
  };

  const formatOrderTime = (createdTime) =>
    new Date(createdTime).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

  const pendingItems = queueItems.filter(i => i.status === 'pending');
  const preparingItems = queueItems.filter(i => i.status === 'preparing');
  const readyItems = queueItems.filter(i => i.status === 'ready_to_serve');

  if (loading || authLoading) {
    return (
      <div style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', backgroundColor: 'var(--color-bg-deep)' }}>
        <div className="loading-spinner" style={{ width: '40px', height: '40px' }}></div>
      </div>
    );
  }

  const renderCard = (item, columnType) => {
    const isVeg = item.is_veg !== false && item.is_veg !== 0;
    const dotColor = isVeg ? '#10B981' : '#EF4444';
    const isBusy = busyItemId === item.id;

    return (
      <div
        key={item.id}
        className="glass-card animate-fade-in"
        style={{
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between',
          border: item.special_instructions
            ? '1px solid rgba(245,158,11,0.35)'
            : columnType === 'preparing'
              ? '1px solid rgba(212,175,55,0.3)'
              : columnType === 'ready'
                ? '1px solid rgba(16,185,129,0.28)'
                : '1px solid rgba(255,255,255,0.08)',
          padding: '18px'
        }}
      >
        <div>
          {/* Table, Floor & Time */}
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '8px', marginBottom: '10px' }}>
            <div>
              <span style={{
                fontSize: '0.76rem',
                fontWeight: 'bold',
                color: 'var(--color-primary-light)',
                background: 'rgba(212,175,55,0.1)',
                padding: '3px 9px',
                borderRadius: '6px',
                textTransform: 'uppercase',
                letterSpacing: '0.4px',
                display: 'inline-block'
              }}>
                {item.table_number ? `Table #${item.table_number}` : item.table_name} &bull; {item.floor_name || 'Dine-In'}
              </span>
              <span style={{ display: 'block', fontSize: '0.72rem', color: 'var(--color-text-muted)', marginTop: '4px' }}>
                Order #{item.order_id} &bull; {formatOrderTime(item.created_at)}
              </span>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: '4px', color: 'var(--color-text-secondary)', fontSize: '0.74rem', whiteSpace: 'nowrap' }}>
              <Clock size={12} />
              <span>{getElapsedTime(item.created_at)}</span>
            </div>
          </div>

          {/* Dish Name, Veg/Non-Veg, Portion Variant, Add-ons & Quantity */}
          <div style={{ marginBottom: '12px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <span
                title={isVeg ? 'Vegetarian' : 'Non-Vegetarian'}
                style={{
                  width: '13px', height: '13px', borderRadius: '2px', border: `1.5px solid ${dotColor}`,
                  display: 'inline-flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0
                }}
              >
                <span style={{ width: '6px', height: '6px', borderRadius: '50%', background: dotColor }} />
              </span>
              <h3 style={{ fontSize: '1.15rem', color: '#fff', fontWeight: 'bold', lineHeight: 1.25 }}>
                {item.menu_item_name}
              </h3>
            </div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', marginTop: '7px', alignItems: 'center' }}>
              <div style={{
                display: 'inline-flex',
                alignItems: 'center',
                background: 'rgba(255,255,255,0.06)',
                borderRadius: '4px',
                padding: '3px 10px',
                fontSize: '0.9rem',
                fontWeight: 'bold',
                color: 'var(--color-primary-light)'
              }}>
                Qty: {item.quantity}
              </div>
              {item.variant_label && item.variant_label !== 'Regular' && (
                <div style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  background: 'rgba(212,175,55,0.16)',
                  border: '1px solid rgba(212,175,55,0.45)',
                  borderRadius: '4px',
                  padding: '3px 10px',
                  fontSize: '0.84rem',
                  fontWeight: 'bold',
                  color: 'var(--color-primary-light)'
                }}>
                  Portion: {item.variant_label}
                </div>
              )}
            </div>

            {Array.isArray(item.addons) && item.addons.length > 0 && (
              <div style={{
                marginTop: '8px',
                background: 'rgba(245,158,11,0.14)',
                border: '1px solid rgba(245,158,11,0.45)',
                borderRadius: '6px',
                padding: '6px 10px',
                fontSize: '0.82rem',
                fontWeight: '700',
                color: '#FCD34D'
              }}>
                ADD-ON: {item.addons.map((a) => a.name).join(', ')}
              </div>
            )}
          </div>

          {/* Special Instructions */}
          {item.special_instructions && (
            <div style={{
              background: 'rgba(245,158,11,0.08)',
              border: '1px solid rgba(245,158,11,0.25)',
              borderRadius: '8px',
              padding: '9px 11px',
              marginBottom: '14px',
              display: 'flex',
              alignItems: 'flex-start',
              gap: '8px'
            }}>
              <AlertCircle size={14} style={{ color: 'var(--color-warning)', marginTop: '2px', flexShrink: 0 }} />
              <div style={{ fontSize: '0.8rem', color: 'var(--color-warning)', fontWeight: '500' }}>
                <span style={{ textTransform: 'uppercase', fontSize: '0.68rem', display: 'block', fontWeight: 'bold', opacity: 0.85 }}>Chef Note:</span>
                {item.special_instructions}
              </div>
            </div>
          )}
        </div>

        {/* Status Transition Action */}
        {columnType === 'pending' && (
          <button
            type="button"
            disabled={isBusy}
            onClick={() => handleStartPreparing(item.id)}
            style={{
              width: '100%',
              background: 'linear-gradient(135deg, #F59E0B 0%, #D97706 100%)',
              color: '#000',
              padding: '11px 0',
              borderRadius: 'var(--border-radius-md)',
              fontWeight: 'bold',
              fontSize: '0.88rem',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '6px'
            }}
          >
            <Play size={15} /> {isBusy ? 'Updating...' : 'Start Preparing'}
          </button>
        )}

        {columnType === 'preparing' && (
          <button
            type="button"
            disabled={isBusy}
            onClick={() => handleMarkReady(item.id)}
            style={{
              width: '100%',
              background: 'linear-gradient(135deg, var(--color-primary) 0%, var(--color-primary-dark) 100%)',
              color: '#000',
              padding: '11px 0',
              borderRadius: 'var(--border-radius-md)',
              fontWeight: 'bold',
              fontSize: '0.88rem',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '6px',
              boxShadow: '0 4px 15px rgba(212,175,55,0.18)'
            }}
          >
            <Check size={16} /> {isBusy ? 'Updating...' : 'Mark Ready to Serve'}
          </button>
        )}

        {columnType === 'ready' && (
          <div style={{
            width: '100%',
            background: 'rgba(16,185,129,0.1)',
            border: '1px solid rgba(16,185,129,0.28)',
            color: 'var(--color-success)',
            padding: '9px 0',
            borderRadius: 'var(--border-radius-md)',
            fontWeight: '600',
            fontSize: '0.82rem',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: '6px'
          }}>
            <CheckCircle2 size={15} /> Ready — Awaiting Waiter Pickup
          </div>
        )}
      </div>
    );
  };

  return (
    <div style={{
      backgroundColor: 'var(--color-bg-deep)',
      minHeight: '100vh',
      display: 'flex',
      flexDirection: 'column'
    }}>
      {/* Kitchen Top Banner */}
      <header style={{
        background: 'var(--color-bg-surface)',
        padding: '16px 24px',
        borderBottom: '1px solid rgba(212,175,55,0.15)',
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'center',
        flexWrap: 'wrap',
        gap: '12px'
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '16px', flexWrap: 'wrap' }}>
          <img
            src="/five-guyz-logo.png"
            alt="Five Guyz – Mandi & Family Restaurant"
            style={{ height: '48px', width: 'auto', maxWidth: '210px', objectFit: 'contain', display: 'block' }}
          />
          <div style={{ borderLeft: '1px solid rgba(212,175,55,0.25)', paddingLeft: '14px' }}>
            <h1 className="font-luxury" style={{ color: 'var(--color-primary-light)', fontSize: '1.15rem', margin: 0 }}>Kitchen Display</h1>
            <p style={{ color: 'var(--color-text-secondary)', fontSize: '0.78rem', letterSpacing: '1px', textTransform: 'uppercase' }}>
              Live Cooking Screen &bull; {user?.name}
            </p>
          </div>
        </div>

        {/* Live status counts + Logout */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
          <div style={{ background: 'rgba(245,158,11,0.1)', border: '1px solid rgba(245,158,11,0.25)', padding: '6px 12px', borderRadius: '8px', fontSize: '0.82rem', color: '#F59E0B' }}>
            Pending: <strong>{pendingItems.length}</strong>
          </div>
          <div style={{ background: 'rgba(212,175,55,0.1)', border: '1px solid rgba(212,175,55,0.25)', padding: '6px 12px', borderRadius: '8px', fontSize: '0.82rem', color: 'var(--color-primary-light)' }}>
            Preparing: <strong>{preparingItems.length}</strong>
          </div>
          <div style={{ background: 'rgba(16,185,129,0.1)', border: '1px solid rgba(16,185,129,0.25)', padding: '6px 12px', borderRadius: '8px', fontSize: '0.82rem', color: 'var(--color-success)' }}>
            Ready: <strong>{readyItems.length}</strong>
          </div>

          <button onClick={handleLogout} className="btn-secondary" style={{ display: 'flex', gap: '8px', padding: '8px 14px', border: '1px solid rgba(239,68,68,0.25)', color: 'var(--color-danger)' }}>
            <LogOut size={16} /> Logout
          </button>
        </div>
      </header>

      {error && (
        <div style={{
          background: 'rgba(239, 68, 68, 0.1)',
          border: '1px solid rgba(239, 68, 68, 0.25)',
          color: 'var(--color-danger)',
          padding: '10px',
          fontSize: '0.85rem',
          textAlign: 'center'
        }}>
          {error}
        </div>
      )}

      {/* Main 3-Stage Kitchen Board */}
      <main style={{ flex: 1, padding: '24px', overflowY: 'auto' }}>
        {queueItems.length === 0 ? (
          <div style={{
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            height: '60vh',
            color: 'var(--color-text-muted)',
            textAlign: 'center'
          }}>
            <Flame size={64} style={{ color: 'var(--color-primary-dark)', opacity: 0.15, marginBottom: '16px' }} />
            <h2 className="font-luxury" style={{ fontSize: '1.5rem', color: 'var(--color-text-secondary)', marginBottom: '8px' }}>Kitchen Queue Clear</h2>
            <p style={{ maxWidth: '400px', fontSize: '0.9rem' }}>No active orders. New dine-in table orders will appear here automatically.</p>
          </div>
        ) : (
          <div className="kitchen-board-grid">
            {/* Column 1: Pending */}
            <section style={{ background: 'rgba(255,255,255,0.015)', border: '1px solid rgba(245,158,11,0.18)', borderRadius: '16px', padding: '16px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '14px', paddingBottom: '10px', borderBottom: '1px solid rgba(245,158,11,0.15)' }}>
                <h2 className="font-luxury" style={{ fontSize: '1.15rem', color: '#F59E0B', margin: 0 }}>1. Pending</h2>
                <span className="status-tag pending" style={{ fontSize: '0.75rem' }}>{pendingItems.length}</span>
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
                {pendingItems.length === 0 ? (
                  <p style={{ color: 'var(--color-text-muted)', fontSize: '0.84rem', textAlign: 'center', padding: '24px 0' }}>No new pending dishes.</p>
                ) : (
                  pendingItems.map(item => renderCard(item, 'pending'))
                )}
              </div>
            </section>

            {/* Column 2: Preparing */}
            <section style={{ background: 'rgba(255,255,255,0.015)', border: '1px solid rgba(212,175,55,0.22)', borderRadius: '16px', padding: '16px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '14px', paddingBottom: '10px', borderBottom: '1px solid rgba(212,175,55,0.15)' }}>
                <h2 className="font-luxury" style={{ fontSize: '1.15rem', color: 'var(--color-primary-light)', margin: 0 }}>2. Preparing</h2>
                <span style={{ background: 'rgba(212,175,55,0.15)', color: 'var(--color-primary-light)', border: '1px solid rgba(212,175,55,0.3)', padding: '3px 10px', borderRadius: '9999px', fontSize: '0.75rem', fontWeight: 'bold' }}>
                  {preparingItems.length}
                </span>
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
                {preparingItems.length === 0 ? (
                  <p style={{ color: 'var(--color-text-muted)', fontSize: '0.84rem', textAlign: 'center', padding: '24px 0' }}>No dishes currently cooking.</p>
                ) : (
                  preparingItems.map(item => renderCard(item, 'preparing'))
                )}
              </div>
            </section>

            {/* Column 3: Ready to Serve */}
            <section style={{ background: 'rgba(255,255,255,0.015)', border: '1px solid rgba(16,185,129,0.2)', borderRadius: '16px', padding: '16px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '14px', paddingBottom: '10px', borderBottom: '1px solid rgba(16,185,129,0.15)' }}>
                <h2 className="font-luxury" style={{ fontSize: '1.15rem', color: 'var(--color-success)', margin: 0 }}>3. Ready to Serve</h2>
                <span className="status-tag active" style={{ fontSize: '0.75rem' }}>{readyItems.length}</span>
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
                {readyItems.length === 0 ? (
                  <p style={{ color: 'var(--color-text-muted)', fontSize: '0.84rem', textAlign: 'center', padding: '24px 0' }}>No dishes waiting in pickup window.</p>
                ) : (
                  readyItems.map(item => renderCard(item, 'ready'))
                )}
              </div>
            </section>
          </div>
        )}
      </main>
    </div>
  );
};

export default KitchenDashboard;
