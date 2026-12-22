# Testing & Verification Guide

## 1. Automated Backend Test Suite (Jest + Supertest)

Run all backend tests from the project root or `backend/`:

```bash
npm test
# or
npm test --prefix backend
```

### Test Configuration
- Runner: **Jest 30** + **Supertest 7** (`backend/jest.config.js`)
- Isolation (`backend/src/tests/setupEnv.js`):
  - Forces `NODE_ENV=test`, isolated temporary `UPLOAD_DIRECTORY`, `:memory:` SQLite DB, and test `JWT_SECRET`.
  - Mocks `mysqlDb` where needed so **zero tests ever touch production MySQL data**.
  - Unsets `MONGODB_URI` to verify graceful offline/unconfigured behavior.

### Test Suites Included
| File | Coverage |
|---|---|
| `backend/src/tests/security.test.js` | `JWT_SECRET` fail-fast check, CORS allowlist, security headers, rate limiting (`429`), XSS `image_url` rejection |
| `backend/src/tests/auth.test.js` | Customer registration (`201`/weak password `400`), Admin/Waiter/Customer login (`200`/`401`), plaintext PIN rejection, JWT expiry, RBAC (`403`), logout revocation (`jti`), IDOR on `GET /api/customer/bill/:id`, `GET /api/tables` redaction, QR credential enforcement on `POST /api/customer/order` |
| `backend/src/tests/validation.test.js` | 404 handler, malformed JSON `400`, Zod validation errors, `/api/menu` & `/api/admin/bills` filtering, search, sorting, pagination |
| `backend/src/tests/sqlite.test.js` | SQLite PKs, FKs (`ON DELETE CASCADE`), `CHECK` constraints, `JOIN` queries, transaction rollback, REST endpoints & RBAC |
| `backend/src/tests/files.test.js` | `fs.promises` create/read/append/delete, `Buffer` inspection, path-traversal blocking, Multer PNG upload, static serving, spoofed `.exe`/`.png` rejection |
| `backend/src/tests/streams.test.js` | `Readable`, `Writable`, `Duplex`, `Transform`, `stream.pipeline`, 2,500-row backpressure, disk file stream, stream error propagation, async iteration, CSV export/import HTTP endpoints |
| `backend/src/tests/mongo.test.js` | Mongoose schema validation, graceful unconfigured `503` handling, RBAC protection |
| `backend/src/tests/mongoNative.unit.test.js` | Native `MongoClient` error handling & RBAC protection (`503`/`401`/`403`) |
| `backend/src/tests/api.integration.test.js` | Kitchen/Waiter/Admin workflows, transactional floors, `PATCH /api/menu/:id`, MongoDB controller CRUD forwarding, `/status` |
| `backend/src/tests/mongo.live.test.js` | **LIVE MongoDB Integration** (`npm run test:live-mongo --prefix backend`): tests real local MongoDB persistence for Mongoose (all 4 collections, populate, `$regex`, sort, pagination, RBAC) AND Native `MongoClient` (`insertOne/Many`, `findOne/Many`, `updateOne/Many`, `deleteOne/Many`) |

---

## 2. Syntax, Dependency & Frontend Verification

```bash
# Run live MongoDB tests (requires local MongoDB or MONGODB_URI)
npm run test:live-mongo --prefix backend
# Check backend JS syntax
node --check backend/src/server.js

# Check MySQL live connection (requires MySQL80 running)
npm run check:db --prefix backend

# Frontend lint & production build
npm run lint --prefix frontend
npm run build --prefix frontend
```

---

## 3. Postman Testing

Import `backend/docs/Smart_Restaurant_API.postman_collection.json` into Postman:
1. Set `baseUrl` = `http://localhost:5000`.
2. Run **Admin Login**, **Waiter PIN Login**, or **Customer Login** and copy the returned `token` into `adminToken` / `waiterToken` / `customerToken`.
3. Run **Resolve Table by QR Key** (`/api/customer/table/gf-1`) and copy `tableToken` into the `tableToken` collection variable to test customer ordering and bill reading.
