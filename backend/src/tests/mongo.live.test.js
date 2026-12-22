// Live integration tests for Mongoose + Native MongoClient against real MongoDB
// Run via: npm run test:live-mongo --prefix backend
const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const request = require('supertest');
const mongoose = require('mongoose');

const { loadEnv } = require('../config/env');
const { isAtlasSrvUri, resolveMongoDbName } = require('../utils/mongoUri');
loadEnv();

process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = 'test_super_secure_jwt_secret_key_2026';
process.env.SQLITE_DB_PATH = ':memory:';

const ENV_URI = (process.env.MONGODB_URI || '').trim();
const IS_ATLAS_ENV = isAtlasSrvUri(ENV_URI);
const LIVE_DB_NAME = IS_ATLAS_ENV ? resolveMongoDbName(ENV_URI) : `five_guys_live_test_${process.pid}`;
const LIVE_URI = IS_ATLAS_ENV ? ENV_URI : `mongodb://127.0.0.1:27017/${LIVE_DB_NAME}`;
process.env.MONGODB_URI = LIVE_URI;

// Stub MySQL DAL calls cleanly for Express routes so MySQL production data is untouched
// while MongoDB (Mongoose + Native MongoClient) executes against the REAL MongoDB server.
const mysqlDb = require('../database/mysqlDb');
mysqlDb.ping = async () => true;
mysqlDb.getDbStatus = () => ({ mode: 'mysql', connected: true, database: 'stubbed_for_mongo_live_test', host: 'localhost' });
mysqlDb.getStaffById = async (id) => {
  if (id === 1) return { id: 1, name: 'Admin', role: 'admin', status: 'active' };
  if (id === 2) return { id: 2, name: 'Ravi', role: 'waiter', status: 'active' };
  return null;
};
mysqlDb.getCustomerById = async (id) => {
  if (id === 10) return { id: 10, name: 'Asha', email: 'asha@example.com', role: 'customer', status: 'active' };
  if (id === 11) return { id: 11, name: 'Vikram', email: 'vikram@example.com', role: 'customer', status: 'active' };
  return null;
};
mysqlDb.isTokenRevoked = async () => false;

const { initMongo, closeMongo, getMongoStatus } = require('../database/mongoDb');
const mongoNativeDb = require('../database/mongoNativeDb');
const authService = require('../services/authService');
const { createApp } = require('../app');

describe('LIVE MongoDB Integration (Mongoose + Native MongoClient)', () => {
  let app;
  let adminToken;
  let customerAshaToken;
  let customerVikramToken;

  before(async () => {
    const [mongooseState, nativeState] = await Promise.all([
      initMongo(),
      mongoNativeDb.connectNative(LIVE_URI, LIVE_DB_NAME)
    ]);

    if (!mongooseState.connected || !nativeState.connected) {
      throw new Error(`Live MongoDB unavailable (${IS_ATLAS_ENV ? 'Atlas' : 'Local'}): ${mongooseState.message} / ${nativeState.message}`);
    }

    // Verify duplicate-connection guards reuse existing connections
    const [mongooseReuse, nativeReuse] = await Promise.all([
      initMongo(),
      mongoNativeDb.connectNative(LIVE_URI, LIVE_DB_NAME)
    ]);
    assert.equal(mongooseReuse.connected, true);
    assert.equal(nativeReuse.connected, true);
    assert.equal(mongooseState.isAtlas, IS_ATLAS_ENV);
    assert.equal(nativeState.isAtlas, IS_ATLAS_ENV);
    console.log(`[LIVE MONGO TARGET] Mode=${IS_ATLAS_ENV ? 'MongoDB Atlas (SRV)' : 'Local MongoDB'} DB=${LIVE_DB_NAME}`);

    app = createApp();
    adminToken = authService.signAccessToken({ id: 1, name: 'Admin', role: 'admin' });
    customerAshaToken = authService.signAccessToken({ id: 10, name: 'Asha', role: 'customer' });
    customerVikramToken = authService.signAccessToken({ id: 11, name: 'Vikram', role: 'customer' });
  });

  after(async () => {
    try {
      // Only drop isolated local ephemeral DB; never drop an Atlas database
      if (!IS_ATLAS_ENV && mongoose.connection.readyState === 1) {
        await mongoose.connection.dropDatabase();
      }
    } finally {
      await closeMongo();
      await mongoNativeDb.closeNative();
    }
  });

  it('TASK 1: Native MongoClient direct & HTTP operations (insertOne/Many, findOne/Many, updateOne/Many, deleteOne/Many, filter, sort)', async () => {
    const statusRes = await request(app)
      .get('/api/mongo/native/status')
      .set('Authorization', `Bearer ${adminToken}`);
    assert.equal(statusRes.status, 200);
    assert.equal(statusRes.body.nativeMongo.connected, true);
    assert.equal(statusRes.body.nativeMongo.dbName, LIVE_DB_NAME);

    // insertOne via API
    const ins1 = await request(app)
      .post('/api/mongo/native/events')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ eventType: 'KITCHEN_DELAY', severity: 'warning', tableNumber: 'T2', message: 'Biryani batch taking 5m extra' });
    assert.equal(ins1.status, 201);
    const createdId = ins1.body.data.insertedId;
    assert.ok(createdId);

    // insertMany via API
    const insMany = await request(app)
      .post('/api/mongo/native/events')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        events: [
          { eventType: 'POS_SYNC', severity: 'info', tableNumber: 'T1', message: 'POS synced A' },
          { eventType: 'POS_SYNC', severity: 'info', tableNumber: 'T3', message: 'POS synced B' },
          { eventType: 'PRINTER_ERR', severity: 'error', tableNumber: 'Kitchen', message: 'Thermal paper low' }
        ]
      });
    assert.equal(insMany.status, 201);
    assert.equal(insMany.body.data.insertedCount, 3);

    // findOne via API
    const oneRes = await request(app)
      .get(`/api/mongo/native/events/${createdId}`)
      .set('Authorization', `Bearer ${adminToken}`);
    assert.equal(oneRes.status, 200);
    assert.equal(oneRes.body.data.eventType, 'KITCHEN_DELAY');

    // findMany with filter + case-insensitive search + sort
    const listRes = await request(app)
      .get('/api/mongo/native/events?severity=info&search=synced&sort=eventType&order=asc&page=1&limit=10')
      .set('Authorization', `Bearer ${adminToken}`);
    assert.equal(listRes.status, 200);
    assert.equal(listRes.body.data.length, 2);

    // updateOne via API
    const updOne = await request(app)
      .patch(`/api/mongo/native/events/${createdId}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ acknowledged: true });
    assert.equal(updOne.status, 200);
    assert.equal(updOne.body.data.acknowledged, true);

    // updateMany via API
    const updMany = await request(app)
      .patch('/api/mongo/native/events')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ filter: { severity: 'info' }, update: { acknowledged: true } });
    assert.equal(updMany.status, 200);
    assert.equal(updMany.body.data.modifiedCount, 2);

    // deleteOne via API
    const delOne = await request(app)
      .delete(`/api/mongo/native/events/${createdId}`)
      .set('Authorization', `Bearer ${adminToken}`);
    assert.equal(delOne.status, 200);
    assert.equal(delOne.body.data.deletedCount, 1);

    // deleteMany via API
    const delMany = await request(app)
      .delete('/api/mongo/native/events?acknowledged=true')
      .set('Authorization', `Bearer ${adminToken}`);
    assert.equal(delMany.status, 200);
    assert.equal(delMany.body.data.deletedCount, 2);
  });

  it('TASK 2 & 3: Live Mongoose Customer Feedback CRUD, search, filter, sort, pagination, populate & RBAC isolation', async () => {
    assert.equal(getMongoStatus().connected, true);

    const fb1 = await request(app)
      .post('/api/mongo/feedback')
      .set('Authorization', `Bearer ${customerAshaToken}`)
      .send({ customerName: 'Asha', tableNumber: 'T1', rating: 5, category: 'food', comment: 'Loved the Chicken Mandi!', tags: ['mandi'] });
    assert.equal(fb1.status, 201);
    const fb1Id = fb1.body.data._id;

    const fb2 = await request(app)
      .post('/api/mongo/feedback')
      .set('Authorization', `Bearer ${customerVikramToken}`)
      .send({ customerName: 'Vikram', tableNumber: 'T4', rating: 3, category: 'service', comment: 'Good food but slow water refill', tags: ['service'] });
    assert.equal(fb2.status, 201);
    const fb2Id = fb2.body.data._id;

    // Customer IDOR isolation
    const ashaReadsVikram = await request(app)
      .get(`/api/mongo/feedback/${fb2Id}`)
      .set('Authorization', `Bearer ${customerAshaToken}`);
    assert.equal(ashaReadsVikram.status, 403);

    // Asha reads own feedback with populated ActivityLog ref
    const ashaList = await request(app)
      .get('/api/mongo/feedback')
      .set('Authorization', `Bearer ${customerAshaToken}`);
    assert.equal(ashaList.status, 200);
    assert.equal(ashaList.body.data.length, 1);
    assert.equal(ashaList.body.data[0].activityLogRef.action, 'customer_feedback_submitted');

    // Admin search + filter + sort + pagination
    const adminSearch = await request(app)
      .get('/api/mongo/feedback?search=MANDI&minRating=4&sort=-rating&page=1&limit=5')
      .set('Authorization', `Bearer ${adminToken}`);
    assert.equal(adminSearch.status, 200);
    assert.equal(adminSearch.body.data.length, 1);
    assert.equal(adminSearch.body.data[0]._id, fb1Id);

    // Admin update
    const patchRes = await request(app)
      .patch(`/api/mongo/feedback/${fb2Id}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ status: 'resolved', staffResponse: 'We have added extra floor staff.' });
    assert.equal(patchRes.status, 200);
    assert.equal(patchRes.body.data.status, 'resolved');
    assert.equal(patchRes.body.data.respondedBy, 'Admin');

    // Invalid ObjectId -> CastError -> 400
    const badIdRes = await request(app)
      .get('/api/mongo/feedback/not-a-valid-object-id')
      .set('Authorization', `Bearer ${adminToken}`);
    assert.equal(badIdRes.status, 400);

    // Delete & verify 404
    const delRes = await request(app)
      .delete(`/api/mongo/feedback/${fb1Id}`)
      .set('Authorization', `Bearer ${adminToken}`);
    assert.equal(delRes.status, 200);

    const afterDel = await request(app)
      .get(`/api/mongo/feedback/${fb1Id}`)
      .set('Authorization', `Bearer ${adminToken}`);
    assert.equal(afterDel.status, 404);
  });

  it('TASK 2 & 3: Live Mongoose Activity Logs, Notifications & Audit Events persistence', async () => {
    const logRes = await request(app)
      .post('/api/mongo/activity-logs')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ action: 'MENU_PRICE_UPDATE', module: 'menu', severity: 'warning', details: 'Updated Mutton Mandi price' });
    assert.equal(logRes.status, 201);
    const logId = logRes.body.data._id;

    const today = new Date().toISOString().slice(0, 10);
    const logsQuery = await request(app)
      .get(`/api/mongo/activity-logs?module=menu&fromDate=${today}T00:00:00Z&search=mutton&sort=-createdAt&page=1&limit=10`)
      .set('Authorization', `Bearer ${adminToken}`);
    assert.equal(logsQuery.status, 200);
    assert.ok(logsQuery.body.data.some((l) => l._id === logId));

    const notifRes = await request(app)
      .post('/api/mongo/notifications')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ title: 'VIP Reservation', message: 'Table 6 reserved for 8 PM', channel: 'waiter', priority: 'urgent', tableId: 6 });
    assert.equal(notifRes.status, 201);
    const notifId = notifRes.body.data._id;

    const notifPatch = await request(app)
      .patch(`/api/mongo/notifications/${notifId}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ status: 'acknowledged' });
    assert.equal(notifPatch.status, 200);
    assert.equal(notifPatch.body.data.acknowledgedBy, 'Admin');

    const notifList = await request(app)
      .get('/api/mongo/notifications?channel=waiter&sort=-priority&page=1&limit=10')
      .set('Authorization', `Bearer ${adminToken}`);
    assert.equal(notifList.status, 200);
    assert.ok(notifList.body.data.some((n) => n._id === notifId));

    const auditRes = await request(app)
      .post('/api/mongo/audit-events')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ eventType: 'BILL_SETTLED', entityType: 'bill', entityId: '42', outcome: 'success', payload: { amount: 1250 } });
    assert.equal(auditRes.status, 201);
    const auditId = auditRes.body.data._id;

    const auditGet = await request(app)
      .get(`/api/mongo/audit-events/${auditId}`)
      .set('Authorization', `Bearer ${adminToken}`);
    assert.equal(auditGet.status, 200);
    assert.equal(auditGet.body.data.activityLogRef.action, 'audit:BILL_SETTLED');

    const auditList = await request(app)
      .get('/api/mongo/audit-events?outcome=success&search=SETTLED')
      .set('Authorization', `Bearer ${adminToken}`);
    assert.equal(auditList.status, 200);
    assert.ok(auditList.body.data.some((a) => a._id === auditId));

    assert.equal((await request(app).delete(`/api/mongo/activity-logs/${logId}`).set('Authorization', `Bearer ${adminToken}`)).status, 200);
    assert.equal((await request(app).delete(`/api/mongo/notifications/${notifId}`).set('Authorization', `Bearer ${adminToken}`)).status, 200);
    assert.equal((await request(app).delete(`/api/mongo/audit-events/${auditId}`).set('Authorization', `Bearer ${adminToken}`)).status, 200);
  });
});
