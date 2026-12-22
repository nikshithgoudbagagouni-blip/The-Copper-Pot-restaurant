const request = require('supertest');
const mongoose = require('mongoose');

jest.mock('../database/mysqlDb', () => {
  const actual = jest.requireActual('../database/mysqlDb');
  return {
    ...actual,
    ping: jest.fn(async () => true),
    getDbStatus: jest.fn(() => ({ mode: 'mysql', connected: true, database: 'test_db', host: 'localhost' })),
    getStaffById: jest.fn(async (id) => {
      if (id === 1) return { id: 1, name: 'Admin', role: 'admin', status: 'active' };
      if (id === 2) return { id: 2, name: 'Ravi', role: 'waiter', status: 'active' };
      if (id === 5) return { id: 5, name: 'Chef Sanjay', role: 'kitchen', status: 'active' };
      return null;
    }),
    isTokenRevoked: jest.fn(async () => false),
    getWaiterTableIds: jest.fn(async (id) => (id === 2 ? [1] : [])),
    getOrderItemContext: jest.fn(),
    updateOrderItemStatus: jest.fn(),
    createNotification: jest.fn(async () => ({ id: 100 })),
    getKitchenQueue: jest.fn(),
    getAdminDashboardMetrics: jest.fn(async () => ({
      todayRevenue: 1500,
      activeTables: 2,
      closedTables: 3,
      totalOrders: 5,
      dineInOrders: 5,
      topDishes: [],
      floorSales: [],
      hourlySales: []
    })),
    addFloorWithTables: jest.fn(async (name) => ({ id: 4, name, status: 'active' })),
    getFloorById: jest.fn(async (id) => (id === 1 ? { id: 1, name: 'Ground Floor', status: 'active' } : null)),
    addTable: jest.fn(async (floorId, num, name) => ({ id: 8, floor_id: floorId, table_number: num, name, qr_code_key: 'table-1-8' })),
    patchMenuItemFields: jest.fn(async (id, fields) => ({ id, name: 'Chicken Mandi', ...fields })),
    getMenuItemById: jest.fn(async (id) => (id === 15 ? { id: 15, name: 'Chicken Mandi', is_veg: false, is_available: true, is_deleted: false } : null)),
    closeBill: jest.fn(async (id, method, closedBy) => ({ alreadyPaid: false, bill: { id, status: 'paid', payment_method: method, closed_by: closedBy } }))
  };
});

const db = require('../database/mysqlDb');
const authService = require('../services/authService');
const mongoService = require('../services/mongoService');
const { createApp } = require('../app');

describe('Integration: Waiter, Kitchen, Admin Workflows & MongoDB API Layer', () => {
  let app;
  let adminToken;
  let waiterToken;
  let kitchenToken;

  beforeAll(() => {
    app = createApp();
    adminToken = authService.signAccessToken({ id: 1, name: 'Admin', role: 'admin' });
    waiterToken = authService.signAccessToken({ id: 2, name: 'Ravi', role: 'waiter' });
    kitchenToken = authService.signAccessToken({ id: 5, name: 'Chef Sanjay', role: 'kitchen' });
  });

  test('Kitchen prepares & completes item; assigned waiter serves it; unassigned waiter blocked (403)', async () => {
    db.getKitchenQueue.mockResolvedValueOnce([
      { id: 77, order_id: 12, menu_item_name: 'Chicken Mandi', quantity: 1, status: 'pending', table_name: 'Table 1', floor_name: 'Ground Floor' }
    ]);

    const qRes = await request(app).get('/api/kitchen/orders').set('Authorization', `Bearer ${kitchenToken}`);
    expect(qRes.status).toBe(200);
    expect(qRes.body).toHaveLength(1);

    db.getOrderItemContext.mockResolvedValueOnce({ id: 77, order_id: 12, table_id: 1, status: 'pending', menu_item_name: 'Chicken Mandi', table_name: 'Table 1' });
    db.updateOrderItemStatus.mockResolvedValueOnce({ id: 77, status: 'preparing' });
    const prepRes = await request(app).post('/api/kitchen/prepare/77').set('Authorization', `Bearer ${kitchenToken}`);
    expect(prepRes.status).toBe(200);

    db.getOrderItemContext.mockResolvedValueOnce({ id: 77, order_id: 12, table_id: 1, status: 'preparing', menu_item_name: 'Chicken Mandi', table_name: 'Table 1', addons: [] });
    db.updateOrderItemStatus.mockResolvedValueOnce({ id: 77, table_id: 1, status: 'ready_to_serve', menu_item_name: 'Chicken Mandi', table_name: 'Table 1', addons: [] });
    const completeRes = await request(app).post('/api/kitchen/complete/77').set('Authorization', `Bearer ${kitchenToken}`);
    expect(completeRes.status).toBe(200);
    expect(db.createNotification).toHaveBeenCalled();

    // Unassigned table rejected for waiter #2
    db.getOrderItemContext.mockResolvedValueOnce({ id: 88, order_id: 13, table_id: 99, status: 'ready_to_serve' });
    const forbiddenServe = await request(app).post('/api/waiter/serve/88').set('Authorization', `Bearer ${waiterToken}`);
    expect(forbiddenServe.status).toBe(403);

    // Assigned table served
    db.getOrderItemContext.mockResolvedValueOnce({ id: 77, order_id: 12, table_id: 1, status: 'ready_to_serve' });
    db.updateOrderItemStatus.mockResolvedValueOnce({ id: 77, status: 'served' });
    const okServe = await request(app).post('/api/waiter/serve/77').set('Authorization', `Bearer ${waiterToken}`);
    expect(okServe.status).toBe(200);
  });

  test('Admin dashboard, transactional floor creation, PATCH menu, and bill close', async () => {
    const dashRes = await request(app).get('/api/admin/dashboard').set('Authorization', `Bearer ${adminToken}`);
    expect(dashRes.status).toBe(200);
    expect(dashRes.body.todayRevenue).toBe(1500);

    const floorRes = await request(app)
      .post('/api/floors')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ name: 'VIP Lounge', table_count: 2 });
    expect(floorRes.status).toBe(201);

    const patchRes = await request(app)
      .patch('/api/menu/15')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ is_available: false });
    expect(patchRes.status).toBe(200);
    expect(patchRes.body.is_available).toBe(false);

    const closeRes = await request(app)
      .post('/api/admin/bills/10/close')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ payment_method: 'upi' });
    expect(closeRes.status).toBe(200);
    expect(closeRes.body.bill.payment_method).toBe('upi');
  });

  test('MongoDB controller CRUD & search/filter/sort forwarding when Mongo service resolves', async () => {
    const spyList = jest.spyOn(mongoService, 'listFeedback').mockResolvedValueOnce({
      items: [{ _id: new mongoose.Types.ObjectId().toString(), customerName: 'Asha', rating: 5, comment: 'Great Mandi' }],
      pagination: { page: 1, limit: 10, total: 1, totalPages: 1 }
    });
    const spyPatch = jest.spyOn(mongoService, 'updateFeedback').mockResolvedValueOnce({
      _id: '507f1f77bcf86cd799439011',
      status: 'resolved',
      staffResponse: 'Thank you!'
    });

    const listRes = await request(app)
      .get('/api/mongo/feedback?search=mandi&sort=-rating&page=1&limit=10')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(listRes.status).toBe(200);
    expect(listRes.body.data).toHaveLength(1);
    expect(spyList).toHaveBeenCalled();

    const patchRes = await request(app)
      .patch('/api/mongo/feedback/507f1f77bcf86cd799439011')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ status: 'resolved', staffResponse: 'Thank you!' });
    expect(patchRes.status).toBe(200);
    expect(patchRes.body.data.status).toBe('resolved');
    expect(spyPatch).toHaveBeenCalled();

    spyList.mockRestore();
    spyPatch.mockRestore();
  });

  test('GET /status exposes MySQL, SQLite, and MongoDB health status', async () => {
    const statusRes = await request(app).get('/status');
    expect(statusRes.status).toBe(200);
    expect(statusRes.body.databases.mysql.connected).toBe(true);
    expect(statusRes.body.databases.sqlite.connected).toBe(true);
    expect(statusRes.body.databases.mongodb.status).toBe('not_configured');
  });
});
