const request = require('supertest');
const { SqliteRestaurantDb } = require('../database/sqliteDb');

jest.mock('../database/mysqlDb', () => {
  const actual = jest.requireActual('../database/mysqlDb');
  return {
    ...actual,
    ping: jest.fn(async () => true),
    getDbStatus: jest.fn(() => ({ mode: 'mysql', connected: true, database: 'test_db', host: 'localhost' })),
    getStaffById: jest.fn(async (id) => {
      if (id === 1) return { id: 1, name: 'Admin', role: 'admin', status: 'active' };
      return null;
    }),
    getCustomerById: jest.fn(async (id) => {
      if (id === 10) return { id: 10, name: 'Guest', email: 'guest@example.com', role: 'customer', status: 'active' };
      return null;
    }),
    isTokenRevoked: jest.fn(async () => false)
  };
});

const authService = require('../services/authService');
const { createApp } = require('../app');

describe('Module 2: SQLite Relational Database & API Operations', () => {
  test('Direct SQLite schema, PKs, FKs, constraints, JOINs, and transaction rollback', () => {
    const sqlite = new SqliteRestaurantDb(':memory:');
    sqlite.connect();
    const status = sqlite.getStatus();
    expect(status.connected).toBe(true);
    expect(status.tables).toEqual(
      expect.arrayContaining(['kitchen_notes', 'demo_orders', 'demo_order_items'])
    );

    // Constraint check: invalid priority fails
    expect(() =>
      sqlite.createKitchenNote({ station: 'Grill', dish_name: 'Tikka', note: 'Test', priority: 'invalid' })
    ).toThrow();

    // FK check: inserting order_item for nonexistent order_id fails
    expect(() =>
      sqlite.db.prepare('INSERT INTO demo_order_items (order_id, item_name, quantity, unit_price, line_total) VALUES (?, ?, ?, ?, ?)')
        .run(999999, 'Ghost Dish', 1, 100, 100)
    ).toThrow(/FOREIGN KEY/i);

    // Transaction rollback check
    const beforeCount = sqlite.listOrdersJoined().length;
    expect(() =>
      sqlite.runTransaction((db) => {
        db.prepare('INSERT INTO demo_orders (order_code, table_label, total_amount) VALUES (?, ?, ?)')
          .run('ROLLBACK-1', 'T9', 100);
        throw new Error('Simulated failure');
      })
    ).toThrow('Simulated failure');
    expect(sqlite.listOrdersJoined().length).toBe(beforeCount);

    // Create order + cascade delete via FK
    const created = sqlite.createOrderWithItems({
      table_label: 'Table 5',
      customer_name: 'Kiran',
      items: [{ item_name: 'Mutton Mandi', quantity: 2, unit_price: 450 }]
    });
    expect(created.total_amount).toBe(900);
    expect(created.items).toHaveLength(1);

    expect(sqlite.deleteOrder(created.id)).toBe(true);
    expect(sqlite.getOrderWithItemsById(created.id)).toBeNull();
    sqlite.close();
  });

  test('SQLite REST endpoints support CRUD, JOIN queries, and enforce RBAC', async () => {
    const app = createApp();
    const adminToken = authService.signAccessToken({ id: 1, name: 'Admin', role: 'admin' });
    const customerToken = authService.signAccessToken({ id: 10, name: 'Guest', role: 'customer' });

    const forbidden = await request(app)
      .get('/api/sqlite/notes')
      .set('Authorization', `Bearer ${customerToken}`);
    expect(forbidden.status).toBe(403);

    const createNoteRes = await request(app)
      .post('/api/sqlite/notes')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ station: 'Biryani', dish_name: 'Chicken Biryani', note: 'Extra saffron', priority: 'high', prep_minutes: 30 });
    expect(createNoteRes.status).toBe(201);
    const noteId = createNoteRes.body.data.id;

    const searchRes = await request(app)
      .get('/api/sqlite/notes?search=saffron&priority=high')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(searchRes.status).toBe(200);
    expect(searchRes.body.data.some((n) => n.id === noteId)).toBe(true);

    const updateRes = await request(app)
      .put(`/api/sqlite/notes/${noteId}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ is_resolved: true });
    expect(updateRes.status).toBe(200);
    expect(updateRes.body.data.is_resolved).toBe(1);

    const deleteRes = await request(app)
      .delete(`/api/sqlite/notes/${noteId}`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(deleteRes.status).toBe(200);
  });
});
