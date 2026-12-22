const sqliteDemoService = require('../services/sqliteDemoService');
const { serverError } = require('../middleware/security');
const { parsePositiveInt } = require('../utils/response');

function getStatus(req, res) {
  try {
    return res.json({ success: true, database: sqliteDemoService.getSqliteStatus() });
  } catch (err) {
    return serverError(res, err, 'GET /sqlite/status');
  }
}

function listNotes(req, res) {
  try {
    const { priority, resolved, search } = req.query || {};
    const notes = sqliteDemoService.listNotes({
      priority: priority ? String(priority) : undefined,
      resolved: resolved === 'true' ? true : resolved === 'false' ? false : undefined,
      search: search ? String(search) : undefined
    });
    return res.json({ success: true, data: notes });
  } catch (err) {
    return serverError(res, err, 'GET /sqlite/notes');
  }
}

function getNote(req, res) {
  const id = parsePositiveInt(req.params.id);
  if (!id) return res.status(400).json({ success: false, error: 'Invalid note ID' });
  try {
    const note = sqliteDemoService.getNote(id);
    if (!note) return res.status(404).json({ success: false, error: 'Kitchen note not found' });
    return res.json({ success: true, data: note });
  } catch (err) {
    return serverError(res, err, 'GET /sqlite/notes/:id');
  }
}

function createNote(req, res) {
  try {
    const created = sqliteDemoService.createNote(req.body);
    return res.status(201).json({ success: true, data: created });
  } catch (err) {
    return serverError(res, err, 'POST /sqlite/notes');
  }
}

function updateNote(req, res) {
  const id = parsePositiveInt(req.params.id);
  if (!id) return res.status(400).json({ success: false, error: 'Invalid note ID' });
  try {
    const updated = sqliteDemoService.updateNote(id, req.body);
    if (!updated) return res.status(404).json({ success: false, error: 'Kitchen note not found' });
    return res.json({ success: true, data: updated });
  } catch (err) {
    return serverError(res, err, 'PUT /sqlite/notes/:id');
  }
}

function deleteNote(req, res) {
  const id = parsePositiveInt(req.params.id);
  if (!id) return res.status(400).json({ success: false, error: 'Invalid note ID' });
  try {
    const deleted = sqliteDemoService.deleteNote(id);
    if (!deleted) return res.status(404).json({ success: false, error: 'Kitchen note not found' });
    return res.json({ success: true, message: 'Kitchen note deleted' });
  } catch (err) {
    return serverError(res, err, 'DELETE /sqlite/notes/:id');
  }
}

function listOrders(req, res) {
  try {
    const status = req.query && req.query.status ? String(req.query.status) : undefined;
    const orders = sqliteDemoService.listJoinedOrders({ status });
    return res.json({ success: true, data: orders });
  } catch (err) {
    return serverError(res, err, 'GET /sqlite/orders');
  }
}

function getOrder(req, res) {
  const id = parsePositiveInt(req.params.id);
  if (!id) return res.status(400).json({ success: false, error: 'Invalid order ID' });
  try {
    const order = sqliteDemoService.getOrder(id);
    if (!order) return res.status(404).json({ success: false, error: 'SQLite order not found' });
    return res.json({ success: true, data: order });
  } catch (err) {
    return serverError(res, err, 'GET /sqlite/orders/:id');
  }
}

function createOrder(req, res) {
  try {
    const order = sqliteDemoService.createOrder(req.body);
    return res.status(201).json({ success: true, data: order });
  } catch (err) {
    return serverError(res, err, 'POST /sqlite/orders');
  }
}

function updateOrderStatus(req, res) {
  const id = parsePositiveInt(req.params.id);
  if (!id) return res.status(400).json({ success: false, error: 'Invalid order ID' });
  const status = req.body && req.body.status;
  if (!['open', 'completed', 'cancelled'].includes(status)) {
    return res.status(400).json({ success: false, error: 'Status must be open, completed, or cancelled' });
  }
  try {
    const updated = sqliteDemoService.updateOrderStatus(id, status);
    if (!updated) return res.status(404).json({ success: false, error: 'SQLite order not found' });
    return res.json({ success: true, data: updated });
  } catch (err) {
    return serverError(res, err, 'PATCH /sqlite/orders/:id/status');
  }
}

function deleteOrder(req, res) {
  const id = parsePositiveInt(req.params.id);
  if (!id) return res.status(400).json({ success: false, error: 'Invalid order ID' });
  try {
    const deleted = sqliteDemoService.deleteOrder(id);
    if (!deleted) return res.status(404).json({ success: false, error: 'SQLite order not found' });
    return res.json({ success: true, message: 'SQLite order deleted (items cascade-deleted via FK)' });
  } catch (err) {
    return serverError(res, err, 'DELETE /sqlite/orders/:id');
  }
}

module.exports = {
  getStatus,
  listNotes,
  getNote,
  createNote,
  updateNote,
  deleteNote,
  listOrders,
  getOrder,
  createOrder,
  updateOrderStatus,
  deleteOrder
};
