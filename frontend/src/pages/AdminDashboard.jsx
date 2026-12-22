import React, { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { apiUrl, resolveQrBaseUrl, isLocalhostHost } from '../config/api';
import TableQrModal from '../components/TableQrModal';
import TableCategoriesModal from '../components/TableCategoriesModal';
import AdminLiveOrders from '../components/AdminLiveOrders';
import AdminPaymentHistory from '../components/AdminPaymentHistory';
import AdminRevenueAnalytics from '../components/AdminRevenueAnalytics';
import ResetPinModal from '../components/ResetPinModal';
import {
  buildTableQrUrl,
  generateQrDataUrl,
  downloadTableQrPng,
  printTableQrCard
} from '../utils/qr';
import {
  XAxis, YAxis, Tooltip, ResponsiveContainer, AreaChart, Area, Cell,
  PieChart, Pie
} from 'recharts';
import {
  LayoutDashboard, Layers, Smartphone, UserCheck, Users, Menu as MenuIcon, Receipt,
  LogOut, Plus, Edit, Trash2, Check, X, ShieldAlert, Award, CheckSquare, Printer,
  QrCode, Download, Wifi, Tags, ClipboardList, KeyRound, TrendingUp
} from 'lucide-react';

const AdminDashboard = () => {
  const { user, token, loading: authLoading, logout } = useAuth();
  const navigate = useNavigate();

  // Current sub-module tab
  const [activeTab, setActiveTab] = useState('overview');

  // Core data states
  const [floors, setFloors] = useState([]);
  const [tables, setTables] = useState([]);
  const [staff, setStaff] = useState([]);
  const [menuItems, setMenuItems] = useState([]);
  const [categories, setCategories] = useState([]);
  const [waiterTables, setWaiterTables] = useState([]);
  const [tableCategories, setTableCategories] = useState([]);
  const [bills, setBills] = useState([]);
  const [liveOrders, setLiveOrders] = useState([]);
  const [orderStatusCounts, setOrderStatusCounts] = useState({ pending: 0, preparing: 0, ready_to_serve: 0, served: 0 });
  const [notifications, setNotifications] = useState([]);
  const [analytics, setAnalytics] = useState(null);

  // Loading states
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [toasts, setToasts] = useState([]);

  // Modals & form state control
  const [isModalOpen, setIsModalOpen] = useState(false); // generic modal
  const [modalType, setModalType] = useState(''); // 'floor', 'table', 'staff', 'menu_item', 'category'
  const [modalAction, setModalAction] = useState('add'); // 'add', 'edit'
  const [editId, setEditId] = useState(null);

  // Form fields
  const [floorName, setFloorName] = useState('');
  const [floorStatus, setFloorStatus] = useState('active');
  const [floorTableCount, setFloorTableCount] = useState('0');
  const [deleteConfirm, setDeleteConfirm] = useState({ type: null, id: null });

  const [tableNumber, setTableNumber] = useState('');
  const [tableName, setTableName] = useState('');
  const [tableFloorId, setTableFloorId] = useState('');
  const [tableStatus, setTableStatus] = useState('active');

  const [staffName, setStaffName] = useState('');
  const [staffUsername, setStaffUsername] = useState('');
  const [staffPassword, setStaffPassword] = useState('');
  const [staffPin, setStaffPin] = useState('');
  const [staffRole, setStaffRole] = useState('waiter');
  const [staffStatus, setStaffStatus] = useState('active');

  const [menuName, setMenuName] = useState('');
  const [menuDesc, setMenuDesc] = useState('');
  const [menuPrice, setMenuPrice] = useState('');
  const [menuCatId, setMenuCatId] = useState('');
  const [menuImg, setMenuImg] = useState('');
  const [menuAvailable, setMenuAvailable] = useState(true);
  const [menuIsVeg, setMenuIsVeg] = useState(true);
  const [menuVariants, setMenuVariants] = useState([]);
  const [menuAddons, setMenuAddons] = useState([]);
  const [menuSearch, setMenuSearch] = useState('');
  const [menuCatFilter, setMenuCatFilter] = useState('all');

  const [categoryName, setCategoryName] = useState('');

  // Invoice / Bill viewer modal states
  const [invoiceData, setInvoiceData] = useState(null);
  const [isInvoiceOpen, setIsInvoiceOpen] = useState(false);
  const [paymentMethod, setPaymentMethod] = useState('cash');
  const [isClosingBill, setIsClosingBill] = useState(false);
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);

  // Table QR Code states (dynamic LAN URL + cached real QR thumbnails)
  const [networkInfo, setNetworkInfo] = useState(null);
  const [qrBaseUrl, setQrBaseUrl] = useState(() => resolveQrBaseUrl(null));
  const [qrCustomOverride, setQrCustomOverride] = useState(false);
  const [qrThumbnails, setQrThumbnails] = useState({});
  const [activeQrTable, setActiveQrTable] = useState(null);
  const [activeCategoryTable, setActiveCategoryTable] = useState(null);
  const [resetPinStaff, setResetPinStaff] = useState(null);

  const addToast = (message, type = 'success') => {
    const id = Date.now();
    setToasts(prev => [...prev, { id, message, type }]);
    setTimeout(() => {
      setToasts(prev => prev.filter(t => t.id !== id));
    }, 3000);
  };

  // Auth Guard (wait for AuthContext hydration before redirecting)
  useEffect(() => {
    if (authLoading) return;
    if (!token) {
      navigate('/login');
    } else if (user && user.role !== 'admin') {
      navigate('/login');
    }
  }, [authLoading, token, user, navigate]);

  const loadAllData = useCallback(async () => {
    if (!token) return;
    try {
      const headers = { 'Authorization': `Bearer ${token}` };

      const [
        floorsRes, tablesRes, staffRes, categoriesRes,
        menuRes, wtRes, tcRes, billsRes, ordersRes, notifRes, analyticsRes
      ] = await Promise.all([
        fetch(apiUrl('/api/floors'), { headers }),
        fetch(apiUrl('/api/tables'), { headers }),
        fetch(apiUrl('/api/staff'), { headers }),
        fetch(apiUrl('/api/categories'), { headers }),
        fetch(apiUrl('/api/menu'), { headers }),
        fetch(apiUrl('/api/waiter-tables'), { headers }),
        fetch(apiUrl('/api/table-categories'), { headers }),
        fetch(apiUrl('/api/admin/bills'), { headers }),
        fetch(apiUrl('/api/admin/orders?filter=all'), { headers }),
        fetch(apiUrl('/api/admin/notifications'), { headers }),
        fetch(apiUrl('/api/admin/dashboard'), { headers })
      ]);

      const authResponses = [floorsRes, tablesRes, staffRes, wtRes, tcRes, billsRes, ordersRes, notifRes, analyticsRes];
      if (authResponses.some((r) => r.status === 401 || r.status === 403)) {
        logout();
        navigate('/login');
        return;
      }

      if (floorsRes.ok) setFloors(await floorsRes.json());
      if (tablesRes.ok) setTables(await tablesRes.json());
      if (staffRes.ok) setStaff(await staffRes.json());
      if (categoriesRes.ok) setCategories(await categoriesRes.json());
      if (menuRes.ok) setMenuItems(await menuRes.json());
      if (wtRes.ok) setWaiterTables(await wtRes.json());
      if (tcRes.ok) setTableCategories(await tcRes.json());
      if (billsRes.ok) setBills(await billsRes.json());
      if (ordersRes.ok) {
        const ordersPayload = await ordersRes.json();
        setLiveOrders(Array.isArray(ordersPayload.orders) ? ordersPayload.orders : []);
        if (ordersPayload.counts) setOrderStatusCounts(ordersPayload.counts);
      }
      if (notifRes.ok) setNotifications(await notifRes.json());
      if (analyticsRes.ok) setAnalytics(await analyticsRes.json());

      setError('');
    } catch (err) {
      console.error(err);
      setError('Failed to fetch restaurant data. Syncing in background...');
    } finally {
      setLoading(false);
    }
  }, [token, logout, navigate]);

  useEffect(() => {
    if (!token) return undefined;
    loadAllData();
    // Poll admin metrics every 5 seconds
    const interval = setInterval(loadAllData, 5000);
    return () => clearInterval(interval);
  }, [token, loadAllData]);

  // Fetch dynamically detected LAN Wi-Fi address for mobile QR codes
  useEffect(() => {
    if (!token) return;
    let active = true;
    fetch(apiUrl('/api/admin/network-info'), {
      headers: { 'Authorization': `Bearer ${token}` }
    })
      .then((res) => (res.ok ? res.json() : null))
      .then((info) => {
        if (!active || !info) return;
        setNetworkInfo(info);
        if (!qrCustomOverride) {
          setQrBaseUrl(resolveQrBaseUrl(info));
        }
      })
      .catch(() => {});
    return () => { active = false; };
  }, [token, qrCustomOverride]);

  // Generate real QR thumbnails for every active table whenever tables or base URL change
  useEffect(() => {
    if (!qrBaseUrl || tables.length === 0) return;
    let active = true;
    const activeTables = tables.filter((t) => t.status === 'active' && t.qr_code_key);
    Promise.all(
      activeTables.map(async (t) => {
        const url = buildTableQrUrl(qrBaseUrl, t.qr_code_key);
        const dataUrl = await generateQrDataUrl(url, 160);
        return [t.qr_code_key, dataUrl];
      })
    )
      .then((entries) => {
        if (active) setQrThumbnails(Object.fromEntries(entries));
      })
      .catch(() => {});
    return () => { active = false; };
  }, [tables, qrBaseUrl]);

  const handleLogout = useCallback(() => {
    logout();
    navigate('/login');
  }, [logout, navigate]);

  // ------------------------------------------------------------------
  // CRUD ACTIONS
  // ------------------------------------------------------------------

  // 1. Floor Submit
  const handleFloorSubmit = async (e) => {
    e.preventDefault();
    const headers = { 
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${token}`
    };
    try {
      let res;
      if (modalAction === 'add') {
        res = await fetch(apiUrl('/api/floors'), {
          method: 'POST',
          headers,
          body: JSON.stringify({ name: floorName, table_count: parseInt(floorTableCount) || 0 })
        });
      } else {
        res = await fetch(apiUrl(`/api/floors/${editId}`), {
          method: 'PUT',
          headers,
          body: JSON.stringify({ name: floorName, status: floorStatus, table_count: parseInt(floorTableCount) || 0 })
        });
      }

      if (res.ok) {
        addToast(`Floor ${modalAction === 'add' ? 'created' : 'updated'} successfully`);
        setIsModalOpen(false);
        loadAllData();
      } else {
        const d = await res.json();
        addToast(d.error || 'Operation failed', 'danger');
      }
    } catch {
      addToast('Request error', 'danger');
    }
  };

  // 2. Table Submit
  const handleTableSubmit = async (e) => {
    e.preventDefault();
    const headers = { 
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${token}`
    };
    try {
      let res;
      if (modalAction === 'add') {
        res = await fetch(apiUrl('/api/tables'), {
          method: 'POST',
          headers,
          body: JSON.stringify({ floor_id: tableFloorId, table_number: tableNumber, name: tableName })
        });
      } else {
        res = await fetch(apiUrl(`/api/tables/${editId}`), {
          method: 'PUT',
          headers,
          body: JSON.stringify({ floor_id: tableFloorId, table_number: tableNumber, name: tableName, status: tableStatus })
        });
      }

      if (res.ok) {
        addToast(`Table ${modalAction === 'add' ? 'created' : 'updated'} successfully`);
        setIsModalOpen(false);
        loadAllData();
      } else {
        const d = await res.json();
        addToast(d.error || 'Operation failed', 'danger');
      }
    } catch {
      addToast('Request error', 'danger');
    }
  };

  // 3. Staff Submit
  const handleStaffSubmit = async (e) => {
    e.preventDefault();
    const headers = { 
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${token}`
    };
    try {
      let res;
      const body = { name: staffName, role: staffRole, status: staffStatus };
      if (staffRole === 'admin') {
        body.username = staffUsername;
        if (staffPassword) body.password = staffPassword;
      } else if (staffPin && staffPin.trim()) {
        body.pin = staffPin.trim();
      }

      if (modalAction === 'add') {
        res = await fetch(apiUrl('/api/staff'), {
          method: 'POST',
          headers,
          body: JSON.stringify(body)
        });
      } else {
        res = await fetch(apiUrl(`/api/staff/${editId}`), {
          method: 'PUT',
          headers,
          body: JSON.stringify(body)
        });
      }

      if (res.ok) {
        addToast(`Staff member ${modalAction === 'add' ? 'registered' : 'updated'} successfully`);
        setIsModalOpen(false);
        loadAllData();
      } else {
        const d = await res.json();
        addToast(d.error || 'Operation failed', 'danger');
      }
    } catch {
      addToast('Request error', 'danger');
    }
  };

  // 4. Menu Item Submit (supports portion variants & optional add-ons)
  const handleMenuSubmit = async (e) => {
    e.preventDefault();
    const headers = { 
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${token}`
    };
    try {
      const cleanedVariants = menuVariants
        .filter((v) => String(v.label || '').trim() && String(v.price || '').trim() !== '')
        .map((v, idx) => ({
          label: String(v.label).trim(),
          price: parseFloat(v.price),
          is_available: v.is_available !== false,
          sort_order: idx
        }));
      const cleanedAddons = menuAddons
        .filter((a) => String(a.name || '').trim() && String(a.price || '').trim() !== '')
        .map((a, idx) => ({
          name: String(a.name).trim(),
          price: parseFloat(a.price),
          is_available: a.is_available !== false,
          sort_order: idx
        }));

      const fallbackPrice = cleanedVariants.length > 0
        ? Math.min(...cleanedVariants.map((v) => v.price))
        : parseFloat(menuPrice);

      let res;
      const body = {
        name: menuName,
        description: menuDesc,
        price: fallbackPrice,
        category_id: menuCatId || null,
        image_url: menuImg.trim() || null,
        is_available: menuAvailable,
        is_veg: menuIsVeg,
        variants: cleanedVariants.length > 0 ? cleanedVariants : undefined,
        addons: cleanedAddons
      };

      if (modalAction === 'add') {
        res = await fetch(apiUrl('/api/menu'), {
          method: 'POST',
          headers,
          body: JSON.stringify(body)
        });
      } else {
        res = await fetch(apiUrl(`/api/menu/${editId}`), {
          method: 'PUT',
          headers,
          body: JSON.stringify(body)
        });
      }

      if (res.ok) {
        addToast(`Dish ${modalAction === 'add' ? 'created' : 'updated'} successfully`);
        setIsModalOpen(false);
        loadAllData();
      } else {
        const d = await res.json();
        addToast(d.error || 'Operation failed', 'danger');
      }
    } catch {
      addToast('Request error', 'danger');
    }
  };

  // 5. Category Submit (Add & Edit)
  const handleCategorySubmit = async (e) => {
    e.preventDefault();
    const headers = { 
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${token}`
    };
    try {
      let res;
      if (modalAction === 'add') {
        res = await fetch(apiUrl('/api/categories'), {
          method: 'POST',
          headers,
          body: JSON.stringify({ name: categoryName })
        });
      } else {
        res = await fetch(apiUrl(`/api/categories/${editId}`), {
          method: 'PUT',
          headers,
          body: JSON.stringify({ name: categoryName })
        });
      }
      if (res.ok) {
        addToast(`Food Category ${modalAction === 'add' ? 'created' : 'updated'}`);
        setIsModalOpen(false);
        loadAllData();
      } else {
        const d = await res.json();
        addToast(d.error || 'Failed to save category', 'danger');
      }
    } catch {
      addToast('Request error', 'danger');
    }
  };

  // Delete handlers
  const handleDelete = async (type, id) => {
    let endpoint = '';
    if (type === 'floor') endpoint = 'floors';
    else if (type === 'table') endpoint = 'tables';
    else if (type === 'staff') endpoint = 'staff';
    else if (type === 'menu_item') endpoint = 'menu';
    else if (type === 'category') endpoint = 'categories';

    try {
      const res = await fetch(apiUrl(`/api/${endpoint}/${id}`), {
        method: 'DELETE',
        headers: {
          'Authorization': `Bearer ${token}`
        }
      });
      if (res.ok) {
        addToast(`${type.replace('_', ' ')} deleted successfully`);
        loadAllData();
      } else {
        const errData = await res.json();
        addToast(errData.error || 'Could not delete item', 'danger');
      }
    } catch {
      addToast('Network error', 'danger');
    }
  };

  // Waiter assignments mappings (sequential to prevent unassign/assign race condition)
  const handleReassignWaiter = async (currentWaiterId, newWaiterId, tableId) => {
    const headers = {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${token}`
    };
    try {
      if (currentWaiterId) {
        await fetch(apiUrl('/api/waiter-tables/unassign'), {
          method: 'POST',
          headers,
          body: JSON.stringify({ waiter_id: currentWaiterId, table_id: tableId })
        });
      }
      if (newWaiterId) {
        const res = await fetch(apiUrl('/api/waiter-tables/assign'), {
          method: 'POST',
          headers,
          body: JSON.stringify({ waiter_id: Number(newWaiterId), table_id: tableId })
        });
        if (!res.ok) {
          const d = await res.json().catch(() => ({}));
          addToast(d.error || 'Could not assign waiter', 'danger');
        }
      }
      await loadAllData();
    } catch (err) {
      console.error(err);
      addToast('Failed to update waiter assignment', 'danger');
    }
  };

  // Fetch detailed bill invoice
  const openInvoice = async (billId) => {
    try {
      const res = await fetch(apiUrl(`/api/admin/bills/${billId}`), {
        headers: { 'Authorization': `Bearer ${token}` }
      });
      if (res.ok) {
        const data = await res.json();
        setInvoiceData(data);
        setPaymentMethod(data?.bill?.payment_method || 'cash');
        setIsInvoiceOpen(true);
      } else {
        const d = await res.json().catch(() => ({}));
        addToast(d.error || 'Failed to load invoice', 'danger');
      }
    } catch (err) {
      console.error(err);
      addToast('Network error loading invoice', 'danger');
    }
  };

  // Manual Payment / Close table bill
  const handleCloseBill = async (billId) => {
    if (isClosingBill) return;
    if (!window.confirm(`Confirm manual ${paymentMethod.toUpperCase()} payment receipt and close this table?`)) return;
    setIsClosingBill(true);
    try {
      const res = await fetch(apiUrl(`/api/admin/bills/${billId}/close`), {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({ payment_method: paymentMethod })
      });
      if (res.ok) {
        addToast('Table closed! Available again for new scanning.', 'success');
        setIsInvoiceOpen(false);
        loadAllData();
      } else {
        const d = await res.json().catch(() => ({}));
        addToast(d.error || 'Could not close bill', 'danger');
        if (res.status === 409) {
          setIsInvoiceOpen(false);
          loadAllData();
        }
      }
    } catch (err) {
      console.error(err);
      addToast('Network error closing bill', 'danger');
    } finally {
      setIsClosingBill(false);
    }
  };

  // Acknowledge notification
  const handleAcknowledgeNotification = async (id) => {
    try {
      const res = await fetch(apiUrl(`/api/admin/notifications/acknowledge/${id}`), {
        method: 'POST',
        headers: { 'Authorization': `Bearer ${token}` }
      });
      if (res.ok) {
        loadAllData();
      }
    } catch (err) {
      console.error(err);
    }
  };

  // Populate modals for Edit mode
  const openEditModal = (type, data) => {
    setModalAction('edit');
    setModalType(type);
    setEditId(data.id);
    
    if (type === 'floor') {
      setFloorName(data.name);
      setFloorStatus(data.status);
      const count = tables.filter(t => t.floor_id === data.id).length;
      setFloorTableCount(count.toString());
    } else if (type === 'table') {
      setTableName(data.name);
      setTableNumber(data.table_number);
      setTableFloorId(data.floor_id);
      setTableStatus(data.status);
    } else if (type === 'staff') {
      setStaffName(data.name);
      setStaffRole(data.role);
      setStaffStatus(data.status);
      setStaffUsername(data.username || '');
      setStaffPin('');
      setStaffPassword('');
    } else if (type === 'menu_item') {
      setMenuName(data.name);
      setMenuDesc(data.description || '');
      setMenuPrice(data.price);
      setMenuCatId(data.category_id || '');
      setMenuImg(data.image_url || '');
      setMenuAvailable(data.is_available);
      setMenuIsVeg(data.is_veg === null || data.is_veg === undefined ? null : (data.is_veg !== false && data.is_veg !== 0));
      setMenuVariants(
        Array.isArray(data.variants) && data.variants.length > 0
          ? data.variants.map((v) => ({ label: v.label, price: String(v.price), is_available: v.is_available !== false }))
          : [{ label: 'Regular', price: String(data.price || ''), is_available: true }]
      );
      setMenuAddons(
        Array.isArray(data.addons)
          ? data.addons.map((a) => ({ name: a.name, price: String(a.price), is_available: a.is_available !== false }))
          : []
      );
    } else if (type === 'category') {
      setCategoryName(data.name || '');
    }
    
    setIsModalOpen(true);
  };

  const openAddModal = (type) => {
    setModalAction('add');
    setModalType(type);
    setEditId(null);
    
    if (type === 'floor') {
      setFloorName('');
      setFloorStatus('active');
      setFloorTableCount('0');
    } else if (type === 'table') {
      setTableName('');
      setTableNumber('');
      setTableFloorId(floors[0]?.id || '');
      setTableStatus('active');
    } else if (type === 'staff') {
      setStaffName('');
      setStaffRole('waiter');
      setStaffStatus('active');
      setStaffUsername('');
      setStaffPin('');
      setStaffPassword('');
    } else if (type === 'menu_item') {
      setMenuName('');
      setMenuDesc('');
      setMenuPrice('');
      setMenuCatId(categories[0]?.id || '');
      setMenuImg('');
      setMenuAvailable(true);
      setMenuIsVeg(true);
      setMenuVariants([{ label: 'Regular', price: '', is_available: true }]);
      setMenuAddons([]);
    } else if (type === 'category') {
      setCategoryName('');
    }

    setIsModalOpen(true);
  };

  // Color arrays for Recharts
  const PIE_COLORS = ['#D4AF37', '#996515', '#A0A0AB', '#62626B', '#10B981', '#3B82F6', '#EF4444'];

  if (loading || authLoading) {
    return (
      <div style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', backgroundColor: 'var(--color-bg-deep)' }}>
        <div className="loading-spinner" style={{ width: '40px', height: '40px' }}></div>
      </div>
    );
  }

  return (
    <div className="admin-layout">
      
      {/* Toast Alert logs */}
      <div className="toast-container">
        {toasts.map(t => (
          <div key={t.id} className={`toast ${t.type}`}>
            {t.type === 'success' && <Check size={18} style={{ color: 'var(--color-success)' }} />}
            {t.type === 'danger' && <X size={18} style={{ color: 'var(--color-danger)' }} />}
            <span style={{ fontSize: '0.9rem', fontWeight: 'bold' }}>{t.message}</span>
          </div>
        ))}
      </div>

      {/* Mobile Sidebar Drawer Backdrop */}
      <div
        className={`admin-sidebar-backdrop ${isSidebarOpen ? 'open' : ''}`}
        onClick={() => setIsSidebarOpen(false)}
      />

      {/* --- SIDEBAR NAVIGATION --- */}
      <aside className={`admin-sidebar ${isSidebarOpen ? 'open' : ''}`}>
        <div>
          {/* Logo Branding */}
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '10px', padding: '0 18px 20px 18px', borderBottom: '1px solid rgba(212,175,55,0.18)' }}>
            <div style={{ minWidth: 0 }}>
              <img
                src="/five-guyz-logo.png"
                alt="Five Guyz – Mandi & Family Restaurant"
                style={{ width: '100%', maxWidth: '188px', height: 'auto', objectFit: 'contain', display: 'block' }}
              />
              <span style={{ fontSize: '0.65rem', color: 'var(--color-primary-light)', letterSpacing: '1.4px', textTransform: 'uppercase', display: 'block', marginTop: '6px' }}>Admin Console</span>
            </div>
            <button
              type="button"
              className="admin-mobile-menu-btn"
              onClick={() => setIsSidebarOpen(false)}
              aria-label="Close navigation menu"
            >
              <X size={18} />
            </button>
          </div>

          {/* Nav List */}
          <nav style={{ padding: '24px 16px 0 16px', display: 'flex', flexDirection: 'column', gap: '8px' }}>
            {[
              { id: 'overview', label: 'Overview', icon: LayoutDashboard },
              { id: 'revenue-analytics', label: 'Revenue Analytics', icon: TrendingUp },
              { id: 'orders', label: 'Live Orders', icon: ClipboardList },
              { id: 'billing', label: 'Billing & History', icon: Receipt },
              { id: 'menu', label: 'Menu Catalog', icon: MenuIcon },
              { id: 'waiter-assignments', label: 'Waiter Assignments', icon: UserCheck },
              { id: 'floors', label: 'Floors', icon: Layers },
              { id: 'tables', label: 'Tables Map', icon: Smartphone },
              { id: 'staff', label: 'Staff Accounts', icon: Users },
            ].map((tab) => {
              const Icon = tab.icon;
              const isSelected = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  onClick={() => { setActiveTab(tab.id); setIsSidebarOpen(false); }}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '12px',
                    width: '100%',
                    padding: '12px 16px',
                    borderRadius: 'var(--border-radius-md)',
                    fontSize: '0.95rem',
                    fontWeight: '600',
                    color: isSelected ? '#000' : 'var(--color-text-secondary)',
                    background: isSelected ? 'linear-gradient(135deg, var(--color-primary) 0%, var(--color-primary-dark) 100%)' : 'transparent',
                    boxShadow: isSelected ? '0 4px 15px rgba(212,175,55,0.25)' : 'none'
                  }}
                >
                  <Icon size={18} />
                  {tab.label}
                </button>
              );
            })}
          </nav>
        </div>

        {/* Profile Card & Logout */}
        <div style={{ padding: '0 16px', borderTop: '1px solid rgba(255,255,255,0.05)', paddingTop: '20px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '16px', padding: '0 8px' }}>
            <div style={{
              width: '36px', height: '36px', borderRadius: '50%',
              background: 'rgba(255,255,255,0.05)', display: 'flex', alignItems: 'center', justifyContent: 'center',
              border: '1px solid var(--color-primary)', color: 'var(--color-primary)'
            }}>
              AD
            </div>
            <div>
              <h4 style={{ fontSize: '0.85rem', color: '#fff', fontWeight: 'bold' }}>{user?.name}</h4>
              <span style={{ fontSize: '0.7rem', color: 'var(--color-text-secondary)' }}>System Administrator</span>
            </div>
          </div>
          
          <button onClick={handleLogout} className="btn-secondary" style={{ width: '100%', border: '1px solid rgba(239,68,68,0.2)', color: 'var(--color-danger)', display: 'flex', gap: '8px' }}>
            <LogOut size={16} /> Log Out
          </button>
        </div>
      </aside>

      {/* --- MAIN CONTENT FRAME --- */}
      <div style={{ flex: 1, display: 'flex', flexDirection: 'column', minWidth: 0 }}>
        
        {/* Top Navbar */}
        <header className="admin-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
            <button
              type="button"
              className="admin-mobile-menu-btn"
              onClick={() => setIsSidebarOpen(true)}
              aria-label="Open navigation menu"
            >
              <MenuIcon size={20} />
            </button>
            <h2 className="font-luxury" style={{ color: '#fff', fontSize: '1.5rem', textTransform: 'capitalize' }}>{activeTab.replace('-', ' ')}</h2>
          </div>

          {/* Alarm Center logs */}
          <div style={{ display: 'flex', gap: '16px', alignItems: 'center' }}>
            {notifications.filter(n => n.status === 'pending').length > 0 && (
              <div style={{
                background: 'rgba(239,68,68,0.1)',
                border: '1px solid rgba(239,68,68,0.2)',
                color: 'var(--color-danger)',
                padding: '6px 12px',
                borderRadius: '8px',
                fontSize: '0.8rem',
                display: 'flex',
                alignItems: 'center',
                gap: '8px'
              }}>
                <ShieldAlert size={14} />
                <span><strong>{notifications.filter(n => n.status === 'pending').length}</strong> Live Table Alerts Pending</span>
              </div>
            )}
          </div>
        </header>

        {/* Dashboard Pages wrapper */}
        <main className="admin-main">
          {error && (
            <div style={{
              background: 'rgba(239,68,68,0.1)',
              border: '1px solid rgba(239,68,68,0.25)',
              color: 'var(--color-danger)',
              padding: '10px 14px',
              borderRadius: '10px',
              fontSize: '0.85rem',
              marginBottom: '18px'
            }}>
              {error}
            </div>
          )}
          
          {/* ================================================================ */}
          {/* 1. OVERVIEW VIEW */}
          {/* ================================================================ */}
          {activeTab === 'overview' && analytics && (
            <div className="animate-fade-in" style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
              
              {/* Core analytics blocks */}
              <div className="admin-stats-grid">
                {[
                  { title: "Today's Net Revenue", value: `₹${analytics.todayRevenue}`, icon: Receipt, desc: "From completed checkouts" },
                  { title: "Active Dine-In Tables", value: analytics.activeTables, icon: Smartphone, desc: "Tables currently dining" },
                  { title: "Closed Today", value: analytics.closedTables, desc: "Billed table transactions" },
                  { title: "Total Orders Today", value: analytics.totalOrders, desc: `${analytics.dineInOrders || analytics.totalOrders} Dine-in Orders placed` },
                ].map((stat, i) => {
                  const Icon = stat.icon || Award;
                  return (
                    <div key={i} className="glass-card" style={{ padding: '20px' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '8px' }}>
                        <span style={{ fontSize: '0.85rem', color: 'var(--color-text-secondary)', fontWeight: '600' }}>{stat.title}</span>
                        <Icon size={18} style={{ color: 'var(--color-primary)' }} />
                      </div>
                      <h3 style={{ fontSize: '1.8rem', color: '#fff', fontWeight: 'bold', marginBottom: '4px' }}>{stat.value}</h3>
                      <p style={{ fontSize: '0.75rem', color: 'var(--color-text-muted)' }}>{stat.desc}</p>
                    </div>
                  );
                })}
              </div>

              {/* Graphic Charts Grid */}
              <div className="admin-charts-grid">
                
                {/* 1. Revenue Trends hourly */}
                <div className="glass-card" style={{ padding: '24px', height: '380px', display: 'flex', flexDirection: 'column' }}>
                  <h3 className="font-luxury" style={{ color: 'var(--color-primary-light)', fontSize: '1.2rem', marginBottom: '16px' }}>Hourly Sales Trends</h3>
                  <div style={{ flex: 1 }}>
                    <ResponsiveContainer width="100%" height="100%">
                      <AreaChart data={analytics.hourlySales}>
                        <defs>
                          <linearGradient id="colorSales" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="5%" stopColor="var(--color-primary)" stopOpacity={0.4}/>
                            <stop offset="95%" stopColor="var(--color-primary)" stopOpacity={0}/>
                          </linearGradient>
                        </defs>
                        <XAxis dataKey="time" stroke="var(--color-text-muted)" fontSize={11} />
                        <YAxis stroke="var(--color-text-muted)" fontSize={11} />
                        <Tooltip contentStyle={{ background: 'var(--color-bg-elevated)', border: '1px solid rgba(212,175,55,0.2)', color: '#fff' }} />
                        <Area type="monotone" dataKey="sales" stroke="var(--color-primary)" fillOpacity={1} fill="url(#colorSales)" strokeWidth={2} />
                      </AreaChart>
                    </ResponsiveContainer>
                  </div>
                </div>

                {/* 2. Floors sales distribution */}
                <div className="glass-card" style={{ padding: '24px', height: '380px', display: 'flex', flexDirection: 'column' }}>
                  <h3 className="font-luxury" style={{ color: 'var(--color-primary-light)', fontSize: '1.2rem', marginBottom: '16px' }}>Revenue by Floor</h3>
                  <div style={{ flex: 1 }}>
                    <ResponsiveContainer width="100%" height="100%">
                      <PieChart>
                        <Pie
                          data={analytics.floorSales.filter(f => f.value > 0).length > 0 ? analytics.floorSales : [{name: 'No Sales', value: 1}]}
                          cx="50%"
                          cy="50%"
                          innerRadius={60}
                          outerRadius={90}
                          paddingAngle={5}
                          dataKey="value"
                        >
                          {analytics.floorSales.map((entry, index) => (
                            <Cell key={`cell-${index}`} fill={PIE_COLORS[index % PIE_COLORS.length]} />
                          ))}
                        </Pie>
                        <Tooltip contentStyle={{ background: 'var(--color-bg-elevated)', border: '1px solid rgba(212,175,55,0.2)', color: '#fff' }} />
                      </PieChart>
                    </ResponsiveContainer>
                  </div>
                  {/* Legend list */}
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '10px', justifyContent: 'center', fontSize: '0.8rem', marginTop: '10px' }}>
                    {(analytics.floorSales || []).map((entry, index) => (
                      <div key={index} style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                        <div style={{ width: '10px', height: '10px', background: PIE_COLORS[index % PIE_COLORS.length], borderRadius: '50%' }} />
                        <span style={{ color: 'var(--color-text-secondary)' }}>{entry.name}: ₹{entry.value}</span>
                      </div>
                    ))}
                  </div>
                </div>

              </div>

              {/* Top Selling Dishes & Live Notifications alert box */}
              <div className="admin-two-col">
                
                {/* Popular dishes */}
                <div className="glass-card" style={{ padding: '24px' }}>
                  <h3 className="font-luxury" style={{ color: 'var(--color-primary-light)', fontSize: '1.2rem', marginBottom: '16px' }}>Most Popular Dishes</h3>
                  <div className="admin-table-wrap">
                    <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.9rem' }}>
                      <thead>
                        <tr style={{ borderBottom: '1px solid rgba(255,255,255,0.06)', textAlign: 'left', color: 'var(--color-text-secondary)' }}>
                          <th style={{ padding: '10px 0' }}>Dish Name</th>
                          <th style={{ padding: '10px 0', textAlign: 'center' }}>Units Sold</th>
                          <th style={{ padding: '10px 0', textAlign: 'right' }}>Est. Revenue</th>
                        </tr>
                      </thead>
                      <tbody>
                        {(analytics.topDishes || []).map((dish, i) => (
                          <tr key={i} style={{ borderBottom: '1px solid rgba(255,255,255,0.03)' }}>
                            <td style={{ padding: '12px 0', color: '#fff', fontWeight: '500' }}>{dish.name}</td>
                            <td style={{ padding: '12px 0', textAlign: 'center', color: 'var(--color-primary-light)' }}>{dish.quantity}</td>
                            <td style={{ padding: '12px 0', textAlign: 'right', color: 'var(--color-success)' }}>₹{dish.revenue}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>

                {/* Alarm system logs */}
                <div className="glass-card" style={{ padding: '24px' }}>
                  <h3 className="font-luxury" style={{ color: 'var(--color-primary-light)', fontSize: '1.2rem', marginBottom: '16px' }}>Live Table Notifications</h3>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', maxHeight: '280px', overflowY: 'auto' }}>
                    {notifications.filter(n => n.status === 'pending').length === 0 ? (
                      <p style={{ color: 'var(--color-text-muted)', fontSize: '0.85rem', textAlign: 'center', padding: '40px 0' }}>No active waiter calls or bill requests.</p>
                    ) : (
                      notifications.filter(n => n.status === 'pending').map(n => (
                        <div key={n.id} style={{
                          background: 'rgba(255,255,255,0.02)', borderLeft: '3px solid var(--color-primary)',
                          borderRadius: '6px', padding: '12px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '10px'
                        }}>
                          <div>
                            <span style={{ fontSize: '0.85rem', color: '#fff', display: 'block', fontWeight: 'bold' }}>{n.message}</span>
                            <span style={{ fontSize: '0.7rem', color: 'var(--color-text-muted)' }}>{new Date(n.created_at).toLocaleTimeString()}</span>
                          </div>
                          <button 
                            onClick={() => handleAcknowledgeNotification(n.id)}
                            style={{ background: 'rgba(212,175,55,0.1)', color: 'var(--color-primary)', border: '1px solid var(--color-primary)', borderRadius: '4px', padding: '4px 10px', fontSize: '0.75rem' }}
                          >
                            Resolve
                          </button>
                        </div>
                      ))
                    )}
                  </div>
                </div>

              </div>

            </div>
          )}

          {/* ================================================================ */}
          {/* 1A. REVENUE ANALYTICS & FINANCIAL REPORTS */}
          {/* ================================================================ */}
          {activeTab === 'revenue-analytics' && (
            <AdminRevenueAnalytics
              token={token}
              onNotify={addToast}
              onAuthFailure={handleLogout}
            />
          )}

          {/* ================================================================ */}
          {/* 1B. LIVE ORDERS MONITOR */}
          {/* ================================================================ */}
          {activeTab === 'orders' && (
            <AdminLiveOrders
              orders={liveOrders}
              counts={orderStatusCounts}
              onOpenInvoice={openInvoice}
            />
          )}

          {/* ================================================================ */}
          {/* 2. BILLING & TABLES SYSTEM */}
          {/* ================================================================ */}
          {activeTab === 'billing' && (
            <div className="animate-fade-in" style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <h3 className="font-luxury" style={{ color: 'var(--color-primary-light)', fontSize: '1.3rem' }}>Running Table Bills</h3>
              </div>

              {/* Grid of floors mapping tables */}
              {floors.map(fl => {
                const floorTables = tables.filter(t => t.floor_id === fl.id);
                return (
                  <div key={fl.id} className="glass-card" style={{ padding: '24px', border: '1px solid rgba(255,255,255,0.05)' }}>
                    <h4 className="font-luxury" style={{ color: 'var(--color-primary)', fontSize: '1.1rem', marginBottom: '16px', borderBottom: '1px solid rgba(212,175,55,0.15)', paddingBottom: '8px' }}>
                      {fl.name}
                    </h4>

                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(200px, 1fr))', gap: '16px' }}>
                      {floorTables.map(tbl => {
                        // Find if this table has an open running bill
                        const openBill = bills.find(b => b.table_id === tbl.id && b.status !== 'paid');
                        return (
                          <div 
                            key={tbl.id} 
                            style={{
                              background: openBill ? 'rgba(212,175,55,0.03)' : 'rgba(255,255,255,0.01)',
                              border: openBill ? '1px solid rgba(212,175,55,0.3)' : '1px solid rgba(255,255,255,0.05)',
                              borderRadius: '12px',
                              padding: '16px',
                              display: 'flex',
                              flexDirection: 'column',
                              justifyContent: 'space-between',
                              height: '140px'
                            }}
                          >
                            <div>
                              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '4px' }}>
                                <span style={{ color: '#fff', fontWeight: 'bold' }}>{tbl.name}</span>
                                {tbl.status === 'disabled' ? (
                                  <span className="status-tag disabled" style={{ fontSize: '0.65rem', padding: '1px 6px' }}>Disabled</span>
                                ) : openBill ? (
                                  <span className="status-tag pending" style={{ fontSize: '0.65rem', padding: '1px 6px' }}>Occupied</span>
                                ) : (
                                  <span className="status-tag active" style={{ fontSize: '0.65rem', padding: '1px 6px' }}>Vacant</span>
                                )}
                              </div>
                              {openBill && (
                                <span style={{ color: 'var(--color-primary-light)', fontSize: '1.1rem', fontWeight: 'bold', display: 'block', margin: '4px 0' }}>
                                  ₹{openBill.grand_total}
                                </span>
                              )}
                            </div>

                            {openBill ? (
                              <button 
                                onClick={() => openInvoice(openBill.id)}
                                className="btn-primary" 
                                style={{ width: '100%', padding: '8px 0', fontSize: '0.8rem', borderRadius: '6px' }}
                              >
                                View Invoice / Close
                              </button>
                            ) : (
                              <span style={{ fontSize: '0.75rem', color: 'var(--color-text-muted)', fontStyle: 'italic' }}>No active orders</span>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                );
              })}

              {/* Full Bills & Payment History Table */}
              <AdminPaymentHistory bills={bills} onOpenInvoice={openInvoice} />
            </div>
          )}

          {/* ================================================================ */}
          {/* 3. MENU MANAGEMENT */}
          {/* ================================================================ */}
          {activeTab === 'menu' && (
            <div className="animate-fade-in" style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px' }}>
                <h3 className="font-luxury" style={{ color: 'var(--color-primary-light)', fontSize: '1.3rem' }}>Menu Catalog</h3>
                <div style={{ display: 'flex', gap: '12px', flexWrap: 'wrap' }}>
                  <button onClick={() => openAddModal('category')} className="btn-secondary" style={{ display: 'flex', gap: '6px', alignItems: 'center' }}>
                    <Plus size={16} /> New Category
                  </button>
                  <button onClick={() => openAddModal('menu_item')} className="btn-primary" style={{ display: 'flex', gap: '6px', alignItems: 'center' }}>
                    <Plus size={16} /> Add Food Item
                  </button>
                </div>
              </div>

              {/* Display categories list */}
              <div className="glass-card" style={{ padding: '20px' }}>
                <h4 style={{ color: '#fff', fontSize: '0.95rem', fontWeight: 'bold', marginBottom: '12px' }}>Food Categories ({categories.length})</h4>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '10px' }}>
                  {categories.map(c => (
                    <div key={c.id} style={{
                      background: 'rgba(255,255,255,0.02)', border: '1px solid rgba(255,255,255,0.05)',
                      borderRadius: '8px', padding: '8px 12px', display: 'flex', alignItems: 'center', gap: '10px'
                    }}>
                      <span style={{ fontSize: '0.9rem', color: '#fff' }}>{c.name}</span>
                      {deleteConfirm.type === 'category' && deleteConfirm.id === c.id ? (
                        <div style={{ display: 'flex', gap: '6px', alignItems: 'center', fontSize: '0.75rem' }}>
                          <span style={{ color: 'var(--color-danger)', fontWeight: 'bold' }}>Del?</span>
                          <button onClick={() => { handleDelete('category', c.id); setDeleteConfirm({ type: null, id: null }); }} style={{ color: 'var(--color-success)', fontWeight: 'bold', background: 'none', padding: '0 4px' }}>Y</button>
                          <button onClick={() => setDeleteConfirm({ type: null, id: null })} style={{ color: 'var(--color-text-secondary)', fontWeight: 'bold', background: 'none', padding: '0 4px' }}>N</button>
                        </div>
                      ) : (
                        <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                          <button
                            type="button"
                            onClick={() => openEditModal('category', c)}
                            style={{ color: 'var(--color-primary-light)', opacity: 0.85 }}
                            title={`Edit Category "${c.name}"`}
                          >
                            <Edit size={13} />
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeleteConfirm({ type: 'category', id: c.id })}
                            style={{ color: 'var(--color-danger)', opacity: 0.8 }}
                            title={`Delete Category "${c.name}"`}
                          >
                            <X size={14} />
                          </button>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </div>

              {/* Search & Category Filter for Menu Catalog */}
              <div className="glass-card" style={{ padding: '14px 18px', display: 'flex', flexWrap: 'wrap', gap: '12px', alignItems: 'center', justifyContent: 'space-between' }}>
                <input
                  type="text"
                  className="form-input"
                  placeholder="Search dishes by name or description..."
                  value={menuSearch}
                  onChange={(e) => setMenuSearch(e.target.value)}
                  style={{ flex: '1 1 240px', maxWidth: '360px', padding: '8px 12px', fontSize: '0.86rem' }}
                />
                <div style={{ display: 'flex', gap: '10px', alignItems: 'center', flexWrap: 'wrap' }}>
                  <select
                    className="form-input"
                    value={menuCatFilter}
                    onChange={(e) => setMenuCatFilter(e.target.value)}
                    style={{ width: 'auto', minWidth: '180px', padding: '8px 12px', fontSize: '0.84rem' }}
                  >
                    <option value="all">All Categories ({menuItems.length} dishes)</option>
                    <option value="unpublished">Unpublished / Pending Confirm ({menuItems.filter(i => !i.is_available).length})</option>
                    {categories.map((c) => {
                      const cnt = menuItems.filter(m => m.category_id === c.id).length;
                      return (
                        <option key={c.id} value={c.id.toString()}>
                          {c.name} ({cnt})
                        </option>
                      );
                    })}
                  </select>
                </div>
              </div>

              {/* Items grid */}
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(min(275px, 100%), 1fr))', gap: '18px' }}>
                {menuItems.filter((item) => {
                  const q = menuSearch.trim().toLowerCase();
                  const matchQ = !q || item.name.toLowerCase().includes(q) || (item.description && item.description.toLowerCase().includes(q));
                  if (!matchQ) return false;
                  if (menuCatFilter === 'all') return true;
                  if (menuCatFilter === 'unpublished') return !item.is_available;
                  return item.category_id === parseInt(menuCatFilter, 10);
                }).map(item => {
                  const cat = categories.find(c => c.id === item.category_id);
                  const vars = Array.isArray(item.variants) ? item.variants : [];
                  const addons = Array.isArray(item.addons) ? item.addons : [];
                  const isUnconfirmed = item.is_veg === null || item.is_veg === undefined;
                  return (
                    <div key={item.id} className="glass-card" style={{ display: 'flex', flexDirection: 'column', overflow: 'hidden', padding: 0, border: isUnconfirmed ? '1px solid rgba(245,158,11,0.4)' : undefined }}>
                      {item.image_url && (
                        <img src={item.image_url} alt={item.name} style={{ width: '100%', height: '130px', objectFit: 'cover' }} />
                      )}
                      <div style={{ padding: '16px', flex: 1, display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}>
                        <div>
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '8px', gap: '6px' }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
                              <span style={{ fontSize: '0.7rem', color: 'var(--color-primary)', background: 'rgba(212,175,55,0.08)', padding: '2px 8px', borderRadius: '4px' }}>
                                {cat?.name || 'Unassigned'}
                              </span>
                              {isUnconfirmed ? (
                                <span style={{
                                  display: 'inline-flex', alignItems: 'center', gap: '4px', fontSize: '0.68rem',
                                  color: '#F59E0B', background: 'rgba(245,158,11,0.12)',
                                  border: '1px solid rgba(245,158,11,0.35)',
                                  padding: '2px 7px', borderRadius: '4px', fontWeight: '600'
                                }}>
                                  Confirm Veg/Non-Veg
                                </span>
                              ) : (() => {
                                const isVeg = item.is_veg !== false && item.is_veg !== 0;
                                const col = isVeg ? '#10B981' : '#EF4444';
                                return (
                                  <span style={{
                                    display: 'inline-flex', alignItems: 'center', gap: '4px', fontSize: '0.68rem',
                                    color: col, background: isVeg ? 'rgba(16,185,129,0.1)' : 'rgba(239,68,68,0.1)',
                                    border: `1px solid ${isVeg ? 'rgba(16,185,129,0.25)' : 'rgba(239,68,68,0.25)'}`,
                                    padding: '2px 7px', borderRadius: '4px', fontWeight: '600'
                                  }}>
                                    <span style={{ width: '6px', height: '6px', borderRadius: '50%', background: col }} />
                                    {isVeg ? 'Veg' : 'Non-Veg'}
                                  </span>
                                );
                              })()}
                            </div>
                            
                            <span className={`status-tag ${item.is_available ? 'active' : 'disabled'}`} style={{ fontSize: '0.65rem' }}>
                              {item.is_available ? 'Available' : (isUnconfirmed ? 'Unpublished' : 'Out Of Stock')}
                            </span>
                          </div>

                          <h4 style={{ color: '#fff', fontSize: '1rem', fontWeight: 'bold', marginBottom: '4px' }}>{item.name}</h4>
                          <p style={{ color: 'var(--color-text-secondary)', fontSize: '0.75rem', marginBottom: '10px', display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>
                            {item.description}
                          </p>

                          {/* Portion Variants & Optional Add-ons chips */}
                          {(vars.length > 1 || addons.length > 0) && (
                            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '5px', marginBottom: '8px' }}>
                              {vars.length > 1 && vars.map((v) => (
                                <span key={v.id} style={{ fontSize: '0.68rem', color: 'var(--color-primary-light)', background: 'rgba(212,175,55,0.08)', border: '1px solid rgba(212,175,55,0.2)', padding: '2px 6px', borderRadius: '4px' }}>
                                  {v.label}: ₹{v.price}
                                </span>
                              ))}
                              {addons.map((a) => (
                                <span key={a.id} style={{ fontSize: '0.68rem', color: '#FCD34D', background: 'rgba(245,158,11,0.1)', border: '1px solid rgba(245,158,11,0.3)', padding: '2px 6px', borderRadius: '4px' }}>
                                  + {a.name} (+₹{a.price})
                                </span>
                              ))}
                            </div>
                          )}
                        </div>

                        <div>
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderTop: '1px solid rgba(255,255,255,0.05)', paddingTop: '12px', marginTop: '10px' }}>
                            <span style={{ color: 'var(--color-primary-light)', fontWeight: 'bold', fontSize: '1.05rem' }}>
                              {vars.length > 1 ? `From ₹${item.price}` : `₹${item.price}`}
                            </span>
                            <div style={{ display: 'flex', gap: '8px' }}>
                            {deleteConfirm.type === 'menu_item' && deleteConfirm.id === item.id ? (
                              <div style={{ display: 'flex', gap: '8px', alignItems: 'center', fontSize: '0.8rem' }}>
                                <span style={{ color: 'var(--color-danger)', fontWeight: 'bold' }}>Delete?</span>
                                <button onClick={() => { handleDelete('menu_item', item.id); setDeleteConfirm({ type: null, id: null }); }} className="btn-primary" style={{ padding: '4px 10px', fontSize: '0.75rem', background: 'var(--color-success)', color: '#000', boxShadow: 'none' }}>Yes</button>
                                <button onClick={() => setDeleteConfirm({ type: null, id: null })} className="btn-secondary" style={{ padding: '4px 10px', fontSize: '0.75rem' }}>No</button>
                              </div>
                            ) : (
                              <div style={{ display: 'flex', gap: '8px' }}>
                                <button onClick={() => openEditModal('menu_item', item)} className="btn-secondary" style={{ padding: '6px 10px', borderRadius: '6px' }}>
                                  <Edit size={14} />
                                </button>
                                <button onClick={() => setDeleteConfirm({ type: 'menu_item', id: item.id })} className="btn-secondary" style={{ padding: '6px 10px', borderRadius: '6px', color: 'var(--color-danger)' }}>
                                  <Trash2 size={14} />
                                </button>
                              </div>
                            )}
                            </div>
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* ================================================================ */}
          {/* 4. WAITER TABLE ASSIGNMENT MANAGEMENT */}
          {/* ================================================================ */}
          {activeTab === 'waiter-assignments' && (
            <div className="animate-fade-in" style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px' }}>
                <h3 className="font-luxury" style={{ color: 'var(--color-primary-light)', fontSize: '1.3rem' }}>Waiter Table Assignments</h3>
              </div>

              <div className="admin-assign-grid">
                
                {/* Left: Waiters list */}
                <div className="glass-card" style={{ padding: '24px' }}>
                  <h4 style={{ color: '#fff', fontSize: '1.05rem', fontWeight: 'bold', marginBottom: '16px' }}>Available Waiters</h4>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                    {staff.filter(s => s.role === 'waiter').map(waiter => {
                      const assignedCount = waiterTables.filter(wt => wt.waiter_id === waiter.id).length;
                      return (
                        <div key={waiter.id} style={{
                          background: 'rgba(255,255,255,0.02)', border: '1px solid rgba(255,255,255,0.05)',
                          borderRadius: '8px', padding: '12px 16px', display: 'flex', justifyContent: 'space-between', alignItems: 'center'
                        }}>
                          <div>
                            <strong style={{ color: '#fff', display: 'block', fontSize: '0.9rem' }}>{waiter.name}</strong>
                            <span style={{ fontSize: '0.75rem', color: waiter.has_pin ? 'var(--color-success)' : 'var(--color-warning)' }}>
                              {waiter.has_pin ? 'PIN Set (••••)' : 'No PIN Set'}
                            </span>
                          </div>
                          <span style={{ fontSize: '0.8rem', background: 'rgba(212,175,55,0.1)', color: 'var(--color-primary)', padding: '2px 8px', borderRadius: '12px', fontWeight: 'bold' }}>
                            {assignedCount} Tables
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Right: Table assignments matrix */}
                <div className="glass-card" style={{ padding: '24px' }}>
                  <h4 style={{ color: '#fff', fontSize: '1.05rem', fontWeight: 'bold', marginBottom: '16px' }}>Table Assignment Matrix</h4>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
                    {tables.map(tbl => {
                      const floor = floors.find(f => f.id === tbl.floor_id);
                      // Find current assigned waiter
                      const currentWt = waiterTables.find(wt => wt.table_id === tbl.id);
                      const currentWaiterObj = currentWt ? staff.find(s => s.id === currentWt.waiter_id) : null;

                      return (
                        <div key={tbl.id} style={{
                          background: 'rgba(255,255,255,0.01)', border: '1px solid rgba(255,255,255,0.04)',
                          borderRadius: '8px', padding: '14px 20px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px'
                        }}>
                          <div>
                            <span style={{ fontSize: '0.75rem', color: 'var(--color-text-secondary)' }}>{floor?.name || 'Floor'}</span>
                            <h5 style={{ color: '#fff', fontSize: '0.95rem', fontWeight: 'bold' }}>{tbl.name}</h5>
                          </div>

                          <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                            <select
                              value={currentWaiterObj?.id || ''}
                              onChange={(e) => handleReassignWaiter(currentWaiterObj?.id || null, e.target.value, tbl.id)}
                              className="form-input"
                              style={{ width: '180px', padding: '8px 12px', fontSize: '0.85rem' }}
                            >
                              <option value="">Unassigned</option>
                              {staff.filter(s => s.role === 'waiter' && s.status === 'active').map(s => (
                                <option key={s.id} value={s.id}>{s.name}</option>
                              ))}
                            </select>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>

              </div>
            </div>
          )}

          {/* ================================================================ */}
          {/* 5. FLOORS VIEWS */}
          {/* ================================================================ */}
          {activeTab === 'floors' && (
            <div className="animate-fade-in" style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px' }}>
                <h3 className="font-luxury" style={{ color: 'var(--color-primary-light)', fontSize: '1.3rem' }}>Floor Sections</h3>
                <button onClick={() => openAddModal('floor')} className="btn-primary" style={{ display: 'flex', gap: '6px', alignItems: 'center' }}>
                  <Plus size={16} /> Add Floor
                </button>
              </div>

              <div className="glass-card admin-table-wrap" style={{ padding: 0 }}>
                <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.9rem' }}>
                  <thead>
                    <tr style={{ background: 'rgba(255,255,255,0.02)', borderBottom: '1px solid rgba(255,255,255,0.06)', color: 'var(--color-text-secondary)', textAlign: 'left' }}>
                      <th style={{ padding: '16px 24px' }}>Floor Name</th>
                      <th style={{ padding: '16px 24px' }}>Status</th>
                      <th style={{ padding: '16px 24px' }}>Tables Count</th>
                      <th style={{ padding: '16px 24px', textAlign: 'right' }}>Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {floors.map(fl => {
                      const count = tables.filter(t => t.floor_id === fl.id).length;
                      return (
                        <tr key={fl.id} style={{ borderBottom: '1px solid rgba(255,255,255,0.03)' }}>
                          <td style={{ padding: '16px 24px', color: '#fff', fontWeight: 'bold' }}>{fl.name}</td>
                          <td style={{ padding: '16px 24px' }}>
                            <span className={`status-tag ${fl.status === 'active' ? 'active' : 'disabled'}`}>{fl.status}</span>
                          </td>
                          <td style={{ padding: '16px 24px', color: 'var(--color-primary-light)' }}>{count} Tables</td>
                          <td style={{ padding: '16px 24px', textAlign: 'right' }}>
                            {deleteConfirm.type === 'floor' && deleteConfirm.id === fl.id ? (
                              <div style={{ display: 'flex', gap: '8px', justifyContent: 'flex-end', alignItems: 'center', fontSize: '0.85rem' }}>
                                <span style={{ color: 'var(--color-danger)', fontWeight: 'bold' }}>Delete?</span>
                                <button onClick={() => { handleDelete('floor', fl.id); setDeleteConfirm({ type: null, id: null }); }} className="btn-primary" style={{ padding: '4px 10px', fontSize: '0.75rem', background: 'var(--color-success)', color: '#000', boxShadow: 'none' }}>Yes</button>
                                <button onClick={() => setDeleteConfirm({ type: null, id: null })} className="btn-secondary" style={{ padding: '4px 10px', fontSize: '0.75rem' }}>No</button>
                              </div>
                            ) : (
                              <div style={{ display: 'flex', gap: '8px', justifyContent: 'flex-end' }}>
                                <button onClick={() => openEditModal('floor', fl)} className="btn-secondary" style={{ padding: '6px 12px', borderRadius: '6px' }}>
                                  <Edit size={14} /> Edit
                                </button>
                                <button onClick={() => setDeleteConfirm({ type: 'floor', id: fl.id })} className="btn-secondary" style={{ padding: '6px 12px', borderRadius: '6px', color: 'var(--color-danger)' }}>
                                  <Trash2 size={14} /> Delete
                                </button>
                              </div>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* ================================================================ */}
          {/* 6. TABLES MAP VIEWS */}
          {/* ================================================================ */}
          {activeTab === 'tables' && (
            <div className="animate-fade-in" style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px' }}>
                <h3 className="font-luxury" style={{ color: 'var(--color-primary-light)', fontSize: '1.3rem' }}>Tables Map &amp; QR Codes</h3>
                <button onClick={() => openAddModal('table')} className="btn-primary" style={{ display: 'flex', gap: '6px', alignItems: 'center' }}>
                  <Plus size={16} /> Add Table
                </button>
              </div>

              {/* Mobile Wi-Fi QR Base URL Bar (auto-derived from LAN interface, never hardcoded) */}
              <div className="glass-card" style={{ padding: '16px 20px', display: 'flex', flexWrap: 'wrap', gap: '12px', alignItems: 'center', justifyContent: 'space-between' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flex: '1 1 280px' }}>
                  <Wifi size={18} style={{ color: isLocalhostHost((() => { try { return new URL(qrBaseUrl).hostname; } catch { return 'localhost'; } })()) ? 'var(--color-warning)' : 'var(--color-success)', flexShrink: 0 }} />
                  <div>
                    <div style={{ fontSize: '0.85rem', fontWeight: '600', color: '#fff' }}>Mobile Wi-Fi QR Base URL</div>
                    <div style={{ fontSize: '0.75rem', color: 'var(--color-text-secondary)' }}>
                      {networkInfo?.lanIp
                        ? `Auto-detected LAN IP (${networkInfo.candidates?.[0]?.interface || 'Wi-Fi'}). Phones on the same Wi-Fi will scan directly into the menu.`
                        : 'Enter your computer LAN IP & port so mobile phones on the restaurant Wi-Fi can open scanned QR codes.'}
                    </div>
                  </div>
                </div>
                <div style={{ display: 'flex', gap: '8px', alignItems: 'center', flex: '1 1 320px', justifyContent: 'flex-end', flexWrap: 'wrap' }}>
                  {networkInfo?.candidates?.length > 1 && (
                    <select
                      className="form-input"
                      style={{ width: 'auto', padding: '8px 10px', fontSize: '0.8rem' }}
                      value={qrBaseUrl}
                      onChange={(e) => {
                        setQrBaseUrl(e.target.value);
                        setQrCustomOverride(true);
                      }}
                    >
                      {networkInfo.candidates.map((c) => {
                        const port = (typeof window !== 'undefined' && window.location?.port) || networkInfo.frontendPort || 5173;
                        const optUrl = `http://${c.address}:${port}`;
                        return (
                          <option key={c.address} value={optUrl}>
                            {c.interface} ({c.address})
                          </option>
                        );
                      })}
                    </select>
                  )}
                  <input
                    type="url"
                    className="form-input"
                    value={qrBaseUrl}
                    onChange={(e) => {
                      setQrBaseUrl(e.target.value);
                      setQrCustomOverride(true);
                    }}
                    placeholder="http://<your-lan-ip>:5173"
                    style={{ maxWidth: '280px', padding: '8px 12px', fontSize: '0.82rem', fontFamily: 'monospace' }}
                    aria-label="QR Code Base URL"
                  />
                  {qrCustomOverride && (
                    <button
                      type="button"
                      className="btn-secondary"
                      style={{ padding: '8px 12px', fontSize: '0.78rem' }}
                      onClick={() => {
                        setQrCustomOverride(false);
                        setQrBaseUrl(resolveQrBaseUrl(networkInfo));
                      }}
                    >
                      Auto
                    </button>
                  )}
                </div>
              </div>

              <div className="glass-card" style={{ padding: 0, overflowX: 'auto' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.9rem' }}>
                  <thead>
                    <tr style={{ background: 'rgba(255,255,255,0.02)', borderBottom: '1px solid rgba(255,255,255,0.06)', color: 'var(--color-text-secondary)', textAlign: 'left' }}>
                      <th style={{ padding: '16px 20px' }}>Table</th>
                      <th style={{ padding: '16px 20px' }}>Floor Section</th>
                      <th style={{ padding: '16px 20px' }}>Assigned Categories</th>
                      <th style={{ padding: '16px 20px' }}>Scannable QR Code</th>
                      <th style={{ padding: '16px 20px' }}>Status</th>
                      <th style={{ padding: '16px 20px', textAlign: 'right' }}>QR &amp; Table Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {tables.map(tbl => {
                      const fl = floors.find(f => f.id === tbl.floor_id);
                      const tableQrUrl = buildTableQrUrl(qrBaseUrl, tbl.qr_code_key);
                      const qrThumb = qrThumbnails[tbl.qr_code_key];
                      const isActive = tbl.status === 'active';
                      const assignedCatIds = tableCategories.filter(tc => tc.table_id === tbl.id).map(tc => tc.category_id);
                      const assignedCats = categories.filter(c => assignedCatIds.includes(c.id));
                      return (
                        <tr key={tbl.id} style={{ borderBottom: '1px solid rgba(255,255,255,0.03)' }}>
                          <td style={{ padding: '14px 20px' }}>
                            <div style={{ color: '#fff', fontWeight: 'bold' }}>{tbl.name}</div>
                            <span style={{ fontSize: '0.75rem', color: 'var(--color-primary-light)' }}>Table #{tbl.table_number}</span>
                          </td>
                          <td style={{ padding: '14px 20px', color: 'var(--color-text-secondary)' }}>{fl?.name || 'Unknown Floor'}</td>
                          <td style={{ padding: '14px 20px', maxWidth: '240px' }}>
                            {assignedCats.length === 0 ? (
                              <span style={{
                                fontSize: '0.74rem',
                                color: 'var(--color-text-secondary)',
                                background: 'rgba(255,255,255,0.04)',
                                border: '1px solid rgba(255,255,255,0.08)',
                                padding: '3px 9px',
                                borderRadius: '9999px',
                                display: 'inline-block'
                              }}>
                                All Categories
                              </span>
                            ) : (
                              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '5px' }}>
                                {assignedCats.map((cat) => (
                                  <span
                                    key={cat.id}
                                    style={{
                                      fontSize: '0.72rem',
                                      color: 'var(--color-primary-light)',
                                      background: 'rgba(212,175,55,0.1)',
                                      border: '1px solid rgba(212,175,55,0.3)',
                                      padding: '2px 8px',
                                      borderRadius: '9999px',
                                      whiteSpace: 'nowrap'
                                    }}
                                  >
                                    {cat.name}
                                  </span>
                                ))}
                              </div>
                            )}
                          </td>
                          <td style={{ padding: '14px 20px' }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                              {isActive && qrThumb ? (
                                <button
                                  type="button"
                                  onClick={() => setActiveQrTable({ table: tbl, floorName: fl?.name || 'Dining Section' })}
                                  title={`View QR for ${tbl.name}`}
                                  style={{ background: '#fff', padding: '4px', borderRadius: '6px', border: '1px solid var(--color-primary)', flexShrink: 0 }}
                                >
                                  <img src={qrThumb} alt={`QR for ${tbl.name}`} style={{ width: '44px', height: '44px', display: 'block' }} />
                                </button>
                              ) : (
                                <div style={{ width: '52px', height: '52px', borderRadius: '6px', background: 'rgba(255,255,255,0.03)', border: '1px dashed rgba(255,255,255,0.12)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--color-text-muted)', flexShrink: 0 }}>
                                  <QrCode size={20} />
                                </div>
                              )}
                              <div style={{ minWidth: 0 }}>
                                <a
                                  href={tableQrUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  style={{ textDecoration: 'underline', color: 'var(--color-primary)', fontFamily: 'monospace', fontSize: '0.8rem', display: 'block' }}
                                >
                                  /table/{tbl.qr_code_key}
                                </a>
                                <span style={{ fontSize: '0.7rem', color: 'var(--color-text-muted)', fontFamily: 'monospace' }}>
                                  {isActive ? tableQrUrl : 'Enable table to activate QR'}
                                </span>
                              </div>
                            </div>
                          </td>
                          <td style={{ padding: '14px 20px' }}>
                            <span className={`status-tag ${isActive ? 'active' : 'disabled'}`}>{tbl.status}</span>
                          </td>
                          <td style={{ padding: '14px 20px', textAlign: 'right' }}>
                            {deleteConfirm.type === 'table' && deleteConfirm.id === tbl.id ? (
                              <div style={{ display: 'flex', gap: '8px', justifyContent: 'flex-end', alignItems: 'center', fontSize: '0.85rem' }}>
                                <span style={{ color: 'var(--color-danger)', fontWeight: 'bold' }}>Delete?</span>
                                <button onClick={() => { handleDelete('table', tbl.id); setDeleteConfirm({ type: null, id: null }); }} className="btn-primary" style={{ padding: '4px 10px', fontSize: '0.75rem', background: 'var(--color-success)', color: '#000', boxShadow: 'none' }}>Yes</button>
                                <button onClick={() => setDeleteConfirm({ type: null, id: null })} className="btn-secondary" style={{ padding: '4px 10px', fontSize: '0.75rem' }}>No</button>
                              </div>
                            ) : (
                              <div style={{ display: 'flex', gap: '6px', justifyContent: 'flex-end', flexWrap: 'wrap' }}>
                                {isActive && (
                                  <>
                                    <button
                                      type="button"
                                      onClick={() => setActiveQrTable({ table: tbl, floorName: fl?.name || 'Dining Section' })}
                                      className="btn-outline-gold"
                                      style={{ padding: '6px 10px', borderRadius: '6px', fontSize: '0.78rem' }}
                                      title={`View QR for ${tbl.name}`}
                                    >
                                      <QrCode size={14} /> View QR
                                    </button>
                                    <button
                                      type="button"
                                      onClick={async () => {
                                        try {
                                          await downloadTableQrPng(tbl, fl?.name || 'Dining Section', tableQrUrl);
                                          addToast(`Downloaded QR PNG for ${tbl.name}`, 'success');
                                        } catch {
                                          addToast('Failed to download QR PNG', 'danger');
                                        }
                                      }}
                                      className="btn-secondary"
                                      style={{ padding: '6px 10px', borderRadius: '6px', fontSize: '0.78rem' }}
                                      title={`Download PNG for ${tbl.name}`}
                                    >
                                      <Download size={14} /> PNG
                                    </button>
                                    <button
                                      type="button"
                                      onClick={async () => {
                                        try {
                                          await printTableQrCard(tbl, fl?.name || 'Dining Section', tableQrUrl);
                                        } catch (err) {
                                          addToast(err.message || 'Could not open print preview', 'danger');
                                        }
                                      }}
                                      className="btn-secondary"
                                      style={{ padding: '6px 10px', borderRadius: '6px', fontSize: '0.78rem' }}
                                      title={`Print QR for ${tbl.name}`}
                                    >
                                      <Printer size={14} /> Print
                                    </button>
                                  </>
                                )}
                                <button
                                  type="button"
                                  onClick={() => setActiveCategoryTable({ table: tbl, floorName: fl?.name || 'Dining Section' })}
                                  className="btn-secondary"
                                  style={{ padding: '6px 10px', borderRadius: '6px', fontSize: '0.78rem', borderColor: assignedCats.length > 0 ? 'rgba(212,175,55,0.45)' : undefined, color: assignedCats.length > 0 ? 'var(--color-primary-light)' : undefined }}
                                  title={`Assign food categories for ${tbl.name}`}
                                >
                                  <Tags size={14} /> Categories
                                </button>
                                <button onClick={() => openEditModal('table', tbl)} className="btn-secondary" style={{ padding: '6px 10px', borderRadius: '6px', fontSize: '0.78rem' }}>
                                  <Edit size={14} /> Edit
                                </button>
                                <button onClick={() => setDeleteConfirm({ type: 'table', id: tbl.id })} className="btn-secondary" style={{ padding: '6px 10px', borderRadius: '6px', fontSize: '0.78rem', color: 'var(--color-danger)' }}>
                                  <Trash2 size={14} /> Delete
                                </button>
                              </div>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* ================================================================ */}
          {/* 7. STAFF ACCOUNTS VIEWS */}
          {/* ================================================================ */}
          {activeTab === 'staff' && (
            <div className="animate-fade-in" style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px' }}>
                <h3 className="font-luxury" style={{ color: 'var(--color-primary-light)', fontSize: '1.3rem' }}>Staff Accounts</h3>
                <button onClick={() => openAddModal('staff')} className="btn-primary" style={{ display: 'flex', gap: '6px', alignItems: 'center' }}>
                  <Plus size={16} /> Add Staff Account
                </button>
              </div>

              <div className="glass-card admin-table-wrap" style={{ padding: 0 }}>
                <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.9rem' }}>
                  <thead>
                    <tr style={{ background: 'rgba(255,255,255,0.02)', borderBottom: '1px solid rgba(255,255,255,0.06)', color: 'var(--color-text-secondary)', textAlign: 'left' }}>
                      <th style={{ padding: '16px 24px' }}>Staff Name</th>
                      <th style={{ padding: '16px 24px' }}>System Role</th>
                      <th style={{ padding: '16px 24px' }}>Access Info</th>
                      <th style={{ padding: '16px 24px' }}>Account Status</th>
                      <th style={{ padding: '16px 24px', textAlign: 'right' }}>Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {staff.map(s => (
                      <tr key={s.id} style={{ borderBottom: '1px solid rgba(255,255,255,0.03)' }}>
                        <td style={{ padding: '16px 24px', color: '#fff', fontWeight: 'bold' }}>{s.name}</td>
                        <td style={{ padding: '16px 24px', textTransform: 'capitalize', fontWeight: '600' }}>
                          <span style={{
                            color: s.role === 'admin' ? 'var(--color-primary)' : s.role === 'kitchen' ? 'var(--color-info)' : '#fff',
                            background: s.role === 'admin' ? 'rgba(212,175,55,0.08)' : s.role === 'kitchen' ? 'rgba(59,130,246,0.08)' : 'rgba(255,255,255,0.05)',
                            padding: '2px 8px', borderRadius: '4px', fontSize: '0.8rem'
                          }}>
                            {s.role}
                          </span>
                        </td>
                        <td style={{ padding: '16px 24px', color: 'var(--color-text-secondary)' }}>
                          {s.role === 'admin' ? (
                            `Username: ${s.username}`
                          ) : (
                            <span className={`status-tag ${s.has_pin ? 'active' : 'pending'}`} style={{ fontSize: '0.72rem', padding: '2px 10px' }}>
                              {s.has_pin ? 'PIN Set' : 'No PIN Set'}
                            </span>
                          )}
                        </td>
                        <td style={{ padding: '16px 24px' }}>
                          <span className={`status-tag ${s.status === 'active' ? 'active' : 'disabled'}`}>{s.status}</span>
                        </td>
                        <td style={{ padding: '16px 24px', textAlign: 'right' }}>
                          {deleteConfirm.type === 'staff' && deleteConfirm.id === s.id ? (
                            <div style={{ display: 'flex', gap: '8px', justifyContent: 'flex-end', alignItems: 'center', fontSize: '0.85rem' }}>
                              <span style={{ color: 'var(--color-danger)', fontWeight: 'bold' }}>Delete?</span>
                              <button onClick={() => { handleDelete('staff', s.id); setDeleteConfirm({ type: null, id: null }); }} className="btn-primary" style={{ padding: '4px 10px', fontSize: '0.75rem', background: 'var(--color-success)', color: '#000', boxShadow: 'none' }}>Yes</button>
                              <button onClick={() => setDeleteConfirm({ type: null, id: null })} className="btn-secondary" style={{ padding: '4px 10px', fontSize: '0.75rem' }}>No</button>
                            </div>
                          ) : (
                            <div style={{ display: 'flex', gap: '8px', justifyContent: 'flex-end', flexWrap: 'wrap' }}>
                              {s.role !== 'admin' && (
                                <button
                                  type="button"
                                  onClick={() => setResetPinStaff(s)}
                                  className="btn-outline-gold"
                                  style={{ padding: '6px 12px', borderRadius: '6px', fontSize: '0.8rem' }}
                                  title={`Reset 4-digit PIN for ${s.name}`}
                                >
                                  <KeyRound size={14} /> Reset PIN
                                </button>
                              )}
                              <button onClick={() => openEditModal('staff', s)} className="btn-secondary" style={{ padding: '6px 12px', borderRadius: '6px' }}>
                                <Edit size={14} /> Edit
                              </button>
                              <button 
                                onClick={() => setDeleteConfirm({ type: 'staff', id: s.id })} 
                                className="btn-secondary" 
                                style={{ padding: '6px 12px', borderRadius: '6px', color: 'var(--color-danger)' }} 
                                disabled={s.role === 'admin' && s.username === 'admin'}
                              >
                                <Trash2 size={14} /> Delete
                              </button>
                            </div>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

        </main>
      </div>

      {/* ================================================================ */}
      {/* GENERIC INPUT DIALOG MODAL */}
      {/* ================================================================ */}
      {isModalOpen && (
        <div style={{
          position: 'fixed', top: 0, left: 0, right: 0, bottom: 0,
          backgroundColor: 'rgba(0,0,0,0.8)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 500,
          padding: '16px'
        }}>
          <div className="glass-card animate-fade-in" style={{ width: '100%', maxWidth: modalType === 'menu_item' ? '550px' : '450px', border: '1px solid var(--color-primary)', maxHeight: '90vh', overflowY: 'auto' }}>
            
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px' }}>
              <h3 className="font-luxury" style={{ color: 'var(--color-primary-light)', fontSize: '1.25rem' }}>
                {modalAction === 'add' ? 'Add New' : 'Edit'} {modalType.replace('_', ' ').toUpperCase()}
              </h3>
              <button onClick={() => setIsModalOpen(false)} style={{ background: 'rgba(255,255,255,0.05)', padding: '4px', borderRadius: '50%', color: 'var(--color-text-secondary)' }}>
                <X size={18} />
              </button>
            </div>

            {/* --- FLOOR FORM --- */}
            {modalType === 'floor' && (
              <form onSubmit={handleFloorSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
                <div>
                  <label style={{ fontSize: '0.85rem', color: 'var(--color-text-secondary)', display: 'block', marginBottom: '6px' }}>Floor Name Section *</label>
                  <input type="text" className="form-input" placeholder="e.g. Ground Floor, Rooftop Lounge" value={floorName} onChange={(e) => setFloorName(e.target.value)} required />
                </div>
                <div>
                  <label style={{ fontSize: '0.85rem', color: 'var(--color-text-secondary)', display: 'block', marginBottom: '6px' }}>Number of Tables</label>
                  <input type="number" min="0" className="form-input" placeholder="e.g. 5" value={floorTableCount} onChange={(e) => setFloorTableCount(e.target.value)} />
                  <span style={{ fontSize: '0.7rem', color: 'var(--color-text-muted)', marginTop: '4px', display: 'block' }}>
                    {modalAction === 'add' 
                      ? "Automatically generates table listings for this section" 
                      : "Adjusting this will create new tables or clean up extra tail tables"}
                  </span>
                </div>
                {modalAction === 'edit' && (
                  <div>
                    <label style={{ fontSize: '0.85rem', color: 'var(--color-text-secondary)', display: 'block', marginBottom: '6px' }}>Status</label>
                    <select className="form-input" value={floorStatus} onChange={(e) => setFloorStatus(e.target.value)}>
                      <option value="active">Active</option>
                      <option value="disabled">Disabled</option>
                    </select>
                  </div>
                )}
                <button type="submit" className="btn-primary" style={{ width: '100%', marginTop: '8px' }}>Save Floor</button>
              </form>
            )}

            {/* --- TABLE FORM --- */}
            {modalType === 'table' && (
              <form onSubmit={handleTableSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
                <div>
                  <label style={{ fontSize: '0.85rem', color: 'var(--color-text-secondary)', display: 'block', marginBottom: '6px' }}>Floor Section *</label>
                  <select className="form-input" value={tableFloorId} onChange={(e) => setTableFloorId(e.target.value)} required>
                    {floors.map(f => (
                      <option key={f.id} value={f.id}>{f.name}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label style={{ fontSize: '0.85rem', color: 'var(--color-text-secondary)', display: 'block', marginBottom: '6px' }}>Table Number *</label>
                  <input type="text" className="form-input" placeholder="e.g. 1, 2A, 14" value={tableNumber} onChange={(e) => setTableNumber(e.target.value)} required />
                </div>
                <div>
                  <label style={{ fontSize: '0.85rem', color: 'var(--color-text-secondary)', display: 'block', marginBottom: '6px' }}>Table Name *</label>
                  <input type="text" className="form-input" placeholder="e.g. Table 1, Table 2 VIP" value={tableName} onChange={(e) => setTableName(e.target.value)} required />
                </div>
                {modalAction === 'edit' && (
                  <div>
                    <label style={{ fontSize: '0.85rem', color: 'var(--color-text-secondary)', display: 'block', marginBottom: '6px' }}>Status</label>
                    <select className="form-input" value={tableStatus} onChange={(e) => setTableStatus(e.target.value)}>
                      <option value="active">Active</option>
                      <option value="disabled">Disabled</option>
                    </select>
                  </div>
                )}
                <button type="submit" className="btn-primary" style={{ width: '100%', marginTop: '8px' }}>Save Table</button>
              </form>
            )}

            {/* --- STAFF FORM --- */}
            {modalType === 'staff' && (
              <form onSubmit={handleStaffSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
                <div>
                  <label style={{ fontSize: '0.85rem', color: 'var(--color-text-secondary)', display: 'block', marginBottom: '6px' }}>Staff Full Name *</label>
                  <input type="text" className="form-input" placeholder="e.g. Ravi Kumar" value={staffName} onChange={(e) => setStaffName(e.target.value)} required />
                </div>
                <div>
                  <label style={{ fontSize: '0.85rem', color: 'var(--color-text-secondary)', display: 'block', marginBottom: '6px' }}>System Role *</label>
                  <select className="form-input" value={staffRole} onChange={(e) => setStaffRole(e.target.value)} required>
                    <option value="waiter">Waiter (PIN login)</option>
                    <option value="kitchen">Kitchen Staff / Chef (PIN login)</option>
                    <option value="admin">System Admin (Password login)</option>
                  </select>
                </div>

                {staffRole === 'admin' ? (
                  <>
                    <div>
                      <label style={{ fontSize: '0.85rem', color: 'var(--color-text-secondary)', display: 'block', marginBottom: '6px' }}>Admin Username *</label>
                      <input type="text" className="form-input" placeholder="e.g. manager_ravi" value={staffUsername} onChange={(e) => setStaffUsername(e.target.value)} required />
                    </div>
                    <div>
                      <label style={{ fontSize: '0.85rem', color: 'var(--color-text-secondary)', display: 'block', marginBottom: '6px' }}>
                        Admin Password {modalAction === 'edit' && '(leave blank to keep current)'}
                      </label>
                      <input type="password" className="form-input" placeholder="Password minimum 6 chars" value={staffPassword} onChange={(e) => setStaffPassword(e.target.value)} required={modalAction === 'add'} />
                    </div>
                  </>
                ) : (
                  <div>
                    <label style={{ fontSize: '0.85rem', color: 'var(--color-text-secondary)', display: 'block', marginBottom: '6px' }}>
                      Login Touch PIN (4 digits) {modalAction === 'edit' ? '(leave blank to keep current)' : '*'}
                    </label>
                    <input
                      type="password"
                      inputMode="numeric"
                      pattern="\d{4}"
                      maxLength="4"
                      className="form-input"
                      placeholder={modalAction === 'edit' ? '•••• (unchanged if blank)' : 'e.g. 1234'}
                      value={staffPin}
                      onChange={(e) => setStaffPin(e.target.value.replace(/\D/g, '').slice(0, 4))}
                      required={modalAction === 'add'}
                    />
                  </div>
                )}

                {modalAction === 'edit' && (
                  <div>
                    <label style={{ fontSize: '0.85rem', color: 'var(--color-text-secondary)', display: 'block', marginBottom: '6px' }}>Account Status</label>
                    <select className="form-input" value={staffStatus} onChange={(e) => setStaffStatus(e.target.value)}>
                      <option value="active">Active</option>
                      <option value="inactive">Inactive</option>
                    </select>
                  </div>
                )}

                <button type="submit" className="btn-primary" style={{ width: '100%', marginTop: '8px' }}>Save Staff Account</button>
              </form>
            )}

            {/* --- MENU ITEM FORM --- */}
            {modalType === 'menu_item' && (
              <form onSubmit={handleMenuSubmit} style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '16px' }}>
                <div style={{ gridColumn: '1 / -1' }}>
                  <label style={{ fontSize: '0.85rem', color: 'var(--color-text-secondary)', display: 'block', marginBottom: '6px' }}>Dish Name *</label>
                  <input type="text" className="form-input" placeholder="e.g. Chicken Fry Mandi" value={menuName} onChange={(e) => setMenuName(e.target.value)} required />
                </div>
                <div style={{ gridColumn: '1 / -1' }}>
                  <label style={{ fontSize: '0.85rem', color: 'var(--color-text-secondary)', display: 'block', marginBottom: '6px' }}>Description</label>
                  <textarea className="form-input" rows="2" placeholder="Describe the item, ingredients..." value={menuDesc} onChange={(e) => setMenuDesc(e.target.value)} style={{ resize: 'none' }} />
                </div>
                <div>
                  <label style={{ fontSize: '0.85rem', color: 'var(--color-text-secondary)', display: 'block', marginBottom: '6px' }}>Category *</label>
                  <select className="form-input" value={menuCatId} onChange={(e) => setMenuCatId(e.target.value)} required>
                    {categories.map(c => (
                      <option key={c.id} value={c.id}>{c.name}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label style={{ fontSize: '0.85rem', color: 'var(--color-text-secondary)', display: 'block', marginBottom: '6px' }}>Image URL or Upload (optional)</label>
                  <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
                    <input type="text" className="form-input" placeholder="https://... or /uploads/images/..." value={menuImg} onChange={(e) => setMenuImg(e.target.value)} />
                    <label className="btn-secondary" style={{ padding: '9px 12px', fontSize: '0.78rem', cursor: 'pointer', whiteSpace: 'nowrap' }}>
                      Upload
                      <input
                        type="file"
                        accept="image/jpeg,image/png,image/webp"
                        style={{ display: 'none' }}
                        onChange={async (ev) => {
                          const file = ev.target.files?.[0];
                          if (!file) return;
                          const form = new FormData();
                          form.append('image', file);
                          try {
                            const upRes = await fetch(apiUrl('/api/files/menu-image'), {
                              method: 'POST',
                              headers: { Authorization: `Bearer ${token}` },
                              body: form
                            });
                            const upData = await upRes.json();
                            if (!upRes.ok) throw new Error(upData.error || 'Upload failed');
                            setMenuImg(upData.file.url);
                            addToast('Dish image uploaded');
                          } catch (err) {
                            addToast(err.message || 'Image upload failed', 'danger');
                          } finally {
                            ev.target.value = '';
                          }
                        }}
                      />
                    </label>
                  </div>
                </div>

                {/* Portion Variants Editor */}
                <div style={{ gridColumn: '1 / -1', background: 'rgba(255,255,255,0.02)', border: '1px solid rgba(212,175,55,0.18)', borderRadius: '10px', padding: '12px' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
                    <label style={{ fontSize: '0.84rem', color: 'var(--color-primary-light)', fontWeight: '600' }}>Portion Variants &amp; Prices *</label>
                    <button
                      type="button"
                      className="btn-secondary"
                      style={{ padding: '4px 10px', fontSize: '0.75rem' }}
                      onClick={() => setMenuVariants((prev) => [...prev, { label: '', price: '', is_available: true }])}
                    >
                      <Plus size={12} /> Add Portion
                    </button>
                  </div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                    {menuVariants.map((v, idx) => (
                      <div key={idx} style={{ display: 'grid', gridTemplateColumns: '1.5fr 1fr auto', gap: '8px', alignItems: 'center' }}>
                        <input
                          type="text"
                          className="form-input"
                          placeholder="e.g. Regular, Single, Full, 1 Pc"
                          value={v.label}
                          onChange={(e) => setMenuVariants((prev) => prev.map((x, i) => (i === idx ? { ...x, label: e.target.value } : x)))}
                          style={{ padding: '8px 10px', fontSize: '0.84rem' }}
                          required
                        />
                        <input
                          type="number"
                          step="0.01"
                          min="1"
                          className="form-input"
                          placeholder="Price ₹"
                          value={v.price}
                          onChange={(e) => setMenuVariants((prev) => prev.map((x, i) => (i === idx ? { ...x, price: e.target.value } : x)))}
                          style={{ padding: '8px 10px', fontSize: '0.84rem' }}
                          required
                        />
                        {menuVariants.length > 1 && (
                          <button
                            type="button"
                            onClick={() => setMenuVariants((prev) => prev.filter((_, i) => i !== idx))}
                            style={{ color: 'var(--color-danger)', padding: '6px' }}
                            title="Remove portion"
                          >
                            <X size={15} />
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                </div>

                {/* Optional Add-ons Editor */}
                <div style={{ gridColumn: '1 / -1', background: 'rgba(255,255,255,0.02)', border: '1px solid rgba(255,255,255,0.08)', borderRadius: '10px', padding: '12px' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
                    <label style={{ fontSize: '0.84rem', color: 'var(--color-text-secondary)', fontWeight: '600' }}>Optional Add-ons (e.g. 1 by 2 Split)</label>
                    <button
                      type="button"
                      className="btn-secondary"
                      style={{ padding: '4px 10px', fontSize: '0.75rem' }}
                      onClick={() => setMenuAddons((prev) => [...prev, { name: '', price: '', is_available: true }])}
                    >
                      <Plus size={12} /> Add Add-on
                    </button>
                  </div>
                  {menuAddons.length === 0 ? (
                    <span style={{ fontSize: '0.76rem', color: 'var(--color-text-muted)' }}>No optional add-ons configured.</span>
                  ) : (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                      {menuAddons.map((a, idx) => (
                        <div key={idx} style={{ display: 'grid', gridTemplateColumns: '1.5fr 1fr auto', gap: '8px', alignItems: 'center' }}>
                          <input
                            type="text"
                            className="form-input"
                            placeholder="e.g. 1 by 2 (Split)"
                            value={a.name}
                            onChange={(e) => setMenuAddons((prev) => prev.map((x, i) => (i === idx ? { ...x, name: e.target.value } : x)))}
                            style={{ padding: '8px 10px', fontSize: '0.84rem' }}
                          />
                          <input
                            type="number"
                            step="0.01"
                            min="0"
                            className="form-input"
                            placeholder="Extra ₹"
                            value={a.price}
                            onChange={(e) => setMenuAddons((prev) => prev.map((x, i) => (i === idx ? { ...x, price: e.target.value } : x)))}
                            style={{ padding: '8px 10px', fontSize: '0.84rem' }}
                          />
                          <button
                            type="button"
                            onClick={() => setMenuAddons((prev) => prev.filter((_, i) => i !== idx))}
                            style={{ color: 'var(--color-danger)', padding: '6px' }}
                            title="Remove add-on"
                          >
                            <X size={15} />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div style={{ gridColumn: '1 / -1' }}>
                  <label style={{ fontSize: '0.85rem', color: 'var(--color-text-secondary)', display: 'block', marginBottom: '6px' }}>Dietary Type *</label>
                  {menuIsVeg === null && (
                    <div style={{ fontSize: '0.76rem', color: '#F59E0B', marginBottom: '8px' }}>
                      Dietary classification pending confirmation — select Vegetarian or Non-Vegetarian before publishing.
                    </div>
                  )}
                  <div style={{ display: 'flex', gap: '10px' }}>
                    <button
                      type="button"
                      onClick={() => setMenuIsVeg(true)}
                      style={{
                        flex: 1, padding: '10px 12px', borderRadius: '8px', fontSize: '0.85rem', fontWeight: '600',
                        display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px',
                        background: menuIsVeg === true ? 'rgba(16,185,129,0.14)' : 'rgba(255,255,255,0.03)',
                        border: menuIsVeg === true ? '1px solid #10B981' : '1px solid rgba(255,255,255,0.08)',
                        color: menuIsVeg === true ? '#10B981' : 'var(--color-text-secondary)'
                      }}
                    >
                      <span style={{ width: '10px', height: '10px', borderRadius: '2px', border: '1.5px solid #10B981', display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }}>
                        <span style={{ width: '5px', height: '5px', borderRadius: '50%', background: '#10B981' }} />
                      </span>
                      Vegetarian
                    </button>
                    <button
                      type="button"
                      onClick={() => setMenuIsVeg(false)}
                      style={{
                        flex: 1, padding: '10px 12px', borderRadius: '8px', fontSize: '0.85rem', fontWeight: '600',
                        display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px',
                        background: menuIsVeg === false ? 'rgba(239,68,68,0.14)' : 'rgba(255,255,255,0.03)',
                        border: menuIsVeg === false ? '1px solid #EF4444' : '1px solid rgba(255,255,255,0.08)',
                        color: menuIsVeg === false ? '#EF4444' : 'var(--color-text-secondary)'
                      }}
                    >
                      <span style={{ width: '10px', height: '10px', borderRadius: '2px', border: '1.5px solid #EF4444', display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }}>
                        <span style={{ width: '5px', height: '5px', borderRadius: '50%', background: '#EF4444' }} />
                      </span>
                      Non-Vegetarian
                    </button>
                  </div>
                </div>

                {modalAction === 'edit' && (
                  <div style={{ gridColumn: '1 / -1', display: 'flex', gap: '12px', alignItems: 'center' }}>
                    <input type="checkbox" id="menuCheck" checked={menuAvailable} onChange={(e) => setMenuAvailable(e.target.checked)} style={{ transform: 'scale(1.2)' }} />
                    <label htmlFor="menuCheck" style={{ fontSize: '0.9rem', color: 'var(--color-text-secondary)' }}>Dish Available (Mark out of stock if disabled)</label>
                  </div>
                )}

                <button type="submit" className="btn-primary" style={{ gridColumn: '1 / -1', marginTop: '8px' }}>Save Dish</button>
              </form>
            )}

            {/* --- CATEGORY FORM --- */}
            {modalType === 'category' && (
              <form onSubmit={handleCategorySubmit} style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
                <div>
                  <label style={{ fontSize: '0.85rem', color: 'var(--color-text-secondary)', display: 'block', marginBottom: '6px' }}>Category Name *</label>
                  <input type="text" className="form-input" placeholder="e.g. Chicken Mandi, Biryani, Milkshakes" value={categoryName} onChange={(e) => setCategoryName(e.target.value)} required />
                </div>
                <button type="submit" className="btn-primary" style={{ width: '100%', marginTop: '8px' }}>
                  {modalAction === 'add' ? 'Create Category' : 'Update Category'}
                </button>
              </form>
            )}

          </div>
        </div>
      )}

      {/* ================================================================ */}
      {/* TAX-ITEMIZED GST BILL INVOICE MODAL */}
      {/* ================================================================ */}
      {isInvoiceOpen && invoiceData && (
        <div style={{
          position: 'fixed', top: 0, left: 0, right: 0, bottom: 0,
          backgroundColor: 'rgba(0,0,0,0.85)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 600,
          padding: '16px'
        }}>
          <div 
            className="animate-fade-in"
            style={{
              width: '100%', maxWidth: '420px', backgroundColor: '#fff', color: '#000',
              borderRadius: 'var(--border-radius-md)', padding: '24px', position: 'relative',
              boxShadow: '0 10px 30px rgba(0,0,0,0.5)', maxHeight: '90vh', overflowY: 'auto'
            }}
          >
            {/* Header branding */}
            <div style={{ textAlign: 'center', borderBottom: '2px dashed #000', paddingBottom: '14px', marginBottom: '16px' }}>
              <img
                src="/five-guyz-logo-badge.png"
                alt="Five Guyz – Mandi & Family Restaurant"
                style={{ width: '230px', maxWidth: '100%', height: 'auto', borderRadius: '8px', display: 'block', margin: '0 auto 8px auto' }}
              />
              <span style={{ fontSize: '0.74rem', display: 'block', letterSpacing: '1px', textTransform: 'uppercase', fontWeight: 'bold', color: '#111' }}>
                Five Guyz – Mandi &amp; Family Restaurant
              </span>
              <span style={{ fontSize: '0.68rem', display: 'block', color: '#4b4b4b', marginTop: '2px' }}>
                Dine-In Tax Invoice (5% GST: CGST 2.5% + SGST 2.5%)
              </span>
            </div>

            {/* Bill Details */}
            <div style={{ fontSize: '0.8rem', display: 'flex', flexDirection: 'column', gap: '4px', borderBottom: '1px dashed #000', paddingBottom: '12px', marginBottom: '12px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', gap: '8px' }}>
                <span><strong>Invoice:</strong> #{invoiceData.bill.id}</span>
                <span><strong>Date:</strong> {new Date(invoiceData.bill.created_at).toLocaleDateString()}</span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', gap: '8px' }}>
                <span><strong>Section:</strong> {invoiceData.floor?.name || 'Floor'} - {invoiceData.table?.name || 'Table'}</span>
                <span><strong>Time:</strong> {new Date(invoiceData.bill.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
              </div>
              {invoiceData.bill.status === 'paid' && (
                <div style={{ display: 'flex', justifyContent: 'space-between', gap: '8px', marginTop: '2px' }}>
                  <span><strong>Paid Via:</strong> {(invoiceData.bill.payment_method || 'cash').toUpperCase()} (Manual)</span>
                  <span><strong>Closed:</strong> {invoiceData.bill.closed_at ? new Date(invoiceData.bill.closed_at).toLocaleString() : '—'}</span>
                </div>
              )}
            </div>

            {/* Itemized table list */}
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.8rem', marginBottom: '16px' }}>
              <thead>
                <tr style={{ borderBottom: '1px solid #000', textAlign: 'left', fontWeight: 'bold' }}>
                  <th style={{ paddingBottom: '6px' }}>Item Description</th>
                  <th style={{ paddingBottom: '6px', textAlign: 'center' }}>Qty</th>
                  <th style={{ paddingBottom: '6px', textAlign: 'right' }}>Rate</th>
                  <th style={{ paddingBottom: '6px', textAlign: 'right' }}>Amount</th>
                </tr>
              </thead>
              <tbody>
                {invoiceData.items.map((item, idx) => (
                  <tr key={idx} style={{ borderBottom: '1px solid #f0f0f0' }}>
                    <td style={{ padding: '8px 0', verticalAlign: 'top' }}>
                      {item.name}
                      {item.variant_label && item.variant_label !== 'Regular' && (
                        <span style={{ fontWeight: '600' }}> ({item.variant_label})</span>
                      )}
                      {Array.isArray(item.addons) && item.addons.length > 0 && (
                        <span style={{ fontSize: '0.72rem', display: 'block', color: '#333', fontWeight: '600' }}>
                          + {item.addons.map((a) => `${a.name} (₹${parseFloat(a.price).toFixed(2)})`).join(', ')}
                        </span>
                      )}
                      {item.special_instructions && (
                        <span style={{ fontSize: '0.7rem', display: 'block', color: '#666', fontStyle: 'italic' }}>({item.special_instructions})</span>
                      )}
                    </td>
                    <td style={{ padding: '8px 0', textAlign: 'center', verticalAlign: 'top' }}>{item.quantity}</td>
                    <td style={{ padding: '8px 0', textAlign: 'right', verticalAlign: 'top' }}>₹{parseFloat(item.price_at_order).toFixed(2)}</td>
                    <td style={{ padding: '8px 0', textAlign: 'right', verticalAlign: 'top' }}>₹{item.amount.toFixed(2)}</td>
                  </tr>
                ))}
              </tbody>
            </table>

            {/* Calculations and GST breakdown */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: '4px', fontSize: '0.8rem', borderBottom: '2px dashed #000', paddingBottom: '12px', marginBottom: '16px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span>Subtotal</span>
                <span>₹{invoiceData.bill.subtotal}</span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span>CGST @ 2.5%</span>
                <span>₹{invoiceData.bill.cgst}</span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span>SGST @ 2.5%</span>
                <span>₹{invoiceData.bill.sgst}</span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '1.1rem', fontWeight: 'bold', paddingTop: '6px', borderTop: '1px dashed #000', color: '#000' }}>
                <span>Grand Total</span>
                <span>₹{invoiceData.bill.grand_total}</span>
              </div>
            </div>

            {/* Footer note */}
            <div style={{ textAlign: 'center', fontSize: '0.75rem', marginBottom: '24px' }}>
              <p>Thank you for dining at Five Guyz – Mandi &amp; Family Restaurant!</p>
              <p style={{ fontWeight: 'bold' }}>Visit Again &bull; Includes 5% GST (2.5% CGST + 2.5% SGST)</p>
            </div>

            {/* Manual payment method selector for unpaid bills */}
            {invoiceData.bill.status !== 'paid' && (
              <div style={{ marginBottom: '14px', padding: '10px', background: '#f7f7f7', borderRadius: '8px', border: '1px solid #e0e0e0' }}>
                <div style={{ fontSize: '0.75rem', fontWeight: 'bold', marginBottom: '6px', color: '#333' }}>
                  Manual Payment Method Collected:
                </div>
                <div style={{ display: 'flex', gap: '6px' }}>
                  {['cash', 'card', 'upi'].map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => setPaymentMethod(m)}
                      style={{
                        flex: 1, padding: '6px 0', borderRadius: '6px', fontSize: '0.78rem', fontWeight: 'bold', textTransform: 'uppercase',
                        background: paymentMethod === m ? '#000' : '#fff',
                        color: paymentMethod === m ? '#fff' : '#333',
                        border: '1px solid #bbb'
                      }}
                    >
                      {m}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Control buttons */}
            <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
              <button 
                onClick={() => window.print()}
                className="btn-secondary" 
                style={{ flex: '1 1 90px', padding: '10px 8px', color: '#000', border: '1px solid #ccc', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '6px' }}
              >
                <Printer size={16} /> Print
              </button>
              <button 
                onClick={() => setIsInvoiceOpen(false)}
                className="btn-secondary" 
                style={{ flex: '1 1 90px', padding: '10px 8px', color: '#000', border: '1px solid #ccc' }}
              >
                Close View
              </button>
              
              {invoiceData.bill.status !== 'paid' ? (
                <button 
                  disabled={isClosingBill}
                  onClick={() => handleCloseBill(invoiceData.bill.id)}
                  className="btn-primary" 
                  style={{ flex: '2 1 180px', padding: '10px 12px', background: '#000', color: '#fff', display: 'flex', gap: '6px' }}
                >
                  <CheckSquare size={16} /> {isClosingBill ? 'Closing...' : `Collect ${paymentMethod.toUpperCase()} & Close`}
                </button>
              ) : (
                <button 
                  disabled
                  className="btn-secondary" 
                  style={{ flex: '2 1 180px', padding: '10px 12px', background: 'var(--color-success)', color: '#fff', border: 'none', opacity: 0.8 }}
                >
                  Paid & Closed
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ================================================================ */}
      {/* SCANNABLE TABLE QR CODE MODAL */}
      {/* ================================================================ */}
      {activeQrTable && (
        <TableQrModal
          table={activeQrTable.table}
          floorName={activeQrTable.floorName}
          qrBaseUrl={qrBaseUrl}
          onClose={() => setActiveQrTable(null)}
          onNotify={addToast}
        />
      )}

      {/* ================================================================ */}
      {/* TABLE CATEGORY ASSIGNMENT MODAL */}
      {/* ================================================================ */}
      {activeCategoryTable && (
        <TableCategoriesModal
          table={activeCategoryTable.table}
          floorName={activeCategoryTable.floorName}
          categories={categories}
          menuItems={menuItems}
          initialCategoryIds={tableCategories.filter(tc => tc.table_id === activeCategoryTable.table.id).map(tc => tc.category_id)}
          token={token}
          onClose={() => setActiveCategoryTable(null)}
          onSaved={loadAllData}
          onNotify={addToast}
        />
      )}

      {/* ================================================================ */}
      {/* SECURE STAFF PIN RESET MODAL */}
      {/* ================================================================ */}
      {resetPinStaff && (
        <ResetPinModal
          staffMember={resetPinStaff}
          token={token}
          onClose={() => setResetPinStaff(null)}
          onSaved={loadAllData}
          onNotify={addToast}
        />
      )}

    </div>
  );
};

export default AdminDashboard;
