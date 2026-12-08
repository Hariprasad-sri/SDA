import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  CreditCard,
  Plus,
  Pencil,
  Trash2,
  FileSpreadsheet,
  FileText,
  X,
  Search,
  Calendar,
  Hash,
} from 'lucide-react';
import {
  PINE_LABS_POS_MODES,
  type BunkSettings,
  type MonthlyPineLabsPosSummaryRow,
  type PineLabsPosEntry,
  type PineLabsPosPaymentMode,
  type PineLabsPosStats,
} from '@shared/types';
import { api } from '@/lib/api';
import { formatINR } from '@/lib/format';
import { exportPineLabsPosExcel, exportPineLabsPosPDF } from '@/lib/exports';

interface PineLabsPosModuleProps {
  date: string;
  settings: BunkSettings;
  onToast?: (msg: string, tone?: 'success' | 'error') => void;
}

const MODE_BADGE_STYLES: Record<PineLabsPosPaymentMode, string> = {
  'Debit Card': 'bg-sky-50 text-sky-800 border-sky-200',
  'Credit Card': 'bg-indigo-50 text-indigo-800 border-indigo-200',
  UPI: 'bg-purple-50 text-purple-800 border-purple-200',
  Other: 'bg-slate-100 text-slate-700 border-slate-200',
};

export const PineLabsPosModule: React.FC<PineLabsPosModuleProps> = ({
  date,
  settings,
  onToast,
}) => {
  const [entries, setEntries] = useState<PineLabsPosEntry[]>([]);
  const [monthlySummary, setMonthlySummary] = useState<MonthlyPineLabsPosSummaryRow[]>([]);
  const [stats, setStats] = useState<PineLabsPosStats>({
    todayTotal: 0,
    todayCount: 0,
    monthTotal: 0,
    monthCount: 0,
    allTimeTotal: 0,
    allTimeCount: 0,
  });
  const [loading, setLoading] = useState(false);

  // Filter state
  const [filterScope, setFilterScope] = useState<'day' | 'range' | 'all'>('day');
  const [fromDate, setFromDate] = useState(`${date.slice(0, 7)}-01`);
  const [toDate, setToDate] = useState(date);
  const [selectedMonthView, setSelectedMonthView] = useState<string | null>(null);
  const [modeFilter, setModeFilter] = useState<'All' | PineLabsPosPaymentMode>('All');
  const [search, setSearch] = useState('');

  // Form state
  const [editingId, setEditingId] = useState<string | null>(null);
  const [entryDate, setEntryDate] = useState(date);
  const [amount, setAmount] = useState('');
  const [paymentMode, setPaymentMode] = useState<PineLabsPosPaymentMode>('Debit Card');
  const [transactionRef, setTransactionRef] = useState('');
  const [settlementRef, setSettlementRef] = useState('');
  const [remarks, setRemarks] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!editingId) setEntryDate(date);
    if (!selectedMonthView) setToDate(date);
  }, [date, editingId, selectedMonthView]);

  const loadEntries = useCallback(() => {
    setLoading(true);
    const params =
      filterScope === 'day'
        ? { from: date, to: date, date }
        : filterScope === 'range'
        ? { from: fromDate, to: toDate, date }
        : { date };

    api
      .listPineLabsPos(params)
      .then((res) => {
        setEntries(res.entries);
        setMonthlySummary(res.monthlySummary);
        setStats(res.stats);
      })
      .catch(() => onToast?.('Failed to load Pine Labs POS entries', 'error'))
      .finally(() => setLoading(false));
  }, [filterScope, date, fromDate, toDate, onToast]);

  useEffect(() => {
    loadEntries();
  }, [loadEntries]);

  const filteredEntries = useMemo(() => {
    return entries.filter((e) => {
      if (modeFilter !== 'All' && e.paymentMode !== modeFilter) return false;
      if (search.trim()) {
        const q = search.toLowerCase();
        return (
          e.transactionRef.toLowerCase().includes(q) ||
          e.settlementRef.toLowerCase().includes(q) ||
          e.remarks.toLowerCase().includes(q) ||
          e.paymentMode.toLowerCase().includes(q) ||
          e.date.includes(q)
        );
      }
      return true;
    });
  }, [entries, modeFilter, search]);

  const filteredTotalAmount = useMemo(
    () =>
      Number(filteredEntries.reduce((s, e) => s + (Number(e.amount) || 0), 0).toFixed(2)),
    [filteredEntries]
  );

  const currentMonthKey = date.slice(0, 7);

  const periodLabel =
    filterScope === 'day'
      ? date
      : selectedMonthView
      ? selectedMonthView
      : filterScope === 'range'
      ? `${fromDate} to ${toDate}`
      : 'All History';

  const activeReportTitle =
    filterScope === 'day'
      ? 'DAILY PINE LABS POS REPORT'
      : selectedMonthView
      ? 'MONTHLY PINE LABS POS REPORT'
      : 'DATE-WISE PINE LABS POS REPORT';

  const resetForm = () => {
    setEditingId(null);
    setEntryDate(date);
    setAmount('');
    setPaymentMode('Debit Card');
    setTransactionRef('');
    setSettlementRef('');
    setRemarks('');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const numAmt = parseFloat(amount);
    if (!Number.isFinite(numAmt) || numAmt <= 0) {
      onToast?.('Please enter a valid POS amount greater than 0', 'error');
      return;
    }

    setSubmitting(true);
    try {
      if (editingId) {
        await api.updatePineLabsPos(editingId, {
          id: editingId,
          date: entryDate,
          amount: numAmt,
          paymentMode,
          transactionRef: transactionRef.trim(),
          settlementRef: settlementRef.trim(),
          remarks: remarks.trim(),
        });
        onToast?.('Pine Labs POS entry updated');
      } else {
        await api.createPineLabsPos({
          date: entryDate,
          amount: numAmt,
          paymentMode,
          transactionRef: transactionRef.trim(),
          settlementRef: settlementRef.trim(),
          remarks: remarks.trim(),
        });
        onToast?.('Pine Labs POS entry saved');
      }
      resetForm();
      loadEntries();
      window.dispatchEvent(new CustomEvent('shridevi:recon-modules-changed'));
    } catch (err) {
      onToast?.(err instanceof Error ? err.message : 'Failed to save POS entry', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleEdit = (item: PineLabsPosEntry) => {
    setEditingId(item.id);
    setEntryDate(item.date);
    setAmount(String(item.amount));
    setPaymentMode(item.paymentMode);
    setTransactionRef(item.transactionRef);
    setSettlementRef(item.settlementRef);
    setRemarks(item.remarks);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleDelete = async (id: string) => {
    if (!window.confirm('Delete this Pine Labs POS entry?')) return;
    try {
      await api.deletePineLabsPos(id);
      if (editingId === id) resetForm();
      onToast?.('Pine Labs POS entry deleted');
      loadEntries();
      window.dispatchEvent(new CustomEvent('shridevi:recon-modules-changed'));
    } catch {
      onToast?.('Failed to delete POS entry', 'error');
    }
  };

  const handleSelectMonth = (ym: string) => {
    const [y, m] = ym.split('-').map(Number);
    const lastDay = new Date(y, m, 0).getDate();
    setFromDate(`${ym}-01`);
    setToDate(`${ym}-${String(lastDay).padStart(2, '0')}`);
    setSelectedMonthView(ym);
    setFilterScope('range');
  };

  const handleExportDailyReport = async () => {
    try {
      const res = await api.listPineLabsPos({ from: date, to: date, date });
      exportPineLabsPosPDF(res.entries, res.totalAmount, date, settings, 'DAILY PINE LABS POS REPORT');
      onToast?.(`Exported Daily POS Report (${date})`);
    } catch {
      onToast?.('Failed to export Daily POS Report', 'error');
    }
  };

  const handleExportMonthlyReport = async () => {
    try {
      const ym = selectedMonthView || currentMonthKey;
      const [y, m] = ym.split('-').map(Number);
      const lastDay = new Date(y, m, 0).getDate();
      const from = `${ym}-01`;
      const to = `${ym}-${String(lastDay).padStart(2, '0')}`;
      const res = await api.listPineLabsPos({ from, to, date });
      exportPineLabsPosExcel(
        res.entries,
        res.totalAmount,
        res.monthlySummary,
        ym,
        settings,
        'MONTHLY PINE LABS POS REPORT'
      );
      onToast?.(`Exported Monthly POS Report (${ym})`);
    } catch {
      onToast?.('Failed to export Monthly POS Report', 'error');
    }
  };

  return (
    <div className="bg-white rounded-2xl border border-slate-200/90 shadow-sm overflow-hidden">
      {/* Section Header */}
      <div className="px-5 sm:px-6 py-4 bg-gradient-to-r from-[#0B192C] to-[#1D2D44] text-white flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-emerald-500/20 text-emerald-300 flex items-center justify-center shrink-0">
            <CreditCard className="w-5 h-5" />
          </div>
          <div>
            <div className="text-[10px] font-bold uppercase tracking-widest text-emerald-400">
              Digital Settlement · Independent POS Ledger
            </div>
            <h2 className="text-base sm:text-lg font-extrabold tracking-tight">
              PINE LABS POS ENTRY
            </h2>
            <p className="text-xs text-slate-300">
              Independent POS card/UPI transaction ledger · Does not alter fuel sales or other modules
            </p>
          </div>
        </div>

        <div className="no-print flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleExportDailyReport}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs font-semibold border border-white/15 cursor-pointer"
          >
            <FileText className="w-3.5 h-3.5 text-emerald-300" /> Daily Report
          </button>
          <button
            type="button"
            onClick={handleExportMonthlyReport}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs font-semibold border border-white/15 cursor-pointer"
          >
            <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-300" /> Monthly Report
          </button>
          <button
            type="button"
            onClick={() =>
              exportPineLabsPosPDF(
                filteredEntries,
                filteredTotalAmount,
                periodLabel,
                settings,
                activeReportTitle
              )
            }
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold cursor-pointer"
          >
            <FileText className="w-3.5 h-3.5" /> PDF
          </button>
          <button
            type="button"
            onClick={() =>
              exportPineLabsPosExcel(
                filteredEntries,
                filteredTotalAmount,
                monthlySummary,
                periodLabel,
                settings,
                activeReportTitle
              )
            }
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold cursor-pointer"
          >
            <FileSpreadsheet className="w-3.5 h-3.5" /> Excel
          </button>
        </div>
      </div>

      {/* 4 Summary KPI Cards */}
      <div className="p-5 pb-0 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-2xl bg-[#0B192C] text-white p-4">
          <div className="text-xs font-bold uppercase tracking-wider text-emerald-400">
            Today&apos;s Pine Labs POS Total
          </div>
          <div className="text-xl sm:text-2xl font-extrabold font-mono-num mt-1">
            {formatINR(stats.todayTotal)}
          </div>
          <div className="text-[11px] text-slate-300 mt-0.5">
            {stats.todayCount} {stats.todayCount === 1 ? 'transaction' : 'transactions'} on {date}
          </div>
        </div>

        <div className="rounded-2xl border border-emerald-200 bg-emerald-50/50 p-4">
          <div className="text-xs font-bold uppercase tracking-wider text-emerald-800">
            This Month&apos;s POS Total
          </div>
          <div className="text-xl sm:text-2xl font-extrabold font-mono-num text-emerald-950 mt-1">
            {formatINR(stats.monthTotal)}
          </div>
          <div className="text-[11px] text-emerald-700 mt-0.5">
            {stats.monthCount} {stats.monthCount === 1 ? 'entry' : 'entries'} in {currentMonthKey}
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4">
          <div className="text-xs font-bold uppercase tracking-wider text-slate-600">
            All-Time POS Total
          </div>
          <div className="text-xl sm:text-2xl font-extrabold font-mono-num text-slate-900 mt-1">
            {formatINR(stats.allTimeTotal)}
          </div>
          <div className="text-[11px] text-slate-500 mt-0.5">
            Across {monthlySummary.length} {monthlySummary.length === 1 ? 'month' : 'months'}
          </div>
        </div>

        <div className="rounded-2xl border border-sky-200 bg-sky-50/50 p-4 flex items-center justify-between">
          <div>
            <div className="text-xs font-bold uppercase tracking-wider text-sky-800">
              Total POS Transactions
            </div>
            <div className="text-xl sm:text-2xl font-extrabold font-mono-num text-sky-950 mt-1">
              {stats.allTimeCount}
            </div>
            <div className="text-[11px] text-sky-700 mt-0.5">
              Showing {filteredEntries.length} in current view
            </div>
          </div>
          <div className="w-10 h-10 rounded-xl bg-sky-100 text-sky-700 flex items-center justify-center shrink-0">
            <Hash className="w-5 h-5" />
          </div>
        </div>
      </div>

      {/* Add / Edit POS Entry Form */}
      <form
        onSubmit={handleSubmit}
        className="no-print p-5 border-b border-slate-100 grid grid-cols-1 sm:grid-cols-3 gap-3 items-end"
      >
        <div>
          <label className="block text-xs font-semibold text-slate-600 mb-1">Date *</label>
          <input
            type="date"
            required
            value={entryDate}
            onChange={(e) => setEntryDate(e.target.value)}
            className="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-sm font-semibold focus:border-emerald-600 focus:outline-none"
          />
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-600 mb-1">
            POS Amount (₹) *
          </label>
          <input
            type="number"
            step="0.01"
            min="0.01"
            required
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            placeholder="0.00"
            className="w-full font-mono-num font-bold px-3 py-2.5 rounded-xl border border-slate-200 text-sm focus:border-emerald-600 focus:outline-none"
          />
        </div>

        <div className="flex gap-2">
          <button
            type="submit"
            disabled={submitting}
            className="flex-1 inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs sm:text-sm font-bold shadow-xs transition cursor-pointer disabled:opacity-60"
          >
            <Plus className="w-4 h-4" />
            {editingId ? 'Update POS Entry' : 'Add POS Entry'}
          </button>
          {editingId && (
            <button
              type="button"
              onClick={resetForm}
              className="px-3 py-2.5 rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-50 cursor-pointer"
              title="Cancel edit"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
      </form>

      {/* Filters Bar */}
      <div className="no-print px-5 py-3 bg-slate-50/70 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          {(['day', 'range', 'all'] as const).map((sc) => (
            <button
              key={sc}
              type="button"
              onClick={() => {
                setFilterScope(sc);
                setSelectedMonthView(null);
              }}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                filterScope === sc && !selectedMonthView
                  ? 'bg-[#0B192C] text-white'
                  : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-100'
              }`}
            >
              {sc === 'day'
                ? `Selected Date (${date})`
                : sc === 'range'
                ? 'Date Range'
                : 'All History'}
            </button>
          ))}

          {filterScope === 'range' && (
            <div className="flex items-center gap-1.5 text-xs">
              <input
                type="date"
                value={fromDate}
                onChange={(e) => {
                  setFromDate(e.target.value);
                  setSelectedMonthView(null);
                }}
                className="px-2.5 py-1 rounded-lg border border-slate-200 bg-white font-semibold"
              />
              <span className="text-slate-400">to</span>
              <input
                type="date"
                value={toDate}
                onChange={(e) => {
                  setToDate(e.target.value);
                  setSelectedMonthView(null);
                }}
                className="px-2.5 py-1 rounded-lg border border-slate-200 bg-white font-semibold"
              />
            </div>
          )}

          {selectedMonthView && (
            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-100 text-emerald-800 text-xs font-bold">
              Month: {selectedMonthView}
              <button
                type="button"
                onClick={() => {
                  setSelectedMonthView(null);
                  setFilterScope('day');
                }}
                className="hover:text-emerald-950 cursor-pointer"
              >
                <X className="w-3 h-3" />
              </button>
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={modeFilter}
            onChange={(e) => setModeFilter(e.target.value as 'All' | PineLabsPosPaymentMode)}
            className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-xs font-semibold text-slate-700"
          >
            <option value="All">All Modes</option>
            {PINE_LABS_POS_MODES.map((m) => (
              <option key={m} value={m}>
                {m}
              </option>
            ))}
          </select>

          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search Txn ID or Remarks..."
              className="pl-8 pr-3 py-1.5 rounded-lg border border-slate-200 bg-white text-xs w-48 sm:w-56 focus:border-emerald-600 focus:outline-none"
            />
          </div>
        </div>
      </div>

      {/* POS Entry History + Monthly POS Summary Side-by-Side */}
      <div className="grid grid-cols-1 xl:grid-cols-3 divide-y xl:divide-y-0 xl:divide-x divide-slate-200">
        {/* Left: POS Entry History Table */}
        <div className="xl:col-span-2 overflow-x-auto">
          <table className="w-full text-xs sm:text-sm">
            <thead>
              <tr className="bg-slate-50 text-slate-500 text-xs uppercase tracking-wider border-b border-slate-200">
                <th className="py-3 px-4 text-left">Date</th>
                <th className="py-3 px-3 text-right">POS Amount</th>
                <th className="py-3 px-3 text-center">Payment Mode</th>
                <th className="py-3 px-3 text-left">Transaction ID</th>
                <th className="py-3 px-3 text-left">Settlement Ref</th>
                <th className="py-3 px-3 text-left">Remarks</th>
                <th className="no-print py-3 px-3 text-center">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={7} className="py-8 text-center text-slate-400">
                    Loading Pine Labs POS entries...
                  </td>
                </tr>
              ) : filteredEntries.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-8 text-center text-slate-400">
                    No Pine Labs POS entries recorded for {periodLabel}.
                  </td>
                </tr>
              ) : (
                filteredEntries.map((item) => (
                  <tr
                    key={item.id}
                    className={`hover:bg-slate-50/70 ${
                      editingId === item.id ? 'bg-emerald-50/60' : ''
                    }`}
                  >
                    <td className="py-2.5 px-4 font-mono-num font-semibold text-slate-700 whitespace-nowrap">
                      {item.date}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono-num font-bold text-slate-900 whitespace-nowrap">
                      {formatINR(item.amount)}
                    </td>
                    <td className="py-2.5 px-3 text-center whitespace-nowrap">
                      <span
                        className={`inline-flex px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${
                          MODE_BADGE_STYLES[item.paymentMode] || MODE_BADGE_STYLES.Other
                        }`}
                      >
                        {item.paymentMode}
                      </span>
                    </td>
                    <td className="py-2.5 px-3 font-mono-num text-xs text-slate-700">
                      {item.transactionRef || '—'}
                    </td>
                    <td className="py-2.5 px-3 font-mono-num text-xs text-slate-600">
                      {item.settlementRef || '—'}
                    </td>
                    <td className="py-2.5 px-3 text-xs text-slate-500">{item.remarks || '—'}</td>
                    <td className="no-print py-2.5 px-3 text-center whitespace-nowrap">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => handleEdit(item)}
                          title="Edit POS entry"
                          className="p-1.5 rounded-lg text-emerald-700 hover:bg-emerald-50 cursor-pointer"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDelete(item.id)}
                          title="Delete POS entry"
                          className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
            {filteredEntries.length > 0 && (
              <tfoot>
                <tr className="bg-slate-50 border-t border-slate-200 font-bold text-slate-900">
                  <td className="py-3 px-4 text-xs uppercase">
                    Total ({filteredEntries.length})
                  </td>
                  <td className="py-3 px-3 text-right font-mono-num text-emerald-700">
                    {formatINR(filteredTotalAmount)}
                  </td>
                  <td colSpan={5} />
                </tr>
              </tfoot>
            )}
          </table>
        </div>

        {/* Right: Monthly POS Summary Panel (Click any month to view its transactions) */}
        <div className="p-4 sm:p-5 bg-slate-50/40">
          <div className="flex items-center justify-between mb-3">
            <div className="flex items-center gap-2">
              <Calendar className="w-4 h-4 text-emerald-600" />
              <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-700">
                Monthly POS Summary
              </h3>
            </div>
            <span className="text-[10px] font-semibold text-slate-400">Click to view</span>
          </div>

          {monthlySummary.length === 0 ? (
            <div className="py-6 text-center text-xs text-slate-400">
              Monthly totals appear here as POS entries are saved.
            </div>
          ) : (
            <div className="space-y-2">
              {monthlySummary.map((m) => {
                const isSelected = selectedMonthView === m.month;
                return (
                  <button
                    key={m.month}
                    type="button"
                    onClick={() => handleSelectMonth(m.month)}
                    className={`w-full text-left rounded-xl border px-3.5 py-2.5 flex items-center justify-between transition cursor-pointer ${
                      isSelected
                        ? 'bg-emerald-50 border-emerald-400 shadow-xs'
                        : 'bg-white border-slate-200 hover:border-emerald-300 hover:bg-emerald-50/30'
                    }`}
                  >
                    <div>
                      <div className="text-xs font-bold text-slate-900 font-mono-num">
                        {m.month}
                      </div>
                      <div className="text-[11px] text-slate-500">
                        {m.count} {m.count === 1 ? 'transaction' : 'transactions'}
                      </div>
                    </div>
                    <div className="text-sm font-extrabold font-mono-num text-emerald-700">
                      {formatINR(m.totalAmount)}
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
