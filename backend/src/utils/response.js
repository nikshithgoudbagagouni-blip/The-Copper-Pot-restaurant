// Consistent response & pagination utilities

function parsePositiveInt(val) {
  const n = Number(val);
  return Number.isInteger(n) && n > 0 ? n : null;
}

function sanitizeStaff(s) {
  if (!s) return null;
  const { password_hash, pin, ...rest } = s;
  return { ...rest, has_pin: Boolean(pin) };
}

function sanitizeCustomer(c) {
  if (!c) return null;
  const { password_hash, ...rest } = c;
  return rest;
}

function sendSuccess(res, data, status = 200, extra = {}) {
  return res.status(status).json({
    success: true,
    ...extra,
    data
  });
}

function sendPaginated(res, items, { page, limit, total }) {
  const totalPages = Math.max(1, Math.ceil(total / limit));
  return res.status(200).json({
    success: true,
    data: items,
    pagination: {
      page,
      limit,
      total,
      totalPages,
      hasNext: page < totalPages,
      hasPrev: page > 1
    }
  });
}

function applyListQuery(rows, { search, searchFields = [], sort, order = 'asc', allowedSortFields = [], page, limit } = {}) {
  let result = Array.isArray(rows) ? [...rows] : [];

  if (search && String(search).trim() && searchFields.length > 0) {
    const q = String(search).trim().toLowerCase();
    result = result.filter((row) =>
      searchFields.some((field) => String(row[field] ?? '').toLowerCase().includes(q))
    );
  }

  if (sort && allowedSortFields.includes(sort)) {
    const dir = String(order).toLowerCase() === 'desc' ? -1 : 1;
    result.sort((a, b) => {
      const av = a[sort];
      const bv = b[sort];
      if (av === bv) return 0;
      if (av === null || av === undefined) return 1;
      if (bv === null || bv === undefined) return -1;
      if (typeof av === 'number' && typeof bv === 'number') return (av - bv) * dir;
      return String(av).localeCompare(String(bv), undefined, { sensitivity: 'base' }) * dir;
    });
  }

  const total = result.length;
  if (page !== undefined || limit !== undefined) {
    const safeLimit = Math.min(Math.max(parsePositiveInt(limit) || 20, 1), 250);
    const safePage = Math.max(parsePositiveInt(page) || 1, 1);
    const offset = (safePage - 1) * safeLimit;
    return {
      paginated: true,
      items: result.slice(offset, offset + safeLimit),
      meta: { page: safePage, limit: safeLimit, total }
    };
  }

  return { paginated: false, items: result, meta: { total } };
}

module.exports = {
  parsePositiveInt,
  sanitizeStaff,
  sanitizeCustomer,
  sendSuccess,
  sendPaginated,
  applyListQuery
};
