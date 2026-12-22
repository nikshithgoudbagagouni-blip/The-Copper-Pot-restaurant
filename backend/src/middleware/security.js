// Security helpers: HTTP errors, rate limiting, CORS policy, security headers

function httpError(status, message, details = undefined) {
  const err = new Error(message);
  err.status = status;
  if (details !== undefined) err.details = details;
  return err;
}

function serverError(res, err, context = '') {
  if (err && err.status && (err.status < 500 || err.status === 503)) {
    const body = { success: false, error: err.message };
    if (err.details) body.details = err.details;
    return res.status(err.status).json(body);
  }
  const errMsg = err && err.message ? err.message : String(err);
  if (process.env.NODE_ENV !== 'test') {
    console.error(`[API ERROR]${context ? ' ' + context : ''}`, errMsg);
  }
  return res.status(500).json({
    success: false,
    error: 'Internal server error. Please try again.'
  });
}

function createRateLimiter({ windowMs, max, message, keyFn }) {
  const hits = new Map();

  const cleanup = setInterval(() => {
    const now = Date.now();
    for (const [key, entry] of hits) {
      if (entry.resetAt <= now) hits.delete(key);
    }
  }, Math.max(windowMs, 60000));
  if (cleanup.unref) cleanup.unref();

  const getKey = (req) => (keyFn ? keyFn(req) : `${req.ip}|${req.baseUrl}${req.path}`);

  const middleware = (req, res, next) => {
    const key = getKey(req);
    const now = Date.now();
    let entry = hits.get(key);
    if (!entry || entry.resetAt <= now) {
      entry = { count: 0, resetAt: now + windowMs };
      hits.set(key, entry);
    }
    entry.count += 1;
    if (entry.count > max) {
      const retryAfter = Math.ceil((entry.resetAt - now) / 1000);
      res.set('Retry-After', String(retryAfter));
      return res.status(429).json({
        success: false,
        error: message || 'Too many requests. Please slow down.',
        retry_after_seconds: retryAfter
      });
    }
    next();
  };

  middleware.reset = (req) => hits.delete(getKey(req));
  return middleware;
}

function isAllowedOrigin(origin) {
  if (!origin) return true;
  const configured = (process.env.CORS_ORIGINS || '')
    .split(',')
    .map((o) => o.trim())
    .filter(Boolean);
  if (process.env.FRONTEND_URL) {
    configured.push(process.env.FRONTEND_URL.trim().replace(/\/+$/, ''));
  }
  if (configured.includes(origin)) return true;
  try {
    const { hostname } = new URL(origin);
    if (hostname === 'localhost' || hostname === '127.0.0.1' || hostname === '[::1]') return true;
    if (hostname.endsWith('.local')) return true;
    if (/^10\./.test(hostname)) return true;
    if (/^192\.168\./.test(hostname)) return true;
    if (/^172\.(1[6-9]|2\d|3[01])\./.test(hostname)) return true;
  } catch {
    return false;
  }
  return false;
}

const corsOptions = {
  origin(origin, callback) {
    if (isAllowedOrigin(origin)) return callback(null, true);
    return callback(null, false);
  },
  methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization', 'X-Table-Token'],
  optionsSuccessStatus: 204
};

function securityHeaders(req, res, next) {
  res.set('X-Content-Type-Options', 'nosniff');
  res.set('X-Frame-Options', 'DENY');
  res.set('Referrer-Policy', 'no-referrer');
  res.set('Cross-Origin-Resource-Policy', 'cross-origin');
  res.set('X-XSS-Protection', '0');
  res.removeHeader('X-Powered-By');
  next();
}

module.exports = {
  httpError,
  serverError,
  createRateLimiter,
  corsOptions,
  securityHeaders,
  isAllowedOrigin
};
