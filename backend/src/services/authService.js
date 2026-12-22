const crypto = require('crypto');
const jwt = require('jsonwebtoken');
const bcrypt = require('bcryptjs');
const db = require('../database/mysqlDb');
const { getJwtSecret } = require('../config/env');
const { httpError } = require('../middleware/security');

const BCRYPT_ROUNDS = 10;

// In-memory cache complements MySQL revoked_tokens so revocations also work
// deterministically in unit tests without live MySQL.
const memoryRevokedJtis = new Map();

function markJtiRevokedInMemory(jti, expEpochSec) {
  if (!jti) return;
  const expMs = expEpochSec ? expEpochSec * 1000 : Date.now() + 24 * 3600 * 1000;
  memoryRevokedJtis.set(jti, expMs);
}

function isJtiRevokedInMemory(jti) {
  if (!jti) return false;
  const expMs = memoryRevokedJtis.get(jti);
  if (!expMs) return false;
  if (expMs < Date.now()) {
    memoryRevokedJtis.delete(jti);
    return false;
  }
  return true;
}

function getExpiresIn() {
  return (process.env.JWT_EXPIRES_IN || '24h').trim() || '24h';
}

function signAccessToken(payload, expiresIn = getExpiresIn()) {
  const secret = getJwtSecret();
  const jti = crypto.randomUUID();
  return jwt.sign({ ...payload, jti }, secret, { expiresIn });
}

function signTableSessionToken(table) {
  const secret = getJwtSecret();
  const jti = crypto.randomUUID();
  return jwt.sign(
    {
      scope: 'table_session',
      table_id: table.id,
      qr_code_key: table.qr_code_key,
      jti
    },
    secret,
    { expiresIn: '12h' }
  );
}

function verifyTokenAsync(token) {
  const secret = getJwtSecret();
  return new Promise((resolve, reject) => {
    jwt.verify(token, secret, (err, decoded) => {
      if (err) return reject(err);
      resolve(decoded);
    });
  });
}

async function hashSecret(plain) {
  return bcrypt.hash(String(plain), BCRYPT_ROUNDS);
}

async function verifySecret(plain, hashed) {
  if (!hashed || !String(hashed).startsWith('$2')) return false;
  return bcrypt.compare(String(plain), String(hashed));
}

async function registerCustomer({ name, email, phone, password }) {
  const existing = await db.getCustomerByEmail(email);
  if (existing) {
    throw httpError(409, 'An account with this email already exists');
  }
  const password_hash = await hashSecret(password);
  const customer = await db.addCustomer({ name, email, phone, password_hash });
  const token = signAccessToken({
    id: customer.id,
    name: customer.name,
    email: customer.email,
    role: 'customer',
    userType: 'customer'
  });
  return {
    token,
    user: {
      id: customer.id,
      name: customer.name,
      email: customer.email,
      role: 'customer'
    }
  };
}

async function loginUser({ role, username, email, password, pin }) {
  if (role === 'admin') {
    if (!username || !password) {
      throw httpError(400, 'Username and password are required');
    }
    const admin = await db.getActiveAdminByUsername(String(username).trim());
    if (!admin || !(await verifySecret(password, admin.password_hash))) {
      throw httpError(401, 'Invalid admin credentials');
    }
    const token = signAccessToken({
      id: admin.id,
      name: admin.name,
      role: admin.role,
      userType: 'staff'
    });
    return {
      token,
      user: { id: admin.id, name: admin.name, role: admin.role }
    };
  }

  if (role === 'waiter' || role === 'kitchen') {
    const candidatePin = pin !== undefined && pin !== null ? String(pin).trim() : '';
    if (!/^\d{4}$/.test(candidatePin)) {
      throw httpError(400, `Valid 4-digit ${role} PIN is required`);
    }
    const candidates = await db.getActiveStaffByRole(role);
    let matchedUser = null;
    for (const staffMember of candidates) {
      if (await verifySecret(candidatePin, staffMember.pin)) {
        matchedUser = staffMember;
        break;
      }
    }
    if (!matchedUser) {
      throw httpError(401, `Invalid ${role} PIN`);
    }
    const token = signAccessToken({
      id: matchedUser.id,
      name: matchedUser.name,
      role: matchedUser.role,
      userType: 'staff'
    });
    return {
      token,
      user: { id: matchedUser.id, name: matchedUser.name, role: matchedUser.role }
    };
  }

  if (role === 'customer') {
    const cleanEmail = email ? String(email).trim() : '';
    if (!cleanEmail || !password) {
      throw httpError(400, 'Email and password are required');
    }
    const customer = await db.getCustomerByEmail(cleanEmail);
    if (!customer || customer.status !== 'active' || !(await verifySecret(password, customer.password_hash))) {
      throw httpError(401, 'Invalid customer credentials');
    }
    const token = signAccessToken({
      id: customer.id,
      name: customer.name,
      email: customer.email,
      role: 'customer',
      userType: 'customer'
    });
    return {
      token,
      user: { id: customer.id, name: customer.name, email: customer.email, role: 'customer' }
    };
  }

  throw httpError(400, 'Invalid login role');
}

async function revokeUserToken(decoded) {
  if (!decoded || !decoded.jti) return;
  markJtiRevokedInMemory(decoded.jti, decoded.exp);
  const expiresAt = decoded.exp ? new Date(decoded.exp * 1000) : new Date(Date.now() + 24 * 3600 * 1000);
  const userType = decoded.scope === 'table_session'
    ? 'table_session'
    : (decoded.role === 'customer' ? 'customer' : 'staff');
  try {
    await db.revokeToken(decoded.jti, userType, expiresAt);
  } catch {
    // Keep in-memory revocation effective even if DB pool isn't initialized in unit tests
  }
}

async function isTokenRevoked(jti) {
  if (isJtiRevokedInMemory(jti)) return true;
  try {
    return await db.isTokenRevoked(jti);
  } catch {
    return false;
  }
}

async function changePassword(user, currentPassword, newPassword) {
  if (user.role === 'customer') {
    const customer = await db.getCustomerById(user.id);
    if (!customer || !(await verifySecret(currentPassword, customer.password_hash))) {
      throw httpError(401, 'Current password is incorrect');
    }
    const nextHash = await hashSecret(newPassword);
    await db.updateCustomerPassword(customer.id, nextHash);
    return true;
  }

  if (user.role === 'admin') {
    const staff = await db.getStaffById(user.id);
    if (!staff || !(await verifySecret(currentPassword, staff.password_hash))) {
      throw httpError(401, 'Current password is incorrect');
    }
    const nextHash = await hashSecret(newPassword);
    await db.updateStaffPassword(staff.id, nextHash);
    return true;
  }

  throw httpError(400, 'Password changes apply only to admin and customer accounts');
}

module.exports = {
  signAccessToken,
  signTableSessionToken,
  verifyTokenAsync,
  hashSecret,
  verifySecret,
  registerCustomer,
  loginUser,
  revokeUserToken,
  isTokenRevoked,
  changePassword
};
