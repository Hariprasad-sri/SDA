import React, { useEffect, useState } from 'react';
import {
  FileSpreadsheet,
  FileText,
  Calendar,
  TrendingUp,
  AlertTriangle,
  CheckCircle2,
} from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  Cell,
} from 'recharts';
import { EXPENSE_CATEGORIES, type BunkSettings } from '@shared/types';
import { api, type MonthlyReportWithMaintenance } from '@/lib/api';
import { formatINR, formatLitres, formatShortDate } from '@/lib/format';
import { exportMonthlyReportExcel, exportMonthlyReportPDF } from '@/lib/exports';

interface MonthlyReportsViewProps {
  settings: BunkSettings;
  onJumpToDate: (date: string) => void;
}

export const MonthlyReportsView: React.FC<MonthlyReportsViewProps> = ({
  settings,
  onJumpToDate,
}) => {
  const now = new Date();
  const defaultMonth = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;

  const [filterMode, setFilterMode] = useState<'month' | 'range'>('month');
  const [month, setMonth] = useState(defaultMonth);
  const [fromDate, setFromDate] = useState(`${defaultMonth}-01`);
  const [toDate, setToDate] = useState(now.toISOString().slice(0, 10));
  const [report, setReport] = useState<MonthlyReportWithMaintenance | null>(null);
  const [loading, setLoading] = useState(false);

  const loadReport = () => {
    setLoading(true);
    const params = filterMode === 'month' ? { month } : { from: fromDate, to: toDate };
    api
      .getMonthlyReport(params)
      .then((res) => setReport(res))
      .catch(() => {})
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    loadReport();
  }, [filterMode, month, fromDate, toDate]);

  const chartData =
    report?.dailyRows.map((d) => ({
      date: formatShortDate(d.date),
      MS: Math.round(d.totalMsSales),
      HSD: Math.round(d.totalHsdSales),
      Other: Math.round(d.totalOtherSales),
      Cash: Math.round(d.totalCashCollection),
      UPI: Math.round(d.todayUpiSales),
      Card: Math.round(d.todayCardSales),
      UFill: Math.round(d.totalUfill),
      Difference: Number(d.dailyDifference.toFixed(2)),
    })) ?? [];

  const expenseChartData = report
    ? EXPENSE_CATEGORIES.map((cat) => ({
        category: cat,
        amount: report.expensesByCategory[cat] || 0,
      })).filter((x) => x.amount > 0)
    : [];

  return (
    <div className="space-y-6">
      {/* Filter & Export Bar */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 flex flex-wrap items-center justify-between gap-4 shadow-2xs">
        <div className="flex flex-wrap items-center gap-3">
          <div className="inline-flex rounded-xl bg-slate-100 p-1 text-xs font-semibold">
            <button
              type="button"
              onClick={() => setFilterMode('month')}
              className={`px-3 py-1.5 rounded-lg transition cursor-pointer ${
                filterMode === 'month' ? 'bg-[#0B192C] text-white' : 'text-slate-600'
              }`}
            >
              By Month
            </button>
            <button
              type="button"
              onClick={() => setFilterMode('range')}
              className={`px-3 py-1.5 rounded-lg transition cursor-pointer ${
                filterMode === 'range' ? 'bg-[#0B192C] text-white' : 'text-slate-600'
              }`}
            >
              Custom Date Range
            </button>
          </div>

          {filterMode === 'month' ? (
            <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl border border-slate-200 bg-slate-50">
              <Calendar className="w-4 h-4 text-slate-400" />
              <input
                type="month"
                value={month}
                onChange={(e) => setMonth(e.target.value)}
                className="bg-transparent text-sm font-semibold text-slate-800 focus:outline-none"
              />
            </div>
          ) : (
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <input
                type="date"
                value={fromDate}
                onChange={(e) => setFromDate(e.target.value)}
                className="px-3 py-1.5 rounded-xl border border-slate-200 font-semibold text-slate-800"
              />
              <span className="text-slate-400 font-semibold">to</span>
              <input
                type="date"
                value={toDate}
                onChange={(e) => setToDate(e.target.value)}
                className="px-3 py-1.5 rounded-xl border border-slate-200 font-semibold text-slate-800"
              />
            </div>
          )}
        </div>

        {report && (
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => exportMonthlyReportPDF(report, settings)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold cursor-pointer"
            >
              <FileText className="w-4 h-4" /> Export PDF
            </button>
            <button
              type="button"
              onClick={() => exportMonthlyReportExcel(report, settings)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold cursor-pointer"
            >
              <FileSpreadsheet className="w-4 h-4" /> Export Excel
            </button>
          </div>
        )}
      </div>

      {loading || !report ? (
        <div className="bg-white rounded-2xl border border-slate-200 p-12 text-center text-slate-500 text-sm">
          Loading monthly accounts report...
        </div>
      ) : (
        <>
          {/* Monthly KPIs Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-6 gap-4">
            <MetricCard
              label="Monthly MS Sales"
              value={formatINR(report.totalMsSales)}
              sub={formatLitres(report.totalMsLitres)}
            />
            <MetricCard
              label="Monthly HSD Sales"
              value={formatINR(report.totalHsdSales)}
              sub={formatLitres(report.totalHsdLitres)}
            />
            <MetricCard
              label="Monthly 2T Oil Sales"
              value={formatINR(report.totalTwoTSales)}
              sub="2T Oil Revenue"
            />
            <MetricCard
              label="Monthly Lubricants"
              value={formatINR(report.totalLubricantsSales)}
              sub="Lubricant Products"
            />
            <MetricCard
              label="Monthly ALP Sales"
              value={formatINR(report.totalAlpSales)}
              sub={formatLitres(report.totalAlpQuantity)}
            />
            <MetricCard
              label="Monthly AdBlue Sales"
              value={formatINR(report.totalAdBlueSales)}
              sub={formatLitres(report.totalAdBlueQty)}
            />
            <MetricCard
              label="Monthly Credit Bills"
              value={formatINR(report.totalCreditBillsSales)}
              sub={`Pending: ${formatINR(report.totalCreditPending, true)}`}
            />
            <MetricCard
              label="Monthly Total Sales"
              value={formatINR(report.totalSales)}
              sub={`${report.daysRecorded} days recorded`}
              dark
            />
            <MetricCard
              label="Monthly Expenses"
              value={formatINR(
                report.totalExpenses + (report.maintenanceSummary?.effectiveAddedTotal ?? 0)
              )}
              sub={`Daily ${formatINR(report.totalExpenses, true)} · Maint ${formatINR(report.maintenanceSummary?.totalMaintenanceExpenses ?? 0, true)}`}
              danger
            />
            {report.maintenanceSummary && (
              <>
                <MetricCard
                  label="Bunk Expenses Total"
                  value={formatINR(report.maintenanceSummary.bunkExpensesTotal)}
                  sub="Maintenance & Bunk"
                />
                <MetricCard
                  label="Staff Salary Total"
                  value={formatINR(report.maintenanceSummary.staffSalaryTotal)}
                  sub="Monthly Staff Payouts"
                />
                <MetricCard
                  label="EB Bill Total"
                  value={formatINR(report.maintenanceSummary.ebBillTotal)}
                  sub="Paid Electricity Bills"
                />
                <MetricCard
                  label="Total Maintenance & Exp."
                  value={formatINR(report.maintenanceSummary.totalMaintenanceExpenses)}
                  sub={
                    report.maintenanceSummary.includedInClosing
                      ? 'Included (deduplicated)'
                      : 'Tracked separately'
                  }
                  danger
                />
              </>
            )}
            <MetricCard
              label="Monthly Cash Coll."
              value={formatINR(report.totalCashCollection)}
              sub="Counter Cash Sales"
            />
            <MetricCard
              label="Monthly UPI Coll."
              value={formatINR(report.totalUpiCollection)}
              sub="PhonePe UPI Sales"
            />
            <MetricCard
              label="Monthly Card Coll."
              value={formatINR(report.totalCardCollection)}
              sub="Pine Labs POS Sales"
            />
            <MetricCard
              label="Monthly UFill"
              value={formatINR(report.totalUfill)}
              sub={`Other: ${formatINR(report.totalOtherReceipts, true)}`}
            />
            <MetricCard
              label="Pending Settlement"
              value={formatINR(report.latestTotalPending)}
              sub={`UPI ${formatINR(report.latestUpiPending, true)} · Card ${formatINR(report.latestCardPending, true)}`}
            />
            <div
              className={`rounded-2xl border p-4 ${
                report.differenceStatus === 'Matched'
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                  : report.differenceStatus === 'Shortage'
                  ? 'bg-rose-50 border-rose-200 text-rose-900'
                  : 'bg-amber-50 border-amber-200 text-amber-900'
              }`}
            >
              <div className="text-xs font-bold uppercase tracking-wider opacity-80 flex items-center justify-between">
                <span>Monthly Diff.</span>
                {report.differenceStatus === 'Matched' ? (
                  <CheckCircle2 className="w-4 h-4" />
                ) : (
                  <AlertTriangle className="w-4 h-4" />
                )}
              </div>
              <div className="text-lg font-extrabold font-mono-num mt-1.5">
                {formatINR(Math.abs(report.netDifference))}
              </div>
              <div className="text-[11px] font-semibold mt-1">
                {report.differenceStatus} · Short {formatINR(report.totalShortage, true)} / Exc{' '}
                {formatINR(report.totalExcess, true)}
              </div>
            </div>
          </div>

          {/* Charts */}
          <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
            {/* Daily Sales Stacked Chart */}
            <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-2xs">
              <div className="flex items-center gap-2 mb-4">
                <TrendingUp className="w-4 h-4 text-emerald-600" />
                <div>
                  <h3 className="text-sm font-bold text-slate-900">Day-wise Sales Breakdown</h3>
                  <p className="text-xs text-slate-500">MS (Petrol) + HSD (Diesel) + 2T &amp; Lubes</p>
                </div>
              </div>
              <div className="h-72">
                {chartData.length > 0 ? (
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={chartData}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                      <XAxis dataKey="date" tick={{ fontSize: 11, fill: '#64748b' }} />
                      <YAxis
                        tick={{ fontSize: 11, fill: '#64748b' }}
                        tickFormatter={(v) => `₹${Math.round(v / 1000)}k`}
                      />
                      <Tooltip formatter={(val: number) => formatINR(val)} />
                      <Legend wrapperStyle={{ fontSize: '11px' }} />
                      <Bar dataKey="MS" name="MS Petrol" stackId="s" fill="#059669" />
                      <Bar dataKey="HSD" name="HSD Diesel" stackId="s" fill="#0B192C" />
                      <Bar dataKey="Other" name="2T & Lubes" stackId="s" fill="#f59e0b" radius={[4, 4, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                ) : (
                  <div className="h-full flex items-center justify-center text-sm text-slate-400">
                    No records in selected period.
                  </div>
                )}
              </div>
            </div>

            {/* Daily Payment Mode Collection Chart */}
            <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-2xs">
              <div className="mb-4">
                <h3 className="text-sm font-bold text-slate-900">Day-wise Collection Mix</h3>
                <p className="text-xs text-slate-500">Cash vs PhonePe UPI vs Pine Labs Card vs UFill</p>
              </div>
              <div className="h-72">
                {chartData.length > 0 ? (
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={chartData}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                      <XAxis dataKey="date" tick={{ fontSize: 11, fill: '#64748b' }} />
                      <YAxis
                        tick={{ fontSize: 11, fill: '#64748b' }}
                        tickFormatter={(v) => `₹${Math.round(v / 1000)}k`}
                      />
                      <Tooltip formatter={(val: number) => formatINR(val)} />
                      <Legend wrapperStyle={{ fontSize: '11px' }} />
                      <Bar dataKey="Cash" stackId="c" fill="#10b981" />
                      <Bar dataKey="UPI" stackId="c" fill="#7c3aed" />
                      <Bar dataKey="Card" stackId="c" fill="#0284c7" />
                      <Bar dataKey="UFill" stackId="c" fill="#d97706" radius={[4, 4, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                ) : (
                  <div className="h-full flex items-center justify-center text-sm text-slate-400">
                    No records in selected period.
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Shortage/Excess & Expense Category Charts */}
          <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
            <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-2xs">
              <h3 className="text-sm font-bold text-slate-900 mb-1">Daily Shortage / Excess</h3>
              <p className="text-xs text-slate-500 mb-4">Positive (Red) = Shortage · Negative (Amber) = Excess</p>
              <div className="h-56">
                {chartData.length > 0 ? (
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={chartData}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                      <XAxis dataKey="date" tick={{ fontSize: 11, fill: '#64748b' }} />
                      <YAxis tick={{ fontSize: 11, fill: '#64748b' }} />
                      <Tooltip formatter={(val: number) => formatINR(val)} />
                      <Bar dataKey="Difference" name="Sales − Collection">
                        {chartData.map((entry, idx) => (
                          <Cell
                            key={idx}
                            fill={
                              entry.Difference > 0.01
                                ? '#e11d48'
                                : entry.Difference < -0.01
                                ? '#d97706'
                                : '#10b981'
                            }
                          />
                        ))}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                ) : (
                  <div className="h-full flex items-center justify-center text-sm text-slate-400">
                    No records in selected period.
                  </div>
                )}
              </div>
            </div>

            <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-2xs">
              <h3 className="text-sm font-bold text-slate-900 mb-1">Monthly Expense Breakdown</h3>
              <p className="text-xs text-slate-500 mb-4">Category totals across selected period</p>
              <div className="space-y-3">
                {expenseChartData.length === 0 ? (
                  <div className="py-12 text-center text-sm text-slate-400">
                    No expenses in selected period.
                  </div>
                ) : (
                  expenseChartData.map((item) => {
                    const pct =
                      report.totalExpenses > 0
                        ? Math.min(100, (item.amount / report.totalExpenses) * 100)
                        : 0;
                    return (
                      <div key={item.category}>
                        <div className="flex justify-between text-xs mb-1">
                          <span className="font-semibold text-slate-700">{item.category}</span>
                          <span className="font-mono-num font-bold text-slate-900">
                            {formatINR(item.amount)} ({pct.toFixed(1)}%)
                          </span>
                        </div>
                        <div className="h-2.5 rounded-full bg-slate-100 overflow-hidden">
                          <div
                            className="h-full rounded-full bg-[#0B192C]"
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          </div>

          {/* Complete Daily Ledger Table */}
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xs overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
              <div>
                <h3 className="text-sm font-bold text-slate-900">
                  Date-wise Monthly Ledger ({report.fromDate} to {report.toDate})
                </h3>
                <p className="text-xs text-slate-500">
                  Click any row to open that date&apos;s Daily Closing Report
                </p>
              </div>
              <span className="text-xs font-semibold text-slate-500">
                {report.daysRecorded} days
              </span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-xs sm:text-sm">
                <thead>
                  <tr className="bg-slate-50 text-slate-500 text-xs uppercase tracking-wider border-b border-slate-200">
                    <th className="py-3 px-4 text-left">Date</th>
                    <th className="py-3 px-3 text-right">MS Sales</th>
                    <th className="py-3 px-3 text-right">HSD Sales</th>
                    <th className="py-3 px-3 text-right">2T &amp; Lubes</th>
                    <th className="py-3 px-3 text-right">Total Sales</th>
                    <th className="py-3 px-3 text-right">Expenses</th>
                    <th className="py-3 px-3 text-right">Cash</th>
                    <th className="py-3 px-3 text-right">UPI</th>
                    <th className="py-3 px-3 text-right">Card</th>
                    <th className="py-3 px-3 text-right">UFill</th>
                    <th className="py-3 px-3 text-right">Pending</th>
                    <th className="py-3 px-4 text-right">Diff / Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 font-mono-num">
                  {report.dailyRows.length === 0 ? (
                    <tr>
                      <td colSpan={12} className="py-8 text-center font-sans text-slate-400">
                        No daily records found in this date range.
                      </td>
                    </tr>
                  ) : (
                    report.dailyRows.map((d) => (
                      <tr
                        key={d.date}
                        onClick={() => onJumpToDate(d.date)}
                        className="hover:bg-emerald-50/50 cursor-pointer transition"
                      >
                        <td className="py-2.5 px-4 font-sans font-bold text-slate-800 whitespace-nowrap">
                          {d.date}
                        </td>
                        <td className="py-2.5 px-3 text-right">{formatINR(d.totalMsSales, true)}</td>
                        <td className="py-2.5 px-3 text-right">{formatINR(d.totalHsdSales, true)}</td>
                        <td className="py-2.5 px-3 text-right">{formatINR(d.totalOtherSales, true)}</td>
                        <td className="py-2.5 px-3 text-right font-bold text-slate-900">
                          {formatINR(d.totalSales, true)}
                        </td>
                        <td className="py-2.5 px-3 text-right text-rose-600">
                          {formatINR(d.totalExpenses, true)}
                        </td>
                        <td className="py-2.5 px-3 text-right">{formatINR(d.totalCashCollection, true)}</td>
                        <td className="py-2.5 px-3 text-right">{formatINR(d.todayUpiSales, true)}</td>
                        <td className="py-2.5 px-3 text-right">{formatINR(d.todayCardSales, true)}</td>
                        <td className="py-2.5 px-3 text-right">{formatINR(d.totalUfill, true)}</td>
                        <td className="py-2.5 px-3 text-right text-amber-700">
                          {formatINR(d.totalPendingSettlement, true)}
                        </td>
                        <td className="py-2.5 px-4 text-right whitespace-nowrap">
                          <span
                            className={`inline-flex px-2 py-0.5 rounded-full text-[11px] font-bold ${
                              d.differenceStatus === 'Matched'
                                ? 'bg-emerald-50 text-emerald-700'
                                : d.differenceStatus === 'Shortage'
                                ? 'bg-rose-50 text-rose-700'
                                : 'bg-amber-50 text-amber-800'
                            }`}
                          >
                            {d.differenceStatus === 'Matched'
                              ? 'Matched'
                              : `${d.differenceStatus === 'Shortage' ? '-' : '+'}${formatINR(d.differenceAbs, true)}`}
                          </span>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
    </div>
  );
};

const MetricCard: React.FC<{
  label: string;
  value: string;
  sub: string;
  dark?: boolean;
  danger?: boolean;
}> = ({ label, value, sub, dark, danger }) => (
  <div
    className={`rounded-2xl border p-4 ${
      dark
        ? 'bg-[#0B192C] text-white border-slate-800'
        : 'bg-white border-slate-200/80 text-slate-900'
    }`}
  >
    <div className={`text-xs font-semibold ${dark ? 'text-emerald-400' : 'text-slate-500'}`}>
      {label}
    </div>
    <div
      className={`text-lg font-extrabold font-mono-num mt-1.5 ${
        danger ? 'text-rose-600' : ''
      }`}
    >
      {value}
    </div>
    <div className={`text-[11px] mt-1 ${dark ? 'text-slate-400' : 'text-slate-400'}`}>{sub}</div>
  </div>
);
