const { getMongoStatus } = require('../database/mongoDb');
const mongoService = require('../services/mongoService');
const { serverError } = require('../middleware/security');

function getStatus(req, res) {
  return res.json({ success: true, mongo: getMongoStatus() });
}

// Customer Feedback
async function createFeedback(req, res) {
  try {
    const created = await mongoService.createFeedback(req.body, req.user || null);
    return res.status(201).json({ success: true, data: created });
  } catch (err) {
    return serverError(res, err, 'POST /mongo/feedback');
  }
}

async function listFeedback(req, res) {
  try {
    const query = { ...req.query };
    // Customers can only read their own submitted feedback
    if (req.user && req.user.role === 'customer') {
      query.customerId = req.user.id;
    }
    const result = await mongoService.listFeedback(query);
    return res.json({ success: true, data: result.items, pagination: result.pagination });
  } catch (err) {
    return serverError(res, err, 'GET /mongo/feedback');
  }
}

async function getFeedback(req, res) {
  try {
    const doc = await mongoService.getFeedbackById(req.params.id);
    if (req.user && req.user.role === 'customer' && doc.customerId !== req.user.id) {
      return res.status(403).json({ success: false, error: 'Permission denied' });
    }
    return res.json({ success: true, data: doc });
  } catch (err) {
    return serverError(res, err, 'GET /mongo/feedback/:id');
  }
}

async function updateFeedback(req, res) {
  try {
    const updated = await mongoService.updateFeedback(req.params.id, req.body, req.user);
    return res.json({ success: true, data: updated });
  } catch (err) {
    return serverError(res, err, 'PATCH /mongo/feedback/:id');
  }
}

async function deleteFeedback(req, res) {
  try {
    await mongoService.deleteFeedback(req.params.id);
    return res.json({ success: true, message: 'Feedback deleted' });
  } catch (err) {
    return serverError(res, err, 'DELETE /mongo/feedback/:id');
  }
}

// Activity Logs
async function createActivityLog(req, res) {
  try {
    const created = await mongoService.createActivityLog(req.body, req.user);
    return res.status(201).json({ success: true, data: created });
  } catch (err) {
    return serverError(res, err, 'POST /mongo/activity-logs');
  }
}

async function listActivityLogs(req, res) {
  try {
    const result = await mongoService.listActivityLogs(req.query);
    return res.json({ success: true, data: result.items, pagination: result.pagination });
  } catch (err) {
    return serverError(res, err, 'GET /mongo/activity-logs');
  }
}

async function deleteActivityLog(req, res) {
  try {
    await mongoService.deleteActivityLog(req.params.id);
    return res.json({ success: true, message: 'Activity log deleted' });
  } catch (err) {
    return serverError(res, err, 'DELETE /mongo/activity-logs/:id');
  }
}

// Restaurant Notifications
async function createNotification(req, res) {
  try {
    const created = await mongoService.createMongoNotification(req.body);
    return res.status(201).json({ success: true, data: created });
  } catch (err) {
    return serverError(res, err, 'POST /mongo/notifications');
  }
}

async function listNotifications(req, res) {
  try {
    const result = await mongoService.listMongoNotifications(req.query);
    return res.json({ success: true, data: result.items, pagination: result.pagination });
  } catch (err) {
    return serverError(res, err, 'GET /mongo/notifications');
  }
}

async function updateNotification(req, res) {
  try {
    const updated = await mongoService.updateMongoNotification(req.params.id, req.body, req.user);
    return res.json({ success: true, data: updated });
  } catch (err) {
    return serverError(res, err, 'PATCH /mongo/notifications/:id');
  }
}

async function deleteNotification(req, res) {
  try {
    await mongoService.deleteMongoNotification(req.params.id);
    return res.json({ success: true, message: 'Notification deleted' });
  } catch (err) {
    return serverError(res, err, 'DELETE /mongo/notifications/:id');
  }
}

// Audit Events
async function createAuditEvent(req, res) {
  try {
    const created = await mongoService.createAuditEvent(req.body, req.user, req.ip);
    return res.status(201).json({ success: true, data: created });
  } catch (err) {
    return serverError(res, err, 'POST /mongo/audit-events');
  }
}

async function listAuditEvents(req, res) {
  try {
    const result = await mongoService.listAuditEvents(req.query);
    return res.json({ success: true, data: result.items, pagination: result.pagination });
  } catch (err) {
    return serverError(res, err, 'GET /mongo/audit-events');
  }
}

async function getAuditEvent(req, res) {
  try {
    const doc = await mongoService.getAuditEventById(req.params.id);
    return res.json({ success: true, data: doc });
  } catch (err) {
    return serverError(res, err, 'GET /mongo/audit-events/:id');
  }
}

async function deleteAuditEvent(req, res) {
  try {
    await mongoService.deleteAuditEvent(req.params.id);
    return res.json({ success: true, message: 'Audit event deleted' });
  } catch (err) {
    return serverError(res, err, 'DELETE /mongo/audit-events/:id');
  }
}

module.exports = {
  getStatus,
  createFeedback,
  listFeedback,
  getFeedback,
  updateFeedback,
  deleteFeedback,
  createActivityLog,
  listActivityLogs,
  deleteActivityLog,
  createNotification,
  listNotifications,
  updateNotification,
  deleteNotification,
  createAuditEvent,
  listAuditEvents,
  getAuditEvent,
  deleteAuditEvent
};
