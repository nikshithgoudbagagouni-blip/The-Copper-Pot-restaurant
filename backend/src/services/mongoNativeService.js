const {
  ObjectId,
  getNativeStatus,
  insertOneDoc,
  insertManyDocs,
  findOneDoc,
  findManyDocs,
  updateOneDoc,
  updateManyDocs,
  deleteOneDoc,
  deleteManyDocs
} = require('../database/mongoNativeDb');
const { httpError } = require('../middleware/security');

const COLLECTION = 'native_restaurant_events';

function escapeRegex(str) {
  return String(str).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function parseObjectId(id) {
  if (!ObjectId.isValid(id)) {
    throw httpError(400, 'Invalid MongoDB ObjectId');
  }
  return new ObjectId(id);
}

async function createEvent(payload) {
  if (Array.isArray(payload)) {
    return insertManyDocs(COLLECTION, payload);
  }
  return insertOneDoc(COLLECTION, payload);
}

async function listEvents(query = {}) {
  const filter = {};
  if (query.eventType) filter.eventType = String(query.eventType);
  if (query.severity) filter.severity = String(query.severity);
  if (query.acknowledged === 'true' || query.acknowledged === 'false') {
    filter.acknowledged = query.acknowledged === 'true';
  }
  if (query.search && String(query.search).trim()) {
    const rx = new RegExp(escapeRegex(String(query.search).trim()), 'i');
    filter.$or = [{ eventType: rx }, { message: rx }, { tableNumber: rx }];
  }

  const allowedSort = ['createdAt', 'eventType', 'severity', 'acknowledged'];
  let sortField = 'createdAt';
  let sortDir = -1;
  if (query.sort) {
    const raw = String(query.sort).trim();
    const desc = raw.startsWith('-');
    const clean = desc ? raw.slice(1) : raw;
    if (allowedSort.includes(clean)) {
      sortField = clean;
      sortDir = query.order === 'asc' ? 1 : query.order === 'desc' ? -1 : (desc ? -1 : 1);
    }
  }

  const page = Math.max(parseInt(query.page, 10) || 1, 1);
  const limit = Math.min(Math.max(parseInt(query.limit, 10) || 20, 1), 100);
  const skip = (page - 1) * limit;

  const { items, total } = await findManyDocs(COLLECTION, filter, {
    sort: { [sortField]: sortDir },
    limit,
    skip
  });

  return {
    items,
    pagination: { page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) }
  };
}

async function getEventById(id) {
  const oid = parseObjectId(id);
  const doc = await findOneDoc(COLLECTION, { _id: oid });
  if (!doc) throw httpError(404, 'Native event document not found');
  return doc;
}

async function updateEventById(id, updates) {
  const oid = parseObjectId(id);
  const res = await updateOneDoc(COLLECTION, { _id: oid }, updates);
  if (res.matchedCount === 0) throw httpError(404, 'Native event document not found');
  return findOneDoc(COLLECTION, { _id: oid });
}

async function bulkUpdateEvents(filterInput = {}, updates = {}) {
  const filter = {};
  if (filterInput.severity) filter.severity = String(filterInput.severity);
  if (filterInput.eventType) filter.eventType = String(filterInput.eventType);
  if (filterInput.acknowledged !== undefined) filter.acknowledged = Boolean(filterInput.acknowledged);
  return updateManyDocs(COLLECTION, filter, updates);
}

async function deleteEventById(id) {
  const oid = parseObjectId(id);
  const res = await deleteOneDoc(COLLECTION, { _id: oid });
  if (res.deletedCount === 0) throw httpError(404, 'Native event document not found');
  return res;
}

async function bulkDeleteEvents(filterInput = {}) {
  const filter = {};
  if (filterInput.severity) filter.severity = String(filterInput.severity);
  if (filterInput.eventType) filter.eventType = String(filterInput.eventType);
  if (filterInput.acknowledged === 'true' || filterInput.acknowledged === true) filter.acknowledged = true;
  if (filterInput.acknowledged === 'false' || filterInput.acknowledged === false) filter.acknowledged = false;
  if (Object.keys(filter).length === 0) {
    throw httpError(400, 'At least one filter parameter is required for bulk delete');
  }
  return deleteManyDocs(COLLECTION, filter);
}

module.exports = {
  getNativeStatus,
  createEvent,
  listEvents,
  getEventById,
  updateEventById,
  bulkUpdateEvents,
  deleteEventById,
  bulkDeleteEvents
};
