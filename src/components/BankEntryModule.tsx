import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Building2,
  Plus,
  Pencil,
  Trash2,
  FileSpreadsheet,
  FileText,
  ArrowDownLeft,
  ArrowUpRight,
  Scale,
  X,
  Search,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react';
import {
  BANK_ENTRY_TYPES,
  type BankEntry,
  type BankEntryType,
  type BunkSettings,
} from '@shared/types';
import { calculateBankSummary } from '@shared/calculations';
import { api } from '@/lib/api';
import { formatINR, shiftDate } from '@/lib/format';
import { exportBankEntriesExcel, exportBankEntriesPDF } from '@/lib/exports';

interface BankEntryModuleProps {
  date: string;
  settings: BunkSettings;
  onSelectDate?: (date: string) => void;
  onToast?: (msg: string, tone?: 'success' | 'error') => void;
}

const BANK_SUGGESTIONS = [
  'State Bank of India (SBI)',
  'HDFC Bank',
  'ICICI Bank',
  'Canara Bank',
  'Axis Bank',
  'Union Bank of India',
  'Karnataka Bank',
];

export const BankEntryModule: React.FC<BankEntryModuleProps> = ({
  date,
  settings,
  onSelectDate,
  onToast,
}) => {
  const [entries, setEntries] = useState<BankEntry[]>([]);
  const [loading, setLoading] = useState(false);

  // Filter state
  const [filterScope, setFilterScope] = useState<'day' | 'range' | 'all'>('day');
  const [fromDate, setFromDate] = useState(`${date.slice(0, 7)}-01`);
  const [toDate, setToDate] = useState(date);
  const [typeFilter, setTypeFilter] = useState<'All' | BankEntryType>('All');
  const [search, setSearch] = useState('');

  // Form state (supports Add & Edit)
  const [editingId, setEditingId] = useState<string | null>(null);
  const [entryDate, setEntryDate] = useState(date);
  const [bankName, setBankName] = useState('');
  const [entryType, setEntryType] = useState<BankEntryType>('Deposit');
  const [amount, setAmount] = useState('');
  const [referenceNumber, setReferenceNumber] = useState('');
  const [remarks, setRemarks] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!editingId) setEntryDate(date);
    setFromDate(`${date.slice(0, 7)}-01`);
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
      .listBankEntries(params)
      .then((res) => setEntries(res.entries))
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [filterScope, date, fromDate, toDate]);

  useEffect(() => {
    loadEntries();
  }, [loadEntries]);

  const filteredEntries = useMemo(() => {
    return entries.filter((e) => {
      if (typeFilter !== 'All' && e.entryType !== typeFilter) return false;
      if (search.trim()) {
        const q = search.toLowerCase();
        return (
          e.bankName.toLowerCase().includes(q) ||
          e.referenceNumber.toLowerCase().includes(q) ||
          e.remarks.toLowerCase().includes(q) ||
          e.date.includes(q)
        );
      }
      return true;
    });
  }, [entries, typeFilter, search]);

  const summary = useMemo(() => calculateBankSummary(filteredEntries), [filteredEntries]);

  const periodLabel =
    filterScope === 'day'
      ? date
      : filterScope === 'range'
      ? `${fromDate} to ${toDate}`
      : 'All History';

  const resetForm = () => {
    setEditingId(null);
    setEntryDate(date);
    setBankName('');
    setEntryType('Deposit');
    setAmount('');
    setReferenceNumber('');
    setRemarks('');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const numAmt = parseFloat(amount);
    if (!bankName.trim() || !Number.isFinite(numAmt) || numAmt <= 0) return;

    setSubmitting(true);
    try {
      if (editingId) {
        await api.updateBankEntry(editingId, {
          id: editingId,
          date: entryDate,
          bankName: bankName.trim(),
          entryType,
          amount: numAmt,
          referenceNumber: referenceNumber.trim(),
          remarks: remarks.trim(),
        });
        onToast?.('Bank entry updated');
      } else {
        await api.createBankEntry({
          date: entryDate,
          bankName: bankName.trim(),
          entryType,
          amount: numAmt,
          referenceNumber: referenceNumber.trim(),
          remarks: remarks.trim(),
        });
        onToast?.('Bank entry saved');
      }
      resetForm();
      loadEntries();
      window.dispatchEvent(new CustomEvent('shridevi:recon-modules-changed'));
    } catch (err) {
      onToast?.(err instanceof Error ? err.message : 'Failed to save bank entry', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleEdit = (item: BankEntry) => {
    setEditingId(item.id);
    setEntryDate(item.date);
    setBankName(item.bankName);
    setEntryType(item.entryType);
    setAmount(String(item.amount));
    setReferenceNumber(item.referenceNumber);
    setRemarks(item.remarks);
  };

  const handleDelete = async (id: string) => {
    if (!window.confirm('Delete this bank entry?')) return;
    try {
      await api.deleteBankEntry(id);
      if (editingId === id) resetForm();
      onToast?.('Bank entry deleted');
      loadEntries();
      window.dispatchEvent(new CustomEvent('shridevi:recon-modules-changed'));
    } catch {
      onToast?.('Failed to delete bank entry', 'error');
    }
  };

  return (
    <div className="bg-white rounded-2xl border border-slate-200/90 shadow-sm overflow-hidden">
      {/* Section Header */}
      <div className="px-5 sm:px-6 py-4 bg-gradient-to-r from-[#0B192C] to-[#12304D] text-white flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-sky-500/20 text-sky-300 flex items-center justify-center shrink-0">
            <Building2 className="w-5 h-5" />
          </div>
          <div>
            <div className="text-[10px] font-bold uppercase tracking-widest text-emerald-400">
              Digital Settlement · Section 2
            </div>
            <h2 className="text-base sm:text-lg font-extrabold tracking-tight">BANK ENTRY</h2>
            <p className="text-xs text-slate-300">
              Deposits, Withdrawals &amp; Transfers · Net Bank Movement = Deposits − Withdrawals
            </p>
          </div>
        </div>

        <div className="no-print flex flex-wrap items-center gap-2">
          {onSelectDate && (
            <div className="inline-flex items-center rounded-xl bg-white/10 border border-white/15 overflow-hidden">
              <button
                type="button"
                onClick={() => onSelectDate(shiftDate(date, -1))}
                title="Previous Day"
                className="p-2 hover:bg-white/15 text-white transition cursor-pointer"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
              </button>
              <input
                type="date"
                value={date}
                onChange={(e) => e.target.value && onSelectDate(e.target.value)}
                className="bg-transparent text-white text-xs font-semibold px-1.5 py-1.5 focus:outline-none [color-scheme:dark]"
              />
              <button
                type="button"
                onClick={() => onSelectDate(shiftDate(date, 1))}
                title="Next Day"
                className="p-2 hover:bg-white/15 text-white transition cursor-pointer"
              >
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
          <button
            type="button"
            onClick={() => exportBankEntriesPDF(filteredEntries, summary, periodLabel, settings)}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold cursor-pointer"
          >
            <FileText className="w-3.5 h-3.5" /> PDF
          </button>
          <button
            type="button"
            onClick={() => exportBankEntriesExcel(filteredEntries, summary, periodLabel, settings)}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold cursor-pointer"
          >
            <FileSpreadsheet className="w-3.5 h-3.5" /> Excel
          </button>
        </div>
      </div>

      {/* KPI Summary Strip */}
      <div className="p-5 pb-0 grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="rounded-2xl border border-emerald-200 bg-emerald-50/50 p-4 flex items-center justify-between">
          <div>
            <div className="text-xs font-bold uppercase tracking-wider text-emerald-800">
              Total Bank Deposits
            </div>
            <div className="text-xl sm:text-2xl font-extrabold font-mono-num text-emerald-950 mt-1">
              {formatINR(summary.totalDeposit)}
            </div>
          </div>
          <div className="w-10 h-10 rounded-xl bg-emerald-100 text-emerald-700 flex items-center justify-center">
            <ArrowDownLeft className="w-5 h-5" />
          </div>
        </div>

        <div className="rounded-2xl border border-rose-200 bg-rose-50/50 p-4 flex items-center justify-between">
          <div>
            <div className="text-xs font-bold uppercase tracking-wider text-rose-800">
              Total Bank Withdrawals
            </div>
            <div className="text-xl sm:text-2xl font-extrabold font-mono-num text-rose-950 mt-1">
              {formatINR(summary.totalWithdrawal)}
            </div>
          </div>
          <div className="w-10 h-10 rounded-xl bg-rose-100 text-rose-700 flex items-center justify-center">
            <ArrowUpRight className="w-5 h-5" />
          </div>
        </div>

        <div className="rounded-2xl bg-[#0B192C] text-white p-4 flex items-center justify-between">
          <div>
            <div className="text-xs font-bold uppercase tracking-wider text-emerald-400">
              Net Bank Movement
            </div>
            <div className="text-xl sm:text-2xl font-extrabold font-mono-num mt-1">
              {formatINR(summary.netMovement)}
            </div>
            {summary.totalTransfer > 0 && (
              <div className="text-[11px] text-slate-300 mt-0.5">
                Transfers: {formatINR(summary.totalTransfer)}
              </div>
            )}
          </div>
          <div className="w-10 h-10 rounded-xl bg-white/10 text-emerald-300 flex items-center justify-center">
            <Scale className="w-5 h-5" />
          </div>
        </div>
      </div>

      {/* Add / Edit Bank Entry Form */}
      <form
        onSubmit={handleSubmit}
        data-enter-scope="bank-entry"
        className="no-print p-5 border-b border-slate-100 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3 items-end"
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

        <div className="lg:col-span-2">
          <label className="block text-xs font-semibold text-slate-600 mb-1">Bank Name *</label>
          <input
            type="text"
            list="bank-name-suggestions"
            required
            value={bankName}
            onChange={(e) => setBankName(e.target.value)}
            placeholder="e.g. State Bank of India (SBI)"
            className="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-sm focus:border-emerald-600 focus:outline-none"
          />
          <datalist id="bank-name-suggestions">
            {BANK_SUGGESTIONS.map((b) => (
              <option key={b} value={b} />
            ))}
          </datalist>
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-600 mb-1">Entry Type</label>
          <select
            value={entryType}
            onChange={(e) => setEntryType(e.target.value as BankEntryType)}
            className="w-full px-3 py-2.5 rounded-xl border border-slate-200 bg-white text-sm font-semibold focus:border-emerald-600 focus:outline-none"
          >
            {BANK_ENTRY_TYPES.map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-600 mb-1">Amount (₹) *</label>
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

        <div>
          <label className="block text-xs font-semibold text-slate-600 mb-1">Ref / UTR No.</label>
          <input
            type="text"
            value={referenceNumber}
            onChange={(e) => setReferenceNumber(e.target.value)}
            placeholder="UTR / Cheque / Slip"
            className="w-full font-mono-num px-3 py-2.5 rounded-xl border border-slate-200 text-sm focus:border-emerald-600 focus:outline-none"
          />
        </div>

        <div className="sm:col-span-2 lg:col-span-4">
          <input
            type="text"
            value={remarks}
            onChange={(e) => setRemarks(e.target.value)}
            placeholder="Optional remarks (e.g. Cash deposited at branch, BPCL RTGS payment)..."
            className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs focus:border-emerald-600 focus:outline-none"
          />
        </div>

        <div className="sm:col-span-2 lg:col-span-2 flex gap-2">
          <button
            type="submit"
            data-enter-submit="true"
            disabled={submitting}
            className="flex-1 inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs sm:text-sm font-semibold transition cursor-pointer disabled:opacity-60"
          >
            <Plus className="w-4 h-4" />
            {editingId ? 'Update Bank Entry' : 'Add Bank Entry'}
          </button>
          {editingId && (
            <button
              type="button"
              onClick={resetForm}
              className="px-3 py-2 rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-50 text-xs font-semibold cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
      </form>

      {/* Date Filter & Search Bar */}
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
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value as 'All' | BankEntryType)}
            className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-xs font-semibold"
          >
            <option value="All">All Types</option>
            {BANK_ENTRY_TYPES.map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </select>

          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search bank or UTR..."
              className="pl-8 pr-3 py-1.5 rounded-lg border border-slate-200 bg-white text-xs w-44 focus:border-emerald-600 focus:outline-none"
            />
          </div>
        </div>
      </div>

      {/* Bank Entries History Table */}
      <div className="overflow-x-auto">
        <table className="w-full text-xs sm:text-sm">
          <thead>
            <tr className="bg-slate-50 text-slate-500 text-xs uppercase tracking-wider border-b border-slate-200">
              <th className="py-3 px-4 text-left">Date</th>
              <th className="py-3 px-3 text-left">Bank Name</th>
              <th className="py-3 px-3 text-center">Entry Type</th>
              <th className="py-3 px-3 text-right">Amount (₹)</th>
              <th className="py-3 px-3 text-left">Ref / UTR No.</th>
              <th className="py-3 px-3 text-left">Remarks</th>
              <th className="no-print py-3 px-3 text-center">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {loading ? (
              <tr>
                <td colSpan={7} className="py-8 text-center text-slate-400">
                  Loading bank entries...
                </td>
              </tr>
            ) : filteredEntries.length === 0 ? (
              <tr>
                <td colSpan={7} className="py-8 text-center text-slate-400">
                  No bank entries recorded for {periodLabel}.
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
                  <td className="py-2.5 px-3 font-semibold text-slate-900">{item.bankName}</td>
                  <td className="py-2.5 px-3 text-center">
                    <span
                      className={`inline-flex px-2.5 py-0.5 rounded-full text-[11px] font-bold ${
                        item.entryType === 'Deposit'
                          ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                          : item.entryType === 'Withdrawal'
                          ? 'bg-rose-50 text-rose-700 border border-rose-200'
                          : 'bg-sky-50 text-sky-700 border border-sky-200'
                      }`}
                    >
                      {item.entryType}
                    </span>
                  </td>
                  <td className="py-2.5 px-3 text-right font-mono-num font-bold text-slate-900">
                    {formatINR(item.amount)}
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
                        title="Edit bank entry"
                        className="p-1.5 rounded-lg text-emerald-700 hover:bg-emerald-50 cursor-pointer"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDelete(item.id)}
                        title="Delete bank entry"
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
    </div>
  );
};
