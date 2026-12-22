const { getJwtSecret } = require('../config/env');
const { isAllowedOrigin, securityHeaders, createRateLimiter } = require('../middleware/security');
const { isSafeImageUrl } = require('../validators/schemas');

describe('Module 1/4/5: Environment & Security Controls', () => {
  test('getJwtSecret throws fatal error when JWT_SECRET is missing or too short', () => {
    const original = process.env.JWT_SECRET;
    try {
      process.env.JWT_SECRET = '';
      expect(() => getJwtSecret()).toThrow(/JWT_SECRET/);
      process.env.JWT_SECRET = 'short_secret';
      expect(() => getJwtSecret()).toThrow(/JWT_SECRET/);
      process.env.JWT_SECRET = 'valid_long_secret_for_testing_12345';
      expect(getJwtSecret()).toBe('valid_long_secret_for_testing_12345');
    } finally {
      process.env.JWT_SECRET = original;
    }
  });

  test('CORS origin policy allows localhost/private LAN and blocks arbitrary external domains', () => {
    expect(isAllowedOrigin('http://localhost:5173')).toBe(true);
    expect(isAllowedOrigin('http://192.168.1.25:5173')).toBe(true);
    expect(isAllowedOrigin('https://attacker.example.com')).toBe(false);
    expect(isAllowedOrigin('not-a-url')).toBe(false);
  });

  test('securityHeaders sets defensive headers and strips X-Powered-By', () => {
    const headers = {};
    let removed = null;
    const res = {
      set: (k, v) => { headers[k] = v; },
      removeHeader: (k) => { removed = k; }
    };
    const next = jest.fn();
    securityHeaders({}, res, next);
    expect(headers['X-Content-Type-Options']).toBe('nosniff');
    expect(headers['X-Frame-Options']).toBe('DENY');
    expect(headers['Referrer-Policy']).toBe('no-referrer');
    expect(removed).toBe('X-Powered-By');
    expect(next).toHaveBeenCalledTimes(1);
  });

  test('createRateLimiter blocks requests after max threshold with 429', () => {
    const limiter = createRateLimiter({ windowMs: 60000, max: 2, message: 'Slow down' });
    const req = { ip: '127.0.0.1', baseUrl: '/api', path: '/test' };
    const next = jest.fn();
    const res = {
      set: jest.fn(),
      statusCode: 200,
      status(code) { this.statusCode = code; return this; },
      json(body) { this.body = body; return this; }
    };

    limiter(req, res, next);
    limiter(req, res, next);
    expect(next).toHaveBeenCalledTimes(2);

    limiter(req, res, next);
    expect(res.statusCode).toBe(429);
    expect(res.body.error).toBe('Slow down');
  });

  test('isSafeImageUrl rejects XSS javascript/data/file URIs and accepts https and /uploads/', () => {
    expect(isSafeImageUrl('https://images.unsplash.com/photo-1.jpg')).toBe(true);
    expect(isSafeImageUrl('/uploads/images/dish-123.png')).toBe(true);
    expect(isSafeImageUrl(null)).toBe(true);
    expect(isSafeImageUrl('javascript:alert(1)')).toBe(false);
    expect(isSafeImageUrl('data:text/html,<script>alert(1)</script>')).toBe(false);
    expect(isSafeImageUrl('/uploads/../.env')).toBe(false);
  });
});
