const fs = require('fs');
const { Readable } = require('stream');
const db = require('../database/mysqlDb');
const sqliteDemoService = require('./sqliteDemoService');
const revenueAnalyticsService = require('./revenueAnalyticsService');
const {
  pipeline,
  RecordArrayReadable,
  CsvRowTransform,
  CsvLineParserTransform,
  OrderEnrichmentDuplex,
  RecordProcessorWritable
} = require('../utils/streamHelper');

const ORDER_EXPORT_COLUMNS = [
  { header: 'Order ID', key: 'order_id' },
  { header: 'Bill ID', key: 'bill_id' },
  { header: 'Order Status', key: 'order_status' },
  { header: 'Bill Status', key: 'bill_status' },
  { header: 'Floor', key: 'floor_name' },
  { header: 'Table', key: 'table_name' },
  { header: 'Placed By', key: 'placed_by' },
  { header: 'Dish', key: 'item_name' },
  { header: 'Variant', key: 'variant_label' },
  { header: 'Quantity', key: 'quantity' },
  { header: 'Unit Price (INR)', key: 'price_at_order' },
  { header: 'Item Status', key: 'item_status' },
  { header: 'Payment Method', key: 'payment_method' },
  { header: 'Bill Grand Total (INR)', key: 'grand_total' },
  {
    header: 'Created At',
    key: 'created_at',
    format: (v) => (v ? new Date(v).toISOString() : '')
  }
];

async function streamRevenueCsvToResponse(config, res) {
  const { filename, headers, records } = await revenueAnalyticsService.getRevenueCsvRows(config);
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);

  const readable = new RecordArrayReadable(records);
  const transformer = new CsvRowTransform(headers, { includeHeader: true });
  await pipeline(readable, transformer, res);
  return { filename, rows: transformer.rowCount };
}

async function streamOrdersCsvToResponse({ startEpoch = null, endExclusiveEpoch = null, limit = 5000 } = {}, res) {
  const rows = await db.getOrderExportRows({ startEpoch, endExclusiveEpoch, limit });
  const filename = `the-copper-pot-orders-export-${Date.now()}.csv`;
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);

  const readable = new RecordArrayReadable(rows);
  const transformer = new CsvRowTransform(ORDER_EXPORT_COLUMNS, { includeHeader: true });
  await pipeline(readable, transformer, res);
  return { filename, rows: transformer.rowCount };
}

// Streams a CSV file (from disk path or Buffer) through:
// Readable -> CsvLineParserTransform -> OrderEnrichmentDuplex -> RecordProcessorWritable
async function processOrderCsvStream({ filePath = null, buffer = null, saveToSqlite = false, maxPreview = 25 }) {
  const sourceReadable = filePath
    ? fs.createReadStream(filePath, { highWaterMark: 16 * 1024 })
    : Readable.from(buffer);

  const parser = new CsvLineParserTransform();
  const duplex = new OrderEnrichmentDuplex({ gstRate: 0.05 });
  const preview = [];
  const groupedByTable = new Map();

  const sink = new RecordProcessorWritable(async (enriched) => {
    if (preview.length < maxPreview) {
      preview.push(enriched);
    }
    if (saveToSqlite) {
      const tableKey = String(enriched.table_label || enriched.table_name || 'Imported Table').trim();
      const list = groupedByTable.get(tableKey) || [];
      list.push({
        item_name: String(enriched.item_name || enriched.dish || 'Imported Item').trim(),
        quantity: enriched.quantity,
        unit_price: enriched.unit_price > 0 ? enriched.unit_price : 1
      });
      groupedByTable.set(tableKey, list);
    }
  });

  await pipeline(sourceReadable, parser, duplex, sink);

  const createdSqliteOrders = [];
  if (saveToSqlite) {
    for (const [tableLabel, items] of groupedByTable.entries()) {
      const created = sqliteDemoService.createOrder({
        table_label: tableLabel,
        customer_name: 'CSV Stream Import',
        items
      });
      createdSqliteOrders.push(created.id);
    }
  }

  return {
    rowsParsed: parser.parsedRows,
    rowsProcessed: duplex.processedCount,
    rowsWritten: sink.writtenCount,
    totalGross: duplex.totalGross,
    createdSqliteOrderIds: createdSqliteOrders,
    preview
  };
}

// Async stream iteration demonstration (for await ... of)
async function transformRecordsViaAsyncIteration(records) {
  const source = new RecordArrayReadable(records);
  const duplex = new OrderEnrichmentDuplex({ gstRate: 0.05 });
  source.pipe(duplex);

  const output = [];
  for await (const item of duplex) {
    output.push(item);
  }
  return {
    count: output.length,
    totalGross: duplex.totalGross,
    items: output
  };
}

module.exports = {
  ORDER_EXPORT_COLUMNS,
  streamRevenueCsvToResponse,
  streamOrdersCsvToResponse,
  processOrderCsvStream,
  transformRecordsViaAsyncIteration
};
