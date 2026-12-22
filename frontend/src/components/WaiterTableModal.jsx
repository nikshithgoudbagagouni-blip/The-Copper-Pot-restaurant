import React, { useState, useEffect, useCallback } from 'react';
import { X, Receipt, Plus, Minus, Search, ShoppingBag, Check } from 'lucide-react';
import { apiUrl } from '../config/api';

const STATUS_BADGE = {
  pending: { label: 'Pending', cls: 'pending' },
  preparing: { label: 'Preparing', cls: 'pending' },
  ready_to_serve: { label: 'Ready', cls: 'ready' },
  served: { label: 'Served', cls: 'active' }
};

const WaiterTableModal = ({ tableId, token, onClose, onUpdated, onServeItem }) => {
  const [tab, setTab] = useState('bill'); // 'bill' | 'order'
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  // Order builder state
  const [activeCat, setActiveCat] = useState('all');
  const [search, setSearch] = useState('');
  const [cart, setCart] = useState([]); // [{ key, item, variant, addons, unitPrice, quantity, instructions }]
  const [selectedVariantByDish, setSelectedVariantByDish] = useState({});
  const [selectedAddonsByDish, setSelectedAddonsByDish] = useState({});
  const [submitting, setSubmitting] = useState(false);

  const loadTableDetail = useCallback(async () => {
    if (!tableId || !token) return;
    try {
      const res = await fetch(apiUrl(`/api/waiter/tables/${tableId}/bill`), {
        headers: { 'Authorization': `Bearer ${token}` }
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Could not load table details');
      setData(json);
      setError('');
    } catch (err) {
      setError(err.message || 'Failed to load table details');
    } finally {
      setLoading(false);
    }
  }, [tableId, token]);

  useEffect(() => {
    setLoading(true);
    setCart([]);
    setNotice('');
    setError('');
    loadTableDetail();
  }, [loadTableDetail]);

  if (!tableId) return null;

  const getActiveVariant = (dish) => {
    const vars = Array.isArray(dish?.variants) ? dish.variants.filter((v) => v.is_available !== false) : [];
    if (!vars.length) return null;
    const pickedId = selectedVariantByDish[dish.id];
    return vars.find((v) => v.id === pickedId) || vars[0];
  };

  const getActiveAddons = (dish) => {
    const avail = Array.isArray(dish?.addons) ? dish.addons.filter((a) => a.is_available !== false) : [];
    const pickedIds = selectedAddonsByDish[dish.id] || [];
    return avail.filter((a) => pickedIds.includes(a.id));
  };

  const makeCartKey = (dishId, variantId, addonIds) => {
    const sorted = [...(addonIds || [])].sort((a, b) => a - b).join(',');
    return `${dishId}::${variantId || 'base'}::${sorted}`;
  };

  const toggleDishAddon = (dishId, addonId) => {
    setSelectedAddonsByDish((prev) => {
      const cur = prev[dishId] || [];
      const next = cur.includes(addonId) ? cur.filter((id) => id !== addonId) : [...cur, addonId];
      return { ...prev, [dishId]: next };
    });
  };

  const addDish = (dish) => {
    const variant = getActiveVariant(dish);
    const addons = getActiveAddons(dish);
    const addonIds = addons.map((a) => a.id);
    const key = makeCartKey(dish.id, variant ? variant.id : null, addonIds);
    const base = variant ? Number(variant.price) : Number(dish.price || 0);
    const addonSum = addons.reduce((s, a) => s + Number(a.price || 0), 0);
    const unitPrice = Math.round((base + addonSum) * 100) / 100;

    setCart((prev) => {
      const idx = prev.findIndex((c) => c.key === key);
      if (idx !== -1) {
        const next = [...prev];
        next[idx] = { ...next[idx], quantity: next[idx].quantity + 1 };
        return next;
      }
      return [...prev, { key, item: dish, variant, addons, unitPrice, quantity: 1, instructions: '' }];
    });
  };

  const adjustQty = (cartKey, delta) => {
    setCart((prev) => prev
      .map((c) => (c.key === cartKey ? { ...c, quantity: c.quantity + delta } : c))
      .filter((c) => c.quantity > 0));
  };

  const updateInstructions = (cartKey, text) => {
    setCart((prev) => prev.map((c) => (c.key === cartKey ? { ...c, instructions: text } : c)));
  };

  const handlePlaceOrder = async () => {
    if (cart.length === 0) return;
    setSubmitting(true);
    setError('');
    setNotice('');
    try {
      const res = await fetch(apiUrl('/api/waiter/order'), {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({
          table_id: tableId,
          items: cart.map((c) => ({
            menu_item_id: c.item.id,
            variant_id: c.variant ? c.variant.id : null,
            addon_ids: (c.addons || []).map((a) => a.id),
            quantity: c.quantity,
            special_instructions: c.instructions.trim()
          }))
        })
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Failed to submit order');

      setCart([]);
      setNotice(`Order #${json.order_id} sent to kitchen!`);
      setTab('bill');
      await loadTableDetail();
      if (onUpdated) onUpdated();
    } catch (err) {
      setError(err.message || 'Could not place order');
    } finally {
      setSubmitting(false);
    }
  };

  const handleRequestFinalBill = async () => {
    setSubmitting(true);
    setError('');
    setNotice('');
    try {
      const res = await fetch(apiUrl(`/api/waiter/request-bill/${tableId}`), {
        method: 'POST',
        headers: { 'Authorization': `Bearer ${token}` }
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Could not request bill');

      setNotice('Final bill requested! Admin billing counter has been notified.');
      await loadTableDetail();
      if (onUpdated) onUpdated();
    } catch (err) {
      setError(err.message || 'Could not request final bill');
    } finally {
      setSubmitting(false);
    }
  };

  const handleServeInline = async (itemId) => {
    if (onServeItem) await onServeItem(itemId);
    await loadTableDetail();
  };

  const filteredMenu = (data?.menuItems || []).filter(m => {
    const matchCat = activeCat === 'all' || m.category_id === parseInt(activeCat, 10);
    const matchSearch = m.name.toLowerCase().includes(search.toLowerCase());
    return matchCat && matchSearch;
  });

  const cartSubtotal = cart.reduce((sum, c) => sum + (c.unitPrice ?? c.item.price) * c.quantity, 0);

  return (
    <div
      style={{
        position: 'fixed', top: 0, left: 0, right: 0, bottom: 0,
        backgroundColor: 'rgba(0,0,0,0.85)', display: 'flex',
        alignItems: 'flex-end', justifyContent: 'center', zIndex: 500
      }}
      onClick={onClose}
    >
      <div
        className="animate-fade-in"
        style={{
          width: '100%', maxWidth: '520px', maxHeight: '92vh',
          backgroundColor: 'var(--color-bg-surface)',
          borderTopLeftRadius: '22px', borderTopRightRadius: '22px',
          borderTop: '2px solid var(--color-primary)',
          padding: '20px', display: 'flex', flexDirection: 'column'
        }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' }}>
          <div>
            <h3 className="font-luxury" style={{ color: '#fff', fontSize: '1.25rem', margin: 0 }}>
              {data?.table?.name || 'Assigned Table'}
              {data?.table?.table_number ? ` (#${data.table.table_number})` : ''}
            </h3>
            <span style={{ fontSize: '0.78rem', color: 'var(--color-text-secondary)' }}>
              {data?.floor?.name || 'Dining Section'}
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            style={{ background: 'rgba(255,255,255,0.06)', padding: '6px', borderRadius: '50%', color: 'var(--color-text-secondary)' }}
            aria-label="Close Table Modal"
          >
            <X size={18} />
          </button>
        </div>

        {/* Tab Toggle */}
        <div style={{ display: 'flex', gap: '6px', background: 'rgba(255,255,255,0.03)', padding: '4px', borderRadius: '10px', marginBottom: '12px' }}>
          {[
            { id: 'bill', label: 'Running Bill & Dishes', icon: Receipt },
            { id: 'order', label: `Add Order${cart.length ? ` (${cart.reduce((s, c) => s + c.quantity, 0)})` : ''}`, icon: ShoppingBag }
          ].map((t) => {
            const Icon = t.icon;
            const active = tab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id)}
                style={{
                  flex: 1, padding: '8px 10px', borderRadius: '8px', fontSize: '0.82rem', fontWeight: '600',
                  display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '6px',
                  background: active ? 'linear-gradient(135deg, var(--color-primary) 0%, var(--color-primary-dark) 100%)' : 'transparent',
                  color: active ? '#000' : 'var(--color-text-secondary)'
                }}
              >
                <Icon size={14} /> {t.label}
              </button>
            );
          })}
        </div>

        {error && (
          <div style={{ background: 'rgba(239,68,68,0.1)', border: '1px solid rgba(239,68,68,0.25)', color: 'var(--color-danger)', padding: '8px 12px', borderRadius: '8px', fontSize: '0.8rem', marginBottom: '10px' }}>
            {error}
          </div>
        )}
        {notice && (
          <div style={{ background: 'rgba(16,185,129,0.1)', border: '1px solid rgba(16,185,129,0.25)', color: 'var(--color-success)', padding: '8px 12px', borderRadius: '8px', fontSize: '0.8rem', marginBottom: '10px', display: 'flex', alignItems: 'center', gap: '6px' }}>
            <Check size={14} /> {notice}
          </div>
        )}

        {loading ? (
          <div style={{ padding: '48px 0', display: 'flex', justifyContent: 'center' }}>
            <div className="loading-spinner" />
          </div>
        ) : tab === 'bill' ? (
          /* TAB 1: RUNNING BILL & ORDERED DISHES */
          <div style={{ flex: 1, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '12px' }}>
            {!data?.openBill ? (
              <div style={{ textAlign: 'center', padding: '36px 16px', color: 'var(--color-text-muted)' }}>
                <Receipt size={32} style={{ color: 'var(--color-primary)', opacity: 0.25, marginBottom: '8px' }} />
                <p style={{ fontSize: '0.88rem', marginBottom: '14px' }}>Table is currently vacant with no open bill.</p>
                <button type="button" onClick={() => setTab('order')} className="btn-primary" style={{ padding: '10px 20px', fontSize: '0.85rem' }}>
                  <Plus size={15} /> Place First Order
                </button>
              </div>
            ) : (
              <>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', background: 'rgba(212,175,55,0.06)', border: '1px solid rgba(212,175,55,0.2)', borderRadius: '8px', padding: '8px 12px', fontSize: '0.8rem' }}>
                  <span style={{ color: 'var(--color-primary-light)', fontWeight: '600' }}>Running Bill #{data.openBill.id}</span>
                  <span className={`status-tag ${data.openBill.status === 'bill_requested' ? 'ready' : 'pending'}`} style={{ fontSize: '0.7rem', padding: '2px 8px' }}>
                    {data.openBill.status === 'bill_requested' ? 'Bill Requested' : 'Open'}
                  </span>
                </div>

                {/* Ordered items list */}
                <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                  {(data.items || []).map((item) => {
                    const st = STATUS_BADGE[item.status] || STATUS_BADGE.pending;
                    return (
                      <div key={item.id} style={{ background: 'rgba(255,255,255,0.02)', border: '1px solid rgba(255,255,255,0.05)', borderRadius: '8px', padding: '10px 12px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px' }}>
                        <div style={{ minWidth: 0, flex: 1 }}>
                          <div style={{ color: '#fff', fontSize: '0.88rem', fontWeight: '600' }}>
                            {item.name}
                            {item.variant_label && item.variant_label !== 'Regular' && (
                              <span style={{ color: 'var(--color-primary-light)', fontSize: '0.76rem', marginLeft: '5px' }}>
                                ({item.variant_label})
                              </span>
                            )}{' '}
                            <span style={{ color: 'var(--color-primary)' }}>&times;{item.quantity}</span>
                          </div>
                          {Array.isArray(item.addons) && item.addons.length > 0 && (
                            <div style={{ fontSize: '0.73rem', color: '#FCD34D', fontWeight: '600', marginTop: '2px' }}>
                              + {item.addons.map((a) => `${a.name} (₹${a.price})`).join(', ')}
                            </div>
                          )}
                          {item.special_instructions && (
                            <div style={{ fontSize: '0.74rem', color: 'var(--color-warning)', fontStyle: 'italic', marginTop: '2px' }}>
                              &ldquo;{item.special_instructions}&rdquo;
                            </div>
                          )}
                        </div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                          <span style={{ fontSize: '0.84rem', color: '#fff', fontWeight: '600' }}>₹{parseFloat(item.amount || 0).toFixed(2)}</span>
                          {item.status === 'ready_to_serve' ? (
                            <button
                              type="button"
                              onClick={() => handleServeInline(item.id)}
                              style={{ background: 'var(--color-success)', color: '#000', fontWeight: 'bold', padding: '4px 10px', borderRadius: '6px', fontSize: '0.72rem' }}
                            >
                              Serve
                            </button>
                          ) : (
                            <span className={`status-tag ${st.cls}`} style={{ fontSize: '0.66rem', padding: '2px 7px' }}>{st.label}</span>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* GST Totals */}
                <div style={{ borderTop: '1px dashed rgba(255,255,255,0.12)', paddingTop: '10px', fontSize: '0.83rem', color: 'var(--color-text-secondary)', display: 'flex', flexDirection: 'column', gap: '4px' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                    <span>Subtotal</span><span style={{ color: '#fff' }}>₹{parseFloat(data.openBill.subtotal).toFixed(2)}</span>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                    <span>CGST (2.5%)</span><span>₹{parseFloat(data.openBill.cgst).toFixed(2)}</span>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                    <span>SGST (2.5%)</span><span>₹{parseFloat(data.openBill.sgst).toFixed(2)}</span>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', borderTop: '1px solid rgba(255,255,255,0.08)', paddingTop: '6px', fontSize: '1rem', fontWeight: 'bold' }}>
                    <span style={{ color: '#fff' }}>Grand Total</span>
                    <span style={{ color: 'var(--color-primary)' }}>₹{parseFloat(data.openBill.grand_total).toFixed(2)}</span>
                  </div>
                </div>

                {/* Bill actions */}
                <div style={{ display: 'flex', gap: '8px', marginTop: '4px' }}>
                  <button type="button" onClick={() => setTab('order')} className="btn-secondary" style={{ flex: 1, padding: '10px 0', fontSize: '0.82rem' }}>
                    <Plus size={14} /> Add Order
                  </button>
                  <button
                    type="button"
                    onClick={handleRequestFinalBill}
                    disabled={submitting || data.openBill.status === 'bill_requested'}
                    className="btn-primary"
                    style={{ flex: 1, padding: '10px 0', fontSize: '0.82rem' }}
                  >
                    {data.openBill.status === 'bill_requested' ? 'Bill Requested' : 'Request Final Bill'}
                  </button>
                </div>
              </>
            )}
          </div>
        ) : (
          /* TAB 2: WAITER ORDER PLACEMENT FOR ASSIGNED TABLE */
          <div style={{ flex: 1, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '10px' }}>
            {/* Search & Categories */}
            <div style={{ position: 'relative' }}>
              <Search size={15} style={{ position: 'absolute', left: '12px', top: '12px', color: 'var(--color-text-muted)' }} />
              <input
                type="text"
                className="form-input"
                placeholder="Search dishes..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                style={{ paddingLeft: '36px', height: '38px', fontSize: '0.85rem' }}
              />
            </div>

            <div style={{ display: 'flex', gap: '6px', overflowX: 'auto', paddingBottom: '4px', scrollbarWidth: 'none' }}>
              <button
                type="button"
                onClick={() => setActiveCat('all')}
                style={{
                  padding: '5px 12px', borderRadius: '9999px', fontSize: '0.76rem', fontWeight: '600', whiteSpace: 'nowrap',
                  background: activeCat === 'all' ? 'var(--color-primary)' : 'rgba(255,255,255,0.04)',
                  color: activeCat === 'all' ? '#000' : 'var(--color-text-secondary)'
                }}
              >
                All
              </button>
              {(data?.categories || []).map(c => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => setActiveCat(c.id.toString())}
                  style={{
                    padding: '5px 12px', borderRadius: '9999px', fontSize: '0.76rem', fontWeight: '600', whiteSpace: 'nowrap',
                    background: activeCat === c.id.toString() ? 'var(--color-primary)' : 'rgba(255,255,255,0.04)',
                    color: activeCat === c.id.toString() ? '#000' : 'var(--color-text-secondary)'
                  }}
                >
                  {c.name}
                </button>
              ))}
            </div>

            {/* Menu List */}
            <div style={{ flex: 1, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '8px', maxHeight: '280px' }}>
              {filteredMenu.map(dish => {
                const vars = Array.isArray(dish.variants) ? dish.variants.filter((v) => v.is_available !== false) : [];
                const dishAddons = Array.isArray(dish.addons) ? dish.addons.filter((a) => a.is_available !== false) : [];
                const activeVar = getActiveVariant(dish);
                const activeAddons = getActiveAddons(dish);
                const curKey = makeCartKey(dish.id, activeVar ? activeVar.id : null, activeAddons.map((a) => a.id));
                const inCart = cart.find((c) => c.key === curKey);
                const displayUnitPrice = (activeVar ? Number(activeVar.price) : Number(dish.price || 0))
                  + activeAddons.reduce((s, a) => s + Number(a.price || 0), 0);
                const isVeg = dish.is_veg !== false && dish.is_veg !== 0;
                const dotColor = isVeg ? '#10B981' : '#EF4444';
                return (
                  <div key={dish.id} style={{ background: 'rgba(255,255,255,0.02)', border: '1px solid rgba(255,255,255,0.05)', borderRadius: '8px', padding: '10px 12px', opacity: dish.is_available ? 1 : 0.5 }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px' }}>
                      <div style={{ minWidth: 0, flex: 1 }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                          <span style={{ width: '10px', height: '10px', borderRadius: '2px', border: `1.5px solid ${dotColor}`, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                            <span style={{ width: '5px', height: '5px', borderRadius: '50%', background: dotColor }} />
                          </span>
                          <span style={{ color: '#fff', fontSize: '0.88rem', fontWeight: '600' }}>{dish.name}</span>
                        </div>
                        <span style={{ color: 'var(--color-primary)', fontSize: '0.8rem', fontWeight: 'bold' }}>₹{displayUnitPrice}</span>
                      </div>

                      {!dish.is_available ? (
                        <span className="status-tag disabled" style={{ fontSize: '0.68rem', padding: '2px 8px' }}>Out of Stock</span>
                      ) : inCart ? (
                        <div style={{ display: 'flex', alignItems: 'center', gap: '6px', background: 'rgba(212,175,55,0.12)', border: '1px solid var(--color-primary)', borderRadius: '6px', padding: '2px 4px' }}>
                          <button type="button" onClick={() => adjustQty(curKey, -1)} style={{ padding: '4px 6px', color: '#fff' }}><Minus size={13} /></button>
                          <span style={{ color: '#fff', fontWeight: 'bold', fontSize: '0.85rem', minWidth: '18px', textAlign: 'center' }}>{inCart.quantity}</span>
                          <button type="button" onClick={() => adjustQty(curKey, 1)} style={{ padding: '4px 6px', color: '#fff' }}><Plus size={13} /></button>
                        </div>
                      ) : (
                        <button type="button" onClick={() => addDish(dish)} className="btn-outline-gold" style={{ padding: '4px 12px', fontSize: '0.76rem', borderRadius: '6px' }}>
                          <Plus size={13} /> Add
                        </button>
                      )}
                    </div>

                    {/* Inline Portion Selector for multi-variant dishes */}
                    {vars.length > 1 && (
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '5px', marginTop: '7px' }}>
                        {vars.map((v) => {
                          const picked = activeVar && activeVar.id === v.id;
                          return (
                            <button
                              key={v.id}
                              type="button"
                              onClick={() => setSelectedVariantByDish((prev) => ({ ...prev, [dish.id]: v.id }))}
                              style={{
                                padding: '3px 8px', borderRadius: '5px', fontSize: '0.7rem', fontWeight: '600',
                                background: picked ? 'var(--color-primary)' : 'rgba(255,255,255,0.04)',
                                color: picked ? '#000' : 'var(--color-text-secondary)',
                                border: picked ? '1px solid var(--color-primary)' : '1px solid rgba(255,255,255,0.1)'
                              }}
                            >
                              {v.label} ₹{v.price}
                            </button>
                          );
                        })}
                      </div>
                    )}

                    {/* Optional Add-ons (e.g. Soup 1 by 2 Split +₹10) */}
                    {dishAddons.length > 0 && (
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '5px', marginTop: '6px' }}>
                        {dishAddons.map((a) => {
                          const checked = activeAddons.some((x) => x.id === a.id);
                          return (
                            <button
                              key={a.id}
                              type="button"
                              onClick={() => toggleDishAddon(dish.id, a.id)}
                              style={{
                                padding: '3px 8px', borderRadius: '5px', fontSize: '0.7rem', fontWeight: '600',
                                background: checked ? 'rgba(245,158,11,0.22)' : 'rgba(255,255,255,0.03)',
                                color: checked ? '#FCD34D' : 'var(--color-text-secondary)',
                                border: checked ? '1px solid #F59E0B' : '1px solid rgba(255,255,255,0.1)'
                              }}
                            >
                              {checked ? '✓ ' : '+ '}{a.name} (+₹{a.price})
                            </button>
                          );
                        })}
                      </div>
                    )}

                    {inCart && (
                      <input
                        type="text"
                        className="form-input"
                        placeholder="Special instructions (optional)..."
                        value={inCart.instructions}
                        onChange={(e) => updateInstructions(curKey, e.target.value)}
                        style={{ marginTop: '8px', padding: '6px 10px', fontSize: '0.78rem' }}
                      />
                    )}
                  </div>
                );
              })}
            </div>

            {/* Submit Waiter Order */}
            {cart.length > 0 && (
              <div style={{ borderTop: '1px solid rgba(255,255,255,0.08)', paddingTop: '10px' }}>
                <button
                  type="button"
                  disabled={submitting}
                  onClick={handlePlaceOrder}
                  className="btn-primary"
                  style={{ width: '100%', padding: '12px 0', fontSize: '0.88rem' }}
                >
                  {submitting ? 'Sending Order...' : `Send Order to Kitchen • ₹${cartSubtotal.toFixed(2)} (+GST)`}
                </button>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};

export default WaiterTableModal;
