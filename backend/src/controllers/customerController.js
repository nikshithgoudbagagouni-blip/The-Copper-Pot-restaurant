const db = require('../database/mysqlDb');
const authService = require('../services/authService');
const orderService = require('../services/orderService');
const { authorizeBillRead, verifyCustomerTableCredential } = require('../middleware/auth');
const { serverError } = require('../middleware/security');
const { parsePositiveInt, applyListQuery } = require('../utils/response');

async function getTableByQr(req, res) {
  try {
    const resolved = await orderService.resolveActiveTableByQrKey(req.params.qr_code_key);
    if (resolved.error) return res.status(resolved.errorStatus).json({ success: false, error: resolved.error });
    const { table, floor } = resolved;

    const [assignments, staff, openBill, assignedCategoryIds] = await Promise.all([
      db.getWaiterTables(),
      db.getStaff(),
      db.getOpenBillForTable(table.id),
      db.getTableCategoryIds(table.id)
    ]);

    const waiterMap = assignments.find((wt) => wt.table_id === table.id);
    let assignedWaiter = null;
    if (waiterMap) {
      const waitObj = staff.find((s) => s.id === waiterMap.waiter_id);
      if (waitObj && waitObj.status === 'active') {
        assignedWaiter = { id: waitObj.id, name: waitObj.name };
      }
    }

    const tableToken = authService.signTableSessionToken(table);

    return res.json({
      table,
      floor,
      assignedWaiter,
      openBill,
      assignedCategoryIds,
      tableToken
    });
  } catch (err) {
    return serverError(res, err, 'GET /customer/table/:qr_code_key');
  }
}

async function getTableMenu(req, res) {
  try {
    const resolved = await orderService.resolveActiveTableByQrKey(req.params.qr_code_key);
    if (resolved.error) return res.status(resolved.errorStatus).json({ success: false, error: resolved.error });
    const { table } = resolved;

    const [assignedCategoryIds, allCategories, allMenuItems] = await Promise.all([
      db.getTableCategoryIds(table.id),
      db.getCategories(),
      db.getMenuItems()
    ]);

    const isRestricted = assignedCategoryIds.length > 0;
    const allowedSet = new Set(assignedCategoryIds);

    if (req.query && req.query.category_id !== undefined && req.query.category_id !== '') {
      const requestedCatId = parsePositiveInt(req.query.category_id);
      if (!requestedCatId) return res.status(400).json({ success: false, error: 'Invalid category_id filter' });
      if (isRestricted && !allowedSet.has(requestedCatId)) {
        return res.status(403).json({ success: false, error: 'This food category is not available at your table.' });
      }
    }

    const visibleAllItems = allMenuItems.filter((m) => !orderService.isUnpublishedPendingConfirmation(m));
    const activeCategoryIdSet = new Set(visibleAllItems.map((m) => m.category_id).filter(Boolean));

    const categories = isRestricted
      ? allCategories.filter((c) => allowedSet.has(c.id))
      : allCategories.filter((c) => activeCategoryIdSet.has(c.id));

    let menuItems = isRestricted
      ? visibleAllItems.filter((m) => m.category_id !== null && allowedSet.has(m.category_id))
      : visibleAllItems;

    if (req.query && req.query.category_id !== undefined && req.query.category_id !== '') {
      const requestedCatId = parsePositiveInt(req.query.category_id);
      menuItems = menuItems.filter((m) => m.category_id === requestedCatId);
    }

    if (req.query && (req.query.is_veg === 'true' || req.query.is_veg === 'false')) {
      const wantVeg = req.query.is_veg === 'true';
      menuItems = menuItems.filter((m) => m.is_veg === wantVeg);
    }

    const queried = applyListQuery(menuItems, {
      search: req.query?.search,
      searchFields: ['name', 'description'],
      sort: req.query?.sort,
      order: req.query?.order,
      allowedSortFields: ['name', 'price', 'category_id', 'id']
    });

    return res.json({
      table_id: table.id,
      qr_code_key: table.qr_code_key,
      isRestricted,
      assignedCategoryIds,
      categories,
      menuItems: queried.items
    });
  } catch (err) {
    return serverError(res, err, 'GET /customer/table/:qr_code_key/menu');
  }
}

async function getBillById(req, res) {
  const billId = parsePositiveInt(req.params.id);
  if (!billId) return res.status(400).json({ success: false, error: 'Invalid bill ID' });

  try {
    const bill = await db.getBillById(billId);
    if (!bill) return res.status(404).json({ success: false, error: 'Bill not found' });

    const authCheck = await authorizeBillRead(req, bill);
    if (!authCheck.ok) {
      return res.status(authCheck.status).json({ success: false, error: authCheck.error });
    }

    const items = await db.getBillItems(billId);
    return res.json({ bill, items });
  } catch (err) {
    return serverError(res, err, 'GET /customer/bill/:id');
  }
}

async function placeOrder(req, res) {
  const { table_id, items } = req.body;
  try {
    const credCheck = await verifyCustomerTableCredential(req, table_id);
    if (!credCheck.ok) {
      return res.status(credCheck.status).json({ success: false, error: credCheck.error });
    }

    const validated = await orderService.validateOrderForTable(table_id, items);
    if (validated.error) return res.status(validated.errorStatus).json({ success: false, error: validated.error });
    const { tableObj, floor, validatedLines } = validated;

    const { order, items: insertedItems, bill } = await db.createOrderWithItems(tableObj.id, validatedLines, 'customer');

    await db.createNotification(
      tableObj.id,
      'new_order',
      order.id,
      `New Order placed at ${floor ? floor.name : ''} - ${tableObj.name}. Items: ${insertedItems.length}`
    );

    return res.status(201).json({ success: true, order_id: order.id, bill_id: bill.id, bill });
  } catch (err) {
    return serverError(res, err, 'POST /customer/order');
  }
}

async function callWaiter(req, res) {
  const { table_id } = req.body;
  try {
    const credCheck = await verifyCustomerTableCredential(req, table_id);
    if (!credCheck.ok) {
      return res.status(credCheck.status).json({ success: false, error: credCheck.error });
    }

    const table = await db.getTableById(table_id);
    if (!table) return res.status(404).json({ success: false, error: 'Table not found' });
    if (table.status !== 'active') return res.status(403).json({ success: false, error: 'This table is currently disabled.' });

    const floor = await db.getFloorById(table.floor_id);
    if (floor && floor.status !== 'active') {
      return res.status(403).json({ success: false, error: 'This dining section is currently closed.' });
    }

    const notif = await db.createNotification(
      table_id,
      'call_waiter',
      null,
      `Assistance requested at ${floor ? floor.name : ''} - ${table.name}`
    );

    return res.status(201).json({ success: true, notification: notif });
  } catch (err) {
    return serverError(res, err, 'POST /customer/call-waiter');
  }
}

async function requestBill(req, res) {
  const { table_id } = req.body;
  try {
    const credCheck = await verifyCustomerTableCredential(req, table_id);
    if (!credCheck.ok) {
      return res.status(credCheck.status).json({ success: false, error: credCheck.error });
    }

    const result = await orderService.requestBillForTable(table_id);
    if (result.error) {
      return res.status(result.errorStatus).json({ success: false, error: result.error });
    }
    if (result.alreadyRequested) {
      return res.json({ success: true, already_requested: true, bill: result.bill });
    }
    return res.json({ success: true, notification: result.notification, bill: result.bill });
  } catch (err) {
    return serverError(res, err, 'POST /customer/request-bill');
  }
}

function getProfile(req, res) {
  return res.json({ success: true, customer: req.user });
}

module.exports = {
  getTableByQr,
  getTableMenu,
  getBillById,
  placeOrder,
  callWaiter,
  requestBill,
  getProfile
};
