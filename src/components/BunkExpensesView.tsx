import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ReceiptText,
  Plus,
  Pencil,
  Trash2,
  FileSpreadsheet,
  FileText,
  Search,
  X,
  Banknote,
  Smartphone,
  Building2,
} from 'lucide-react';
import {
  BUNK_EXPENSE_CATEGORIES,
  PAYMENT_MODES,
  type BunkExpenseCategory,
  type BunkExpenseEntry,
  type BunkSettings,
  type PaymentMode,
} from '@shared/types';
import { api } from '@/lib/api';
import { formatINR } from '@/lib/format';
import { exportBunkExpensesExcel, exportBunkExpensesPDF } from '@/lib/exports';

interface BunkExpensesViewProps {
  date: string;
  settings: BunkSettings;
  onDataChanged: () => void;
  onToast: (msg: string, tone?: 'success' | 'error') => void;
}

export const BunkExpensesView: React.FC<BunkExpensesViewProps> = ({
  date,
  settings,
  onDataChanged,
  onToast,
}) => {
  const [entries, setEntries] = useState<BunkExpenseEntry[]>([]);
  const [monthTotal, setMonthTotal] = useState(0);
  const [loading, setLoading] = useState(false);

  // Filter state
  const [scope, setScope] = useState<'day' | 'month' | 'range' | 'all'>('month');
  const [month, setMonth] = useState(date.slice(0, 7));
  const [fromDate, setFromDate] = useState(`${date.slice(0, 7)}-01`);
  const [toDate, setToDate] = useState(date);
  const [catFilter, setCatFilter] = useState<'All' | BunkExpenseCategory>('All');
  const [search, setSearch] = useState('');

  // Form state
  const [editingId, setEditingId] = useState<string | null>(null);
  const [entryDate, setEntryDate] = useState(date);
  const [category, setCategory] = useState<BunkExpenseCategory>('Maintenance');
  const [description, setDescription] = useState('');
  const [vendorName, setVendorName] = useState('');
  const [amount, setAmount] = useState('');
  const [paymentMode, setPaymentMode] = useState<PaymentMode>('Cash');
  const [referenceNumber, setReferenceNumber] = useState('');
  const [remarks, setRemarks] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!editingId) setEntryDate(date);
    setMonth(date.slice(0, 7));
    setToDate(date);
  }, [date, editingId]);

  const load = useCallback(() => {
    setLoading(true);
    let params: { from?: string; to?: string } | undefined;
    if (scope === 'day') {
      params = { from: date, to: date };
    } else if (scope === 'month') {
      const [y, m] = month.split('-').map(Number);
      const last = new Date(y, m, 0).getDate();
      params = { from: `${month}-01`, to: `${month}-${String(last).padStart(2, '0')}` };
    } else if (scope === 'range') {
      params = { from: fromDate, to: toDate };
    }

    const curMonth = date.slice(0, 7);
    const [cy, cm] = curMonth.split('-').map(Number);
    const curLast = new Date(cy, cm, 0).getDate();

    Promise.all([
      api.listBunkExpenses(params),
      api.listBunkExpenses({
        from: `${curMonth}-01`,
        to: `${curMonth}-${String(curLast).padStart(2, '0')}`,
      }),
    ])
      .then(([res, mRes]) => {
        setEntries(res.entries);
        setMonthTotal(mRes.total);
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [scope, date, month, fromDate, toDate]);

  useEffect(() => {
    load();
  }, [load]);

  const filtered = useMemo(() => {
    return entries.filter((e) => {
      if (catFilter !== 'All' && e.category !== catFilter) return false;
      if (search.trim()) {
        const q = search.toLowerCase();
        return (
          e.description.toLowerCase().includes(q) ||
          e.vendorName.toLowerCase().includes(q) ||
          e.referenceNumber.toLowerCase().includes(q) ||
          e.category.toLowerCase().includes(q) ||
          e.date.includes(q)
        );
      }
      return true;
    });
  }, [entries, catFilter, search]);

  const totals = useMemo(() => {
    const total = filtered.reduce((s, e) => s + e.amount, 0);
    const todayTotal = entries.filter((e) => e.date === date).reduce((s, e) => s + e.amount, 0);
    const cash = filtered.filter((e) => e.paymentMode === 'Cash').reduce((s, e) => s + e.amount, 0);
    const upi = filtered.filter((e) => e.paymentMode === 'UPI').reduce((s, e) => s + e.amount, 0);
    const bank = filtered.filter((e) => e.paymentMode === 'Bank').reduce((s, e) => s + e.amount, 0);
    const byCategory = BUNK_EXPENSE_CATEGORIES.reduce((acc, c) => {
      acc[c] = filtered.filter((e) => e.category === c).reduce((s, e) => s + e.amount, 0);
      return acc;
    }, {} as Record<BunkExpenseCategory, number>);
    return { total, todayTotal, cash, upi, bank, byCategory };
  }, [filtered, entries, date]);

  const periodLabel =
    scope === 'day'
      ? date
      : scope === 'month'
      ? month
      : scope === 'range'
      ? `${fromDate} to ${toDate}`
      : 'All History';

  const resetForm = () => {
    setEditingId(null);
    setEntryDate(date);
    setCategory('Maintenance');
    setDescription('');
    setVendorName('');
    setAmount('');
    setPaymentMode('Cash');
    setReferenceNumber('');
    setRemarks('');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const numAmt = parseFloat(amount);
    if (!Number.isFinite(numAmt) || numAmt <= 0) return;
    setSubmitting(true);
    try {
      const payload = {
        date: entryDate,
        category,
        description: description.trim() || category,
        vendorName: vendorName.trim(),
        amount: numAmt,
        paymentMode,
        referenceNumber: referenceNumber.trim(),
        remarks: remarks.trim(),
      };
      if (editingId) {
        await api.updateBunkExpense(editingId, { id: editingId, ...payload });
        onToast('Bunk expense updated');
      } else {
        await api.createBunkExpense(payload);
        onToast('Bunk expense saved');
      }
      resetForm();
      load();
      onDataChanged();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Failed to save bunk expense', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleEdit = (item: BunkExpenseEntry) => {
    setEditingId(item.id);
    setEntryDate(item.date);
    setCategory(item.category);
    setDescription(item.description);
    setVendorName(item.vendorName);
    setAmount(String(item.amount));
    setPaymentMode(item.paymentMode);
    setReferenceNumber(item.referenceNumber);
    setRemarks(item.remarks);
  };

  const handleDelete = async (id: string) => {
    if (!window.confirm('Delete this bunk expense entry?')) return;
    try {
      await api.deleteBunkExpense(id);
      if (editingId === id) resetForm();
      onToast('Bunk expense deleted');
      load();
      onDataChanged();
    } catch {
      onToast('Failed to delete expense', 'error');
    }
  };

  return (
    <div className="space-y-6">
      {/* KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
        <div className="bg-[#0B192C] text-white rounded-2xl p-4">
          <div className="text-xs font-bold uppercase text-emerald-400">Filtered Total</div>
          <div className="text-2xl font-extrabold font-mono-num mt-1">{formatINR(totals.total)}</div>
          <div className="text-[11px] text-slate-300 mt-1">{filtered.length} entries ({periodLabel})</div>
        </div>
        <div className="bg-white rounded-2xl border border-slate-200 p-4">
          <div className="text-xs font-semibold text-slate-500">Monthly Total ({date.slice(0, 7)})</div>
          <div className="text-xl font-extrabold font-mono-num text-slate-900 mt-1">
            {formatINR(monthTotal)}
          </div>
          <div className="text-[11px] text-slate-400 mt-1">Selected day: {formatINR(totals.todayTotal)}</div>
        </div>
        <div className="bg-white rounded-2xl border border-emerald-200 p-4">
          <div className="flex items-center justify-between text-xs font-semibold text-emerald-800">
            <span>Cash Mode</span>
            <Banknote className="w-4 h-4" />
          </div>
          <div className="text-xl font-extrabold font-mono-num text-emerald-900 mt-1">
            {formatINR(totals.cash)}
          </div>
        </div>
        <div className="bg-white rounded-2xl border border-purple-200 p-4">
          <div className="flex items-center justify-between text-xs font-semibold text-purple-800">
            <span>UPI Mode</span>
            <Smartphone className="w-4 h-4" />
          </div>
          <div className="text-xl font-extrabold font-mono-num text-purple-900 mt-1">
            {formatINR(totals.upi)}
          </div>
        </div>
        <div className="bg-white rounded-2xl border border-sky-200 p-4">
          <div className="flex items-center justify-between text-xs font-semibold text-sky-900">
            <span>Bank Mode</span>
            <Building2 className="w-4 h-4" />
          </div>
          <div className="text-xl font-extrabold font-mono-num text-slate-900 mt-1">
            {formatINR(totals.bank)}
          </div>
        </div>
      </div>

      {/* Add / Edit Bunk Expense Card */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-2xs overflow-hidden">
        <div className="px-5 py-4 bg-gradient-to-r from-[#0B192C] to-[#12304D] text-white flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-emerald-500/20 text-emerald-300 flex items-center justify-center">
              <ReceiptText className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-extrabold">Bunk Expenses Entry</h2>
              <p className="text-xs text-slate-300">
                Maintenance, Cleaning, Equipment Repair, Supplies &amp; General Bunk Expenses
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => exportBunkExpensesPDF(filtered, periodLabel, settings)}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold cursor-pointer"
            >
              <FileText className="w-3.5 h-3.5" /> PDF
            </button>
            <button
              type="button"
              onClick={() => exportBunkExpensesExcel(filtered, periodLabel, settings)}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold cursor-pointer"
            >
              <FileSpreadsheet className="w-3.5 h-3.5" /> Excel
            </button>
          </div>
        </div>

        <form
          onSubmit={handleSubmit}
          className="p-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5 items-end"
        >
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Date *</label>
            <input
              type="date"
              required
              value={entryDate}
              onChange={(e) => setEntryDate(e.target.value)}
              className="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-sm font-semibold"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Expense Category</label>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value as BunkExpenseCategory)}
              className="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-sm bg-white font-semibold"
            >
              {BUNK_EXPENSE_CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>

          <div className="sm:col-span-2">
            <label className="block text-xs font-semibold text-slate-600 mb-1">Description *</label>
            <input
              type="text"
              required
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="e.g. Air compressor valve replacement, canopy lights..."
              className="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Vendor / Person Name</label>
            <input
              type="text"
              value={vendorName}
              onChange={(e) => setVendorName(e.target.value)}
              placeholder="e.g. Sri Ganesh Hardware"
              className="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-sm"
            />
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
              className="w-full font-mono-num font-bold px-3 py-2.5 rounded-xl border border-slate-200 text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Payment Mode</label>
            <select
              value={paymentMode}
              onChange={(e) => setPaymentMode(e.target.value as PaymentMode)}
              className="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-sm bg-white font-semibold"
            >
              {PAYMENT_MODES.map((m) => (
                <option key={m} value={m}>
                  {m}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Reference Number</label>
            <input
              type="text"
              value={referenceNumber}
              onChange={(e) => setReferenceNumber(e.target.value)}
              placeholder="Bill / UTR / Voucher No."
              className="w-full font-mono-num px-3 py-2.5 rounded-xl border border-slate-200 text-sm"
            />
          </div>

          <div className="sm:col-span-2 lg:col-span-3">
            <input
              type="text"
              value={remarks}
              onChange={(e) => setRemarks(e.target.value)}
              placeholder="Optional remarks..."
              className="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-xs"
            />
          </div>

          <div className="flex gap-2">
            <button
              type="submit"
              disabled={submitting}
              className="flex-1 inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold cursor-pointer disabled:opacity-60"
            >
              <Plus className="w-4 h-4" />
              {editingId ? 'Update Expense' : 'Save Expense'}
            </button>
            {editingId && (
              <button
                type="button"
                onClick={resetForm}
                className="px-3 py-2.5 rounded-xl border border-slate-200 text-slate-600 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>
        </form>
      </div>

      {/* Filters + History Table + Category Breakdown */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
        <div className="xl:col-span-2 bg-white rounded-2xl border border-slate-200 shadow-2xs overflow-hidden">
          <div className="px-5 py-3 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex flex-wrap items-center gap-1.5">
              {(['day', 'month', 'range', 'all'] as const).map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => setScope(s)}
                  className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                    scope === s
                      ? 'bg-[#0B192C] text-white'
                      : 'bg-white border border-slate-200 text-slate-600'
                  }`}
                >
                  {s === 'day' ? 'Today' : s === 'month' ? 'Month' : s === 'range' ? 'Range' : 'All'}
                </button>
              ))}
              {scope === 'month' && (
                <input
                  type="month"
                  value={month}
                  onChange={(e) => setMonth(e.target.value)}
                  className="px-2.5 py-1 rounded-lg border border-slate-200 bg-white text-xs font-semibold"
                />
              )}
              {scope === 'range' && (
                <div className="flex items-center gap-1 text-xs">
                  <input
                    type="date"
                    value={fromDate}
                    onChange={(e) => setFromDate(e.target.value)}
                    className="px-2 py-1 rounded-lg border border-slate-200 bg-white"
                  />
                  <span>to</span>
                  <input
                    type="date"
                    value={toDate}
                    onChange={(e) => setToDate(e.target.value)}
                    className="px-2 py-1 rounded-lg border border-slate-200 bg-white"
                  />
                </div>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <select
                value={catFilter}
                onChange={(e) => setCatFilter(e.target.value as 'All' | BunkExpenseCategory)}
                className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-xs font-semibold"
              >
                <option value="All">All Categories</option>
                {BUNK_EXPENSE_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search..."
                  className="pl-7 pr-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-xs w-36"
                />
              </div>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-xs sm:text-sm">
              <thead>
                <tr className="bg-slate-50 text-slate-500 text-xs uppercase border-b border-slate-200">
                  <th className="py-3 px-4 text-left">Date</th>
                  <th className="py-3 px-3 text-left">Category &amp; Description</th>
                  <th className="py-3 px-3 text-left">Vendor / Ref</th>
                  <th className="py-3 px-3 text-center">Mode</th>
                  <th className="py-3 px-3 text-right">Amount</th>
                  <th className="py-3 px-3 text-center">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {loading ? (
                  <tr>
                    <td colSpan={6} className="py-8 text-center text-slate-400">
                      Loading bunk expenses...
                    </td>
                  </tr>
                ) : filtered.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-8 text-center text-slate-400">
                      No bunk expenses recorded for {periodLabel}.
                    </td>
                  </tr>
                ) : (
                  filtered.map((item) => (
                    <tr
                      key={item.id}
                      className={`hover:bg-slate-50 ${editingId === item.id ? 'bg-emerald-50/50' : ''}`}
                    >
                      <td className="py-2.5 px-4 font-mono-num font-semibold text-slate-700 whitespace-nowrap">
                        {item.date}
                      </td>
                      <td className="py-2.5 px-3">
                        <span className="inline-flex px-2 py-0.5 rounded bg-slate-100 text-slate-700 text-[10px] font-bold mb-0.5">
                          {item.category}
                        </span>
                        <div className="font-semibold text-slate-900">{item.description}</div>
                        {item.remarks && <div className="text-[11px] text-slate-400">{item.remarks}</div>}
                      </td>
                      <td className="py-2.5 px-3 text-xs">
                        <div className="font-medium text-slate-700">{item.vendorName || '—'}</div>
                        <div className="font-mono-num text-[11px] text-slate-400">
                          {item.referenceNumber || ''}
                        </div>
                      </td>
                      <td className="py-2.5 px-3 text-center">
                        <span className="px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 text-[11px] font-bold">
                          {item.paymentMode}
                        </span>
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono-num font-bold text-slate-900">
                        {formatINR(item.amount)}
                      </td>
                      <td className="py-2.5 px-3 text-center">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => handleEdit(item)}
                            className="p-1.5 text-emerald-700 hover:bg-emerald-50 rounded-lg cursor-pointer"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDelete(item.id)}
                            className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg cursor-pointer"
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

        {/* Category-wise Expense Report */}
        <div className="bg-white rounded-2xl border border-slate-200 shadow-2xs p-5">
          <h3 className="text-sm font-bold text-slate-900 mb-1">Category-wise Expense Report</h3>
          <p className="text-xs text-slate-500 mb-4">Period: {periodLabel}</p>
          <div className="space-y-3">
            {BUNK_EXPENSE_CATEGORIES.map((cat) => {
              const val = totals.byCategory[cat] || 0;
              const pct = totals.total > 0 ? Math.min(100, (val / totals.total) * 100) : 0;
              return (
                <div key={cat}>
                  <div className="flex justify-between text-xs mb-1">
                    <span className="font-semibold text-slate-700">{cat}</span>
                    <span className="font-mono-num font-bold text-slate-900">{formatINR(val)}</span>
                  </div>
                  <div className="h-2 rounded-full bg-slate-100 overflow-hidden">
                    <div className="h-full rounded-full bg-emerald-600" style={{ width: `${pct}%` }} />
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
};
