// ------------------------------------------------------------------
// Five Guyz – Mandi & Family Restaurant - MySQL Primary Data Layer
// Preserves all existing relational tables, transactions, and data.
// Adds customers, token revocation, FK/index hardening, and SQL-level
// dashboard aggregations.
// ------------------------------------------------------------------
const mysql = require('mysql2/promise');
const bcrypt = require('bcryptjs');
const seedData = require('./seedData');
const { loadEnv } = require('../config/env');

const CGST_RATE = 0.025;
const SGST_RATE = 0.025;

let pool = null;
let activeConfig = null;

const round2 = (n) => Math.round((Number(n) + Number.EPSILON) * 100) / 100;
const toBool = (v) => v === true || v === 1 || v === '1' || v === 'true';

function getConfig() {
  loadEnv();
  return {
    host: process.env.MYSQL_HOST || process.env.DB_HOST || 'localhost',
    port: parseInt(process.env.MYSQL_PORT || process.env.DB_PORT, 10) || 3306,
    user: process.env.MYSQL_USER || process.env.DB_USER || 'root',
    password: process.env.MYSQL_PASSWORD !== undefined
      ? process.env.MYSQL_PASSWORD
      : (process.env.DB_PASSWORD || ''),
    database: process.env.MYSQL_DATABASE || process.env.DB_NAME || 'prakriti_restaurant'
  };
}

// ------------------------------------------------------------------
// INITIALISATION
// ------------------------------------------------------------------
async function initDb() {
  const cfg = getConfig();
  if (!/^[A-Za-z0-9_]+$/.test(cfg.database)) {
    throw new Error(`Invalid DB_NAME "${cfg.database}". Use letters, digits and underscores only.`);
  }

  console.log(`[DB INIT] Connecting to MySQL at ${cfg.host}:${cfg.port} as "${cfg.user}" (password ${cfg.password ? 'set' : 'NOT set'})...`);
  try {
    const temp = await mysql.createConnection({
      host: cfg.host,
      port: cfg.port,
      user: cfg.user,
      password: cfg.password,
      connectTimeout: 8000
    });
    await temp.query(`CREATE DATABASE IF NOT EXISTS \`${cfg.database}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`);
    await temp.end();

    pool = mysql.createPool({
      host: cfg.host,
      port: cfg.port,
      user: cfg.user,
      password: cfg.password,
      database: cfg.database,
      waitForConnections: true,
      connectionLimit: 10,
      queueLimit: 0,
      decimalNumbers: true,
      charset: 'utf8mb4'
    });
    const conn = await pool.getConnection();
    await conn.ping();
    conn.release();
    activeConfig = cfg;
  } catch (err) {
    console.error('\x1b[31m%s\x1b[0m', '------------------------------------------------------------');
    console.error('\x1b[31m%s\x1b[0m', `[DB ERROR] MySQL connection failed: ${err.message}`);
    console.error('\x1b[31m%s\x1b[0m', `[DB ERROR] Code: ${err.code || 'UNKNOWN'}`);
    if (err.code === 'ER_ACCESS_DENIED_ERROR') {
      console.error('\x1b[31m%s\x1b[0m', `[DB ERROR] Wrong credentials for user "${cfg.user}". Set MYSQL_PASSWORD/DB_PASSWORD in backend/.env`);
    } else if (err.code === 'ECONNREFUSED') {
      console.error('\x1b[31m%s\x1b[0m', `[DB ERROR] MySQL is not reachable on ${cfg.host}:${cfg.port}. Start the MySQL80 Windows service.`);
    }
    console.error('\x1b[31m%s\x1b[0m', '------------------------------------------------------------');
    throw new Error(`Database connection failed (${err.code || err.message}). The server will not start without MySQL.`);
  }

  console.log('\x1b[32m%s\x1b[0m', `[DB SUCCESS] Connected to MySQL database "${cfg.database}".`);
  await createTables();
  await runMigrations();
  await seedTables();
  console.log('[DB INIT] Schema verified, migrations applied, seed data checked.');
}

async function createTables() {
  const queries = [
    `CREATE TABLE IF NOT EXISTS floors (
      id INT AUTO_INCREMENT PRIMARY KEY,
      name VARCHAR(255) NOT NULL,
      status ENUM('active', 'disabled') DEFAULT 'active',
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
    )`,
    `CREATE TABLE IF NOT EXISTS tables (
      id INT AUTO_INCREMENT PRIMARY KEY,
      floor_id INT NOT NULL,
      table_number VARCHAR(50) NOT NULL,
      name VARCHAR(100) NOT NULL,
      status ENUM('active', 'disabled') DEFAULT 'active',
      qr_code_key VARCHAR(100) NOT NULL UNIQUE,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      FOREIGN KEY (floor_id) REFERENCES floors(id) ON DELETE CASCADE
    )`,
    `CREATE TABLE IF NOT EXISTS staff (
      id INT AUTO_INCREMENT PRIMARY KEY,
      name VARCHAR(255) NOT NULL,
      username VARCHAR(255) NULL,
      password_hash VARCHAR(255) NULL,
      pin VARCHAR(255) NULL,
      role ENUM('admin', 'waiter', 'kitchen') NOT NULL,
      status ENUM('active', 'inactive') DEFAULT 'active',
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
    )`,
    `CREATE TABLE IF NOT EXISTS customers (
      id INT AUTO_INCREMENT PRIMARY KEY,
      name VARCHAR(255) NOT NULL,
      email VARCHAR(255) NOT NULL UNIQUE,
      phone VARCHAR(30) NULL,
      password_hash VARCHAR(255) NOT NULL,
      role ENUM('customer') NOT NULL DEFAULT 'customer',
      status ENUM('active', 'inactive') DEFAULT 'active',
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
    )`,
    `CREATE TABLE IF NOT EXISTS revoked_tokens (
      jti VARCHAR(64) PRIMARY KEY,
      user_type ENUM('staff', 'customer', 'table_session') NOT NULL,
      expires_at DATETIME NOT NULL,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      INDEX idx_revoked_expires (expires_at)
    )`,
    `CREATE TABLE IF NOT EXISTS waiter_tables (
      waiter_id INT NOT NULL,
      table_id INT NOT NULL,
      PRIMARY KEY (waiter_id, table_id),
      FOREIGN KEY (waiter_id) REFERENCES staff(id) ON DELETE CASCADE,
      FOREIGN KEY (table_id) REFERENCES tables(id) ON DELETE CASCADE
    )`,
    `CREATE TABLE IF NOT EXISTS categories (
      id INT AUTO_INCREMENT PRIMARY KEY,
      name VARCHAR(100) NOT NULL UNIQUE,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    )`,
    `CREATE TABLE IF NOT EXISTS table_categories (
      table_id INT NOT NULL,
      category_id INT NOT NULL,
      PRIMARY KEY (table_id, category_id),
      FOREIGN KEY (table_id) REFERENCES tables(id) ON DELETE CASCADE,
      FOREIGN KEY (category_id) REFERENCES categories(id) ON DELETE CASCADE
    )`,
    `CREATE TABLE IF NOT EXISTS menu_items (
      id INT AUTO_INCREMENT PRIMARY KEY,
      name VARCHAR(255) NOT NULL,
      description TEXT,
      category_id INT,
      price DECIMAL(10, 2) NOT NULL,
      image_url VARCHAR(2048) NULL,
      is_available BOOLEAN DEFAULT TRUE,
      is_veg BOOLEAN DEFAULT TRUE,
      is_deleted BOOLEAN DEFAULT FALSE,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      FOREIGN KEY (category_id) REFERENCES categories(id) ON DELETE SET NULL
    )`,
    `CREATE TABLE IF NOT EXISTS menu_item_variants (
      id INT AUTO_INCREMENT PRIMARY KEY,
      menu_item_id INT NOT NULL,
      label VARCHAR(100) NOT NULL,
      price DECIMAL(10, 2) NOT NULL,
      is_available BOOLEAN DEFAULT TRUE,
      sort_order INT DEFAULT 0,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      UNIQUE KEY uq_menu_item_variant_label (menu_item_id, label),
      FOREIGN KEY (menu_item_id) REFERENCES menu_items(id) ON DELETE CASCADE
    )`,
    `CREATE TABLE IF NOT EXISTS menu_item_addons (
      id INT AUTO_INCREMENT PRIMARY KEY,
      menu_item_id INT NOT NULL,
      name VARCHAR(100) NOT NULL,
      price DECIMAL(10, 2) NOT NULL,
      is_available BOOLEAN DEFAULT TRUE,
      sort_order INT DEFAULT 0,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      UNIQUE KEY uq_menu_item_addon_name (menu_item_id, name),
      FOREIGN KEY (menu_item_id) REFERENCES menu_items(id) ON DELETE CASCADE
    )`,
    `CREATE TABLE IF NOT EXISTS bills (
      id INT AUTO_INCREMENT PRIMARY KEY,
      table_id INT NULL,
      status ENUM('open', 'bill_requested', 'paid') DEFAULT 'open',
      subtotal DECIMAL(10, 2) DEFAULT 0.00,
      cgst DECIMAL(10, 2) DEFAULT 0.00,
      sgst DECIMAL(10, 2) DEFAULT 0.00,
      grand_total DECIMAL(10, 2) DEFAULT 0.00,
      payment_method VARCHAR(30) NULL,
      closed_by VARCHAR(255) NULL,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      closed_at TIMESTAMP NULL,
      INDEX idx_bills_table_status (table_id, status),
      FOREIGN KEY (table_id) REFERENCES tables(id) ON DELETE SET NULL
    )`,
    `CREATE TABLE IF NOT EXISTS orders (
      id INT AUTO_INCREMENT PRIMARY KEY,
      bill_id INT NOT NULL,
      order_type ENUM('dine_in') NOT NULL DEFAULT 'dine_in',
      placed_by VARCHAR(255) NULL,
      status ENUM('pending', 'completed') DEFAULT 'pending',
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (bill_id) REFERENCES bills(id) ON DELETE CASCADE
    )`,
    `CREATE TABLE IF NOT EXISTS order_items (
      id INT AUTO_INCREMENT PRIMARY KEY,
      order_id INT NOT NULL,
      menu_item_id INT NOT NULL,
      variant_id INT NULL,
      variant_label VARCHAR(100) NULL,
      addons_json TEXT NULL,
      addon_total DECIMAL(10, 2) DEFAULT 0.00,
      quantity INT NOT NULL,
      price_at_order DECIMAL(10, 2) NOT NULL,
      special_instructions TEXT NULL,
      status ENUM('pending', 'preparing', 'ready_to_serve', 'served') DEFAULT 'pending',
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (order_id) REFERENCES orders(id) ON DELETE CASCADE,
      FOREIGN KEY (menu_item_id) REFERENCES menu_items(id),
      FOREIGN KEY (variant_id) REFERENCES menu_item_variants(id) ON DELETE SET NULL
    )`,
    `CREATE TABLE IF NOT EXISTS notifications (
      id INT AUTO_INCREMENT PRIMARY KEY,
      table_id INT NULL,
      type ENUM('new_order', 'call_waiter', 'request_bill', 'order_ready') NOT NULL,
      ref_id INT NULL,
      message VARCHAR(255) NOT NULL,
      status ENUM('pending', 'acknowledged') DEFAULT 'pending',
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (table_id) REFERENCES tables(id) ON DELETE CASCADE
    )`
  ];
  for (const q of queries) {
    await pool.query(q);
  }
}

async function getColumn(table, column) {
  const [rows] = await pool.query(
    `SELECT COLUMN_TYPE AS type FROM information_schema.COLUMNS
     WHERE TABLE_SCHEMA = ? AND TABLE_NAME = ? AND COLUMN_NAME = ?`,
    [activeConfig.database, table, column]
  );
  return rows[0] || null;
}

async function runMigrations() {
  const applied = [];

  const pinCol = await getColumn('staff', 'pin');
  if (pinCol && !/varchar\(255\)/i.test(pinCol.type)) {
    await pool.query('ALTER TABLE staff MODIFY pin VARCHAR(255) NULL');
    applied.push('staff.pin -> VARCHAR(255)');
  }

  if (!(await getColumn('menu_items', 'is_veg'))) {
    await pool.query('ALTER TABLE menu_items ADD COLUMN is_veg BOOLEAN DEFAULT TRUE');
    applied.push('menu_items.is_veg');
  }
  if (!(await getColumn('menu_items', 'is_deleted'))) {
    await pool.query('ALTER TABLE menu_items ADD COLUMN is_deleted BOOLEAN DEFAULT FALSE');
    applied.push('menu_items.is_deleted');
  }

  const oiStatus = await getColumn('order_items', 'status');
  if (oiStatus && !oiStatus.type.includes("'preparing'")) {
    await pool.query("ALTER TABLE order_items MODIFY status ENUM('pending','preparing','ready_to_serve','served') DEFAULT 'pending'");
    applied.push('order_items.status +preparing');
  }

  const nType = await getColumn('notifications', 'type');
  if (nType && !nType.type.includes("'new_order'")) {
    await pool.query("ALTER TABLE notifications MODIFY type ENUM('new_order','call_waiter','request_bill','order_ready') NOT NULL");
    applied.push('notifications.type +new_order');
  }

  if (!(await getColumn('bills', 'payment_method'))) {
    await pool.query('ALTER TABLE bills ADD COLUMN payment_method VARCHAR(30) NULL');
    applied.push('bills.payment_method');
  }
  if (!(await getColumn('bills', 'closed_by'))) {
    await pool.query('ALTER TABLE bills ADD COLUMN closed_by VARCHAR(255) NULL');
    applied.push('bills.closed_by');
  }
  if (!(await getColumn('orders', 'placed_by'))) {
    await pool.query('ALTER TABLE orders ADD COLUMN placed_by VARCHAR(255) NULL');
    applied.push('orders.placed_by');
  }

  const orderType = await getColumn('orders', 'order_type');
  if (orderType && orderType.type.includes("'takeaway'")) {
    const [[{ cnt }]] = await pool.query("SELECT COUNT(*) AS cnt FROM orders WHERE order_type = 'takeaway'");
    if (cnt === 0) {
      await pool.query("ALTER TABLE orders MODIFY order_type ENUM('dine_in') NOT NULL DEFAULT 'dine_in'");
      applied.push('orders.order_type -takeaway');
    } else {
      console.warn(`[DB MIGRATION] ${cnt} legacy takeaway orders exist; order_type enum left unchanged to preserve data.`);
    }
  }
  for (const col of ['takeaway_order_number', 'customer_name', 'customer_phone']) {
    if (await getColumn('bills', col)) {
      const [[{ cnt }]] = await pool.query(`SELECT COUNT(*) AS cnt FROM bills WHERE \`${col}\` IS NOT NULL AND \`${col}\` <> ''`);
      if (cnt === 0) {
        await pool.query(`ALTER TABLE bills DROP COLUMN \`${col}\``);
        applied.push(`bills.${col} dropped (empty takeaway column)`);
      } else {
        console.warn(`[DB MIGRATION] bills.${col} contains legacy data; column preserved.`);
      }
    }
  }

  // Async bcrypt migration for any legacy plaintext PINs
  const [plainPins] = await pool.query("SELECT id, pin FROM staff WHERE pin IS NOT NULL AND pin <> '' AND pin NOT LIKE '$2%'");
  for (const row of plainPins) {
    const hashed = await bcrypt.hash(String(row.pin), 10);
    await pool.query('UPDATE staff SET pin = ? WHERE id = ?', [hashed, row.id]);
  }
  if (plainPins.length) applied.push(`hashed ${plainPins.length} plaintext PIN(s)`);

  if (!(await getColumn('order_items', 'variant_id'))) {
    await pool.query('ALTER TABLE order_items ADD COLUMN variant_id INT NULL AFTER menu_item_id');
    applied.push('order_items.variant_id');
  }
  if (!(await getColumn('order_items', 'variant_label'))) {
    await pool.query('ALTER TABLE order_items ADD COLUMN variant_label VARCHAR(100) NULL AFTER variant_id');
    applied.push('order_items.variant_label');
  }
  if (!(await getColumn('order_items', 'addons_json'))) {
    await pool.query('ALTER TABLE order_items ADD COLUMN addons_json TEXT NULL AFTER variant_label');
    applied.push('order_items.addons_json');
  }
  if (!(await getColumn('order_items', 'addon_total'))) {
    await pool.query('ALTER TABLE order_items ADD COLUMN addon_total DECIMAL(10, 2) DEFAULT 0.00 AFTER addons_json');
    applied.push('order_items.addon_total');
  }

  // Safe FK migration for order_items.variant_id -> menu_item_variants(id)
  const [fkRows] = await pool.query(
    `SELECT CONSTRAINT_NAME FROM information_schema.KEY_COLUMN_USAGE
     WHERE TABLE_SCHEMA = ? AND TABLE_NAME = 'order_items' AND COLUMN_NAME = 'variant_id'
       AND REFERENCED_TABLE_NAME = 'menu_item_variants' LIMIT 1`,
    [activeConfig.database]
  );
  if (fkRows.length === 0) {
    await pool.query(
      `UPDATE order_items oi LEFT JOIN menu_item_variants mv ON mv.id = oi.variant_id
       SET oi.variant_id = NULL WHERE oi.variant_id IS NOT NULL AND mv.id IS NULL`
    );
    await pool.query(
      'ALTER TABLE order_items ADD CONSTRAINT fk_order_items_variant FOREIGN KEY (variant_id) REFERENCES menu_item_variants(id) ON DELETE SET NULL'
    );
    applied.push('order_items.fk_order_items_variant');
  }

  // Unique index on staff.username when safe
  const [staffIdx] = await pool.query(
    `SELECT 1 FROM information_schema.STATISTICS
     WHERE TABLE_SCHEMA = ? AND TABLE_NAME = 'staff' AND INDEX_NAME = 'uq_staff_username' LIMIT 1`,
    [activeConfig.database]
  );
  if (staffIdx.length === 0) {
    const [dups] = await pool.query(
      'SELECT username FROM staff WHERE username IS NOT NULL GROUP BY username HAVING COUNT(*) > 1'
    );
    if (dups.length === 0) {
      await pool.query('ALTER TABLE staff ADD UNIQUE INDEX uq_staff_username (username)');
      applied.push('staff.uq_staff_username');
    }
  }

  // Index on bills(status, closed_at)
  const [idxRows] = await pool.query(
    `SELECT 1 FROM information_schema.STATISTICS
     WHERE TABLE_SCHEMA = ? AND TABLE_NAME = 'bills' AND INDEX_NAME = 'idx_bills_status_closed_at' LIMIT 1`,
    [activeConfig.database]
  );
  if (idxRows.length === 0) {
    await pool.query('ALTER TABLE bills ADD INDEX idx_bills_status_closed_at (status, closed_at)');
    applied.push('bills.idx_bills_status_closed_at');
  }

  if (applied.length) console.log(`[DB MIGRATION] Applied: ${applied.join('; ')}`);
}

async function seedTables() {
  const count = async (t) => {
    const [[row]] = await pool.query(`SELECT COUNT(*) AS c FROM \`${t}\``);
    return row.c;
  };
  const seeded = [];

  if ((await count('floors')) === 0) {
    for (const f of seedData.floors) {
      await pool.query('INSERT INTO floors (id, name, status) VALUES (?, ?, ?)', [f.id, f.name, f.status]);
    }
    seeded.push('floors');
  }
  if ((await count('tables')) === 0) {
    for (const t of seedData.tables) {
      await pool.query(
        'INSERT INTO tables (id, floor_id, table_number, name, status, qr_code_key) VALUES (?, ?, ?, ?, ?, ?)',
        [t.id, t.floor_id, t.table_number, t.name, t.status, t.qr_code_key]
      );
    }
    seeded.push('tables');
  }
  if ((await count('staff')) === 0) {
    for (const s of seedData.getStaff()) {
      const hashedPin = s.pin ? await bcrypt.hash(String(s.pin), 10) : null;
      await pool.query(
        'INSERT INTO staff (id, name, username, password_hash, pin, role, status) VALUES (?, ?, ?, ?, ?, ?, ?)',
        [s.id, s.name, s.username, s.password_hash, hashedPin, s.role, s.status]
      );
    }
    seeded.push('staff');
  }
  if ((await count('categories')) === 0) {
    for (const c of seedData.categories) {
      await pool.query('INSERT INTO categories (id, name) VALUES (?, ?)', [c.id, c.name]);
    }
    seeded.push('categories');
  }
  if ((await count('menu_items')) === 0) {
    for (const m of seedData.menuItems) {
      await pool.query(
        'INSERT INTO menu_items (id, name, description, category_id, price, image_url, is_available, is_veg) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
        [m.id, m.name, m.description, m.category_id, m.price, m.image_url, m.is_available, m.is_veg]
      );
    }
    seeded.push('menu_items');
  }
  if ((await count('waiter_tables')) === 0) {
    for (const wt of seedData.waiterTables) {
      await pool.query('INSERT IGNORE INTO waiter_tables (waiter_id, table_id) VALUES (?, ?)', [wt.waiter_id, wt.table_id]);
    }
    seeded.push('waiter_tables');
  }
  if (seeded.length) console.log(`[DB SEED] Seeded empty tables: ${seeded.join(', ')}`);
}

async function ping() {
  if (!pool) return false;
  try {
    await pool.query('SELECT 1');
    return true;
  } catch {
    return false;
  }
}

function getDbStatus() {
  return {
    mode: 'mysql',
    connected: pool !== null,
    database: activeConfig ? activeConfig.database : null,
    host: activeConfig ? activeConfig.host : null
  };
}

async function withTransaction(fn) {
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const result = await fn(conn);
    await conn.commit();
    return result;
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }
}

// ------------------------------------------------------------------
// CUSTOMERS & TOKEN REVOCATION
// ------------------------------------------------------------------
async function getCustomerByEmail(email) {
  const [rows] = await pool.query('SELECT * FROM customers WHERE LOWER(email) = LOWER(?) LIMIT 1', [email]);
  return rows[0] || null;
}
async function getCustomerById(id) {
  const [rows] = await pool.query('SELECT * FROM customers WHERE id = ? LIMIT 1', [id]);
  return rows[0] || null;
}
async function addCustomer({ name, email, phone = null, password_hash }) {
  const [r] = await pool.query(
    "INSERT INTO customers (name, email, phone, password_hash, role, status) VALUES (?, ?, ?, ?, 'customer', 'active')",
    [name, email.toLowerCase(), phone || null, password_hash]
  );
  return getCustomerById(r.insertId);
}
async function updateCustomerPassword(id, password_hash) {
  const [r] = await pool.query('UPDATE customers SET password_hash = ? WHERE id = ?', [password_hash, id]);
  return r.affectedRows > 0;
}
async function revokeToken(jti, userType, expiresAtDate) {
  if (!pool || !jti) return false;
  await pool.query(
    'INSERT IGNORE INTO revoked_tokens (jti, user_type, expires_at) VALUES (?, ?, ?)',
    [jti, userType, expiresAtDate]
  );
  await pool.query('DELETE FROM revoked_tokens WHERE expires_at < NOW()');
  return true;
}
async function isTokenRevoked(jti) {
  if (!pool || !jti) return false;
  const [rows] = await pool.query('SELECT 1 FROM revoked_tokens WHERE jti = ? LIMIT 1', [jti]);
  return rows.length > 0;
}

// ------------------------------------------------------------------
// FLOORS
// ------------------------------------------------------------------
async function getFloors() {
  const [rows] = await pool.query('SELECT * FROM floors ORDER BY id ASC');
  return rows;
}
async function getFloorById(id) {
  const [rows] = await pool.query('SELECT * FROM floors WHERE id = ?', [id]);
  return rows[0] || null;
}
async function addFloor(name) {
  const [r] = await pool.query('INSERT INTO floors (name) VALUES (?)', [name]);
  return getFloorById(r.insertId);
}
async function addFloorWithTables(name, tableCount = 0) {
  return withTransaction(async (conn) => {
    const [r] = await conn.query('INSERT INTO floors (name) VALUES (?)', [name]);
    const floorId = r.insertId;
    for (let i = 1; i <= tableCount; i++) {
      const qrKey = await generateUniqueQrKey(floorId, String(i), conn);
      await conn.query(
        'INSERT INTO tables (floor_id, table_number, name, status, qr_code_key) VALUES (?, ?, ?, ?, ?)',
        [floorId, String(i), `Table ${i}`, 'active', qrKey]
      );
    }
    const [rows] = await conn.query('SELECT * FROM floors WHERE id = ?', [floorId]);
    return rows[0];
  });
}
async function updateFloor(id, name, status) {
  const [r] = await pool.query('UPDATE floors SET name = ?, status = ? WHERE id = ?', [name, status, id]);
  return r.affectedRows ? getFloorById(id) : null;
}
async function updateFloorWithTables(id, name, status, targetCount = null) {
  return withTransaction(async (conn) => {
    const [r] = await conn.query('UPDATE floors SET name = ?, status = ? WHERE id = ?', [name, status, id]);
    if (!r.affectedRows) return null;

    if (targetCount !== null && targetCount >= 0) {
      const [floorTables] = await conn.query('SELECT * FROM tables WHERE floor_id = ? ORDER BY id ASC', [id]);
      if (targetCount > floorTables.length) {
        let maxNum = 0;
        floorTables.forEach((t) => {
          const num = parseInt(t.table_number, 10);
          if (!Number.isNaN(num) && num > maxNum) maxNum = num;
        });
        const toAdd = targetCount - floorTables.length;
        for (let i = 1; i <= toAdd; i++) {
          const nextNum = maxNum + i;
          const qrKey = await generateUniqueQrKey(id, String(nextNum), conn);
          await conn.query(
            'INSERT INTO tables (floor_id, table_number, name, status, qr_code_key) VALUES (?, ?, ?, ?, ?)',
            [id, String(nextNum), `Table ${nextNum}`, 'active', qrKey]
          );
        }
      } else if (targetCount < floorTables.length) {
        const sortedDesc = [...floorTables].sort((a, b) => b.id - a.id);
        const toDelete = floorTables.length - targetCount;
        for (let i = 0; i < toDelete; i++) {
          await conn.query('DELETE FROM tables WHERE id = ?', [sortedDesc[i].id]);
        }
      }
    }

    const [rows] = await conn.query('SELECT * FROM floors WHERE id = ?', [id]);
    return rows[0];
  });
}
async function deleteFloor(id) {
  const [r] = await pool.query('DELETE FROM floors WHERE id = ?', [id]);
  return r.affectedRows > 0;
}

// ------------------------------------------------------------------
// TABLES
// ------------------------------------------------------------------
async function getTables() {
  const [rows] = await pool.query('SELECT * FROM tables ORDER BY floor_id ASC, CAST(table_number AS UNSIGNED) ASC, table_number ASC');
  return rows;
}
async function getTableById(id) {
  const [rows] = await pool.query('SELECT * FROM tables WHERE id = ?', [id]);
  return rows[0] || null;
}
async function getTableByQrKey(key, conn = pool) {
  const [rows] = await conn.query('SELECT * FROM tables WHERE LOWER(qr_code_key) = LOWER(?) LIMIT 1', [key]);
  return rows[0] || null;
}
async function generateUniqueQrKey(floor_id, table_number, conn = pool) {
  const base = `table-${floor_id}-${String(table_number).toLowerCase().replace(/[^a-z0-9]+/g, '')}` || `table-${floor_id}`;
  let key = base;
  for (let i = 0; i < 10; i++) {
    if (!(await getTableByQrKey(key, conn))) return key;
    key = `${base}-${Math.random().toString(36).slice(2, 6)}`;
  }
  throw new Error('Could not generate a unique QR key');
}
async function addTable(floor_id, table_number, name) {
  const qr_code_key = await generateUniqueQrKey(floor_id, table_number);
  const [r] = await pool.query(
    'INSERT INTO tables (floor_id, table_number, name, status, qr_code_key) VALUES (?, ?, ?, ?, ?)',
    [floor_id, String(table_number), name, 'active', qr_code_key]
  );
  return getTableById(r.insertId);
}
async function updateTable(id, floor_id, table_number, name, status) {
  const [r] = await pool.query(
    'UPDATE tables SET floor_id = ?, table_number = ?, name = ?, status = ? WHERE id = ?',
    [floor_id, String(table_number), name, status, id]
  );
  return r.affectedRows ? getTableById(id) : null;
}
async function deleteTable(id) {
  const [r] = await pool.query('DELETE FROM tables WHERE id = ?', [id]);
  return r.affectedRows > 0;
}

// ------------------------------------------------------------------
// TABLE CATEGORY ASSIGNMENTS
// ------------------------------------------------------------------
async function getAllTableCategories() {
  const [rows] = await pool.query('SELECT table_id, category_id FROM table_categories ORDER BY table_id, category_id');
  return rows;
}
async function getTableCategoryIds(table_id) {
  const [rows] = await pool.query('SELECT category_id FROM table_categories WHERE table_id = ? ORDER BY category_id', [table_id]);
  return rows.map((r) => r.category_id);
}
async function setTableCategories(table_id, categoryIds) {
  return withTransaction(async (conn) => {
    await conn.query('DELETE FROM table_categories WHERE table_id = ?', [table_id]);
    for (const cid of categoryIds) {
      await conn.query('INSERT INTO table_categories (table_id, category_id) VALUES (?, ?)', [table_id, cid]);
    }
    return categoryIds;
  });
}

// ------------------------------------------------------------------
// STAFF
// ------------------------------------------------------------------
async function getStaff() {
  const [rows] = await pool.query('SELECT * FROM staff ORDER BY role ASC, name ASC');
  return rows;
}
async function getActiveStaffByRole(role) {
  const [rows] = await pool.query("SELECT * FROM staff WHERE role = ? AND status = 'active' ORDER BY id ASC", [role]);
  return rows;
}
async function getActiveAdminByUsername(username) {
  const [rows] = await pool.query(
    "SELECT * FROM staff WHERE role = 'admin' AND status = 'active' AND username = ? LIMIT 1",
    [username]
  );
  return rows[0] || null;
}
async function getStaffById(id) {
  const [rows] = await pool.query('SELECT * FROM staff WHERE id = ?', [id]);
  return rows[0] || null;
}
async function addStaff(name, username, password_hash, pin_hash, role) {
  const [r] = await pool.query(
    'INSERT INTO staff (name, username, password_hash, pin, role, status) VALUES (?, ?, ?, ?, ?, ?)',
    [name, username || null, password_hash || null, pin_hash || null, role, 'active']
  );
  return getStaffById(r.insertId);
}
async function updateStaff(id, { name, username, password_hash, pin_hash, role, status }) {
  const sets = ['name = ?', 'username = ?', 'role = ?', 'status = ?'];
  const params = [name, username || null, role, status];
  if (password_hash) { sets.push('password_hash = ?'); params.push(password_hash); }
  if (pin_hash) { sets.push('pin = ?'); params.push(pin_hash); }
  if (role === 'admin') { sets.push('pin = NULL'); }
  if (role !== 'admin') { sets.push('password_hash = NULL'); }
  params.push(id);
  const [r] = await pool.query(`UPDATE staff SET ${sets.join(', ')} WHERE id = ?`, params);
  return r.affectedRows ? getStaffById(id) : null;
}
async function updateStaffPassword(id, password_hash) {
  const [r] = await pool.query('UPDATE staff SET password_hash = ? WHERE id = ?', [password_hash, id]);
  return r.affectedRows > 0;
}
async function deleteStaff(id) {
  const [r] = await pool.query('DELETE FROM staff WHERE id = ?', [id]);
  return r.affectedRows > 0;
}

// ------------------------------------------------------------------
// WAITER ASSIGNMENTS
// ------------------------------------------------------------------
async function getWaiterTables() {
  const [rows] = await pool.query('SELECT * FROM waiter_tables');
  return rows;
}
async function assignWaiter(waiter_id, table_id) {
  await pool.query('INSERT IGNORE INTO waiter_tables (waiter_id, table_id) VALUES (?, ?)', [waiter_id, table_id]);
  return true;
}
async function removeWaiterAssignment(waiter_id, table_id) {
  await pool.query('DELETE FROM waiter_tables WHERE waiter_id = ? AND table_id = ?', [waiter_id, table_id]);
  return true;
}
async function clearWaiterAssignments(waiter_id) {
  await pool.query('DELETE FROM waiter_tables WHERE waiter_id = ?', [waiter_id]);
  return true;
}
async function getWaiterTableIds(waiter_id) {
  const [rows] = await pool.query('SELECT table_id FROM waiter_tables WHERE waiter_id = ?', [waiter_id]);
  return rows.map((r) => r.table_id);
}

// ------------------------------------------------------------------
// CATEGORIES
// ------------------------------------------------------------------
async function getCategories() {
  const [rows] = await pool.query('SELECT * FROM categories ORDER BY id ASC');
  return rows;
}
async function getCategoryById(id) {
  const [rows] = await pool.query('SELECT * FROM categories WHERE id = ?', [id]);
  return rows[0] || null;
}
async function addCategory(name) {
  const [r] = await pool.query('INSERT INTO categories (name) VALUES (?)', [name]);
  return getCategoryById(r.insertId);
}
async function updateCategory(id, name) {
  const [r] = await pool.query('UPDATE categories SET name = ? WHERE id = ?', [name, id]);
  return r.affectedRows ? getCategoryById(id) : null;
}
async function deleteCategory(id) {
  const [r] = await pool.query('DELETE FROM categories WHERE id = ?', [id]);
  return r.affectedRows > 0;
}

// ------------------------------------------------------------------
// MENU ITEMS, VARIANTS & ADD-ONS
// ------------------------------------------------------------------
const toNullableBool = (v) => (v === null || v === undefined ? null : toBool(v));

function parseAddonsJson(raw) {
  if (!raw) return [];
  try {
    const parsed = typeof raw === 'string' ? JSON.parse(raw) : raw;
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

const mapMenuItem = (r, variants = [], addons = []) => ({
  ...r,
  is_available: toBool(r.is_available),
  is_veg: toNullableBool(r.is_veg),
  is_deleted: toBool(r.is_deleted),
  variants,
  addons
});

const mapVariant = (v) => ({
  id: v.id,
  menu_item_id: v.menu_item_id,
  label: v.label,
  price: round2(v.price),
  is_available: toBool(v.is_available),
  sort_order: Number(v.sort_order || 0)
});

const mapAddon = (a) => ({
  id: a.id,
  menu_item_id: a.menu_item_id,
  name: a.name,
  price: round2(a.price),
  is_available: toBool(a.is_available),
  sort_order: Number(a.sort_order || 0)
});

async function attachVariantsAndAddons(items, conn = pool) {
  if (!items.length) return [];
  const ids = items.map((i) => i.id);
  const [[variantRows], [addonRows]] = await Promise.all([
    conn.query(
      'SELECT * FROM menu_item_variants WHERE menu_item_id IN (?) ORDER BY sort_order ASC, id ASC',
      [ids]
    ),
    conn.query(
      'SELECT * FROM menu_item_addons WHERE menu_item_id IN (?) ORDER BY sort_order ASC, id ASC',
      [ids]
    )
  ]);

  const variantsByItem = new Map();
  for (const v of variantRows) {
    const list = variantsByItem.get(v.menu_item_id) || [];
    list.push(mapVariant(v));
    variantsByItem.set(v.menu_item_id, list);
  }

  const addonsByItem = new Map();
  for (const a of addonRows) {
    const list = addonsByItem.get(a.menu_item_id) || [];
    list.push(mapAddon(a));
    addonsByItem.set(a.menu_item_id, list);
  }

  return items.map((r) => mapMenuItem(r, variantsByItem.get(r.id) || [], addonsByItem.get(r.id) || []));
}

async function syncMenuItemVariants(conn, menuItemId, variants) {
  if (!Array.isArray(variants)) return;
  const [existing] = await conn.query('SELECT id, label FROM menu_item_variants WHERE menu_item_id = ?', [menuItemId]);
  const existingByLabel = new Map(existing.map((e) => [e.label.toLowerCase(), e.id]));
  const keptIds = [];

  for (let i = 0; i < variants.length; i++) {
    const v = variants[i];
    const label = String(v.label || '').trim();
    if (!label) continue;
    const price = round2(v.price);
    const isAvail = v.is_available === undefined ? true : toBool(v.is_available);
    const sortOrder = Number.isFinite(Number(v.sort_order)) ? Number(v.sort_order) : i;
    const matchId = existingByLabel.get(label.toLowerCase());
    if (matchId) {
      await conn.query(
        'UPDATE menu_item_variants SET label = ?, price = ?, is_available = ?, sort_order = ? WHERE id = ?',
        [label, price, isAvail, sortOrder, matchId]
      );
      keptIds.push(matchId);
    } else {
      const [ins] = await conn.query(
        'INSERT INTO menu_item_variants (menu_item_id, label, price, is_available, sort_order) VALUES (?, ?, ?, ?, ?)',
        [menuItemId, label, price, isAvail, sortOrder]
      );
      keptIds.push(ins.insertId);
    }
  }

  if (keptIds.length > 0) {
    await conn.query('DELETE FROM menu_item_variants WHERE menu_item_id = ? AND id NOT IN (?)', [menuItemId, keptIds]);
  } else {
    await conn.query('DELETE FROM menu_item_variants WHERE menu_item_id = ?', [menuItemId]);
  }
}

async function syncMenuItemAddons(conn, menuItemId, addons) {
  if (!Array.isArray(addons)) return;
  const [existing] = await conn.query('SELECT id, name FROM menu_item_addons WHERE menu_item_id = ?', [menuItemId]);
  const existingByName = new Map(existing.map((e) => [e.name.toLowerCase(), e.id]));
  const keptIds = [];

  for (let i = 0; i < addons.length; i++) {
    const a = addons[i];
    const name = String(a.name || '').trim();
    if (!name) continue;
    const price = round2(a.price);
    const isAvail = a.is_available === undefined ? true : toBool(a.is_available);
    const sortOrder = Number.isFinite(Number(a.sort_order)) ? Number(a.sort_order) : i;
    const matchId = existingByName.get(name.toLowerCase());
    if (matchId) {
      await conn.query(
        'UPDATE menu_item_addons SET name = ?, price = ?, is_available = ?, sort_order = ? WHERE id = ?',
        [name, price, isAvail, sortOrder, matchId]
      );
      keptIds.push(matchId);
    } else {
      const [ins] = await conn.query(
        'INSERT INTO menu_item_addons (menu_item_id, name, price, is_available, sort_order) VALUES (?, ?, ?, ?, ?)',
        [menuItemId, name, price, isAvail, sortOrder]
      );
      keptIds.push(ins.insertId);
    }
  }

  if (keptIds.length > 0) {
    await conn.query('DELETE FROM menu_item_addons WHERE menu_item_id = ? AND id NOT IN (?)', [menuItemId, keptIds]);
  } else {
    await conn.query('DELETE FROM menu_item_addons WHERE menu_item_id = ?', [menuItemId]);
  }
}

async function getMenuItems({ includeDeleted = false } = {}) {
  const [rows] = await pool.query(
    `SELECT * FROM menu_items ${includeDeleted ? '' : 'WHERE is_deleted = 0'} ORDER BY category_id ASC, id ASC`
  );
  return attachVariantsAndAddons(rows);
}
async function getMenuItemById(id, conn = pool) {
  const [rows] = await conn.query('SELECT * FROM menu_items WHERE id = ?', [id]);
  if (!rows[0]) return null;
  const enriched = await attachVariantsAndAddons([rows[0]], conn);
  return enriched[0] || null;
}
async function getMenuItemsByIds(ids) {
  if (!ids.length) return [];
  const [rows] = await pool.query('SELECT * FROM menu_items WHERE id IN (?) AND is_deleted = 0', [ids]);
  return attachVariantsAndAddons(rows);
}
async function addMenuItem({ name, description, category_id, price, image_url, is_available = true, is_veg = true, variants = null, addons = null }) {
  return withTransaction(async (conn) => {
    const vegVal = is_veg === null ? null : toBool(is_veg);
    const [r] = await conn.query(
      'INSERT INTO menu_items (name, description, category_id, price, image_url, is_available, is_veg) VALUES (?, ?, ?, ?, ?, ?, ?)',
      [name, description || '', category_id || null, price, image_url || null, toBool(is_available), vegVal]
    );
    const itemId = r.insertId;
    if (Array.isArray(variants) && variants.length > 0) {
      await syncMenuItemVariants(conn, itemId, variants);
    }
    if (Array.isArray(addons) && addons.length > 0) {
      await syncMenuItemAddons(conn, itemId, addons);
    }
    return getMenuItemById(itemId, conn);
  });
}
async function updateMenuItem(id, { name, description, category_id, price, image_url, is_available, is_veg, variants = undefined, addons = undefined }) {
  return withTransaction(async (conn) => {
    const vegVal = is_veg === null ? null : toBool(is_veg);
    const [r] = await conn.query(
      'UPDATE menu_items SET name = ?, description = ?, category_id = ?, price = ?, image_url = ?, is_available = ?, is_veg = ? WHERE id = ? AND is_deleted = 0',
      [name, description || '', category_id || null, price, image_url || null, toBool(is_available), vegVal, id]
    );
    if (!r.affectedRows) return null;
    if (Array.isArray(variants)) {
      await syncMenuItemVariants(conn, id, variants);
    }
    if (Array.isArray(addons)) {
      await syncMenuItemAddons(conn, id, addons);
    }
    return getMenuItemById(id, conn);
  });
}
async function patchMenuItemFields(id, fields) {
  const allowed = ['name', 'description', 'category_id', 'price', 'image_url', 'is_available', 'is_veg'];
  const sets = [];
  const params = [];
  for (const key of allowed) {
    if (fields[key] !== undefined) {
      sets.push(`${key} = ?`);
      if (key === 'is_available') params.push(toBool(fields[key]));
      else if (key === 'is_veg') params.push(fields[key] === null ? null : toBool(fields[key]));
      else params.push(fields[key]);
    }
  }
  if (!sets.length) return getMenuItemById(id);
  params.push(id);
  const [r] = await pool.query(`UPDATE menu_items SET ${sets.join(', ')} WHERE id = ? AND is_deleted = 0`, params);
  return r.affectedRows ? getMenuItemById(id) : null;
}
async function deleteMenuItem(id) {
  const [[{ cnt }]] = await pool.query('SELECT COUNT(*) AS cnt FROM order_items WHERE menu_item_id = ?', [id]);
  if (cnt > 0) {
    const [r] = await pool.query('UPDATE menu_items SET is_deleted = 1, is_available = 0 WHERE id = ?', [id]);
    return { deleted: r.affectedRows > 0, archived: true };
  }
  const [r] = await pool.query('DELETE FROM menu_items WHERE id = ?', [id]);
  return { deleted: r.affectedRows > 0, archived: false };
}

// ------------------------------------------------------------------
// BILLS
// ------------------------------------------------------------------
async function getBills() {
  const [rows] = await pool.query(
    `SELECT b.*, (SELECT COALESCE(SUM(oi.quantity),0) FROM order_items oi JOIN orders o ON o.id = oi.order_id WHERE o.bill_id = b.id) AS item_count
     FROM bills b ORDER BY b.id DESC`
  );
  return rows;
}
async function getBillById(id, conn = pool) {
  const [rows] = await conn.query('SELECT * FROM bills WHERE id = ?', [id]);
  return rows[0] || null;
}
async function getOpenBillForTable(table_id, conn = pool) {
  const [rows] = await conn.query(
    "SELECT * FROM bills WHERE table_id = ? AND status <> 'paid' ORDER BY id DESC LIMIT 1",
    [table_id]
  );
  return rows[0] || null;
}
async function recalcBillTotals(bill_id, conn = pool) {
  const [[row]] = await conn.query(
    `SELECT COALESCE(SUM(oi.price_at_order * oi.quantity), 0) AS subtotal
     FROM order_items oi JOIN orders o ON oi.order_id = o.id WHERE o.bill_id = ?`,
    [bill_id]
  );
  const subtotal = round2(row.subtotal);
  const cgst = round2(subtotal * CGST_RATE);
  const sgst = round2(subtotal * SGST_RATE);
  const grand_total = round2(subtotal + cgst + sgst);
  await conn.query('UPDATE bills SET subtotal = ?, cgst = ?, sgst = ?, grand_total = ? WHERE id = ?', [subtotal, cgst, sgst, grand_total, bill_id]);
  return getBillById(bill_id, conn);
}
async function requestBill(bill_id) {
  await pool.query("UPDATE bills SET status = 'bill_requested' WHERE id = ? AND status = 'open'", [bill_id]);
  return getBillById(bill_id);
}
async function closeBill(bill_id, payment_method, closed_by) {
  return withTransaction(async (conn) => {
    const [lockedRows] = await conn.query('SELECT * FROM bills WHERE id = ? FOR UPDATE', [bill_id]);
    const existing = lockedRows[0];
    if (!existing) return { notFound: true };
    if (existing.status === 'paid') return { alreadyPaid: true, bill: existing };

    await recalcBillTotals(bill_id, conn);
    await conn.query(
      "UPDATE bills SET status = 'paid', closed_at = NOW(), payment_method = ?, closed_by = ? WHERE id = ? AND status <> 'paid'",
      [payment_method, closed_by, bill_id]
    );
    const bill = await getBillById(bill_id, conn);
    if (bill && bill.table_id) {
      await conn.query("UPDATE notifications SET status = 'acknowledged' WHERE table_id = ? AND status = 'pending'", [bill.table_id]);
    }
    return { alreadyPaid: false, bill };
  });
}
async function getBillItems(bill_id) {
  const [rows] = await pool.query(
    `SELECT oi.id, oi.order_id, oi.menu_item_id, oi.variant_id, oi.variant_label, oi.addons_json, oi.addon_total,
            oi.quantity, oi.price_at_order, oi.special_instructions, oi.status, oi.created_at,
            mi.name, mi.is_veg, o.placed_by
     FROM order_items oi
     JOIN orders o ON o.id = oi.order_id
     LEFT JOIN menu_items mi ON mi.id = oi.menu_item_id
     WHERE o.bill_id = ?
     ORDER BY oi.id ASC`,
    [bill_id]
  );
  return rows.map((r) => ({
    ...r,
    name: r.name || 'Unknown Item',
    variant_label: r.variant_label || null,
    addons: parseAddonsJson(r.addons_json),
    addon_total: round2(r.addon_total || 0),
    is_veg: toNullableBool(r.is_veg),
    amount: round2(r.price_at_order * r.quantity)
  }));
}

// ------------------------------------------------------------------
// ORDERS & ORDER ITEMS
// ------------------------------------------------------------------
async function getOrders() {
  const [rows] = await pool.query('SELECT * FROM orders ORDER BY id DESC');
  return rows;
}
async function getOrderItems() {
  const [rows] = await pool.query('SELECT * FROM order_items ORDER BY id DESC');
  return rows;
}
async function getOrderItemContext(order_item_id) {
  const [rows] = await pool.query(
    `SELECT oi.*, o.bill_id, b.table_id, b.status AS bill_status, mi.name AS menu_item_name, t.name AS table_name
     FROM order_items oi
     JOIN orders o ON o.id = oi.order_id
     JOIN bills b ON b.id = o.bill_id
     LEFT JOIN menu_items mi ON mi.id = oi.menu_item_id
     LEFT JOIN tables t ON t.id = b.table_id
     WHERE oi.id = ?`,
    [order_item_id]
  );
  if (!rows[0]) return null;
  return {
    ...rows[0],
    addons: parseAddonsJson(rows[0].addons_json),
    addon_total: round2(rows[0].addon_total || 0)
  };
}

async function createOrderWithItems(table_id, lines, placed_by) {
  return withTransaction(async (conn) => {
    await conn.query('SELECT id FROM tables WHERE id = ? FOR UPDATE', [table_id]);
    let bill = await getOpenBillForTable(table_id, conn);
    if (!bill) {
      const [br] = await conn.query("INSERT INTO bills (table_id, status) VALUES (?, 'open')", [table_id]);
      bill = await getBillById(br.insertId, conn);
    }
    const [or] = await conn.query(
      "INSERT INTO orders (bill_id, order_type, placed_by, status) VALUES (?, 'dine_in', ?, 'pending')",
      [bill.id, placed_by || null]
    );
    const orderId = or.insertId;
    const items = [];
    for (const line of lines) {
      const [ir] = await conn.query(
        `INSERT INTO order_items
         (order_id, menu_item_id, variant_id, variant_label, addons_json, addon_total, quantity, price_at_order, special_instructions, status)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending')`,
        [
          orderId,
          line.menu_item_id,
          line.variant_id || null,
          line.variant_label || null,
          line.addons_json || null,
          round2(line.addon_total || 0),
          line.quantity,
          line.price_at_order,
          line.special_instructions || ''
        ]
      );
      items.push({ id: ir.insertId, order_id: orderId, ...line, status: 'pending' });
    }
    if (bill.status === 'bill_requested') {
      await conn.query("UPDATE bills SET status = 'open' WHERE id = ?", [bill.id]);
    }
    const updatedBill = await recalcBillTotals(bill.id, conn);
    return { order: { id: orderId, bill_id: bill.id, placed_by, status: 'pending' }, items, bill: updatedBill };
  });
}

async function refreshOrderCompletion(order_id) {
  const [rows] = await pool.query('SELECT status FROM order_items WHERE order_id = ?', [order_id]);
  const allServed = rows.length > 0 && rows.every((r) => r.status === 'served');
  await pool.query('UPDATE orders SET status = ? WHERE id = ?', [allServed ? 'completed' : 'pending', order_id]);
}

async function updateOrderItemStatus(id, status, allowedFrom = null) {
  const params = [status, id];
  let sql = 'UPDATE order_items SET status = ? WHERE id = ?';
  if (allowedFrom && allowedFrom.length) {
    sql += ' AND status IN (?)';
    params.push(allowedFrom);
  }
  const [r] = await pool.query(sql, params);
  if (!r.affectedRows) return null;
  const ctx = await getOrderItemContext(id);
  if (ctx) await refreshOrderCompletion(ctx.order_id);
  return ctx;
}

async function getKitchenQueue() {
  const [rows] = await pool.query(
    `SELECT oi.id, oi.order_id, oi.variant_id, oi.variant_label, oi.addons_json, oi.addon_total,
            oi.quantity, oi.special_instructions, oi.status, oi.created_at,
            mi.name AS menu_item_name, mi.is_veg, o.placed_by, o.created_at AS order_created_at,
            b.table_id, t.name AS table_name, t.table_number, f.name AS floor_name
     FROM order_items oi
     JOIN orders o ON o.id = oi.order_id
     JOIN bills b ON b.id = o.bill_id
     LEFT JOIN menu_items mi ON mi.id = oi.menu_item_id
     LEFT JOIN tables t ON t.id = b.table_id
     LEFT JOIN floors f ON f.id = t.floor_id
     WHERE oi.status IN ('pending', 'preparing', 'ready_to_serve') AND b.status <> 'paid'
     ORDER BY o.created_at ASC, oi.id ASC`
  );
  return rows.map((r) => ({
    ...r,
    variant_label: r.variant_label || null,
    addons: parseAddonsJson(r.addons_json),
    addon_total: round2(r.addon_total || 0),
    is_veg: toNullableBool(r.is_veg)
  }));
}

async function getReadyItemsForTables(tableIds) {
  if (!tableIds.length) return [];
  const [rows] = await pool.query(
    `SELECT oi.id, oi.order_id, oi.variant_id, oi.variant_label, oi.addons_json, oi.addon_total,
            oi.quantity, oi.special_instructions, oi.created_at,
            mi.name AS menu_item_name, b.table_id, t.name AS table_name, f.name AS floor_name
     FROM order_items oi
     JOIN orders o ON o.id = oi.order_id
     JOIN bills b ON b.id = o.bill_id
     LEFT JOIN menu_items mi ON mi.id = oi.menu_item_id
     LEFT JOIN tables t ON t.id = b.table_id
     LEFT JOIN floors f ON f.id = t.floor_id
     WHERE oi.status = 'ready_to_serve' AND b.status <> 'paid' AND b.table_id IN (?)
     ORDER BY oi.created_at ASC`,
    [tableIds]
  );
  return rows.map((r) => ({
    ...r,
    variant_label: r.variant_label || null,
    addons: parseAddonsJson(r.addons_json),
    addon_total: round2(r.addon_total || 0)
  }));
}

async function getRecentOrders({ activeOnly = false, limit = 100 } = {}) {
  const [orders] = await pool.query(
    `SELECT o.id, o.bill_id, o.status, o.placed_by, o.created_at, b.status AS bill_status, b.table_id,
            t.table_number, t.name AS table_name, f.name AS floor_name
     FROM orders o
     JOIN bills b ON b.id = o.bill_id
     LEFT JOIN tables t ON t.id = b.table_id
     LEFT JOIN floors f ON f.id = t.floor_id
     ${activeOnly ? "WHERE o.status = 'pending' AND b.status <> 'paid'" : ''}
     ORDER BY o.id DESC LIMIT ?`,
    [limit]
  );
  if (!orders.length) return [];
  const [items] = await pool.query(
    `SELECT oi.id, oi.order_id, oi.variant_id, oi.variant_label, oi.addons_json, oi.addon_total,
            oi.quantity, oi.price_at_order, oi.special_instructions, oi.status, mi.name, mi.is_veg
     FROM order_items oi LEFT JOIN menu_items mi ON mi.id = oi.menu_item_id
     WHERE oi.order_id IN (?) ORDER BY oi.id ASC`,
    [orders.map((o) => o.id)]
  );
  return orders.map((o) => ({
    ...o,
    items: items
      .filter((i) => i.order_id === o.id)
      .map((i) => ({
        ...i,
        name: i.name || 'Unknown Item',
        variant_label: i.variant_label || null,
        addons: parseAddonsJson(i.addons_json),
        addon_total: round2(i.addon_total || 0),
        is_veg: toNullableBool(i.is_veg)
      }))
  }));
}

async function getOrderExportRows({ startEpoch = null, endExclusiveEpoch = null, limit = 5000 } = {}) {
  const where = [];
  const params = [];
  if (startEpoch !== null && endExclusiveEpoch !== null) {
    where.push('o.created_at >= FROM_UNIXTIME(?) AND o.created_at < FROM_UNIXTIME(?)');
    params.push(startEpoch, endExclusiveEpoch);
  }
  params.push(limit);
  const [rows] = await pool.query(
    `SELECT o.id AS order_id, o.bill_id, o.status AS order_status, o.placed_by, o.created_at,
            b.status AS bill_status, b.payment_method, b.grand_total,
            t.table_number, t.name AS table_name, f.name AS floor_name,
            mi.name AS item_name, oi.variant_label, oi.quantity, oi.price_at_order, oi.status AS item_status
     FROM orders o
     JOIN bills b ON b.id = o.bill_id
     LEFT JOIN tables t ON t.id = b.table_id
     LEFT JOIN floors f ON f.id = t.floor_id
     JOIN order_items oi ON oi.order_id = o.id
     LEFT JOIN menu_items mi ON mi.id = oi.menu_item_id
     ${where.length ? 'WHERE ' + where.join(' AND ') : ''}
     ORDER BY o.id DESC, oi.id ASC
     LIMIT ?`,
    params
  );
  return rows;
}

async function getItemStatusCounts() {
  const [rows] = await pool.query(
    `SELECT oi.status, COUNT(*) AS cnt FROM order_items oi
     JOIN orders o ON o.id = oi.order_id JOIN bills b ON b.id = o.bill_id
     WHERE b.status <> 'paid' GROUP BY oi.status`
  );
  const counts = { pending: 0, preparing: 0, ready_to_serve: 0, served: 0 };
  rows.forEach((r) => { counts[r.status] = r.cnt; });
  return counts;
}

// ------------------------------------------------------------------
// NOTIFICATIONS
// ------------------------------------------------------------------
async function getNotifications(limit = 300) {
  const [rows] = await pool.query('SELECT * FROM notifications ORDER BY id DESC LIMIT ?', [limit]);
  return rows;
}
async function getPendingNotificationsForTables(tableIds) {
  if (!tableIds.length) return [];
  const [rows] = await pool.query(
    "SELECT * FROM notifications WHERE status = 'pending' AND table_id IN (?) ORDER BY id DESC",
    [tableIds]
  );
  return rows;
}
async function getNotificationById(id) {
  const [rows] = await pool.query('SELECT * FROM notifications WHERE id = ?', [id]);
  return rows[0] || null;
}
async function createNotification(table_id, type, ref_id, message) {
  const [r] = await pool.query(
    "INSERT INTO notifications (table_id, type, ref_id, message, status) VALUES (?, ?, ?, ?, 'pending')",
    [table_id || null, type, ref_id || null, String(message).slice(0, 255)]
  );
  return getNotificationById(r.insertId);
}
async function acknowledgeNotification(id) {
  await pool.query("UPDATE notifications SET status = 'acknowledged' WHERE id = ?", [id]);
  return getNotificationById(id);
}

// ------------------------------------------------------------------
// SQL-LEVEL DASHBOARD & REVENUE ANALYTICS (Asia/Kolkata +05:30)
// ------------------------------------------------------------------
const IST_CLOSED_EXPR = "DATE_ADD(TIMESTAMP '1970-01-01 00:00:00', INTERVAL (UNIX_TIMESTAMP(closed_at) + 19800) SECOND)";
const IST_CREATED_EXPR = "DATE_ADD(TIMESTAMP '1970-01-01 00:00:00', INTERVAL (UNIX_TIMESTAMP(o.created_at) + 19800) SECOND)";
const PAY_METHOD_EXPR = "LOWER(COALESCE(NULLIF(TRIM(payment_method), ''), 'cash'))";

async function getAdminDashboardMetrics(startEpoch, endExclusiveEpoch) {
  const [
    [billStatsRows],
    [activeTableRows],
    [todayOrdersRows],
    [topDishesRows],
    [floorSalesRows],
    [hourlyRows]
  ] = await Promise.all([
    pool.query(
      `SELECT COUNT(*) AS closed_tables, COALESCE(SUM(grand_total), 0) AS today_revenue
       FROM bills
       WHERE status = 'paid' AND closed_at IS NOT NULL
         AND closed_at >= FROM_UNIXTIME(?) AND closed_at < FROM_UNIXTIME(?)`,
      [startEpoch, endExclusiveEpoch]
    ),
    pool.query(
      "SELECT COUNT(DISTINCT table_id) AS active_tables FROM bills WHERE status <> 'paid' AND table_id IS NOT NULL"
    ),
    pool.query(
      `SELECT COUNT(*) AS total_orders
       FROM orders o
       WHERE ${IST_CREATED_EXPR} >= FROM_UNIXTIME(? + 19800)
         AND ${IST_CREATED_EXPR} < FROM_UNIXTIME(? + 19800)`,
      [startEpoch, endExclusiveEpoch]
    ),
    pool.query(
      `SELECT COALESCE(mi.name, 'Unknown Item') AS name,
              SUM(oi.quantity) AS quantity,
              SUM(oi.price_at_order * oi.quantity) AS revenue
       FROM order_items oi
       LEFT JOIN menu_items mi ON mi.id = oi.menu_item_id
       GROUP BY oi.menu_item_id, mi.name
       ORDER BY quantity DESC
       LIMIT 5`
    ),
    pool.query(
      `SELECT f.name AS name, COALESCE(SUM(b.grand_total), 0) AS value
       FROM floors f
       LEFT JOIN tables t ON t.floor_id = f.id
       LEFT JOIN bills b ON b.table_id = t.id
         AND b.status = 'paid' AND b.closed_at IS NOT NULL
         AND b.closed_at >= FROM_UNIXTIME(?) AND b.closed_at < FROM_UNIXTIME(?)
       GROUP BY f.id, f.name
       ORDER BY f.id ASC`,
      [startEpoch, endExclusiveEpoch]
    ),
    pool.query(
      `SELECT HOUR(${IST_CLOSED_EXPR}) AS hr, COALESCE(SUM(grand_total), 0) AS sales
       FROM bills
       WHERE status = 'paid' AND closed_at IS NOT NULL
         AND closed_at >= FROM_UNIXTIME(?) AND closed_at < FROM_UNIXTIME(?)
       GROUP BY hr`,
      [startEpoch, endExclusiveEpoch]
    )
  ]);

  const hourlyMap = new Map(hourlyRows.map((r) => [Number(r.hr), round2(r.sales)]));
  const hourlySales = [];
  for (let hr = 9; hr <= 23; hr++) {
    hourlySales.push({ time: `${hr}:00`, sales: hourlyMap.get(hr) || 0 });
  }

  const totalOrders = Number(todayOrdersRows[0]?.total_orders || 0);
  return {
    todayRevenue: round2(billStatsRows[0]?.today_revenue || 0),
    activeTables: Number(activeTableRows[0]?.active_tables || 0),
    closedTables: Number(billStatsRows[0]?.closed_tables || 0),
    totalOrders,
    dineInOrders: totalOrders,
    topDishes: topDishesRows.map((d) => ({
      name: d.name,
      quantity: Number(d.quantity || 0),
      revenue: round2(d.revenue || 0)
    })),
    floorSales: floorSalesRows.map((f) => ({
      name: f.name,
      value: round2(f.value || 0)
    })),
    hourlySales
  };
}

async function getRevenueSummaryForRange(startEpoch, endExclusiveEpoch) {
  const [[row]] = await pool.query(
    `SELECT
       COUNT(*) AS paid_bills,
       COALESCE(SUM(subtotal), 0) AS net_revenue,
       COALESCE(SUM(cgst), 0) AS total_cgst,
       COALESCE(SUM(sgst), 0) AS total_sgst,
       COALESCE(SUM(cgst + sgst), 0) AS total_gst,
       COALESCE(SUM(grand_total), 0) AS gross_revenue,
       COALESCE(SUM(CASE WHEN ${PAY_METHOD_EXPR} = 'cash' THEN grand_total ELSE 0 END), 0) AS cash_total,
       COALESCE(SUM(CASE WHEN ${PAY_METHOD_EXPR} = 'card' THEN grand_total ELSE 0 END), 0) AS card_total,
       COALESCE(SUM(CASE WHEN ${PAY_METHOD_EXPR} = 'upi' THEN grand_total ELSE 0 END), 0) AS upi_total,
       COALESCE(SUM(CASE WHEN ${PAY_METHOD_EXPR} = 'cash' THEN 1 ELSE 0 END), 0) AS cash_count,
       COALESCE(SUM(CASE WHEN ${PAY_METHOD_EXPR} = 'card' THEN 1 ELSE 0 END), 0) AS card_count,
       COALESCE(SUM(CASE WHEN ${PAY_METHOD_EXPR} = 'upi' THEN 1 ELSE 0 END), 0) AS upi_count
     FROM bills
     WHERE status = 'paid'
       AND closed_at IS NOT NULL
       AND closed_at >= FROM_UNIXTIME(?)
       AND closed_at < FROM_UNIXTIME(?)`,
    [startEpoch, endExclusiveEpoch]
  );

  const paidBills = Number(row.paid_bills || 0);
  const netRevenue = round2(row.net_revenue || 0);
  return {
    paidBills,
    netRevenue,
    totalCgst: round2(row.total_cgst || 0),
    totalSgst: round2(row.total_sgst || 0),
    totalGst: round2(row.total_gst || 0),
    grossRevenue: round2(row.gross_revenue || 0),
    averageBillValue: paidBills > 0 ? round2(netRevenue / paidBills) : 0,
    paymentMethods: {
      cash: round2(row.cash_total || 0),
      card: round2(row.card_total || 0),
      upi: round2(row.upi_total || 0),
      cashCount: Number(row.cash_count || 0),
      cardCount: Number(row.card_count || 0),
      upiCount: Number(row.upi_count || 0)
    }
  };
}

async function getDailyRevenueBreakdown(startEpoch, endExclusiveEpoch) {
  const [rows] = await pool.query(
    `SELECT
       DATE_FORMAT(${IST_CLOSED_EXPR}, '%Y-%m-%d') AS date_key,
       COUNT(*) AS paid_bills,
       COALESCE(SUM(subtotal), 0) AS net_revenue,
       COALESCE(SUM(cgst), 0) AS cgst,
       COALESCE(SUM(sgst), 0) AS sgst,
       COALESCE(SUM(cgst + sgst), 0) AS total_gst,
       COALESCE(SUM(grand_total), 0) AS gross_revenue,
       COALESCE(SUM(CASE WHEN ${PAY_METHOD_EXPR} = 'cash' THEN grand_total ELSE 0 END), 0) AS cash,
       COALESCE(SUM(CASE WHEN ${PAY_METHOD_EXPR} = 'card' THEN grand_total ELSE 0 END), 0) AS card,
       COALESCE(SUM(CASE WHEN ${PAY_METHOD_EXPR} = 'upi' THEN grand_total ELSE 0 END), 0) AS upi
     FROM bills
     WHERE status = 'paid'
       AND closed_at IS NOT NULL
       AND closed_at >= FROM_UNIXTIME(?)
       AND closed_at < FROM_UNIXTIME(?)
     GROUP BY date_key
     ORDER BY date_key ASC`,
    [startEpoch, endExclusiveEpoch]
  );

  return rows.map((r) => ({
    date: r.date_key,
    paidBills: Number(r.paid_bills || 0),
    netRevenue: round2(r.net_revenue || 0),
    cgst: round2(r.cgst || 0),
    sgst: round2(r.sgst || 0),
    totalGst: round2(r.total_gst || 0),
    grossRevenue: round2(r.gross_revenue || 0),
    cash: round2(r.cash || 0),
    card: round2(r.card || 0),
    upi: round2(r.upi || 0)
  }));
}

async function getHourlyRevenueBreakdown(startEpoch, endExclusiveEpoch) {
  const [rows] = await pool.query(
    `SELECT
       HOUR(${IST_CLOSED_EXPR}) AS hour_of_day,
       COUNT(*) AS paid_bills,
       COALESCE(SUM(subtotal), 0) AS net_revenue,
       COALESCE(SUM(cgst), 0) AS cgst,
       COALESCE(SUM(sgst), 0) AS sgst,
       COALESCE(SUM(cgst + sgst), 0) AS total_gst,
       COALESCE(SUM(grand_total), 0) AS gross_revenue
     FROM bills
     WHERE status = 'paid'
       AND closed_at IS NOT NULL
       AND closed_at >= FROM_UNIXTIME(?)
       AND closed_at < FROM_UNIXTIME(?)
     GROUP BY hour_of_day
     ORDER BY hour_of_day ASC`,
    [startEpoch, endExclusiveEpoch]
  );

  return rows.map((r) => ({
    hour: Number(r.hour_of_day),
    paidBills: Number(r.paid_bills || 0),
    netRevenue: round2(r.net_revenue || 0),
    cgst: round2(r.cgst || 0),
    sgst: round2(r.sgst || 0),
    totalGst: round2(r.total_gst || 0),
    grossRevenue: round2(r.gross_revenue || 0)
  }));
}

async function getMonthlyRevenueBreakdown(startEpoch, endExclusiveEpoch) {
  const [rows] = await pool.query(
    `SELECT
       DATE_FORMAT(${IST_CLOSED_EXPR}, '%Y-%m') AS month_key,
       COUNT(*) AS paid_bills,
       COALESCE(SUM(subtotal), 0) AS net_revenue,
       COALESCE(SUM(cgst + sgst), 0) AS total_gst,
       COALESCE(SUM(grand_total), 0) AS gross_revenue
     FROM bills
     WHERE status = 'paid'
       AND closed_at IS NOT NULL
       AND closed_at >= FROM_UNIXTIME(?)
       AND closed_at < FROM_UNIXTIME(?)
     GROUP BY month_key
     ORDER BY month_key ASC`,
    [startEpoch, endExclusiveEpoch]
  );

  return rows.map((r) => ({
    month: r.month_key,
    paidBills: Number(r.paid_bills || 0),
    netRevenue: round2(r.net_revenue || 0),
    totalGst: round2(r.total_gst || 0),
    grossRevenue: round2(r.gross_revenue || 0)
  }));
}

async function closePool() {
  if (pool) {
    await pool.end();
    pool = null;
  }
}

module.exports = {
  CGST_RATE,
  SGST_RATE,
  round2,
  initDb,
  closePool,
  ping,
  getDbStatus,
  withTransaction,
  // customers & tokens
  getCustomerByEmail, getCustomerById, addCustomer, updateCustomerPassword, revokeToken, isTokenRevoked,
  // floors
  getFloors, getFloorById, addFloor, addFloorWithTables, updateFloor, updateFloorWithTables, deleteFloor,
  // tables
  getTables, getTableById, getTableByQrKey, addTable, updateTable, deleteTable,
  getAllTableCategories, getTableCategoryIds, setTableCategories,
  // staff
  getStaff, getActiveStaffByRole, getActiveAdminByUsername, getStaffById, addStaff, updateStaff, updateStaffPassword, deleteStaff,
  getWaiterTables, assignWaiter, removeWaiterAssignment, clearWaiterAssignments, getWaiterTableIds,
  // menu
  getCategories, getCategoryById, addCategory, updateCategory, deleteCategory,
  getMenuItems, getMenuItemById, getMenuItemsByIds, addMenuItem, updateMenuItem, patchMenuItemFields, deleteMenuItem,
  syncMenuItemVariants, syncMenuItemAddons,
  // bills & orders
  getBills, getBillById, getOpenBillForTable, recalcBillTotals, requestBill, closeBill, getBillItems,
  getOrders, getOrderItems, getOrderItemContext, createOrderWithItems, updateOrderItemStatus,
  getKitchenQueue, getReadyItemsForTables, getRecentOrders, getOrderExportRows, getItemStatusCounts,
  // dashboard & revenue analytics
  getAdminDashboardMetrics, getRevenueSummaryForRange, getDailyRevenueBreakdown, getHourlyRevenueBreakdown, getMonthlyRevenueBreakdown,
  // notifications
  getNotifications, getPendingNotificationsForTables, getNotificationById, createNotification, acknowledgeNotification
};
