// ------------------------------------------------------------------
// Module 6: File Handling, Asynchronous fs.promises Operations & Buffers
// Provides safe path resolution, CRUD file ops, and Buffer/magic-byte
// signature inspection.
// ------------------------------------------------------------------
const fs = require('fs');
const fsp = require('fs/promises');
const path = require('path');
const crypto = require('crypto');
const { httpError } = require('../middleware/security');

const ALLOWED_CATEGORIES = new Set(['images', 'documents']);

function getUploadRoot() {
  const backendRoot = path.resolve(__dirname, '..', '..');
  const raw = process.env.UPLOAD_DIRECTORY || './uploads';
  return path.isAbsolute(raw) ? raw : path.resolve(backendRoot, raw);
}

async function ensureUploadDirs() {
  const root = getUploadRoot();
  await fsp.mkdir(path.join(root, 'images'), { recursive: true });
  await fsp.mkdir(path.join(root, 'documents'), { recursive: true });
  return root;
}

function resolveSafeUploadPath(category, filename) {
  if (!ALLOWED_CATEGORIES.has(category)) {
    throw httpError(400, 'Invalid file category');
  }
  const cleanName = path.basename(String(filename || '').trim());
  if (!cleanName || cleanName !== String(filename || '').trim() || cleanName.startsWith('.')) {
    throw httpError(400, 'Invalid filename');
  }
  const baseDir = path.resolve(getUploadRoot(), category);
  const resolved = path.resolve(baseDir, cleanName);
  if (!resolved.startsWith(baseDir + path.sep)) {
    throw httpError(400, 'Unsafe file path rejected');
  }
  return resolved;
}

function generateSafeFilename(originalName, forcedExt = null) {
  const rawExt = path.extname(String(originalName || '')).toLowerCase();
  const ext = forcedExt || (/^\.[a-z0-9]{1,8}$/.test(rawExt) ? rawExt : '.bin');
  const base = path
    .basename(String(originalName || 'file'), rawExt)
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40) || 'file';
  return `${base}-${Date.now()}-${crypto.randomBytes(4).toString('hex')}${ext}`;
}

function detectMagicType(buffer) {
  if (!Buffer.isBuffer(buffer) || buffer.length === 0) return 'empty';
  if (buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return 'image/jpeg';
  }
  if (
    buffer.length >= 8 &&
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47 &&
    buffer[4] === 0x0d &&
    buffer[5] === 0x0a &&
    buffer[6] === 0x1a &&
    buffer[7] === 0x0a
  ) {
    return 'image/png';
  }
  if (
    buffer.length >= 12 &&
    buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buffer.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    return 'image/webp';
  }
  if (buffer.length >= 4 && buffer.subarray(0, 4).toString('ascii') === '%PDF') {
    return 'application/pdf';
  }
  if (
    (buffer.length >= 2 && buffer[0] === 0x4d && buffer[1] === 0x5a) || // PE/EXE MZ
    (buffer.length >= 4 && buffer[0] === 0x7f && buffer.subarray(1, 4).toString('ascii') === 'ELF') ||
    (buffer.length >= 2 && buffer.subarray(0, 2).toString('ascii') === '#!')
  ) {
    return 'executable/blocked';
  }
  if (!buffer.includes(0x00)) {
    return 'text/plain';
  }
  return 'application/octet-stream';
}

function inspectBuffer(input) {
  const buf = Buffer.isBuffer(input) ? input : Buffer.from(String(input ?? ''), 'utf8');
  const headerSlice = buf.subarray(0, Math.min(16, buf.length));
  const padded = Buffer.alloc(16);
  headerSlice.copy(padded);

  return {
    byteLength: buf.length,
    detectedType: detectMagicType(buf),
    hexPreview: headerSlice.toString('hex'),
    paddedHeaderHex: padded.toString('hex'),
    base64Preview: buf.subarray(0, Math.min(64, buf.length)).toString('base64'),
    utf8Preview: buf.subarray(0, Math.min(200, buf.length)).toString('utf8')
  };
}

async function verifyUploadedFileSignature(filePath, expectedKinds) {
  const fh = await fsp.open(filePath, 'r');
  try {
    const headerBuf = Buffer.alloc(64);
    const { bytesRead } = await fh.read(headerBuf, 0, 64, 0);
    const actualBuf = headerBuf.subarray(0, bytesRead);
    const detected = detectMagicType(actualBuf);
    if (!expectedKinds.includes(detected)) {
      throw httpError(400, `Uploaded file contents (${detected}) do not match allowed file types`);
    }
    return { detectedType: detected, headerHex: actualBuf.subarray(0, 16).toString('hex') };
  } finally {
    await fh.close();
  }
}

async function createFile(category, filename, content) {
  await ensureUploadDirs();
  const fullPath = resolveSafeUploadPath(category, filename);
  const buf = Buffer.isBuffer(content) ? content : Buffer.from(String(content), 'utf8');
  await fsp.writeFile(fullPath, buf);
  const stats = await fsp.stat(fullPath);
  return { category, filename: path.basename(fullPath), size: stats.size, url: `/uploads/${category}/${path.basename(fullPath)}` };
}

async function readFileBuffer(category, filename) {
  const fullPath = resolveSafeUploadPath(category, filename);
  try {
    const [buffer, stats] = await Promise.all([fsp.readFile(fullPath), fsp.stat(fullPath)]);
    return { buffer, stats, fullPath };
  } catch (err) {
    if (err.code === 'ENOENT') throw httpError(404, 'File not found');
    throw err;
  }
}

async function updateFileText(category, filename, content, { append = false } = {}) {
  const fullPath = resolveSafeUploadPath(category, filename);
  try {
    await fsp.access(fullPath, fs.constants.F_OK);
  } catch {
    throw httpError(404, 'File not found');
  }
  const buf = Buffer.from(String(content), 'utf8');
  if (append) {
    await fsp.appendFile(fullPath, buf);
  } else {
    await fsp.writeFile(fullPath, buf);
  }
  const stats = await fsp.stat(fullPath);
  return { category, filename, size: stats.size, updatedAt: stats.mtime };
}

async function deleteFile(category, filename) {
  const fullPath = resolveSafeUploadPath(category, filename);
  try {
    await fsp.unlink(fullPath);
    return true;
  } catch (err) {
    if (err.code === 'ENOENT') throw httpError(404, 'File not found');
    throw err;
  }
}

async function listDirectoryFiles(category) {
  await ensureUploadDirs();
  if (!ALLOWED_CATEGORIES.has(category)) {
    throw httpError(400, 'Invalid file category');
  }
  const dir = path.join(getUploadRoot(), category);
  const entries = await fsp.readdir(dir, { withFileTypes: true });
  const results = [];
  for (const entry of entries) {
    if (!entry.isFile() || entry.name.startsWith('.')) continue;
    const stats = await fsp.stat(path.join(dir, entry.name));
    results.push({
      category,
      filename: entry.name,
      size: stats.size,
      url: `/uploads/${category}/${entry.name}`,
      modifiedAt: stats.mtime
    });
  }
  results.sort((a, b) => new Date(b.modifiedAt) - new Date(a.modifiedAt));
  return results;
}

module.exports = {
  getUploadRoot,
  ensureUploadDirs,
  resolveSafeUploadPath,
  generateSafeFilename,
  detectMagicType,
  inspectBuffer,
  verifyUploadedFileSignature,
  createFile,
  readFileBuffer,
  updateFileText,
  deleteFile,
  listDirectoryFiles
};
