# Database Setup Guide (MySQL, SQLite, and MongoDB / Atlas)

This project uses **three database layers** cleanly separated by role:
1. **MySQL (`mysql2/promise`)** — Primary production relational database for floors, tables, staff, customers, menu, orders, bills, and notifications.
2. **SQLite (`node:sqlite` `DatabaseSync`)** — Isolated relational learning database (`kitchen_notes`, `demo_orders`, `demo_order_items`) demonstrating SQLite schema, FKs, constraints, JOINs, prepared statements, and transactions.
3. **MongoDB (`mongoose` + native `mongodb` `MongoClient`)** — Document database for `customer_feedback`, `activity_logs`, `restaurant_notifications`, `audit_events`, and `native_restaurant_events`.

---

## 1. MySQL Server 8.0 Setup on Windows (Primary Database)

> **Current Host Status:** MySQL Server (`MySQL80`) is **not installed** on this machine (`ECONNREFUSED` on `localhost:3306`, no `C:\Program Files\MySQL` directory or `MySQL80` Windows service). Live MySQL runtime tests remain **BLOCKED** until you install and start MySQL Server 8.0.

### Step-by-Step Windows Installation & Database Setup
1. **Download & Install MySQL Community Server 8.0:**
   - Download the official **MySQL Installer for Windows** from https://dev.mysql.com/downloads/installer/
   - Choose **Developer Default** or **Server Only** (MySQL Server 8.0 + MySQL Shell/Command Line Client).
   - During configuration:
     - Keep TCP/IP port **`3306`**.
     - Set a strong `root` password (matching `DB_PASSWORD` / `MYSQL_PASSWORD` in `backend/.env`).
     - Enable **"Configure MySQL Server as a Windows Service"** named **`MySQL80`** (start at system startup).
2. **Verify the `MySQL80` Service is Running:**
   - Open `services.msc`, locate **`MySQL80`**, and confirm status is **Running** (or run `net start MySQL80` in an elevated Administrator Command Prompt).
3. **Create the Database (Automatic or Manual):**
   - **Automatic:** `mysqlDb.initDb()` automatically runs `CREATE DATABASE IF NOT EXISTS \`<DB_NAME>\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci` on server startup.
   - **Manual (optional, via MySQL CLI):**
     ```sql
     CREATE DATABASE IF NOT EXISTS prakriti_restaurant CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
     USE prakriti_restaurant;
     SHOW TABLES;
     ```
4. **Configure `backend/.env` (never commit real passwords):**
   ```env
   MYSQL_HOST=localhost
   MYSQL_PORT=3306
   MYSQL_USER=root
   MYSQL_PASSWORD=your_actual_mysql_password
   MYSQL_DATABASE=prakriti_restaurant
   ```
   *(Legacy `DB_HOST`, `DB_PORT`, `DB_USER`, `DB_PASSWORD`, `DB_NAME` keys already in `backend/.env` are supported automatically.)*
5. **Verify Connection & Non-Destructive Schema Migration (Never Deletes Existing Data):**
   ```bash
   npm run check:db --prefix backend
   npm start --prefix backend
   ```
   - `mysqlDb.initDb()` safely creates missing tables (`customers`, `revoked_tokens`, etc.), applies non-destructive `ALTER TABLE` migrations (`fk_order_items_variant`, `uq_staff_username`, `idx_bills_status_closed_at`), and seeds **only empty tables**—existing data is never overwritten or dropped.
6. *(Optional)* Import the 109-dish Five Guyz menu catalog idempotently:
   ```bash
   npm run import:menu --prefix backend
   ```

---

## 2. SQLite Setup (Module 2 Learning Integration)

- Uses Node.js v24's built-in `node:sqlite` (`DatabaseSync`) — **zero external driver build steps required**.
- Default file path: `backend/src/database/restaurant_learning.sqlite` (override via `SQLITE_DB_PATH` in `.env`, or `:memory:` for tests).
- Automatically initializes schema (`PRAGMA foreign_keys = ON`, `kitchen_notes`, `demo_orders`, `demo_order_items`) and sample records without touching MySQL.

---

## 3. MongoDB Local & MongoDB Atlas Setup (Modules 8–10)

### Option A: Local MongoDB Server (Verified Live on This Machine)
- `MongoDB Server (MongoDB)` is already running on `127.0.0.1:27017` and configured in `backend/.env` via:
  ```env
  MONGODB_URI=mongodb://127.0.0.1:27017/five_guys_logs
  ```
- Verify live Mongoose + Native `MongoClient` tests anytime:
  ```bash
  npm run test:live-mongo --prefix backend
  ```

### Option B: MongoDB Atlas (SRV Connection — Currently `BLOCKED` Without Credentials)
1. Sign in to https://cloud.mongodb.com and create a free **M0 Cluster**.
2. Under **Database Access**, create a database user with **Read and write to any database** permissions (avoid special characters unencoded; URL-encode passwords if needed).
3. Under **Network Access**, add your IP address (or `0.0.0.0/0` for temporary development testing).
4. Click **Connect -> Drivers (Node.js)** and copy the **`mongodb+srv://`** connection string.
5. Set `MONGODB_URI` in `backend/.env`:
   ```env
   MONGODB_URI=mongodb+srv://<username>:<password>@<cluster>.mongodb.net/five_guys_logs?retryWrites=true&w=majority
   ```
6. **How Both Integrations Handle Atlas SRV:**
   - **Mongoose (`backend/src/database/mongoDb.js`):** Passes the SRV URI directly to `mongoose.connect(uri, { serverSelectionTimeoutMS: 5000, connectTimeoutMS: 5000 })`, automatically resolving DNS SRV records and TLS authentication.
   - **Native Driver (`backend/src/database/mongoNativeDb.js`):** Parses the database name from the SRV pathname (`new URL(uri).pathname`), passes the SRV URI to `new MongoClient(uri, ...)`, runs `database.command({ ping: 1 })`, and rejects placeholder URIs safely (`status: "not_configured"`).
7. Verify after configuring Atlas credentials:
   ```bash
   npm start --prefix backend
   # Check GET /status, GET /api/mongo/status, and GET /api/mongo/native/status
   ```
