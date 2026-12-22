import React, { useState, useEffect, useCallback } from 'react';
import { useParams } from 'react-router-dom';
import { apiUrl } from '../config/api';
import { 
  Search, ShoppingBag, PhoneCall, Receipt, Plus, Minus, X, Check, 
  Clock, Utensils, Sparkles, AlertCircle
} from 'lucide-react';

const CustomerMenu = () => {
  const { qr_code_key } = useParams();

  // Table and restaurant states
  const [tableInfo, setTableInfo] = useState(null);
  const [floorInfo, setFloorInfo] = useState(null);
  const [assignedWaiter, setAssignedWaiter] = useState(null);
  const [tableToken, setTableToken] = useState(null);
  const [categories, setCategories] = useState([]);
  const [menuItems, setMenuItems] = useState([]);
  const [activeCategory, setActiveCategory] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');

  // Cart & Item Customization modal
  const [cart, setCart] = useState([]);
  const [isCartOpen, setIsCartOpen] = useState(false);
  const [selectedItem, setSelectedItem] = useState(null); // for item detail & customization modal
  const [selectedVariantId, setSelectedVariantId] = useState(null);
  const [selectedAddonIds, setSelectedAddonIds] = useState([]);
  const [quantity, setQuantity] = useState(1);
  const [specialInstructions, setSpecialInstructions] = useState('');
  const [selectedChips, setSelectedChips] = useState([]);

  // Running Bill & Live Order Tracking states
  const [runningBill, setRunningBill] = useState(null);
  const [billItems, setBillItems] = useState([]);
  const [isBillSummaryOpen, setIsBillSummaryOpen] = useState(false);

  // Status & Notification states
  const [toasts, setToasts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [tableError, setTableError] = useState('');
  const [orderSuccessOverlay, setOrderSuccessOverlay] = useState(null); // { orderId }
  const [isCallingWaiter, setIsCallingWaiter] = useState(false);
  const [isRequestingBill, setIsRequestingBill] = useState(false);
  const [isPlacingOrder, setIsPlacingOrder] = useState(false);

  const QUICK_CUSTOM_CHIPS = [
    'Less Spicy',
    'Extra Spicy',
    'No Onions',
    'Jain (No Garlic/Onion)',
    'Less Oil',
    'Extra Chutney / Dip',
    'Extra Butter'
  ];

  const addToast = useCallback((message, type = 'success') => {
    const id = Date.now() + Math.random();
    setToasts(prev => [...prev, { id, message, type }]);
    setTimeout(() => {
      setToasts(prev => prev.filter(t => t.id !== id));
    }, 3200);
  }, []);

  // 1. Fetch table-scoped categories and menu catalog (enforces table category assignments)
  const fetchTableMenu = useCallback(async () => {
    if (!qr_code_key) return;
    try {
      const res = await fetch(apiUrl(`/api/customer/table/${qr_code_key}/menu`));
      if (!res.ok) return;
      const data = await res.json();
      const nextCategories = Array.isArray(data.categories) ? data.categories : [];
      const nextMenuItems = Array.isArray(data.menuItems) ? data.menuItems : [];
      setCategories(nextCategories);
      setMenuItems(nextMenuItems);
      setActiveCategory((prev) => {
        if (prev === 'all') return prev;
        return nextCategories.some((c) => c.id.toString() === prev) ? prev : 'all';
      });
    } catch {
      addToast('Error loading restaurant menu', 'danger');
    }
  }, [qr_code_key, addToast]);

  useEffect(() => {
    setActiveCategory('all');
    fetchTableMenu();
    // Keep table-assigned menu categories & stock synchronized every 5 seconds
    const timer = setInterval(fetchTableMenu, 5000);
    return () => clearInterval(timer);
  }, [fetchTableMenu]);

  // 2. Fetch Dine-In table details and running bill status
  const fetchTableAndBill = useCallback(async () => {
    if (!qr_code_key) return;

    try {
      const res = await fetch(apiUrl(`/api/customer/table/${qr_code_key}`));
      if (!res.ok) {
        const errData = await res.json();
        throw new Error(errData.error || 'Failed to identify table');
      }
      const data = await res.json();
      setTableInfo(data.table);
      setFloorInfo(data.floor);
      setAssignedWaiter(data.assignedWaiter);
      if (data.tableToken) setTableToken(data.tableToken);
      setRunningBill(data.openBill);
      setTableError('');
    } catch (err) {
      setTableError(err.message || 'Table not found');
    } finally {
      setLoading(false);
    }
  }, [qr_code_key]);

  useEffect(() => {
    fetchTableAndBill();
    // Poll table and bill status every 5 seconds for real-time updates
    const timer = setInterval(fetchTableAndBill, 5000);
    return () => clearInterval(timer);
  }, [fetchTableAndBill]);

  // 3. Fetch bill items whenever runningBill is available/updated
  const runningBillId = runningBill?.id || null;
  const runningBillStatus = runningBill?.status || null;

  const fetchBillItems = useCallback(async () => {
    if (!runningBillId || !tableToken) {
      if (!runningBillId) setBillItems([]);
      return;
    }
    try {
      const res = await fetch(apiUrl(`/api/customer/bill/${runningBillId}`), {
        headers: { 'X-Table-Token': tableToken }
      });
      if (res.ok) {
        const data = await res.json();
        setBillItems(data.items || []);
      }
    } catch (err) {
      console.error('Error loading bill items:', err);
    }
  }, [runningBillId, tableToken]);

  useEffect(() => {
    fetchBillItems();
    if (runningBillId) {
      const timer = setInterval(fetchBillItems, 4000);
      return () => clearInterval(timer);
    }
    return undefined;
  }, [fetchBillItems, runningBillId, runningBillStatus]);

  // Handle Call Waiter
  const handleCallWaiter = async () => {
    if (!tableInfo) return;
    setIsCallingWaiter(true);
    try {
      const res = await fetch(apiUrl('/api/customer/call-waiter'), {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(tableToken ? { 'X-Table-Token': tableToken } : {})
        },
        body: JSON.stringify({ table_id: tableInfo.id, qr_code_key })
      });
      if (res.ok) {
        addToast(`Server notified! ${assignedWaiter ? assignedWaiter.name : 'Your waiter'} is heading to ${tableInfo.name}.`, 'success');
      } else {
        throw new Error();
      }
    } catch {
      addToast('Could not reach staff right now. Please notify counter.', 'danger');
    } finally {
      setIsCallingWaiter(false);
    }
  };

  // Handle Request Bill
  const handleRequestBill = async () => {
    if (!tableInfo || !runningBill) return;
    setIsRequestingBill(true);
    try {
      const res = await fetch(apiUrl('/api/customer/request-bill'), {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(tableToken ? { 'X-Table-Token': tableToken } : {})
        },
        body: JSON.stringify({ table_id: tableInfo.id, qr_code_key })
      });
      if (res.ok) {
        addToast('Invoice requested! Your server will bring the bill to your table for manual payment.', 'success');
        fetchTableAndBill();
      } else {
        throw new Error();
      }
    } catch {
      addToast('Could not request bill. Please call your server.', 'danger');
    } finally {
      setIsRequestingBill(false);
    }
  };

  // Quick Customization Chips Toggle (preserves user-typed free-text instructions)
  const toggleChip = (chip) => {
    setSelectedChips((prev) =>
      prev.includes(chip) ? prev.filter((c) => c !== chip) : [...prev, chip]
    );
  };

  // Helpers for dish variants & optional add-ons
  const getDishVariants = (item) => (Array.isArray(item?.variants) ? item.variants : []);
  const getDishAddons = (item) => (Array.isArray(item?.addons) ? item.addons.filter((a) => a.is_available !== false) : []);
  const getStartingPrice = (item) => {
    const vars = getDishVariants(item).filter((v) => v.is_available !== false);
    if (vars.length > 0) return Math.min(...vars.map((v) => Number(v.price)));
    return Number(item?.price || 0);
  };
  const getSelectedVariantObj = (item, varId) => {
    const vars = getDishVariants(item);
    if (!vars.length) return null;
    return vars.find((v) => v.id === varId) || vars.find((v) => v.is_available !== false) || vars[0];
  };
  const getModalUnitPrice = () => {
    if (!selectedItem) return 0;
    const vObj = getSelectedVariantObj(selectedItem, selectedVariantId);
    const base = vObj ? Number(vObj.price) : Number(selectedItem.price || 0);
    const addonSum = getDishAddons(selectedItem)
      .filter((a) => selectedAddonIds.includes(a.id))
      .reduce((s, a) => s + Number(a.price || 0), 0);
    return Math.round((base + addonSum) * 100) / 100;
  };

  // Toggle optional add-on (e.g., Soup 1 by 2 Split +₹10)
  const toggleAddon = (addonId) => {
    setSelectedAddonIds((prev) =>
      prev.includes(addonId) ? prev.filter((id) => id !== addonId) : [...prev, addonId]
    );
  };

  // Open item modal for portion, add-on & cooking customization
  const openCustomizationModal = (item) => {
    const vars = getDishVariants(item);
    const firstAvailable = vars.find((v) => v.is_available !== false) || vars[0] || null;
    setSelectedItem(item);
    setSelectedVariantId(firstAvailable ? firstAvailable.id : null);
    setSelectedAddonIds([]);
    setQuantity(1);
    setSpecialInstructions('');
    setSelectedChips([]);
  };

  // Add customized dish (with selected portion variant & optional add-ons) to cart
  const handleAddToCart = () => {
    if (!selectedItem) return;

    const variantObj = getSelectedVariantObj(selectedItem, selectedVariantId);
    if (getDishVariants(selectedItem).length > 1 && (!variantObj || variantObj.is_available === false)) {
      addToast('Please select an available portion size', 'danger');
      return;
    }

    const chosenAddons = getDishAddons(selectedItem)
      .filter((a) => selectedAddonIds.includes(a.id))
      .map((a) => ({ id: a.id, name: a.name, price: Number(a.price) }));

    const basePrice = variantObj ? Number(variantObj.price) : Number(selectedItem.price || 0);
    const addonTotal = chosenAddons.reduce((s, a) => s + a.price, 0);
    const unitPrice = Math.round((basePrice + addonTotal) * 100) / 100;

    const combinedInstructions = [...selectedChips, specialInstructions.trim()]
      .filter(Boolean)
      .join(', ');

    const addonKey = chosenAddons.map((a) => a.id).sort((a, b) => a - b).join(',');
    const variantKey = variantObj ? variantObj.id : 'base';

    const existingIdx = cart.findIndex(
      (c) =>
        c.item.id === selectedItem.id &&
        (c.variant ? c.variant.id : 'base') === variantKey &&
        (c.addons || []).map((a) => a.id).sort((a, b) => a - b).join(',') === addonKey &&
        c.instructions === combinedInstructions
    );

    if (existingIdx !== -1) {
      const updated = [...cart];
      updated[existingIdx].quantity += quantity;
      setCart(updated);
    } else {
      setCart((prev) => [
        ...prev,
        {
          item: selectedItem,
          variant: variantObj ? { id: variantObj.id, label: variantObj.label, price: Number(variantObj.price) } : null,
          addons: chosenAddons,
          unitPrice,
          quantity,
          instructions: combinedInstructions
        }
      ]);
    }

    const varTag = variantObj && variantObj.label !== 'Regular' ? ` (${variantObj.label})` : '';
    const addonTag = chosenAddons.length > 0 ? ` + ${chosenAddons.map((a) => a.name).join(', ')}` : '';
    addToast(`${selectedItem.name}${varTag}${addonTag} ×${quantity} added to order`, 'success');
    setSelectedItem(null);
    setSelectedVariantId(null);
    setSelectedAddonIds([]);
    setQuantity(1);
    setSpecialInstructions('');
    setSelectedChips([]);
  };

  const updateCartQty = (idx, amount) => {
    const updated = [...cart];
    updated[idx].quantity += amount;
    if (updated[idx].quantity <= 0) {
      updated.splice(idx, 1);
    }
    setCart(updated);
  };

  // Place Order (Associates with Running Table Bill; server validates dish, variant, add-ons & price)
  const handlePlaceOrder = async () => {
    if (cart.length === 0 || !tableInfo || isPlacingOrder) return;
    setIsPlacingOrder(true);

    const itemsPayload = cart.map((c) => ({
      menu_item_id: c.item.id,
      variant_id: c.variant ? c.variant.id : null,
      addon_ids: (c.addons || []).map((a) => a.id),
      quantity: c.quantity,
      special_instructions: c.instructions
    }));

    try {
      const body = {
        table_id: tableInfo.id,
        qr_code_key,
        items: itemsPayload
      };

      const res = await fetch(apiUrl('/api/customer/order'), {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(tableToken ? { 'X-Table-Token': tableToken } : {})
        },
        body: JSON.stringify(body)
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to place order');

      setCart([]);
      setIsCartOpen(false);
      fetchTableAndBill();

      setOrderSuccessOverlay({
        orderId: data.order_id
      });

      addToast('Order successfully sent to kitchen!', 'success');
    } catch (err) {
      addToast(err.message || 'Failed to send order', 'danger');
    } finally {
      setIsPlacingOrder(false);
    }
  };

  // Tax calculations (preview; server calculates authoritative GST totals)
  const getSubtotal = () => cart.reduce((sum, c) => sum + ((c.unitPrice ?? c.item.price) * c.quantity), 0);
  const getCGST = (sub) => sub * 0.025;
  const getSGST = (sub) => sub * 0.025;
  const getGrandTotal = (sub) => sub + getCGST(sub) + getSGST(sub);

  // Filtered menu
  const filteredItems = menuItems.filter(item => {
    const matchesSearch = 
      item.name.toLowerCase().includes(searchQuery.toLowerCase()) || 
      (item.description && item.description.toLowerCase().includes(searchQuery.toLowerCase()));
    const matchesCategory = activeCategory === 'all' || item.category_id === parseInt(activeCategory);
    return matchesSearch && matchesCategory;
  });

  // Loading state
  if (loading) {
    return (
      <div style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', backgroundColor: 'var(--color-bg-deep)', padding: '24px' }}>
        <div style={{ textAlign: 'center' }}>
          <img
            src="/five-guyz-logo.png"
            alt="Five Guyz – Mandi & Family Restaurant"
            style={{ width: '210px', maxWidth: '80vw', height: 'auto', margin: '0 auto 18px auto', display: 'block' }}
          />
          <div className="loading-spinner" style={{ width: '40px', height: '40px', margin: '0 auto 14px auto' }}></div>
          <p style={{ color: 'var(--color-primary-light)', fontSize: '0.92rem' }}>Setting your table at Five Guyz – Mandi &amp; Family Restaurant...</p>
        </div>
      </div>
    );
  }

  // Error state: Table not identified
  if (tableError || !tableInfo) {
    return (
      <div style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', backgroundColor: 'var(--color-bg-deep)', padding: '24px' }}>
        <div className="glass-card animate-fade-in" style={{ width: '100%', maxWidth: '420px', textAlign: 'center', border: '1px solid rgba(212, 175, 55, 0.35)' }}>
          <img
            src="/five-guyz-logo.png"
            alt="Five Guyz – Mandi & Family Restaurant"
            style={{ width: '190px', maxWidth: '75%', height: 'auto', margin: '0 auto 18px auto', display: 'block' }}
          />
          <AlertCircle size={44} style={{ color: 'var(--color-danger)', margin: '0 auto 14px auto' }} />
          <h2 className="font-luxury" style={{ color: '#fff', fontSize: '1.5rem', marginBottom: '8px' }}>Dining Table Not Found</h2>
          <p style={{ color: 'var(--color-text-secondary)', fontSize: '0.9rem', marginBottom: '24px' }}>
            {tableError || 'Please scan the physical QR code on your dining table to view our digital menu.'}
          </p>
          <div style={{ background: 'rgba(255,255,255,0.03)', padding: '12px', borderRadius: '8px', fontSize: '0.8rem', color: 'var(--color-text-muted)', marginBottom: '16px' }}>
            Looking for Table 1 or Table 2? Scan or visit:
            <div style={{ marginTop: '6px', color: 'var(--color-primary)' }}>/table/gf-1 &bull; /table/gf-2</div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div style={{ backgroundColor: 'var(--color-bg-deep)', minHeight: '100vh', paddingBottom: '96px', position: 'relative' }}>
      
      {/* Toast Alert System */}
      <div className="toast-container">
        {toasts.map(t => (
          <div key={t.id} className={`toast ${t.type}`}>
            {t.type === 'success' && <Check size={18} style={{ color: 'var(--color-success)' }} />}
            {t.type === 'danger' && <X size={18} style={{ color: 'var(--color-danger)' }} />}
            <span style={{ fontSize: '0.9rem', fontWeight: '500' }}>{t.message}</span>
          </div>
        ))}
      </div>

      {/* Top Luxury Header */}
      <header style={{
        position: 'sticky',
        top: 0,
        zIndex: 100,
        background: 'rgba(7, 7, 8, 0.92)',
        backdropFilter: 'blur(20px)',
        borderBottom: '1px solid rgba(212, 175, 55, 0.15)',
        padding: '12px 14px',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: '8px',
        flexWrap: 'wrap'
      }}>
        {/* Brand identity */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', minWidth: 0 }}>
          <img
            src="/five-guyz-logo.png"
            alt="Five Guyz – Mandi & Family Restaurant"
            style={{ height: '42px', width: 'auto', maxWidth: '185px', objectFit: 'contain', display: 'block' }}
          />
        </div>

        {/* Quick Table Header Actions */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          {/* Call Waiter */}
          <button 
            onClick={handleCallWaiter} 
            disabled={isCallingWaiter}
            className="btn-secondary" 
            style={{ padding: '8px 12px', borderRadius: '8px', fontSize: '0.8rem', display: 'flex', alignItems: 'center', gap: '6px' }}
            title="Request waiter assistance"
          >
            <PhoneCall size={15} style={{ color: 'var(--color-primary)' }} />
            <span style={{ fontSize: '0.8rem' }}>Call Waiter</span>
          </button>

          {/* Running Bill / Order Tracker */}
          {runningBill && (
            <button 
              onClick={() => setIsBillSummaryOpen(true)} 
              className="btn-secondary" 
              style={{ 
                padding: '8px 12px', 
                borderRadius: '8px', 
                fontSize: '0.8rem', 
                borderColor: 'rgba(212,175,55,0.3)',
                background: runningBill.status === 'bill_requested' ? 'rgba(245, 158, 11, 0.1)' : 'rgba(212, 175, 55, 0.08)',
                display: 'flex', 
                alignItems: 'center', 
                gap: '6px' 
              }}
            >
              <Receipt size={15} style={{ color: 'var(--color-primary)' }} />
              <span style={{ fontWeight: '600', color: '#fff' }}>₹{runningBill.grand_total}</span>
            </button>
          )}
        </div>
      </header>

      {/* Table Context Banner */}
      <div style={{
        background: 'rgba(212, 175, 55, 0.04)',
        borderBottom: '1px solid rgba(212, 175, 55, 0.08)',
        padding: '10px 18px',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        fontSize: '0.85rem'
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <span style={{ 
            background: 'var(--color-primary)', 
            color: '#000', 
            fontWeight: 'bold', 
            fontSize: '0.75rem', 
            padding: '2px 8px', 
            borderRadius: '4px' 
          }}>
            DINE-IN
          </span>
          <span style={{ color: '#fff', fontWeight: '500' }}>
            {floorInfo?.name || 'Floor'} &bull; <strong style={{ color: 'var(--color-primary-light)' }}>{tableInfo.name}</strong>
          </span>
        </div>

        {assignedWaiter && (
          <span style={{ fontSize: '0.78rem', color: 'var(--color-text-secondary)' }}>
            Server: <strong style={{ color: '#fff' }}>{assignedWaiter.name}</strong>
          </span>
        )}
      </div>

      {/* Chef's Signature Picks (Horizontal Carousel) */}
      <div style={{ padding: '20px 18px 10px 18px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '12px' }}>
          <Sparkles size={16} style={{ color: 'var(--color-primary)' }} />
          <h3 className="font-luxury" style={{ color: 'var(--color-primary-light)', fontSize: '1.15rem' }}>Chef's Recommendations</h3>
        </div>
        <div style={{
          display: 'flex',
          gap: '14px',
          overflowX: 'auto',
          paddingBottom: '8px',
          scrollbarWidth: 'none'
        }}>
          {menuItems.filter(i => i.is_available).slice(0, 6).map(item => {
            const vars = getDishVariants(item).filter(v => v.is_available !== false);
            const startPrice = getStartingPrice(item);
            const hasMulti = vars.length > 1;
            const catName = categories.find(c => c.id === item.category_id)?.name || 'Five Guyz';
            return (
              <div 
                key={item.id}
                onClick={() => openCustomizationModal(item)}
                style={{
                  flex: '0 0 215px',
                  background: 'rgba(255,255,255,0.02)',
                  border: '1px solid rgba(212,175,55,0.18)',
                  borderRadius: 'var(--border-radius-md)',
                  overflow: 'hidden',
                  cursor: 'pointer'
                }}
              >
                {item.image_url ? (
                  <img src={item.image_url} alt={item.name} style={{ width: '100%', height: '100px', objectFit: 'cover' }} />
                ) : (
                  <div style={{
                    width: '100%', height: '72px',
                    background: 'linear-gradient(135deg, rgba(212,175,55,0.16) 0%, rgba(18,18,21,0.95) 100%)',
                    borderBottom: '1px solid rgba(212,175,55,0.15)',
                    display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '0 12px'
                  }}>
                    <span style={{ fontSize: '0.68rem', color: 'var(--color-primary-light)', textTransform: 'uppercase', letterSpacing: '0.8px', fontWeight: '700' }}>
                      {catName}
                    </span>
                    <Utensils size={18} style={{ color: 'var(--color-primary)', opacity: 0.7 }} />
                  </div>
                )}
                <div style={{ padding: '10px 12px' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '6px', marginBottom: '4px' }}>
                    {(() => {
                      const isVeg = item.is_veg !== false && item.is_veg !== 0;
                      const dotColor = isVeg ? '#10B981' : '#EF4444';
                      return (
                        <span
                          title={isVeg ? 'Vegetarian' : 'Non-Vegetarian'}
                          style={{
                            width: '11px', height: '11px', borderRadius: '2px', border: `1.5px solid ${dotColor}`,
                            display: 'inline-flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0
                          }}
                        >
                          <span style={{ width: '5px', height: '5px', borderRadius: '50%', background: dotColor }}></span>
                        </span>
                      );
                    })()}
                    <h4 style={{ fontSize: '0.85rem', color: '#fff', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{item.name}</h4>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '6px' }}>
                    <span style={{ color: 'var(--color-primary)', fontWeight: 'bold', fontSize: '0.88rem' }}>
                      {hasMulti ? `From ₹${startPrice}` : `₹${startPrice}`}
                    </span>
                    <span style={{ fontSize: '0.68rem', color: 'var(--color-primary-light)', background: 'rgba(212,175,55,0.1)', padding: '2px 6px', borderRadius: '4px' }}>
                      {hasMulti ? `${vars.length} Portions` : 'Popular'}
                    </span>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Search & Category Filter Section */}
      <div style={{ 
        padding: '10px 18px', 
        position: 'sticky', 
        top: '70px', 
        background: 'var(--color-bg-deep)', 
        zIndex: 90,
        borderBottom: '1px solid rgba(255,255,255,0.04)'
      }}>
        {/* Search */}
        <div style={{ position: 'relative', marginBottom: '12px' }}>
          <Search size={16} style={{ position: 'absolute', left: '14px', top: '14px', color: 'var(--color-text-muted)' }} />
          <input
            type="text"
            placeholder="Search mandi, biryani, starters, milkshakes, desserts..."
            className="form-input"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            style={{ paddingLeft: '42px', height: '42px', background: 'rgba(255,255,255,0.03)', fontSize: '0.9rem' }}
          />
        </div>

        {/* Categories Bar */}
        <div style={{
          display: 'flex',
          gap: '8px',
          overflowX: 'auto',
          paddingBottom: '4px',
          scrollbarWidth: 'none'
        }}>
          <button
            onClick={() => setActiveCategory('all')}
            style={{
              padding: '6px 14px',
              borderRadius: 'var(--border-radius-full)',
              background: activeCategory === 'all' ? 'var(--color-primary)' : 'rgba(255,255,255,0.03)',
              color: activeCategory === 'all' ? '#000000' : 'var(--color-text-secondary)',
              fontWeight: '600',
              fontSize: '0.8rem',
              whiteSpace: 'nowrap',
              border: activeCategory === 'all' ? '1px solid var(--color-primary)' : '1px solid rgba(255,255,255,0.06)'
            }}
          >
            All Items
          </button>
          {categories.map(cat => (
            <button
              key={cat.id}
              onClick={() => setActiveCategory(cat.id.toString())}
              style={{
                padding: '6px 14px',
                borderRadius: 'var(--border-radius-full)',
                background: activeCategory === cat.id.toString() ? 'var(--color-primary)' : 'rgba(255,255,255,0.03)',
                color: activeCategory === cat.id.toString() ? '#000000' : 'var(--color-text-secondary)',
                fontWeight: '600',
                fontSize: '0.8rem',
                whiteSpace: 'nowrap',
                border: activeCategory === cat.id.toString() ? '1px solid var(--color-primary)' : '1px solid rgba(255,255,255,0.06)'
              }}
            >
              {cat.name}
            </button>
          ))}
        </div>
      </div>

      {/* Food Menu Catalog List */}
      <div style={{ padding: '16px 18px', display: 'flex', flexDirection: 'column', gap: '14px' }}>
        {filteredItems.length === 0 ? (
          <div style={{ textAlign: 'center', padding: '48px 0', color: 'var(--color-text-secondary)' }}>
            <Utensils size={36} style={{ color: 'var(--color-text-muted)', marginBottom: '12px' }} />
            <p style={{ fontSize: '0.9rem' }}>No dishes found matching your selection.</p>
          </div>
        ) : (
          filteredItems.map(item => {
            const vars = getDishVariants(item).filter(v => v.is_available !== false);
            const addons = getDishAddons(item);
            const hasMulti = vars.length > 1;
            const startPrice = getStartingPrice(item);
            return (
              <div 
                key={item.id}
                onClick={() => { if (item.is_available) openCustomizationModal(item); }}
                className="animate-fade-in"
                style={{
                  display: 'flex',
                  background: 'rgba(255,255,255,0.02)',
                  border: '1px solid rgba(212,175,55,0.12)',
                  borderRadius: 'var(--border-radius-md)',
                  overflow: 'hidden',
                  cursor: item.is_available ? 'pointer' : 'default',
                  opacity: item.is_available ? 1 : 0.55,
                  position: 'relative'
                }}
              >
                {item.image_url && (
                  <img 
                    src={item.image_url} 
                    alt={item.name} 
                    style={{ width: '96px', minHeight: '100px', objectFit: 'cover', flexShrink: 0 }}
                  />
                )}
                <div style={{ padding: '12px 14px', flex: 1, display: 'flex', flexDirection: 'column', justifyContent: 'space-between', minWidth: 0, gap: '6px' }}>
                  <div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '7px' }}>
                      {(() => {
                        const isVeg = item.is_veg !== false && item.is_veg !== 0;
                        const dotColor = isVeg ? '#10B981' : '#EF4444';
                        return (
                          <span
                            title={isVeg ? 'Vegetarian' : 'Non-Vegetarian'}
                            style={{
                              width: '12px', height: '12px', borderRadius: '2px', border: `1.5px solid ${dotColor}`,
                              display: 'inline-flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0
                            }}
                          >
                            <span style={{ width: '6px', height: '6px', borderRadius: '50%', background: dotColor }}></span>
                          </span>
                        );
                      })()}
                      <h4 style={{ color: '#fff', fontSize: '0.96rem', fontWeight: '600', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                        {item.name}
                      </h4>
                    </div>
                    {item.description && (
                      <p style={{ color: 'var(--color-text-secondary)', fontSize: '0.75rem', marginTop: '3px', display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                        {item.description}
                      </p>
                    )}

                    {/* Portion prices preview chips */}
                    {(hasMulti || addons.length > 0) && (
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '5px', marginTop: '7px' }}>
                        {hasMulti && vars.map((v) => (
                          <span
                            key={v.id}
                            style={{
                              fontSize: '0.68rem',
                              color: 'var(--color-primary-light)',
                              background: 'rgba(212,175,55,0.08)',
                              border: '1px solid rgba(212,175,55,0.22)',
                              padding: '2px 7px',
                              borderRadius: '4px',
                              whiteSpace: 'nowrap'
                            }}
                          >
                            {v.label}: ₹{v.price}
                          </span>
                        ))}
                        {addons.map((a) => (
                          <span
                            key={a.id}
                            style={{
                              fontSize: '0.68rem',
                              color: '#FCD34D',
                              background: 'rgba(245,158,11,0.1)',
                              border: '1px solid rgba(245,158,11,0.3)',
                              padding: '2px 7px',
                              borderRadius: '4px',
                              whiteSpace: 'nowrap'
                            }}
                          >
                            + {a.name} (+₹{a.price})
                          </span>
                        ))}
                      </div>
                    )}
                  </div>

                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '4px' }}>
                    <span style={{ color: 'var(--color-primary)', fontWeight: 'bold', fontSize: '1rem' }}>
                      {hasMulti ? `From ₹${startPrice}` : `₹${startPrice}`}
                    </span>
                    {item.is_available ? (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          openCustomizationModal(item);
                        }}
                        style={{
                          background: 'rgba(212,175,55,0.12)',
                          border: '1px solid var(--color-primary)',
                          color: 'var(--color-primary-light)',
                          padding: '5px 12px',
                          borderRadius: '6px',
                          fontSize: '0.75rem',
                          fontWeight: 'bold',
                          display: 'flex',
                          alignItems: 'center',
                          gap: '4px'
                        }}
                      >
                        <Plus size={14} /> {hasMulti || addons.length > 0 ? 'SELECT' : 'ADD'}
                      </button>
                    ) : (
                      <span className="status-tag disabled" style={{ fontSize: '0.7rem', padding: '2px 8px' }}>Unavailable</span>
                    )}
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Floating Bottom Cart Bar */}
      {cart.length > 0 && (
        <div style={{
          position: 'fixed',
          bottom: '16px',
          left: '16px',
          right: '16px',
          zIndex: 95
        }}>
          <button
            onClick={() => setIsCartOpen(true)}
            className="pulse-gold-active"
            style={{
              width: '100%',
              background: 'linear-gradient(135deg, var(--color-primary) 0%, var(--color-primary-dark) 100%)',
              color: '#000',
              padding: '14px 20px',
              borderRadius: 'var(--border-radius-md)',
              fontWeight: 'bold',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              boxShadow: '0 8px 30px rgba(212,175,55,0.35)'
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <ShoppingBag size={20} />
              <span>{cart.reduce((sum, c) => sum + c.quantity, 0)} Items Selected</span>
            </div>
            <span>View Order &bull; ₹{getSubtotal()}</span>
          </button>
        </div>
      )}

      {/* ================================================================ */}
      {/* 1. FOOD CUSTOMIZATION & PREFERENCES MODAL */}
      {/* ================================================================ */}
      {selectedItem && (
        <div style={{
          position: 'fixed',
          top: 0, left: 0, right: 0, bottom: 0,
          backgroundColor: 'rgba(0,0,0,0.85)',
          display: 'flex',
          alignItems: 'flex-end',
          justifyContent: 'center',
          zIndex: 200,
        }} onClick={() => setSelectedItem(null)}>
          <div 
            className="animate-fade-in"
            style={{
              width: '100%',
              maxWidth: '500px',
              backgroundColor: 'var(--color-bg-surface)',
              borderTopLeftRadius: '24px',
              borderTopRightRadius: '24px',
              borderTop: '2px solid var(--color-primary)',
              padding: '24px',
              maxHeight: '90vh',
              overflowY: 'auto'
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '14px' }}>
              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  {(() => {
                    const isVeg = selectedItem.is_veg !== false && selectedItem.is_veg !== 0;
                    const dotColor = isVeg ? '#10B981' : '#EF4444';
                    return (
                      <span
                        title={isVeg ? 'Vegetarian' : 'Non-Vegetarian'}
                        style={{
                          width: '14px', height: '14px', borderRadius: '3px', border: `1.5px solid ${dotColor}`,
                          display: 'inline-flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0
                        }}
                      >
                        <span style={{ width: '7px', height: '7px', borderRadius: '50%', background: dotColor }}></span>
                      </span>
                    );
                  })()}
                  <h3 className="font-luxury" style={{ fontSize: '1.35rem', color: '#fff' }}>{selectedItem.name}</h3>
                </div>
                <span style={{ color: 'var(--color-primary)', fontSize: '1.2rem', fontWeight: 'bold' }}>₹{getModalUnitPrice()}</span>
              </div>
              <button onClick={() => setSelectedItem(null)} style={{ background: 'rgba(255,255,255,0.05)', padding: '6px', borderRadius: '50%', color: 'var(--color-text-secondary)' }}>
                <X size={20} />
              </button>
            </div>

            {selectedItem.image_url && (
              <img 
                src={selectedItem.image_url} 
                alt={selectedItem.name} 
                style={{ width: '100%', height: '180px', objectFit: 'cover', borderRadius: 'var(--border-radius-md)', marginBottom: '14px' }}
              />
            )}

            {selectedItem.description && (
              <p style={{ color: 'var(--color-text-secondary)', fontSize: '0.85rem', marginBottom: '16px', lineHeight: 1.5 }}>
                {selectedItem.description}
              </p>
            )}

            {/* Portion / Variant Selector */}
            {getDishVariants(selectedItem).length > 1 && (
              <div style={{ marginBottom: '16px' }}>
                <label style={{ fontSize: '0.85rem', color: 'var(--color-primary-light)', fontWeight: '600', display: 'block', marginBottom: '8px' }}>
                  Select Portion / Size *
                </label>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(115px, 1fr))', gap: '8px' }}>
                  {getDishVariants(selectedItem).map((variant) => {
                    const active = selectedVariantId === variant.id;
                    const disabled = variant.is_available === false;
                    return (
                      <button
                        key={variant.id}
                        type="button"
                        disabled={disabled}
                        onClick={() => setSelectedVariantId(variant.id)}
                        style={{
                          padding: '10px 10px',
                          borderRadius: '10px',
                          textAlign: 'center',
                          border: active ? '1.5px solid var(--color-primary)' : '1px solid rgba(255,255,255,0.1)',
                          background: active ? 'rgba(212,175,55,0.18)' : 'rgba(255,255,255,0.03)',
                          opacity: disabled ? 0.45 : 1,
                          cursor: disabled ? 'not-allowed' : 'pointer'
                        }}
                      >
                        <div style={{ fontSize: '0.82rem', fontWeight: '700', color: active ? 'var(--color-primary-light)' : '#fff' }}>
                          {variant.label}
                        </div>
                        <div style={{ fontSize: '0.88rem', fontWeight: '700', color: 'var(--color-primary)', marginTop: '2px' }}>
                          ₹{variant.price}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Optional Add-ons Selector (e.g., Soup 1 by 2 Split +₹10) */}
            {getDishAddons(selectedItem).length > 0 && (
              <div style={{ marginBottom: '16px' }}>
                <label style={{ fontSize: '0.85rem', color: 'var(--color-primary-light)', fontWeight: '600', display: 'block', marginBottom: '8px' }}>
                  Optional Add-ons
                </label>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                  {getDishAddons(selectedItem).map((addon) => {
                    const checked = selectedAddonIds.includes(addon.id);
                    return (
                      <button
                        key={addon.id}
                        type="button"
                        onClick={() => toggleAddon(addon.id)}
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          padding: '10px 14px',
                          borderRadius: '10px',
                          border: checked ? '1.5px solid var(--color-primary)' : '1px solid rgba(255,255,255,0.12)',
                          background: checked ? 'rgba(212,175,55,0.16)' : 'rgba(255,255,255,0.03)',
                          color: '#fff'
                        }}
                      >
                        <span style={{ display: 'flex', alignItems: 'center', gap: '10px', fontSize: '0.86rem', fontWeight: '600' }}>
                          <span style={{
                            width: '18px', height: '18px', borderRadius: '4px',
                            border: checked ? '1.5px solid var(--color-primary)' : '1.5px solid rgba(255,255,255,0.3)',
                            background: checked ? 'var(--color-primary)' : 'transparent',
                            color: '#000', display: 'inline-flex', alignItems: 'center', justifyContent: 'center'
                          }}>
                            {checked && <Check size={12} />}
                          </span>
                          {addon.name}
                        </span>
                        <span style={{ color: 'var(--color-primary-light)', fontWeight: '700', fontSize: '0.86rem' }}>
                          +₹{addon.price}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Quick Preference Customization Chips */}
            <div style={{ marginBottom: '16px' }}>
              <label style={{ fontSize: '0.85rem', color: 'var(--color-primary-light)', fontWeight: '600', display: 'block', marginBottom: '8px' }}>
                Chef Cooking Preferences
              </label>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
                {QUICK_CUSTOM_CHIPS.map(chip => {
                  const isSelected = selectedChips.includes(chip);
                  return (
                    <button
                      key={chip}
                      type="button"
                      onClick={() => toggleChip(chip)}
                      style={{
                        padding: '6px 12px',
                        borderRadius: '20px',
                        fontSize: '0.78rem',
                        fontWeight: '500',
                        border: isSelected ? '1px solid var(--color-primary)' : '1px solid rgba(255,255,255,0.1)',
                        background: isSelected ? 'rgba(212,175,55,0.15)' : 'rgba(255,255,255,0.03)',
                        color: isSelected ? 'var(--color-primary-light)' : 'var(--color-text-secondary)'
                      }}
                    >
                      {isSelected ? `✓ ${chip}` : chip}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Special Instructions Input */}
            <div style={{ marginBottom: '20px' }}>
              <label style={{ fontSize: '0.85rem', color: 'var(--color-text-secondary)', display: 'block', marginBottom: '6px' }}>
                Additional Notes for Kitchen
              </label>
              <textarea
                placeholder="e.g. Serve extra hot, less salt, butter on side..."
                className="form-input"
                rows="2"
                value={specialInstructions}
                onChange={(e) => setSpecialInstructions(e.target.value)}
                style={{ resize: 'none', fontSize: '0.85rem' }}
              />
            </div>

            {/* Qty Selector & Add Button */}
            <div style={{ display: 'flex', gap: '14px', alignItems: 'center' }}>
              <div style={{
                display: 'flex',
                alignItems: 'center',
                background: 'rgba(255,255,255,0.03)',
                border: '1px solid rgba(255,255,255,0.08)',
                borderRadius: 'var(--border-radius-md)',
                overflow: 'hidden'
              }}>
                <button 
                  onClick={() => setQuantity(prev => Math.max(1, prev - 1))}
                  style={{ padding: '12px 14px', color: 'var(--color-text-secondary)' }}
                >
                  <Minus size={16} />
                </button>
                <span style={{ width: '28px', textAlign: 'center', fontWeight: 'bold' }}>{quantity}</span>
                <button 
                  onClick={() => setQuantity(prev => prev + 1)}
                  style={{ padding: '12px 14px', color: 'var(--color-text-secondary)' }}
                >
                  <Plus size={16} />
                </button>
              </div>

              <button 
                onClick={handleAddToCart}
                className="btn-primary" 
                style={{ flex: 1, padding: '14px 0' }}
              >
                Add To Order &bull; ₹{(getModalUnitPrice() * quantity).toFixed(2).replace(/\.00$/, '')}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ================================================================ */}
      {/* 2. CART DRAWER & ORDER CONFIRMATION */}
      {/* ================================================================ */}
      {isCartOpen && (
        <div style={{
          position: 'fixed',
          top: 0, left: 0, right: 0, bottom: 0,
          backgroundColor: 'rgba(0,0,0,0.85)',
          display: 'flex',
          alignItems: 'flex-end',
          justifyContent: 'center',
          zIndex: 150
        }} onClick={() => setIsCartOpen(false)}>
          <div 
            className="animate-fade-in"
            style={{
              width: '100%',
              maxWidth: '500px',
              backgroundColor: 'var(--color-bg-surface)',
              borderTopLeftRadius: '24px',
              borderTopRightRadius: '24px',
              borderTop: '2px solid var(--color-primary)',
              padding: '24px',
              maxHeight: '90vh',
              display: 'flex',
              flexDirection: 'column'
            }}
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header */}
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <ShoppingBag size={20} style={{ color: 'var(--color-primary)' }} />
                <h3 className="font-luxury" style={{ fontSize: '1.35rem', color: '#fff' }}>Current Table Order</h3>
              </div>
              <button onClick={() => setIsCartOpen(false)} style={{ background: 'rgba(255,255,255,0.05)', padding: '6px', borderRadius: '50%', color: 'var(--color-text-secondary)' }}>
                <X size={20} />
              </button>
            </div>

            {/* Running Bill notice if previous round exists */}
            {runningBill && (
              <div style={{
                background: 'rgba(212,175,55,0.04)',
                border: '1px solid rgba(212,175,55,0.12)',
                padding: '10px 14px',
                borderRadius: '8px',
                fontSize: '0.8rem',
                color: 'var(--color-text-secondary)',
                marginBottom: '14px'
              }}>
                <span style={{ color: 'var(--color-primary-light)', fontWeight: 'bold' }}>Ongoing Table Session: </span>
                <span>You already have orders totaling ₹{runningBill.grand_total}. This order will be added to your running bill.</span>
              </div>
            )}

            {/* Cart Items List */}
            <div style={{ flex: 1, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '12px', marginBottom: '16px' }}>
              {cart.map((cartItem, idx) => (
                <div key={idx} style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  background: 'rgba(255,255,255,0.015)',
                  padding: '12px',
                  borderRadius: '10px',
                  border: '1px solid rgba(255,255,255,0.04)'
                }}>
                  <div style={{ minWidth: 0, flex: 1, marginRight: '10px' }}>
                    <h4 style={{ color: '#fff', fontSize: '0.9rem', fontWeight: 'bold' }}>
                      {cartItem.item.name}
                      {cartItem.variant && cartItem.variant.label !== 'Regular' && (
                        <span style={{ color: 'var(--color-primary-light)', fontWeight: '600', fontSize: '0.78rem', marginLeft: '6px' }}>
                          ({cartItem.variant.label})
                        </span>
                      )}
                    </h4>
                    <span style={{ color: 'var(--color-text-secondary)', fontSize: '0.78rem' }}>
                      ₹{cartItem.unitPrice ?? cartItem.item.price} each
                    </span>
                    {cartItem.addons && cartItem.addons.length > 0 && (
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '4px', marginTop: '3px' }}>
                        {cartItem.addons.map((a) => (
                          <span key={a.id} style={{ fontSize: '0.7rem', color: '#FCD34D', background: 'rgba(245,158,11,0.12)', border: '1px solid rgba(245,158,11,0.3)', padding: '1px 6px', borderRadius: '4px' }}>
                            + {a.name} (₹{a.price})
                          </span>
                        ))}
                      </div>
                    )}
                    {cartItem.instructions && (
                      <p style={{ color: 'var(--color-primary-light)', fontSize: '0.75rem', fontStyle: 'italic', marginTop: '3px' }}>
                        &ldquo;{cartItem.instructions}&rdquo;
                      </p>
                    )}
                  </div>

                  <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                    <div style={{
                      display: 'flex',
                      alignItems: 'center',
                      background: 'rgba(255,255,255,0.03)',
                      borderRadius: '6px',
                      border: '1px solid rgba(255,255,255,0.08)'
                    }}>
                      <button onClick={() => updateCartQty(idx, -1)} style={{ padding: '6px 8px', color: 'var(--color-text-secondary)' }}>
                        <Minus size={13} />
                      </button>
                      <span style={{ width: '20px', textAlign: 'center', fontSize: '0.85rem', fontWeight: 'bold' }}>{cartItem.quantity}</span>
                      <button onClick={() => updateCartQty(idx, 1)} style={{ padding: '6px 8px', color: 'var(--color-text-secondary)' }}>
                        <Plus size={13} />
                      </button>
                    </div>

                    <span style={{ color: '#fff', fontWeight: 'bold', fontSize: '0.9rem', width: '56px', textAlign: 'right' }}>
                      ₹{(cartItem.unitPrice ?? cartItem.item.price) * cartItem.quantity}
                    </span>
                  </div>
                </div>
              ))}
            </div>

            {/* Calculations Breakdown */}
            <div style={{
              borderTop: '1px dashed rgba(255,255,255,0.1)',
              paddingTop: '14px',
              marginBottom: '18px',
              fontSize: '0.85rem',
              color: 'var(--color-text-secondary)',
              display: 'flex',
              flexDirection: 'column',
              gap: '6px'
            }}>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span>Round Subtotal</span>
                <span style={{ color: '#fff' }}>₹{getSubtotal()}</span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span>CGST (2.5%)</span>
                <span>₹{getCGST(getSubtotal()).toFixed(2)}</span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span>SGST (2.5%)</span>
                <span>₹{getSGST(getSubtotal()).toFixed(2)}</span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', borderTop: '1px solid rgba(255,255,255,0.08)', paddingTop: '8px', fontSize: '1.05rem', fontWeight: 'bold' }}>
                <span style={{ color: '#fff' }}>Order Total</span>
                <span style={{ color: 'var(--color-primary)' }}>₹{getGrandTotal(getSubtotal()).toFixed(2)}</span>
              </div>
            </div>

            <div style={{ display: 'flex', gap: '10px' }}>
              <button 
                onClick={() => setIsCartOpen(false)}
                className="btn-secondary" 
                style={{ flex: 1, padding: '12px 0', fontSize: '0.85rem' }}
              >
                Add More Dishes
              </button>
              <button 
                onClick={handlePlaceOrder}
                disabled={isPlacingOrder}
                className="btn-primary" 
                style={{ flex: 2, padding: '12px 0', fontSize: '0.9rem' }}
              >
                {isPlacingOrder ? 'Sending Order...' : 'Send Order To Kitchen'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ================================================================ */}
      {/* 3. RUNNING BILL & ORDER TRACKING DRAWER */}
      {/* ================================================================ */}
      {isBillSummaryOpen && (
        <div style={{
          position: 'fixed',
          top: 0, left: 0, right: 0, bottom: 0,
          backgroundColor: 'rgba(0,0,0,0.85)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          zIndex: 150,
          padding: '16px'
        }} onClick={() => setIsBillSummaryOpen(false)}>
          <div 
            className="glass-card animate-fade-in"
            style={{
              width: '100%',
              maxWidth: '460px',
              border: '1px solid rgba(212,175,55,0.25)',
              maxHeight: '88vh',
              display: 'flex',
              flexDirection: 'column',
              padding: '24px'
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <Receipt size={20} style={{ color: 'var(--color-primary)' }} />
                <h3 className="font-luxury" style={{ color: 'var(--color-primary-light)', fontSize: '1.35rem' }}>Table Running Bill</h3>
              </div>
              <button onClick={() => setIsBillSummaryOpen(false)} style={{ background: 'rgba(255,255,255,0.05)', padding: '6px', borderRadius: '50%', color: 'var(--color-text-secondary)' }}>
                <X size={18} />
              </button>
            </div>

            {/* Session info badge */}
            <div style={{
              background: 'rgba(212,175,55,0.03)',
              border: '1px solid rgba(212,175,55,0.1)',
              padding: '10px 14px',
              borderRadius: '8px',
              fontSize: '0.8rem',
              color: 'var(--color-text-secondary)',
              marginBottom: '14px',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center'
            }}>
              <span>{floorInfo?.name} &bull; <strong style={{ color: '#fff' }}>{tableInfo.name}</strong></span>
              <span>
                Status: <strong style={{ color: runningBill.status === 'bill_requested' ? 'var(--color-warning)' : 'var(--color-success)', textTransform: 'uppercase' }}>
                  {runningBill.status === 'bill_requested' ? 'Bill Requested' : 'Dining in Progress'}
                </strong>
              </span>
            </div>

            {/* Ordered items tracking list with statuses */}
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
              <h4 style={{ fontSize: '0.8rem', color: 'var(--color-text-muted)', textTransform: 'uppercase', letterSpacing: '1px' }}>
                All Dishes Ordered This Session
              </h4>
              <span style={{ fontSize: '0.75rem', color: 'var(--color-primary-light)' }}>
                {billItems.length} items
              </span>
            </div>
            
            <div style={{ flex: 1, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '10px', marginBottom: '16px' }}>
              {billItems.length === 0 ? (
                <div style={{ textAlign: 'center', padding: '24px', color: 'var(--color-text-secondary)' }}>
                  <Clock size={20} style={{ color: 'var(--color-text-muted)', marginBottom: '8px' }} />
                  <p style={{ fontSize: '0.85rem' }}>No orders placed yet in this session.</p>
                </div>
              ) : (
                billItems.map((item, idx) => (
                  <div key={idx} style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    background: 'rgba(255,255,255,0.015)',
                    padding: '10px 12px',
                    borderRadius: '8px',
                    border: '1px solid rgba(255,255,255,0.03)'
                  }}>
                    <div>
                      <h5 style={{ color: '#fff', fontSize: '0.85rem', fontWeight: '600' }}>
                        {item.name}
                        {item.variant_label && item.variant_label !== 'Regular' && (
                          <span style={{ color: 'var(--color-primary-light)', fontSize: '0.76rem', marginLeft: '5px' }}>
                            ({item.variant_label})
                          </span>
                        )}{' '}
                        <span style={{ color: 'var(--color-primary)' }}>&times;{item.quantity}</span>
                      </h5>
                      {Array.isArray(item.addons) && item.addons.length > 0 && (
                        <span style={{ fontSize: '0.72rem', color: '#FCD34D', display: 'block', marginTop: '2px' }}>
                          + {item.addons.map((a) => `${a.name} (₹${a.price})`).join(', ')}
                        </span>
                      )}
                      {item.special_instructions && (
                        <span style={{ fontSize: '0.72rem', color: 'var(--color-text-muted)', fontStyle: 'italic', display: 'block' }}>
                          &ldquo;{item.special_instructions}&rdquo;
                        </span>
                      )}
                    </div>

                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                      <span style={{ fontSize: '0.85rem', color: '#fff', fontWeight: '500' }}>₹{item.amount}</span>
                      
                      {item.status === 'pending' && (
                        <span className="status-tag pending" style={{ fontSize: '0.65rem', padding: '2px 6px' }}>
                          Pending
                        </span>
                      )}
                      {item.status === 'preparing' && (
                        <span className="status-tag pending" style={{ fontSize: '0.65rem', padding: '2px 6px' }}>
                          Cooking
                        </span>
                      )}
                      {item.status === 'ready_to_serve' && (
                        <span className="status-tag ready" style={{ fontSize: '0.65rem', padding: '2px 6px' }}>
                          Ready
                        </span>
                      )}
                      {item.status === 'served' && (
                        <span className="status-tag active" style={{ fontSize: '0.65rem', padding: '2px 6px' }}>
                          Served
                        </span>
                      )}
                    </div>
                  </div>
                ))
              )}
            </div>

            {/* Bill summary totals */}
            <div style={{
              borderTop: '1px dashed rgba(255,255,255,0.1)',
              paddingTop: '12px',
              marginBottom: '16px',
              fontSize: '0.85rem',
              color: 'var(--color-text-secondary)',
              display: 'flex',
              flexDirection: 'column',
              gap: '5px'
            }}>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span>Subtotal</span>
                <span style={{ color: '#fff' }}>₹{runningBill.subtotal}</span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span>CGST (2.5%)</span>
                <span>₹{runningBill.cgst}</span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span>SGST (2.5%)</span>
                <span>₹{runningBill.sgst}</span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', borderTop: '1px solid rgba(255,255,255,0.08)', paddingTop: '6px', fontSize: '1.05rem', fontWeight: 'bold' }}>
                <span style={{ color: '#fff' }}>Total Payable</span>
                <span style={{ color: 'var(--color-primary)' }}>₹{runningBill.grand_total}</span>
              </div>
            </div>

            {/* Action buttons */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
              <button
                onClick={handleRequestBill}
                className="btn-primary"
                style={{ width: '100%', padding: '12px 0' }}
                disabled={runningBill.status === 'bill_requested' || isRequestingBill}
              >
                {runningBill.status === 'bill_requested' 
                  ? 'Bill Requested (Server On The Way)' 
                  : 'Request Final Bill (Pay At Table)'}
              </button>

              <button
                onClick={() => setIsBillSummaryOpen(false)}
                className="btn-secondary"
                style={{ width: '100%', padding: '10px 0', fontSize: '0.85rem' }}
              >
                Order More Items
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ================================================================ */}
      {/* 4. ORDER CONFIRMED OVERLAY */}
      {/* ================================================================ */}
      {orderSuccessOverlay && (
        <div style={{
          position: 'fixed',
          top: 0, left: 0, right: 0, bottom: 0,
          backgroundColor: 'var(--color-bg-deep)',
          zIndex: 300,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          padding: '24px',
          textAlign: 'center'
        }}>
          <div className="glass-card animate-fade-in" style={{ width: '100%', maxWidth: '400px', border: '1px solid var(--color-primary)', padding: '32px 24px' }}>
            <img
              src="/five-guyz-logo.png"
              alt="Five Guyz – Mandi & Family Restaurant"
              style={{ width: '175px', maxWidth: '75%', height: 'auto', margin: '0 auto 16px auto', display: 'block' }}
            />
            <div style={{
              width: '64px',
              height: '64px',
              borderRadius: '50%',
              background: 'rgba(16, 185, 129, 0.12)',
              border: '2px solid var(--color-success)',
              color: 'var(--color-success)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              margin: '0 auto 16px auto'
            }}>
              <Check size={32} />
            </div>

            <h3 className="font-luxury gold-text" style={{ fontSize: '1.75rem', marginBottom: '8px' }}>
              Order Placed!
            </h3>
            
            <p style={{ color: 'var(--color-text-secondary)', fontSize: '0.9rem', marginBottom: '18px' }}>
              Your order has been sent to the kitchen. Dishes will be prepared fresh and served directly to your table.
            </p>

            <div style={{ 
              background: 'rgba(255,255,255,0.03)', 
              padding: '12px 16px', 
              borderRadius: '8px', 
              border: '1px solid rgba(255,255,255,0.06)', 
              display: 'inline-block', 
              marginBottom: '24px' 
            }}>
              <span style={{ color: 'var(--color-primary-light)', fontWeight: 'bold' }}>
                {floorInfo?.name} &bull; {tableInfo.name}
              </span>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
              <button 
                onClick={() => {
                  setOrderSuccessOverlay(null);
                  setIsBillSummaryOpen(true);
                }}
                className="btn-primary" 
                style={{ width: '100%', padding: '12px 0' }}
              >
                Track Live Order Status & Bill
              </button>

              <button 
                onClick={() => setOrderSuccessOverlay(null)}
                className="btn-secondary" 
                style={{ width: '100%', padding: '10px 0', fontSize: '0.85rem' }}
              >
                Browse & Order More Dishes
              </button>
            </div>
          </div>
        </div>
      )}

    </div>
  );
};

export default CustomerMenu;
