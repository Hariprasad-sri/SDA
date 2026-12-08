import React, { useEffect, useState } from 'react';
import {
  Fuel,
  Droplets,
  Wrench,
  Flame,
  ReceiptIndianRupee,
  Banknote,
  TrendingUp,
  ArrowRight,
  AlertTriangle,
  Wallet,
  Truck,
  Beaker,
  FileSpreadsheet,
  Users,
} from 'lucide-react';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  BarChart,
  Bar,
  PieChart,
  Pie,
  Cell,
  Legend,
} from 'recharts';
import type {
  DailyAccountSummary,
  IntegratedDashboardSnapshot,
  MonthlyReportSummary,
  TransportSummaryRow,
} from '@shared/types';
import type { NavSection } from './Layout';
import { api } from '@/lib/api';
import { formatINR, formatLitres, formatShortDate } from '@/lib/format';

interface DashboardViewProps {
  summary: DailyAccountSummary;
  trend: DailyAccountSummary[];
  mtd: MonthlyReportSummary | null;
  allTimePendingCredit: number;
  onNavigate: (section: NavSection) => void;
}

const PIE_COLORS = ['#0B192C', '#059669', '#0284C7', '#D97706', '#6366F1', '#14B8A6'];

export const DashboardView: React.FC<DashboardViewProps> = ({
  summary,
  trend,
  mtd,
  allTimePendingCredit,
  onNavigate,
}) => {
  const [transportSummary, setTransportSummary] = useState<{
    transports: TransportSummaryRow[];
    totals: {
      totalCredit: number;
      totalReceived: number;
      totalOutstanding: number;
    };
  } | null>(null);

  const [integrated, setIntegrated] = useState<IntegratedDashboardSnapshot | null>(null);

  useEffect(() => {
    const loadDashboard = () => {
      api
        .listTransports()
        .then((res) => setTransportSummary(res))
        .catch(() => {});
      api
        .getIntegratedDashboard(summary.date)
        .then((res) => setIntegrated(res))
        .catch(() => {});
    };
    loadDashboard();
    window.addEventListener('shridevi:recon-modules-changed', loadDashboard);
    return () => window.removeEventListener('shridevi:recon-modules-changed', loadDashboard);
  }, [summary.date]);

  const summaryCards = [
    {
      title: 'Total MS (Petrol) Sales',
      value: formatINR(summary.totalMsSales),
      sub: formatLitres(summary.totalMsLitres),
      icon: Fuel,
      accent: 'text-emerald-600 bg-emerald-50',
      target: 'ms-sales' as NavSection,
    },
    {
      title: 'Total HSD (Diesel) Sales',
      value: formatINR(summary.totalHsdSales),
      sub: formatLitres(summary.totalHsdLitres),
      icon: Droplets,
      accent: 'text-sky-600 bg-sky-50',
      target: 'hsd-sales' as NavSection,
    },
    {
      title: '2T Oil Sales',
      value: formatINR(summary.twoTOilSales),
      sub: `${summary.twoTQtySold} units sold`,
      icon: Flame,
      accent: 'text-amber-600 bg-amber-50',
      target: 'oil-lubricants' as NavSection,
    },
    {
      title: 'Lubricants Sales',
      value: formatINR(summary.totalLubricantsSales),
      sub: `${summary.totalLubricantQty} units sold`,
      icon: Wrench,
      accent: 'text-indigo-600 bg-indigo-50',
      target: 'oil-lubricants' as NavSection,
    },
    {
      title: 'Total ALP Sales',
      value: formatINR(summary.totalAlpSales),
      sub: `${formatLitres(summary.totalAlpQuantity)} · Recv ${formatINR(summary.totalAlpReceived, true)}`,
      icon: Truck,
      accent: 'text-teal-700 bg-teal-50',
      target: 'alp-entry' as NavSection,
    },
    {
      title: 'Total AdBlue Sales',
      value: formatINR(summary.totalAdBlueSales),
      sub: `${formatLitres(summary.totalAdBlueQty)} · Bal ${formatLitres(summary.adBlue.closingStock)}`,
      icon: Beaker,
      accent: summary.adBlue.isLowStock
        ? 'text-amber-700 bg-amber-100'
        : 'text-cyan-700 bg-cyan-50',
      target: 'adblue-sales' as NavSection,
    },
    {
      title: 'Total Credit Bills',
      value: formatINR(summary.totalCreditBillsSales),
      sub: `${summary.creditBills.length} bills · Recv ${formatINR(summary.creditCollectionReceivedToday, true)}`,
      icon: FileSpreadsheet,
      accent: 'text-amber-700 bg-amber-50',
      target: 'credit-bills' as NavSection,
    },
    {
      title: 'Total Pending Credit',
      value: formatINR(summary.totalPendingCreditToday),
      sub: `All-Time Due: ${formatINR(allTimePendingCredit, true)}`,
      icon: Users,
      accent: 'text-rose-700 bg-rose-50',
      target: 'credit-reports' as NavSection,
    },
    {
      title: 'Total Fuel Sales',
      value: formatINR(summary.totalFuelSales),
      sub: `${formatLitres(summary.totalFuelLitres)} combined`,
      icon: TrendingUp,
      accent: 'text-white bg-[#0B192C]',
      highlight: true,
      target: 'daily-entry' as NavSection,
    },
    {
      title: 'Total Expenses',
      value: formatINR(summary.totalExpenses),
      sub: `Cash: ${formatINR(summary.cashExpenses, true)}`,
      icon: ReceiptIndianRupee,
      accent: 'text-rose-600 bg-rose-50',
      target: 'expenses' as NavSection,
    },
    {
      title: 'Total Cash Collection',
      value: formatINR(summary.totalCashCollection),
      sub: `Cash Avail: ${formatINR(summary.expectedClosingCash, true)}`,
      icon: Banknote,
      accent: 'text-emerald-700 bg-emerald-50',
      target: 'daily-entry' as NavSection,
    },
    {
      title: 'Total Daily Sales',
      value: formatINR(summary.totalSales),
      sub: `Actual Coll: ${formatINR(summary.totalCollection, true)}`,
      icon: Wallet,
      accent: 'text-white bg-emerald-600',
      highlight: true,
      target: 'daily-closing' as NavSection,
    },
  ];

  const trendChartData = trend.map((d) => ({
    label: formatShortDate(d.date),
    MS: Math.round(d.totalMsSales),
    HSD: Math.round(d.totalHsdSales),
    ALPAdBlue: Math.round(d.totalAlpSales + d.totalAdBlueSales),
    TotalSales: Math.round(d.totalSales),
    Expenses: Math.round(d.totalExpenses),
  }));

  const paymentMixData = [
    { name: 'Cash', value: summary.totalCashCollection },
    { name: 'PhonePe UPI', value: summary.todayUpiSales },
    { name: 'Pine Labs Card', value: summary.todayCardSales },
    { name: 'UFill', value: summary.totalUfill },
    { name: 'ALP & Credit Recv', value: summary.totalAlpReceived + summary.creditCollectionReceivedToday },
    { name: 'Other', value: summary.totalOtherReceipts },
  ].filter((d) => d.value > 0);

  return (
    <div className="space-y-6">
      {/* Integrated Master Overview & Live Sync Status */}
      {integrated && (
        <div className="bg-white rounded-2xl border border-slate-200 shadow-2xs overflow-hidden">
          <div className="px-5 py-3.5 bg-gradient-to-r from-[#0B192C] to-[#132948] text-white flex flex-wrap items-center justify-between gap-2">
            <div>
              <div className="text-[10px] font-bold uppercase tracking-widest text-emerald-400">
                Live Interconnected Accounting &amp; Stock Overview · {integrated.date}
              </div>
              <h2 className="text-sm sm:text-base font-extrabold">
                Master Bunk Status (Sales · Settlements · Credit · EBMS/HSD DSR)
              </h2>
            </div>
            <div className="flex flex-wrap items-center gap-2 text-[11px] font-bold">
              <button
                type="button"
                onClick={() => onNavigate('ms-sales')}
                className="px-2.5 py-1 rounded-lg bg-white/10 hover:bg-white/20 text-emerald-300 cursor-pointer"
              >
                MS Pumps: {integrated.pumpStatus.msEntered}/{integrated.pumpStatus.msTotal}
              </button>
              <button
                type="button"
                onClick={() => onNavigate('hsd-sales')}
                className="px-2.5 py-1 rounded-lg bg-white/10 hover:bg-white/20 text-sky-300 cursor-pointer"
              >
                HSD Pumps: {integrated.pumpStatus.hsdEntered}/{integrated.pumpStatus.hsdTotal}
              </button>
              <span
                className={`px-2.5 py-1 rounded-lg ${
                  integrated.pumpStatus.phonePeSaved
                    ? 'bg-emerald-500/20 text-emerald-300'
                    : 'bg-amber-500/20 text-amber-300'
                }`}
              >
                PhonePe: {integrated.pumpStatus.phonePeSaved ? 'Saved' : 'Pending'}
              </span>
            </div>
          </div>

          <div className="p-4 grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 text-xs">
            <button
              type="button"
              onClick={() => onNavigate('phonepe-settlement')}
              className="text-left rounded-xl border border-slate-200 p-3 hover:border-emerald-400 transition cursor-pointer"
            >
              <div className="text-[10px] font-bold uppercase text-slate-500">PhonePe Calc</div>
              <div className="text-sm sm:text-base font-extrabold font-mono-num text-slate-900 mt-0.5">
                {formatINR(integrated.phonePeTotal)}
              </div>
            </button>

            <button
              type="button"
              onClick={() => onNavigate('pine-labs-pos')}
              className="text-left rounded-xl border border-slate-200 p-3 hover:border-emerald-400 transition cursor-pointer"
            >
              <div className="text-[10px] font-bold uppercase text-slate-500">Pine Labs POS</div>
              <div className="text-sm sm:text-base font-extrabold font-mono-num text-slate-900 mt-0.5">
                {formatINR(integrated.pineLabsPosTotal)}
              </div>
            </button>

            <button
              type="button"
              onClick={() => onNavigate('ufill-entry')}
              className="text-left rounded-xl border border-slate-200 p-3 hover:border-emerald-400 transition cursor-pointer"
            >
              <div className="text-[10px] font-bold uppercase text-slate-500">UFill · Bank</div>
              <div className="text-sm sm:text-base font-extrabold font-mono-num text-slate-900 mt-0.5">
                {formatINR(integrated.ufillTotal + integrated.bankEntryTotal)}
              </div>
              <div className="text-[10px] text-slate-500 font-mono-num">
                UF {formatINR(integrated.ufillTotal, true)} · Bk {formatINR(integrated.bankEntryTotal, true)}
              </div>
            </button>

            <button
              type="button"
              onClick={() => onNavigate('daily-entry')}
              className="text-left rounded-xl border border-emerald-200 bg-emerald-50/40 p-3 hover:border-emerald-400 transition cursor-pointer"
            >
              <div className="text-[10px] font-bold uppercase text-emerald-800">Daily Net Balance</div>
              <div className="text-sm sm:text-base font-extrabold font-mono-num text-emerald-950 mt-0.5">
                {formatINR(integrated.dailyNetBalance)}
              </div>
              <div className="text-[10px] text-emerald-700 font-semibold">
                {integrated.reconciliationStatus}
              </div>
            </button>

            <button
              type="button"
              onClick={() => onNavigate('dsr-entry')}
              className="text-left rounded-xl border border-slate-200 p-3 hover:border-emerald-400 transition cursor-pointer"
            >
              <div className="text-[10px] font-bold uppercase text-slate-500">EBMS DSR Stock</div>
              <div className="text-sm sm:text-base font-extrabold font-mono-num text-slate-900 mt-0.5">
                {formatLitres(integrated.ebmsStock.closingStock)}
              </div>
              <div className="text-[10px] text-slate-500">
                {integrated.ebmsStock.date ? `As of ${integrated.ebmsStock.date}` : 'Not recorded'}
              </div>
            </button>

            <button
              type="button"
              onClick={() => onNavigate('hsd-dsr-entry')}
              className="text-left rounded-xl border border-slate-200 p-3 hover:border-emerald-400 transition cursor-pointer"
            >
              <div className="text-[10px] font-bold uppercase text-slate-500">HSD DSR Stock</div>
              <div className="text-sm sm:text-base font-extrabold font-mono-num text-slate-900 mt-0.5">
                {formatLitres(integrated.hsdStock.closingStock)}
              </div>
              <div className="text-[10px] text-slate-500">
                {integrated.hsdStock.date ? `As of ${integrated.hsdStock.date}` : 'Not recorded'}
              </div>
            </button>
          </div>

          {integrated.alerts.length > 0 && (
            <div className="px-4 pb-3 space-y-1.5">
              {integrated.alerts.map((al) => (
                <div
                  key={al.id}
                  className={`px-3 py-2 rounded-xl border text-xs flex items-center gap-2 ${
                    al.severity === 'error'
                      ? 'bg-rose-50 border-rose-200 text-rose-900'
                      : al.severity === 'warning'
                      ? 'bg-amber-50 border-amber-200 text-amber-900'
                      : 'bg-sky-50 border-sky-200 text-sky-900'
                  }`}
                >
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                  <span>
                    <strong>{al.module}:</strong> {al.message}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Warnings: Negative Reading or Low AdBlue Stock */}
      {summary.hasValidationWarnings && (
        <div className="rounded-xl bg-rose-50 border border-rose-200 px-4 py-3 flex items-center gap-3 text-rose-800 text-sm">
          <AlertTriangle className="w-5 h-5 shrink-0 text-rose-600" />
          <span>
            Validation Warning: One or more MS/HSD nozzles or AdBlue stock figures have an invalid
            closing reading. Please review entries.
          </span>
        </div>
      )}

      {summary.adBlue.isLowStock && (
        <div className="rounded-xl bg-amber-50 border border-amber-200 px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-amber-900 text-sm">
          <div className="flex items-center gap-2.5">
            <Beaker className="w-5 h-5 shrink-0 text-amber-600" />
            <span>
              <strong>Low AdBlue Stock Alert:</strong> Closing stock is down to{' '}
              <strong className="font-mono-num">{formatLitres(summary.adBlue.closingStock)}</strong>.
            </span>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('adblue-sales')}
            className="text-xs font-bold px-3 py-1.5 rounded-lg bg-amber-600 text-white hover:bg-amber-700 cursor-pointer"
          >
            Check AdBlue Stock →
          </button>
        </div>
      )}

      {/* Summary KPI Cards Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-4">
        {summaryCards.map((card) => {
          const Icon = card.icon;
          return (
            <button
              key={card.title}
              type="button"
              onClick={() => onNavigate(card.target)}
              className={`text-left rounded-2xl p-4 sm:p-5 border transition hover:shadow-md cursor-pointer group ${
                card.highlight
                  ? 'bg-white border-emerald-200/80 shadow-sm'
                  : 'bg-white border-slate-200/80 shadow-2xs hover:border-slate-300'
              }`}
            >
              <div className="flex items-start justify-between gap-2 mb-3">
                <span className="text-xs font-semibold text-slate-500 leading-snug">
                  {card.title}
                </span>
                <div
                  className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${card.accent}`}
                >
                  <Icon className="w-4 h-4" />
                </div>
              </div>
              <div className="text-lg sm:text-xl font-extrabold text-slate-900 font-mono-num tracking-tight">
                {card.value}
              </div>
              <div className="text-xs text-slate-500 mt-1.5 font-medium flex items-center justify-between">
                <span className="truncate">{card.sub}</span>
                <ArrowRight className="w-3.5 h-3.5 opacity-0 group-hover:opacity-100 text-emerald-600 transition shrink-0" />
              </div>
            </button>
          );
        })}
      </div>

      {/* Charts Row */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
        <div className="xl:col-span-2 bg-white rounded-2xl border border-slate-200/80 p-5 shadow-2xs">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
            <div>
              <h3 className="text-sm font-bold text-slate-900">Recent Daily Sales Trend</h3>
              <p className="text-xs text-slate-500">MS Petrol + HSD Diesel + ALP &amp; AdBlue</p>
            </div>
            {mtd && (
              <div className="text-right">
                <div className="text-[11px] text-slate-500 font-medium">Month-to-Date Sales</div>
                <div className="text-sm font-bold font-mono-num text-emerald-700">
                  {formatINR(mtd.totalSales)}
                </div>
              </div>
            )}
          </div>
          <div className="h-72">
            {trendChartData.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={trendChartData} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                  <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#64748b' }} />
                  <YAxis
                    tick={{ fontSize: 11, fill: '#64748b' }}
                    tickFormatter={(v) => `₹${Math.round(v / 1000)}k`}
                  />
                  <Tooltip
                    formatter={(value: number) => formatINR(value)}
                    contentStyle={{
                      borderRadius: '12px',
                      border: '1px solid #e2e8f0',
                      fontSize: '12px',
                    }}
                  />
                  <Legend wrapperStyle={{ fontSize: '12px' }} />
                  <Bar dataKey="MS" name="MS (Petrol)" stackId="a" fill="#059669" />
                  <Bar dataKey="HSD" name="HSD (Diesel)" stackId="a" fill="#0B192C" />
                  <Bar
                    dataKey="ALPAdBlue"
                    name="ALP & AdBlue"
                    stackId="a"
                    fill="#0284c7"
                    radius={[6, 6, 0, 0]}
                  />
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <div className="h-full flex items-center justify-center text-sm text-slate-400">
                Save daily entries to view sales trend chart.
              </div>
            )}
          </div>
        </div>

        {/* Payment Collection Mix */}
        <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-2xs flex flex-col">
          <div className="mb-3">
            <h3 className="text-sm font-bold text-slate-900">Today&apos;s Actual Collection Split</h3>
            <p className="text-xs text-slate-500">Cash, UPI, Card, UFill, ALP &amp; Credit Received</p>
          </div>
          <div className="h-60 flex-1">
            {paymentMixData.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={paymentMixData}
                    dataKey="value"
                    nameKey="name"
                    cx="50%"
                    cy="50%"
                    innerRadius={52}
                    outerRadius={82}
                    paddingAngle={3}
                  >
                    {paymentMixData.map((_, idx) => (
                      <Cell key={idx} fill={PIE_COLORS[idx % PIE_COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip formatter={(val: number) => formatINR(val)} />
                  <Legend wrapperStyle={{ fontSize: '11px' }} />
                </PieChart>
              </ResponsiveContainer>
            ) : (
              <div className="h-full flex items-center justify-center text-sm text-slate-400">
                No payment collections entered yet for this date.
              </div>
            )}
          </div>
          <div className="pt-3 border-t border-slate-100 flex items-center justify-between text-xs">
            <span className="text-slate-500 font-medium">Expected Closing Cash</span>
            <span className="font-mono-num font-bold text-emerald-700 text-sm">
              {formatINR(summary.expectedClosingCash)}
            </span>
          </div>
        </div>
      </div>

      {/* Bottom Row: Revenue vs Expense + Nozzle Snapshot */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-2xs">
          <h3 className="text-sm font-bold text-slate-900 mb-1">Daily Revenue &amp; Expense Curve</h3>
          <p className="text-xs text-slate-500 mb-4">Total Daily Sales vs Operating Expenses</p>
          <div className="h-56">
            {trendChartData.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={trendChartData}>
                  <defs>
                    <linearGradient id="salesGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#059669" stopOpacity={0.25} />
                      <stop offset="95%" stopColor="#059669" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                  <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#64748b' }} />
                  <YAxis
                    tick={{ fontSize: 11, fill: '#64748b' }}
                    tickFormatter={(v) => `₹${Math.round(v / 1000)}k`}
                  />
                  <Tooltip formatter={(val: number) => formatINR(val)} />
                  <Area
                    type="monotone"
                    dataKey="TotalSales"
                    name="Total Sales"
                    stroke="#059669"
                    strokeWidth={2.5}
                    fill="url(#salesGrad)"
                  />
                  <Area
                    type="monotone"
                    dataKey="Expenses"
                    name="Expenses"
                    stroke="#e11d48"
                    strokeWidth={2}
                    fill="transparent"
                  />
                </AreaChart>
              </ResponsiveContainer>
            ) : (
              <div className="h-full flex items-center justify-center text-sm text-slate-400">
                No historical data yet.
              </div>
            )}
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-2xs">
          <div className="flex items-center justify-between mb-3">
            <div>
              <h3 className="text-sm font-bold text-slate-900">Today&apos;s Nozzle Readings Snapshot</h3>
              <p className="text-xs text-slate-500">MS 1–4 &amp; HSD 1–4 dispensed litres</p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('ms-sales')}
              className="text-xs font-semibold text-emerald-700 hover:underline cursor-pointer"
            >
              Edit Nozzles →
            </button>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="rounded-xl bg-emerald-50/60 border border-emerald-100 p-3">
              <div className="text-xs font-bold text-emerald-800 mb-2">MS (Petrol)</div>
              <div className="space-y-1.5 text-xs">
                {summary.msNozzles.map((n) => (
                  <div key={n.nozzleCode} className="flex justify-between font-mono-num">
                    <span className="text-slate-600">{n.nozzleCode}</span>
                    <span className="font-semibold text-slate-900">{formatLitres(n.litresSold)}</span>
                  </div>
                ))}
                <div className="pt-1.5 border-t border-emerald-200 flex justify-between font-bold text-emerald-900 font-mono-num">
                  <span>Total</span>
                  <span>{formatLitres(summary.totalMsLitres)}</span>
                </div>
              </div>
            </div>

            <div className="rounded-xl bg-slate-50 border border-slate-200 p-3">
              <div className="text-xs font-bold text-slate-800 mb-2">HSD (Diesel)</div>
              <div className="space-y-1.5 text-xs">
                {summary.hsdNozzles.map((n) => (
                  <div key={n.nozzleCode} className="flex justify-between font-mono-num">
                    <span className="text-slate-600">{n.nozzleCode}</span>
                    <span className="font-semibold text-slate-900">{formatLitres(n.litresSold)}</span>
                  </div>
                ))}
                <div className="pt-1.5 border-t border-slate-200 flex justify-between font-bold text-slate-900 font-mono-num">
                  <span>Total</span>
                  <span>{formatLitres(summary.totalHsdLitres)}</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Transport-wise Credit Bill Outstanding Summary */}
      {transportSummary && (
        <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-2xs space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-[#0B192C] text-emerald-400 flex items-center justify-center">
                <Truck className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-sm font-extrabold text-slate-900">
                  Transport Credit Bill Outstanding Summary
                </h3>
                <p className="text-xs text-slate-500">
                  Live totals across all transports · Auto-updated from Daily Accounts &amp; Payments
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('credit-ledger')}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#0B192C] hover:bg-[#132948] text-white text-xs font-bold cursor-pointer"
            >
              Open Credit Ledger <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="rounded-xl bg-slate-50 border border-slate-200 p-3.5">
              <div className="text-[11px] font-bold uppercase text-slate-500">
                Total Credit Bills
              </div>
              <div className="text-xl font-extrabold font-mono-num text-slate-900 mt-0.5">
                {formatINR(transportSummary.totals.totalCredit)}
              </div>
            </div>
            <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-3.5">
              <div className="text-[11px] font-bold uppercase text-emerald-800">
                Total Received
              </div>
              <div className="text-xl font-extrabold font-mono-num text-emerald-700 mt-0.5">
                {formatINR(transportSummary.totals.totalReceived)}
              </div>
            </div>
            <div className="rounded-xl bg-rose-50 border border-rose-200 p-3.5">
              <div className="text-[11px] font-bold uppercase text-rose-800">
                Total Outstanding
              </div>
              <div className="text-xl font-extrabold font-mono-num text-rose-700 mt-0.5">
                {formatINR(transportSummary.totals.totalOutstanding)}
              </div>
            </div>
          </div>

          {transportSummary.transports.some((t) => t.isActive) && (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
              {transportSummary.transports
                .filter((t) => t.isActive)
                .slice(0, 8)
                .map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => onNavigate('credit-ledger')}
                  className="text-left rounded-xl border border-slate-200 hover:border-emerald-400 bg-slate-50/50 hover:bg-emerald-50/30 p-3 transition cursor-pointer"
                >
                  <div className="text-xs font-extrabold text-slate-900 truncate">{t.name}</div>
                  <div className="mt-1.5 flex items-center justify-between text-[11px] font-mono-num">
                    <span className="text-slate-500">Outstanding:</span>
                    <span
                      className={`font-extrabold ${
                        t.outstandingBalance > 0.01 ? 'text-rose-700' : 'text-emerald-700'
                      }`}
                    >
                      {formatINR(t.outstandingBalance)}
                    </span>
                  </div>
                  <div className="mt-0.5 flex items-center justify-between text-[10px] font-mono-num text-slate-400">
                    <span>Bill: {formatINR(t.totalCredit, true)}</span>
                    <span>Recv: {formatINR(t.totalReceived, true)}</span>
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
