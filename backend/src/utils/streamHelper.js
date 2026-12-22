// ------------------------------------------------------------------
// Module 7: Node.js Streams & Data Processing
// Genuine implementations of Readable, Writable, Duplex, and Transform
// streams with backpressure, piping (stream.pipeline), Buffer chunking,
// async iteration, and stream error handling.
// ------------------------------------------------------------------
const { Readable, Writable, Duplex, Transform } = require('stream');
const { pipeline } = require('stream/promises');

function escapeCsvCell(val) {
  const s = String(val === null || val === undefined ? '' : val);
  const safe = /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
  if (/[",\r\n]/.test(safe)) {
    return `"${safe.replace(/"/g, '""')}"`;
  }
  return safe;
}

// 1. READABLE STREAM: streams array/cursor records incrementally with backpressure
class RecordArrayReadable extends Readable {
  constructor(records, { batchSize = 50, ...opts } = {}) {
    super({ objectMode: true, highWaterMark: batchSize, ...opts });
    this._records = Array.isArray(records) ? records : [];
    this._index = 0;
  }

  _read() {
    while (this._index < this._records.length) {
      const item = this._records[this._index++];
      if (!this.push(item)) {
        // Respect downstream backpressure signal
        return;
      }
    }
    this.push(null);
  }
}

// 2. TRANSFORM STREAM: converts object rows or arrays into UTF-8 CSV Buffer chunks
class CsvRowTransform extends Transform {
  constructor(columns, { includeHeader = true, ...opts } = {}) {
    super({ writableObjectMode: true, readableObjectMode: false, ...opts });
    this.columns = columns; // [{ header, key }] or string[]
    this.includeHeader = includeHeader;
    this._headerWritten = false;
    this.rowCount = 0;
  }

  _transform(record, encoding, callback) {
    try {
      let out = '';
      if (this.includeHeader && !this._headerWritten) {
        const headers = this.columns.map((c) => (typeof c === 'string' ? c : c.header));
        out += headers.map(escapeCsvCell).join(',') + '\r\n';
        this._headerWritten = true;
      }

      const cells = Array.isArray(record)
        ? record
        : this.columns.map((c) => {
            const key = typeof c === 'string' ? c : c.key;
            return typeof c === 'object' && typeof c.format === 'function'
              ? c.format(record[key], record)
              : record[key];
          });

      out += cells.map(escapeCsvCell).join(',') + '\r\n';
      this.rowCount += 1;
      callback(null, Buffer.from(out, 'utf8'));
    } catch (err) {
      callback(err);
    }
  }

  _flush(callback) {
    if (this.includeHeader && !this._headerWritten) {
      const headers = this.columns.map((c) => (typeof c === 'string' ? c : c.header));
      this.push(Buffer.from(headers.map(escapeCsvCell).join(',') + '\r\n', 'utf8'));
      this._headerWritten = true;
    }
    callback();
  }
}

// 3. TRANSFORM STREAM: parses streaming CSV Buffer chunks line-by-line into objects
class CsvLineParserTransform extends Transform {
  constructor(opts = {}) {
    super({ writableObjectMode: false, readableObjectMode: true, ...opts });
    this._remainder = '';
    this._headers = null;
    this.parsedRows = 0;
  }

  static splitCsvLine(line) {
    const cells = [];
    let current = '';
    let inQuotes = false;
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (inQuotes) {
        if (ch === '"' && line[i + 1] === '"') {
          current += '"';
          i++;
        } else if (ch === '"') {
          inQuotes = false;
        } else {
          current += ch;
        }
      } else if (ch === '"') {
        inQuotes = true;
      } else if (ch === ',') {
        cells.push(current.trim());
        current = '';
      } else {
        current += ch;
      }
    }
    cells.push(current.trim());
    return cells;
  }

  _processLine(rawLine) {
    const line = rawLine.replace(/\r$/, '');
    if (!line.trim()) return;
    const cells = CsvLineParserTransform.splitCsvLine(line);
    if (!this._headers) {
      this._headers = cells;
      return;
    }
    const obj = {};
    for (let i = 0; i < this._headers.length; i++) {
      obj[this._headers[i]] = cells[i] !== undefined ? cells[i] : '';
    }
    this.parsedRows += 1;
    this.push(obj);
  }

  _transform(chunk, encoding, callback) {
    try {
      this._remainder += chunk.toString('utf8');
      const lines = this._remainder.split('\n');
      this._remainder = lines.pop() || '';
      for (const line of lines) {
        this._processLine(line);
      }
      callback();
    } catch (err) {
      callback(err);
    }
  }

  _flush(callback) {
    try {
      if (this._remainder.trim()) {
        this._processLine(this._remainder);
      }
      this._remainder = '';
      callback();
    } catch (err) {
      callback(err);
    }
  }
}

// 4. DUPLEX STREAM: ingests raw order records, validates & enriches GST/totals,
// and exposes transformed records on its readable side.
class OrderEnrichmentDuplex extends Duplex {
  constructor({ gstRate = 0.05, ...opts } = {}) {
    super({ objectMode: true, ...opts });
    this.gstRate = gstRate;
    this._bufferQueue = [];
    this._reading = false;
    this._endedWritable = false;
    this.processedCount = 0;
    this.totalGross = 0;
  }

  _write(record, encoding, callback) {
    try {
      const qty = Number(record.quantity || 1);
      const unitPrice = Number(record.unit_price ?? record.price_at_order ?? 0);
      if (!Number.isFinite(qty) || qty <= 0 || !Number.isFinite(unitPrice) || unitPrice < 0) {
        return callback(new Error(`Invalid streamed order record: ${JSON.stringify(record)}`));
      }
      const lineSubtotal = Math.round(qty * unitPrice * 100) / 100;
      const lineGst = Math.round(lineSubtotal * this.gstRate * 100) / 100;
      const lineGross = Math.round((lineSubtotal + lineGst) * 100) / 100;

      this.processedCount += 1;
      this.totalGross = Math.round((this.totalGross + lineGross) * 100) / 100;

      this._bufferQueue.push({
        ...record,
        quantity: qty,
        unit_price: unitPrice,
        line_subtotal: lineSubtotal,
        line_gst: lineGst,
        line_gross: lineGross
      });
      this._drainQueue();
      callback();
    } catch (err) {
      callback(err);
    }
  }

  _final(callback) {
    this._endedWritable = true;
    this._drainQueue();
    callback();
  }

  _read() {
    this._reading = true;
    this._drainQueue();
  }

  _drainQueue() {
    while (this._reading && this._bufferQueue.length > 0) {
      const next = this._bufferQueue.shift();
      if (!this.push(next)) {
        this._reading = false;
        return;
      }
    }
    if (this._endedWritable && this._bufferQueue.length === 0) {
      this.push(null);
    }
  }
}

// 5. WRITABLE STREAM: processes streamed records via an async batch/row handler
class RecordProcessorWritable extends Writable {
  constructor(onRecord, opts = {}) {
    super({ objectMode: true, ...opts });
    this.onRecord = onRecord;
    this.writtenCount = 0;
  }

  async _write(record, encoding, callback) {
    try {
      await this.onRecord(record, this.writtenCount);
      this.writtenCount += 1;
      callback();
    } catch (err) {
      callback(err);
    }
  }
}

module.exports = {
  pipeline,
  escapeCsvCell,
  RecordArrayReadable,
  CsvRowTransform,
  CsvLineParserTransform,
  OrderEnrichmentDuplex,
  RecordProcessorWritable
};
