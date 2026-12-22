const mongoose = require('mongoose');
const { isMongoConnected, getMongoStatus } = require('../database/mongoDb');
const ActivityLog = require('../models/ActivityLog');
const CustomerFeedback = require('../models/CustomerFeedback');
const RestaurantNotification = require('../models/RestaurantNotification');
const AuditEvent = require('../models/AuditEvent');
const { httpError } = require('../middleware/security');

function ensureMongoReady() {
  if (!isMongoConnected()) {
    const status = getMongoStatus();
    throw httpError(503, status.message || 'MongoDB is not connected');
  }
}

function assertObjectId(id) {
  if (!mongoose.Types.ObjectId.isValid(id)) {
    throw httpError(400, 'Invalid MongoDB document ID');
  }
}

function escapeRegex(str) {
  return String(str).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function buildDateFilter(fromDate, toDate) {
  if (!fromDate && !toDate) return undefined;
  const range = {};
  if (fromDate) {
    const d = new Date(fromDate);
    if (Number.isNaN(d.getTime())) throw httpError(400, 'Invalid fromDate filter');
    range.$gte = d;
  }
  if (toDate) {
    const d = new Date(toDate);
    if (Number.isNaN(d.getTime())) throw httpError(400, 'Invalid toDate filter');
    range.$lte = d;
  }
  return range;
}

function parsePaginationAndSort(query, allowedSortFields, defaultSort = '-createdAt') {
  const page = Math.max(parseInt(query.page, 10) || 1, 1);
  const limit = Math.min(Math.max(parseInt(query.limit, 10) || 20, 1), 100);
  const skip = (page - 1) * limit;

  let sortObj = { createdAt: -1 };
  if (query.sort) {
    const raw = String(query.sort).trim();
    const desc = raw.startsWith('-');
    const field = desc ? raw.slice(1) : raw;
    if (allowedSortFields.includes(field)) {
      const dir = query.order === 'asc' ? 1 : query.order === 'desc' ? -1 : (desc ? -1 : 1);
      sortObj = { [field]: dir };
    }
  } else if (defaultSort && defaultSort.startsWith('-')) {
    sortObj = { [defaultSort.slice(1)]: -1 };
  }

  return { page, limit, skip, sortObj };
}

// ------------------------------------------------------------------
// CUSTOMER FEEDBACK CRUD + SEARCH/FILTER/SORT/PAGINATION
// ------------------------------------------------------------------
async function createFeedback(data, user = null) {
  ensureMongoReady();
  const log = await ActivityLog.create({
    action: 'customer_feedback_submitted',
    module: 'system',
    actorId: user?.id || null,
    actorName: user?.name || data.customerName,
    actorRole: user?.role || 'customer',
    severity: 'info',
    details: `Feedback (${data.rating}/5) on ${data.category}`
  });

  const doc = await CustomerFeedback.create({
    ...data,
    customerId: user?.role === 'customer' ? user.id : null,
    activityLogRef: log._id
  });
  return doc;
}

async function listFeedback(query = {}) {
  ensureMongoReady();
  const filter = {};
  if (query.status) filter.status = String(query.status);
  if (query.category) filter.category = String(query.category);
  if (query.minRating) filter.rating = { ...(filter.rating || {}), $gte: Number(query.minRating) };
  if (query.maxRating) filter.rating = { ...(filter.rating || {}), $lte: Number(query.maxRating) };
  if (query.customerId) filter.customerId = Number(query.customerId);

  const dateFilter = buildDateFilter(query.fromDate, query.toDate);
  if (dateFilter) filter.createdAt = dateFilter;

  if (query.search && String(query.search).trim()) {
    const rx = new RegExp(escapeRegex(String(query.search).trim()), 'i');
    filter.$or = [{ customerName: rx }, { comment: rx }, { tableNumber: rx }, { tags: rx }];
  }

  const { page, limit, skip, sortObj } = parsePaginationAndSort(query, ['createdAt', 'rating', 'status', 'customerName']);
  const [items, total] = await Promise.all([
    CustomerFeedback.find(filter).populate('activityLogRef', 'action createdAt').sort(sortObj).skip(skip).limit(limit).lean(),
    CustomerFeedback.countDocuments(filter)
  ]);
  return { items, pagination: { page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) } };
}

async function getFeedbackById(id) {
  ensureMongoReady();
  assertObjectId(id);
  const doc = await CustomerFeedback.findById(id).populate('activityLogRef', 'action module createdAt').lean();
  if (!doc) throw httpError(404, 'Feedback not found');
  return doc;
}

async function updateFeedback(id, updates, staffUser) {
  ensureMongoReady();
  assertObjectId(id);
  const payload = { ...updates };
  if (updates.staffResponse !== undefined && staffUser) {
    payload.respondedBy = staffUser.name;
  }
  const updated = await CustomerFeedback.findByIdAndUpdate(id, { $set: payload }, { returnDocument: 'after', runValidators: true }).lean();
  if (!updated) throw httpError(404, 'Feedback not found');
  return updated;
}

async function deleteFeedback(id) {
  ensureMongoReady();
  assertObjectId(id);
  const deleted = await CustomerFeedback.findByIdAndDelete(id).lean();
  if (!deleted) throw httpError(404, 'Feedback not found');
  return deleted;
}

// ------------------------------------------------------------------
// ACTIVITY LOGS CRUD + DATE/MODULE FILTERING & SEARCH
// ------------------------------------------------------------------
async function createActivityLog(data, user = null) {
  ensureMongoReady();
  return ActivityLog.create({
    ...data,
    actorId: user?.id ?? null,
    actorName: data.actorName || user?.name || 'System',
    actorRole: data.actorRole || user?.role || 'system'
  });
}

async function listActivityLogs(query = {}) {
  ensureMongoReady();
  const filter = {};
  if (query.module) filter.module = String(query.module);
  if (query.severity) filter.severity = String(query.severity);
  if (query.actorRole) filter.actorRole = String(query.actorRole);

  const dateFilter = buildDateFilter(query.fromDate, query.toDate);
  if (dateFilter) filter.createdAt = dateFilter;

  if (query.search && String(query.search).trim()) {
    const rx = new RegExp(escapeRegex(String(query.search).trim()), 'i');
    filter.$or = [{ action: rx }, { details: rx }, { actorName: rx }];
  }

  const { page, limit, skip, sortObj } = parsePaginationAndSort(query, ['createdAt', 'severity', 'module', 'action']);
  const [items, total] = await Promise.all([
    ActivityLog.find(filter).sort(sortObj).skip(skip).limit(limit).lean(),
    ActivityLog.countDocuments(filter)
  ]);
  return { items, pagination: { page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) } };
}

async function deleteActivityLog(id) {
  ensureMongoReady();
  assertObjectId(id);
  const deleted = await ActivityLog.findByIdAndDelete(id).lean();
  if (!deleted) throw httpError(404, 'Activity log not found');
  return deleted;
}

// ------------------------------------------------------------------
// RESTAURANT NOTIFICATIONS CRUD + SORTING
// ------------------------------------------------------------------
async function createMongoNotification(data) {
  ensureMongoReady();
  return RestaurantNotification.create(data);
}

async function listMongoNotifications(query = {}) {
  ensureMongoReady();
  const filter = {};
  if (query.channel) filter.channel = String(query.channel);
  if (query.priority) filter.priority = String(query.priority);
  if (query.status) filter.status = String(query.status);
  if (query.search && String(query.search).trim()) {
    const rx = new RegExp(escapeRegex(String(query.search).trim()), 'i');
    filter.$or = [{ title: rx }, { message: rx }];
  }

  const { page, limit, skip, sortObj } = parsePaginationAndSort(query, ['createdAt', 'priority', 'status', 'channel']);
  const [items, total] = await Promise.all([
    RestaurantNotification.find(filter).sort(sortObj).skip(skip).limit(limit).lean(),
    RestaurantNotification.countDocuments(filter)
  ]);
  return { items, pagination: { page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) } };
}

async function updateMongoNotification(id, updates, user) {
  ensureMongoReady();
  assertObjectId(id);
  const payload = { ...updates };
  if (updates.status === 'acknowledged') {
    payload.acknowledgedBy = user?.name || 'Staff';
    payload.acknowledgedAt = new Date();
  }
  const updated = await RestaurantNotification.findByIdAndUpdate(id, { $set: payload }, { returnDocument: 'after', runValidators: true }).lean();
  if (!updated) throw httpError(404, 'Notification not found');
  return updated;
}

async function deleteMongoNotification(id) {
  ensureMongoReady();
  assertObjectId(id);
  const deleted = await RestaurantNotification.findByIdAndDelete(id).lean();
  if (!deleted) throw httpError(404, 'Notification not found');
  return deleted;
}

// ------------------------------------------------------------------
// AUDIT EVENTS (Recent Restaurant Events + ActivityLog Relationship)
// ------------------------------------------------------------------
async function createAuditEvent(data, user = null, ipAddress = null) {
  ensureMongoReady();
  const log = await ActivityLog.create({
    action: `audit:${data.eventType}`,
    module: 'system',
    actorId: user?.id ?? null,
    actorName: user?.name || 'System',
    actorRole: user?.role || 'system',
    severity: data.outcome === 'failure' ? 'error' : data.outcome === 'blocked' ? 'warning' : 'info',
    details: `Audit ${data.entityType} (${data.entityId || 'n/a'})`
  });
  return AuditEvent.create({
    ...data,
    actorName: user?.name || 'System',
    actorRole: user?.role || 'system',
    ipAddress,
    activityLogRef: log._id
  });
}

async function recordAuditEvent(data) {
  if (!isMongoConnected()) return null;
  try {
    return await AuditEvent.create(data);
  } catch {
    return null;
  }
}

async function listAuditEvents(query = {}) {
  ensureMongoReady();
  const filter = {};
  if (query.eventType) filter.eventType = String(query.eventType);
  if (query.outcome) filter.outcome = String(query.outcome);
  const dateFilter = buildDateFilter(query.fromDate, query.toDate);
  if (dateFilter) filter.createdAt = dateFilter;
  if (query.search && String(query.search).trim()) {
    const rx = new RegExp(escapeRegex(String(query.search).trim()), 'i');
    filter.$or = [{ eventType: rx }, { entityType: rx }, { actorName: rx }];
  }

  const { page, limit, skip, sortObj } = parsePaginationAndSort(query, ['createdAt', 'eventType', 'outcome']);
  const [items, total] = await Promise.all([
    AuditEvent.find(filter).populate('activityLogRef', 'action module severity').sort(sortObj).skip(skip).limit(limit).lean(),
    AuditEvent.countDocuments(filter)
  ]);
  return { items, pagination: { page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) } };
}

async function getAuditEventById(id) {
  ensureMongoReady();
  assertObjectId(id);
  const doc = await AuditEvent.findById(id).populate('activityLogRef', 'action module severity createdAt').lean();
  if (!doc) throw httpError(404, 'Audit event not found');
  return doc;
}

async function deleteAuditEvent(id) {
  ensureMongoReady();
  assertObjectId(id);
  const deleted = await AuditEvent.findByIdAndDelete(id).lean();
  if (!deleted) throw httpError(404, 'Audit event not found');
  return deleted;
}

module.exports = {
  createFeedback,
  listFeedback,
  getFeedbackById,
  updateFeedback,
  deleteFeedback,
  createActivityLog,
  listActivityLogs,
  deleteActivityLog,
  createMongoNotification,
  listMongoNotifications,
  updateMongoNotification,
  deleteMongoNotification,
  createAuditEvent,
  recordAuditEvent,
  listAuditEvents,
  getAuditEventById,
  deleteAuditEvent
};
