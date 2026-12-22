const db = require('../database/mysqlDb');
const authService = require('../services/authService');
const { serverError } = require('./security');

function extractBearerToken(req) {
  const authHeader = req.headers['authorization'];
  if (authHeader && authHeader.startsWith('Bearer ')) {
    return authHeader.slice(7).trim();
  }
  return null;
}

async function resolveAuthenticatedActor(decoded) {
  if (decoded.jti && (await authService.isTokenRevoked(decoded.jti))) {
    return { errorStatus: 401, error: 'Token has been revoked. Please log in again.' };
  }

  if (decoded.role === 'customer') {
    const customer = await db.getCustomerById(decoded.id);
    if (!customer || customer.status !== 'active') {
      return { errorStatus: 403, error: 'Customer account is inactive or no longer authorized' };
    }
    return {
      user: {
        id: customer.id,
        name: customer.name,
        email: customer.email,
        role: 'customer',
        userType: 'customer',
        jti: decoded.jti,
        exp: decoded.exp
      }
    };
  }

  const staffRecord = await db.getStaffById(decoded.id);
  if (!staffRecord || staffRecord.status !== 'active' || staffRecord.role !== decoded.role) {
    return { errorStatus: 403, error: 'Account is inactive or no longer authorized' };
  }
  return {
    user: {
      id: staffRecord.id,
      name: staffRecord.name,
      role: staffRecord.role,
      userType: 'staff',
      jti: decoded.jti,
      exp: decoded.exp
    }
  };
}

async function authenticateToken(req, res, next) {
  const token = extractBearerToken(req);
  if (!token) {
    return res.status(401).json({ success: false, error: 'Access token missing' });
  }

  let decoded;
  try {
    decoded = await authService.verifyTokenAsync(token);
  } catch {
    return res.status(401).json({ success: false, error: 'Invalid or expired token' });
  }

  if (decoded.scope === 'table_session') {
    return res.status(403).json({ success: false, error: 'User account authentication required' });
  }

  try {
    const resolved = await resolveAuthenticatedActor(decoded);
    if (resolved.error) {
      return res.status(resolved.errorStatus).json({ success: false, error: resolved.error });
    }
    req.user = resolved.user;
    req.tokenDecoded = decoded;
    return next();
  } catch (dbErr) {
    return serverError(res, dbErr, 'authenticateToken');
  }
}

async function optionalAuth(req, res, next) {
  const token = extractBearerToken(req);
  if (!token) return next();

  try {
    const decoded = await authService.verifyTokenAsync(token);
    if (decoded && decoded.scope !== 'table_session') {
      const resolved = await resolveAuthenticatedActor(decoded);
      if (!resolved.error) {
        req.user = resolved.user;
        req.tokenDecoded = decoded;
      }
    }
  } catch {
    // Ignore invalid/expired optional token; proceed unauthenticated
  }
  return next();
}

function requireRole(roles) {
  return (req, res, next) => {
    if (!req.user || !roles.includes(req.user.role)) {
      return res.status(403).json({ success: false, error: 'Permission denied' });
    }
    return next();
  };
}

// Verifies that customer table operations (order, call-waiter, request-bill)
// originate from a scanned QR session token OR matching qr_code_key.
async function verifyCustomerTableCredential(req, tableId) {
  const headerToken = req.headers['x-table-token'] || extractBearerToken(req);
  if (headerToken) {
    try {
      const decoded = await authService.verifyTokenAsync(headerToken);
      if (decoded.scope === 'table_session') {
        if (decoded.jti && (await authService.isTokenRevoked(decoded.jti))) {
          return { ok: false, status: 401, error: 'Table session expired' };
        }
        if (Number(decoded.table_id) !== Number(tableId)) {
          return { ok: false, status: 403, error: 'Table session token does not match requested table' };
        }
        return { ok: true, method: 'table_token', tableId: Number(decoded.table_id) };
      }
    } catch {
      return { ok: false, status: 401, error: 'Invalid or expired table session token' };
    }
  }

  const rawQr = req.body?.qr_code_key || req.query?.qr_code_key || req.headers['x-table-qr'];
  if (rawQr) {
    const table = await db.getTableById(tableId);
    if (!table) return { ok: false, status: 404, error: 'Table not found' };
    const cleanQr = String(rawQr).trim().toLowerCase();
    const matches =
      (table.qr_code_key && table.qr_code_key.toLowerCase() === cleanQr) ||
      `table-${table.floor_id}-${table.table_number}`.toLowerCase() === cleanQr ||
      `table-${table.table_number}`.toLowerCase() === cleanQr ||
      (table.floor_id === 1 && `gf-${table.table_number}`.toLowerCase() === cleanQr) ||
      (table.floor_id === 2 && `f1-${table.table_number}`.toLowerCase() === cleanQr) ||
      (table.floor_id === 3 && `rt-${table.table_number}`.toLowerCase() === cleanQr);
    if (!matches) {
      return { ok: false, status: 403, error: 'QR credential does not match table' };
    }
    return { ok: true, method: 'qr_code_key', tableId: table.id };
  }

  return { ok: false, status: 401, error: 'Valid table QR session token or qr_code_key is required' };
}

// Protects GET /api/customer/bill/:id against IDOR:
// Allows admin, waiter assigned to the bill's table, OR valid table_session JWT for that table.
async function authorizeBillRead(req, bill) {
  const token = req.headers['x-table-token'] || extractBearerToken(req);
  if (!token) {
    return { ok: false, status: 401, error: 'Table session or staff authorization required to view bill' };
  }

  let decoded;
  try {
    decoded = await authService.verifyTokenAsync(token);
  } catch {
    return { ok: false, status: 401, error: 'Invalid or expired authorization token' };
  }

  if (decoded.jti && (await authService.isTokenRevoked(decoded.jti))) {
    return { ok: false, status: 401, error: 'Token has been revoked' };
  }

  if (decoded.scope === 'table_session') {
    if (Number(decoded.table_id) !== Number(bill.table_id)) {
      return { ok: false, status: 403, error: 'Access denied: bill belongs to another table' };
    }
    return { ok: true };
  }

  const resolved = await resolveAuthenticatedActor(decoded);
  if (resolved.error) {
    return { ok: false, status: resolved.errorStatus, error: resolved.error };
  }
  if (resolved.user.role === 'admin') {
    return { ok: true };
  }
  if (resolved.user.role === 'waiter') {
    const myTableIds = await db.getWaiterTableIds(resolved.user.id);
    if (bill.table_id && myTableIds.includes(bill.table_id)) {
      return { ok: true };
    }
  }
  return { ok: false, status: 403, error: 'Permission denied for this bill' };
}

module.exports = {
  extractBearerToken,
  authenticateToken,
  optionalAuth,
  requireRole,
  verifyCustomerTableCredential,
  authorizeBillRead
};
