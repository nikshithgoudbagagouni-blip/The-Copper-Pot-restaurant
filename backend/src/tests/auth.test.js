const request = require('supertest');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');

jest.mock('../database/mysqlDb', () => {
  const actual = jest.requireActual('../database/mysqlDb');
  return {
    ...actual,
    ping: jest.fn(async () => true),
    getDbStatus: jest.fn(() => ({ mode: 'mysql', connected: true, database: 'test_db', host: 'localhost' })),
    getStaff: jest.fn(),
    getActiveStaffByRole: jest.fn(),
    getActiveAdminByUsername: jest.fn(),
    getStaffById: jest.fn(),
    getCustomerByEmail: jest.fn(),
    getCustomerById: jest.fn(),
    addCustomer: jest.fn(),
    revokeToken: jest.fn(async () => true),
    isTokenRevoked: jest.fn(async () => false),
    getTables: jest.fn(),
    getTableById: jest.fn(),
    getTableByQrKey: jest.fn(),
    getFloorById: jest.fn(),
    getWaiterTables: jest.fn(),
    getWaiterTableIds: jest.fn(),
    getOpenBillForTable: jest.fn(),
    getTableCategoryIds: jest.fn(),
    getBillById: jest.fn(),
    getBillItems: jest.fn(),
    getMenuItemsByIds: jest.fn(),
    createOrderWithItems: jest.fn(),
    createNotification: jest.fn()
  };
});

const db = require('../database/mysqlDb');
const authService = require('../services/authService');
const { createApp } = require('../app');

describe('Modules 4 & 5: Authentication, JWT, RBAC, IDOR & QR Security', () => {
  let app;
  let adminHash;
  let waiterPinHash;
  let customerHash;

  beforeAll(async () => {
    app = createApp();
    adminHash = await bcrypt.hash('AdminPass123', 10);
    waiterPinHash = await bcrypt.hash('1111', 10);
    customerHash = await bcrypt.hash('GuestPass123', 10);
  });

  beforeEach(() => {
    jest.clearAllMocks();
    db.isTokenRevoked.mockResolvedValue(false);
    db.getStaffById.mockImplementation(async (id) => {
      if (id === 1) return { id: 1, name: 'Admin', username: 'admin', password_hash: adminHash, role: 'admin', status: 'active' };
      if (id === 2) return { id: 2, name: 'Ravi', pin: waiterPinHash, role: 'waiter', status: 'active' };
      return null;
    });
    db.getCustomerById.mockImplementation(async (id) => {
      if (id === 10) return { id: 10, name: 'Asha', email: 'asha@example.com', password_hash: customerHash, role: 'customer', status: 'active' };
      return null;
    });
  });

  test('POST /api/auth/register creates customer with bcrypt hash and rejects weak passwords', async () => {
    const weakRes = await request(app).post('/api/auth/register').send({
      name: 'Asha',
      email: 'asha@example.com',
      password: 'weak'
    });
    expect(weakRes.status).toBe(400);

    db.getCustomerByEmail.mockResolvedValueOnce(null);
    db.addCustomer.mockImplementationOnce(async (c) => ({ id: 10, ...c, role: 'customer', status: 'active' }));

    const okRes = await request(app).post('/api/auth/register').send({
      name: 'Asha',
      email: 'asha@example.com',
      password: 'GuestPass123'
    });
    expect(okRes.status).toBe(201);
    expect(okRes.body.token).toBeTruthy();
    expect(okRes.body.user.role).toBe('customer');
    expect(db.addCustomer).toHaveBeenCalledWith(expect.objectContaining({
      password_hash: expect.stringMatching(/^\$2/)
    }));
  });

  test('POST /api/auth/login authenticates admin, waiter (hashed PIN only), and customer, returning 401 on wrong creds', async () => {
    db.getActiveAdminByUsername.mockResolvedValue({
      id: 1, name: 'Admin', username: 'admin', password_hash: adminHash, role: 'admin', status: 'active'
    });

    const badAdmin = await request(app).post('/api/auth/login').send({
      role: 'admin', username: 'admin', password: 'WrongPassword1'
    });
    expect(badAdmin.status).toBe(401);

    const goodAdmin = await request(app).post('/api/auth/login').send({
      role: 'admin', username: 'admin', password: 'AdminPass123'
    });
    expect(goodAdmin.status).toBe(200);
    expect(goodAdmin.body.token).toBeTruthy();

    // Plaintext PIN fallback MUST be rejected
    db.getActiveStaffByRole.mockResolvedValue([
      { id: 2, name: 'Ravi', pin: '1111', role: 'waiter', status: 'active' }
    ]);
    const plainPinAttempt = await request(app).post('/api/auth/login').send({
      role: 'waiter', pin: '1111'
    });
    expect(plainPinAttempt.status).toBe(401);

    // Hashed PIN succeeds
    db.getActiveStaffByRole.mockResolvedValue([
      { id: 2, name: 'Ravi', pin: waiterPinHash, role: 'waiter', status: 'active' }
    ]);
    const goodWaiter = await request(app).post('/api/auth/login').send({
      role: 'waiter', pin: '1111'
    });
    expect(goodWaiter.status).toBe(200);
    expect(goodWaiter.body.user.role).toBe('waiter');

    // Customer login
    db.getCustomerByEmail.mockResolvedValue({
      id: 10, name: 'Asha', email: 'asha@example.com', password_hash: customerHash, role: 'customer', status: 'active'
    });
    const goodCustomer = await request(app).post('/api/auth/login').send({
      role: 'customer', email: 'asha@example.com', password: 'GuestPass123'
    });
    expect(goodCustomer.status).toBe(200);
    expect(goodCustomer.body.user.role).toBe('customer');
  });

  test('JWT validation, expiration, RBAC, and logout token revocation', async () => {
    const noToken = await request(app).get('/api/auth/me');
    expect(noToken.status).toBe(401);

    const expiredToken = jwt.sign(
      { id: 1, name: 'Admin', role: 'admin', jti: 'exp-1' },
      process.env.JWT_SECRET,
      { expiresIn: -10 }
    );
    const expRes = await request(app).get('/api/auth/me').set('Authorization', `Bearer ${expiredToken}`);
    expect(expRes.status).toBe(401);

    const customerToken = authService.signAccessToken({ id: 10, name: 'Asha', role: 'customer' });
    const adminRouteAsCustomer = await request(app)
      .get('/api/staff')
      .set('Authorization', `Bearer ${customerToken}`);
    expect(adminRouteAsCustomer.status).toBe(403);

    const adminToken = authService.signAccessToken({ id: 1, name: 'Admin', role: 'admin' });
    const meBeforeLogout = await request(app).get('/api/auth/me').set('Authorization', `Bearer ${adminToken}`);
    expect(meBeforeLogout.status).toBe(200);

    const logoutRes = await request(app).post('/api/auth/logout').set('Authorization', `Bearer ${adminToken}`);
    expect(logoutRes.status).toBe(200);

    const meAfterLogout = await request(app).get('/api/auth/me').set('Authorization', `Bearer ${adminToken}`);
    expect(meAfterLogout.status).toBe(401);
  });

  test('Security Fix: GET /api/tables blocks unauthenticated callers and redacts qr_code_key for non-admins', async () => {
    db.getTables.mockResolvedValue([
      { id: 1, floor_id: 1, table_number: '1', name: 'Table 1', status: 'active', qr_code_key: 'gf-1' }
    ]);

    const unauth = await request(app).get('/api/tables');
    expect(unauth.status).toBe(401);

    const waiterToken = authService.signAccessToken({ id: 2, name: 'Ravi', role: 'waiter' });
    const waiterRes = await request(app).get('/api/tables').set('Authorization', `Bearer ${waiterToken}`);
    expect(waiterRes.status).toBe(200);
    expect(waiterRes.body[0].qr_code_key).toBeUndefined();

    const adminToken = authService.signAccessToken({ id: 1, name: 'Admin', role: 'admin' });
    const adminRes = await request(app).get('/api/tables').set('Authorization', `Bearer ${adminToken}`);
    expect(adminRes.status).toBe(200);
    expect(adminRes.body[0].qr_code_key).toBe('gf-1');
  });

  test('Security Fix: IDOR blocked on GET /api/customer/bill/:id and forged table_id blocked on POST /api/customer/order', async () => {
    const table1 = { id: 1, floor_id: 1, table_number: '1', name: 'Table 1', status: 'active', qr_code_key: 'gf-1' };
    const table2 = { id: 2, floor_id: 1, table_number: '2', name: 'Table 2', status: 'active', qr_code_key: 'gf-2' };
    const tokenForTable1 = authService.signTableSessionToken(table1);
    const tokenForTable2 = authService.signTableSessionToken(table2);

    db.getBillById.mockResolvedValue({ id: 99, table_id: 1, status: 'open', grand_total: 250 });
    db.getBillItems.mockResolvedValue([{ id: 1, name: 'Chicken Mandi', quantity: 1 }]);

    // 1. Unauthenticated bill read blocked
    const noAuthBill = await request(app).get('/api/customer/bill/99');
    expect(noAuthBill.status).toBe(401);

    // 2. Wrong table session token blocked (IDOR prevented)
    const wrongTableBill = await request(app)
      .get('/api/customer/bill/99')
      .set('X-Table-Token', tokenForTable2);
    expect(wrongTableBill.status).toBe(403);

    // 3. Matching table session token allowed
    const okTableBill = await request(app)
      .get('/api/customer/bill/99')
      .set('X-Table-Token', tokenForTable1);
    expect(okTableBill.status).toBe(200);
    expect(okTableBill.body.bill.id).toBe(99);

    // 4. Forged customer order without QR credential blocked
    const forgedOrder = await request(app).post('/api/customer/order').send({
      table_id: 1,
      items: [{ menu_item_id: 5, quantity: 1 }]
    });
    expect(forgedOrder.status).toBe(401);

    // 5. Valid table token order succeeds with server-side prices
    db.getTableById.mockResolvedValue(table1);
    db.getFloorById.mockResolvedValue({ id: 1, name: 'Ground Floor', status: 'active' });
    db.getTableCategoryIds.mockResolvedValue([]);
    db.getMenuItemsByIds.mockResolvedValue([
      { id: 5, name: 'Chicken Mandi', category_id: 1, price: 300, is_available: true, is_veg: false, variants: [{ id: 11, label: 'Single', price: 300, is_available: true }], addons: [] }
    ]);
    db.createOrderWithItems.mockResolvedValue({
      order: { id: 50 },
      items: [{ id: 1 }],
      bill: { id: 99, grand_total: 315 }
    });
    db.createNotification.mockResolvedValue({ id: 1 });

    const validOrder = await request(app)
      .post('/api/customer/order')
      .set('X-Table-Token', tokenForTable1)
      .send({
        table_id: 1,
        items: [{ menu_item_id: 5, variant_id: 11, quantity: 1 }]
      });
    expect(validOrder.status).toBe(201);
    expect(validOrder.body.order_id).toBe(50);
  });
});
