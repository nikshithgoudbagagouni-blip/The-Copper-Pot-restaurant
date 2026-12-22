const multer = require('multer');

function notFoundHandler(req, res) {
  return res.status(404).json({
    success: false,
    error: `Route not found: ${req.method} ${req.originalUrl}`
  });
}

function errorHandler(err, req, res, next) {
  if (!err) return next();

  if (err.type === 'entity.parse.failed') {
    return res.status(400).json({
      success: false,
      error: 'Invalid JSON request payload'
    });
  }

  if (err instanceof multer.MulterError) {
    const message = err.code === 'LIMIT_FILE_SIZE'
      ? 'Uploaded file exceeds the maximum allowed size limit.'
      : err.message;
    return res.status(400).json({ success: false, error: message });
  }

  if (err.name === 'ZodError') {
    const issues = (err.issues || err.errors || []).map((i) => ({
      field: (i.path || []).join('.'),
      message: i.message
    }));
    return res.status(400).json({
      success: false,
      error: issues[0]?.message || 'Validation failed',
      details: issues
    });
  }

  if (err.name === 'ValidationError') {
    const messages = Object.values(err.errors || {}).map((e) => e.message);
    return res.status(400).json({
      success: false,
      error: messages[0] || 'Database validation error',
      details: messages
    });
  }

  if (err.name === 'CastError') {
    return res.status(400).json({
      success: false,
      error: `Invalid identifier format for "${err.path || 'id'}"`
    });
  }

  if (err.code === 11000) {
    return res.status(409).json({
      success: false,
      error: 'Duplicate record conflict'
    });
  }

  if (err.code === 'ER_DUP_ENTRY') {
    return res.status(409).json({
      success: false,
      error: 'Duplicate entry violates unique constraint'
    });
  }

  if (err.code === 'ER_NO_REFERENCED_ROW_2' || err.code === 'ER_ROW_IS_REFERENCED_2') {
    return res.status(400).json({
      success: false,
      error: 'Referenced database record does not exist or is in use'
    });
  }

  if (err.status && err.status >= 400 && err.status < 500) {
    const payload = { success: false, error: err.message };
    if (err.details) payload.details = err.details;
    return res.status(err.status).json(payload);
  }

  if (process.env.NODE_ENV !== 'test') {
    console.error('[SERVER ERROR]', err.message || err);
  }

  return res.status(500).json({
    success: false,
    error: 'Internal server error occurred'
  });
}

module.exports = {
  notFoundHandler,
  errorHandler
};
