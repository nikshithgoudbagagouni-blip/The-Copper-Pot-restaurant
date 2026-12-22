const fs = require('fs');
const path = require('path');

function testScript(lines) {
  return [{ listen: 'test', script: { type: 'text/javascript', exec: lines } }];
}

function req(name, method, urlPath, { tokenVar = null, header = [], body = undefined, formdata = undefined, tests = ['pm.response.to.be.success;'] } = {}) {
  const headers = [...header];
  if (tokenVar) {
    headers.push({ key: 'Authorization', value: `Bearer {{${tokenVar}}}` });
  }
  const requestObj = {
    method,
    header: headers,
    url: `{{baseUrl}}${urlPath}`
  };
  if (body !== undefined) {
    headers.push({ key: 'Content-Type', value: 'application/json' });
    requestObj.body = { mode: 'raw', raw: JSON.stringify(body, null, 2) };
  } else if (formdata !== undefined) {
    requestObj.body = { mode: 'formdata', formdata };
  }
  return {
    name,
    event: testScript(tests),
    request: requestObj
  };
}

const collection = {
  info: {
    name: 'Smart Restaurant Management System (The Copper Pot Restaurant) - Complete Backend API',
    description: 'Comprehensive Postman collection covering all 108 backend endpoints across Health, Auth & JWT RBAC, Floors, Tables, Staff, Menu, Customer QR, Waiter, Kitchen, Admin Analytics, SQLite, File Handling & Buffers, Streams, Mongoose, and Native MongoClient.',
    schema: 'https://schema.getpostman.com/json/collection/v2.1.0/collection.json'
  },
  variable: [
    { key: 'baseUrl', value: 'http://127.0.0.1:5000' },
    { key: 'adminToken', value: '' },
    { key: 'waiterToken', value: '' },
    { key: 'kitchenToken', value: '' },
    { key: 'customerToken', value: '' },
    { key: 'logoutTestToken', value: '' },
    { key: 'tableToken', value: '' },
    { key: 'floorId', value: '' },
    { key: 'tableId', value: '' },
    { key: 'staffId', value: '' },
    { key: 'catId', value: '' },
    { key: 'menuId', value: '' },
    { key: 'billId', value: '' },
    { key: 'orderItemId', value: '' },
    { key: 'notifId', value: '' },
    { key: 'sqliteNoteId', value: '' },
    { key: 'sqliteOrderId', value: '' },
    { key: 'uploadedImageName', value: '' },
    { key: 'uploadedDocName', value: '' },
    { key: 'mongoFeedbackId', value: '' },
    { key: 'mongoLogId', value: '' },
    { key: 'mongoNotifId', value: '' },
    { key: 'mongoAuditId', value: '' },
    { key: 'nativeEventId', value: '' }
  ],
  item: [
    {
      name: '0. Health & Status',
      item: [
        req('GET /status', 'GET', '/status', {
          tests: [
            'pm.test("Status 200", () => pm.response.to.have.status(200));',
            'const d = pm.response.json(); pm.test("Reports all databases", () => { pm.expect(d.databases.mysql.connected).to.be.true; pm.expect(d.databases.sqlite.connected).to.be.true; });'
          ]
        })
      ]
    },
    {
      name: '1. Authentication & JWT (Module 4)',
      item: [
        req('POST /api/auth/register (Customer)', 'POST', '/api/auth/register', {
          body: { name: 'Asha Reddy', email: 'asha.newman@example.com', phone: '+919876543210', password: 'GuestPass123' },
          tests: [
            'pm.test("Status 201", () => pm.response.to.have.status(201));',
            'const d = pm.response.json(); pm.collectionVariables.set("customerToken", d.token);'
          ]
        }),
        req('POST /api/auth/login (Admin)', 'POST', '/api/auth/login', {
          body: { role: 'admin', username: 'admin', password: 'AdminUser123' },
          tests: [
            'pm.test("Status 200", () => pm.response.to.have.status(200));',
            'pm.collectionVariables.set("adminToken", pm.response.json().token);'
          ]
        }),
        req('POST /api/auth/login (Waiter PIN)', 'POST', '/api/auth/login', {
          body: { role: 'waiter', pin: '1111' },
          tests: [
            'pm.test("Status 200", () => pm.response.to.have.status(200));',
            'pm.collectionVariables.set("waiterToken", pm.response.json().token);'
          ]
        }),
        req('POST /api/auth/login (Kitchen PIN)', 'POST', '/api/auth/login', {
          body: { role: 'kitchen', pin: '5555' },
          tests: [
            'pm.test("Status 200", () => pm.response.to.have.status(200));',
            'pm.collectionVariables.set("kitchenToken", pm.response.json().token);'
          ]
        }),
        req('POST /api/auth/login (Customer)', 'POST', '/api/auth/login', {
          body: { role: 'customer', email: 'asha.newman@example.com', password: 'GuestPass123' },
          tests: [
            'pm.test("Status 200", () => pm.response.to.have.status(200));',
            'pm.collectionVariables.set("logoutTestToken", pm.response.json().token);'
          ]
        }),
        req('GET /api/auth/me', 'GET', '/api/auth/me', {
          tokenVar: 'adminToken',
          tests: ['pm.test("Status 200", () => pm.response.to.have.status(200));']
        }),
        req('PUT /api/auth/change-password (Customer)', 'PUT', '/api/auth/change-password', {
          tokenVar: 'customerToken',
          body: { currentPassword: 'GuestPass123', newPassword: 'GuestPass456' },
          tests: ['pm.test("Status 200", () => pm.response.to.have.status(200));']
        }),
        req('POST /api/auth/logout (Revoke logoutTestToken)', 'POST', '/api/auth/logout', {
          tokenVar: 'logoutTestToken',
          tests: ['pm.test("Status 200", () => pm.response.to.have.status(200));']
        })
      ]
    },
    {
      name: '2. Floors & Tables Management',
      item: [
        req('GET /api/floors', 'GET', '/api/floors', { tokenVar: 'adminToken', tests: ['pm.test("Status 200", () => pm.response.to.have.status(200));'] }),
        req('POST /api/floors', 'POST', '/api/floors', {
          tokenVar: 'adminToken',
          body: { name: 'Garden Patio', table_count: 1 },
          tests: ['pm.test("Status 201", () => pm.response.to.have.status(201)); pm.collectionVariables.set("floorId", pm.response.json().id);']
        }),
        req('PUT /api/floors/:id', 'PUT', '/api/floors/{{floorId}}', {
          tokenVar: 'adminToken',
          body: { name: 'Garden Patio VIP', status: 'active' },
          tests: ['pm.test("Status 200", () => pm.response.to.have.status(200));']
        }),
        req('GET /api/tables', 'GET', '/api/tables', { tokenVar: 'adminToken', tests: ['pm.test("Status 200", () => pm.response.to.have.status(200));'] }),
        req('POST /api/tables', 'POST', '/api/tables', {
          tokenVar: 'adminToken',
          body: { floor_id: 1, table_number: '99', name: 'Patio Table 99' },
          tests: ['pm.test("Status 201", () => pm.response.to.have.status(201)); pm.collectionVariables.set("tableId", pm.response.json().id);']
        }),
        req('PUT /api/tables/:id', 'PUT', '/api/tables/{{tableId}}', {
          tokenVar: 'adminToken',
          body: { floor_id: 1, table_number: '99', name: 'Patio Table 99A', status: 'active' },
          tests: ['pm.test("Status 200", () => pm.response.to.have.status(200));']
        }),
        req('GET /api/table-categories', 'GET', '/api/table-categories', { tokenVar: 'adminToken', tests: ['pm.test("Status 200", () => pm.response.to.have.status(200));'] }),
        req('PUT /api/tables/:id/categories', 'PUT', '/api/tables/{{tableId}}/categories', {
          tokenVar: 'adminToken',
          body: { category_ids: [1] },
          tests: ['pm.test("Status 200", () => pm.response.to.have.status(200));']
        }),
        req('GET /api/tables/:id/categories', 'GET', '/api/tables/{{tableId}}/categories', {
          tokenVar: 'adminToken',
          tests: ['pm.test("Status 200", () => pm.response.to.have.status(200));']
        }),
        req('DELETE /api/tables/:id', 'DELETE', '/api/tables/{{tableId}}', { tokenVar: 'adminToken', tests: ['pm.test("Status 200", () => pm.response.to.have.status(200));'] }),
        req('DELETE /api/floors/:id', 'DELETE', '/api/floors/{{floorId}}', { tokenVar: 'adminToken', tests: ['pm.test("Status 200", () => pm.response.to.have.status(200));'] })
      ]
    },
    {
      name: '3. Staff & Waiter Table Assignments',
      item: [
        req('GET /api/staff', 'GET', '/api/staff', { tokenVar: 'adminToken', tests: ['pm.test("Status 200", () => pm.response.to.have.status(200));'] }),
        req('POST /api/staff (Waiter)', 'POST', '/api/staff', {
          tokenVar: 'adminToken',
          body: { name: 'Temp Waiter', role: 'waiter', pin: '4444' },
          tests: ['pm.test("Status 201", () => pm.response.to.have.status(201)); pm.collectionVariables.set("staffId", pm.response.json().id);']
        }),
        req('PUT /api/staff/:id', 'PUT', '/api/staff/{{staffId}}', {
          tokenVar: 'adminToken',
          body: { name: 'Temp Waiter Updated', status: 'active' },
          tests: ['pm.test("Status 200", () => pm.response.to.have.status(200));']
        }),
        req('POST /api/staff/:id/reset-pin', 'POST', '/api/staff/{{staffId}}/reset-pin', {
          tokenVar: 'adminToken',
          body: { pin: '6666' },
          tests: ['pm.test("Status 200", () => pm.response.to.have.status(200));']
        }),
        req('GET /api/waiter-tables', 'GET', '/api/waiter-tables', { tokenVar: 'adminToken', tests: ['pm.test("Status 200", () => pm.response.to.have.status(200));'] }),
        req('POST /api/waiter-tables/assign', 'POST', '/api/waiter-tables/assign', {
          tokenVar: 'adminToken',
          body: { waiter_id: 2, table_id: 2 },
          tests: ['pm.test("Status 200", () => pm.response.to.have.status(200));']
        }),
        req('POST /api/waiter-tables/unassign', 'POST', '/api/waiter-tables/unassign', {
          tokenVar: 'adminToken',
          body: { waiter_id: 2, table_id: 2 },
          tests: ['pm.test("Status 200", () => pm.response.to.have.status(200));']
        }),
        req('POST /api/waiter-tables/clear', 'POST', '/api/waiter-tables/clear', {
          tokenVar: 'adminToken',
          body: { waiter_id: 999 },
          tests: ['pm.test("Status 200", () => pm.response.to.have.status(200));']
        }),
        req('DELETE /api/staff/:id', 'DELETE', '/api/staff/{{staffId}}', { tokenVar: 'adminToken', tests: ['pm.test("Status 200", () => pm.response.to.have.status(200));'] })
      ]
    },
    {
      name: '4. Categories & Menu Management',
      item: [
        req('GET /api/categories', 'GET', '/api/categories', { tests: ['pm.test("Status 200", () => pm.response.to.have.status(200));'] }),
        req('POST /api/categories', 'POST', '/api/categories', {
          tokenVar: 'adminToken',
          body: { name: 'Newman Specials' },
          tests: ['pm.test("Status 201", () => pm.response.to.have.status(201)); pm.collectionVariables.set("catId", pm.response.json().id);']
        }),
        req('PUT /api/categories/:id', 'PUT', '/api/categories/{{catId}}', {
          tokenVar: 'adminToken',
          body: { name: 'Newman Specials Updated' },
          tests: ['pm.test("Status 200", () => pm.response.to.have.status(200));']
        }),
        req('GET /api/menu (Filter, Search, Sort, Pagination)', 'GET', '/api/menu?search=mandi&is_veg=false&sort=price&order=asc&page=1&limit=10', {
          tests: ['pm.test("Status 200", () => pm.response.to.have.status(200)); pm.test("Paginated", () => pm.expect(pm.response.json().pagination).to.be.an("object"));']
        }),
        req('POST /api/menu', 'POST', '/api/menu', {
          tokenVar: 'adminToken',
          body: { name: 'Special Zafrani Mandi', description: 'Aromatic saffron rice', category_id: 1, is_veg: false, is_available: true, variants: [{ label: 'Single', price: 289 }] },
          tests: ['pm.test("Status 201", () => pm.response.to.have.status(201)); pm.collectionVariables.set("menuId", pm.response.json().id);']
        }),
        req('PUT /api/menu/:id', 'PUT', '/api/menu/{{menuId}}', {
          tokenVar: 'adminToken',
          body: { name: 'Special Zafrani Mandi Royal', price: 319, is_veg: false, is_available: true },
          tests: ['pm.test("Status 200", () => pm.response.to.have.status(200));']
        }),
        req('PATCH /api/menu/:id', 'PATCH', '/api/menu/{{menuId}}', {
          tokenVar: 'adminToken',
          body: { is_available: false },
          tests: ['pm.test("Status 200", () => pm.response.to.have.status(200));']
        }),
        req('DELETE /api/menu/:id', 'DELETE', '/api/menu/{{menuId}}', { tokenVar: 'adminToken', tests: ['pm.test("Status 200", () => pm.response.to.have.status(200));'] }),
        req('DELETE /api/categories/:id', 'DELETE', '/api/categories/{{catId}}', { tokenVar: 'adminToken', tests: ['pm.test("Status 200", () => pm.response.to.have.status(200));'] })
      ]
    },
    {
      name: '5. Customer Dine-In QR, Waiter & Kitchen Flow',
      item: [
        req('GET /api/customer/profile', 'GET', '/api/customer/profile', { tokenVar: 'customerToken', tests: ['pm.test("Status 200", () => pm.response.to.have.status(200));'] }),
        req('GET /api/customer/table/:qr_code_key', 'GET', '/api/customer/table/gf-1', {
          tests: ['pm.test("Status 200", () => pm.response.to.have.status(200)); pm.collectionVariables.set("tableToken", pm.response.json().tableToken);']
        }),
        req('GET /api/customer/table/:qr_code_key/menu', 'GET', '/api/customer/table/gf-1/menu', {
          tests: ['pm.test("Status 200", () => pm.response.to.have.status(200));']
        }),
        req('POST /api/customer/order', 'POST', '/api/customer/order', {
          header: [{ key: 'X-Table-Token', value: '{{tableToken}}' }],
          body: { table_id: 1, qr_code_key: 'gf-1', items: [{ menu_item_id: 1, quantity: 1 }] },
          tests: ['pm.test("Status 201", () => pm.response.to.have.status(201)); pm.collectionVariables.set("billId", pm.response.json().bill_id);']
        }),
        req('GET /api/customer/bill/:id (X-Table-Token)', 'GET', '/api/customer/bill/{{billId}}', {
          header: [{ key: 'X-Table-Token', value: '{{tableToken}}' }],
          tests: ['pm.test("Status 200", () => pm.response.to.have.status(200));']
        }),
        req('POST /api/customer/call-waiter', 'POST', '/api/customer/call-waiter', {
          header: [{ key: 'X-Table-Token', value: '{{tableToken}}' }],
          body: { table_id: 1, qr_code_key: 'gf-1' },
          tests: ['pm.test("Status 201", () => pm.response.to.have.status(201)); pm.collectionVariables.set("notifId", pm.response.json().notification.id);']
        }),
        req('POST /api/customer/request-bill', 'POST', '/api/customer/request-bill', {
          header: [{ key: 'X-Table-Token', value: '{{tableToken}}' }],
          body: { table_id: 1, qr_code_key: 'gf-1' },
          tests: ['pm.test("Status 200", () => pm.response.to.have.status(200));']
        }),
        req('GET /api/kitchen/orders', 'GET', '/api/kitchen/orders', {
          tokenVar: 'kitchenToken',
          tests: [
            'pm.test("Status 200", () => pm.response.to.have.status(200));',
            'const arr = pm.response.json(); pm.collectionVariables.set("orderItemId", arr[0].id);'
          ]
        }),
        req('POST /api/kitchen/prepare/:order_item_id', 'POST', '/api/kitchen/prepare/{{orderItemId}}', {
          tokenVar: 'kitchenToken',
          tests: ['pm.test("Status 200", () => pm.response.to.have.status(200));']
        }),
        req('POST /api/kitchen/complete/:order_item_id', 'POST', '/api/kitchen/complete/{{orderItemId}}', {
          tokenVar: 'kitchenToken',
          tests: ['pm.test("Status 200", () => pm.response.to.have.status(200));']
        }),
        req('GET /api/waiter/dashboard', 'GET', '/api/waiter/dashboard', { tokenVar: 'waiterToken', tests: ['pm.test("Status 200", () => pm.response.to.have.status(200));'] }),
        req('GET /api/waiter/tables/:table_id/bill', 'GET', '/api/waiter/tables/1/bill', { tokenVar: 'waiterToken', tests: ['pm.test("Status 200", () => pm.response.to.have.status(200));'] }),
        req('POST /api/waiter/order', 'POST', '/api/waiter/order', {
          tokenVar: 'waiterToken',
          body: { table_id: 1, items: [{ menu_item_id: 1, quantity: 1 }] },
          tests: ['pm.test("Status 201", () => pm.response.to.have.status(201));']
        }),
        req('POST /api/waiter/request-bill/:table_id', 'POST', '/api/waiter/request-bill/1', { tokenVar: 'waiterToken', tests: ['pm.test("Status 200", () => pm.response.to.have.status(200));'] }),
        req('POST /api/waiter/serve/:order_item_id', 'POST', '/api/waiter/serve/{{orderItemId}}', { tokenVar: 'waiterToken', tests: ['pm.test("Status 200", () => pm.response.to.have.status(200));'] }),
        req('POST /api/waiter/acknowledge/:notification_id', 'POST', '/api/waiter/acknowledge/{{notifId}}', { tokenVar: 'waiterToken', tests: ['pm.test("Status 200", () => pm.response.to.have.status(200));'] })
      ]
    },
    {
      name: '6. Admin Dashboard, Bills & Revenue Analytics',
      item: [
        req('GET /api/admin/network-info', 'GET', '/api/admin/network-info', { tokenVar: 'adminToken', tests: ['pm.test("Status 200", () => pm.response.to.have.status(200));'] }),
        req('GET /api/admin/dashboard', 'GET', '/api/admin/dashboard', { tokenVar: 'adminToken', tests: ['pm.test("Status 200", () => pm.response.to.have.status(200));'] }),
        req('GET /api/admin/notifications', 'GET', '/api/admin/notifications', { tokenVar: 'adminToken', tests: ['pm.test("Status 200", () => pm.response.to.have.status(200));'] }),
        req('POST /api/admin/notifications/acknowledge/:id', 'POST', '/api/admin/notifications/acknowledge/{{notifId}}', { tokenVar: 'adminToken', tests: ['pm.test("Status 200", () => pm.response.to.have.status(200));'] }),
        req('GET /api/admin/orders', 'GET', '/api/admin/orders?filter=all&limit=20', { tokenVar: 'adminToken', tests: ['pm.test("Status 200", () => pm.response.to.have.status(200));'] }),
        req('GET /api/admin/bills', 'GET', '/api/admin/bills?page=1&limit=10', { tokenVar: 'adminToken', tests: ['pm.test("Status 200", () => pm.response.to.have.status(200));'] }),
        req('GET /api/admin/bills/:id', 'GET', '/api/admin/bills/{{billId}}', { tokenVar: 'adminToken', tests: ['pm.test("Status 200", () => pm.response.to.have.status(200));'] }),
        req('POST /api/admin/bills/:id/close', 'POST', '/api/admin/bills/{{billId}}/close', {
          tokenVar: 'adminToken',
          body: { payment_method: 'upi' },
          tests: ['pm.test("Status 200", () => pm.response.to.have.status(200));']
        }),
        req('GET /api/admin/revenue-analytics', 'GET', '/api/admin/revenue-analytics?period=daily', { tokenVar: 'adminToken', tests: ['pm.test("Status 200", () => pm.response.to.have.status(200));'] }),
        req('GET /api/admin/revenue-analytics/export', 'GET', '/api/admin/revenue-analytics/export?period=daily', {
          tokenVar: 'adminToken',
          tests: ['pm.test("CSV Export 200", () => pm.response.to.have.status(200));']
        })
      ]
    },
    {
      name: '7. SQLite Learning Database (Module 2 - Live)',
      item: [
        req('GET /api/sqlite/status', 'GET', '/api/sqlite/status', { tokenVar: 'adminToken', tests: ['pm.test("Status 200", () => pm.response.to.have.status(200));'] }),
        req('POST /api/sqlite/notes', 'POST', '/api/sqlite/notes', {
          tokenVar: 'adminToken',
          body: { station: 'Mandi Pit', dish_name: 'Mutton Mandi', note: 'Slow cook batch', priority: 'high', prep_minutes: 45 },
          tests: ['pm.test("Status 201", () => pm.response.to.have.status(201)); pm.collectionVariables.set("sqliteNoteId", pm.response.json().data.id);']
        }),
        req('GET /api/sqlite/notes', 'GET', '/api/sqlite/notes?priority=high&search=mandi', { tokenVar: 'adminToken', tests: ['pm.test("Status 200", () => pm.response.to.have.status(200));'] }),
        req('GET /api/sqlite/notes/:id', 'GET', '/api/sqlite/notes/{{sqliteNoteId}}', { tokenVar: 'adminToken', tests: ['pm.test("Status 200", () => pm.response.to.have.status(200));'] }),
        req('PUT /api/sqlite/notes/:id', 'PUT', '/api/sqlite/notes/{{sqliteNoteId}}', {
          tokenVar: 'adminToken',
          body: { is_resolved: true },
          tests: ['pm.test("Status 200", () => pm.response.to.have.status(200));']
        }),
        req('DELETE /api/sqlite/notes/:id', 'DELETE', '/api/sqlite/notes/{{sqliteNoteId}}', { tokenVar: 'adminToken', tests: ['pm.test("Status 200", () => pm.response.to.have.status(200));'] }),
        req('POST /api/sqlite/orders', 'POST', '/api/sqlite/orders', {
          tokenVar: 'adminToken',
          body: { table_label: 'Table 3', customer_name: 'Walk-in', items: [{ item_name: 'Chicken Mandi', quantity: 2, unit_price: 320 }] },
          tests: ['pm.test("Status 201", () => pm.response.to.have.status(201)); pm.collectionVariables.set("sqliteOrderId", pm.response.json().data.id);']
        }),
        req('GET /api/sqlite/orders', 'GET', '/api/sqlite/orders', { tokenVar: 'adminToken', tests: ['pm.test("Status 200", () => pm.response.to.have.status(200));'] }),
        req('GET /api/sqlite/orders/:id', 'GET', '/api/sqlite/orders/{{sqliteOrderId}}', { tokenVar: 'adminToken', tests: ['pm.test("Status 200", () => pm.response.to.have.status(200));'] }),
        req('PATCH /api/sqlite/orders/:id/status', 'PATCH', '/api/sqlite/orders/{{sqliteOrderId}}/status', {
          tokenVar: 'adminToken',
          body: { status: 'completed' },
          tests: ['pm.test("Status 200", () => pm.response.to.have.status(200));']
        }),
        req('DELETE /api/sqlite/orders/:id', 'DELETE', '/api/sqlite/orders/{{sqliteOrderId}}', { tokenVar: 'adminToken', tests: ['pm.test("Status 200", () => pm.response.to.have.status(200));'] })
      ]
    },
    {
      name: '8. File Handling, Buffers & Multer (Module 6 - Live)',
      item: [
        req('POST /api/files/menu-image (Multer PNG)', 'POST', '/api/files/menu-image', {
          tokenVar: 'adminToken',
          formdata: [{ key: 'image', type: 'file', src: 'backend/src/tests/fixtures/sample-dish.png' }],
          tests: ['pm.test("Status 201", () => pm.response.to.have.status(201)); pm.collectionVariables.set("uploadedImageName", pm.response.json().file.filename);']
        }),
        req('POST /api/files/documents (Multer TXT)', 'POST', '/api/files/documents', {
          tokenVar: 'adminToken',
          formdata: [{ key: 'document', type: 'file', src: 'backend/src/tests/fixtures/sample-doc.txt' }],
          tests: ['pm.test("Status 201", () => pm.response.to.have.status(201)); pm.collectionVariables.set("uploadedDocName", pm.response.json().file.filename);']
        }),
        req('POST /api/files/documents/create', 'POST', '/api/files/documents/create', {
          tokenVar: 'adminToken',
          body: { filename: 'newman-checklist.txt', content: 'Prep Mandi Pit.' },
          tests: ['pm.test("Status 201", () => pm.response.to.have.status(201));']
        }),
        req('PUT /api/files/documents/:filename', 'PUT', '/api/files/documents/newman-checklist.txt', {
          tokenVar: 'adminToken',
          body: { content: '\nVerify stock.', append: true },
          tests: ['pm.test("Status 200", () => pm.response.to.have.status(200));']
        }),
        req('GET /api/files', 'GET', '/api/files', { tokenVar: 'adminToken', tests: ['pm.test("Status 200", () => pm.response.to.have.status(200));'] }),
        req('GET /api/files/:category/:filename', 'GET', '/api/files/documents/newman-checklist.txt', { tokenVar: 'adminToken', tests: ['pm.test("Status 200", () => pm.response.to.have.status(200));'] }),
        req('POST /api/files/buffer-inspect', 'POST', '/api/files/buffer-inspect', {
          tokenVar: 'adminToken',
          body: { text: 'The Copper Pot Restaurant' },
          tests: ['pm.test("Status 200", () => pm.response.to.have.status(200));']
        }),
        req('DELETE /api/files/images/:filename', 'DELETE', '/api/files/images/{{uploadedImageName}}', { tokenVar: 'adminToken', tests: ['pm.test("Status 200", () => pm.response.to.have.status(200));'] }),
        req('DELETE /api/files/documents/:filename (uploaded)', 'DELETE', '/api/files/documents/{{uploadedDocName}}', { tokenVar: 'adminToken', tests: ['pm.test("Status 200", () => pm.response.to.have.status(200));'] }),
        req('DELETE /api/files/documents/:filename (created)', 'DELETE', '/api/files/documents/newman-checklist.txt', { tokenVar: 'adminToken', tests: ['pm.test("Status 200", () => pm.response.to.have.status(200));'] })
      ]
    },
    {
      name: '9. Node.js Streams & CSV Pipelines (Module 7 - Live)',
      item: [
        req('GET /api/streams/orders/export', 'GET', '/api/streams/orders/export?source=sqlite', { tokenVar: 'adminToken', tests: ['pm.test("Status 200", () => pm.response.to.have.status(200));'] }),
        req('POST /api/streams/orders/import', 'POST', '/api/streams/orders/import', {
          tokenVar: 'adminToken',
          body: { saveToSqlite: true, csv: 'table_label,item_name,quantity,unit_price\nTable 7,Chicken Mandi,2,320\nTable 7,Butter Naan,4,55' },
          tests: ['pm.test("Status 200", () => pm.response.to.have.status(200)); pm.test("Parsed 2 rows", () => pm.expect(pm.response.json().rowsParsed).to.eql(2));']
        }),
        req('POST /api/streams/orders/transform', 'POST', '/api/streams/orders/transform', {
          tokenVar: 'adminToken',
          body: { records: [{ item_name: 'Mutton Mandi', quantity: 1, unit_price: 450 }] },
          tests: ['pm.test("Status 200", () => pm.response.to.have.status(200));']
        })
      ]
    },
    {
      name: '10. MongoDB / Mongoose Secure APIs (Modules 8, 9 & 10 - Live)',
      item: [
        req('GET /api/mongo/status', 'GET', '/api/mongo/status', { tokenVar: 'adminToken', tests: ['pm.test("Status 200", () => pm.response.to.have.status(200)); pm.expect(pm.response.json().mongo.connected).to.be.true;'] }),
        req('POST /api/mongo/feedback', 'POST', '/api/mongo/feedback', {
          tokenVar: 'customerToken',
          body: { customerName: 'Asha Reddy', tableNumber: 'Table 1', rating: 5, category: 'food', comment: 'Amazing Chicken Mandi!', tags: ['mandi'] },
          tests: ['pm.test("Status 201", () => pm.response.to.have.status(201)); pm.collectionVariables.set("mongoFeedbackId", pm.response.json().data._id);']
        }),
        req('GET /api/mongo/feedback', 'GET', '/api/mongo/feedback?search=mandi&minRating=4&sort=-rating&page=1&limit=10', { tokenVar: 'adminToken', tests: ['pm.test("Status 200", () => pm.response.to.have.status(200));'] }),
        req('GET /api/mongo/feedback/:id', 'GET', '/api/mongo/feedback/{{mongoFeedbackId}}', { tokenVar: 'adminToken', tests: ['pm.test("Status 200", () => pm.response.to.have.status(200));'] }),
        req('PATCH /api/mongo/feedback/:id', 'PATCH', '/api/mongo/feedback/{{mongoFeedbackId}}', {
          tokenVar: 'adminToken',
          body: { status: 'resolved', staffResponse: 'Thank you!' },
          tests: ['pm.test("Status 200", () => pm.response.to.have.status(200));']
        }),
        req('DELETE /api/mongo/feedback/:id', 'DELETE', '/api/mongo/feedback/{{mongoFeedbackId}}', { tokenVar: 'adminToken', tests: ['pm.test("Status 200", () => pm.response.to.have.status(200));'] }),
        req('POST /api/mongo/activity-logs', 'POST', '/api/mongo/activity-logs', {
          tokenVar: 'adminToken',
          body: { action: 'NEWMAN_AUDIT', module: 'system', severity: 'info', details: 'Verified via Newman' },
          tests: ['pm.test("Status 201", () => pm.response.to.have.status(201)); pm.collectionVariables.set("mongoLogId", pm.response.json().data._id);']
        }),
        req('GET /api/mongo/activity-logs', 'GET', '/api/mongo/activity-logs?module=system&search=newman&sort=-createdAt', { tokenVar: 'adminToken', tests: ['pm.test("Status 200", () => pm.response.to.have.status(200));'] }),
        req('DELETE /api/mongo/activity-logs/:id', 'DELETE', '/api/mongo/activity-logs/{{mongoLogId}}', { tokenVar: 'adminToken', tests: ['pm.test("Status 200", () => pm.response.to.have.status(200));'] }),
        req('POST /api/mongo/notifications', 'POST', '/api/mongo/notifications', {
          tokenVar: 'adminToken',
          body: { title: 'Prep Ready', message: 'Tandoor ready', channel: 'kitchen', priority: 'high' },
          tests: ['pm.test("Status 201", () => pm.response.to.have.status(201)); pm.collectionVariables.set("mongoNotifId", pm.response.json().data._id);']
        }),
        req('GET /api/mongo/notifications', 'GET', '/api/mongo/notifications?channel=kitchen&sort=-priority', { tokenVar: 'adminToken', tests: ['pm.test("Status 200", () => pm.response.to.have.status(200));'] }),
        req('PATCH /api/mongo/notifications/:id', 'PATCH', '/api/mongo/notifications/{{mongoNotifId}}', {
          tokenVar: 'adminToken',
          body: { status: 'acknowledged' },
          tests: ['pm.test("Status 200", () => pm.response.to.have.status(200));']
        }),
        req('DELETE /api/mongo/notifications/:id', 'DELETE', '/api/mongo/notifications/{{mongoNotifId}}', { tokenVar: 'adminToken', tests: ['pm.test("Status 200", () => pm.response.to.have.status(200));'] }),
        req('POST /api/mongo/audit-events', 'POST', '/api/mongo/audit-events', {
          tokenVar: 'adminToken',
          body: { eventType: 'BILL_SETTLED', entityType: 'bill', entityId: '1', outcome: 'success', payload: { amount: 500 } },
          tests: ['pm.test("Status 201", () => pm.response.to.have.status(201)); pm.collectionVariables.set("mongoAuditId", pm.response.json().data._id);']
        }),
        req('GET /api/mongo/audit-events', 'GET', '/api/mongo/audit-events?outcome=success', { tokenVar: 'adminToken', tests: ['pm.test("Status 200", () => pm.response.to.have.status(200));'] }),
        req('GET /api/mongo/audit-events/:id', 'GET', '/api/mongo/audit-events/{{mongoAuditId}}', { tokenVar: 'adminToken', tests: ['pm.test("Status 200", () => pm.response.to.have.status(200));'] }),
        req('DELETE /api/mongo/audit-events/:id', 'DELETE', '/api/mongo/audit-events/{{mongoAuditId}}', { tokenVar: 'adminToken', tests: ['pm.test("Status 200", () => pm.response.to.have.status(200));'] })
      ]
    },
    {
      name: '11. Native MongoDB Driver (MongoClient - Live)',
      item: [
        req('GET /api/mongo/native/status', 'GET', '/api/mongo/native/status', { tokenVar: 'adminToken', tests: ['pm.test("Status 200", () => pm.response.to.have.status(200)); pm.expect(pm.response.json().nativeMongo.connected).to.be.true;'] }),
        req('POST /api/mongo/native/events (insertOne)', 'POST', '/api/mongo/native/events', {
          tokenVar: 'adminToken',
          body: { eventType: 'KITCHEN_DELAY', severity: 'warning', tableNumber: 'T2', message: 'Delay 5m' },
          tests: ['pm.test("Status 201", () => pm.response.to.have.status(201)); pm.collectionVariables.set("nativeEventId", pm.response.json().data.insertedId);']
        }),
        req('POST /api/mongo/native/events (insertMany)', 'POST', '/api/mongo/native/events', {
          tokenVar: 'adminToken',
          body: { events: [{ eventType: 'POS_SYNC', severity: 'info', tableNumber: 'T1', message: 'Sync A' }, { eventType: 'POS_SYNC', severity: 'info', tableNumber: 'T2', message: 'Sync B' }] },
          tests: ['pm.test("Status 201", () => pm.response.to.have.status(201)); pm.expect(pm.response.json().data.insertedCount).to.eql(2);']
        }),
        req('GET /api/mongo/native/events', 'GET', '/api/mongo/native/events?severity=info&search=sync&sort=eventType&order=asc', { tokenVar: 'adminToken', tests: ['pm.test("Status 200", () => pm.response.to.have.status(200));'] }),
        req('GET /api/mongo/native/events/:id', 'GET', '/api/mongo/native/events/{{nativeEventId}}', { tokenVar: 'adminToken', tests: ['pm.test("Status 200", () => pm.response.to.have.status(200));'] }),
        req('PATCH /api/mongo/native/events/:id (updateOne)', 'PATCH', '/api/mongo/native/events/{{nativeEventId}}', {
          tokenVar: 'adminToken',
          body: { acknowledged: true },
          tests: ['pm.test("Status 200", () => pm.response.to.have.status(200));']
        }),
        req('PATCH /api/mongo/native/events (updateMany)', 'PATCH', '/api/mongo/native/events', {
          tokenVar: 'adminToken',
          body: { filter: { severity: 'info' }, update: { acknowledged: true } },
          tests: ['pm.test("Status 200", () => pm.response.to.have.status(200));']
        }),
        req('DELETE /api/mongo/native/events/:id (deleteOne)', 'DELETE', '/api/mongo/native/events/{{nativeEventId}}', { tokenVar: 'adminToken', tests: ['pm.test("Status 200", () => pm.response.to.have.status(200));'] }),
        req('DELETE /api/mongo/native/events (deleteMany)', 'DELETE', '/api/mongo/native/events?acknowledged=true', { tokenVar: 'adminToken', tests: ['pm.test("Status 200", () => pm.response.to.have.status(200));'] })
      ]
    }
  ]
};

const outPath = path.resolve(__dirname, '..', '..', 'docs', 'Smart_Restaurant_API.postman_collection.json');
fs.writeFileSync(outPath, JSON.stringify(collection, null, 2), 'utf8');
let totalReqs = 0;
collection.item.forEach((f) => { totalReqs += f.item.length; });
console.log(`Generated ${outPath} with ${collection.item.length} folders and ${totalReqs} requests.`);
