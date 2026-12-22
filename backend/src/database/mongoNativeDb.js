// ------------------------------------------------------------------
// Module 8 (Native Driver): Direct MongoDB Node.js Driver (MongoClient)
// Supports both MongoDB Atlas (mongodb+srv://) and local MongoDB via
// process.env.MONGODB_URI. Defaults database name to "five_guys_logs"
// when omitted from URI, avoids duplicate connections, and never logs
// credentials.
// ------------------------------------------------------------------
const { MongoClient, ObjectId } = require('mongodb');
const { loadEnv } = require('../config/env');
const {
  isPlaceholderUri,
  isAtlasSrvUri,
  normalizeMongoUri,
  resolveMongoDbName,
  sanitizeMongoError,
  ensureSrvDnsServers
} = require('../utils/mongoUri');

let client = null;
let database = null;
let activeNormalizedUri = null;
let activeDbName = null;
let nativeState = {
  driver: 'mongodb (native MongoClient)',
  configured: false,
  connected: false,
  isAtlas: false,
  status: 'not_configured',
  dbName: null,
  message: 'MONGODB_URI is not configured.'
};

async function connectNative(uriOverride = null, dbNameOverride = null) {
  loadEnv();
  const rawUri = uriOverride !== null ? uriOverride : (process.env.MONGODB_URI || process.env.MONGO_URI || '');
  const trimmed = String(rawUri).trim();

  if (isPlaceholderUri(trimmed)) {
    nativeState = {
      driver: 'mongodb (native MongoClient)',
      configured: false,
      connected: false,
      isAtlas: false,
      status: 'not_configured',
      dbName: null,
      message: 'MONGODB_URI is not configured (or uses placeholder values).'
    };
    return nativeState;
  }

  const uri = normalizeMongoUri(trimmed);
  const dbName = dbNameOverride || resolveMongoDbName(uri);
  const isAtlas = isAtlasSrvUri(uri);
  ensureSrvDnsServers(uri);

  // Reuse existing connected client instead of opening duplicate connections
  if (isNativeConnected() && activeNormalizedUri === uri && activeDbName === dbName) {
    return getNativeStatus();
  }

  nativeState.configured = true;
  nativeState.isAtlas = isAtlas;

  try {
    if (client) {
      await client.close().catch(() => {});
    }
    client = new MongoClient(uri, {
      serverSelectionTimeoutMS: 8000,
      connectTimeoutMS: 8000
    });
    await client.connect();
    database = client.db(dbName);
    await database.command({ ping: 1 });

    activeNormalizedUri = uri;
    activeDbName = dbName;
    nativeState = {
      driver: 'mongodb (native MongoClient)',
      configured: true,
      connected: true,
      isAtlas,
      status: 'connected',
      dbName,
      message: `Native MongoClient connected to ${isAtlas ? 'MongoDB Atlas' : 'MongoDB'} database "${dbName}"`
    };
    return nativeState;
  } catch (err) {
    if (client) {
      await client.close().catch(() => {});
      client = null;
    }
    database = null;
    activeNormalizedUri = null;
    activeDbName = null;
    nativeState = {
      driver: 'mongodb (native MongoClient)',
      configured: true,
      connected: false,
      isAtlas,
      status: 'connection_error',
      dbName: null,
      message: `Native MongoClient connection failed: ${sanitizeMongoError(err)}`
    };
    return nativeState;
  }
}

function isNativeConnected() {
  return Boolean(client && database && nativeState.connected);
}

function getNativeStatus() {
  return { ...nativeState };
}

function getNativeDb() {
  if (!isNativeConnected()) {
    const err = new Error(nativeState.message || 'Native MongoClient is not connected');
    err.status = 503;
    throw err;
  }
  return database;
}

function getNativeCollection(collectionName) {
  return getNativeDb().collection(collectionName);
}

async function insertOneDoc(collectionName, doc) {
  const col = getNativeCollection(collectionName);
  const payload = { ...doc, createdAt: doc.createdAt || new Date() };
  const result = await col.insertOne(payload);
  return { insertedId: result.insertedId, acknowledged: result.acknowledged, document: { _id: result.insertedId, ...payload } };
}

async function insertManyDocs(collectionName, docs) {
  const col = getNativeCollection(collectionName);
  const now = new Date();
  const payload = docs.map((d) => ({ ...d, createdAt: d.createdAt || now }));
  const result = await col.insertMany(payload);
  return {
    insertedCount: result.insertedCount,
    insertedIds: result.insertedIds,
    acknowledged: result.acknowledged
  };
}

async function findOneDoc(collectionName, filter = {}, options = {}) {
  const col = getNativeCollection(collectionName);
  return col.findOne(filter, options);
}

async function findManyDocs(collectionName, filter = {}, { sort = { createdAt: -1 }, limit = 50, skip = 0, projection = undefined } = {}) {
  const col = getNativeCollection(collectionName);
  const cursor = col.find(filter, projection ? { projection } : undefined);
  if (sort) cursor.sort(sort);
  if (skip > 0) cursor.skip(skip);
  if (limit > 0) cursor.limit(limit);
  const [items, total] = await Promise.all([
    cursor.toArray(),
    col.countDocuments(filter)
  ]);
  return { items, total };
}

async function updateOneDoc(collectionName, filter, updateOps) {
  const col = getNativeCollection(collectionName);
  const update = updateOps.$set || updateOps.$inc ? updateOps : { $set: { ...updateOps, updatedAt: new Date() } };
  const result = await col.updateOne(filter, update);
  return {
    matchedCount: result.matchedCount,
    modifiedCount: result.modifiedCount,
    acknowledged: result.acknowledged
  };
}

async function updateManyDocs(collectionName, filter, updateOps) {
  const col = getNativeCollection(collectionName);
  const update = updateOps.$set || updateOps.$inc ? updateOps : { $set: { ...updateOps, updatedAt: new Date() } };
  const result = await col.updateMany(filter, update);
  return {
    matchedCount: result.matchedCount,
    modifiedCount: result.modifiedCount,
    acknowledged: result.acknowledged
  };
}

async function deleteOneDoc(collectionName, filter) {
  const col = getNativeCollection(collectionName);
  const result = await col.deleteOne(filter);
  return { deletedCount: result.deletedCount, acknowledged: result.acknowledged };
}

async function deleteManyDocs(collectionName, filter) {
  const col = getNativeCollection(collectionName);
  const result = await col.deleteMany(filter);
  return { deletedCount: result.deletedCount, acknowledged: result.acknowledged };
}

async function closeNative() {
  if (client) {
    await client.close().catch(() => {});
    client = null;
  }
  database = null;
  activeNormalizedUri = null;
  activeDbName = null;
  nativeState.connected = false;
  if (nativeState.configured) {
    nativeState.status = 'disconnected';
  }
}

module.exports = {
  ObjectId,
  connectNative,
  isNativeConnected,
  getNativeStatus,
  getNativeDb,
  getNativeCollection,
  insertOneDoc,
  insertManyDocs,
  findOneDoc,
  findManyDocs,
  updateOneDoc,
  updateManyDocs,
  deleteOneDoc,
  deleteManyDocs,
  closeNative
};
