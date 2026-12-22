const path = require('path');
const express = require('express');
const cors = require('cors');
const db = require('./database/mysqlDb');
const { getSqliteDb } = require('./database/sqliteDb');
const { getMongoStatus } = require('./database/mongoDb');
const { getNativeStatus } = require('./database/mongoNativeDb');
const routes = require('./routes');
const fileHelper = require('./utils/fileHelper');
const { corsOptions, securityHeaders } = require('./middleware/security');
const { notFoundHandler, errorHandler } = require('./middleware/errorHandler');

function createApp() {
  const app = express();

  app.use(securityHeaders);
  app.use(cors(corsOptions));
  app.use(express.json({ limit: '1mb' }));
  app.use(express.urlencoded({ extended: true, limit: '1mb' }));

  if (process.env.NODE_ENV !== 'test') {
    app.use((req, res, next) => {
      console.log(`[API CALL] ${req.method} ${req.url}`);
      next();
    });
  }

  // Serve only public uploaded menu images (documents stay behind authenticated /api/files)
  app.use('/uploads/images', express.static(path.join(fileHelper.getUploadRoot(), 'images')));

  app.use('/api', routes);

  app.get('/status', async (req, res) => {
    const mysqlConnected = await db.ping();
    let sqliteStatus = null;
    try {
      sqliteStatus = getSqliteDb().getStatus();
    } catch (err) {
      sqliteStatus = { mode: 'sqlite', connected: false, error: err.message };
    }
    const mongoStatus = getMongoStatus();
    const nativeMongoStatus = getNativeStatus();

    return res.status(mysqlConnected ? 200 : 503).json({
      status: mysqlConnected ? 'online' : 'degraded',
      timestamp: new Date(),
      restaurant: 'Five Guyz – Mandi & Family Restaurant',
      database: {
        ...db.getDbStatus(),
        connected: mysqlConnected
      },
      databases: {
        mysql: { ...db.getDbStatus(), connected: mysqlConnected },
        sqlite: sqliteStatus,
        mongodb: mongoStatus,
        mongoNative: nativeMongoStatus
      }
    });
  });

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}

module.exports = { createApp };
