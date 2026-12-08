import React, { useEffect, useState } from 'react';
import {
  Truck,
  Beaker,
  FileSpreadsheet,
  FileText,
  Printer,
  Calendar,
  Search,
  AlertTriangle,
} from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
} from 'recharts';
import {
  ADBLUE_PAYMENT_MODES,
  ALP_PAYMENT_MODES,
  type AdBlueReportResponse,
  type AlpReportResponse,
  type BunkSettings,
} from '@shared/types';
import { api } from '@/lib/api';
import { formatINR, formatLitres, formatNum, formatShortDate } from '@/lib/format';
import {
  exportAdBlueReportExcel,
  exportAdBlueReportPDF,
  exportAlpReportExcel,
  exportAlpReportPDF,
} from '@/lib/exports';

type ReportTab =
  | 'alp-daily'
  | 'alp-monthly'
  | 'adblue-daily'
  | 'adblue-stock'
  | 'adblue-monthly';

interface AlpAdBlueReportsViewProps {
  settings: BunkSettings;
  onJumpToDate: (date: string) => void;
}

export const AlpAdBlueReportsView: React.FC<AlpAdBlueReportsViewProps> = ({
  settings,
  onJumpToDate,
}) => {
  const now = new Date();
  const defaultMonth = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;

  const [tab, setTab] = useState<ReportTab>('alp-daily');
  const [filterMode, setFilterMode] = useState<'month' | 'range'>('month');
  const [month, setMonth] = useState(defaultMonth);
  const [fromDate, setFromDate] = useState(`${defaultMonth}-01`);
  const [toDate, setToDate] = useState(now.toISOString().slice(0, 10));
  const [search, setSearch] = useState('');

  const [alpReport, setAlpReport] = useState<AlpReportResponse | null>(null);
  const [adBlueReport, setAdBlueReport] = useState<AdBlueReportResponse | null>(null);
  const [loading, setLoading] = useState(false);

  const isAlp = tab.startsWith('alp');

  useEffect(() => {
    setLoading(true);
    const params = filterMode === 'month' ? { month } : { from: fromDate, to: toDate };
    Promise.all([api.getAlpReport(params), api.getAdBlueReport(params)])
      .then(([alp, ab]) => {
        setAlpReport(alp);
        setAdBlueReport(ab);
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [filterMode, month, fromDate, toDate]);

  const filteredAlpEntries =
    alpReport?.entries.filter((e) => {
      if (!search.trim()) return true;
      const q = search.toLowerCase();
      return (
        e.customerName.toLowerCase().includes(q) ||
        e.vehicleNumber.toLowerCase().includes(q) ||
        e.billNumber.toLowerCase().includes(q) ||
        e.paymentMode.toLowerCase().includes(q)
      );
    }) ?? [];

  const filteredAdBlueRows =
    adBlueReport?.rows.filter((r) => {
      if (!search.trim()) return true;
      const q = search.toLowerCase();
      return (
        r.date.includes(q) ||
        r.paymentMode.toLowerCase().includes(q) ||
        r.remarks.toLowerCase().includes(q)
      );
    }) ?? [];

  return (
    <div className="space-y-6">
      {/* Top Tabs & Filters */}
      <div className="no-print bg-white rounded-2xl border border-slate-200 p-4 space-y-3 shadow-2xs">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap gap-1.5">
            {(
              [
                { id: 'alp-daily', label: 'ALP Daily Report', icon: Truck },
                { id: 'alp-monthly', label: 'ALP Monthly Report', icon: Truck },
                { id: 'adblue-daily', label: 'AdBlue Daily Report', icon: Beaker },
                { id: 'adblue-stock', label: 'AdBlue Stock Report', icon: Beaker },
                { id: 'adblue-monthly', label: 'AdBlue Monthly Report', icon: Beaker },
              ] as const
            ).map((t) => {
              const Icon = t.icon;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setTab(t.id)}
                  className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold transition cursor-pointer ${
                    tab === t.id
                      ? 'bg-[#0B192C] text-white'
                      : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  {t.label}
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#0B192C] text-white text-xs font-semibold cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" /> Print
            </button>
            <button
              type="button"
              onClick={() => {
                if (isAlp && alpReport) exportAlpReportPDF(alpReport, settings);
                if (!isAlp && adBlueReport) exportAdBlueReportPDF(adBlueReport, settings);
              }}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold cursor-pointer"
            >
              <FileText className="w-3.5 h-3.5" /> PDF
            </button>
            <button
              type="button"
              onClick={() => {
                if (isAlp && alpReport) exportAlpReportExcel(alpReport, settings);
                if (!isAlp && adBlueReport) exportAdBlueReportExcel(adBlueReport, settings);
              }}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold cursor-pointer"
            >
              <FileSpreadsheet className="w-3.5 h-3.5" /> Excel
            </button>
          </div>
        </div>

        {/* Date Filter & Search */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-100">
          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex rounded-xl bg-slate-100 p-1 text-xs font-semibold">
              <button
                type="button"
                onClick={() => setFilterMode('month')}
                className={`px-3 py-1 rounded-lg cursor-pointer ${
                  filterMode === 'month' ? 'bg-emerald-600 text-white' : 'text-slate-600'
                }`}
              >
                Month
              </button>
              <button
                type="button"
                onClick={() => setFilterMode('range')}
                className={`px-3 py-1 rounded-lg cursor-pointer ${
                  filterMode === 'range' ? 'bg-emerald-600 text-white' : 'text-slate-600'
                }`}
              >
                Date Range
              </button>
            </div>

            {filterMode === 'month' ? (
              <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 bg-slate-50">
                <Calendar className="w-3.5 h-3.5 text-slate-400" />
                <input
                  type="month"
                  value={month}
                  onChange={(e) => setMonth(e.target.value)}
                  className="bg-transparent text-xs font-semibold focus:outline-none"
                />
              </div>
            ) : (
              <div className="flex items-center gap-1.5 text-xs">
                <input
                  type="date"
                  value={fromDate}
                  onChange={(e) => setFromDate(e.target.value)}
                  className="px-2.5 py-1.5 rounded-xl border border-slate-200 font-semibold"
                />
                <span>to</span>
                <input
                  type="date"
                  value={toDate}
                  onChange={(e) => setToDate(e.target.value)}
                  className="px-2.5 py-1.5 rounded-xl border border-slate-200 font-semibold"
                />
              </div>
            )}
          </div>

          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={isAlp ? 'Search customer, vehicle, bill...' : 'Search date, mode, remarks...'}
              className="pl-8 pr-3 py-1.5 rounded-xl border border-slate-200 text-xs w-56 focus:border-emerald-600 focus:outline-none"
            />
          </div>
        </div>
      </div>

      {loading ? (
        <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center text-sm text-slate-400">
          Loading report data...
        </div>
      ) : isAlp && alpReport ? (
        <div className="space-y-6 print-container">
          {/* ALP KPI Strip */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-[#0B192C] text-white rounded-2xl p-4">
              <div className="text-xs text-emerald-400 font-semibold">Total ALP Sales</div>
              <div className="text-2xl font-extrabold font-mono-num mt-1">
                {formatINR(alpReport.totalSales)}
              </div>
              <div className="text-xs text-slate-400 mt-1">{alpReport.entries.length} ALP bills</div>
            </div>
            <div className="bg-white rounded-2xl border border-slate-200 p-4">
              <div className="text-xs text-slate-500 font-semibold">Total ALP Quantity</div>
              <div className="text-2xl font-extrabold font-mono-num mt-1">
                {formatLitres(alpReport.totalQuantity)}
              </div>
              <div className="text-xs text-slate-400 mt-1">
                {alpReport.fromDate} to {alpReport.toDate}
              </div>
            </div>
            <div className="bg-white rounded-2xl border border-emerald-200 bg-emerald-50/40 p-4">
              <div className="text-xs text-emerald-800 font-semibold">ALP Received</div>
              <div className="text-2xl font-extrabold font-mono-num text-emerald-900 mt-1">
                {formatINR(alpReport.totalReceived)}
              </div>
            </div>
            <div className="bg-white rounded-2xl border border-amber-200 bg-amber-50/40 p-4">
              <div className="text-xs text-amber-800 font-semibold">ALP Balance Pending</div>
              <div className="text-2xl font-extrabold font-mono-num text-amber-900 mt-1">
                {formatINR(alpReport.totalPending)}
              </div>
            </div>
          </div>

          {/* Payment-Wise Breakdown */}
          <div className="bg-white rounded-2xl border border-slate-200 p-5">
            <h3 className="text-sm font-bold text-slate-900 mb-3">ALP Payment-wise Summary</h3>
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
              {ALP_PAYMENT_MODES.map((m) => {
                const stat = alpReport.byPaymentMode[m];
                return (
                  <div key={m} className="rounded-xl border border-slate-200 bg-slate-50/70 p-3">
                    <div className="text-xs font-bold text-slate-500">{m}</div>
                    <div className="text-base font-extrabold font-mono-num text-slate-900 mt-1">
                      {formatINR(stat?.amount ?? 0)}
                    </div>
                    <div className="text-[11px] text-slate-500 mt-0.5">
                      {stat?.count ?? 0} bills · {formatNum(stat?.quantity ?? 0)} L
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* ALP Monthly Chart */}
          {tab === 'alp-monthly' && (
            <div className="bg-white rounded-2xl border border-slate-200 p-5">
              <h3 className="text-sm font-bold text-slate-900 mb-4">Day-wise ALP Sales Trend</h3>
              <div className="h-64">
                {alpReport.dailyTotals.length > 0 ? (
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart
                      data={alpReport.dailyTotals.map((d) => ({
                        date: formatShortDate(d.date),
                        Sales: Math.round(d.sales),
                        Received: Math.round(d.received),
                      }))}
                    >
                      <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                      <XAxis dataKey="date" tick={{ fontSize: 11 }} />
                      <YAxis tick={{ fontSize: 11 }} tickFormatter={(v) => `₹${Math.round(v / 1000)}k`} />
                      <Tooltip formatter={(val: number) => formatINR(val)} />
                      <Legend wrapperStyle={{ fontSize: '11px' }} />
                      <Bar dataKey="Sales" fill="#0B192C" radius={[4, 4, 0, 0]} />
                      <Bar dataKey="Received" fill="#059669" radius={[4, 4, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                ) : (
                  <div className="h-full flex items-center justify-center text-sm text-slate-400">
                    No ALP data for selected period.
                  </div>
                )}
              </div>
            </div>
          )}

          {/* ALP Table */}
          <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-100">
              <h3 className="text-sm font-bold text-slate-900">
                {tab === 'alp-daily' ? 'ALP Detailed Entries' : 'ALP Day-wise Summary'}
              </h3>
            </div>
            <div className="overflow-x-auto">
              {tab === 'alp-daily' ? (
                <table className="w-full text-xs sm:text-sm">
                  <thead>
                    <tr className="bg-slate-50 text-slate-500 text-xs uppercase border-b border-slate-200">
                      <th className="py-3 px-4 text-left">Date</th>
                      <th className="py-3 px-3 text-left">Bill No.</th>
                      <th className="py-3 px-3 text-left">Customer / Vehicle</th>
                      <th className="py-3 px-3 text-center">Fuel</th>
                      <th className="py-3 px-3 text-center">Mode</th>
                      <th className="py-3 px-3 text-right">Qty (L)</th>
                      <th className="py-3 px-3 text-right">Rate</th>
                      <th className="py-3 px-3 text-right">Total ALP</th>
                      <th className="py-3 px-3 text-right">Received</th>
                      <th className="py-3 px-4 text-right">Pending</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 font-mono-num">
                    {filteredAlpEntries.length === 0 ? (
                      <tr>
                        <td colSpan={10} className="py-8 text-center font-sans text-slate-400">
                          No ALP entries found.
                        </td>
                      </tr>
                    ) : (
                      filteredAlpEntries.map((e) => (
                        <tr key={e.id} className="hover:bg-slate-50">
                          <td className="py-2.5 px-4 font-sans">
                            <button
                              type="button"
                              onClick={() => onJumpToDate(e.date)}
                              className="font-semibold text-emerald-700 hover:underline cursor-pointer"
                            >
                              {e.date}
                            </button>
                          </td>
                          <td className="py-2.5 px-3">{e.billNumber || '—'}</td>
                          <td className="py-2.5 px-3 font-sans">
                            <div className="font-semibold text-slate-900">{e.customerName}</div>
                            <div className="text-[11px] text-slate-500 font-mono-num">
                              {e.vehicleNumber || '—'}
                            </div>
                          </td>
                          <td className="py-2.5 px-3 text-center font-sans font-bold">{e.fuelType}</td>
                          <td className="py-2.5 px-3 text-center font-sans">
                            <span className="px-2 py-0.5 rounded-full bg-slate-100 text-xs font-semibold">
                              {e.paymentMode}
                            </span>
                          </td>
                          <td className="py-2.5 px-3 text-right">{formatNum(e.quantity)}</td>
                          <td className="py-2.5 px-3 text-right">{formatINR(e.ratePerLitre)}</td>
                          <td className="py-2.5 px-3 text-right font-bold">
                            {formatINR(e.totalBillAmount)}
                          </td>
                          <td className="py-2.5 px-3 text-right text-emerald-700 font-semibold">
                            {formatINR(e.amountReceived)}
                          </td>
                          <td className="py-2.5 px-4 text-right text-amber-800 font-bold">
                            {formatINR(e.balancePending)}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              ) : (
                <table className="w-full text-xs sm:text-sm">
                  <thead>
                    <tr className="bg-slate-50 text-slate-500 text-xs uppercase border-b border-slate-200">
                      <th className="py-3 px-4 text-left">Date</th>
                      <th className="py-3 px-3 text-right">Bills</th>
                      <th className="py-3 px-3 text-right">Total Qty (L)</th>
                      <th className="py-3 px-3 text-right">ALP Sales</th>
                      <th className="py-3 px-3 text-right">Received</th>
                      <th className="py-3 px-4 text-right">Pending</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 font-mono-num">
                    {alpReport.dailyTotals.map((d) => (
                      <tr key={d.date} className="hover:bg-slate-50">
                        <td className="py-2.5 px-4 font-sans">
                          <button
                            type="button"
                            onClick={() => onJumpToDate(d.date)}
                            className="font-semibold text-emerald-700 hover:underline cursor-pointer"
                          >
                            {d.date}
                          </button>
                        </td>
                        <td className="py-2.5 px-3 text-right">{d.count}</td>
                        <td className="py-2.5 px-3 text-right">{formatNum(d.quantity)} L</td>
                        <td className="py-2.5 px-3 text-right font-bold">{formatINR(d.sales)}</td>
                        <td className="py-2.5 px-3 text-right text-emerald-700">
                          {formatINR(d.received)}
                        </td>
                        <td className="py-2.5 px-4 text-right text-amber-800">
                          {formatINR(d.pending)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          </div>
        </div>
      ) : adBlueReport ? (
        <div className="space-y-6 print-container">
          {/* Low Stock Banner */}
          {adBlueReport.isCurrentlyLowStock && (
            <div className="rounded-xl bg-amber-50 border border-amber-200 p-4 flex items-center gap-3 text-amber-900 text-sm">
              <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0" />
              <span>
                <strong>Low Stock Alert:</strong> Latest closing AdBlue stock is{' '}
                <strong className="font-mono-num">
                  {formatLitres(adBlueReport.latestClosingStock)}
                </strong>{' '}
                (threshold: {formatLitres(adBlueReport.lowStockThreshold)}).
              </span>
            </div>
          )}

          {/* AdBlue KPI Strip */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-[#0B192C] text-white rounded-2xl p-4">
              <div className="text-xs text-sky-300 font-semibold">Total AdBlue Sales</div>
              <div className="text-2xl font-extrabold font-mono-num mt-1">
                {formatINR(adBlueReport.totalSales)}
              </div>
              <div className="text-xs text-slate-400 mt-1">{adBlueReport.rows.length} days</div>
            </div>
            <div className="bg-white rounded-2xl border border-slate-200 p-4">
              <div className="text-xs text-slate-500 font-semibold">Total Quantity Sold</div>
              <div className="text-2xl font-extrabold font-mono-num text-sky-800 mt-1">
                {formatLitres(adBlueReport.totalQuantitySold)}
              </div>
            </div>
            <div className="bg-white rounded-2xl border border-emerald-200 bg-emerald-50/40 p-4">
              <div className="text-xs text-emerald-800 font-semibold">Stock Replenished</div>
              <div className="text-2xl font-extrabold font-mono-num text-emerald-900 mt-1">
                +{formatLitres(adBlueReport.totalStockReceived)}
              </div>
            </div>
            <div
              className={`rounded-2xl border p-4 ${
                adBlueReport.isCurrentlyLowStock
                  ? 'bg-amber-50 border-amber-300 text-amber-900'
                  : 'bg-white border-slate-200 text-slate-900'
              }`}
            >
              <div className="text-xs font-semibold opacity-80">Latest Closing Stock</div>
              <div className="text-2xl font-extrabold font-mono-num mt-1">
                {formatLitres(adBlueReport.latestClosingStock)}
              </div>
              <div className="text-xs mt-0.5">
                {adBlueReport.isCurrentlyLowStock ? 'Low Stock Warning' : 'Healthy Stock'}
              </div>
            </div>
          </div>

          {/* Payment Mode Breakdown for AdBlue Monthly */}
          {tab === 'adblue-monthly' && (
            <div className="bg-white rounded-2xl border border-slate-200 p-5">
              <h3 className="text-sm font-bold text-slate-900 mb-3">
                AdBlue Payment Mode Breakdown
              </h3>
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                {ADBLUE_PAYMENT_MODES.map((m) => {
                  const s = adBlueReport.byPaymentMode[m];
                  return (
                    <div key={m} className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                      <div className="text-xs font-bold text-slate-500">{m}</div>
                      <div className="text-lg font-extrabold font-mono-num text-slate-900 mt-1">
                        {formatINR(s?.amount ?? 0)}
                      </div>
                      <div className="text-[11px] text-slate-500">
                        {formatNum(s?.quantity ?? 0)} L · {s?.days ?? 0} days
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Stock Level Chart for AdBlue Stock / Monthly */}
          {(tab === 'adblue-stock' || tab === 'adblue-monthly') && (
            <div className="bg-white rounded-2xl border border-slate-200 p-5">
              <h3 className="text-sm font-bold text-slate-900 mb-4">
                {tab === 'adblue-stock'
                  ? 'AdBlue Closing Stock & Daily Consumption (Litres)'
                  : 'AdBlue Monthly Daily Sales (INR)'}
              </h3>
              <div className="h-64">
                {adBlueReport.rows.length > 0 ? (
                  <ResponsiveContainer width="100%" height="100%">
                    {tab === 'adblue-stock' ? (
                      <LineChart
                        data={adBlueReport.rows.map((r) => ({
                          date: formatShortDate(r.date),
                          ClosingStock: r.closingStock,
                          QtySold: r.quantitySold,
                        }))}
                      >
                        <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                        <XAxis dataKey="date" tick={{ fontSize: 11 }} />
                        <YAxis tick={{ fontSize: 11 }} />
                        <Tooltip />
                        <Legend wrapperStyle={{ fontSize: '11px' }} />
                        <Line
                          type="monotone"
                          dataKey="ClosingStock"
                          name="Closing Stock (L)"
                          stroke="#0284c7"
                          strokeWidth={2.5}
                        />
                        <Line
                          type="monotone"
                          dataKey="QtySold"
                          name="Qty Sold (L)"
                          stroke="#059669"
                          strokeWidth={2}
                        />
                      </LineChart>
                    ) : (
                      <BarChart
                        data={adBlueReport.rows.map((r) => ({
                          date: formatShortDate(r.date),
                          Sales: Math.round(r.totalSalesAmount),
                        }))}
                      >
                        <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                        <XAxis dataKey="date" tick={{ fontSize: 11 }} />
                        <YAxis tick={{ fontSize: 11 }} />
                        <Tooltip formatter={(val: number) => formatINR(val)} />
                        <Bar dataKey="Sales" name="AdBlue Sales" fill="#0284c7" radius={[4, 4, 0, 0]} />
                      </BarChart>
                    )}
                  </ResponsiveContainer>
                ) : (
                  <div className="h-full flex items-center justify-center text-sm text-slate-400">
                    No AdBlue records in selected period.
                  </div>
                )}
              </div>
            </div>
          )}

          {/* AdBlue Ledger Table */}
          <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-100">
              <h3 className="text-sm font-bold text-slate-900">
                {tab === 'adblue-stock'
                  ? 'AdBlue Stock Movement Register'
                  : 'AdBlue Sales Register'}
              </h3>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-xs sm:text-sm">
                <thead>
                  <tr className="bg-slate-50 text-slate-500 text-xs uppercase border-b border-slate-200">
                    <th className="py-3 px-4 text-left">Date</th>
                    <th className="py-3 px-3 text-right">Opening (L)</th>
                    <th className="py-3 px-3 text-right">Received (L)</th>
                    <th className="py-3 px-3 text-right">Available (L)</th>
                    <th className="py-3 px-3 text-right">Closing (L)</th>
                    <th className="py-3 px-3 text-right">Qty Sold (L)</th>
                    <th className="py-3 px-3 text-right">Rate</th>
                    <th className="py-3 px-3 text-center">Mode</th>
                    <th className="py-3 px-4 text-right">Total Sales</th>
                    <th className="py-3 px-3 text-center">Stock</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 font-mono-num">
                  {filteredAdBlueRows.length === 0 ? (
                    <tr>
                      <td colSpan={10} className="py-8 text-center font-sans text-slate-400">
                        No AdBlue entries found.
                      </td>
                    </tr>
                  ) : (
                    filteredAdBlueRows.map((r) => (
                      <tr key={r.date} className="hover:bg-slate-50">
                        <td className="py-2.5 px-4 font-sans">
                          <button
                            type="button"
                            onClick={() => onJumpToDate(r.date)}
                            className="font-semibold text-emerald-700 hover:underline cursor-pointer"
                          >
                            {r.date}
                          </button>
                        </td>
                        <td className="py-2.5 px-3 text-right">{formatNum(r.openingStock)}</td>
                        <td className="py-2.5 px-3 text-right text-emerald-700">
                          {r.stockReceived > 0 ? `+${formatNum(r.stockReceived)}` : '—'}
                        </td>
                        <td className="py-2.5 px-3 text-right">{formatNum(r.availableStock)}</td>
                        <td className="py-2.5 px-3 text-right font-semibold">
                          {formatNum(r.closingStock)}
                        </td>
                        <td className="py-2.5 px-3 text-right font-bold text-sky-800">
                          {formatNum(r.quantitySold)}
                        </td>
                        <td className="py-2.5 px-3 text-right">{formatINR(r.rate)}</td>
                        <td className="py-2.5 px-3 text-center font-sans">
                          <span className="px-2 py-0.5 rounded-full bg-slate-100 text-xs font-semibold">
                            {r.paymentMode}
                          </span>
                        </td>
                        <td className="py-2.5 px-4 text-right font-bold">
                          {formatINR(r.totalSalesAmount)}
                        </td>
                        <td className="py-2.5 px-3 text-center font-sans">
                          {r.isLowStock ? (
                            <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 text-[11px] font-bold">
                              LOW
                            </span>
                          ) : (
                            <span className="px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 text-[11px] font-bold">
                              OK
                            </span>
                          )}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
};
