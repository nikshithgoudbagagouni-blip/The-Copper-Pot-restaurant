# Smart Restaurant Management System — Backend API Documentation

**Base URL:** `http://localhost:5000` (Vite dev proxy forwards `/api`, `/status`, `/uploads`)  
**Authentication:** `Authorization: Bearer <jwt>` (or `X-Table-Token: <table_jwt>` for QR table sessions)  
**Standard Error Format:** `{ "success": false, "error": "<message>", "details"?: [...] }`

---

## 1. Health & Status
| Method | Endpoint | Auth | Description |
|---|---|---|---|
| `GET` | `/status` | Public | Reports Express status and live MySQL, SQLite, and MongoDB connection states. |

## 2. Authentication & User Management (`/api/auth`)
| Method | Endpoint | Auth | Validation / Body | Description |
|---|---|---|---|---|
| `POST` | `/api/auth/register` | Public (Rate-limited) | `{ name, email, phone?, password }` | Registers a `customer` account (`201`). Password requires 8+ chars with upper, lower, digit. |
| `POST` | `/api/auth/login` | Public (Rate-limited) | `{ role: 'admin'\|'waiter'\|'kitchen'\|'customer', username?, email?, password?, pin? }` | Issues signed JWT (`jti` included) for admin, PIN staff, or customer (`200` / `401`). |
| `GET` | `/api/auth/me` | JWT | — | Returns current authenticated user profile. |
| `POST` | `/api/auth/logout` | JWT | — | Revokes token `jti` in MySQL `revoked_tokens` + in-memory store. |
| `PUT` | `/api/auth/change-password` | JWT | `{ currentPassword, newPassword }` | Changes password for authenticated `admin` or `customer`. |

## 3. Floors, Tables & Staff (`/api/floors`, `/api/tables`, `/api/staff`)
| Method | Endpoint | Auth / Role | Description |
|---|---|---|---|
| `GET` | `/api/floors` | `admin`, `waiter`, `kitchen` | Lists all dining floors. |
| `POST` / `PUT` / `DELETE` | `/api/floors`, `/api/floors/:id` | `admin` | Transactional floor creation/resizing and deletion. |
| `GET` | `/api/tables` | `admin`, `waiter`, `kitchen` | Lists tables (`qr_code_key` returned only to `admin`, redacted for other staff). |
| `POST` / `PUT` / `DELETE` | `/api/tables`, `/api/tables/:id` | `admin` | Table CRUD with floor FK validation. |
| `GET` / `PUT` | `/api/table-categories`, `/api/tables/:id/categories` | `admin` | Manage table-scoped category assignments. |
| `GET` / `POST` / `PUT` / `DELETE` | `/api/staff`, `/api/staff/:id` | `admin` | Staff management with async `bcryptjs` hashing & password policy. |
| `POST` | `/api/staff/:id/reset-pin` | `admin` | Resets unique 4-digit PIN for waiter/kitchen staff. |
| `GET` / `POST` | `/api/waiter-tables*` | `admin` | Assign/unassign/clear waiter table mappings. |

## 4. Categories & Menu (`/api/categories`, `/api/menu`)
| Method | Endpoint | Auth / Role | Query / Body | Description |
|---|---|---|---|---|
| `GET` | `/api/categories` | Public | — | Lists all menu categories. |
| `POST` / `PUT` / `DELETE` | `/api/categories*` | `admin` | `{ name }` | Create (`201`), update, or safely delete unused category. |
| `GET` | `/api/menu` | Public / Optional JWT | `?category_id=&is_veg=&available=&search=&sort=&order=&page=&limit=` | Lists menu items (unpublished hidden from non-admins). Returns `{ success, data, pagination }` when paginated. |
| `POST` / `PUT` / `PATCH` / `DELETE` | `/api/menu`, `/api/menu/:id` | `admin` | Dish fields + `variants[]`, `addons[]` | Full/partial menu CRUD with `http`/`https`/`/uploads/` `image_url` validation. |

## 5. Customer Dine-In QR Flow (`/api/customer`)
| Method | Endpoint | Auth | Description |
|---|---|---|---|
| `GET` | `/api/customer/table/:qr_code_key` | QR Key | Resolves active table, floor, waiter, open bill, and issues signed `tableToken` JWT. |
| `GET` | `/api/customer/table/:qr_code_key/menu` | QR Key | Returns table-scoped menu with `?category_id=`, `?is_veg=`, `?search=`, `?sort=`. |
| `GET` | `/api/customer/bill/:id` | `X-Table-Token` or Staff JWT | Protected against IDOR: verifies table ownership or staff/admin authorization. |
| `POST` | `/api/customer/order` | `X-Table-Token` or `qr_code_key` | Server-validated pricing/variants/addons; creates order & updates bill (`201`). |
| `POST` | `/api/customer/call-waiter` | `X-Table-Token` or `qr_code_key` | Sends `call_waiter` alert for active table. |
| `POST` | `/api/customer/request-bill` | `X-Table-Token` or `qr_code_key` | Idempotently marks running bill as `bill_requested`. |
| `GET` | `/api/customer/profile` | JWT (`customer`) | Returns logged-in customer profile. |

## 6. Waiter, Kitchen & Admin Operations
- **Waiter (`/api/waiter/*`, `waiter` role + table ownership):** `GET /dashboard`, `GET /tables/:table_id/bill`, `POST /order`, `POST /request-bill/:table_id`, `POST /serve/:order_item_id`, `POST /acknowledge/:notification_id`.
- **Kitchen (`/api/kitchen/*`, `kitchen` or `admin`):** `GET /orders`, `POST /prepare/:order_item_id`, `POST /complete/:order_item_id`.
- **Admin (`/api/admin/*`, `admin`):** `GET /network-info`, `GET /dashboard` (SQL IST aggregations), `GET /notifications`, `POST /notifications/acknowledge/:id`, `GET /orders`, `GET /bills` (`?status=&payment_method=&search=&sort=&order=&page=&limit=`), `GET /bills/:id`, `POST /bills/:id/close`, `GET /revenue-analytics`, `GET /revenue-analytics/export` (streamed CSV).

## 7. SQLite Learning API (`/api/sqlite`, Module 2)
- `GET /api/sqlite/status` (`admin`)
- `GET/POST/PUT/DELETE /api/sqlite/notes` (`admin`/`kitchen` read/create/update, `admin` delete)
- `GET/POST/PATCH/DELETE /api/sqlite/orders` (`admin`) — demonstrates transactions + `JOIN`s + `ON DELETE CASCADE`.

## 8. File Handling & Buffers (`/api/files`, Module 6 — `admin`)
- `GET /api/files` — Lists `images` and `documents`.
- `POST /api/files/menu-image` — Multer upload (`image` field, max 2 MB, JPEG/PNG/WEBP magic-byte verified).
- `POST /api/files/documents` — Multer upload (`document` field, max 5 MB, TXT/CSV/JSON/PDF magic-byte verified).
- `POST /api/files/documents/create` & `PUT /api/files/documents/:filename` — Async `fs.promises` text file creation & append/overwrite updates.
- `GET /api/files/:category/:filename` & `DELETE /api/files/:category/:filename` — `Buffer` metadata inspection & safe file deletion.
- `POST /api/files/buffer-inspect` — Demonstrates `Buffer.from`, `Buffer.alloc`, hex/base64/UTF-8, and magic signature detection.

## 9. Node.js Streams (`/api/streams`, Module 7 — `admin`)
- `GET /api/streams/orders/export?source=mysql|sqlite` — Streams MySQL or SQLite orders CSV via `RecordArrayReadable` -> `CsvRowTransform` -> `res`.
- `POST /api/streams/orders/import?saveToSqlite=true|false` — Streams CSV file/payload through `Readable` -> `CsvLineParserTransform` -> `OrderEnrichmentDuplex` -> `RecordProcessorWritable`.
- `POST /api/streams/orders/transform` — Transforms JSON records through `OrderEnrichmentDuplex` using `for await (const item of duplex)`.

## 10. MongoDB, Mongoose & Native Driver APIs (`/api/mongo`, Modules 8–10)
- `GET /api/mongo/status` (`admin`)
- `GET/POST/PATCH/DELETE /api/mongo/feedback` (`customer`, `waiter`, `admin` — customers scoped to own feedback; `PATCH`/`DELETE` `admin` only)
- `GET/POST/DELETE /api/mongo/activity-logs` (`admin` — date filtering `fromDate`/`toDate`, module/severity filter, `$regex` search, sorting, pagination)
- `GET/POST/PATCH/DELETE /api/mongo/notifications` (`admin`/`waiter`/`kitchen`)
- `GET/POST/DELETE /api/mongo/audit-events` (`admin` — creates & populates linked `ActivityLog` via `ObjectId` ref)
- **Native MongoDB Driver (`MongoClient` — `/api/mongo/native/*`, `admin` only):**
  - `GET /api/mongo/native/status`
  - `POST /api/mongo/native/events` (`insertOne` or `insertMany` via `{ events: [...] }`)
  - `GET /api/mongo/native/events` (`findMany` with filtering, search, sorting, pagination) & `GET /api/mongo/native/events/:id` (`findOne`)
  - `PATCH /api/mongo/native/events/:id` (`updateOne`) & `PATCH /api/mongo/native/events` (`updateMany`)
  - `DELETE /api/mongo/native/events/:id` (`deleteOne`) & `DELETE /api/mongo/native/events` (`deleteMany`)
