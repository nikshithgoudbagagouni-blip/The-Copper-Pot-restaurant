const db = require('../database/mysqlDb');
const orderService = require('../services/orderService');
const revenueAnalyticsService = require('../services/revenueAnalyticsService');
const streamService = require('../services/streamService');
const { serverError } = require('../middleware/security');
const { parsePositiveInt, applyListQuery, sendPaginated } = require('../utils/response');

function getNetworkInfo(req, res) {
  const configuredUrl = (process.env.PUBLIC_APP_URL || '').trim().replace(/\/+$/, '');
  const frontendPort = parseInt(process.env.FRONTEND_PORT, 10) || 5173;
  const candidates = orderService.detectLanCandidates();
  const primaryIp = candidates.length > 0 ? candidates[0].address : null;
  const qrBaseUrl = configuredUrl || (primaryIp ? `http://${primaryIp}:${frontendPort}` : null);

  return res.json({
    qrBaseUrl,
    lanIp: primaryIp,
    frontendPort,
    configured: Boolean(configuredUrl),
    candidates
  });
}

async function getDashboard(req, res) {
  try {
    const todayIst = revenueAnalyticsService.getTodayIstDateStr();
    const { startEpoch, endExclusiveEpoch } = revenueAnalyticsService.istRangeToEpochs(todayIst, todayIst);
    const metrics = await db.getAdminDashboardMetrics(startEpoch, endExclusiveEpoch);
    return res.json(metrics);
  } catch (err) {
    return serverError(res, err, 'GET /admin/dashboard');
  }
}

async function getNotifications(req, res) {
  try {
    const list = await db.getNotifications();
    return res.json(list);
  } catch (err) {
    return serverError(res, err, 'GET /admin/notifications');
  }
}

async function acknowledgeNotification(req, res) {
  const notifId = parsePositiveInt(req.params.id);
  if (!notifId) return res.status(400).json({ success: false, error: 'Invalid notification ID' });

  try {
    const updated = await db.acknowledgeNotification(notifId);
    if (!updated) return res.status(404).json({ success: false, error: 'Notification not found' });
    return res.json({ success: true, notification: updated });
  } catch (err) {
    return serverError(res, err, 'POST /admin/notifications/acknowledge/:id');
  }
}

async function getOrders(req, res) {
  const filter = req.query && req.query.filter === 'active' ? 'active' : 'all';
  const rawLimit = req.query && req.query.limit ? parsePositiveInt(req.query.limit) : 100;
  const limit = rawLimit ? Math.min(rawLimit, 250) : 100;

  try {
    const [orders, counts] = await Promise.all([
      db.getRecentOrders({ activeOnly: filter === 'active', limit }),
      db.getItemStatusCounts()
    ]);
    return res.json({ orders, counts });
  } catch (err) {
    return serverError(res, err, 'GET /admin/orders');
  }
}

async function getBills(req, res) {
  try {
    const [bills, tables, floors] = await Promise.all([
      db.getBills(),
      db.getTables(),
      db.getFloors()
    ]);

    let formatted = bills.map((b) => {
      const table = tables.find((t) => t.id === b.table_id);
      const floor = table ? floors.find((f) => f.id === table.floor_id) : null;
      const origin = table ? `${table.name} (${floor ? floor.name : ''})` : 'Dine In';
      return {
        ...b,
        origin,
        table_number: table ? table.table_number : null,
        table_name: table ? table.name : null,
        floor_name: floor ? floor.name : null
      };
    });

    const { status, payment_method, search, sort, order, page, limit } = req.query || {};
    if (status) {
      formatted = formatted.filter((b) => b.status === status);
    }
    if (payment_method) {
      formatted = formatted.filter((b) => String(b.payment_method || '').toLowerCase() === String(payment_method).toLowerCase());
    }

    const processed = applyListQuery(formatted, {
      search,
      searchFields: ['origin', 'table_name', 'floor_name', 'closed_by', 'payment_method'],
      sort,
      order,
      allowedSortFields: ['id', 'grand_total', 'created_at', 'closed_at', 'status'],
      page,
      limit
    });

    if (processed.paginated) {
      return sendPaginated(res, processed.items, processed.meta);
    }
    return res.json(processed.items);
  } catch (err) {
    return serverError(res, err, 'GET /admin/bills');
  }
}

async function getBillById(req, res) {
  const billId = parsePositiveInt(req.params.id);
  if (!billId) return res.status(400).json({ success: false, error: 'Invalid bill ID' });

  try {
    const bill = await db.getBillById(billId);
    if (!bill) return res.status(404).json({ success: false, error: 'Bill not found' });

    const tableDetail = bill.table_id ? await db.getTableById(bill.table_id) : null;
    const floorDetail = tableDetail ? await db.getFloorById(tableDetail.floor_id) : null;
    const rawItems = await db.getBillItems(billId);
    const items = rawItems.map((oi) => ({ ...oi, rate: oi.price_at_order }));

    return res.json({ bill, table: tableDetail, floor: floorDetail, items });
  } catch (err) {
    return serverError(res, err, 'GET /admin/bills/:id');
  }
}

async function closeBill(req, res) {
  const billId = parsePositiveInt(req.params.id);
  if (!billId) return res.status(400).json({ success: false, error: 'Invalid bill ID' });

  const paymentMethod = req.body.payment_method || 'cash';
  try {
    const result = await db.closeBill(billId, paymentMethod, req.user.name || 'Admin');
    if (result.notFound) return res.status(404).json({ success: false, error: 'Bill not found' });
    if (result.alreadyPaid) {
      return res.status(409).json({ success: false, error: 'This bill has already been paid and closed.', bill: result.bill });
    }
    return res.json({ success: true, bill: result.bill });
  } catch (err) {
    return serverError(res, err, 'POST /admin/bills/:id/close');
  }
}

async function getRevenueAnalytics(req, res) {
  const config = revenueAnalyticsService.resolvePeriodConfig(req.query);
  if (config.error) {
    return res.status(400).json({ success: false, error: config.error });
  }

  try {
    const report = await revenueAnalyticsService.computeRevenueAnalytics(config);
    return res.json(report);
  } catch (err) {
    return serverError(res, err, 'GET /admin/revenue-analytics');
  }
}

async function exportRevenueAnalytics(req, res) {
  const config = revenueAnalyticsService.resolvePeriodConfig(req.query);
  if (config.error) {
    return res.status(400).json({ success: false, error: config.error });
  }

  try {
    await streamService.streamRevenueCsvToResponse(config, res);
  } catch (err) {
    if (!res.headersSent) {
      return serverError(res, err, 'GET /admin/revenue-analytics/export');
    }
    res.destroy(err);
  }
}

module.exports = {
  getNetworkInfo,
  getDashboard,
  getNotifications,
  acknowledgeNotification,
  getOrders,
  getBills,
  getBillById,
  closeBill,
  getRevenueAnalytics,
  exportRevenueAnalytics
};
