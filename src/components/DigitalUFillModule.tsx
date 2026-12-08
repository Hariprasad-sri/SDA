import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  QrCode,
  Plus,
  Pencil,
  Trash2,
  FileSpreadsheet,
  FileText,
  X,
  Search,
  Calendar,
} from 'lucide-react';
import {
  DIGITAL_UFILL_MODES,
  type BunkSettings,
  type DigitalUFillEntry,
  type DigitalUFillPaymentMode,
  type MonthlyUFillSummaryRow,
} from '@shared/types';
import { api } from '@/lib/api';
import { formatINR } from '@/lib/format';
import { exportDigitalUFillExcel, exportDigitalUFillPDF } from '@/lib/exports';

interface DigitalUFillModuleProps {
  date: string;
  settings: BunkSettings;
  onToast?: (msg: string, tone?: 'success' | 'error') => void;
}

export const DigitalUFillModule: React.FC<DigitalUFillModuleProps> = ({
  date,
  settings,
  onToast,
}) => {
  const [entries, setEntries] = useState<DigitalUFillEntry[]>([]);
  const [monthlySummary, setMonthlySummary] = useState<MonthlyUFillSummaryRow[]>([]);
  const [loading, setLoading] = useState(false);

  // Filter state
  const [filterScope, setFilterScope] = useState<'day' | 'range' | 'all'>('day');
  const [fromDate, setFromDate] = useState(`${date.slice(0, 7)}-01`);
  const [toDate, setToDate] = useState(date);
  const [modeFilter, setModeFilter] = useState<'All' | DigitalUFillPaymentMode>('All');
  const [search, setSearch] = useState('');

  // Form state
  const [editingId, setEditingId] = useState<string | null>(null);
  const [entryDate, setEntryDate] = useState(date);
  const [amount, setAmount] = useState('');
  const [paymentMode, setPaymentMode] = useState<DigitalUFillPaymentMode>('UPI');
  const [referenceNumber, setReferenceNumber] = useState('');
  const [remarks, setRemarks] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!editingId) setEntryDate(date);
    setToDate(date);
  }, [date, editingId]);

  const loadEntries = useCallback(() => {
    setLoading(true);
    const params =
      filterScope === 'day'
        ? { from: date, to: date }
        : filterScope === 'range'
        ? { from: fromDate, to: toDate }
        : undefined;

    api
      .listDigitalUFill(params)
      .then((res) => {
        setEntries(res.entries);
        setMonthlySummary(res.monthlySummary);
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [filterScope, date, fromDate, toDate]);

  useEffect(() => {
    loadEntries();
  }, [loadEntries]);

  const filteredEntries = useMemo(() => {
    return entries.filter((e) => {
      if (modeFilter !== 'All' && e.paymentMode !== modeFilter) return false;
      if (search.trim()) {
        const q = search.toLowerCase();
        return (
          e.referenceNumber.toLowerCase().includes(q) ||
          e.remarks.toLowerCase().includes(q) ||
          e.paymentMode.toLowerCase().includes(q) ||
          e.date.includes(q)
        );
      }
      return true;
    });
  }, [entries, modeFilter, search]);

  const totalUFillAmount = useMemo(
    () =>
      Number(filteredEntries.reduce((s, e) => s + (Number(e.amount) || 0), 0).toFixed(2)),
    [filteredEntries]
  );

  const currentMonthKey = date.slice(0, 7);
  const currentMonthRow = monthlySummary.find((m) => m.month === currentMonthKey);

  const periodLabel =
    filterScope === 'day'
      ? date
      : filterScope === 'range'
      ? `${fromDate} to ${toDate}`
      : 'All History';

  const resetForm = () => {
    setEditingId(null);
    setEntryDate(date);
    setAmount('');
    setPaymentMode('UPI');
    setReferenceNumber('');
    setRemarks('');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const numAmt = parseFloat(amount);
    if (!Number.isFinite(numAmt) || numAmt <= 0) return;

    setSubmitting(true);
    try {
      if (editingId) {
        await api.updateDigitalUFill(editingId, {
          id: editingId,
          date: entryDate,
          amount: numAmt,
          paymentMode,
          referenceNumber: referenceNumber.trim(),
          remarks: remarks.trim(),
        });
        onToast?.('UFill entry updated');
      } else {
        await api.createDigitalUFill({
          date: entryDate,
          amount: numAmt,
          paymentMode,
          referenceNumber: referenceNumber.trim(),
          remarks: remarks.trim(),
        });
        onToast?.('UFill entry saved');
      }
      resetForm();
      loadEntries();
    } catch (err) {
      onToast?.(err instanceof Error ? err.message : 'Failed to save UFill entry', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleEdit = (item: DigitalUFillEntry) => {
    setEditingId(item.id);
    setEntryDate(item.date);
    setAmount(String(item.amount));
    setPaymentMode(item.paymentMode);
    setReferenceNumber(item.referenceNumber);
    setRemarks(item.remarks);
  };

  const handleDelete = async (id: string) => {
    if (!window.confirm('Delete this UFill entry?')) return;
    try {
      await api.deleteDigitalUFill(id);
      if (editingId === id) resetForm();
      onToast?.('UFill entry deleted');
      loadEntries();
    } catch {
      onToast?.('Failed to delete UFill entry', 'error');
    }
  };

  return (
    <div className="bg-white rounded-2xl border border-slate-200/90 shadow-sm overflow-hidden">
      {/* Section Header */}
      <div className="px-5 sm:px-6 py-4 bg-gradient-to-r from-[#0B192C] to-[#1D2D44] text-white flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-amber-500/20 text-amber-300 flex items-center justify-center shrink-0">
            <QrCode className="w-5 h-5" />
          </div>
          <div>
            <div className="text-[10px] font-bold uppercase tracking-widest text-emerald-400">
              Digital Settlement · Section 3
            </div>
            <h2 className="text-base sm:text-lg font-extrabold tracking-tight">UFILL ENTRY</h2>
            <p className="text-xs text-slate-300">
              Dedicated UFill daily ledger &amp; monthly summary · Saved separately from sales totals
            </p>
          </div>
        </div>

        <div className="no-print flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() =>
              exportDigitalUFillPDF(filteredEntries, totalUFillAmount, periodLabel, settings)
            }
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold cursor-pointer"
          >
            <FileText className="w-3.5 h-3.5" /> PDF
          </button>
          <button
            type="button"
            onClick={() =>
              exportDigitalUFillExcel(
                filteredEntries,
                totalUFillAmount,
                monthlySummary,
                periodLabel,
                settings
              )
            }
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold cursor-pointer"
          >
            <FileSpreadsheet className="w-3.5 h-3.5" /> Excel
          </button>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="p-5 pb-0 grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="rounded-2xl bg-[#0B192C] text-white p-4">
          <div className="text-xs font-bold uppercase tracking-wider text-emerald-400">
            Total UFill Amount ({periodLabel})
          </div>
          <div className="text-xl sm:text-2xl font-extrabold font-mono-num mt-1">
            {formatINR(totalUFillAmount)}
          </div>
          <div className="text-[11px] text-slate-300 mt-0.5">
            {filteredEntries.length} {filteredEntries.length === 1 ? 'entry' : 'entries'}
          </div>
        </div>

        <div className="rounded-2xl border border-amber-200 bg-amber-50/50 p-4">
          <div className="text-xs font-bold uppercase tracking-wider text-amber-800">
            Monthly UFill Total ({currentMonthKey})
          </div>
          <div className="text-xl sm:text-2xl font-extrabold font-mono-num text-amber-950 mt-1">
            {formatINR(currentMonthRow?.totalAmount ?? 0)}
          </div>
          <div className="text-[11px] text-amber-700 mt-0.5">
            {currentMonthRow?.count ?? 0} entries in {currentMonthKey}
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4">
          <div className="text-xs font-bold uppercase tracking-wider text-slate-600">
            All Months Recorded
          </div>
          <div className="text-xl sm:text-2xl font-extrabold font-mono-num text-slate-900 mt-1">
            {formatINR(monthlySummary.reduce((s, m) => s + m.totalAmount, 0))}
          </div>
          <div className="text-[11px] text-slate-500 mt-0.5">
            Across {monthlySummary.length} {monthlySummary.length === 1 ? 'month' : 'months'}
          </div>
        </div>
      </div>

      {/* Add / Edit UFill Entry Form */}
      <form
        onSubmit={handleSubmit}
        className="no-print p-5 border-b border-slate-100 grid grid-cols-1 sm:grid-cols-3 gap-3 items-end"
      >
        <div>
          <label className="block text-xs font-semibold text-slate-600 mb-1">Date</label>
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
            UFill Amount (₹) *
          </label>
          <input
            type="number"
            step="0.01"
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
            className="flex-1 inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs sm:text-sm font-semibold transition cursor-pointer disabled:opacity-60"
          >
            <Plus className="w-4 h-4" />
            {editingId ? 'Update' : 'Add UFill'}
          </button>
          {editingId && (
            <button
              type="button"
              onClick={resetForm}
              className="px-3 py-2.5 rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-50 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
      </form>

      {/* Filters */}
      <div className="no-print px-5 py-3 bg-slate-50/70 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          {(['day', 'range', 'all'] as const).map((sc) => (
            <button
              key={sc}
              type="button"
              onClick={() => setFilterScope(sc)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                filterScope === sc
                  ? 'bg-[#0B192C] text-white'
                  : 'bg-white border border-slate-200 text-slate-600'
              }`}
            >
              {sc === 'day' ? `Selected Date (${date})` : sc === 'range' ? 'Date Range' : 'All History'}
            </button>
          ))}

          {filterScope === 'range' && (
            <div className="flex items-center gap-1.5 text-xs">
              <input
                type="date"
                value={fromDate}
                onChange={(e) => setFromDate(e.target.value)}
                className="px-2.5 py-1 rounded-lg border border-slate-200 bg-white font-semibold"
              />
              <span>to</span>
              <input
                type="date"
                value={toDate}
                onChange={(e) => setToDate(e.target.value)}
                className="px-2.5 py-1 rounded-lg border border-slate-200 bg-white font-semibold"
              />
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={modeFilter}
            onChange={(e) => setModeFilter(e.target.value as 'All' | DigitalUFillPaymentMode)}
            className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-xs font-semibold"
          >
            <option value="All">All Modes</option>
            {DIGITAL_UFILL_MODES.map((m) => (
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
              placeholder="Search ref or remarks..."
              className="pl-8 pr-3 py-1.5 rounded-lg border border-slate-200 bg-white text-xs w-44 focus:border-emerald-600 focus:outline-none"
            />
          </div>
        </div>
      </div>

      {/* Daily UFill History + Monthly UFill Summary Side-by-Side */}
      <div className="grid grid-cols-1 xl:grid-cols-3 divide-y xl:divide-y-0 xl:divide-x divide-slate-200">
        {/* Daily UFill History Table */}
        <div className="xl:col-span-2 overflow-x-auto">
          <table className="w-full text-xs sm:text-sm">
            <thead>
              <tr className="bg-slate-50 text-slate-500 text-xs uppercase tracking-wider border-b border-slate-200">
                <th className="py-3 px-4 text-left">Date</th>
                <th className="py-3 px-3 text-right">UFill Amount</th>
                <th className="py-3 px-3 text-center">Payment Mode</th>
                <th className="py-3 px-3 text-left">Reference No.</th>
                <th className="py-3 px-3 text-left">Remarks</th>
                <th className="no-print py-3 px-3 text-center">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={6} className="py-8 text-center text-slate-400">
                    Loading UFill entries...
                  </td>
                </tr>
              ) : filteredEntries.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-8 text-center text-slate-400">
                    No UFill entries recorded for {periodLabel}.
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
                    <td className="py-2.5 px-3 text-right font-mono-num font-bold text-slate-900">
                      {formatINR(item.amount)}
                    </td>
                    <td className="py-2.5 px-3 text-center">
                      <span className="inline-flex px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-amber-50 text-amber-800 border border-amber-200">
                        {item.paymentMode}
                      </span>
                    </td>
                    <td className="py-2.5 px-3 font-mono-num text-xs text-slate-600">
                      {item.referenceNumber || '—'}
                    </td>
                    <td className="py-2.5 px-3 text-xs text-slate-500">{item.remarks || '—'}</td>
                    <td className="no-print py-2.5 px-3 text-center">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => handleEdit(item)}
                          title="Edit UFill entry"
                          className="p-1.5 rounded-lg text-emerald-700 hover:bg-emerald-50 cursor-pointer"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDelete(item.id)}
                          title="Delete UFill entry"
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
          </table>
        </div>

        {/* Monthly UFill Summary Panel */}
        <div className="p-4 sm:p-5 bg-slate-50/40">
          <div className="flex items-center gap-2 mb-3">
            <Calendar className="w-4 h-4 text-emerald-600" />
            <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-700">
              Monthly UFill Summary
            </h3>
          </div>
          {monthlySummary.length === 0 ? (
            <div className="py-6 text-center text-xs text-slate-400">
              Monthly totals appear here as UFill entries are saved.
            </div>
          ) : (
            <div className="space-y-2">
              {monthlySummary.map((m) => (
                <div
                  key={m.month}
                  className="rounded-xl bg-white border border-slate-200 px-3.5 py-2.5 flex items-center justify-between"
                >
                  <div>
                    <div className="text-xs font-bold text-slate-900 font-mono-num">{m.month}</div>
                    <div className="text-[11px] text-slate-500">
                      {m.count} {m.count === 1 ? 'entry' : 'entries'}
                    </div>
                  </div>
                  <div className="text-sm font-extrabold font-mono-num text-emerald-700">
                    {formatINR(m.totalAmount)}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
