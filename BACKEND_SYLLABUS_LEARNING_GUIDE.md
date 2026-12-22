# Backend Development Fundamentals — Syllabus Learning Guide

This guide maps every module of your syllabus directly to working code inside this Smart Restaurant Management System so you can study and explain each concept with concrete, production-style examples.

---

## Module 1: Node.js & Express Fundamentals
- **App vs Server Separation:** `backend/src/app.js` configures the Express app without binding a port (ideal for testing with Supertest), while `backend/src/server.js` validates environment config, connects databases, starts `app.listen()`, and handles `SIGINT`/`SIGTERM` graceful shutdown.
- **Modular Routing:** `backend/src/routes/index.js` mounts 13 focused routers (`authRoutes.js`, `menuRoutes.js`, `order` / `customerRoutes.js`, etc.) instead of one giant file.

## Module 2: SQLite & Relational Database Operations
- **Where to study:** `backend/src/database/sqliteDb.js` and `backend/src/services/sqliteDemoService.js`.
- **Key Takeaways:**
  - `PRAGMA foreign_keys = ON;` enables FK enforcement in SQLite (`demo_order_items.order_id -> demo_orders.id ON DELETE CASCADE`).
  - Table names cannot begin with `sqlite_` (reserved by SQLite internals).
  - Prepared statements (`db.prepare(sql).run(...)` / `.all(...)` / `.get(...)`) prevent SQL injection and improve reuse.
  - Explicit transactions (`BEGIN IMMEDIATE` / `COMMIT` / `ROLLBACK`) keep multi-table order + line-item writes atomic.

## Module 3: REST API Development & Validation
- **Where to study:** `backend/src/validators/schemas.js`, `backend/src/middleware/validate.js`, `backend/src/utils/response.js`, `backend/src/controllers/menuController.js`.
- **Key Takeaways:**
  - HTTP verbs match intent: `GET` (read), `POST` (create -> `201`), `PUT` (full update), `PATCH` (partial update like `PATCH /api/menu/:id`), `DELETE` (remove).
  - Zod validates shapes and types before controller logic runs.
  - `applyListQuery()` + `sendPaginated()` demonstrate filtering, case-insensitive search, allowlisted sorting, and pagination.

## Module 4: Authentication & JWT
- **Where to study:** `backend/src/services/authService.js`, `backend/src/controllers/authController.js`, `backend/src/config/env.js`.
- **Key Takeaways:**
  - Always use async `await bcrypt.hash()` / `await bcrypt.compare()` — never block the Node event loop with `*Sync` methods in request handlers.
  - Never ship a hardcoded fallback `JWT_SECRET`; fail fast at startup if missing.
  - Include a unique `jti` (`crypto.randomUUID()`) in JWTs so `/api/auth/logout` can revoke tokens prior to expiry.

## Module 5: Middleware, Authorization & RBAC
- **Where to study:** `backend/src/middleware/auth.js`, `backend/src/middleware/security.js`, `backend/src/middleware/errorHandler.js`.
- **Key Takeaways:**
  - **Authentication** verifies *who* you are (`authenticateToken`); **Authorization / RBAC** verifies *what* you may access (`requireRole(['admin'])`).
  - **IDOR Prevention:** Never trust sequential numeric IDs (`GET /api/customer/bill/:id`) without checking ownership (`authorizeBillRead` checks `tableToken.table_id === bill.table_id` or assigned waiter/admin).

## Module 6: File Handling, Async Operations & Buffers
- **Where to study:** `backend/src/utils/fileHelper.js`, `backend/src/middleware/upload.js`, `backend/src/controllers/fileController.js`.
- **Key Takeaways:**
  - Use `fs/promises` (`readFile`, `writeFile`, `appendFile`, `unlink`, `stat`, `readdir`) for non-blocking file I/O.
  - Never trust client `Content-Type` or file extensions alone—read the first bytes into a `Buffer` and check magic signatures (`0x89 50 4E 47` for PNG, `0xFF D8 FF` for JPEG, `%PDF` for PDF) while blocking `MZ`/`ELF`/`#!` executables.
  - Always sanitize filenames with `path.basename()` and verify `resolved.startsWith(baseDir + path.sep)` to stop path traversal.

## Module 7: Node.js Streams & Data Processing
- **Where to study:** `backend/src/utils/streamHelper.js`, `backend/src/services/streamService.js`.
- **Key Takeaways:**
  - **Readable** (`RecordArrayReadable`, `fs.createReadStream`): pushes chunks only while downstream accepts (`!this.push(item)` pauses for backpressure).
  - **Transform** (`CsvRowTransform`, `CsvLineParserTransform`): transforms chunks on the fly (`Object -> CSV Buffer` or `Buffer chunks -> parsed Objects`, handling lines split across chunk boundaries).
  - **Duplex** (`OrderEnrichmentDuplex`): simultaneously implements writable (`_write`) and readable (`_read`) sides to validate and enrich streamed records.
  - **Writable** (`RecordProcessorWritable`, Express `res`): consumes streamed records asynchronously.
  - Always connect streams with `stream.pipeline(...)` from `node:stream/promises` so errors and stream closures propagate automatically without memory leaks.

## Modules 8–10: MongoDB, Mongoose & Secure NoSQL APIs
- **Where to study:** `backend/src/database/mongoDb.js`, `backend/src/models/*.js`, `backend/src/services/mongoService.js`, `backend/src/routes/mongoRoutes.js`.
- **Key Takeaways:**
  - Mongoose schemas enforce types, `enum`s, `min`/`max`, `timestamps`, indexes, and `ObjectId` `ref` relationships (`.populate()`).
  - Escape regex input (`escapeRegex`) before constructing `$regex` queries to prevent ReDoS/injection, and allowlist sort fields.
  - Enforce JWT + RBAC middleware on MongoDB routes just like SQL routes (e.g., customers only read their own feedback; only admins view/delete activity logs).
