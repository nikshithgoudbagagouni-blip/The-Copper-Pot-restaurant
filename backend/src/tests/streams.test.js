const fs = require('fs');
const fsp = require('fs/promises');
const os = require('os');
const path = require('path');
const request = require('supertest');
const {
  pipeline,
  RecordArrayReadable,
  CsvRowTransform,
  CsvLineParserTransform,
  OrderEnrichmentDuplex,
  RecordProcessorWritable
} = require('../utils/streamHelper');
const streamService = require('../services/streamService');

jest.mock('../database/mysqlDb', () => {
  const actual = jest.requireActual('../database/mysqlDb');
  return {
    ...actual,
    ping: jest.fn(async () => true),
    getDbStatus: jest.fn(() => ({ mode: 'mysql', connected: true, database: 'test_db', host: 'localhost' })),
    getStaffById: jest.fn(async (id) => (id === 1 ? { id: 1, name: 'Admin', role: 'admin', status: 'active' } : null)),
    isTokenRevoked: jest.fn(async () => false),
    getRevenueSummaryForRange: jest.fn(async () => ({
      paidBills: 2,
      netRevenue: 1000,
      totalCgst: 25,
      totalSgst: 25,
      totalGst: 50,
      grossRevenue: 1050,
      averageBillValue: 500,
      paymentMethods: { cash: 450, card: 0, upi: 600, cashCount: 1, cardCount: 0, upiCount: 1 }
    })),
    getDailyRevenueBreakdown: jest.fn(async () => [])
  };
});

const authService = require('../services/authService');
const { createApp } = require('../app');

describe('Module 7: Node.js Streams (Readable, Writable, Duplex, Transform, Pipeline, Backpressure)', () => {
  let app;
  let adminToken;

  beforeAll(() => {
    app = createApp();
    adminToken = authService.signAccessToken({ id: 1, name: 'Admin', role: 'admin' });
  });

  test('Piping Readable -> CsvRowTransform -> CsvLineParserTransform -> OrderEnrichmentDuplex -> RecordProcessorWritable handles 2,500 records with backpressure', async () => {
    const records = Array.from({ length: 2500 }, (_, i) => ({
      table_label: `T-${(i % 10) + 1}`,
      item_name: `Dish ${i + 1}`,
      quantity: 2,
      unit_price: 100
    }));

    const readable = new RecordArrayReadable(records, { batchSize: 32 });
    const toCsv = new CsvRowTransform([
      { header: 'table_label', key: 'table_label' },
      { header: 'item_name', key: 'item_name' },
      { header: 'quantity', key: 'quantity' },
      { header: 'unit_price', key: 'unit_price' }
    ]);
    const parser = new CsvLineParserTransform();
    const duplex = new OrderEnrichmentDuplex({ gstRate: 0.05 });

    let totalWritten = 0;
    const writable = new RecordProcessorWritable(async (rec) => {
      totalWritten += 1;
      expect(rec.line_subtotal).toBe(200);
      expect(rec.line_gst).toBe(10);
      expect(rec.line_gross).toBe(210);
    });

    await pipeline(readable, toCsv, parser, duplex, writable);

    expect(toCsv.rowCount).toBe(2500);
    expect(parser.parsedRows).toBe(2500);
    expect(duplex.processedCount).toBe(2500);
    expect(totalWritten).toBe(2500);
    expect(duplex.totalGross).toBe(2500 * 210);
  });

  test('File stream pipeline processes large CSV file from disk without loading all into RAM', async () => {
    const tmpCsv = path.join(os.tmpdir(), `orders-stream-${process.pid}.csv`);
    const lines = ['table_label,item_name,quantity,unit_price'];
    for (let i = 0; i < 500; i++) {
      lines.push(`Table ${i % 5},Chicken Mandi,1,200`);
    }
    await fsp.writeFile(tmpCsv, lines.join('\n'), 'utf8');

    try {
      const result = await streamService.processOrderCsvStream({ filePath: tmpCsv, saveToSqlite: false });
      expect(result.rowsParsed).toBe(500);
      expect(result.rowsProcessed).toBe(500);
      expect(result.rowsWritten).toBe(500);
      expect(result.totalGross).toBe(500 * 210);
    } finally {
      await fsp.unlink(tmpCsv).catch(() => {});
    }
  });

  test('Stream error handling rejects pipeline cleanly on invalid streamed record', async () => {
    const badReadable = new RecordArrayReadable([{ table_label: 'T1', item_name: 'Bad', quantity: -5, unit_price: 100 }]);
    const duplex = new OrderEnrichmentDuplex();
    const sink = new RecordProcessorWritable(async () => {});

    await expect(pipeline(badReadable, duplex, sink)).rejects.toThrow(/Invalid streamed order record/);
  });

  test('Stream HTTP endpoints export CSV and import CSV via Multer + stream pipeline', async () => {
    const exportRes = await request(app)
      .get('/api/streams/orders/export?source=sqlite')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(exportRes.status).toBe(200);
    expect(exportRes.headers['content-type']).toMatch(/text\/csv/);
    expect(exportRes.text).toContain('Order Code');

    const revExport = await request(app)
      .get('/api/admin/revenue-analytics/export?period=daily&date=2026-12-13')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(revExport.status).toBe(200);
    expect(revExport.text).toContain('TOTAL,2,1000.00');

    const csvPayload = 'table_label,item_name,quantity,unit_price\nTable 8,Paneer Mandi,2,300\nTable 8,Lassi,1,90\n';
    const importRes = await request(app)
      .post('/api/streams/orders/import?saveToSqlite=true')
      .set('Authorization', `Bearer ${adminToken}`)
      .attach('file', Buffer.from(csvPayload, 'utf8'), { filename: 'orders.csv', contentType: 'text/csv' });
    expect(importRes.status).toBe(200);
    expect(importRes.body.rowsParsed).toBe(2);
    expect(importRes.body.createdSqliteOrderIds).toHaveLength(1);

    const transformRes = await request(app)
      .post('/api/streams/orders/transform')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ records: [{ item_name: 'Tea', quantity: 2, unit_price: 50 }] });
    expect(transformRes.status).toBe(200);
    expect(transformRes.body.totalGross).toBe(105);
  });
});
