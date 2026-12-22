const { getSqliteDb } = require('../database/sqliteDb');

function getSqliteStatus() {
  return getSqliteDb().getStatus();
}

function listNotes(filters) {
  return getSqliteDb().listKitchenNotes(filters);
}

function getNote(id) {
  return getSqliteDb().getKitchenNoteById(id);
}

function createNote(payload) {
  return getSqliteDb().createKitchenNote(payload);
}

function updateNote(id, payload) {
  return getSqliteDb().updateKitchenNote(id, payload);
}

function deleteNote(id) {
  return getSqliteDb().deleteKitchenNote(id);
}

function listJoinedOrders(filters) {
  return getSqliteDb().listOrdersJoined(filters);
}

function getOrder(id) {
  return getSqliteDb().getOrderWithItemsById(id);
}

function createOrder(payload) {
  return getSqliteDb().createOrderWithItems(payload);
}

function updateOrderStatus(id, status) {
  return getSqliteDb().updateOrderStatus(id, status);
}

function deleteOrder(id) {
  return getSqliteDb().deleteOrder(id);
}

module.exports = {
  getSqliteStatus,
  listNotes,
  getNote,
  createNote,
  updateNote,
  deleteNote,
  listJoinedOrders,
  getOrder,
  createOrder,
  updateOrderStatus,
  deleteOrder
};
