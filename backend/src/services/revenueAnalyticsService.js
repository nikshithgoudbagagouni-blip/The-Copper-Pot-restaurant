// ------------------------------------------------------------------
// Five Guyz – Mandi & Family Restaurant - Revenue Analytics Engine (Asia/Kolkata IST)
// Handles strict date validation, period boundary resolution, trend series,
// and streaming / non-streaming CSV report generation from MySQL totals.
// ------------------------------------------------------------------
const db = require('../database/mysqlDb');

const TIMEZONE = 'Asia/Kolkata';
const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;
const MAX_CUSTOM_DAYS = 366;

const WEEKDAY_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MONTH_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

function pad2(n) {
  return String(n).padStart(2, '0');
}

function getTodayIstDateStr(now = new Date()) {
  const ist = new Date(now.getTime() + IST_OFFSET_MS);
  return `${ist.getUTCFullYear()}-${pad2(ist.getUTCMonth() + 1)}-${pad2(ist.getUTCDate())}`;
}

function isValidDateStr(str) {
  if (typeof str !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(str)) return false;
  const [y, m, d] = str.split('-').map(Number);
  if (m < 1 || m > 12 || d < 1 || d > 31) return false;
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
}

function isValidMonthStr(str) {
  if (typeof str !== 'string' || !/^\d{4}-\d{2}$/.test(str)) return false;
  const [y, m] = str.split('-').map(Number);
  return y >= 2000 && y <= 2100 && m >= 1 && m <= 12;
}

function addDays(dateStr, delta) {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + delta));
  return `${dt.getUTCFullYear()}-${pad2(dt.getUTCMonth() + 1)}-${pad2(dt.getUTCDate())}`;
}

function diffDaysInclusive(startDate, endDate) {
  const [sy, sm, sd] = startDate.split('-').map(Number);
  const [ey, em, ed] = endDate.split('-').map(Number);
  const sMs = Date.UTC(sy, sm - 1, sd);
  const eMs = Date.UTC(ey, em - 1, ed);
  return Math.round((eMs - sMs) / 86400000) + 1;
}

function getMondayOfWeek(dateStr) {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dow = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
  const offsetFromMonday = (dow + 6) % 7;
  return addDays(dateStr, -offsetFromMonday);
}

function getLastDayOfMonth(year, month1Based) {
  const dt = new Date(Date.UTC(year, month1Based, 0));
  return `${dt.getUTCFullYear()}-${pad2(dt.getUTCMonth() + 1)}-${pad2(dt.getUTCDate())}`;
}

function shiftMonth(year, month1Based, deltaMonths) {
  const dt = new Date(Date.UTC(year, month1Based - 1 + deltaMonths, 1));
  return { year: dt.getUTCFullYear(), month: dt.getUTCMonth() + 1 };
}

function istRangeToEpochs(startDate, endDate) {
  const startMs = Date.parse(`${startDate}T00:00:00+05:30`);
  const nextDay = addDays(endDate, 1);
  const endExclusiveMs = Date.parse(`${nextDay}T00:00:00+05:30`);
  return {
    startEpoch: Math.floor(startMs / 1000),
    endExclusiveEpoch: Math.floor(endExclusiveMs / 1000)
  };
}

function formatShortDate(dateStr) {
  const [, m, d] = dateStr.split('-').map(Number);
  return `${pad2(d)} ${MONTH_SHORT[m - 1]}`;
}

function formatWeekdayLabel(dateStr) {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dow = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
  return `${WEEKDAY_SHORT[dow]} (${pad2(d)} ${MONTH_SHORT[m - 1]})`;
}

function formatWeekdayShort(dateStr) {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dow = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
  return WEEKDAY_SHORT[dow];
}

function formatMonthLabel(monthStr) {
  const [y, m] = monthStr.split('-').map(Number);
  return `${MONTH_SHORT[m - 1]} ${y}`;
}

function resolvePeriodConfig(query = {}) {
  const rawPeriod = String(query.period || 'daily').toLowerCase().trim();
  const allowedPeriods = ['daily', 'weekly', 'monthly', 'custom'];
  if (!allowedPeriods.includes(rawPeriod)) {
    return { error: 'Invalid period. Allowed values: daily, weekly, monthly, custom.' };
  }

  const todayIst = getTodayIstDateStr();

  if (rawPeriod === 'daily') {
    const date = query.date ? String(query.date).trim() : todayIst;
    if (!isValidDateStr(date)) {
      return { error: 'Invalid date parameter. Expected valid YYYY-MM-DD date.' };
    }
    const prevDate = addDays(date, -1);
    return {
      period: 'daily',
      startDate: date,
      endDate: date,
      label: date === todayIst ? `Today (${formatShortDate(date)})` : formatShortDate(date),
      previous: {
        startDate: prevDate,
        endDate: prevDate,
        label: `Previous Day (${formatShortDate(prevDate)})`
      }
    };
  }

  if (rawPeriod === 'weekly') {
    const anchor = query.date ? String(query.date).trim() : todayIst;
    if (!isValidDateStr(anchor)) {
      return { error: 'Invalid date parameter for weekly report. Expected valid YYYY-MM-DD date.' };
    }
    const startDate = getMondayOfWeek(anchor);
    const endDate = addDays(startDate, 6);
    const prevStart = addDays(startDate, -7);
    const prevEnd = addDays(endDate, -7);
    return {
      period: 'weekly',
      startDate,
      endDate,
      label: `Week of ${formatShortDate(startDate)} – ${formatShortDate(endDate)}`,
      previous: {
        startDate: prevStart,
        endDate: prevEnd,
        label: `Previous Week (${formatShortDate(prevStart)} – ${formatShortDate(prevEnd)})`
      }
    };
  }

  if (rawPeriod === 'monthly') {
    let monthStr = '';
    if (query.month) {
      monthStr = String(query.month).trim();
      if (!isValidMonthStr(monthStr)) {
        return { error: 'Invalid month parameter. Expected valid YYYY-MM month.' };
      }
    } else if (query.date) {
      const d = String(query.date).trim();
      if (!isValidDateStr(d)) {
        return { error: 'Invalid date parameter for monthly report. Expected valid YYYY-MM-DD date.' };
      }
      monthStr = d.slice(0, 7);
    } else {
      monthStr = todayIst.slice(0, 7);
    }

    const [year, month] = monthStr.split('-').map(Number);
    const startDate = `${year}-${pad2(month)}-01`;
    const endDate = getLastDayOfMonth(year, month);
    const prev = shiftMonth(year, month, -1);
    const prevStart = `${prev.year}-${pad2(prev.month)}-01`;
    const prevEnd = getLastDayOfMonth(prev.year, prev.month);

    return {
      period: 'monthly',
      month: monthStr,
      startDate,
      endDate,
      label: formatMonthLabel(monthStr),
      previous: {
        startDate: prevStart,
        endDate: prevEnd,
        label: formatMonthLabel(`${prev.year}-${pad2(prev.month)}`)
      }
    };
  }

  const startDate = query.startDate ? String(query.startDate).trim() : '';
  const endDate = query.endDate ? String(query.endDate).trim() : '';
  if (!isValidDateStr(startDate) || !isValidDateStr(endDate)) {
    return { error: 'Both startDate and endDate must be valid YYYY-MM-DD calendar dates.' };
  }
  if (startDate > endDate) {
    return { error: 'Start date cannot be after end date.' };
  }
  const spanDays = diffDaysInclusive(startDate, endDate);
  if (spanDays > MAX_CUSTOM_DAYS) {
    return { error: `Custom date range cannot exceed ${MAX_CUSTOM_DAYS} days.` };
  }
  const prevEnd = addDays(startDate, -1);
  const prevStart = addDays(prevEnd, -(spanDays - 1));

  return {
    period: 'custom',
    startDate,
    endDate,
    label: `${formatShortDate(startDate)} – ${formatShortDate(endDate)} (${spanDays} ${spanDays === 1 ? 'day' : 'days'})`,
    previous: {
      startDate: prevStart,
      endDate: prevEnd,
      label: `Previous ${spanDays} ${spanDays === 1 ? 'day' : 'days'} (${formatShortDate(prevStart)} – ${formatShortDate(prevEnd)})`
    }
  };
}

function buildDelta(current, previous) {
  const cur = db.round2(current || 0);
  const prev = db.round2(previous || 0);
  const diff = db.round2(cur - prev);
  if (prev === 0 && cur === 0) {
    return { current: cur, previous: prev, diff: 0, percentChange: 0, direction: 'flat' };
  }
  if (prev === 0 && cur > 0) {
    return { current: cur, previous: prev, diff, percentChange: null, direction: 'up' };
  }
  const pct = db.round2(((cur - prev) / prev) * 100);
  return {
    current: cur,
    previous: prev,
    diff,
    percentChange: pct,
    direction: diff > 0 ? 'up' : diff < 0 ? 'down' : 'flat'
  };
}

function fillDailySeries(startDate, endDate, rawRows) {
  const byDate = new Map(rawRows.map((r) => [r.date, r]));
  const totalDays = diffDaysInclusive(startDate, endDate);
  const out = [];
  for (let i = 0; i < totalDays; i++) {
    const date = addDays(startDate, i);
    const hit = byDate.get(date);
    out.push({
      date,
      label: formatShortDate(date),
      weekday: formatWeekdayShort(date),
      weekdayLabel: formatWeekdayLabel(date),
      paidBills: hit ? hit.paidBills : 0,
      netRevenue: hit ? hit.netRevenue : 0,
      cgst: hit ? hit.cgst : 0,
      sgst: hit ? hit.sgst : 0,
      totalGst: hit ? hit.totalGst : 0,
      grossRevenue: hit ? hit.grossRevenue : 0,
      cash: hit ? hit.cash : 0,
      card: hit ? hit.card : 0,
      upi: hit ? hit.upi : 0
    });
  }
  return out;
}

function fillHourlySeries(rawRows) {
  const byHour = new Map(rawRows.map((r) => [r.hour, r]));
  const out = [];
  for (let h = 0; h < 24; h++) {
    const hit = byHour.get(h);
    out.push({
      hour: h,
      label: `${pad2(h)}:00`,
      paidBills: hit ? hit.paidBills : 0,
      netRevenue: hit ? hit.netRevenue : 0,
      cgst: hit ? hit.cgst : 0,
      sgst: hit ? hit.sgst : 0,
      totalGst: hit ? hit.totalGst : 0,
      grossRevenue: hit ? hit.grossRevenue : 0
    });
  }
  return out;
}

function buildMonthWeeklyBreakdown(dailySeries) {
  const buckets = [];
  for (let i = 0; i < dailySeries.length; i += 7) {
    const slice = dailySeries.slice(i, i + 7);
    const weekNum = Math.floor(i / 7) + 1;
    const first = slice[0];
    const last = slice[slice.length - 1];
    buckets.push({
      label: `Week ${weekNum} (${first.label}${slice.length > 1 ? `–${last.label}` : ''})`,
      shortLabel: `Wk ${weekNum}`,
      startDate: first.date,
      endDate: last.date,
      paidBills: slice.reduce((s, r) => s + r.paidBills, 0),
      netRevenue: db.round2(slice.reduce((s, r) => s + r.netRevenue, 0)),
      cgst: db.round2(slice.reduce((s, r) => s + r.cgst, 0)),
      sgst: db.round2(slice.reduce((s, r) => s + r.sgst, 0)),
      totalGst: db.round2(slice.reduce((s, r) => s + r.totalGst, 0)),
      grossRevenue: db.round2(slice.reduce((s, r) => s + r.grossRevenue, 0))
    });
  }
  return buckets;
}

async function computeRevenueAnalytics(config) {
  const curEpochs = istRangeToEpochs(config.startDate, config.endDate);
  const prevEpochs = istRangeToEpochs(config.previous.startDate, config.previous.endDate);

  const dailyTrendStart = config.period === 'custom' ? config.startDate : addDays(config.endDate, -13);
  const dailyTrendEnd = config.endDate;
  const dailyTrendEpochs = istRangeToEpochs(dailyTrendStart, dailyTrendEnd);

  const endWeekMon = getMondayOfWeek(config.endDate);
  const weeklyTrendStart = addDays(endWeekMon, -7 * 7);
  const weeklyTrendEnd = addDays(endWeekMon, 6);
  const weeklyTrendEpochs = istRangeToEpochs(weeklyTrendStart, weeklyTrendEnd);

  const [endY, endM] = config.endDate.slice(0, 7).split('-').map(Number);
  const firstTrendMonth = shiftMonth(endY, endM, -5);
  const monthlyTrendStart = `${firstTrendMonth.year}-${pad2(firstTrendMonth.month)}-01`;
  const monthlyTrendEnd = getLastDayOfMonth(endY, endM);
  const monthlyTrendEpochs = istRangeToEpochs(monthlyTrendStart, monthlyTrendEnd);

  const [
    summary,
    previousSummary,
    rawSelectedDaily,
    rawHourly,
    rawDailyTrend,
    rawWeeklyDaily,
    rawMonthlyTrend
  ] = await Promise.all([
    db.getRevenueSummaryForRange(curEpochs.startEpoch, curEpochs.endExclusiveEpoch),
    db.getRevenueSummaryForRange(prevEpochs.startEpoch, prevEpochs.endExclusiveEpoch),
    db.getDailyRevenueBreakdown(curEpochs.startEpoch, curEpochs.endExclusiveEpoch),
    config.period === 'daily'
      ? db.getHourlyRevenueBreakdown(curEpochs.startEpoch, curEpochs.endExclusiveEpoch)
      : Promise.resolve([]),
    db.getDailyRevenueBreakdown(dailyTrendEpochs.startEpoch, dailyTrendEpochs.endExclusiveEpoch),
    db.getDailyRevenueBreakdown(weeklyTrendEpochs.startEpoch, weeklyTrendEpochs.endExclusiveEpoch),
    db.getMonthlyRevenueBreakdown(monthlyTrendEpochs.startEpoch, monthlyTrendEpochs.endExclusiveEpoch)
  ]);

  const dailyBreakdown = fillDailySeries(config.startDate, config.endDate, rawSelectedDaily);
  const hourlyBreakdown = config.period === 'daily' ? fillHourlySeries(rawHourly) : [];
  const monthlyWeeklyBreakdown = config.period === 'monthly' ? buildMonthWeeklyBreakdown(dailyBreakdown) : [];
  const dailyTrend = fillDailySeries(dailyTrendStart, dailyTrendEnd, rawDailyTrend);

  const weeklyByMon = new Map();
  for (const row of rawWeeklyDaily) {
    const mon = getMondayOfWeek(row.date);
    const acc = weeklyByMon.get(mon) || { paidBills: 0, netRevenue: 0, totalGst: 0, grossRevenue: 0 };
    acc.paidBills += row.paidBills;
    acc.netRevenue = db.round2(acc.netRevenue + row.netRevenue);
    acc.totalGst = db.round2(acc.totalGst + row.totalGst);
    acc.grossRevenue = db.round2(acc.grossRevenue + row.grossRevenue);
    weeklyByMon.set(mon, acc);
  }
  const weeklyTrend = [];
  for (let w = 0; w < 8; w++) {
    const mon = addDays(weeklyTrendStart, w * 7);
    const sun = addDays(mon, 6);
    const acc = weeklyByMon.get(mon) || { paidBills: 0, netRevenue: 0, totalGst: 0, grossRevenue: 0 };
    weeklyTrend.push({
      startDate: mon,
      endDate: sun,
      label: `${formatShortDate(mon)}`,
      rangeLabel: `${formatShortDate(mon)} – ${formatShortDate(sun)}`,
      ...acc
    });
  }

  const byMonth = new Map(rawMonthlyTrend.map((r) => [r.month, r]));
  const monthlyTrend = [];
  for (let i = 0; i < 6; i++) {
    const mObj = shiftMonth(firstTrendMonth.year, firstTrendMonth.month, i);
    const key = `${mObj.year}-${pad2(mObj.month)}`;
    const hit = byMonth.get(key);
    monthlyTrend.push({
      month: key,
      label: formatMonthLabel(key),
      paidBills: hit ? hit.paidBills : 0,
      netRevenue: hit ? hit.netRevenue : 0,
      totalGst: hit ? hit.totalGst : 0,
      grossRevenue: hit ? hit.grossRevenue : 0
    });
  }

  const paymentDistribution = [
    {
      method: 'cash',
      label: 'Cash',
      amount: summary.paymentMethods.cash,
      count: summary.paymentMethods.cashCount,
      percentage: summary.grossRevenue > 0 ? db.round2((summary.paymentMethods.cash / summary.grossRevenue) * 100) : 0
    },
    {
      method: 'card',
      label: 'Card',
      amount: summary.paymentMethods.card,
      count: summary.paymentMethods.cardCount,
      percentage: summary.grossRevenue > 0 ? db.round2((summary.paymentMethods.card / summary.grossRevenue) * 100) : 0
    },
    {
      method: 'upi',
      label: 'UPI',
      amount: summary.paymentMethods.upi,
      count: summary.paymentMethods.upiCount,
      percentage: summary.grossRevenue > 0 ? db.round2((summary.paymentMethods.upi / summary.grossRevenue) * 100) : 0
    }
  ];

  const comparison = {
    previousPeriod: config.previous,
    previousSummary,
    grossRevenue: buildDelta(summary.grossRevenue, previousSummary.grossRevenue),
    netRevenue: buildDelta(summary.netRevenue, previousSummary.netRevenue),
    totalGst: buildDelta(summary.totalGst, previousSummary.totalGst),
    paidBills: buildDelta(summary.paidBills, previousSummary.paidBills),
    averageBillValue: buildDelta(summary.averageBillValue, previousSummary.averageBillValue)
  };

  return {
    timezone: TIMEZONE,
    generatedAt: new Date().toISOString(),
    period: {
      type: config.period,
      startDate: config.startDate,
      endDate: config.endDate,
      label: config.label
    },
    summary,
    comparison,
    paymentDistribution,
    breakdown: {
      hourly: hourlyBreakdown,
      daily: dailyBreakdown,
      monthlyWeekly: monthlyWeeklyBreakdown
    },
    trends: {
      daily: dailyTrend,
      weekly: weeklyTrend,
      monthly: monthlyTrend
    }
  };
}

function escapeCsvCell(val) {
  const s = String(val === null || val === undefined ? '' : val);
  const safe = /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
  if (/[",\r\n]/.test(safe)) {
    return `"${safe.replace(/"/g, '""')}"`;
  }
  return safe;
}

function formatMoney(n) {
  return db.round2(n || 0).toFixed(2);
}

async function getRevenueCsvRows(config) {
  const curEpochs = istRangeToEpochs(config.startDate, config.endDate);
  const [summary, rawDaily] = await Promise.all([
    db.getRevenueSummaryForRange(curEpochs.startEpoch, curEpochs.endExclusiveEpoch),
    db.getDailyRevenueBreakdown(curEpochs.startEpoch, curEpochs.endExclusiveEpoch)
  ]);

  const rows = fillDailySeries(config.startDate, config.endDate, rawDaily);
  const filename = `five-guyz-revenue-${config.period}-${config.startDate}-to-${config.endDate}.csv`;
  const headers = [
    'Date',
    'Paid Bills',
    'Net Revenue (INR)',
    'CGST 2.5% (INR)',
    'SGST 2.5% (INR)',
    'Total GST 5% (INR)',
    'Gross Revenue (INR)',
    'Cash (INR)',
    'Card (INR)',
    'UPI (INR)'
  ];

  const records = rows.map((r) => [
    r.date,
    r.paidBills,
    formatMoney(r.netRevenue),
    formatMoney(r.cgst),
    formatMoney(r.sgst),
    formatMoney(r.totalGst),
    formatMoney(r.grossRevenue),
    formatMoney(r.cash),
    formatMoney(r.card),
    formatMoney(r.upi)
  ]);

  records.push([
    'TOTAL',
    summary.paidBills,
    formatMoney(summary.netRevenue),
    formatMoney(summary.totalCgst),
    formatMoney(summary.totalSgst),
    formatMoney(summary.totalGst),
    formatMoney(summary.grossRevenue),
    formatMoney(summary.paymentMethods.cash),
    formatMoney(summary.paymentMethods.card),
    formatMoney(summary.paymentMethods.upi)
  ]);

  return { filename, headers, records, summary };
}

async function generateRevenueCsv(config) {
  const { filename, headers, records, summary } = await getRevenueCsvRows(config);
  const lines = [
    headers.map(escapeCsvCell).join(','),
    ...records.map((row) => row.map(escapeCsvCell).join(','))
  ];
  return { filename, csv: lines.join('\r\n') + '\r\n', summary };
}

module.exports = {
  TIMEZONE,
  getTodayIstDateStr,
  isValidDateStr,
  istRangeToEpochs,
  resolvePeriodConfig,
  computeRevenueAnalytics,
  getRevenueCsvRows,
  generateRevenueCsv,
  escapeCsvCell
};
