# Team Roles & Branch Assignments — The Copper Pot Restaurant

This document defines the five-member project division, registration numbers, Backend Development Fundamentals syllabus modules, codebase responsibilities, and Git branches for **The Copper Pot Restaurant** (Smart Restaurant Management System).

> **Note:** GitHub account usernames are not pre-filled here; each member must commit and push using their own GitHub account and personal Git identity so individual contributions appear accurately in GitHub Insights.

---

## Five-Member Allocation Matrix

| Member | Name | Registration No. | Syllabus Modules | Assigned Branch |
|---|---|---|---|---|
| **Member 1** | B. Nikshith Goud | `252U1R8004` | Module 1 & Module 2 | `feature/node-express-sqlite` |
| **Member 2** | K. Lasya Venika | `252U1R8033` | Module 3 & Module 4 | `feature/rest-api-auth` |
| **Member 3** | P. Sai Vidhathri | `252U1R8043` | Module 5 & Module 6 | `feature/middleware-file-handling` |
| **Member 4** | K. Rishitha | `252U1R8040` | Module 7 & Module 8 | `feature/native-mongodb` |
| **Member 5** | B. Uday Sai Sriman | `252U1R8005` | Module 9 & Module 10 | `feature/testing-integration` |

---

## Detailed Module & Responsibility Breakdown

### Member 1 — B. Nikshith Goud (`252U1R8004`)
- **Branch:** `feature/node-express-sqlite`
- **Modules Covered:**
  - Module 1: Node.js and Express.js Fundamentals
  - Module 2: SQLite and Relational Database Operations
- **Responsibilities:**
  - Express backend setup, server bootstrap, environment configuration, and modular routing.
  - SQLite integration, relational database tables, primary/foreign keys, SQL queries, JOINs, transactions, and CRUD operations.
- **Primary Files:**
  - [`backend/server.js`](../backend/server.js), [`backend/src/server.js`](../backend/src/server.js), [`backend/src/app.js`](../backend/src/app.js), [`backend/src/config/env.js`](../backend/src/config/env.js)
  - [`backend/src/database/sqliteDb.js`](../backend/src/database/sqliteDb.js), [`backend/src/services/sqliteDemoService.js`](../backend/src/services/sqliteDemoService.js), [`backend/src/controllers/sqliteController.js`](../backend/src/controllers/sqliteController.js), [`backend/src/routes/sqliteRoutes.js`](../backend/src/routes/sqliteRoutes.js)

### Member 2 — K. Lasya Venika (`252U1R8033`)
- **Branch:** `feature/rest-api-auth`
- **Modules Covered:**
  - Module 3: RESTful API Development and Validation
  - Module 4: Authentication and User Management
- **Responsibilities:**
  - RESTful API design, pagination/filtering/sorting/search, response formatting, and Zod request validation.
  - User registration, login, JWT generation & verification, token revocation, and bcrypt password/PIN hashing.
- **Primary Files:**
  - [`backend/src/validators/schemas.js`](../backend/src/validators/schemas.js), [`backend/src/middleware/validate.js`](../backend/src/middleware/validate.js), [`backend/src/utils/response.js`](../backend/src/utils/response.js)
  - [`backend/src/services/authService.js`](../backend/src/services/authService.js), [`backend/src/controllers/authController.js`](../backend/src/controllers/authController.js), [`backend/src/routes/authRoutes.js`](../backend/src/routes/authRoutes.js)

### Member 3 — P. Sai Vidhathri (`252U1R8043`)
- **Branch:** `feature/middleware-file-handling`
- **Modules Covered:**
  - Module 5: Middleware, Authorization and Error Handling
  - Module 6: File Handling and Asynchronous Operations
- **Responsibilities:**
  - Custom middleware, Role-Based Access Control (RBAC), protected admin/staff/customer routes, security headers, rate limiting, and centralized async error handling.
  - Node.js `fs.promises` file operations, Buffer inspection, Multer uploads, MIME/signature validation, and safe file deletion.
- **Primary Files:**
  - [`backend/src/middleware/auth.js`](../backend/src/middleware/auth.js), [`backend/src/middleware/security.js`](../backend/src/middleware/security.js), [`backend/src/middleware/errorHandler.js`](../backend/src/middleware/errorHandler.js)
  - [`backend/src/middleware/upload.js`](../backend/src/middleware/upload.js), [`backend/src/utils/fileHelper.js`](../backend/src/utils/fileHelper.js), [`backend/src/controllers/fileController.js`](../backend/src/controllers/fileController.js), [`backend/src/routes/fileRoutes.js`](../backend/src/routes/fileRoutes.js)

### Member 4 — K. Rishitha (`252U1R8040`)
- **Branch:** `feature/native-mongodb`
- **Modules Covered:**
  - Module 7: Streams and Data Processing
  - Module 8: MongoDB and Node.js Integration
- **Responsibilities:**
  - Node.js Readable, Writable, Duplex, and Transform streams, `stream.pipeline`, CSV export/import streaming, and backpressure handling.
  - MongoDB Atlas SRV configuration, DNS SRV helper, Mongoose ODM integration & schemas/models, and native `MongoClient` driver connection & error handling.
- **Primary Files:**
  - [`backend/src/utils/streamHelper.js`](../backend/src/utils/streamHelper.js), [`backend/src/services/streamService.js`](../backend/src/services/streamService.js), [`backend/src/controllers/streamController.js`](../backend/src/controllers/streamController.js), [`backend/src/routes/streamRoutes.js`](../backend/src/routes/streamRoutes.js)
  - [`backend/src/utils/mongoUri.js`](../backend/src/utils/mongoUri.js), [`backend/src/database/mongoDb.js`](../backend/src/database/mongoDb.js), [`backend/src/database/mongoNativeDb.js`](../backend/src/database/mongoNativeDb.js), [`backend/src/models/`](../backend/src/models/)

### Member 5 — B. Uday Sai Sriman (`252U1R8005`)
- **Branch:** `feature/testing-integration`
- **Modules Covered:**
  - Module 9: MongoDB CRUD APIs and Query Operations
  - Module 10: Secure MongoDB APIs and Backend Integration
- **Responsibilities:**
  - MongoDB CRUD APIs (Mongoose and native `MongoClient`), filtering, sorting, case-insensitive search, and pagination.
  - JWT + RBAC protection on MongoDB endpoints, Jest unit/integration tests, live Atlas verification, Postman collection & Newman automation, and final cross-branch PR integration.
- **Primary Files:**
  - [`backend/src/services/mongoService.js`](../backend/src/services/mongoService.js), [`backend/src/controllers/mongoController.js`](../backend/src/controllers/mongoController.js), [`backend/src/routes/mongoRoutes.js`](../backend/src/routes/mongoRoutes.js)
  - [`backend/src/services/mongoNativeService.js`](../backend/src/services/mongoNativeService.js), [`backend/src/controllers/mongoNativeController.js`](../backend/src/controllers/mongoNativeController.js), [`backend/src/routes/mongoNativeRoutes.js`](../backend/src/routes/mongoNativeRoutes.js)
  - [`backend/src/tests/`](../backend/src/tests/), [`backend/docs/Smart_Restaurant_API.postman_collection.json`](../backend/docs/Smart_Restaurant_API.postman_collection.json), [`TESTING_GUIDE.md`](../TESTING_GUIDE.md)
