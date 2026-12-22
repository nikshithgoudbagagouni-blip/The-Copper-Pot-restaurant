const mongoNativeService = require('../services/mongoNativeService');
const { serverError } = require('../middleware/security');

function getStatus(req, res) {
  return res.json({ success: true, nativeMongo: mongoNativeService.getNativeStatus() });
}

async function createEvent(req, res) {
  try {
    const payload = Array.isArray(req.body.events) ? req.body.events : req.body;
    const result = await mongoNativeService.createEvent(payload);
    return res.status(201).json({ success: true, data: result });
  } catch (err) {
    return serverError(res, err, 'POST /mongo/native/events');
  }
}

async function listEvents(req, res) {
  try {
    const result = await mongoNativeService.listEvents(req.query);
    return res.json({ success: true, data: result.items, pagination: result.pagination });
  } catch (err) {
    return serverError(res, err, 'GET /mongo/native/events');
  }
}

async function getEvent(req, res) {
  try {
    const doc = await mongoNativeService.getEventById(req.params.id);
    return res.json({ success: true, data: doc });
  } catch (err) {
    return serverError(res, err, 'GET /mongo/native/events/:id');
  }
}

async function updateEvent(req, res) {
  try {
    const doc = await mongoNativeService.updateEventById(req.params.id, req.body);
    return res.json({ success: true, data: doc });
  } catch (err) {
    return serverError(res, err, 'PATCH /mongo/native/events/:id');
  }
}

async function bulkUpdateEvents(req, res) {
  try {
    const { filter, update } = req.body;
    const result = await mongoNativeService.bulkUpdateEvents(filter, update);
    return res.json({ success: true, data: result });
  } catch (err) {
    return serverError(res, err, 'PATCH /mongo/native/events');
  }
}

async function deleteEvent(req, res) {
  try {
    const result = await mongoNativeService.deleteEventById(req.params.id);
    return res.json({ success: true, data: result });
  } catch (err) {
    return serverError(res, err, 'DELETE /mongo/native/events/:id');
  }
}

async function bulkDeleteEvents(req, res) {
  try {
    const result = await mongoNativeService.bulkDeleteEvents(req.query);
    return res.json({ success: true, data: result });
  } catch (err) {
    return serverError(res, err, 'DELETE /mongo/native/events');
  }
}

module.exports = {
  getStatus,
  createEvent,
  listEvents,
  getEvent,
  updateEvent,
  bulkUpdateEvents,
  deleteEvent,
  bulkDeleteEvents
};
