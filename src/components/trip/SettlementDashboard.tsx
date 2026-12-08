import { useMemo, useState } from 'react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  AreaChart,
  Area,
  CartesianGrid,
  Legend,
  Cell,
} from 'recharts';
import { ArrowRight, Copy, Check, CheckCircle2, Lock } from 'lucide-react';
import { computeTripAnalytics } from '../../lib/finance/calculator';
import { formatMoney, formatSignedMoney, fromMinor } from '../../lib/finance/currency';
import { useTheme } from '../../lib/theme/ThemeContext';
import type { Member, TripBundle } from '../../types/trip';

interface SettlementDashboardProps {
  bundle: TripBundle;
  currentMember: Member | null;
  onCloseTrip?: () => void;
  closingTrip?: boolean;
}

const CATEGORY_COLORS = ['#6366F1', '#10B981', '#0EA5E9', '#F59E0B', '#8B5CF6', '#64748B'];

export function SettlementDashboard({
  bundle,
  currentMember,
  onCloseTrip,
  closingTrip,
}: SettlementDashboardProps) {
  const { theme } = useTheme();
  const isDark = theme === 'dark';
  const [copied, setCopied] = useState(false);
  const currency = bundle.trip.baseCurrency;
  const isClosed = bundle.trip.status === 'closed';
  const isAdmin = currentMember?.role === 'admin';

  const gridStroke = isDark ? '#262626' : '#E2E8F0';
  const axisTickMuted = isDark ? '#A3A3A3' : '#64748B';
  const axisTickStrong = isDark ? '#F5F5F5' : '#0F172A';
  const tooltipStyle = isDark
    ? { backgroundColor: '#0A0A0A', border: '1px solid #262626', borderRadius: '0.5rem', color: '#F5F5F5' }
    : { backgroundColor: '#FFFFFF', border: '1px solid #E2E8F0', borderRadius: '0.5rem', color: '#0F172A' };

  const analytics = useMemo(
    () => computeTripAnalytics(bundle.members, bundle.expenses),
    [bundle.members, bundle.expenses]
  );

  const memberNameById = useMemo(
    () => new Map(bundle.members.map((m) => [m.id, m.name])),
    [bundle.members]
  );

  const categoryChartData = useMemo(
    () =>
      analytics.categoryBreakdown
        .filter((c) => c.totalMinor > 0)
        .map((c) => ({
          name: c.label,
          amount: fromMinor(c.totalMinor),
          totalMinor: c.totalMinor,
          percentage: c.percentage,
          count: c.count,
        })),
    [analytics.categoryBreakdown]
  );

  const dayTrendData = useMemo(
    () =>
      analytics.dayWiseTrend.map((d) => ({
        date: d.date.slice(5), // MM-DD
        fullDate: d.date,
        daily: fromMinor(d.dailyMinor),
        cumulative: fromMinor(d.cumulativeMinor),
      })),
    [analytics.dayWiseTrend]
  );

  const paidVsConsumedData = useMemo(
    () =>
      analytics.memberBalances.map((b) => ({
        name: b.name,
        Paid: fromMinor(b.paidMinor),
        Consumed: fromMinor(b.consumedMinor),
      })),
    [analytics.memberBalances]
  );

  const buildSummaryText = () => {
    const lines = [
      `TripSplit Settlement — ${bundle.trip.name}`,
      `Route: ${bundle.stops.map((s) => s.name).join(' → ')}`,
      `Total Trip Spend: ${formatMoney(analytics.totalSpendMinor, currency)}`,
      `Average Per Person: ${formatMoney(analytics.perPersonAverageMinor, currency)}`,
      '',
      'Minimal Settlement Transfers:',
    ];
    if (analytics.simplifiedTransfers.length === 0) {
      lines.push('All members are already settled.');
    } else {
      for (const t of analytics.simplifiedTransfers) {
        const from = memberNameById.get(t.fromMemberId) ?? 'Member';
        const to = memberNameById.get(t.toMemberId) ?? 'Member';
        lines.push(`• ${from} pays ${to}: ${formatMoney(t.amountMinor, currency)}`);
      }
    }
    return lines.join('\n');
  };

  const handleCopySummary = async () => {
    try {
      await navigator.clipboard.writeText(buildSummaryText());
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // clipboard blocked
    }
  };

  const activeCount = bundle.members.filter((m) => m.isActive).length;
  const savedTransfers = Math.max(
    0,
    analytics.rawTransferCount - analytics.simplifiedTransfers.length
  );

  return (
    <div className="space-y-6">
      {/* Status & Primary Action Banner */}
      <div className="bg-white dark:bg-neutral-950 border border-slate-200 dark:border-neutral-800 rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <p className="text-xs font-medium text-indigo-700 dark:text-indigo-400">
            {isClosed ? 'Final End-of-Trip Settlement' : 'Live Settlement Preview'}
          </p>
          <h2 className="text-lg font-semibold text-slate-900 dark:text-neutral-100 mt-0.5">
            {isClosed
              ? `${bundle.trip.name} is closed and ready to settle`
              : `Live cost analysis for ${bundle.trip.name}`}
          </h2>
          <p className="text-xs text-slate-500 dark:text-neutral-400 mt-1">
            {isClosed
              ? 'Edits are locked while closed. Any Trip Admin can reopen the trip if needed.'
              : 'Preview updates live as expenses are added. Close the trip when ready to lock the final settlement.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleCopySummary}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs sm:text-sm font-medium text-slate-700 dark:text-neutral-200 bg-white dark:bg-neutral-900 border border-slate-300 dark:border-neutral-700 hover:bg-slate-50 dark:hover:bg-neutral-800 rounded-lg transition-colors whitespace-nowrap"
          >
            {copied ? (
              <>
                <Check className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                Copied summary
              </>
            ) : (
              <>
                <Copy className="w-4 h-4" />
                Copy summary
              </>
            )}
          </button>

          {!isClosed && isAdmin && onCloseTrip && (
            <button
              type="button"
              onClick={onCloseTrip}
              disabled={closingTrip}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs sm:text-sm font-medium text-white bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap"
            >
              <Lock className="w-3.5 h-3.5" />
              {closingTrip ? 'Closing...' : 'Close trip & lock'}
            </button>
          )}
        </div>
      </div>

      {/* 1. KPI Summary Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white dark:bg-neutral-950 border border-slate-200 dark:border-neutral-800 rounded-xl p-4">
          <p className="text-xs text-slate-500 dark:text-neutral-400">Total trip cost</p>
          <p className="text-xl sm:text-2xl font-bold font-mono-num text-slate-900 dark:text-neutral-100 mt-1">
            {formatMoney(analytics.totalSpendMinor, currency)}
          </p>
          <p className="text-xs text-slate-500 dark:text-neutral-400 mt-1">{bundle.expenses.length} expenses</p>
        </div>

        <div className="bg-white dark:bg-neutral-950 border border-slate-200 dark:border-neutral-800 rounded-xl p-4">
          <p className="text-xs text-slate-500 dark:text-neutral-400">Per-person average</p>
          <p className="text-xl sm:text-2xl font-bold font-mono-num text-slate-900 dark:text-neutral-100 mt-1">
            {formatMoney(analytics.perPersonAverageMinor, currency)}
          </p>
          <p className="text-xs text-slate-500 dark:text-neutral-400 mt-1">
            Across {bundle.members.length} travelers
          </p>
        </div>

        <div className="bg-white dark:bg-neutral-950 border border-slate-200 dark:border-neutral-800 rounded-xl p-4">
          <p className="text-xs text-slate-500 dark:text-neutral-400">Group roster</p>
          <p className="text-xl sm:text-2xl font-bold font-mono-num text-slate-900 dark:text-neutral-100 mt-1">
            {activeCount}/{bundle.members.length}
          </p>
          <p className="text-xs text-slate-500 dark:text-neutral-400 mt-1">Active travelers</p>
        </div>

        <div className="bg-white dark:bg-neutral-950 border border-slate-200 dark:border-neutral-800 rounded-xl p-4">
          <p className="text-xs text-slate-500 dark:text-neutral-400">Minimal transfers</p>
          <p className="text-xl sm:text-2xl font-bold font-mono-num text-indigo-700 dark:text-indigo-400 mt-1">
            {analytics.simplifiedTransfers.length}
          </p>
          <p className="text-xs text-slate-500 dark:text-neutral-400 mt-1">
            {savedTransfers > 0
              ? `Down from ${analytics.rawTransferCount} raw debts`
              : `${analytics.rawTransferCount} pairwise obligations`}
          </p>
        </div>
      </div>

      {/* 2. Minimal Settlement Plan */}
      <div className="bg-white dark:bg-neutral-950 border border-slate-200 dark:border-neutral-800 rounded-xl p-5 sm:p-6">
        <div className="flex flex-wrap items-baseline justify-between gap-2 pb-4 border-b border-slate-200 dark:border-neutral-800">
          <div>
            <h3 className="text-base font-semibold text-slate-900 dark:text-neutral-100">
              Minimal settlement plan
            </h3>
            <p className="text-xs text-slate-500 dark:text-neutral-400 mt-0.5">
              Simplified from <span className="font-mono-num font-semibold text-slate-800 dark:text-neutral-200">{analytics.rawTransferCount}</span> raw pairwise debts to{' '}
              <span className="font-mono-num font-semibold text-indigo-700 dark:text-indigo-400">
                {analytics.simplifiedTransfers.length}
              </span>{' '}
              minimal payments (zero circular transfers).
            </p>
          </div>
        </div>

        {analytics.simplifiedTransfers.length === 0 ? (
          <div className="py-8 text-center flex flex-col items-center gap-2">
            <CheckCircle2 className="w-7 h-7 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
            <p className="text-sm font-semibold text-slate-900 dark:text-neutral-100">Everyone is settled up!</p>
            <p className="text-xs text-slate-500 dark:text-neutral-400">No payments are required between members.</p>
          </div>
        ) : (
          <div className="divide-y divide-slate-200 dark:divide-neutral-800">
            {analytics.simplifiedTransfers.map((t, idx) => {
              const fromName = memberNameById.get(t.fromMemberId) ?? 'Member';
              const toName = memberNameById.get(t.toMemberId) ?? 'Member';
              return (
                <div
                  key={`${t.fromMemberId}-${t.toMemberId}-${t.amountMinor}`}
                  className="py-3.5 flex items-center justify-between gap-4"
                >
                  <div className="flex items-center gap-2.5 text-sm min-w-0">
                    <span className="font-mono-num text-xs text-slate-400 dark:text-neutral-500">0{idx + 1}.</span>
                    <span className="font-semibold text-rose-700 dark:text-rose-400 truncate">{fromName}</span>
                    <ArrowRight className="w-4 h-4 text-slate-400 dark:text-neutral-500 shrink-0" aria-hidden="true" />
                    <span className="font-semibold text-emerald-700 dark:text-emerald-400 truncate">{toName}</span>
                  </div>
                  <span className="text-base font-bold font-mono-num text-slate-900 dark:text-neutral-100 shrink-0">
                    {formatMoney(t.amountMinor, currency)}
                  </span>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* 3. Charts Grid: Category Breakdown & Day-Wise Trend */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Category Breakdown */}
        <div className="bg-white dark:bg-neutral-950 border border-slate-200 dark:border-neutral-800 rounded-xl p-5">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-neutral-100">Category-wise breakdown</h3>
          <p className="text-xs text-slate-500 dark:text-neutral-400 mt-0.5">
            Distribution of group spending across categories
          </p>

          {categoryChartData.length === 0 ? (
            <p className="text-xs text-slate-500 dark:text-neutral-400 py-16 text-center">No expense data yet.</p>
          ) : (
            <>
              <div
                className="h-56 mt-4"
                role="img"
                aria-label={`Category-wise spending bar chart across ${categoryChartData.length} categories totaling ${formatMoney(analytics.totalSpendMinor, currency)}`}
              >
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={categoryChartData} layout="vertical" margin={{ left: 10, right: 20 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} horizontal={false} />
                    <XAxis type="number" tick={{ fontSize: 11, fill: axisTickMuted }} />
                    <YAxis
                      dataKey="name"
                      type="category"
                      width={76}
                      tick={{ fontSize: 12, fill: axisTickStrong }}
                    />
                    <Tooltip
                      contentStyle={tooltipStyle}
                      formatter={(value: unknown) => [
                        formatMoney(Math.round(Number(value) * 100), currency),
                        'Spend',
                      ]}
                    />
                    <Bar dataKey="amount" radius={[0, 6, 6, 0]} barSize={22}>
                      {categoryChartData.map((entry, i) => (
                        <Cell key={entry.name} fill={CATEGORY_COLORS[i % CATEGORY_COLORS.length]} />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>

              <div className="mt-4 pt-3 border-t border-slate-200 dark:border-neutral-800 space-y-1.5 text-xs">
                {categoryChartData.map((c) => (
                  <div key={c.name} className="flex items-center justify-between">
                    <span className="text-slate-700 dark:text-neutral-300">
                      {c.name} <span className="text-slate-400 dark:text-neutral-500">({c.count})</span>
                    </span>
                    <span className="font-mono-num font-medium text-slate-900 dark:text-neutral-100">
                      {formatMoney(c.totalMinor, currency)}{' '}
                      <span className="text-slate-500 dark:text-neutral-400">({c.percentage}%)</span>
                    </span>
                  </div>
                ))}
              </div>
            </>
          )}
        </div>

        {/* Day-Wise Spending Trend */}
        <div className="bg-white dark:bg-neutral-950 border border-slate-200 dark:border-neutral-800 rounded-xl p-5">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-neutral-100">Day-wise spending trend</h3>
          <p className="text-xs text-slate-500 dark:text-neutral-400 mt-0.5">
            Daily outlays and cumulative spend across trip dates
          </p>

          {dayTrendData.length === 0 ? (
            <p className="text-xs text-slate-500 dark:text-neutral-400 py-16 text-center">No daily spending data yet.</p>
          ) : (
            <>
              <div
                className="h-64 mt-4"
                role="img"
                aria-label={`Day-wise spending trend area chart across ${dayTrendData.length} days`}
              >
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={dayTrendData} margin={{ top: 10, right: 16, left: 0, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} />
                    <XAxis dataKey="date" tick={{ fontSize: 11, fill: axisTickMuted }} />
                    <YAxis tick={{ fontSize: 11, fill: axisTickMuted }} />
                    <Tooltip
                      contentStyle={tooltipStyle}
                      formatter={(value: unknown, name: unknown) => [
                        formatMoney(Math.round(Number(value) * 100), currency),
                        String(name),
                      ]}
                    />
                    <Legend wrapperStyle={{ fontSize: 12, color: axisTickMuted }} />
                    <Area
                      type="monotone"
                      dataKey="cumulative"
                      name="Cumulative"
                      stroke="#6366F1"
                      fill={isDark ? 'rgba(99, 102, 241, 0.18)' : '#EEF2FF'}
                      strokeWidth={2}
                    />
                    <Area
                      type="monotone"
                      dataKey="daily"
                      name="Daily spend"
                      stroke="#10B981"
                      fill={isDark ? 'rgba(16, 185, 129, 0.16)' : '#ECFDF5'}
                      strokeWidth={2}
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
              <table className="sr-only">
                <caption>Day-wise spending trend summary</caption>
                <thead>
                  <tr>
                    <th scope="col">Date</th>
                    <th scope="col">Daily spend</th>
                    <th scope="col">Cumulative spend</th>
                  </tr>
                </thead>
                <tbody>
                  {analytics.dayWiseTrend.map((d) => (
                    <tr key={d.date}>
                      <td>{d.date}</td>
                      <td>{formatMoney(d.dailyMinor, currency)}</td>
                      <td>{formatMoney(d.cumulativeMinor, currency)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </>
          )}
        </div>
      </div>

      {/* 4. Paid vs. Actual Consumed Chart + Exact Table */}
      <div className="bg-white dark:bg-neutral-950 border border-slate-200 dark:border-neutral-800 rounded-xl p-5 sm:p-6">
        <h3 className="text-sm font-semibold text-slate-900 dark:text-neutral-100">Paid vs. actual consumed</h3>
        <p className="text-xs text-slate-500 dark:text-neutral-400 mt-0.5">
          Fair comparison accounting for late joiners, early exits, and partial splits
        </p>

        <div
          className="h-64 mt-4"
          role="img"
          aria-label={`Paid versus actual consumed bar chart for ${paidVsConsumedData.length} travelers`}
        >
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={paidVsConsumedData} margin={{ top: 10, right: 16, left: 0, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} />
              <XAxis dataKey="name" tick={{ fontSize: 12, fill: axisTickStrong }} />
              <YAxis tick={{ fontSize: 11, fill: axisTickMuted }} />
              <Tooltip
                contentStyle={tooltipStyle}
                formatter={(value: unknown, name: unknown) => [
                  formatMoney(Math.round(Number(value) * 100), currency),
                  String(name),
                ]}
              />
              <Legend wrapperStyle={{ fontSize: 12, color: axisTickMuted }} />
              <Bar dataKey="Paid" fill="#6366F1" radius={[4, 4, 0, 0]} maxBarSize={36} />
              <Bar dataKey="Consumed" fill={isDark ? '#64748B' : '#94A3B8'} radius={[4, 4, 0, 0]} maxBarSize={36} />
            </BarChart>
          </ResponsiveContainer>
        </div>

        {/* Exact Tabular Ledger */}
        <div className="mt-5 overflow-x-auto">
          <table className="w-full text-sm border-t border-slate-200 dark:border-neutral-800">
            <caption className="sr-only">
              Per-traveler paid, consumed, and net settlement balance ledger
            </caption>
            <thead>
              <tr className="text-xs text-slate-500 dark:text-neutral-400 border-b border-slate-200 dark:border-neutral-800">
                <th scope="col" className="py-2.5 text-left font-medium">Traveler</th>
                <th scope="col" className="py-2.5 text-right font-medium">Paid</th>
                <th scope="col" className="py-2.5 text-right font-medium">Consumed</th>
                <th scope="col" className="py-2.5 text-right font-medium">Net position</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-neutral-800/80">
              {analytics.memberBalances.map((b) => (
                <tr key={b.memberId}>
                  <td className="py-2.5 font-medium text-slate-900 dark:text-neutral-100">
                    {b.name}
                    {!b.isActive && (
                      <span className="text-xs font-normal text-slate-500 dark:text-neutral-400"> (Left)</span>
                    )}
                  </td>
                  <td className="py-2.5 text-right font-mono-num text-slate-700 dark:text-neutral-300">
                    {formatMoney(b.paidMinor, currency)}
                  </td>
                  <td className="py-2.5 text-right font-mono-num text-slate-700 dark:text-neutral-300">
                    {formatMoney(b.consumedMinor, currency)}
                  </td>
                  <td
                    className={`py-2.5 text-right font-mono-num font-semibold ${
                      b.netBalanceMinor > 0
                        ? 'text-emerald-700 dark:text-emerald-400'
                        : b.netBalanceMinor < 0
                          ? 'text-rose-700 dark:text-rose-400'
                          : 'text-slate-500 dark:text-neutral-400'
                    }`}
                  >
                    {formatSignedMoney(b.netBalanceMinor, currency)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
