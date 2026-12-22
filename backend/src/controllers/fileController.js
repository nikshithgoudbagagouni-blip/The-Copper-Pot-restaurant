const fsp = require('fs/promises');
const db = require('../database/mysqlDb');
const fileHelper = require('../utils/fileHelper');
const { serverError } = require('../middleware/security');
const { parsePositiveInt } = require('../utils/response');

async function uploadMenuImage(req, res) {
  if (!req.file) {
    return res.status(400).json({ success: false, error: 'Image file is required (field name: image)' });
  }

  try {
    const signature = await fileHelper.verifyUploadedFileSignature(req.file.path, [
      'image/jpeg',
      'image/png',
      'image/webp'
    ]);

    const imageUrl = `/uploads/images/${req.file.filename}`;
    let updatedMenu = null;
    if (req.body && req.body.menu_item_id) {
      const itemId = parsePositiveInt(req.body.menu_item_id);
      if (itemId) {
        updatedMenu = await db.patchMenuItemFields(itemId, { image_url: imageUrl });
      }
    }

    return res.status(201).json({
      success: true,
      file: {
        filename: req.file.filename,
        originalName: req.file.originalname,
        mimetype: req.file.mimetype,
        size: req.file.size,
        url: imageUrl,
        signature
      },
      menuItem: updatedMenu
    });
  } catch (err) {
    await fsp.unlink(req.file.path).catch(() => {});
    return serverError(res, err, 'POST /files/menu-image');
  }
}

async function uploadDocument(req, res) {
  if (!req.file) {
    return res.status(400).json({ success: false, error: 'Document file is required (field name: document)' });
  }

  try {
    const signature = await fileHelper.verifyUploadedFileSignature(req.file.path, [
      'application/pdf',
      'text/plain'
    ]);

    return res.status(201).json({
      success: true,
      file: {
        filename: req.file.filename,
        originalName: req.file.originalname,
        mimetype: req.file.mimetype,
        size: req.file.size,
        url: `/uploads/documents/${req.file.filename}`,
        signature
      }
    });
  } catch (err) {
    await fsp.unlink(req.file.path).catch(() => {});
    return serverError(res, err, 'POST /files/documents');
  }
}

async function createTextDocument(req, res) {
  const { filename, content } = req.body || {};
  if (!filename || content === undefined) {
    return res.status(400).json({ success: false, error: 'filename and content are required' });
  }
  const clean = String(filename).trim();
  if (!/\.(txt|csv|json|md)$/i.test(clean)) {
    return res.status(400).json({ success: false, error: 'Only .txt, .csv, .json, and .md documents can be created' });
  }
  try {
    const created = await fileHelper.createFile('documents', clean, String(content));
    return res.status(201).json({ success: true, file: created });
  } catch (err) {
    return serverError(res, err, 'POST /files/documents/create');
  }
}

async function listFiles(req, res) {
  const category = req.query && req.query.category ? String(req.query.category) : null;
  try {
    if (category) {
      const files = await fileHelper.listDirectoryFiles(category);
      return res.json({ success: true, files });
    }
    const [images, documents] = await Promise.all([
      fileHelper.listDirectoryFiles('images'),
      fileHelper.listDirectoryFiles('documents')
    ]);
    return res.json({ success: true, images, documents });
  } catch (err) {
    return serverError(res, err, 'GET /files');
  }
}

async function readFile(req, res) {
  const { category, filename } = req.params;
  try {
    const { buffer, stats } = await fileHelper.readFileBuffer(category, filename);
    const inspection = fileHelper.inspectBuffer(buffer);
    return res.json({
      success: true,
      category,
      filename,
      size: stats.size,
      modifiedAt: stats.mtime,
      bufferInspection: inspection
    });
  } catch (err) {
    return serverError(res, err, 'GET /files/:category/:filename');
  }
}

async function updateDocument(req, res) {
  const { filename } = req.params;
  const { content, append } = req.body || {};
  if (content === undefined) {
    return res.status(400).json({ success: false, error: 'content is required' });
  }
  if (!/\.(txt|csv|json|md)$/i.test(filename)) {
    return res.status(400).json({ success: false, error: 'Only text/CSV/JSON/MD documents can be updated' });
  }
  try {
    const updated = await fileHelper.updateFileText('documents', filename, String(content), {
      append: Boolean(append)
    });
    return res.json({ success: true, file: updated });
  } catch (err) {
    return serverError(res, err, 'PUT /files/documents/:filename');
  }
}

async function deleteFile(req, res) {
  const { category, filename } = req.params;
  try {
    await fileHelper.deleteFile(category, filename);
    return res.json({ success: true, message: `Deleted ${category}/${filename}` });
  } catch (err) {
    return serverError(res, err, 'DELETE /files/:category/:filename');
  }
}

function inspectBuffer(req, res) {
  const { text, base64 } = req.body || {};
  try {
    const buf = base64
      ? Buffer.from(String(base64), 'base64')
      : Buffer.from(String(text || ''), 'utf8');
    return res.json({
      success: true,
      inspection: fileHelper.inspectBuffer(buf)
    });
  } catch (err) {
    return serverError(res, err, 'POST /files/buffer-inspect');
  }
}

module.exports = {
  uploadMenuImage,
  uploadDocument,
  createTextDocument,
  listFiles,
  readFile,
  updateDocument,
  deleteFile,
  inspectBuffer
};
