import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Zap,
  Plus,
  Pencil,
  Trash2,
  FileSpreadsheet,
  FileText,
  CheckCircle2,
  Clock,
  Search,
  X,
} from 'lucide-react';
import {
  PAYMENT_MODES,
  type BunkSettings,
  type EbBillEntry,
  type EbBillStatus,
  type PaymentMode,
} from '@shared/types';
import { api } from '@/lib/api';
import { formatINR } from '@/lib/format';
import { exportEbBillsExcel, exportEbBillsPDF } from '@/lib/exports';

interface EbBillViewProps {
  date: string;
  settings: BunkSettings;
  onDataChanged: () => void;
  onToast: (msg: string, tone?: 'success' | 'error') => void;
}

export const EbBillView: React.FC<EbBillViewProps> = ({
  date,
  settings,
  onDataChanged,
  onToast,
}) => {
  const [entries, setEntries] = useState<EbBillEntry[]>([]);
  const [loading, setLoading] = useState(false);

  const [statusFilter, setStatusFilter] = useState<'All' | EbBillStatus>('All');
  const [search, setSearch] = useState('');

  // Form state
  const [editingId, setEditingId] = useState<string | null>(null);
  const [entryDate, setEntryDate] = useState(date);
  const [billingMonth, setBillingMonth] = useState(date.slice(0, 7));
  const [consumerNumber, setConsumerNumber] = useState('');
  const [billAmount, setBillAmount] = useState('');
  const [dueDate, setDueDate] = useState('');
  const [paidDate, setPaidDate] = useState('');
  const [paymentMode, setPaymentMode] = useState<PaymentMode>('Bank');
  const [transactionRef, setTransactionRef] = useState('');
  const [status, setStatus] = useState<EbBillStatus>('Pending');
  const [remarks, setRemarks] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!editingId) {
      setEntryDate(date);
      setBillingMonth(date.slice(0, 7));
    }
  }, [date, editingId]);

  const load = useCallback(() => {
    setLoading(true);
    api
      .listEbBills()
      .then((res) => setEntries(res.entries))
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const filtered = useMemo(() => {
    return entries.filter((e) => {
      if (statusFilter !== 'All' && e.status !== statusFilter) return false;
      if (search.trim()) {
        const q = search.toLowerCase();
        return (
          e.billingMonth.includes(q) ||
          e.consumerNumber.toLowerCase().includes(q) ||
          e.transactionRef.toLowerCase().includes(q) ||
          e.remarks.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [entries, statusFilter, search]);

  const totals = useMemo(() => {
    const totalBilled = filtered.reduce((s, e) => s + e.billAmount, 0);
    const totalPaid = filtered.filter((e) => e.status === 'Paid').reduce((s, e) => s + e.billAmount, 0);
    const totalPending = filtered
      .filter((e) => e.status === 'Pending')
      .reduce((s, e) => s + e.billAmount, 0);
    const pendingCount = filtered.filter((e) => e.status === 'Pending').length;
    return { totalBilled, totalPaid, totalPending, pendingCount };
  }, [filtered]);

  const resetForm = () => {
    setEditingId(null);
    setEntryDate(date);
    setBillingMonth(date.slice(0, 7));
    setConsumerNumber('');
    setBillAmount('');
    setDueDate('');
    setPaidDate('');
    setPaymentMode('Bank');
    setTransactionRef('');
    setStatus('Pending');
    setRemarks('');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const amt = parseFloat(billAmount);
    if (!Number.isFinite(amt) || amt <= 0) return;

    setSaving(true);
    try {
      const payload = {
        date: entryDate,
        billingMonth,
        consumerNumber: consumerNumber.trim(),
        billAmount: amt,
        dueDate,
        paidDate: status === 'Paid' ? paidDate || entryDate : '',
        paymentMode,
        transactionRef: transactionRef.trim(),
        status,
        remarks: remarks.trim(),
      };
      if (editingId) {
        await api.updateEbBill(editingId, { id: editingId, ...payload });
        onToast('EB Bill updated');
      } else {
        await api.createEbBill(payload);
        onToast('EB Bill saved');
      }
      resetForm();
      load();
      onDataChanged();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Failed to save EB bill', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleQuickMarkPaid = async (item: EbBillEntry) => {
    try {
      await api.updateEbBill(item.id, {
        ...item,
        status: 'Paid',
        paidDate: date,
      });
      onToast(`EB Bill (${item.billingMonth}) marked Paid on ${date}`);
      load();
      onDataChanged();
    } catch {
      onToast('Failed to mark EB bill paid', 'error');
    }
  };

  const handleEdit = (item: EbBillEntry) => {
    setEditingId(item.id);
    setEntryDate(item.date);
    setBillingMonth(item.billingMonth);
    setConsumerNumber(item.consumerNumber);
    setBillAmount(String(item.billAmount));
    setDueDate(item.dueDate);
    setPaidDate(item.paidDate);
    setPaymentMode(item.paymentMode);
    setTransactionRef(item.transactionRef);
    setStatus(item.status);
    setRemarks(item.remarks);
  };

  const handleDelete = async (id: string) => {
    if (!window.confirm('Delete this EB Bill record?')) return;
    try {
      await api.deleteEbBill(id);
      if (editingId === id) resetForm();
      onToast('EB Bill deleted');
      load();
      onDataChanged();
    } catch {
      onToast('Failed to delete EB bill', 'error');
    }
  };

  return (
    <div className="space-y-6">
      {/* KPIs */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-[#0B192C] text-white rounded-2xl p-4">
          <div className="text-xs font-bold uppercase text-emerald-400">Total EB Billed</div>
          <div className="text-2xl font-extrabold font-mono-num mt-1">
            {formatINR(totals.totalBilled)}
          </div>
          <div className="text-[11px] text-slate-300 mt-1">{filtered.length} bills recorded</div>
        </div>
        <div className="bg-emerald-50/60 rounded-2xl border border-emerald-200 p-4">
          <div className="text-xs font-bold uppercase text-emerald-800">Total EB Paid</div>
          <div className="text-2xl font-extrabold font-mono-num text-emerald-950 mt-1">
            {formatINR(totals.totalPaid)}
          </div>
        </div>
        <div className="bg-amber-50/60 rounded-2xl border border-amber-200 p-4">
          <div className="text-xs font-bold uppercase text-amber-800">Pending EB Bills</div>
          <div className="text-2xl font-extrabold font-mono-num text-amber-950 mt-1">
            {formatINR(totals.totalPending)}
          </div>
          <div className="text-[11px] text-amber-700 mt-1">{totals.pendingCount} pending payment</div>
        </div>
      </div>

      {/* Add / Edit EB Bill Card */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-2xs overflow-hidden">
        <div className="px-5 py-4 bg-gradient-to-r from-[#0B192C] to-[#12304D] text-white flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-amber-500/20 text-amber-300 flex items-center justify-center">
              <Zap className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-extrabold">Electricity (EB Bill) Management</h2>
              <p className="text-xs text-slate-300">
                Track monthly EB bills, due dates, payment references &amp; Paid/Pending status
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => exportEbBillsPDF(filtered, statusFilter, settings)}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold cursor-pointer"
            >
              <FileText className="w-3.5 h-3.5" /> PDF
            </button>
            <button
              type="button"
              onClick={() => exportEbBillsExcel(filtered, statusFilter, settings)}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold cursor-pointer"
            >
              <FileSpreadsheet className="w-3.5 h-3.5" /> Excel
            </button>
          </div>
        </div>

        <form
          onSubmit={handleSubmit}
          className="p-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3.5 items-end"
        >
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Entry Date *</label>
            <input
              type="date"
              required
              value={entryDate}
              onChange={(e) => setEntryDate(e.target.value)}
              className="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-sm font-semibold"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Billing Month *</label>
            <input
              type="month"
              required
              value={billingMonth}
              onChange={(e) => setBillingMonth(e.target.value)}
              className="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-sm font-semibold"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">
              EB Consumer / Service No.
            </label>
            <input
              type="text"
              value={consumerNumber}
              onChange={(e) => setConsumerNumber(e.target.value)}
              placeholder="Optional RR / Account No."
              className="w-full font-mono-num px-3 py-2.5 rounded-xl border border-slate-200 text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Bill Amount (₹) *</label>
            <input
              type="number"
              step="0.01"
              required
              value={billAmount}
              onChange={(e) => setBillAmount(e.target.value)}
              placeholder="0.00"
              className="w-full font-mono-num font-bold px-3 py-2.5 rounded-xl border border-slate-200 text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Status</label>
            <select
              value={status}
              onChange={(e) => {
                const st = e.target.value as EbBillStatus;
                setStatus(st);
                if (st === 'Paid' && !paidDate) setPaidDate(entryDate);
              }}
              className="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-sm bg-white font-semibold"
            >
              <option value="Pending">Pending</option>
              <option value="Paid">Paid</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Due Date</label>
            <input
              type="date"
              value={dueDate}
              onChange={(e) => setDueDate(e.target.value)}
              className="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Paid Date</label>
            <input
              type="date"
              disabled={status === 'Pending'}
              value={status === 'Paid' ? paidDate : ''}
              onChange={(e) => setPaidDate(e.target.value)}
              className="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-sm disabled:bg-slate-50"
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
            <label className="block text-xs font-semibold text-slate-600 mb-1">Transaction Ref</label>
            <input
              type="text"
              value={transactionRef}
              onChange={(e) => setTransactionRef(e.target.value)}
              placeholder="UTR / Receipt No."
              className="w-full font-mono-num px-3 py-2.5 rounded-xl border border-slate-200 text-sm"
            />
          </div>

          <div className="flex gap-2">
            <button
              type="submit"
              disabled={saving}
              className="flex-1 inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold cursor-pointer disabled:opacity-60"
            >
              <Plus className="w-4 h-4" />
              {editingId ? 'Update Bill' : 'Save EB Bill'}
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

          <div className="sm:col-span-2 lg:col-span-5">
            <input
              type="text"
              value={remarks}
              onChange={(e) => setRemarks(e.target.value)}
              placeholder="Optional EB meter units consumed or billing remarks..."
              className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs"
            />
          </div>
        </form>
      </div>

      {/* EB Bills History Table */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-2xs overflow-hidden">
        <div className="px-5 py-3 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex items-center gap-1.5">
            {(['All', 'Pending', 'Paid'] as const).map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setStatusFilter(st)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                  statusFilter === st
                    ? 'bg-[#0B192C] text-white'
                    : 'bg-white border border-slate-200 text-slate-600'
                }`}
              >
                {st}
              </button>
            ))}
          </div>

          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search month, consumer no..."
              className="pl-8 pr-3 py-1.5 rounded-lg border border-slate-200 bg-white text-xs w-52"
            />
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-xs sm:text-sm">
            <thead>
              <tr className="bg-slate-50 text-slate-500 text-xs uppercase border-b border-slate-200">
                <th className="py-3 px-4 text-left">Billing Month</th>
                <th className="py-3 px-3 text-left">Consumer No.</th>
                <th className="py-3 px-3 text-right">Bill Amount</th>
                <th className="py-3 px-3 text-center">Due Date</th>
                <th className="py-3 px-3 text-center">Paid Date</th>
                <th className="py-3 px-3 text-center">Mode / Ref</th>
                <th className="py-3 px-3 text-center">Status</th>
                <th className="py-3 px-3 text-center">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={8} className="py-8 text-center text-slate-400">
                    Loading EB bills...
                  </td>
                </tr>
              ) : filtered.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-8 text-center text-slate-400">
                    No EB bills recorded yet.
                  </td>
                </tr>
              ) : (
                filtered.map((item) => {
                  const isOverdue =
                    item.status === 'Pending' && item.dueDate && item.dueDate < date;
                  return (
                    <tr key={item.id} className="hover:bg-slate-50">
                      <td className="py-2.5 px-4 font-mono-num font-bold text-slate-900">
                        {item.billingMonth}
                        {item.remarks && (
                          <div className="font-sans text-[11px] font-normal text-slate-400">
                            {item.remarks}
                          </div>
                        )}
                      </td>
                      <td className="py-2.5 px-3 font-mono-num text-xs text-slate-600">
                        {item.consumerNumber || '—'}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono-num font-extrabold text-slate-900">
                        {formatINR(item.billAmount)}
                      </td>
                      <td
                        className={`py-2.5 px-3 text-center font-mono-num text-xs ${
                          isOverdue ? 'text-rose-600 font-bold' : 'text-slate-600'
                        }`}
                      >
                        {item.dueDate || '—'}
                        {isOverdue && <div className="text-[10px]">OVERDUE</div>}
                      </td>
                      <td className="py-2.5 px-3 text-center font-mono-num text-xs text-emerald-700">
                        {item.paidDate || '—'}
                      </td>
                      <td className="py-2.5 px-3 text-center text-xs">
                        <span className="font-semibold text-slate-700">{item.paymentMode}</span>
                        {item.transactionRef && (
                          <div className="font-mono-num text-[11px] text-slate-400">
                            {item.transactionRef}
                          </div>
                        )}
                      </td>
                      <td className="py-2.5 px-3 text-center">
                        <span
                          className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold ${
                            item.status === 'Paid'
                              ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                              : 'bg-amber-50 text-amber-800 border border-amber-200'
                          }`}
                        >
                          {item.status === 'Paid' ? (
                            <CheckCircle2 className="w-3 h-3" />
                          ) : (
                            <Clock className="w-3 h-3" />
                          )}
                          {item.status}
                        </span>
                      </td>
                      <td className="py-2.5 px-3 text-center">
                        <div className="inline-flex items-center gap-1">
                          {item.status === 'Pending' && (
                            <button
                              type="button"
                              onClick={() => handleQuickMarkPaid(item)}
                              title="Mark Paid Today"
                              className="px-2 py-1 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-700 text-[11px] font-bold cursor-pointer"
                            >
                              Mark Paid
                            </button>
                          )}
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
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
