// Dynamic API & QR base URL helpers (zero hardcoded localhost or LAN IPs)

const explicitApiUrl = (import.meta.env.VITE_API_URL || '').trim().replace(/\/+$/, '');
const explicitAppUrl = (import.meta.env.VITE_APP_URL || '').trim().replace(/\/+$/, '');
const fallbackApiPort = (import.meta.env.VITE_API_PORT || '5000').trim();

export function getApiBaseUrl() {
  if (explicitApiUrl) return explicitApiUrl;
  // In Vite dev mode, relative /api requests use the current host (localhost or LAN IP)
  // and are proxied directly to the local Express server without extra firewall ports.
  if (import.meta.env.DEV) return '';
  if (typeof window !== 'undefined' && window.location) {
    return `${window.location.protocol}//${window.location.hostname}:${fallbackApiPort}`;
  }
  return '';
}

export function apiUrl(path) {
  const normalized = path.startsWith('/') ? path : `/${path}`;
  return `${getApiBaseUrl()}${normalized}`;
}

export function isLocalhostHost(hostname) {
  return hostname === 'localhost' || hostname === '127.0.0.1' || hostname === '[::1]';
}

export function resolveQrBaseUrl(networkInfo) {
  if (explicitAppUrl) return explicitAppUrl;
  if (typeof window !== 'undefined' && window.location && !isLocalhostHost(window.location.hostname)) {
    return window.location.origin.replace(/\/+$/, '');
  }
  if (networkInfo && networkInfo.qrBaseUrl) {
    // Preserve the actual frontend port the admin is running on if not overridden by PUBLIC_APP_URL
    if (!networkInfo.configured && networkInfo.lanIp && typeof window !== 'undefined' && window.location && window.location.port) {
      return `${window.location.protocol}//${networkInfo.lanIp}:${window.location.port}`;
    }
    return networkInfo.qrBaseUrl.replace(/\/+$/, '');
  }
  if (typeof window !== 'undefined' && window.location) {
    return window.location.origin.replace(/\/+$/, '');
  }
  return '';
}
