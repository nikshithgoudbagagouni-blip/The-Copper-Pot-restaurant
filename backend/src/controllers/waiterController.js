const db = require('../database/mysqlDb');
const orderService = require('../services/orderService');
const { serverError } = require('../middleware/security');
const { parsePositiveInt } = require('../utils/response');

async function getDashboard(req, res) {
  const waiterId = req.user.id;
  try {
    const myTableIds = await db.getWaiterTableIds(waiterId);

    const [allTables, allFloors, pendingNotifications, readyItems] = await Promise.all([
      db.getTables(),
      db.getFloors(),
      db.getPendingNotificationsForTables(myTableIds),
      db.getReadyItemsForTables(myTableIds)
    ]);

    const assignedTables = allTables.filter((t) => myTableIds.includes(t.id));
    const myTables = await Promise.all(
      assignedTables.map(async (t) => {
        const fl = allFloors.find((f) => f.id === t.floor_id);
        const openBill = await db.getOpenBillForTable(t.id);
        const items = openBill ? await db.getBillItems(openBill.id) : [];

        const orderSummary = { totalItems: 0, pending: 0, preparing: 0, ready_to_serve: 0, served: 0 };
        for (const it of items) {
          orderSummary.totalItems += it.quantity;
          if (orderSummary[it.status] !== undefined) orderSummary[it.status] += it.quantity;
        }

        const occupancy = !openBill
          ? 'vacant'
          : openBill.status === 'bill_requested'
            ? 'bill_requested'
            : 'occupied';

        return {
          ...t,
          floor_name: fl ? fl.name : '',
          occupancy,
          openBill: openBill
            ? {
                id: openBill.id,
                status: openBill.status,
                subtotal: openBill.subtotal,
                cgst: openBill.cgst,
                sgst: openBill.sgst,
                grand_total: openBill.grand_total
              }
            : null,
          orderSummary
        };
      })
    );

    return res.json({
      myTables,
      notifications: pendingNotifications,
      readyToServe: readyItems
    });
  } catch (err) {
    return serverError(res, err, 'GET /waiter/dashboard');
  }
}

async function getTableBill(req, res) {
  const tableId = parsePositiveInt(req.params.table_id);
  if (!tableId) return res.status(400).json({ success: false, error: 'Invalid table ID' });

  try {
    const myTableIds = await db.getWaiterTableIds(req.user.id);
    if (!myTableIds.includes(tableId)) {
      return res.status(403).json({ success: false, error: 'You are not assigned to this table' });
    }

    const table = await db.getTableById(tableId);
    if (!table) return res.status(404).json({ success: false, error: 'Table not found' });

    const [floor, openBill, assignedCategoryIds, allCategories, allMenuItems] = await Promise.all([
      db.getFloorById(table.floor_id),
      db.getOpenBillForTable(tableId),
      db.getTableCategoryIds(tableId),
      db.getCategories(),
      db.getMenuItems()
    ]);

    const items = openBill ? await db.getBillItems(openBill.id) : [];
    const isRestricted = assignedCategoryIds.length > 0;
    const allowedSet = new Set(assignedCategoryIds);
    const visibleAllItems = allMenuItems.filter((m) => !orderService.isUnpublishedPendingConfirmation(m));
    const activeCategoryIdSet = new Set(visibleAllItems.map((m) => m.category_id).filter(Boolean));
    const categories = isRestricted
      ? allCategories.filter((c) => allowedSet.has(c.id))
      : allCategories.filter((c) => activeCategoryIdSet.has(c.id));
    const menuItems = isRestricted
      ? visibleAllItems.filter((m) => m.category_id !== null && allowedSet.has(m.category_id))
      : visibleAllItems;

    return res.json({
      table,
      floor,
      openBill,
      items,
      categories,
      menuItems
    });
  } catch (err) {
    return serverError(res, err, 'GET /waiter/tables/:table_id/bill');
  }
}

async function placeOrder(req, res) {
  const { table_id, items } = req.body;
  try {
    const myTableIds = await db.getWaiterTableIds(req.user.id);
    if (!myTableIds.includes(table_id)) {
      return res.status(403).json({ success: false, error: 'You are not assigned to this table' });
    }

    const validated = await orderService.validateOrderForTable(table_id, items);
    if (validated.error) return res.status(validated.errorStatus).json({ success: false, error: validated.error });
    const { tableObj, floor, validatedLines } = validated;

    const { order, items: insertedItems, bill } = await db.createOrderWithItems(
      tableObj.id,
      validatedLines,
      `waiter:${req.user.name}`
    );

    await db.createNotification(
      tableObj.id,
      'new_order',
      order.id,
      `Order added by ${req.user.name} at ${floor ? floor.name : ''} - ${tableObj.name}. Items: ${insertedItems.length}`
    );

    return res.status(201).json({ success: true, order_id: order.id, bill_id: bill.id, bill });
  } catch (err) {
    return serverError(res, err, 'POST /waiter/order');
  }
}

async function requestBill(req, res) {
  const tableId = parsePositiveInt(req.params.table_id);
  if (!tableId) return res.status(400).json({ success: false, error: 'Valid Table ID required' });

  try {
    const myTableIds = await db.getWaiterTableIds(req.user.id);
    if (!myTableIds.includes(tableId)) {
      return res.status(403).json({ success: false, error: 'You are not assigned to this table' });
    }

    const result = await orderService.requestBillForTable(tableId, req.user.name);
    if (result.error) {
      return res.status(result.errorStatus).json({ success: false, error: result.error });
    }
    if (result.alreadyRequested) {
      return res.json({ success: true, already_requested: true, bill: result.bill });
    }
    return res.json({ success: true, bill: result.bill, notification: result.notification });
  } catch (err) {
    return serverError(res, err, 'POST /waiter/request-bill/:table_id');
  }
}

async function serveItem(req, res) {
  const itemId = parsePositiveInt(req.params.order_item_id);
  if (!itemId) return res.status(400).json({ success: false, error: 'Invalid order item ID' });

  try {
    const ctx = await db.getOrderItemContext(itemId);
    if (!ctx) return res.status(404).json({ success: false, error: 'Order item not found' });

    const myTableIds = await db.getWaiterTableIds(req.user.id);
    if (!myTableIds.includes(ctx.table_id)) {
      return res.status(403).json({ success: false, error: 'You are not assigned to this table' });
    }
    if (ctx.status !== 'ready_to_serve') {
      return res.status(409).json({ success: false, error: `Dish cannot be marked served from "${ctx.status}" status` });
    }

    const updated = await db.updateOrderItemStatus(itemId, 'served', ['ready_to_serve']);
    return res.json({ success: true, item: updated });
  } catch (err) {
    return serverError(res, err, 'POST /waiter/serve/:order_item_id');
  }
}

async function acknowledgeNotification(req, res) {
  const notifId = parsePositiveInt(req.params.notification_id);
  if (!notifId) return res.status(400).json({ success: false, error: 'Invalid notification ID' });

  try {
    const existing = await db.getNotificationById(notifId);
    if (!existing) return res.status(404).json({ success: false, error: 'Notification not found' });

    if (req.user.role === 'waiter' && existing.table_id) {
      const myTableIds = await db.getWaiterTableIds(req.user.id);
      if (!myTableIds.includes(existing.table_id)) {
        return res.status(403).json({ success: false, error: 'You are not assigned to this table' });
      }
    }

    const updated = await db.acknowledgeNotification(notifId);
    return res.json({ success: true, notification: updated });
  } catch (err) {
    return serverError(res, err, 'POST /waiter/acknowledge/:notification_id');
  }
}

module.exports = {
  getDashboard,
  getTableBill,
  placeOrder,
  requestBill,
  serveItem,
  acknowledgeNotification
};
