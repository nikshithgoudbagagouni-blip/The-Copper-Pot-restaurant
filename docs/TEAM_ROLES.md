# Team Roles & Branch Assignments

This document defines the responsibilities, GitHub assignments, and codebase ownership for all five group members working on the **Smart Restaurant Management System**.

> **Note:** GitHub usernames below are placeholders until confirmed by the repository owner and collaborator invitations are accepted.

---

## Member Assignment Matrix

| Member | Role | Assigned Feature Branch | GitHub Username |
|---|---|---|---|
| **Member 1** | Atlas Configuration | `feature/atlas-config` | `<pending-github-username-1>` |
| **Member 2** | Network and DNS | `feature/network-dns` | `<pending-github-username-2>` |
| **Member 3** | Mongoose Integration | `feature/mongoose` | `<pending-github-username-3>` |
| **Member 4** | Native MongoDB Integration | `feature/native-mongodb` | `<pending-github-username-4>` |
| **Member 5** | Testing and Integration | `feature/testing-integration` | `<pending-github-username-5>` |

---

## Detailed Responsibilities & Ownership

### Member 1 — Atlas Configuration (`feature/atlas-config`)
- **Scope:**
  - MongoDB Atlas cluster configuration and database permissions (`five_guys_logs` database access roles).
  - Environment loading, credential hygiene, and `.env.example` documentation (`PORT`, `JWT_SECRET`, `MONGODB_URI`, MySQL/SQLite config).
  - Connection settings and URI normalization helpers.
- **Primary Files:**
  - [`backend/.env.example`](../backend/.env.example)
  - [`backend/src/config/env.js`](../backend/src/config/env.js)
  - [`backend/src/utils/mongoUri.js`](../backend/src/utils/mongoUri.js)
  - [`DATABASE_SETUP_GUIDE.md`](../DATABASE_SETUP_GUIDE.md)

### Member 2 — Network and DNS (`feature/network-dns`)
- **Scope:**
  - MongoDB Atlas Network Access IP allowlist documentation and multi-WAN troubleshooting guidance.
  - DNS SRV (`_mongodb._tcp.*`) and TXT lookup compatibility on Windows/Node (`ensureSrvDnsServers`).
  - TLS handshake diagnostics and network verification procedures.
- **Primary Files:**
  - [`backend/src/utils/mongoUri.js`](../backend/src/utils/mongoUri.js) (DNS SRV helper)
  - [`backend/src/database/mongoDb.js`](../backend/src/database/mongoDb.js) (SRV DNS wiring & sanitized network errors)
  - [`backend/src/database/mongoNativeDb.js`](../backend/src/database/mongoNativeDb.js) (SRV DNS wiring & sanitized network errors)
  - [`DATABASE_SETUP_GUIDE.md`](../DATABASE_SETUP_GUIDE.md)

### Member 3 — Mongoose Integration (`feature/mongoose`)
- **Scope:**
  - Mongoose connection setup, duplicate-connection prevention, and graceful shutdown (`closeMongo`).
  - Schemas and models (`ActivityLog`, `CustomerFeedback`, `RestaurantNotification`, `AuditEvent`).
  - Mongoose CRUD, filtering, case-insensitive search, sorting, and pagination APIs.
- **Primary Files:**
  - [`backend/src/database/mongoDb.js`](../backend/src/database/mongoDb.js)
  - [`backend/src/models/ActivityLog.js`](../backend/src/models/ActivityLog.js)
  - [`backend/src/models/CustomerFeedback.js`](../backend/src/models/CustomerFeedback.js)
  - [`backend/src/models/RestaurantNotification.js`](../backend/src/models/RestaurantNotification.js)
  - [`backend/src/models/AuditEvent.js`](../backend/src/models/AuditEvent.js)
  - [`backend/src/services/mongoService.js`](../backend/src/services/mongoService.js)
  - [`backend/src/controllers/mongoController.js`](../backend/src/controllers/mongoController.js)
  - [`backend/src/routes/mongoRoutes.js`](../backend/src/routes/mongoRoutes.js)

### Member 4 — Native MongoDB Integration (`feature/native-mongodb`)
- **Scope:**
  - Official `mongodb` Node.js driver (`MongoClient`) integration separate from Mongoose.
  - Native CRUD helpers (`insertOne`, `insertMany`, `findOne`, `findMany`, `updateOne`, `updateMany`, `deleteOne`, `deleteMany`).
  - Connection reuse, error sanitization, and shutdown lifecycle (`closeNative`).
- **Primary Files:**
  - [`backend/src/database/mongoNativeDb.js`](../backend/src/database/mongoNativeDb.js)
  - [`backend/src/services/mongoNativeService.js`](../backend/src/services/mongoNativeService.js)
  - [`backend/src/controllers/mongoNativeController.js`](../backend/src/controllers/mongoNativeController.js)
  - [`backend/src/routes/mongoNativeRoutes.js`](../backend/src/routes/mongoNativeRoutes.js)

### Member 5 — Testing and Integration (`feature/testing-integration`)
- **Scope:**
  - Coordinate end-to-end integration across `feature/*` branches before and during PR reviews.
  - Maintain Jest unit/integration tests, live MongoDB Atlas test suite, Postman collection, and Newman runner.
  - Run final verification (`npm test --prefix backend`, `test:live-mongo`, `test:newman`, frontend lint & build) and update verification docs.
- **Primary Files:**
  - [`backend/src/tests/`](../backend/src/tests/) (`mongo.test.js`, `mongoNative.unit.test.js`, `mongo.live.test.js`, `runNewman.js`, and core suites)
  - [`backend/docs/Smart_Restaurant_API.postman_collection.json`](../backend/docs/Smart_Restaurant_API.postman_collection.json)
  - [`TESTING_GUIDE.md`](../TESTING_GUIDE.md)
  - [`BACKEND_IMPLEMENTATION_REPORT.md`](../BACKEND_IMPLEMENTATION_REPORT.md)
