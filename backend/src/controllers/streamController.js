const db = require('../database/mysqlDb');
const sqliteDemoService = require('../services/sqliteDemoService');
const streamService = require('../services/streamService');
const revenueAnalyticsService = require('../services/revenueAnalyticsService');
const { serverError } = require('../middleware/security');
const { parsePositiveInt } = require('../utils/response');
const { pipeline, RecordArrayReadable, CsvRowTransform } = require('../utils/streamHelper');

async function exportOrdersCsvStream(req, res) {
  const source = req.query && req.query.source === 'sqlite' ? 'sqlite' : 'mysql';
  const limit = Math.min(parsePositiveInt(req.query?.limit) || 5000, 10000);

  try {
    if (source === 'sqlite') {
      const orders = sqliteDemoService.listJoinedOrders();
      const filename = `the-copper-pot-sqlite-orders-${Date.now()}.csv`;
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
      const columns = [
        { header: 'Order ID', key: 'id' },
        { header: 'Order Code', key: 'order_code' },
        { header: 'Table', key: 'table_label' },
        { header: 'Customer', key: 'customer_name' },
        { header: 'Status', key: 'status' },
        { header: 'Line Count', key: 'line_count' },
        { header: 'Total Qty', key: 'total_quantity' },
        { header: 'Total Amount (INR)', key: 'total_amount' },
        { header: 'Created At', key: 'created_at' }
      ];
      await pipeline(new RecordArrayReadable(orders), new CsvRowTransform(columns), res);
      return;
    }

    let startEpoch = null;
    let endExclusiveEpoch = null;
    if (req.query && (req.query.startDate || req.query.endDate || req.query.period)) {
      const cfg = revenueAnalyticsService.resolvePeriodConfig(req.query);
      if (cfg.error) {
        return res.status(400).json({ success: false, error: cfg.error });
      }
      const epochs = revenueAnalyticsService.istRangeToEpochs(cfg.startDate, cfg.endDate);
      startEpoch = epochs.startEpoch;
      endExclusiveEpoch = epochs.endExclusiveEpoch;
    }

    await streamService.streamOrdersCsvToResponse({ startEpoch, endExclusiveEpoch, limit }, res);
  } catch (err) {
    if (!res.headersSent) {
      return serverError(res, err, 'GET /streams/orders/export');
    }
    res.destroy(err);
  }
}

async function importOrdersCsvStream(req, res) {
  try {
    let buffer = null;
    if (req.file && req.file.buffer) {
      buffer = req.file.buffer;
    } else if (req.body && typeof req.body.csv === 'string' && req.body.csv.trim()) {
      buffer = Buffer.from(req.body.csv, 'utf8');
    }

    if (!buffer) {
      return res.status(400).json({
        success: false,
        error: 'Provide a CSV file upload (field: file) or JSON { "csv": "..." }'
      });
    }

    const saveToSqlite =
      (req.query && req.query.saveToSqlite === 'true') ||
      (req.body && req.body.saveToSqlite === true);

    const summary = await streamService.processOrderCsvStream({
      buffer,
      saveToSqlite: Boolean(saveToSqlite)
    });

    return res.status(200).json({
      success: true,
      message: 'CSV processed via Node.js Readable -> Transform -> Duplex -> Writable stream pipeline',
      ...summary
    });
  } catch (err) {
    return serverError(res, err, 'POST /streams/orders/import');
  }
}

async function transformOrdersStreamDemo(req, res) {
  const records = req.body && Array.isArray(req.body.records) ? req.body.records : null;
  if (!records || records.length === 0) {
    return res.status(400).json({ success: false, error: 'Provide a non-empty records array' });
  }
  try {
    const result = await streamService.transformRecordsViaAsyncIteration(records);
    return res.json({ success: true, ...result });
  } catch (err) {
    return serverError(res, err, 'POST /streams/orders/transform');
  }
}

module.exports = {
  exportOrdersCsvStream,
  importOrdersCsvStream,
  transformOrdersStreamDemo
};
