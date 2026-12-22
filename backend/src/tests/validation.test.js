const request = require('supertest');

jest.mock('../database/mysqlDb', () => {
  const actual = jest.requireActual('../database/mysqlDb');
  return {
    ...actual,
    ping: jest.fn(async () => true),
    getDbStatus: jest.fn(() => ({ mode: 'mysql', connected: true, database: 'test_db', host: 'localhost' })),
    getStaffById: jest.fn(async (id) => (id === 1 ? { id: 1, name: 'Admin', role: 'admin', status: 'active' } : null)),
    isTokenRevoked: jest.fn(async () => false),
    getMenuItems: jest.fn(),
    getBills: jest.fn(),
    getTables: jest.fn(),
    getFloors: jest.fn()
  };
});

const db = require('../database/mysqlDb');
const authService = require('../services/authService');
const { createApp } = require('../app');

describe('Module 3: REST Validation, Pagination, Search, Sorting & Error Handling', () => {
  let app;
  let adminToken;

  beforeAll(() => {
    app = createApp();
    adminToken = authService.signAccessToken({ id: 1, name: 'Admin', role: 'admin' });
  });

  test('Centralized 404 JSON response and malformed JSON 400 handler', async () => {
    const notFoundRes = await request(app).get('/api/does-not-exist');
    expect(notFoundRes.status).toBe(404);
    expect(notFoundRes.body.success).toBe(false);

    const badJson = await request(app)
      .post('/api/auth/login')
      .set('Content-Type', 'application/json')
      .send('{"brokenJson": ');
    expect(badJson.status).toBe(400);
    expect(badJson.body.error).toMatch(/Invalid JSON/i);
  });

  test('Zod validation rejects invalid payloads across menu, staff, and billing endpoints', async () => {
    const badMenu = await request(app)
      .post('/api/menu')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ name: 'Test Dish', price: 100, image_url: 'javascript:alert(1)' });
    expect(badMenu.status).toBe(400);

    const badClose = await request(app)
      .post('/api/admin/bills/1/close')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ payment_method: 'crypto' });
    expect(badClose.status).toBe(400);

    const badStaff = await request(app)
      .post('/api/staff')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ name: 'New Admin', role: 'admin', username: 'newadmin', password: '123' });
    expect(badStaff.status).toBe(400);
  });

  test('GET /api/menu supports filtering, case-insensitive search, sorting, and pagination', async () => {
    db.getMenuItems.mockResolvedValue([
      { id: 1, name: 'Veg Biryani', description: 'Aromatic rice', category_id: 2, price: 240, is_available: true, is_veg: true },
      { id: 2, name: 'Chicken Mandi', description: 'Smoky Arabian rice', category_id: 3, price: 320, is_available: true, is_veg: false },
      { id: 3, name: 'Mutton Mandi', description: 'Tender lamb mandi', category_id: 3, price: 420, is_available: true, is_veg: false },
      { id: 4, name: 'Secret Draft', description: 'Pending review', category_id: 3, price: 100, is_available: false, is_veg: null }
    ]);

    // Unauthenticated call hides unpublished item #4 and returns array by default
    const publicList = await request(app).get('/api/menu');
    expect(publicList.status).toBe(200);
    expect(publicList.body.length).toBe(3);

    // Search + Sort + Pagination
    const searched = await request(app).get('/api/menu?search=mandi&sort=price&order=desc&page=1&limit=1');
    expect(searched.status).toBe(200);
    expect(searched.body.success).toBe(true);
    expect(searched.body.data).toHaveLength(1);
    expect(searched.body.data[0].name).toBe('Mutton Mandi');
    expect(searched.body.pagination.total).toBe(2);
    expect(searched.body.pagination.totalPages).toBe(2);
  });

  test('GET /api/admin/bills supports status filter and pagination', async () => {
    db.getBills.mockResolvedValue([
      { id: 1, table_id: 1, status: 'paid', payment_method: 'upi', grand_total: 500 },
      { id: 2, table_id: 1, status: 'open', payment_method: null, grand_total: 200 }
    ]);
    db.getTables.mockResolvedValue([{ id: 1, floor_id: 1, name: 'Table 1', table_number: '1' }]);
    db.getFloors.mockResolvedValue([{ id: 1, name: 'Ground Floor' }]);

    const res = await request(app)
      .get('/api/admin/bills?status=paid&page=1&limit=10')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(res.status).toBe(200);
    expect(res.body.data).toHaveLength(1);
    expect(res.body.data[0].status).toBe('paid');
  });
});
