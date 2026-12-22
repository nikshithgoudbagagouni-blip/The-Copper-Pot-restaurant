// ------------------------------------------------------------------
// Module 2: SQLite Learning & Relational Database Integration
// Uses Node.js built-in node:sqlite (DatabaseSync) as a separate
// learning database alongside MySQL (never alters MySQL prod data).
// Demonstrates: connection, DB/table creation, PKs, FKs, constraints,
// prepared statements, parameterized queries, JOINs, transactions, CRUD.
// ------------------------------------------------------------------
const fs = require('fs');
const path = require('path');
const { DatabaseSync } = require('node:sqlite');

class SqliteRestaurantDb {
  constructor(dbPath = ':memory:') {
    this.dbPath = dbPath;
    this.db = null;
  }

  connect() {
    if (this.db) return this.db;
    if (this.dbPath !== ':memory:') {
      fs.mkdirSync(path.dirname(this.dbPath), { recursive: true });
    }
    this.db = new DatabaseSync(this.dbPath);
    this.db.exec('PRAGMA foreign_keys = ON;');
    this.db.exec('PRAGMA journal_mode = WAL;');
    this.createSchema();
    this.seedInitialData();
    return this.db;
  }

  createSchema() {
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS kitchen_notes (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        station TEXT NOT NULL CHECK (length(station) >= 2),
        dish_name TEXT NOT NULL,
        note TEXT NOT NULL,
        priority TEXT NOT NULL DEFAULT 'normal' CHECK (priority IN ('low', 'normal', 'high')),
        prep_minutes INTEGER NOT NULL DEFAULT 15 CHECK (prep_minutes > 0),
        is_resolved INTEGER NOT NULL DEFAULT 0 CHECK (is_resolved IN (0, 1)),
        created_at TEXT NOT NULL DEFAULT (datetime('now')),
        updated_at TEXT NOT NULL DEFAULT (datetime('now'))
      );

      CREATE TABLE IF NOT EXISTS demo_orders (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        order_code TEXT NOT NULL UNIQUE,
        table_label TEXT NOT NULL,
        customer_name TEXT NOT NULL DEFAULT 'Walk-in Guest',
        status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'completed', 'cancelled')),
        total_amount REAL NOT NULL DEFAULT 0 CHECK (total_amount >= 0),
        created_at TEXT NOT NULL DEFAULT (datetime('now'))
      );

      CREATE TABLE IF NOT EXISTS demo_order_items (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        order_id INTEGER NOT NULL,
        item_name TEXT NOT NULL,
        quantity INTEGER NOT NULL CHECK (quantity > 0),
        unit_price REAL NOT NULL CHECK (unit_price > 0),
        line_total REAL NOT NULL CHECK (line_total > 0),
        FOREIGN KEY (order_id) REFERENCES demo_orders(id) ON DELETE CASCADE
      );

      CREATE INDEX IF NOT EXISTS idx_kitchen_notes_priority ON kitchen_notes(priority, is_resolved);
      CREATE INDEX IF NOT EXISTS idx_demo_order_items_order ON demo_order_items(order_id);
    `);
  }

  seedInitialData() {
    const row = this.db.prepare('SELECT COUNT(*) AS cnt FROM kitchen_notes').get();
    if (row.cnt === 0) {
      const insertNote = this.db.prepare(
        'INSERT INTO kitchen_notes (station, dish_name, note, priority, prep_minutes) VALUES (?, ?, ?, ?, ?)'
      );
      insertNote.run('Mandi Pit', 'Chicken Mandi', 'Keep saffron broth warm for lunch rush', 'high', 25);
      insertNote.run('Tandoor', 'Paneer Tikka', 'Marinate fresh batch at 11:30 AM', 'normal', 20);
    }

    const orderCount = this.db.prepare('SELECT COUNT(*) AS cnt FROM demo_orders').get();
    if (orderCount.cnt === 0) {
      this.createOrderWithItems({
        table_label: 'Demo Table 1',
        customer_name: 'Sample Guest',
        items: [
          { item_name: 'Chicken Mandi (Full)', quantity: 1, unit_price: 499 },
          { item_name: 'Mint Mojito', quantity: 2, unit_price: 99 }
        ]
      });
    }
  }

  runTransaction(fn) {
    this.connect();
    this.db.exec('BEGIN IMMEDIATE');
    try {
      const result = fn(this.db);
      this.db.exec('COMMIT');
      return result;
    } catch (err) {
      try {
        this.db.exec('ROLLBACK');
      } catch {
        // Ignore rollback failure if connection aborted
      }
      throw err;
    }
  }

  // Kitchen Notes CRUD (Prepared Statements + Parameterized Queries)
  listKitchenNotes({ priority, resolved, search } = {}) {
    this.connect();
    const where = [];
    const params = [];
    if (priority) {
      where.push('priority = ?');
      params.push(priority);
    }
    if (resolved !== undefined) {
      where.push('is_resolved = ?');
      params.push(resolved ? 1 : 0);
    }
    if (search) {
      where.push('(LOWER(dish_name) LIKE LOWER(?) OR LOWER(note) LIKE LOWER(?) OR LOWER(station) LIKE LOWER(?))');
      const pattern = `%${search}%`;
      params.push(pattern, pattern, pattern);
    }
    const sql = `SELECT * FROM kitchen_notes ${where.length ? 'WHERE ' + where.join(' AND ') : ''} ORDER BY id DESC`;
    return this.db.prepare(sql).all(...params);
  }

  getKitchenNoteById(id) {
    this.connect();
    return this.db.prepare('SELECT * FROM kitchen_notes WHERE id = ?').get(id) || null;
  }

  createKitchenNote({ station, dish_name, note, priority = 'normal', prep_minutes = 15 }) {
    this.connect();
    const stmt = this.db.prepare(
      'INSERT INTO kitchen_notes (station, dish_name, note, priority, prep_minutes) VALUES (?, ?, ?, ?, ?)'
    );
    const info = stmt.run(station, dish_name, note, priority, prep_minutes);
    return this.getKitchenNoteById(Number(info.lastInsertRowid));
  }

  updateKitchenNote(id, fields) {
    this.connect();
    const existing = this.getKitchenNoteById(id);
    if (!existing) return null;

    const next = {
      station: fields.station ?? existing.station,
      dish_name: fields.dish_name ?? existing.dish_name,
      note: fields.note ?? existing.note,
      priority: fields.priority ?? existing.priority,
      prep_minutes: fields.prep_minutes ?? existing.prep_minutes,
      is_resolved: fields.is_resolved !== undefined ? (fields.is_resolved ? 1 : 0) : existing.is_resolved
    };

    this.db.prepare(
      `UPDATE kitchen_notes
       SET station = ?, dish_name = ?, note = ?, priority = ?, prep_minutes = ?, is_resolved = ?, updated_at = datetime('now')
       WHERE id = ?`
    ).run(next.station, next.dish_name, next.note, next.priority, next.prep_minutes, next.is_resolved, id);

    return this.getKitchenNoteById(id);
  }

  deleteKitchenNote(id) {
    this.connect();
    const info = this.db.prepare('DELETE FROM kitchen_notes WHERE id = ?').run(id);
    return info.changes > 0;
  }

  // Orders & Items CRUD with Transaction + JOINs
  createOrderWithItems({ table_label, customer_name = 'Walk-in Guest', items }) {
    return this.runTransaction((db) => {
      const code = `SQL-${Date.now().toString(36).toUpperCase()}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`;
      const total = Math.round(items.reduce((s, it) => s + Number(it.unit_price) * Number(it.quantity), 0) * 100) / 100;

      const orderRes = db.prepare(
        'INSERT INTO demo_orders (order_code, table_label, customer_name, status, total_amount) VALUES (?, ?, ?, ?, ?)'
      ).run(code, table_label, customer_name, 'open', total);

      const orderId = Number(orderRes.lastInsertRowid);
      const insertItem = db.prepare(
        'INSERT INTO demo_order_items (order_id, item_name, quantity, unit_price, line_total) VALUES (?, ?, ?, ?, ?)'
      );
      for (const it of items) {
        const lineTotal = Math.round(Number(it.unit_price) * Number(it.quantity) * 100) / 100;
        insertItem.run(orderId, it.item_name, it.quantity, it.unit_price, lineTotal);
      }

      return this.getOrderWithItemsById(orderId);
    });
  }

  getOrderWithItemsById(orderId) {
    this.connect();
    const order = this.db.prepare('SELECT * FROM demo_orders WHERE id = ?').get(orderId);
    if (!order) return null;
    const items = this.db.prepare(
      `SELECT oi.id, oi.order_id, oi.item_name, oi.quantity, oi.unit_price, oi.line_total, o.order_code
       FROM demo_order_items oi
       INNER JOIN demo_orders o ON o.id = oi.order_id
       WHERE oi.order_id = ?
       ORDER BY oi.id ASC`
    ).all(orderId);
    return { ...order, items };
  }

  listOrdersJoined({ status } = {}) {
    this.connect();
    const where = status ? 'WHERE o.status = ?' : '';
    const params = status ? [status] : [];
    return this.db.prepare(
      `SELECT o.id, o.order_code, o.table_label, o.customer_name, o.status, o.total_amount, o.created_at,
              COUNT(oi.id) AS line_count,
              COALESCE(SUM(oi.quantity), 0) AS total_quantity
       FROM demo_orders o
       LEFT JOIN demo_order_items oi ON oi.order_id = o.id
       ${where}
       GROUP BY o.id
       ORDER BY o.id DESC`
    ).all(...params);
  }

  updateOrderStatus(orderId, status) {
    this.connect();
    const info = this.db.prepare('UPDATE demo_orders SET status = ? WHERE id = ?').run(status, orderId);
    return info.changes > 0 ? this.getOrderWithItemsById(orderId) : null;
  }

  deleteOrder(orderId) {
    this.connect();
    const info = this.db.prepare('DELETE FROM demo_orders WHERE id = ?').run(orderId);
    return info.changes > 0;
  }

  getStatus() {
    this.connect();
    const tables = this.db.prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' ORDER BY name").all();
    return {
      mode: 'sqlite',
      driver: 'node:sqlite (DatabaseSync)',
      connected: true,
      dbPath: this.dbPath,
      tables: tables.map((t) => t.name)
    };
  }

  close() {
    if (this.db) {
      this.db.close();
      this.db = null;
    }
  }
}

let defaultInstance = null;

function getSqliteDb(dbPath) {
  if (!defaultInstance) {
    const resolved = dbPath || process.env.SQLITE_DB_PATH || path.join(__dirname, 'restaurant_learning.sqlite');
    defaultInstance = new SqliteRestaurantDb(resolved);
    defaultInstance.connect();
  }
  return defaultInstance;
}

module.exports = {
  SqliteRestaurantDb,
  getSqliteDb
};
