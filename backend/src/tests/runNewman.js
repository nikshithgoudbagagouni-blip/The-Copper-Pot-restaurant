// Executes Smart_Restaurant_API.postman_collection.json via Newman against
// live SQLite, live File/Multer, live Streams, live local MongoDB (Mongoose +
// Native MongoClient), and a stateful in-memory MySQL DAL shim (since MySQL80
// is not installed on this host). Saves actual execution report JSON.
const fs = require('fs');
const fsp = require('fs/promises');
const os = require('os');
const path = require('path');
const bcrypt = require('bcryptjs');
const mongoose = require('mongoose');
const newman = require('newman');

const { loadEnv } = require('../config/env');
const { isAtlasSrvUri, resolveMongoDbName, sanitizeMongoError } = require('../utils/mongoUri');
loadEnv();

const REPO_ROOT = path.resolve(__dirname, '..', '..', '..');
const COLLECTION_PATH = path.resolve(__dirname, '..', '..', 'docs', 'Smart_Restaurant_API.postman_collection.json');
const REPORT_PATH = path.resolve(__dirname, '..', '..', 'docs', 'newman-execution-report.json');

process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = 'newman_test_jwt_secret_key_at_least_32_chars';
process.env.JWT_EXPIRES_IN = '1h';
process.env.SQLITE_DB_PATH = ':memory:';
const TMP_UPLOAD_DIR = path.join(os.tmpdir(), `five-guys-newman-uploads-${process.pid}`);
process.env.UPLOAD_DIRECTORY = TMP_UPLOAD_DIR;

const ENV_URI = (process.env.MONGODB_URI || '').trim();
const IS_ATLAS_ENV = isAtlasSrvUri(ENV_URI);
const LIVE_DB_NAME = IS_ATLAS_ENV ? resolveMongoDbName(ENV_URI) : `five_guys_newman_${process.pid}`;
const LIVE_MONGO_URI = IS_ATLAS_ENV ? ENV_URI : `mongodb://127.0.0.1:27017/${LIVE_DB_NAME}`;
process.env.MONGODB_URI = LIVE_MONGO_URI;

function installStatefulMysqlShim() {
  const db = require('../database/mysqlDb');
  const adminHash = bcrypt.hashSync('AdminUser123', 10);
  const waiterPinHash = bcrypt.hashSync('1111', 10);
  const kitchenPinHash = bcrypt.hashSync('5555', 10);

  let nextIds = { floor: 2, table: 3, staff: 6, customer: 1, cat: 2, menu: 2, var: 2, bill: 1, order: 1, oi: 1, notif: 1 };
  const state = {
    floors: [{ id: 1, name: 'Ground Floor', status: 'active' }],
    tables: [
      { id: 1, floor_id: 1, table_number: '1', name: 'Table 1', status: 'active', qr_code_key: 'gf-1' },
      { id: 2, floor_id: 1, table_number: '2', name: 'Table 2', status: 'active', qr_code_key: 'gf-2' }
    ],
    staff: [
      { id: 1, name: 'Administrator', username: 'admin', password_hash: adminHash, pin: null, role: 'admin', status: 'active' },
      { id: 2, name: 'Ravi Kumar', username: null, password_hash: null, pin: waiterPinHash, role: 'waiter', status: 'active' },
      { id: 5, name: 'Chef Sanjay', username: null, password_hash: null, pin: kitchenPinHash, role: 'kitchen', status: 'active' }
    ],
    customers: [],
    revoked: new Set(),
    waiterTables: [{ waiter_id: 2, table_id: 1 }],
    tableCategories: [],
    categories: [{ id: 1, name: 'Mandi' }],
    menuItems: [
      {
        id: 1, name: 'Chicken Mandi', description: 'Royal Mandi platter', category_id: 1,
        price: 320, image_url: null, is_available: true, is_veg: false, is_deleted: false,
        variants: [{ id: 1, menu_item_id: 1, label: 'Single', price: 320, is_available: true, sort_order: 0 }],
        addons: []
      }
    ],
    bills: [],
    orders: [],
    orderItems: [],
    notifications: []
  };

  db.ping = async () => true;
  db.getDbStatus = () => ({ mode: 'mysql-shim', connected: true, database: 'in_memory_newman_shim', host: '127.0.0.1' });

  db.getCustomerByEmail = async (email) => state.customers.find((c) => c.email.toLowerCase() === email.toLowerCase()) || null;
  db.getCustomerById = async (id) => state.customers.find((c) => c.id === id) || null;
  db.addCustomer = async ({ name, email, phone, password_hash }) => {
    const c = { id: nextIds.customer++, name, email: email.toLowerCase(), phone: phone || null, password_hash, role: 'customer', status: 'active' };
    state.customers.push(c);
    return c;
  };
  db.updateCustomerPassword = async (id, hash) => {
    const c = state.customers.find((x) => x.id === id);
    if (!c) return false;
    c.password_hash = hash;
    return true;
  };
  db.revokeToken = async (jti) => { state.revoked.add(jti); return true; };
  db.isTokenRevoked = async (jti) => state.revoked.has(jti);

  db.getFloors = async () => state.floors;
  db.getFloorById = async (id) => state.floors.find((f) => f.id === id) || null;
  db.addFloorWithTables = async (name, count = 0) => {
    const f = { id: nextIds.floor++, name, status: 'active' };
    state.floors.push(f);
    for (let i = 1; i <= count; i++) {
      state.tables.push({ id: nextIds.table++, floor_id: f.id, table_number: String(i), name: `Table ${i}`, status: 'active', qr_code_key: `table-${f.id}-${i}` });
    }
    return f;
  };
  db.updateFloorWithTables = async (id, name, status) => {
    const f = state.floors.find((x) => x.id === id);
    if (!f) return null;
    f.name = name; f.status = status;
    return f;
  };
  db.deleteFloor = async (id) => {
    const idx = state.floors.findIndex((f) => f.id === id);
    if (idx === -1) return false;
    state.floors.splice(idx, 1);
    state.tables = state.tables.filter((t) => t.floor_id !== id);
    return true;
  };

  db.getTables = async () => state.tables;
  db.getTableById = async (id) => state.tables.find((t) => t.id === id) || null;
  db.getTableByQrKey = async (k) => state.tables.find((t) => t.qr_code_key.toLowerCase() === k.toLowerCase()) || null;
  db.addTable = async (floor_id, table_number, name) => {
    const t = { id: nextIds.table++, floor_id, table_number: String(table_number), name, status: 'active', qr_code_key: `table-${floor_id}-${table_number}` };
    state.tables.push(t);
    return t;
  };
  db.updateTable = async (id, floor_id, table_number, name, status) => {
    const t = state.tables.find((x) => x.id === id);
    if (!t) return null;
    Object.assign(t, { floor_id, table_number: String(table_number), name, status });
    return t;
  };
  db.deleteTable = async (id) => {
    const idx = state.tables.findIndex((t) => t.id === id);
    if (idx === -1) return false;
    state.tables.splice(idx, 1);
    return true;
  };

  db.getAllTableCategories = async () => state.tableCategories;
  db.getTableCategoryIds = async (tid) => state.tableCategories.filter((x) => x.table_id === tid).map((x) => x.category_id);
  db.setTableCategories = async (tid, cids) => {
    state.tableCategories = state.tableCategories.filter((x) => x.table_id !== tid);
    cids.forEach((cid) => state.tableCategories.push({ table_id: tid, category_id: cid }));
    return cids;
  };

  db.getStaff = async () => state.staff;
  db.getActiveStaffByRole = async (role) => state.staff.filter((s) => s.role === role && s.status === 'active');
  db.getActiveAdminByUsername = async (u) => state.staff.find((s) => s.role === 'admin' && s.status === 'active' && s.username === u) || null;
  db.getStaffById = async (id) => state.staff.find((s) => s.id === id) || null;
  db.addStaff = async (name, username, password_hash, pin, role) => {
    const s = { id: nextIds.staff++, name, username, password_hash, pin, role, status: 'active' };
    state.staff.push(s);
    return s;
  };
  db.updateStaff = async (id, fields) => {
    const s = state.staff.find((x) => x.id === id);
    if (!s) return null;
    if (fields.name !== undefined) s.name = fields.name;
    if (fields.username !== undefined) s.username = fields.username;
    if (fields.password_hash) s.password_hash = fields.password_hash;
    if (fields.pin_hash) s.pin = fields.pin_hash;
    if (fields.role !== undefined) s.role = fields.role;
    if (fields.status !== undefined) s.status = fields.status;
    return s;
  };
  db.deleteStaff = async (id) => {
    const idx = state.staff.findIndex((s) => s.id === id);
    if (idx === -1) return false;
    state.staff.splice(idx, 1);
    return true;
  };

  db.getWaiterTables = async () => state.waiterTables;
  db.assignWaiter = async (waiter_id, table_id) => {
    if (!state.waiterTables.some((w) => w.waiter_id === waiter_id && w.table_id === table_id)) {
      state.waiterTables.push({ waiter_id, table_id });
    }
    return true;
  };
  db.removeWaiterAssignment = async (waiter_id, table_id) => {
    state.waiterTables = state.waiterTables.filter((w) => !(w.waiter_id === waiter_id && w.table_id === table_id));
    return true;
  };
  db.clearWaiterAssignments = async (waiter_id) => {
    state.waiterTables = state.waiterTables.filter((w) => w.waiter_id !== waiter_id);
    return true;
  };
  db.getWaiterTableIds = async (waiter_id) => state.waiterTables.filter((w) => w.waiter_id === waiter_id).map((w) => w.table_id);

  db.getCategories = async () => state.categories;
  db.getCategoryById = async (id) => state.categories.find((c) => c.id === id) || null;
  db.addCategory = async (name) => {
    const c = { id: nextIds.cat++, name };
    state.categories.push(c);
    return c;
  };
  db.updateCategory = async (id, name) => {
    const c = state.categories.find((x) => x.id === id);
    if (!c) return null;
    c.name = name;
    return c;
  };
  db.deleteCategory = async (id) => {
    const idx = state.categories.findIndex((c) => c.id === id);
    if (idx === -1) return false;
    state.categories.splice(idx, 1);
    return true;
  };

  db.getMenuItems = async () => state.menuItems.filter((m) => !m.is_deleted);
  db.getMenuItemById = async (id) => state.menuItems.find((m) => m.id === id) || null;
  db.getMenuItemsByIds = async (ids) => state.menuItems.filter((m) => ids.includes(m.id) && !m.is_deleted);
  db.addMenuItem = async (payload) => {
    const id = nextIds.menu++;
    const variants = (payload.variants || []).map((v, i) => ({ id: nextIds.var++, menu_item_id: id, ...v, sort_order: i }));
    const item = { id, ...payload, is_deleted: false, variants, addons: [] };
    state.menuItems.push(item);
    return item;
  };
  db.updateMenuItem = async (id, payload) => {
    const item = state.menuItems.find((m) => m.id === id && !m.is_deleted);
    if (!item) return null;
    Object.assign(item, payload);
    return item;
  };
  db.patchMenuItemFields = async (id, fields) => {
    const item = state.menuItems.find((m) => m.id === id && !m.is_deleted);
    if (!item) return null;
    Object.assign(item, fields);
    return item;
  };
  db.deleteMenuItem = async (id) => {
    const idx = state.menuItems.findIndex((m) => m.id === id);
    if (idx === -1) return { deleted: false, archived: false };
    state.menuItems.splice(idx, 1);
    return { deleted: true, archived: false };
  };

  db.getBills = async () => state.bills;
  db.getBillById = async (id) => state.bills.find((b) => b.id === id) || null;
  db.getOpenBillForTable = async (tid) => state.bills.find((b) => b.table_id === tid && b.status !== 'paid') || null;
  db.requestBill = async (bid) => {
    const b = state.bills.find((x) => x.id === bid);
    if (b && b.status === 'open') b.status = 'bill_requested';
    return b;
  };
  db.closeBill = async (bid, method, closedBy) => {
    const b = state.bills.find((x) => x.id === bid);
    if (!b) return { notFound: true };
    if (b.status === 'paid') return { alreadyPaid: true, bill: b };
    b.status = 'paid';
    b.payment_method = method;
    b.closed_by = closedBy;
    b.closed_at = new Date();
    return { alreadyPaid: false, bill: b };
  };
  db.getBillItems = async (bid) => {
    const orderIds = new Set(state.orders.filter((o) => o.bill_id === bid).map((o) => o.id));
    return state.orderItems.filter((oi) => orderIds.has(oi.order_id));
  };
  db.createOrderWithItems = async (table_id, lines, placed_by) => {
    let bill = state.bills.find((b) => b.table_id === table_id && b.status !== 'paid');
    if (!bill) {
      bill = { id: nextIds.bill++, table_id, status: 'open', subtotal: 0, cgst: 0, sgst: 0, grand_total: 0, created_at: new Date(), closed_at: null };
      state.bills.push(bill);
    }
    const order = { id: nextIds.order++, bill_id: bill.id, placed_by, status: 'pending', created_at: new Date() };
    state.orders.push(order);
    const createdItems = [];
    for (const line of lines) {
      const oi = { id: nextIds.oi++, order_id: order.id, ...line, name: 'Chicken Mandi', menu_item_name: 'Chicken Mandi', status: 'pending', created_at: new Date() };
      state.orderItems.push(oi);
      createdItems.push(oi);
    }
    const items = await db.getBillItems(bill.id);
    bill.subtotal = db.round2(items.reduce((s, x) => s + x.price_at_order * x.quantity, 0));
    bill.cgst = db.round2(bill.subtotal * 0.025);
    bill.sgst = db.round2(bill.subtotal * 0.025);
    bill.grand_total = db.round2(bill.subtotal + bill.cgst + bill.sgst);
    return { order, items: createdItems, bill };
  };
  db.getOrderItemContext = async (id) => {
    const oi = state.orderItems.find((x) => x.id === id);
    if (!oi) return null;
    const ord = state.orders.find((o) => o.id === oi.order_id);
    const bill = state.bills.find((b) => b.id === ord.bill_id);
    return { ...oi, bill_id: bill.id, table_id: bill.table_id, table_name: 'Table 1', addons: [] };
  };
  db.updateOrderItemStatus = async (id, status) => {
    const oi = state.orderItems.find((x) => x.id === id);
    if (!oi) return null;
    oi.status = status;
    return db.getOrderItemContext(id);
  };
  db.getKitchenQueue = async () => state.orderItems.filter((oi) => oi.status !== 'served');
  db.getReadyItemsForTables = async (tids) => state.orderItems.filter((oi) => oi.status === 'ready_to_serve' && tids.includes(1));
  db.getRecentOrders = async () => state.orders.map((o) => ({ ...o, items: state.orderItems.filter((i) => i.order_id === o.id) }));
  db.getItemStatusCounts = async () => ({ pending: 0, preparing: 0, ready_to_serve: 0, served: state.orderItems.length });
  db.getNotifications = async () => state.notifications;
  db.getPendingNotificationsForTables = async (tids) => state.notifications.filter((n) => n.status === 'pending' && tids.includes(n.table_id));
  db.getNotificationById = async (id) => state.notifications.find((n) => n.id === id) || null;
  db.createNotification = async (table_id, type, ref_id, message) => {
    const n = { id: nextIds.notif++, table_id, type, ref_id, message, status: 'pending', created_at: new Date() };
    state.notifications.push(n);
    return n;
  };
  db.acknowledgeNotification = async (id) => {
    const n = state.notifications.find((x) => x.id === id);
    if (!n) return null;
    n.status = 'acknowledged';
    return n;
  };
  db.getAdminDashboardMetrics = async () => ({
    todayRevenue: state.bills.filter((b) => b.status === 'paid').reduce((s, b) => s + b.grand_total, 0),
    activeTables: state.bills.filter((b) => b.status !== 'paid').length,
    closedTables: state.bills.filter((b) => b.status === 'paid').length,
    totalOrders: state.orders.length,
    dineInOrders: state.orders.length,
    topDishes: [],
    floorSales: [],
    hourlySales: []
  });
  db.getRevenueSummaryForRange = async () => ({
    paidBills: state.bills.filter((b) => b.status === 'paid').length,
    netRevenue: 320, totalCgst: 8, totalSgst: 8, totalGst: 16, grossRevenue: 336, averageBillValue: 320,
    paymentMethods: { cash: 0, card: 0, upi: 336, cashCount: 0, cardCount: 0, upiCount: 1 }
  });
  db.getDailyRevenueBreakdown = async () => [];
  db.getHourlyRevenueBreakdown = async () => [];
  db.getMonthlyRevenueBreakdown = async () => [];
}

async function main() {
  installStatefulMysqlShim();

  const { initMongo, closeMongo } = require('../database/mongoDb');
  const mongoNativeDb = require('../database/mongoNativeDb');
  const { getSqliteDb } = require('../database/sqliteDb');
  const fileHelper = require('../utils/fileHelper');
  const { createApp } = require('../app');

  await fileHelper.ensureUploadDirs();
  getSqliteDb(':memory:');

  const [mState, nState] = await Promise.all([
    initMongo(),
    mongoNativeDb.connectNative(LIVE_MONGO_URI, LIVE_DB_NAME)
  ]);

  if (!mState.connected || !nState.connected) {
    throw new Error(`MongoDB connection required for live Newman run failed: ${mState.message} / ${nState.message}`);
  }

  const app = createApp();
  const server = await new Promise((resolve) => {
    const s = app.listen(0, '127.0.0.1', () => resolve(s));
  });
  const port = server.address().port;
  const baseUrl = `http://127.0.0.1:${port}`;
  console.log(`[NEWMAN RUNNER] Ephemeral Express server started at ${baseUrl}`);

  const collection = JSON.parse(fs.readFileSync(COLLECTION_PATH, 'utf8'));

  try {
    const summary = await new Promise((resolve, reject) => {
      newman.run(
        {
          collection,
          workingDir: REPO_ROOT,
          envVar: [{ key: 'baseUrl', value: baseUrl }],
          reporters: ['cli']
        },
        (err, res) => {
          if (err) return reject(err);
          resolve(res);
        }
      );
    });

    const stats = summary.run.stats;
    const failures = (summary.run.failures || []).map((f) => ({
      item: f.source?.name || 'unknown',
      test: f.error?.test || 'unknown',
      message: f.error?.message || String(f.error)
    }));

    const report = {
      executedAt: new Date().toISOString(),
      baseUrl,
      engines: {
        sqlite: 'LIVE (node:sqlite :memory:)',
        mongodbMongoose: `LIVE (${sanitizeMongoError(LIVE_MONGO_URI)})`,
        mongodbNativeDriver: `LIVE (${sanitizeMongoError(LIVE_MONGO_URI)})`,
        fileHandlingAndMulter: 'LIVE (temp upload dir)',
        nodeStreams: 'LIVE (Readable/Transform/Duplex/Writable)',
        mysqlRoutes: 'IN-MEMORY DAL SHIM (MySQL80 not installed on host)'
      },
      stats: {
        requestsTotal: stats.requests.total,
        requestsFailed: stats.requests.failed,
        assertionsTotal: stats.assertions.total,
        assertionsFailed: stats.assertions.failed
      },
      failures,
      executions: summary.run.executions.map((ex) => ({
        name: ex.item?.name,
        method: ex.request?.method,
        code: ex.response?.code,
        responseTimeMs: ex.response?.responseTime
      }))
    };

    fs.writeFileSync(REPORT_PATH, JSON.stringify(report, null, 2), 'utf8');
    console.log(`\n[NEWMAN REPORT SAVED] ${REPORT_PATH}`);
    console.log(`Requests: ${stats.requests.total} (${stats.requests.failed} failed), Assertions: ${stats.assertions.total} (${stats.assertions.failed} failed)`);

    if (failures.length > 0) {
      console.error('[NEWMAN FAILURES]', JSON.stringify(failures, null, 2));
      process.exitCode = 1;
    }
  } finally {
    await new Promise((resolve) => server.close(resolve));
    if (!IS_ATLAS_ENV && mongoose.connection.readyState === 1) {
      await mongoose.connection.dropDatabase().catch(() => {});
    }
    await Promise.allSettled([
      closeMongo(),
      mongoNativeDb.closeNative(),
      fsp.rm(TMP_UPLOAD_DIR, { recursive: true, force: true })
    ]);
    try { getSqliteDb().close(); } catch {}
  }
}

main().catch((err) => {
  console.error('[NEWMAN RUNNER ERROR]', err);
  process.exit(1);
});
