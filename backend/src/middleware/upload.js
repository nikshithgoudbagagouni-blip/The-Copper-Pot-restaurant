const fs = require('fs');
const path = require('path');
const multer = require('multer');
const { httpError } = require('./security');
const fileHelper = require('../utils/fileHelper');

const IMAGE_MIME_MAP = {
  'image/jpeg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp'
};

const DOC_MIME_MAP = {
  'text/plain': '.txt',
  'text/csv': '.csv',
  'application/csv': '.csv',
  'application/json': '.json',
  'application/pdf': '.pdf'
};

function createDiskStorage(category, mimeMap) {
  return multer.diskStorage({
    destination(req, file, cb) {
      const target = path.join(fileHelper.getUploadRoot(), category);
      fs.mkdirSync(target, { recursive: true });
      cb(null, target);
    },
    filename(req, file, cb) {
      const forcedExt = mimeMap[file.mimetype] || null;
      cb(null, fileHelper.generateSafeFilename(file.originalname, forcedExt));
    }
  });
}

const uploadMenuImage = multer({
  storage: createDiskStorage('images', IMAGE_MIME_MAP),
  limits: { fileSize: 2 * 1024 * 1024, files: 1 },
  fileFilter(req, file, cb) {
    if (!IMAGE_MIME_MAP[file.mimetype]) {
      return cb(httpError(400, 'Invalid image type. Allowed: JPEG, PNG, WEBP'));
    }
    return cb(null, true);
  }
});

const uploadDocument = multer({
  storage: createDiskStorage('documents', DOC_MIME_MAP),
  limits: { fileSize: 5 * 1024 * 1024, files: 1 },
  fileFilter(req, file, cb) {
    const ext = path.extname(file.originalname || '').toLowerCase();
    const blockedExts = new Set(['.exe', '.bat', '.cmd', '.sh', '.ps1', '.js', '.mjs', '.cjs', '.php', '.dll']);
    if (blockedExts.has(ext) || !DOC_MIME_MAP[file.mimetype]) {
      return cb(httpError(400, 'Invalid document type. Allowed: TXT, CSV, JSON, PDF'));
    }
    return cb(null, true);
  }
});

const uploadMemoryCsv = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024, files: 1 },
  fileFilter(req, file, cb) {
    const ext = path.extname(file.originalname || '').toLowerCase();
    if (ext !== '.csv' && file.mimetype !== 'text/csv' && file.mimetype !== 'application/csv' && file.mimetype !== 'text/plain') {
      return cb(httpError(400, 'Only CSV files are allowed for stream import'));
    }
    return cb(null, true);
  }
});

module.exports = {
  uploadMenuImage,
  uploadDocument,
  uploadMemoryCsv
};
