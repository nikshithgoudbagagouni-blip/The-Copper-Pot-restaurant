# Smart Restaurant Management System — Backend Implementation Report

**Project:** Five Guyz – Mandi & Family Restaurant  
**Date:** 2026-12-13  

---

## 1. Summary of Architecture & Integrations

The backend was refactored from a monolithic `routes.js` into a clean layered architecture under `backend/src/`:

- **Config (`backend/src/config/env.js`):** Strict environment loading (`dotenv`) with fail-fast `JWT_SECRET` enforcement (min 16 characters; zero hardcoded fallback).
- **Databases (`backend/src/database/`):**
  - `mysqlDb.js` — Primary relational MySQL pool (`mysql2/promise`), `customers` & `revoked_tokens` tables, safe `fk_order_items_variant` & `uq_staff_username` migrations, transactional floor resizing, and SQL-level IST dashboard aggregations. *(Live MySQL runtime execution is currently **BLOCKED** on this host because MySQL Server / `MySQL80` is not installed.)*
  - `sqliteDb.js` — Dedicated SQLite learning integration (`node:sqlite` `DatabaseSync`) with `kitchen_notes`, `demo_orders`, and `demo_order_items` (`PRAGMA foreign_keys = ON`, `CHECK` constraints, `JOIN`s, prepared statements, transactions).
  - `mongoDb.js` — Mongoose ODM integration (`MONGODB_URI`), configured to connect to local MongoDB (`mongodb://127.0.0.1:27017/five_guys_logs`) or MongoDB Atlas, degrading gracefully (`503`) when unavailable.
  - `mongoNativeDb.js` — Dedicated **Native MongoDB Driver (`mongodb` `MongoClient` v7.9.1)** learning integration kept separate from Mongoose models, demonstrating `MongoClient` connect, DB/collection selection, `insertOne`, `insertMany`, `findOne`, `findMany`, `updateOne`, `updateMany`, `deleteOne`, `deleteMany`, filtering, sorting, error handling, and `close()`.
- **Models (`backend/src/models/`):** 4 Mongoose models (`ActivityLog`, `CustomerFeedback`, `RestaurantNotification`, `AuditEvent`) with validation, indexes, timestamps, and `ObjectId` refs (`.populate()`).
- **Middleware, Validators & Utils (`backend/src/middleware/`, `validators/`, `utils/`):** JWT/RBAC (`auth.js`), `security.js`, Zod `validate.js`, Multer `upload.js`, centralized `errorHandler.js`, pagination/search/sort (`response.js`), async `fs.promises` & `Buffer` inspection (`fileHelper.js`), and real Node.js `Readable`/`Writable`/`Duplex`/`Transform` streams (`streamHelper.js`).
- **Services, Controllers & Modular Routes (`backend/src/services/`, `controllers/`, `routes/`):** 14 modular route files mounted in `src/routes/index.js`, preserving backward-compatible root shims (`backend/server.js`, `db.js`, `security.js`, `revenueAnalytics.js`).

---

## 2. Security Vulnerabilities Fixed & Verified

| # | Vulnerability | Fix Implemented | Verification Evidence |
|---|---|---|---|
| 1 | **IDOR in `GET /api/customer/bill/:id`** | `authorizeBillRead()` enforces matching `X-Table-Token`, assigned waiter JWT, or admin JWT. | Tested in `auth.test.js` (`401`, `403`, `200`). |
| 2 | **Public `GET /api/tables` exposing `qr_code_key`** | Protected with `authenticateToken` + RBAC; `qr_code_key` stripped for non-admin staff; `AdminDashboard.jsx` updated. | Tested in `auth.test.js` (`401`, redacted for waiter, full for admin). |
| 3 | **Unverified `table_id` on customer order/waiter/bill actions** | `verifyCustomerTableCredential()` requires matching `X-Table-Token` or `qr_code_key`; `CustomerMenu.jsx` updated. | Tested in `auth.test.js` (`401` forged, `201` with `tableToken`). |
| 4 | **Hardcoded `JWT_SECRET` fallback** | Removed literal fallback; `env.js` throws fatal startup error if missing or `< 16` chars. | Tested in `security.test.js`. |
| 5 | **Synchronous `bcrypt.*Sync` in async routes** | Replaced with async `bcrypt.hash` / `bcrypt.compare`. | Verified in `auth.test.js` & syntax checks. |
| 6 | **Plaintext PIN login fallback** | Removed `s.pin === candidatePin` fallback; `verifySecret()` enforces `$2` bcrypt hashes only. | Tested in `auth.test.js` (`401` on plaintext PIN). |
| 7 | **Weak password validation** | Enforced 8–72 chars (upper + lower + digit) via `STRONG_PASSWORD_REGEX`. | Tested in `auth.test.js` & `validation.test.js`. |
| 8 | **Unsafe `image_url` protocols** | `isSafeImageUrl` permits `http://`, `https://`, or `/uploads/` without `..`. | Tested in `security.test.js` & `validation.test.js`. |
| 9 | **Missing `.gitignore` for `.env` & uploads** | Added root `.gitignore`, `backend/.gitignore`, and `backend/.env.example`. | Verified via filesystem inspection. |
| 10 | **Token revocation, MIME/magic spoofing, path traversal** | Added `jti` revocation (`/api/auth/logout`), magic-byte `Buffer` validation on Multer uploads, and `fileHelper.resolveSafeUploadPath`. | Tested in `auth.test.js` & `files.test.js`. |

---

## 3. Verification Evidence Summary (Mocked vs. Live)

- **Offline / Unit / Mocked-MySQL Regression Suite (`npm test`):** **9 / 9 suites, 33 / 33 tests passed** (`security.test.js`, `auth.test.js`, `validation.test.js`, `sqlite.test.js`, `files.test.js`, `streams.test.js`, `mongo.test.js`, `mongoNative.unit.test.js`, `api.integration.test.js`). *(SQLite, Multer/fs, Streams, Zod, Security, and Mongoose schema/503 tests executed against real implementations; MySQL DAL calls in route tests were mocked.)*
- **Live MongoDB Integration Suite (`npm run test:live-mongo --prefix backend`):** **3 / 3 live integration tests passed** against real local `MongoDB Server (MongoDB)` on `127.0.0.1:27017` (isolated test DB dropped on teardown), verifying:
  - Native `MongoClient` (`insertOne`, `insertMany`, `findOne`, `findMany`, `updateOne`, `updateMany`, `deleteOne`, `deleteMany`, filter, sort)
  - Live Mongoose persistence for `CustomerFeedback`, `ActivityLog`, `RestaurantNotification`, `AuditEvent`, `.populate()`, `$regex` search, sorting, pagination, `CastError`, and customer IDOR isolation.
- **Newman / Postman Suite (`npm run test:newman --prefix backend`):** **114 / 114 requests passed (`0` failed), 117 / 117 assertions passed (`0` failed)** across all 108 unique endpoints (`backend/docs/Smart_Restaurant_API.postman_collection.json`), saving execution output to `backend/docs/newman-execution-report.json`. *(Executed against live SQLite, live File/Multer, live Streams, live local MongoDB Mongoose + Native `MongoClient`, and a stateful in-memory MySQL DAL shim.)*
- **MongoDB Atlas SRV & Secret Scan:** Atlas SRV URL parsing (`mongodb+srv://`) and placeholder rejection verified; live Atlas SRV cluster connection remains **BLOCKED** without user credentials. Secret scan across source and docs returned `0` exposed secrets.
- **Syntax, Lint & Build:** `76` backend `.js` files passed `node --check`; frontend `oxlint` passed (`0` warnings, `0` errors); `vite build` succeeded (`6.82s`).
- **MySQL Live Verification (`node backend/check_mysql_connection.js`):** **BLOCKED** — `ECONNREFUSED` on `localhost:3306`; MySQL Server is not installed on this host (Windows installation & verification steps documented in `DATABASE_SETUP_GUIDE.md`).
