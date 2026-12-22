import React, { useState, useEffect, useCallback } from 'react';
import {
  ResponsiveContainer, BarChart, Bar, AreaChart, Area, PieChart, Pie, Cell,
  XAxis, YAxis, CartesianGrid, Tooltip
} from 'recharts';
import {
  TrendingUp, TrendingDown, Minus, Download, RefreshCw, Calendar,
  Receipt, IndianRupee, Percent, Banknote, CreditCard, Smartphone,
  BarChart3, AlertCircle
} from 'lucide-react';
import { apiUrl } from '../config/api';

const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;
const PAYMENT_COLORS = {
  cash: '#D4AF37',
  card: '#3B82F6',
  upi: '#10B981'
};

function getTodayIstStr() {
  const ist = new Date(Date.now() + IST_OFFSET_MS);
  const y = ist.getUTCFullYear();
  const m = String(ist.getUTCMonth() + 1).padStart(2, '0');
  const d = String(ist.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function formatINR(value) {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  }).format(Number(value || 0));
}

function formatAxisINR(value) {
  const n = Number(value || 0);
  if (n >= 100000) return `₹${(n / 100000).toFixed(1)}L`;
  if (n >= 1000) return `₹${(n / 1000).toFixed(1)}k`;
  return `₹${n}`;
}

const ComparisonBadge = ({ delta, isCurrency = true, comparisonLabel }) => {
  if (!delta) return null;
  const { direction, percentChange, previous, diff } = delta;
  const color = direction === 'up'
    ? 'var(--color-success)'
    : direction === 'down'
      ? 'var(--color-danger)'
      : 'var(--color-text-secondary)';
  const bg = direction === 'up'
    ? 'rgba(16,185,129,0.12)'
    : direction === 'down'
      ? 'rgba(239,68,68,0.12)'
      : 'rgba(255,255,255,0.06)';
  const Icon = direction === 'up' ? TrendingUp : direction === 'down' ? TrendingDown : Minus;

  const pctText = percentChange === null
    ? 'New'
    : `${percentChange > 0 ? '+' : ''}${percentChange.toFixed(1)}%`;

  const prevText = isCurrency ? formatINR(previous) : `${previous}`;
  const diffText = isCurrency ? `${diff >= 0 ? '+' : ''}${formatINR(diff)}` : `${diff >= 0 ? '+' : ''}${diff}`;

  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap', marginTop: '8px' }}>
      <span
        title={`Change: ${diffText} vs ${comparisonLabel || 'previous period'}`}
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          gap: '4px',
          fontSize: '0.72rem',
          fontWeight: '700',
          color,
          background: bg,
          padding: '2px 8px',
          borderRadius: '9999px'
        }}
      >
        <Icon size={12} />
        {pctText}
      </span>
      <span style={{ fontSize: '0.72rem', color: 'var(--color-text-muted)' }}>
        vs {prevText}
      </span>
    </div>
  );
};

const DarkChartTooltip = ({ active, payload, label }) => {
  if (!active || !payload || !payload.length) return null;
  const row = payload[0]?.payload || {};
  return (
    <div style={{
      background: 'var(--color-bg-elevated)',
      border: '1px solid rgba(212,175,55,0.35)',
      borderRadius: '10px',
      padding: '10px 14px',
      boxShadow: '0 8px 24px rgba(0,0,0,0.65)',
      fontSize: '0.8rem',
      color: '#fff'
    }}>
      <div style={{ fontWeight: '700', color: 'var(--color-primary-light)', marginBottom: '6px' }}>
        {row.weekdayLabel || row.rangeLabel || label}
      </div>
      <div style={{ display: 'flex', justifyContent: 'space-between', gap: '16px', marginBottom: '3px' }}>
        <span style={{ color: 'var(--color-text-secondary)' }}>Gross Revenue:</span>
        <strong style={{ color: 'var(--color-primary)' }}>{formatINR(row.grossRevenue)}</strong>
      </div>
      <div style={{ display: 'flex', justifyContent: 'space-between', gap: '16px', marginBottom: '3px' }}>
        <span style={{ color: 'var(--color-text-secondary)' }}>Net Revenue:</span>
        <strong style={{ color: 'var(--color-success)' }}>{formatINR(row.netRevenue)}</strong>
      </div>
      {row.totalGst !== undefined && (
        <div style={{ display: 'flex', justifyContent: 'space-between', gap: '16px', marginBottom: '3px' }}>
          <span style={{ color: 'var(--color-text-secondary)' }}>GST (5%):</span>
          <span>{formatINR(row.totalGst)}</span>
        </div>
      )}
      {row.paidBills !== undefined && (
        <div style={{ display: 'flex', justifyContent: 'space-between', gap: '16px' }}>
          <span style={{ color: 'var(--color-text-secondary)' }}>Paid Bills:</span>
          <strong>{row.paidBills}</strong>
        </div>
      )}
    </div>
  );
};

const AdminRevenueAnalytics = ({ token, onNotify, onAuthFailure }) => {
  const todayIst = getTodayIstStr();

  const [period, setPeriod] = useState('daily'); // 'daily' | 'weekly' | 'monthly' | 'custom'
  const [selectedDate, setSelectedDate] = useState(todayIst);
  const [selectedMonth, setSelectedMonth] = useState(todayIst.slice(0, 7));
  const [customStart, setCustomStart] = useState(todayIst);
  const [customEnd, setCustomEnd] = useState(todayIst);
  const [appliedCustom, setAppliedCustom] = useState({ startDate: todayIst, endDate: todayIst });

  const [monthlyViewMode, setMonthlyViewMode] = useState('daily'); // 'daily' | 'weekly'
  const [trendTab, setTrendTab] = useState('daily'); // 'daily' | 'weekly' | 'monthly'

  const [report, setReport] = useState(null);
  const [loading, setLoading] = useState(true);
  const [exporting, setExporting] = useState(false);
  const [error, setError] = useState('');

  const buildQueryString = useCallback(() => {
    const params = new URLSearchParams();
    params.set('period', period);
    if (period === 'daily' || period === 'weekly') {
      params.set('date', selectedDate);
    } else if (period === 'monthly') {
      params.set('month', selectedMonth);
    } else if (period === 'custom') {
      params.set('startDate', appliedCustom.startDate);
      params.set('endDate', appliedCustom.endDate);
    }
    return params.toString();
  }, [period, selectedDate, selectedMonth, appliedCustom]);

  const fetchAnalytics = useCallback(async () => {
    if (!token) return;
    setLoading(true);
    setError('');
    try {
      const qs = buildQueryString();
      const res = await fetch(apiUrl(`/api/admin/revenue-analytics?${qs}`), {
        headers: { 'Authorization': `Bearer ${token}` }
      });
      if (res.status === 401 || res.status === 403) {
        if (onAuthFailure) onAuthFailure();
        return;
      }
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Failed to load revenue analytics');
      }
      setReport(data);
    } catch (err) {
      setError(err.message || 'Could not load revenue analytics.');
    } finally {
      setLoading(false);
    }
  }, [token, buildQueryString, onAuthFailure]);

  useEffect(() => {
    fetchAnalytics();
  }, [fetchAnalytics]);

  // Keep trend chart synced when switching between daily, weekly, and monthly periods
  const handleSelectPeriod = (nextPeriod) => {
    setError('');
    setPeriod(nextPeriod);
    if (nextPeriod === 'daily' || nextPeriod === 'weekly' || nextPeriod === 'monthly') {
      setTrendTab(nextPeriod);
    } else {
      setTrendTab('daily');
    }
  };

  const handleApplyCustomRange = (e) => {
    e.preventDefault();
    if (!customStart || !customEnd) {
      setError('Please select both a start date and an end date.');
      return;
    }
    if (customStart > customEnd) {
      setError('Start date cannot be after end date.');
      return;
    }
    setError('');
    setAppliedCustom({ startDate: customStart, endDate: customEnd });
  };

  const handleExportCsv = async () => {
    if (!token || exporting) return;
    setExporting(true);
    try {
      const qs = buildQueryString();
      const res = await fetch(apiUrl(`/api/admin/revenue-analytics/export?${qs}`), {
        headers: { 'Authorization': `Bearer ${token}` }
      });
      if (res.status === 401 || res.status === 403) {
        if (onAuthFailure) onAuthFailure();
        return;
      }
      if (!res.ok) {
        const d = await res.json().catch(() => ({}));
        throw new Error(d.error || 'Failed to export CSV report');
      }
      const blob = await res.blob();
      const disposition = res.headers.get('Content-Disposition') || '';
      const match = disposition.match(/filename="([^"]+)"/);
      const filename = match ? match[1] : `the-copper-pot-revenue-${period}.csv`;

      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.URL.revokeObjectURL(url);

      if (onNotify) onNotify(`Exported ${filename}`, 'success');
    } catch (err) {
      if (onNotify) onNotify(err.message || 'CSV export failed', 'danger');
    } finally {
      setExporting(false);
    }
  };

  const summary = report?.summary || {
    paidBills: 0,
    netRevenue: 0,
    totalCgst: 0,
    totalSgst: 0,
    totalGst: 0,
    grossRevenue: 0,
    averageBillValue: 0,
    paymentMethods: { cash: 0, card: 0, upi: 0, cashCount: 0, cardCount: 0, upiCount: 0 }
  };
  const comparison = report?.comparison;
  const prevLabel = comparison?.previousPeriod?.label || 'previous period';
  const paymentDist = report?.paymentDistribution || [];
  const hasPayments = paymentDist.some((p) => p.amount > 0);

  // Select primary breakdown dataset based on reporting period
  let primaryChartTitle = 'Revenue Breakdown';
  let primaryChartData = [];
  let primaryXKey = 'label';
  if (report) {
    if (period === 'daily') {
      primaryChartTitle = `Hourly Revenue Breakdown (${report.period.label})`;
      primaryChartData = report.breakdown.hourly || [];
      primaryXKey = 'label';
    } else if (period === 'weekly') {
      primaryChartTitle = `Weekly Daily Breakdown — Monday to Sunday (${report.period.startDate} to ${report.period.endDate})`;
      primaryChartData = report.breakdown.daily || [];
      primaryXKey = 'weekday';
    } else if (period === 'monthly') {
      if (monthlyViewMode === 'weekly') {
        primaryChartTitle = `Monthly Breakdown by Week (${report.period.label})`;
        primaryChartData = report.breakdown.monthlyWeekly || [];
        primaryXKey = 'shortLabel';
      } else {
        primaryChartTitle = `Monthly Breakdown by Day (${report.period.label})`;
        primaryChartData = report.breakdown.daily || [];
        primaryXKey = 'label';
      }
    } else {
      primaryChartTitle = `Custom Period Breakdown (${report.period.startDate} to ${report.period.endDate})`;
      primaryChartData = report.breakdown.daily || [];
      primaryXKey = 'label';
    }
  }

  const activeTrendData = report?.trends?.[trendTab] || [];
  const dailyTableRows = report?.breakdown?.daily || [];

  return (
    <div className="animate-fade-in" style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
      {/* Header & Export Controls */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '12px' }}>
        <div>
          <h3 className="font-luxury" style={{ color: 'var(--color-primary-light)', fontSize: '1.35rem', margin: 0 }}>
            The Copper Pot – Revenue Analytics &amp; Financial Reports
          </h3>
          <p style={{ fontSize: '0.82rem', color: 'var(--color-text-secondary)', marginTop: '4px' }}>
            {report ? (
              <>
                Showing paid bills only for <strong style={{ color: '#fff' }}>{report.period.label}</strong> ({report.period.startDate} to {report.period.endDate}) &bull; Timezone: <strong style={{ color: 'var(--color-primary-light)' }}>{report.timezone}</strong>
              </>
            ) : (
              'Paid-bill financial summary, GST totals, payment distribution & period comparisons (Asia/Kolkata)'
            )}
          </p>
        </div>

        <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
          <button
            type="button"
            onClick={fetchAnalytics}
            disabled={loading}
            className="btn-secondary"
            style={{ padding: '9px 14px', fontSize: '0.84rem' }}
          >
            <RefreshCw size={15} /> Refresh
          </button>
          <button
            type="button"
            onClick={handleExportCsv}
            disabled={exporting || loading}
            className="btn-primary"
            style={{ padding: '9px 16px', fontSize: '0.84rem' }}
          >
            <Download size={15} /> {exporting ? 'Exporting...' : 'Export CSV'}
          </button>
        </div>
      </div>

      {/* Period Selector & Date Controls */}
      <div className="glass-card" style={{ padding: '18px 20px', display: 'flex', flexDirection: 'column', gap: '14px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px' }}>
          {/* Reporting Mode Tabs */}
          <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap', background: 'rgba(255,255,255,0.03)', padding: '4px', borderRadius: '10px', border: '1px solid rgba(255,255,255,0.06)' }}>
            {[
              { id: 'daily', label: 'Daily' },
              { id: 'weekly', label: 'Weekly' },
              { id: 'monthly', label: 'Monthly' },
              { id: 'custom', label: 'Custom Range' }
            ].map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => handleSelectPeriod(opt.id)}
                style={{
                  padding: '8px 16px',
                  borderRadius: '8px',
                  fontSize: '0.84rem',
                  fontWeight: '600',
                  background: period === opt.id ? 'linear-gradient(135deg, var(--color-primary) 0%, var(--color-primary-dark) 100%)' : 'transparent',
                  color: period === opt.id ? '#000' : 'var(--color-text-secondary)'
                }}
              >
                {opt.label}
              </button>
            ))}
          </div>

          {/* Period Date Input Controls */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
            {(period === 'daily' || period === 'weekly') && (
              <>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <Calendar size={15} style={{ color: 'var(--color-primary)' }} />
                  <label htmlFor="rev-date-input" style={{ fontSize: '0.8rem', color: 'var(--color-text-secondary)' }}>
                    {period === 'daily' ? 'Date:' : 'Week containing:'}
                  </label>
                  <input
                    id="rev-date-input"
                    type="date"
                    className="form-input"
                    value={selectedDate}
                    onChange={(e) => setSelectedDate(e.target.value)}
                    style={{ width: 'auto', padding: '7px 12px', fontSize: '0.84rem', colorScheme: 'dark' }}
                  />
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedDate(todayIst)}
                  className="btn-secondary"
                  style={{ padding: '7px 12px', fontSize: '0.78rem' }}
                >
                  {period === 'daily' ? 'Today' : 'This Week'}
                </button>
              </>
            )}

            {period === 'monthly' && (
              <>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <Calendar size={15} style={{ color: 'var(--color-primary)' }} />
                  <label htmlFor="rev-month-input" style={{ fontSize: '0.8rem', color: 'var(--color-text-secondary)' }}>
                    Month:
                  </label>
                  <input
                    id="rev-month-input"
                    type="month"
                    className="form-input"
                    value={selectedMonth}
                    onChange={(e) => setSelectedMonth(e.target.value)}
                    style={{ width: 'auto', padding: '7px 12px', fontSize: '0.84rem', colorScheme: 'dark' }}
                  />
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedMonth(todayIst.slice(0, 7))}
                  className="btn-secondary"
                  style={{ padding: '7px 12px', fontSize: '0.78rem' }}
                >
                  This Month
                </button>
              </>
            )}

            {period === 'custom' && (
              <form onSubmit={handleApplyCustomRange} style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                <label htmlFor="rev-start-date" style={{ fontSize: '0.78rem', color: 'var(--color-text-secondary)' }}>From</label>
                <input
                  id="rev-start-date"
                  type="date"
                  className="form-input"
                  value={customStart}
                  onChange={(e) => setCustomStart(e.target.value)}
                  required
                  style={{ width: 'auto', padding: '7px 10px', fontSize: '0.82rem', colorScheme: 'dark' }}
                />
                <label htmlFor="rev-end-date" style={{ fontSize: '0.78rem', color: 'var(--color-text-secondary)' }}>To</label>
                <input
                  id="rev-end-date"
                  type="date"
                  className="form-input"
                  value={customEnd}
                  onChange={(e) => setCustomEnd(e.target.value)}
                  required
                  style={{ width: 'auto', padding: '7px 10px', fontSize: '0.82rem', colorScheme: 'dark' }}
                />
                <button type="submit" className="btn-outline-gold" style={{ padding: '7px 14px', fontSize: '0.8rem' }}>
                  Apply
                </button>
              </form>
            )}
          </div>
        </div>

        {comparison && (
          <div style={{ fontSize: '0.76rem', color: 'var(--color-text-muted)', borderTop: '1px solid rgba(255,255,255,0.05)', paddingTop: '10px', display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: '8px' }}>
            <span>
              Comparing against <strong style={{ color: 'var(--color-text-secondary)' }}>{prevLabel}</strong> ({comparison.previousPeriod.startDate} to {comparison.previousPeriod.endDate})
            </span>
            <span>
              Formula: Net = Subtotal (excl. GST) &bull; Gross = Subtotal + CGST (2.5%) + SGST (2.5%) &bull; Avg Bill = Net &divide; Paid Bills
            </span>
          </div>
        )}
      </div>

      {/* Error State */}
      {error && (
        <div style={{
          background: 'rgba(239,68,68,0.1)',
          border: '1px solid rgba(239,68,68,0.3)',
          color: 'var(--color-danger)',
          padding: '12px 16px',
          borderRadius: '12px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: '10px',
          fontSize: '0.85rem'
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <AlertCircle size={16} />
            <span>{error}</span>
          </div>
          <button type="button" onClick={fetchAnalytics} className="btn-secondary" style={{ padding: '5px 12px', fontSize: '0.78rem' }}>
            Retry
          </button>
        </div>
      )}

      {/* Initial Loading State */}
      {loading && !report ? (
        <div className="glass-card" style={{ padding: '64px 24px', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '12px' }}>
          <div className="loading-spinner" style={{ width: '36px', height: '36px' }} />
          <span style={{ fontSize: '0.88rem', color: 'var(--color-text-secondary)' }}>Aggregating paid billing records from MySQL...</span>
        </div>
      ) : (
        <>
          {/* Empty Period Banner (graceful notice when zero paid bills exist in period) */}
          {!loading && report && summary.paidBills === 0 && (
            <div className="glass-card" style={{
              padding: '18px 22px',
              border: '1px dashed rgba(212,175,55,0.3)',
              display: 'flex',
              alignItems: 'center',
              gap: '12px',
              color: 'var(--color-text-secondary)',
              fontSize: '0.88rem'
            }}>
              <BarChart3 size={22} style={{ color: 'var(--color-primary)', flexShrink: 0 }} />
              <div>
                <strong style={{ color: '#fff', display: 'block' }}>No Paid Transactions Found for {report.period.label}</strong>
                <span>Only successfully paid and closed bills are counted. Open and bill-requested tables are excluded until settled.</span>
              </div>
            </div>
          )}

          {/* ROW 1: Core Financial KPIs */}
          <div className="admin-stats-grid" style={{ opacity: loading ? 0.65 : 1, transition: 'opacity 0.2s ease' }}>
            <div className="glass-card" style={{ padding: '20px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
                <span style={{ fontSize: '0.82rem', color: 'var(--color-text-secondary)', fontWeight: '600' }}>Gross Revenue (incl. GST)</span>
                <IndianRupee size={18} style={{ color: 'var(--color-primary)' }} />
              </div>
              <div style={{ fontSize: '1.65rem', fontWeight: '700', color: 'var(--color-primary-light)' }}>
                {formatINR(summary.grossRevenue)}
              </div>
              <ComparisonBadge delta={comparison?.grossRevenue} isCurrency comparisonLabel={prevLabel} />
            </div>

            <div className="glass-card" style={{ padding: '20px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
                <span style={{ fontSize: '0.82rem', color: 'var(--color-text-secondary)', fontWeight: '600' }}>Net Revenue (excl. GST)</span>
                <TrendingUp size={18} style={{ color: 'var(--color-success)' }} />
              </div>
              <div style={{ fontSize: '1.65rem', fontWeight: '700', color: '#fff' }}>
                {formatINR(summary.netRevenue)}
              </div>
              <ComparisonBadge delta={comparison?.netRevenue} isCurrency comparisonLabel={prevLabel} />
            </div>

            <div className="glass-card" style={{ padding: '20px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
                <span style={{ fontSize: '0.82rem', color: 'var(--color-text-secondary)', fontWeight: '600' }}>Paid Bills</span>
                <Receipt size={18} style={{ color: 'var(--color-primary)' }} />
              </div>
              <div style={{ fontSize: '1.65rem', fontWeight: '700', color: '#fff' }}>
                {summary.paidBills}
              </div>
              <ComparisonBadge delta={comparison?.paidBills} isCurrency={false} comparisonLabel={prevLabel} />
            </div>

            <div className="glass-card" style={{ padding: '20px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
                <span style={{ fontSize: '0.82rem', color: 'var(--color-text-secondary)', fontWeight: '600' }}>Average Bill Value</span>
                <BarChart3 size={18} style={{ color: 'var(--color-info)' }} />
              </div>
              <div style={{ fontSize: '1.65rem', fontWeight: '700', color: '#fff' }}>
                {formatINR(summary.averageBillValue)}
              </div>
              <ComparisonBadge delta={comparison?.averageBillValue} isCurrency comparisonLabel={prevLabel} />
            </div>
          </div>

          {/* ROW 2: GST Breakdown Cards (CGST 2.5%, SGST 2.5%, Total GST 5%) */}
          <div className="revenue-three-col" style={{ opacity: loading ? 0.65 : 1 }}>
            <div className="glass-card" style={{ padding: '18px 20px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
                <span style={{ fontSize: '0.8rem', color: 'var(--color-text-secondary)', fontWeight: '600' }}>Total CGST Collected (2.5%)</span>
                <Percent size={16} style={{ color: 'var(--color-primary)' }} />
              </div>
              <div style={{ fontSize: '1.4rem', fontWeight: '700', color: '#fff' }}>{formatINR(summary.totalCgst)}</div>
              <span style={{ fontSize: '0.72rem', color: 'var(--color-text-muted)' }}>Central GST on paid dine-in bills</span>
            </div>

            <div className="glass-card" style={{ padding: '18px 20px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
                <span style={{ fontSize: '0.8rem', color: 'var(--color-text-secondary)', fontWeight: '600' }}>Total SGST Collected (2.5%)</span>
                <Percent size={16} style={{ color: 'var(--color-primary)' }} />
              </div>
              <div style={{ fontSize: '1.4rem', fontWeight: '700', color: '#fff' }}>{formatINR(summary.totalSgst)}</div>
              <span style={{ fontSize: '0.72rem', color: 'var(--color-text-muted)' }}>State GST on paid dine-in bills</span>
            </div>

            <div className="glass-card" style={{ padding: '18px 20px', border: '1px solid rgba(212,175,55,0.28)' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
                <span style={{ fontSize: '0.8rem', color: 'var(--color-primary-light)', fontWeight: '600' }}>Total GST Collected (5%)</span>
                <Percent size={16} style={{ color: 'var(--color-primary)' }} />
              </div>
              <div style={{ fontSize: '1.4rem', fontWeight: '700', color: 'var(--color-primary-light)' }}>{formatINR(summary.totalGst)}</div>
              <ComparisonBadge delta={comparison?.totalGst} isCurrency comparisonLabel={prevLabel} />
            </div>
          </div>

          {/* ROW 3: Payment Method Collections (Cash, Card, UPI) */}
          <div className="revenue-three-col" style={{ opacity: loading ? 0.65 : 1 }}>
            {[
              {
                key: 'cash',
                label: 'Cash Collections',
                icon: Banknote,
                color: PAYMENT_COLORS.cash,
                amount: summary.paymentMethods.cash,
                count: summary.paymentMethods.cashCount
              },
              {
                key: 'card',
                label: 'Card Collections',
                icon: CreditCard,
                color: PAYMENT_COLORS.card,
                amount: summary.paymentMethods.card,
                count: summary.paymentMethods.cardCount
              },
              {
                key: 'upi',
                label: 'UPI Collections',
                icon: Smartphone,
                color: PAYMENT_COLORS.upi,
                amount: summary.paymentMethods.upi,
                count: summary.paymentMethods.upiCount
              }
            ].map((pm) => {
              const Icon = pm.icon;
              const pct = summary.grossRevenue > 0 ? ((pm.amount / summary.grossRevenue) * 100).toFixed(1) : '0.0';
              return (
                <div key={pm.key} className="glass-card" style={{ padding: '18px 20px', borderLeft: `3px solid ${pm.color}` }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
                    <span style={{ fontSize: '0.82rem', color: 'var(--color-text-secondary)', fontWeight: '600' }}>{pm.label}</span>
                    <Icon size={17} style={{ color: pm.color }} />
                  </div>
                  <div style={{ fontSize: '1.45rem', fontWeight: '700', color: '#fff' }}>{formatINR(pm.amount)}</div>
                  <div style={{ fontSize: '0.74rem', color: 'var(--color-text-muted)', marginTop: '4px' }}>
                    {pm.count} {pm.count === 1 ? 'bill' : 'bills'} &bull; {pct}% of Gross Revenue
                  </div>
                </div>
              );
            })}
          </div>

          {/* CHARTS ROW 1: Period Breakdown + Payment Method Distribution */}
          <div className="admin-charts-grid">
            {/* Selected Period Breakdown Chart */}
            <div className="glass-card" style={{ padding: '22px', display: 'flex', flexDirection: 'column', minHeight: '360px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px', marginBottom: '16px' }}>
                <h4 className="font-luxury" style={{ color: 'var(--color-primary-light)', fontSize: '1.15rem', margin: 0 }}>
                  {primaryChartTitle}
                </h4>
                {period === 'monthly' && (
                  <div style={{ display: 'flex', gap: '6px', background: 'rgba(255,255,255,0.03)', padding: '3px', borderRadius: '8px' }}>
                    {['daily', 'weekly'].map((mode) => (
                      <button
                        key={mode}
                        type="button"
                        onClick={() => setMonthlyViewMode(mode)}
                        style={{
                          padding: '4px 10px',
                          borderRadius: '6px',
                          fontSize: '0.75rem',
                          fontWeight: '600',
                          textTransform: 'capitalize',
                          background: monthlyViewMode === mode ? 'var(--color-primary)' : 'transparent',
                          color: monthlyViewMode === mode ? '#000' : 'var(--color-text-secondary)'
                        }}
                      >
                        {mode}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              <div style={{ flex: 1, width: '100%', minHeight: '270px' }}>
                <ResponsiveContainer width="100%" height={280}>
                  <BarChart data={primaryChartData} margin={{ top: 8, right: 8, left: 0, bottom: 4 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.06)" vertical={false} />
                    <XAxis dataKey={primaryXKey} stroke="var(--color-text-muted)" fontSize={11} />
                    <YAxis stroke="var(--color-text-muted)" fontSize={11} tickFormatter={formatAxisINR} width={58} />
                    <Tooltip content={<DarkChartTooltip />} />
                    <Bar dataKey="grossRevenue" name="Gross Revenue" fill="#D4AF37" radius={[5, 5, 0, 0]} maxBarSize={36} />
                    <Bar dataKey="netRevenue" name="Net Revenue" fill="#10B981" radius={[5, 5, 0, 0]} maxBarSize={36} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
              <div style={{ display: 'flex', gap: '16px', justifyContent: 'center', fontSize: '0.76rem', color: 'var(--color-text-secondary)', marginTop: '8px' }}>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                  <span style={{ width: '10px', height: '10px', borderRadius: '2px', background: '#D4AF37' }} /> Gross Revenue (incl. GST)
                </span>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                  <span style={{ width: '10px', height: '10px', borderRadius: '2px', background: '#10B981' }} /> Net Revenue (excl. GST)
                </span>
              </div>
            </div>

            {/* Payment Method Distribution Pie Chart */}
            <div className="glass-card" style={{ padding: '22px', display: 'flex', flexDirection: 'column', minHeight: '360px' }}>
              <h4 className="font-luxury" style={{ color: 'var(--color-primary-light)', fontSize: '1.15rem', marginBottom: '12px' }}>
                Payment Method Distribution
              </h4>
              <div style={{ flex: 1, width: '100%', minHeight: '220px' }}>
                <ResponsiveContainer width="100%" height={230}>
                  <PieChart>
                    <Pie
                      data={hasPayments ? paymentDist.filter((p) => p.amount > 0) : [{ label: 'No Paid Bills', amount: 1, method: 'empty' }]}
                      dataKey="amount"
                      nameKey="label"
                      cx="50%"
                      cy="50%"
                      innerRadius={56}
                      outerRadius={86}
                      paddingAngle={hasPayments ? 4 : 0}
                    >
                      {(hasPayments ? paymentDist.filter((p) => p.amount > 0) : [{ method: 'empty' }]).map((entry, idx) => (
                        <Cell
                          key={entry.method || idx}
                          fill={entry.method === 'empty' ? 'rgba(255,255,255,0.08)' : (PAYMENT_COLORS[entry.method] || '#D4AF37')}
                        />
                      ))}
                    </Pie>
                    {hasPayments && (
                      <Tooltip
                        formatter={(value) => formatINR(value)}
                        contentStyle={{
                          background: 'var(--color-bg-elevated)',
                          border: '1px solid rgba(212,175,55,0.35)',
                          borderRadius: '8px',
                          color: '#fff',
                          fontSize: '0.8rem'
                        }}
                      />
                    )}
                  </PieChart>
                </ResponsiveContainer>
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', marginTop: '8px' }}>
                {paymentDist.map((p) => (
                  <div key={p.method} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '0.82rem' }}>
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', color: 'var(--color-text-secondary)' }}>
                      <span style={{ width: '10px', height: '10px', borderRadius: '50%', background: PAYMENT_COLORS[p.method] }} />
                      {p.label} ({p.count})
                    </span>
                    <span style={{ color: '#fff', fontWeight: '600' }}>
                      {formatINR(p.amount)} <span style={{ color: 'var(--color-text-muted)', fontWeight: '400' }}>({p.percentage.toFixed(1)}%)</span>
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* CHARTS ROW 2: Multi-Horizon Revenue Trends (Daily / Weekly / Monthly) */}
          <div className="glass-card" style={{ padding: '22px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px', marginBottom: '16px' }}>
              <div>
                <h4 className="font-luxury" style={{ color: 'var(--color-primary-light)', fontSize: '1.15rem', margin: 0 }}>
                  {trendTab === 'daily'
                    ? 'Daily Revenue Trend'
                    : trendTab === 'weekly'
                      ? 'Weekly Revenue Trend (Last 8 Weeks)'
                      : 'Monthly Revenue Trend (Last 6 Months)'}
                </h4>
                <span style={{ fontSize: '0.76rem', color: 'var(--color-text-muted)' }}>
                  Anchored to selected period end date ({report?.period?.endDate || selectedDate})
                </span>
              </div>

              <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap', background: 'rgba(255,255,255,0.03)', padding: '4px', borderRadius: '10px', border: '1px solid rgba(255,255,255,0.06)' }}>
                {[
                  { id: 'daily', label: 'Daily Trend' },
                  { id: 'weekly', label: 'Weekly Trend' },
                  { id: 'monthly', label: 'Monthly Trend' }
                ].map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setTrendTab(opt.id)}
                    style={{
                      padding: '6px 12px',
                      borderRadius: '7px',
                      fontSize: '0.78rem',
                      fontWeight: '600',
                      background: trendTab === opt.id ? 'linear-gradient(135deg, var(--color-primary) 0%, var(--color-primary-dark) 100%)' : 'transparent',
                      color: trendTab === opt.id ? '#000' : 'var(--color-text-secondary)'
                    }}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <div style={{ width: '100%', height: '280px' }}>
              <ResponsiveContainer width="100%" height={280}>
                <AreaChart data={activeTrendData} margin={{ top: 8, right: 12, left: 0, bottom: 4 }}>
                  <defs>
                    <linearGradient id="revGrossFill" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#D4AF37" stopOpacity={0.42} />
                      <stop offset="95%" stopColor="#D4AF37" stopOpacity={0.02} />
                    </linearGradient>
                    <linearGradient id="revNetFill" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#10B981" stopOpacity={0.32} />
                      <stop offset="95%" stopColor="#10B981" stopOpacity={0.02} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.06)" vertical={false} />
                  <XAxis dataKey="label" stroke="var(--color-text-muted)" fontSize={11} />
                  <YAxis stroke="var(--color-text-muted)" fontSize={11} tickFormatter={formatAxisINR} width={58} />
                  <Tooltip content={<DarkChartTooltip />} />
                  <Area type="monotone" dataKey="grossRevenue" name="Gross Revenue" stroke="#D4AF37" strokeWidth={2.2} fill="url(#revGrossFill)" />
                  <Area type="monotone" dataKey="netRevenue" name="Net Revenue" stroke="#10B981" strokeWidth={2} fill="url(#revNetFill)" />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* DETAILED DAILY BREAKDOWN TABLE (matches CSV export 1:1) */}
          <div className="glass-card" style={{ padding: 0 }}>
            <div style={{ padding: '18px 22px', borderBottom: '1px solid rgba(255,255,255,0.06)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px' }}>
              <div>
                <h4 className="font-luxury" style={{ color: 'var(--color-primary-light)', fontSize: '1.15rem', margin: 0 }}>
                  Selected Period Financial Ledger
                </h4>
                <span style={{ fontSize: '0.76rem', color: 'var(--color-text-muted)' }}>
                  Exact MySQL daily paid-bill totals exported by the CSV download
                </span>
              </div>
              <span style={{ fontSize: '0.78rem', color: 'var(--color-text-secondary)' }}>
                {dailyTableRows.length} {dailyTableRows.length === 1 ? 'day' : 'days'} &bull; {summary.paidBills} paid {summary.paidBills === 1 ? 'bill' : 'bills'}
              </span>
            </div>

            <div className="admin-table-wrap">
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.84rem' }}>
                <thead>
                  <tr style={{ background: 'rgba(255,255,255,0.02)', borderBottom: '1px solid rgba(255,255,255,0.06)', color: 'var(--color-text-secondary)', textAlign: 'right' }}>
                    <th style={{ padding: '12px 16px', textAlign: 'left' }}>Date</th>
                    <th style={{ padding: '12px 14px', textAlign: 'center' }}>Paid Bills</th>
                    <th style={{ padding: '12px 14px' }}>Net Revenue</th>
                    <th style={{ padding: '12px 14px' }}>CGST (2.5%)</th>
                    <th style={{ padding: '12px 14px' }}>SGST (2.5%)</th>
                    <th style={{ padding: '12px 14px' }}>Total GST (5%)</th>
                    <th style={{ padding: '12px 14px' }}>Gross Revenue</th>
                    <th style={{ padding: '12px 14px' }}>Cash</th>
                    <th style={{ padding: '12px 14px' }}>Card</th>
                    <th style={{ padding: '12px 16px' }}>UPI</th>
                  </tr>
                </thead>
                <tbody>
                  {dailyTableRows.map((r) => (
                    <tr key={r.date} style={{ borderBottom: '1px solid rgba(255,255,255,0.03)', opacity: r.paidBills === 0 ? 0.55 : 1 }}>
                      <td style={{ padding: '11px 16px', textAlign: 'left', color: '#fff', fontWeight: '500', whiteSpace: 'nowrap' }}>
                        {r.date} <span style={{ color: 'var(--color-text-muted)', fontSize: '0.74rem' }}>({r.weekday})</span>
                      </td>
                      <td style={{ padding: '11px 14px', textAlign: 'center', color: r.paidBills > 0 ? 'var(--color-primary-light)' : 'var(--color-text-muted)', fontWeight: '600' }}>
                        {r.paidBills}
                      </td>
                      <td style={{ padding: '11px 14px', textAlign: 'right', color: '#fff' }}>{formatINR(r.netRevenue)}</td>
                      <td style={{ padding: '11px 14px', textAlign: 'right', color: 'var(--color-text-secondary)' }}>{formatINR(r.cgst)}</td>
                      <td style={{ padding: '11px 14px', textAlign: 'right', color: 'var(--color-text-secondary)' }}>{formatINR(r.sgst)}</td>
                      <td style={{ padding: '11px 14px', textAlign: 'right', color: 'var(--color-text-secondary)' }}>{formatINR(r.totalGst)}</td>
                      <td style={{ padding: '11px 14px', textAlign: 'right', color: 'var(--color-primary-light)', fontWeight: '700' }}>{formatINR(r.grossRevenue)}</td>
                      <td style={{ padding: '11px 14px', textAlign: 'right', color: 'var(--color-text-secondary)' }}>{formatINR(r.cash)}</td>
                      <td style={{ padding: '11px 14px', textAlign: 'right', color: 'var(--color-text-secondary)' }}>{formatINR(r.card)}</td>
                      <td style={{ padding: '11px 16px', textAlign: 'right', color: 'var(--color-text-secondary)' }}>{formatINR(r.upi)}</td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr style={{ background: 'rgba(212,175,55,0.08)', borderTop: '1px solid rgba(212,175,55,0.3)', fontWeight: '700' }}>
                    <td style={{ padding: '13px 16px', textAlign: 'left', color: 'var(--color-primary-light)' }}>TOTAL</td>
                    <td style={{ padding: '13px 14px', textAlign: 'center', color: '#fff' }}>{summary.paidBills}</td>
                    <td style={{ padding: '13px 14px', textAlign: 'right', color: '#fff' }}>{formatINR(summary.netRevenue)}</td>
                    <td style={{ padding: '13px 14px', textAlign: 'right', color: '#fff' }}>{formatINR(summary.totalCgst)}</td>
                    <td style={{ padding: '13px 14px', textAlign: 'right', color: '#fff' }}>{formatINR(summary.totalSgst)}</td>
                    <td style={{ padding: '13px 14px', textAlign: 'right', color: '#fff' }}>{formatINR(summary.totalGst)}</td>
                    <td style={{ padding: '13px 14px', textAlign: 'right', color: 'var(--color-primary-light)' }}>{formatINR(summary.grossRevenue)}</td>
                    <td style={{ padding: '13px 14px', textAlign: 'right', color: '#fff' }}>{formatINR(summary.paymentMethods.cash)}</td>
                    <td style={{ padding: '13px 14px', textAlign: 'right', color: '#fff' }}>{formatINR(summary.paymentMethods.card)}</td>
                    <td style={{ padding: '13px 16px', textAlign: 'right', color: '#fff' }}>{formatINR(summary.paymentMethods.upi)}</td>
                  </tr>
                </tfoot>
              </table>
            </div>
          </div>
        </>
      )}
    </div>
  );
};

export default AdminRevenueAnalytics;
