// ------------------------------------------------------------------
// Module 8: MongoDB & Mongoose Integration
// Supports both MongoDB Atlas (mongodb+srv://) and local MongoDB via
// process.env.MONGODB_URI. Defaults database name to "five_guys_logs"
// when omitted from URI, guards against duplicate connections, and
// fails gracefully without crashing MySQL or SQLite.
// ------------------------------------------------------------------
const mongoose = require('mongoose');
const { loadEnv } = require('../config/env');
const {
  isPlaceholderUri,
  isAtlasSrvUri,
  normalizeMongoUri,
  resolveMongoDbName,
  sanitizeMongoError,
  ensureSrvDnsServers
} = require('../utils/mongoUri');

let activeNormalizedUri = null;
let mongoState = {
  configured: false,
  connected: false,
  isAtlas: false,
  status: 'not_configured',
  message: 'MONGODB_URI is not set. MongoDB features are disabled while MySQL and SQLite remain active.',
  host: null,
  dbName: null
};

async function initMongo(uriOverride = null) {
  loadEnv();
  const rawUri = uriOverride !== null ? uriOverride : (process.env.MONGODB_URI || process.env.MONGO_URI || '');
  const trimmed = String(rawUri).trim();

  if (isPlaceholderUri(trimmed)) {
    mongoState = {
      configured: false,
      connected: false,
      isAtlas: false,
      status: 'not_configured',
      message: 'MONGODB_URI is not configured (or uses placeholder values). Set MONGODB_URI in backend/.env to enable MongoDB.',
      host: null,
      dbName: null
    };
    return mongoState;
  }

  const uri = normalizeMongoUri(trimmed);
  const dbName = resolveMongoDbName(uri);
  const isAtlas = isAtlasSrvUri(uri);
  ensureSrvDnsServers(uri);

  // Avoid creating duplicate Mongoose connections when already connected/connecting to same URI
  if ((mongoose.connection.readyState === 1 || mongoose.connection.readyState === 2) && activeNormalizedUri === uri) {
    return getMongoStatus();
  }

  mongoState.configured = true;
  mongoState.isAtlas = isAtlas;

  try {
    if (mongoose.connection.readyState !== 0 && activeNormalizedUri !== uri) {
      await mongoose.disconnect();
    }

    await mongoose.connect(uri, {
      dbName,
      serverSelectionTimeoutMS: 8000,
      connectTimeoutMS: 8000
    });

    activeNormalizedUri = uri;
    const conn = mongoose.connection;
    mongoState = {
      configured: true,
      connected: conn.readyState === 1,
      isAtlas,
      status: 'connected',
      message: `Connected to ${isAtlas ? 'MongoDB Atlas' : 'MongoDB'} database "${conn.name || dbName}"`,
      host: conn.host || null,
      dbName: conn.name || dbName
    };
    console.log(`[MONGO SUCCESS] ${mongoState.message}.`);
    return mongoState;
  } catch (err) {
    activeNormalizedUri = null;
    mongoState = {
      configured: true,
      connected: false,
      isAtlas,
      status: 'connection_error',
      message: `MongoDB connection unavailable: ${sanitizeMongoError(err)}. MySQL and SQLite continue operating normally.`,
      host: null,
      dbName: null
    };
    console.warn(`[MONGO WARN] ${mongoState.message}`);
    return mongoState;
  }
}

function isMongoConnected() {
  return mongoose.connection.readyState === 1;
}

function getMongoStatus() {
  const connected = isMongoConnected();
  return {
    ...mongoState,
    connected,
    readyState: mongoose.connection.readyState
  };
}

async function closeMongo() {
  if (mongoose.connection.readyState !== 0) {
    await mongoose.disconnect();
  }
  activeNormalizedUri = null;
  mongoState.connected = false;
  if (mongoState.configured) {
    mongoState.status = 'disconnected';
  }
}

module.exports = {
  initMongo,
  isMongoConnected,
  getMongoStatus,
  closeMongo
};
