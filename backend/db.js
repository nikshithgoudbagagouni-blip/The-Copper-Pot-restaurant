// Backward-compatible shim (preserves `require('./db')` in importFiveGuyzMenu.js & scripts)
module.exports = require('./src/database/mysqlDb');
