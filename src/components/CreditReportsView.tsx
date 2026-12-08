import React, { useCallback, useEffect, useState } from 'react';
import {
  FileSpreadsheet,
  FileText,
  Printer,
  Search,
  Users,
  CheckCircle2,
  Calendar,
} from 'lucide-react';
import type {
  BunkSettings,
  CreditPaymentStatus,
  CreditReportResponse,
} from '@shared/types';
import { api } from '@/lib/api';
import { formatINR, formatNum } from '@/lib/format';
import { exportCreditBillsExcel, exportCreditBillsPDF } from '@/lib/exports';

interface CreditReportsViewProps {
  settings: BunkSettings;
  onJumpToDate: (date: string) => void;
  onPaymentUpdated: () => void;
  onToast: (msg: string, tone?: 'success' | 'error') => void;
}

export const CreditReportsView: React.FC<CreditReportsViewProps> = ({
  settings,
  onJumpToDate,
  onPaymentUpdated,
  onToast,
}) => {
  const now = new Date();
  const defaultMonth = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;

  const [tab, setTab] = useState<'bills' | 'customers'>('bills');
  const [scope, setScope] = useState<'allTime' | 'month' | 'range'>('allTime');
  const [month, setMonth] = useState(defaultMonth);
  const [fromDate, setFromDate] = useState(`${defaultMonth}-01`);
  const [toDate, setToDate] = useState(now.toISOString().slice(0, 10));

  const [statusFilter, setStatusFilter] = useState<'All' | CreditPaymentStatus>('All');
  const [search, setSearch] = useState('');
  const [report, setReport] = useState<CreditReportResponse | null>(null);
  const [loading, setLoading] = useState(false);

  const load = useCallback(() => {
    setLoading(true);
    const params =
      scope === 'allTime'
        ? { allTime: true }
        : scope === 'month'
        ? { month }
        : { from: fromDate, to: toDate };

    api
      .getCreditReport(params)
      .then((res) => setReport(res))
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [scope, month, fromDate, toDate]);

  useEffect(() => {
    load();
  }, [load]);

  const handleMarkPaid = async (id: string, fullAmount: number, currentRecv: number) => {
    const input = window.prompt(
      `Enter total amount received for this bill (Full Bill: ₹${fullAmount}):`,
      String(fullAmount)
    );
    if (input === null) return;
    const val = parseFloat(input);
    if (!Number.isFinite(val) || val < 0) return;
    if (val === currentRecv) return;

    try {
      await api.updateCreditBillPayment(id, val);
      onToast('Credit payment updated');
      load();
      onPaymentUpdated();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Update failed', 'error');
    }
  };

  const periodLabel =
    scope === 'allTime'
      ? 'All-Time'
      : scope === 'month'
      ? month
      : `${fromDate} to ${toDate}`;

  const filteredBills =
    report?.bills.filter((b) => {
      if (statusFilter !== 'All' && b.status !== statusFilter) return false;
      if (search.trim()) {
        const q = search.toLowerCase();
        return (
          b.customerName.toLowerCase().includes(q) ||
          b.vehicleNumber.toLowerCase().includes(q) ||
          b.billNumber.toLowerCase().includes(q) ||
          b.fuelType.toLowerCase().includes(q)
        );
      }
      return true;
    }) ?? [];

  const filteredCustomers =
    report?.customers.filter((c) => {
      if (statusFilter === 'Paid' && c.balancePending > 0.01) return false;
      if ((statusFilter === 'Unpaid' || statusFilter === 'Partially Paid') && c.balancePending <= 0.01)
        return false;
      if (search.trim()) {
        return c.customerName.toLowerCase().includes(search.toLowerCase());
      }
      return true;
    }) ?? [];

  return (
    <div className="space-y-6">
      {/* Sub-tabs & Filter Controls */}
      <div className="no-print bg-white rounded-2xl border border-slate-200 p-4 space-y-3 shadow-2xs">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="inline-flex rounded-xl bg-slate-100 p-1 text-xs font-semibold">
            <button
              type="button"
              onClick={() => setTab('bills')}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg transition cursor-pointer ${
                tab === 'bills' ? 'bg-[#0B192C] text-white' : 'text-slate-600'
              }`}
            >
              <FileSpreadsheet className="w-3.5 h-3.5" />
              Credit Bill Report
            </button>
            <button
              type="button"
              onClick={() => setTab('customers')}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg transition cursor-pointer ${
                tab === 'customers' ? 'bg-[#0B192C] text-white' : 'text-slate-600'
              }`}
            >
              <Users className="w-3.5 h-3.5" />
              Customer-wise Outstanding
            </button>
          </div>

          {report && (
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#0B192C] text-white text-xs font-semibold cursor-pointer"
              >
                <Printer className="w-3.5 h-3.5" /> Print
              </button>
              <button
                type="button"
                onClick={() =>
                  exportCreditBillsPDF(filteredBills, filteredCustomers, tab, periodLabel, settings)
                }
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold cursor-pointer"
              >
                <FileText className="w-3.5 h-3.5" /> Export PDF
              </button>
              <button
                type="button"
                onClick={() =>
                  exportCreditBillsExcel(filteredBills, filteredCustomers, periodLabel, settings)
                }
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold cursor-pointer"
              >
                <FileSpreadsheet className="w-3.5 h-3.5" /> Export Excel
              </button>
            </div>
          )}
        </div>

        {/* Filter Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-100">
          <div className="flex flex-wrap items-center gap-2">
            {(['allTime', 'month', 'range'] as const).map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => setScope(s)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                  scope === s ? 'bg-emerald-600 text-white' : 'bg-slate-100 text-slate-600'
                }`}
              >
                {s === 'allTime' ? 'All Time' : s === 'month' ? 'Month' : 'Date Range'}
              </button>
            ))}

            {scope === 'month' && (
              <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 bg-slate-50">
                <Calendar className="w-3.5 h-3.5 text-slate-400" />
                <input
                  type="month"
                  value={month}
                  onChange={(e) => setMonth(e.target.value)}
                  className="bg-transparent text-xs font-semibold focus:outline-none"
                />
              </div>
            )}

            {scope === 'range' && (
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

          <div className="flex flex-wrap items-center gap-2">
            {(['All', 'Unpaid', 'Partially Paid', 'Paid'] as const).map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setStatusFilter(st)}
                className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                  statusFilter === st ? 'bg-[#0B192C] text-white' : 'bg-slate-100 text-slate-600'
                }`}
              >
                {st}
              </button>
            ))}
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search customer / vehicle / bill..."
                className="pl-8 pr-3 py-1.5 rounded-xl border border-slate-200 text-xs w-52 focus:border-emerald-600 focus:outline-none"
              />
            </div>
          </div>
        </div>
      </div>

      {/* KPIs */}
      {report && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="bg-[#0B192C] text-white rounded-2xl p-4">
            <div className="text-xs text-emerald-400 font-semibold">Total Credit Billed ({periodLabel})</div>
            <div className="text-2xl font-extrabold font-mono-num mt-1">
              {formatINR(report.totalBilled)}
            </div>
            <div className="text-xs text-slate-400 mt-1">{report.bills.length} bills</div>
          </div>
          <div className="bg-white rounded-2xl border border-slate-200 p-4">
            <div className="text-xs text-slate-500 font-semibold">Total Credit Received</div>
            <div className="text-2xl font-extrabold font-mono-num text-emerald-700 mt-1">
              {formatINR(report.totalReceived)}
            </div>
            <div className="text-xs text-slate-400 mt-1">Collected against bills</div>
          </div>
          <div className="bg-amber-50/70 rounded-2xl border border-amber-200 p-4">
            <div className="text-xs text-amber-800 font-semibold">Period Balance Pending</div>
            <div className="text-2xl font-extrabold font-mono-num text-amber-900 mt-1">
              {formatINR(report.totalPending)}
            </div>
            <div className="text-xs text-amber-700 mt-1">Across {report.customers.length} customers</div>
          </div>
          <div className="bg-rose-50/70 rounded-2xl border border-rose-200 p-4">
            <div className="text-xs text-rose-800 font-semibold">All-Time Total Outstanding</div>
            <div className="text-2xl font-extrabold font-mono-num text-rose-900 mt-1">
              {formatINR(report.allTimePendingCredit)}
            </div>
            <div className="text-xs text-rose-700 mt-1">Total unpaid dues across all dates</div>
          </div>
        </div>
      )}

      {/* Report Table */}
      <div className="print-container bg-white rounded-2xl border border-slate-200 shadow-2xs overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
          <div>
            <h3 className="text-sm font-bold text-slate-900">
              {tab === 'bills'
                ? `Credit Bill Register (${periodLabel})`
                : `Customer-wise Credit Outstanding (${periodLabel})`}
            </h3>
            <p className="text-xs text-slate-500">
              {settings.bunkName} · {tab === 'bills' ? `${filteredBills.length} bills shown` : `${filteredCustomers.length} customers shown`}
            </p>
          </div>
        </div>

        {loading || !report ? (
          <div className="p-10 text-center text-sm text-slate-400">Loading credit reports...</div>
        ) : tab === 'bills' ? (
          <div className="overflow-x-auto">
            <table className="w-full text-xs sm:text-sm">
              <thead>
                <tr className="bg-slate-50 text-slate-500 text-xs uppercase border-b border-slate-200">
                  <th className="py-3 px-4 text-left">Date</th>
                  <th className="py-3 px-3 text-left">Bill No.</th>
                  <th className="py-3 px-3 text-left">Customer / Vehicle</th>
                  <th className="py-3 px-3 text-center">Fuel</th>
                  <th className="py-3 px-3 text-right">Qty</th>
                  <th className="py-3 px-3 text-right">Rate</th>
                  <th className="py-3 px-3 text-right">Total Bill</th>
                  <th className="py-3 px-3 text-right">Received</th>
                  <th className="py-3 px-3 text-right">Pending</th>
                  <th className="py-3 px-3 text-center">Status</th>
                  <th className="no-print py-3 px-3 text-center">Collect</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredBills.length === 0 ? (
                  <tr>
                    <td colSpan={11} className="py-8 text-center text-slate-400">
                      No credit bills match the selected filters.
                    </td>
                  </tr>
                ) : (
                  filteredBills.map((b) => (
                    <tr key={b.id} className="hover:bg-slate-50">
                      <td className="py-2.5 px-4 whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => onJumpToDate(b.date)}
                          className="font-semibold text-emerald-700 hover:underline cursor-pointer"
                        >
                          {b.date}
                        </button>
                      </td>
                      <td className="py-2.5 px-3 font-mono-num">{b.billNumber || '—'}</td>
                      <td className="py-2.5 px-3">
                        <div className="font-semibold text-slate-900">{b.customerName}</div>
                        <div className="text-[11px] text-slate-500 font-mono-num">
                          {b.vehicleNumber || '—'} {b.remarks ? `· ${b.remarks}` : ''}
                        </div>
                      </td>
                      <td className="py-2.5 px-3 text-center">
                        <span className="px-2 py-0.5 rounded bg-slate-100 text-xs font-bold">
                          {b.fuelType}
                        </span>
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono-num">{formatNum(b.quantity)}</td>
                      <td className="py-2.5 px-3 text-right font-mono-num">
                        {formatINR(b.ratePerLitre)}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono-num font-bold">
                        {formatINR(b.totalBillAmount)}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono-num text-emerald-700 font-semibold">
                        {formatINR(b.amountReceived)}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono-num font-bold text-rose-600">
                        {formatINR(b.balancePending)}
                      </td>
                      <td className="py-2.5 px-3 text-center">
                        <span
                          className={`inline-flex px-2 py-0.5 rounded-full text-[11px] font-bold ${
                            b.status === 'Paid'
                              ? 'bg-emerald-50 text-emerald-700'
                              : b.status === 'Partially Paid'
                              ? 'bg-amber-50 text-amber-800'
                              : 'bg-rose-50 text-rose-700'
                          }`}
                        >
                          {b.status}
                        </span>
                      </td>
                      <td className="no-print py-2.5 px-3 text-center">
                        <button
                          type="button"
                          onClick={() => handleMarkPaid(b.id, b.totalBillAmount, b.amountReceived)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-700 text-xs font-semibold cursor-pointer"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          {b.status === 'Paid' ? 'Edit' : 'Receive'}
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs sm:text-sm">
              <thead>
                <tr className="bg-slate-50 text-slate-500 text-xs uppercase border-b border-slate-200">
                  <th className="py-3 px-4 text-left">Customer / Company Name</th>
                  <th className="py-3 px-3 text-right">Bills</th>
                  <th className="py-3 px-3 text-center">Unpaid / Partial / Paid</th>
                  <th className="py-3 px-3 text-right">Total Billed</th>
                  <th className="py-3 px-3 text-right">Total Received</th>
                  <th className="py-3 px-4 text-right">Balance Pending</th>
                  <th className="py-3 px-4 text-right">Last Bill Date</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 font-mono-num">
                {filteredCustomers.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-8 text-center font-sans text-slate-400">
                      No customers found.
                    </td>
                  </tr>
                ) : (
                  filteredCustomers.map((c) => (
                    <tr key={c.customerName} className="hover:bg-slate-50">
                      <td className="py-3 px-4 font-sans font-bold text-slate-900">
                        {c.customerName}
                      </td>
                      <td className="py-3 px-3 text-right">{c.billCount}</td>
                      <td className="py-3 px-3 text-center font-sans text-xs">
                        <span className="text-rose-600 font-bold">{c.unpaidCount}U</span> ·{' '}
                        <span className="text-amber-700 font-bold">{c.partialCount}P</span> ·{' '}
                        <span className="text-emerald-700 font-bold">{c.paidCount}Pd</span>
                      </td>
                      <td className="py-3 px-3 text-right">{formatINR(c.totalBilled)}</td>
                      <td className="py-3 px-3 text-right text-emerald-700 font-semibold">
                        {formatINR(c.totalReceived)}
                      </td>
                      <td
                        className={`py-3 px-4 text-right font-extrabold text-base ${
                          c.balancePending > 0.01 ? 'text-rose-600' : 'text-emerald-600'
                        }`}
                      >
                        {formatINR(c.balancePending)}
                      </td>
                      <td className="py-3 px-4 text-right font-sans text-xs text-slate-500">
                        {c.lastBillDate}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
