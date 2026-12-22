# Five Guyz Smart Restaurant — Backend

Express.js REST API powering the Five Guyz Smart Restaurant Management System, enhanced to cover all 10 modules of the **Backend Development Fundamentals** syllabus.

## Directory Structure
```text
backend/
├── src/
│   ├── config/          # Environment loading & validation
│   ├── controllers/     # HTTP request/response handlers
│   ├── database/        # MySQL (primary), SQLite (learning), MongoDB (optional)
│   ├── middleware/      # Auth, RBAC, Zod validation, Multer uploads, security, errors
│   ├── models/          # Mongoose schemas & models
│   ├── routes/          # Modular Express routers
│   ├── services/        # Business logic, streams, analytics, auth, Mongo/SQLite
│   ├── tests/           # Jest + Supertest automated suite
│   ├── utils/           # fs.promises/Buffer helpers, Streams, response/pagination
│   ├── validators/      # Zod request schemas
│   ├── app.js           # Express app factory
│   └── server.js        # Startup & graceful shutdown
├── docs/                # Postman collection
├── uploads/             # Uploaded dish images & documents (gitignored)
├── .env.example
└── package.json
```

## Quick Commands
- `npm start` — Start Express server (`src/server.js`)
- `npm run dev` — Start with Node `--watch` auto-reload
- `npm test` — Run Jest + Supertest suite
- `npm run check:db` — Test MySQL connectivity
- `npm run import:menu` — Idempotently import Five Guyz menu catalog
