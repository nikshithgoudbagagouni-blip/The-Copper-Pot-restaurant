const request = require('supertest');
const mongoNativeDb = require('../database/mongoNativeDb');

jest.mock('../database/mysqlDb', () => {
  const actual = jest.requireActual('../database/mysqlDb');
  return {
    ...actual,
    ping: jest.fn(async () => true),
    getDbStatus: jest.fn(() => ({ mode: 'mysql', connected: true, database: 'test_db', host: 'localhost' })),
    getStaffById: jest.fn(async (id) => (id === 1 ? { id: 1, name: 'Admin', role: 'admin', status: 'active' } : null)),
    getCustomerById: jest.fn(async (id) => (id === 10 ? { id: 10, name: 'Guest', email: 'guest@example.com', role: 'customer', status: 'active' } : null)),
    isTokenRevoked: jest.fn(async () => false)
  };
});

const authService = require('../services/authService');
const { createApp } = require('../app');

describe('Module 8 (Native Driver): MongoClient Error Handling & RBAC', () => {
  let app;
  let adminToken;
  let customerToken;

  beforeAll(() => {
    app = createApp();
    adminToken = authService.signAccessToken({ id: 1, name: 'Admin', role: 'admin' });
    customerToken = authService.signAccessToken({ id: 10, name: 'Guest', role: 'customer' });
  });

  test('connectNative handles unconfigured URI and unreachable port gracefully without throwing', async () => {
    const unconf = await mongoNativeDb.connectNative('');
    expect(unconf.configured).toBe(false);
    expect(unconf.connected).toBe(false);
    expect(unconf.status).toBe('not_configured');

    const badConn = await mongoNativeDb.connectNative('mongodb://127.0.0.1:27099/nonexistent', 'nonexistent');
    expect(badConn.configured).toBe(true);
    expect(badConn.connected).toBe(false);
    expect(badConn.status).toBe('connection_error');
    expect(badConn.message).toMatch(/connection failed/i);
  }, 15000);

  test('Native MongoDB endpoints enforce JWT & Admin RBAC and return 503 when disconnected', async () => {
    const unauth = await request(app).get('/api/mongo/native/status');
    expect(unauth.status).toBe(401);

    const forbidden = await request(app)
      .get('/api/mongo/native/events')
      .set('Authorization', `Bearer ${customerToken}`);
    expect(forbidden.status).toBe(403);

    const notReady = await request(app)
      .post('/api/mongo/native/events')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ eventType: 'TEST', message: 'Check 503' });
    expect(notReady.status).toBe(503);
  });
});
