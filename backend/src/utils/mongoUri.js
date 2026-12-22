// Safe MongoDB URI normalization, database name resolution, and credential redaction
const dns = require('dns');
const DEFAULT_MONGO_DB_NAME = 'five_guys_logs';

function isPlaceholderUri(uri) {
  const val = String(uri || '').trim();
  return !val
    || val.includes('<username>')
    || val.includes('<password>')
    || val.includes('<db_password>')
    || val.includes('<cluster>');
}

function isAtlasSrvUri(uri) {
  return /^mongodb\+srv:\/\//i.test(String(uri || '').trim());
}

function safeDecode(val) {
  try {
    return decodeURIComponent(val);
  } catch {
    return val;
  }
}

// Safely URL-encodes username/password containing special characters (e.g. @, :, #, /)
// without modifying URIs that lack credentials or logging any secret values.
function normalizeMongoUri(rawUri) {
  const trimmed = String(rawUri || '').trim();
  if (!trimmed) return '';

  const schemeMatch = trimmed.match(/^(mongodb(?:\+srv)?:\/\/)(.+)$/i);
  if (!schemeMatch) return trimmed;

  const scheme = schemeMatch[1];
  const rest = schemeMatch[2];

  // Locate authority boundary (first '/' or '?' or end)
  const pathIdx = rest.search(/[/?]/);
  const authority = pathIdx === -1 ? rest : rest.slice(0, pathIdx);
  const suffix = pathIdx === -1 ? '' : rest.slice(pathIdx);

  // Split userinfo from host at the LAST '@' inside authority
  const atIdx = authority.lastIndexOf('@');
  if (atIdx === -1) {
    return trimmed; // No credentials present
  }

  const userInfo = authority.slice(0, atIdx);
  const hostPart = authority.slice(atIdx + 1);
  const colonIdx = userInfo.indexOf(':');
  if (colonIdx === -1) {
    const encodedUser = encodeURIComponent(safeDecode(userInfo));
    return `${scheme}${encodedUser}@${hostPart}${suffix}`;
  }

  const rawUser = userInfo.slice(0, colonIdx);
  const rawPass = userInfo.slice(colonIdx + 1);
  const encodedUser = encodeURIComponent(safeDecode(rawUser));
  const encodedPass = encodeURIComponent(safeDecode(rawPass));
  return `${scheme}${encodedUser}:${encodedPass}@${hostPart}${suffix}`;
}

function resolveMongoDbName(rawUri, fallbackName = null) {
  const fallback = (fallbackName || process.env.MONGODB_DB_NAME || DEFAULT_MONGO_DB_NAME).trim() || DEFAULT_MONGO_DB_NAME;
  const normalized = normalizeMongoUri(rawUri);
  if (!normalized) return fallback;

  try {
    const parsed = new URL(normalized);
    const cleanPath = (parsed.pathname || '').replace(/^\/+/, '').trim();
    return cleanPath || fallback;
  } catch {
    return fallback;
  }
}

function sanitizeMongoError(errOrMessage) {
  const raw = typeof errOrMessage === 'string'
    ? errOrMessage
    : (errOrMessage && errOrMessage.message ? errOrMessage.message : String(errOrMessage || 'Unknown error'));
  return raw.replace(/(mongodb(?:\+srv)?:\/\/)[^\s/?]+@/gi, '$1<REDACTED>@');
}

// On some Windows environments Node c-ares defaults to [127.0.0.1], causing querySrv ECONNREFUSED
// for mongodb+srv:// URIs even when OS DNS works. Switch to public resolvers only when loopback-only.
function ensureSrvDnsServers(uri) {
  if (!isAtlasSrvUri(uri)) return false;
  try {
    const current = dns.getServers();
    const onlyLoopback = !current.length || current.every((s) => s === '127.0.0.1' || s === '::1');
    if (onlyLoopback) {
      dns.setServers(['8.8.8.8', '1.1.1.1']);
      return true;
    }
  } catch {
    // Ignore DNS override issues and allow Mongo driver error handling to surface details
  }
  return false;
}

module.exports = {
  DEFAULT_MONGO_DB_NAME,
  isPlaceholderUri,
  isAtlasSrvUri,
  normalizeMongoUri,
  resolveMongoDbName,
  sanitizeMongoError,
  ensureSrvDnsServers
};
