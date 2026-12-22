const request = require('supertest');
const ActivityLog = require('../models/ActivityLog');
const CustomerFeedback = require('../models/CustomerFeedback');
const RestaurantNotification = require('../models/RestaurantNotification');
const AuditEvent = require('../models/AuditEvent');
const { initMongo } = require('../database/mongoDb');
const {
  DEFAULT_MONGO_DB_NAME,
  isPlaceholderUri,
  isAtlasSrvUri,
  normalizeMongoUri,
  resolveMongoDbName,
  sanitizeMongoError
} = require('../utils/mongoUri');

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

describe('Modules 8, 9 & 10: MongoDB / Mongoose Schemas, Optional Graceful Mode & RBAC', () => {
  let app;
  let adminToken;
  let customerToken;

  beforeAll(() => {
    app = createApp();
    adminToken = authService.signAccessToken({ id: 1, name: 'Admin', role: 'admin' });
    customerToken = authService.signAccessToken({ id: 10, name: 'Guest', role: 'customer' });
  });

  test('Mongoose schema validation enforces rating bounds, enums, and required fields', async () => {
    const badFeedback = new CustomerFeedback({ customerName: 'A', rating: 7, comment: 'Hi' });
    await expect(badFeedback.validate()).rejects.toMatchObject({
      errors: expect.objectContaining({
        rating: expect.any(Object),
        customerName: expect.any(Object),
        comment: expect.any(Object)
      })
    });

    const okFeedback = new CustomerFeedback({
      customerName: 'Rahul',
      rating: 5,
      category: 'food',
      comment: 'Amazing Chicken Mandi!'
    });
    await expect(okFeedback.validate()).resolves.toBeUndefined();

    const badLog = new ActivityLog({ action: 'x', module: 'invalid_mod' });
    await expect(badLog.validate()).rejects.toMatchObject({
      errors: expect.objectContaining({ module: expect.any(Object) })
    });

    const okNotif = new RestaurantNotification({ title: 'Kitchen Alert', message: 'Oven preheated' });
    await expect(okNotif.validate()).resolves.toBeUndefined();

    const okAudit = new AuditEvent({ eventType: 'BILL_CLOSED', entityType: 'bill', entityId: '42' });
    await expect(okAudit.validate()).resolves.toBeUndefined();
  });

  test('Optional MongoDB reports clear unconfigured status and returns 503 safely without crashing server', async () => {
    const mongoState = await initMongo();
    expect(mongoState.configured).toBe(false);
    expect(mongoState.connected).toBe(false);

    const statusRes = await request(app)
      .get('/api/mongo/status')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(statusRes.status).toBe(200);
    expect(statusRes.body.mongo.status).toBe('not_configured');

    // When MongoDB isn't connected, valid feedback submission returns 503 with clear explanation
    const feedbackRes = await request(app)
      .post('/api/mongo/feedback')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({ customerName: 'Guest', rating: 5, category: 'food', comment: 'Great biryani!' });
    expect(feedbackRes.status).toBe(503);
    expect(feedbackRes.body.error).toMatch(/MONGODB_URI/i);
  });

  test('RBAC protects MongoDB endpoints from unauthenticated and unauthorized roles', async () => {
    const noAuth = await request(app).get('/api/mongo/activity-logs');
    expect(noAuth.status).toBe(401);

    const customerForbidden = await request(app)
      .get('/api/mongo/activity-logs')
      .set('Authorization', `Bearer ${customerToken}`);
    expect(customerForbidden.status).toBe(403);

    const customerCannotDeleteFeedback = await request(app)
      .delete('/api/mongo/feedback/507f1f77bcf86cd799439011')
      .set('Authorization', `Bearer ${customerToken}`);
    expect(customerCannotDeleteFeedback.status).toBe(403);
  });

  test('mongoUri handles Atlas SRV normalization, default five_guys_logs DB, and credential redaction', () => {
    const rawSrv = 'mongodb+srv://atlasUser:p@ss#1!@cluster0.example.mongodb.net/?retryWrites=true&w=majority';
    expect(isAtlasSrvUri(rawSrv)).toBe(true);
    expect(isAtlasSrvUri('mongodb://127.0.0.1:27017/five_guys_logs')).toBe(false);

    const normalized = normalizeMongoUri(rawSrv);
    expect(normalized).toBe(
      'mongodb+srv://atlasUser:p%40ss%231!@cluster0.example.mongodb.net/?retryWrites=true&w=majority'
    );
    expect(resolveMongoDbName(rawSrv)).toBe(DEFAULT_MONGO_DB_NAME);
    expect(resolveMongoDbName('mongodb+srv://u:p@cluster0.example.mongodb.net/custom_db?retryWrites=true')).toBe('custom_db');

    const redacted = sanitizeMongoError(`Authentication failed for ${rawSrv}`);
    expect(redacted).not.toContain('atlasUser');
    expect(redacted).not.toContain('p@ss');
    expect(redacted).toContain('mongodb+srv://<REDACTED>@cluster0.example.mongodb.net');

    expect(isPlaceholderUri('mongodb+srv://user:<db_password>@cluster0.example.mongodb.net/')).toBe(true);
    expect(isPlaceholderUri(rawSrv)).toBe(false);
  });
});
