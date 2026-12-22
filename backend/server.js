// Backward-compatible bootstrap shim (preserves `node backend/server.js`)
require('./src/config/env').loadEnv();
const { startServer, shutdown } = require('./src/server');

if (require.main === module) {
  startServer();
}

module.exports = { startServer, shutdown };
