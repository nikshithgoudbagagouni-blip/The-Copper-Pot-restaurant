const { loadEnv, getEnvConfig } = require('./config/env');
// Initialize dotenv from backend/.env before importing database modules
loadEnv();

const { createApp } = require('./app');
const db = require('./database/mysqlDb');
const { getSqliteDb } = require('./database/sqliteDb');
const { initMongo, closeMongo } = require('./database/mongoDb');
const { connectNative, closeNative } = require('./database/mongoNativeDb');
const { ensureUploadDirs } = require('./utils/fileHelper');

let httpServer = null;

async function startServer() {
  let config;
  try {
    config = getEnvConfig();
  } catch (err) {
    console.error(`[STARTUP FATAL ERROR] ${err.message}`);
    process.exit(1);
  }

  try {
    console.log('[STARTUP] Ensuring upload directories...');
    await ensureUploadDirs();

    console.log('[STARTUP] Initializing MySQL database...');
    await db.initDb();

    console.log('[STARTUP] Initializing SQLite learning database...');
    const sqlite = getSqliteDb(config.sqlitePath);
    console.log(`[SQLITE READY] ${sqlite.getStatus().tables.join(', ')}`);

    console.log('[STARTUP] Checking optional MongoDB integrations (Mongoose & native MongoClient)...');
    const [mongoStatus, nativeStatus] = await Promise.all([initMongo(), connectNative()]);
    if (!mongoStatus.connected) {
      console.log(`[MONGO INFO] ${mongoStatus.message}`);
    }
    if (!nativeStatus.connected) {
      console.log(`[MONGO NATIVE INFO] ${nativeStatus.message}`);
    }

    const app = createApp();
    httpServer = app.listen(config.port, () => {
      console.log(`[STARTUP] Five Guyz – Mandi & Family Restaurant Express Server listening on port ${config.port}`);
    });
    return httpServer;
  } catch (err) {
    console.error('[STARTUP FATAL ERROR]', err.message);
    process.exit(1);
  }
}

async function shutdown(signal) {
  console.log(`[SHUTDOWN] Received ${signal}. Closing server and database connections...`);
  if (httpServer) {
    await new Promise((resolve) => httpServer.close(resolve));
  }
  await Promise.allSettled([
    db.closePool(),
    closeMongo(),
    closeNative(),
    Promise.resolve().then(() => getSqliteDb().close())
  ]);
  process.exit(0);
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('unhandledRejection', (reason) => {
  console.error('[UNHANDLED REJECTION]', reason);
});

if (require.main === module) {
  startServer();
}

module.exports = { startServer, shutdown };
