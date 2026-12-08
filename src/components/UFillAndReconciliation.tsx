import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Banknote,
  QrCode,
  CreditCard,
  Plus,
  Pencil,
  Trash2,
  X,
  Calculator,
  CheckCircle2,
  AlertTriangle,
  Scale,
  RefreshCw,
  RotateCcw,
} from 'lucide-react';
import type {
  DailyAccountSummary,
  DailyReconciliationModulesSnapshot,
  OtherReceiptEntry,
  PineLabsPosEntry,
  PineLabsPosPaymentMode,
  UFillEntry,
} from '@shared/types';
import { calculateAutoDailyReconciliation } from '@shared/calculations';
import { api } from '@/lib/api';
import { formatINR, uid } from '@/lib/format';

interface UFillAndReconciliationProps {
  date: string;
  cashSales: number;
  ufillEntries: UFillEntry[];
  otherReceipts?: OtherReceiptEntry[];
  summary: DailyAccountSummary;
  onChangeCashSales: (val: number) => void;
  onChangeUfill: (next: UFillEntry[]) => void;
  onChangeOtherReceipts?: (next: OtherReceiptEntry[]) => void;
  onUpdateTodayUpi: (val: number) => void;
  onUpdateTodayCard: (val: number) => void;
  onClearReconciliation?: () => void;
}

export const UFillAndReconciliation: React.FC<UFillAndReconciliationProps> = ({
  date,
  cashSales,
  ufillEntries,
  summary,
  onChangeCashSales,
  onChangeUfill,
  onUpdateTodayUpi,
  onUpdateTodayCard,
  onClearReconciliation,
}) => {
  const [ufillAmt, setUfillAmt] = useState('');
  const [ufillRef, setUfillRef] = useState('');
  const [ufillRem, setUfillRem] = useState('');

  // Live Pine Labs POS Entry state (synced directly with pine_labs_pos_entries table)
  const [posEntries, setPosEntries] = useState<PineLabsPosEntry[]>([]);
  const [posLoading, setPosLoading] = useState(false);
  const [posSaving, setPosSaving] = useState(false);
  const [posError, setPosError] = useState('');
  const [editingPosId, setEditingPosId] = useState<string | null>(null);
  const [posDesc, setPosDesc] = useState('');
  const [posAmt, setPosAmt] = useState('');
  const [posMode, setPosMode] = useState<PineLabsPosPaymentMode>('Debit Card');
  const [posRef, setPosRef] = useState('');
  const [posRem, setPosRem] = useState('');

  const [drawerCashInput, setDrawerCashInput] = useState('');
  const [showDrawerCalc, setShowDrawerCalc] = useState(false);

  // Auto-fetch selected date's external module totals (PhonePe Calc, Pine Labs POS, Digital UFill, Bank Entry, Credit Ledger, Maintenance Expenses)
  const [moduleSnap, setModuleSnap] = useState<DailyReconciliationModulesSnapshot | null>(null);
  const [loadingSnap, setLoadingSnap] = useState(false);

  const loadModuleSnapshot = useCallback((targetDate: string) => {
    setLoadingSnap(true);
    setPosLoading(true);
    Promise.all([
      api.getDailyReconciliationModules(targetDate).then((res) => setModuleSnap(res)),
      api
        .listPineLabsPos({ from: targetDate, to: targetDate, date: targetDate })
        .then((res) => setPosEntries(res.entries)),
    ])
      .catch(() => {})
      .finally(() => {
        setLoadingSnap(false);
        setPosLoading(false);
      });
  }, []);

  useEffect(() => {
    loadModuleSnapshot(date);
  }, [date, loadModuleSnapshot]);

  useEffect(() => {
    const refresh = () => loadModuleSnapshot(date);
    window.addEventListener('shridevi:recon-modules-changed', refresh);
    window.addEventListener('focus', refresh);
    return () => {
      window.removeEventListener('shridevi:recon-modules-changed', refresh);
      window.removeEventListener('focus', refresh);
    };
  }, [date, loadModuleSnapshot]);

  // Live automatic reconciliation calculation:
  // Total Sales = MS (1-4) + HSD (1-4) + 2T Oil + Lubricants + AdBlue
  // Reconciliation Balance = Total Sales - Credit Bills - ALP - PhonePe - UFill - Bank Entry - Expenses
  // Shortage / Excess = Reconciliation Balance - Received Cash
  const autoRecon = useMemo(
    () => calculateAutoDailyReconciliation(summary, moduleSnap, cashSales),
    [summary, moduleSnap, cashSales]
  );

  const totalCashExpenses = Number(
    (summary.cashExpenses + (moduleSnap?.maintenanceCashAdded ?? 0)).toFixed(2)
  );

  const addUfill = (e: React.FormEvent) => {
    e.preventDefault();
    const amt = parseFloat(ufillAmt);
    if (!Number.isFinite(amt) || amt <= 0) return;
    onChangeUfill([
      ...ufillEntries,
      {
        id: uid('ufill'),
        date,
        amount: amt,
        referenceNumber: ufillRef.trim(),
        remarks: ufillRem.trim(),
      },
    ]);
    setUfillAmt('');
    setUfillRef('');
    setUfillRem('');
  };

  const posDailyTotal = useMemo(
    () => Number(posEntries.reduce((s, p) => s + (Number(p.amount) || 0), 0).toFixed(2)),
    [posEntries]
  );

  const resetPosForm = () => {
    setEditingPosId(null);
    setPosDesc('');
    setPosAmt('');
    setPosMode('Debit Card');
    setPosRef('');
    setPosRem('');
    setPosError('');
  };

  const handleSavePosEntry = async (e: React.FormEvent) => {
    e.preventDefault();
    const amt = parseFloat(posAmt);
    if (!Number.isFinite(amt) || amt <= 0) {
      setPosError('Enter a valid POS amount greater than 0');
      return;
    }
    setPosError('');
    setPosSaving(true);
    const combinedRemarks = [posDesc.trim(), posRem.trim()].filter(Boolean).join(' · ');
    try {
      if (editingPosId) {
        await api.updatePineLabsPos(editingPosId, {
          id: editingPosId,
          date,
          amount: amt,
          paymentMode: posMode,
          transactionRef: posRef.trim(),
          settlementRef: '',
          remarks: combinedRemarks,
        });
      } else {
        await api.createPineLabsPos({
          date,
          amount: amt,
          paymentMode: posMode,
          transactionRef: posRef.trim(),
          settlementRef: '',
          remarks: combinedRemarks,
        });
      }
      resetPosForm();
      loadModuleSnapshot(date);
      window.dispatchEvent(new CustomEvent('shridevi:recon-modules-changed'));
    } catch (err) {
      setPosError(err instanceof Error ? err.message : 'Failed to save POS entry');
    } finally {
      setPosSaving(false);
    }
  };

  const handleEditPosEntry = (item: PineLabsPosEntry) => {
    setEditingPosId(item.id);
    const [dPart, ...rRest] = (item.remarks || '').split(' · ');
    setPosDesc(dPart || '');
    setPosRem(rRest.join(' · '));
    setPosAmt(String(item.amount));
    setPosMode(item.paymentMode || 'Debit Card');
    setPosRef(item.transactionRef || '');
    setPosError('');
  };

  const handleDeletePosEntry = async (id: string) => {
    if (!window.confirm('Delete this Pine Labs POS entry?')) return;
    try {
      await api.deletePineLabsPos(id);
      if (editingPosId === id) resetPosForm();
      loadModuleSnapshot(date);
      window.dispatchEvent(new CustomEvent('shridevi:recon-modules-changed'));
    } catch {
      setPosError('Failed to delete POS entry');
    }
  };

  const applyDrawerCash = () => {
    const drawer = parseFloat(drawerCashInput);
    if (!Number.isFinite(drawer) || drawer < 0) return;
    // Received Cash = Physical Cash Counted in Drawer + Cash Expenses paid out of cash
    onChangeCashSales(Number((drawer + totalCashExpenses).toFixed(2)));
    setDrawerCashInput('');
    setShowDrawerCalc(false);
  };

  const handleClearTodayReconciliation = () => {
    if (
      !window.confirm(
        `Clear Received Cash, UFill, Other Receipts and UPI/Card reconciliation inputs for ${date}?`
      )
    ) {
      return;
    }
    if (onClearReconciliation) {
      onClearReconciliation();
    } else {
      onChangeCashSales(0);
      onChangeUfill([]);
      onUpdateTodayUpi(0);
      onUpdateTodayCard(0);
    }
    setDrawerCashInput('');
    setShowDrawerCalc(false);
  };

  return (
    <div className="space-y-6">
      {/* UFill Account Dedicated Section */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
        <div className="bg-white rounded-2xl border border-slate-200/80 shadow-2xs overflow-hidden">
          <div className="px-5 py-4 bg-[#0B192C] text-white flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-xl bg-amber-500/20 text-amber-300 flex items-center justify-center">
                <QrCode className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-sm font-bold">UFill Account Entries</h3>
                <p className="text-xs text-slate-300">Tracked separately in accounts &amp; closing reports</p>
              </div>
            </div>
            <span className="font-mono-num font-extrabold text-emerald-400">
              {formatINR(summary.totalUfill)}
            </span>
          </div>

          <form onSubmit={addUfill} className="p-4 border-b border-slate-100 grid grid-cols-1 sm:grid-cols-4 gap-2.5">
            <input
              type="number"
              step="0.01"
              required
              value={ufillAmt}
              onChange={(e) => setUfillAmt(e.target.value)}
              placeholder="UFill Amount (₹)"
              className="font-mono-num px-3 py-2 rounded-xl border border-slate-200 text-sm focus:border-emerald-600 focus:outline-none"
            />
            <input
              type="text"
              value={ufillRef}
              onChange={(e) => setUfillRef(e.target.value)}
              placeholder="Reference No."
              className="px-3 py-2 rounded-xl border border-slate-200 text-sm focus:border-emerald-600 focus:outline-none"
            />
            <input
              type="text"
              value={ufillRem}
              onChange={(e) => setUfillRem(e.target.value)}
              placeholder="Remarks"
              className="px-3 py-2 rounded-xl border border-slate-200 text-sm focus:border-emerald-600 focus:outline-none"
            />
            <button
              type="submit"
              className="inline-flex items-center justify-center gap-1 px-3 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold cursor-pointer"
            >
              <Plus className="w-4 h-4" /> Add UFill
            </button>
          </form>

          <div className="divide-y divide-slate-100">
            {ufillEntries.length === 0 ? (
              <div className="p-6 text-center text-xs text-slate-400">
                No UFill entries recorded for {date}.
              </div>
            ) : (
              ufillEntries.map((u) => (
                <div key={u.id} className="px-4 py-3 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="text-sm font-semibold text-slate-800 truncate">
                      Ref: {u.referenceNumber || 'N/A'}
                    </div>
                    <div className="text-xs text-slate-500 truncate">{u.remarks || u.date}</div>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="font-mono-num font-bold text-slate-900">
                      {formatINR(u.amount)}
                    </span>
                    <button
                      type="button"
                      onClick={() => onChangeUfill(ufillEntries.filter((x) => x.id !== u.id))}
                      className="p-1.5 text-slate-400 hover:text-rose-600 rounded-lg cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>

        {/* PINE LABS POS ENTRY (Synced directly with Pine Labs POS Entry module) */}
        <div className="bg-white rounded-2xl border border-slate-200/80 shadow-2xs overflow-hidden">
          <div className="px-5 py-4 bg-[#0B192C] text-white flex items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-xl bg-emerald-500/20 text-emerald-300 flex items-center justify-center shrink-0">
                <CreditCard className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-sm font-bold">PINE LABS POS ENTRY</h3>
                <p className="text-xs text-slate-300">Daily Pine Labs POS Card / UPI Collections</p>
              </div>
            </div>
            <span className="font-mono-num font-extrabold text-emerald-400">
              {formatINR(posDailyTotal)}
            </span>
          </div>

          <form
            onSubmit={handleSavePosEntry}
            className="p-4 border-b border-slate-100 grid grid-cols-1 sm:grid-cols-6 gap-2.5"
          >
            <input
              type="text"
              value={posDesc}
              onChange={(e) => setPosDesc(e.target.value)}
              placeholder="POS Transaction Description"
              className="sm:col-span-2 px-3 py-2 rounded-xl border border-slate-200 text-sm focus:border-emerald-600 focus:outline-none"
            />
            <input
              type="number"
              step="0.01"
              min="0.01"
              required
              value={posAmt}
              onChange={(e) => setPosAmt(e.target.value)}
              placeholder="Amount (₹)"
              className="sm:col-span-2 font-mono-num font-semibold px-3 py-2 rounded-xl border border-slate-200 text-sm focus:border-emerald-600 focus:outline-none"
            />
            <select
              value={posMode}
              onChange={(e) => setPosMode(e.target.value as PineLabsPosPaymentMode)}
              className="sm:col-span-2 px-3 py-2 rounded-xl border border-slate-200 text-sm bg-white font-semibold focus:border-emerald-600 focus:outline-none"
            >
              <option value="Debit Card">Debit Card</option>
              <option value="Credit Card">Credit Card</option>
              <option value="UPI">UPI</option>
            </select>
            <input
              type="text"
              value={posRef}
              onChange={(e) => setPosRef(e.target.value)}
              placeholder="Transaction Ref / RRN"
              className="sm:col-span-2 font-mono-num px-3 py-2 rounded-xl border border-slate-200 text-sm focus:border-emerald-600 focus:outline-none"
            />
            <input
              type="text"
              value={posRem}
              onChange={(e) => setPosRem(e.target.value)}
              placeholder="Remarks"
              className="sm:col-span-2 px-3 py-2 rounded-xl border border-slate-200 text-sm focus:border-emerald-600 focus:outline-none"
            />
            <div className="sm:col-span-2 flex gap-1.5">
              <button
                type="submit"
                disabled={posSaving}
                className="flex-1 inline-flex items-center justify-center gap-1 px-3 py-2 rounded-xl bg-[#0B192C] hover:bg-[#132948] text-white text-xs font-semibold cursor-pointer disabled:opacity-60"
              >
                <Plus className="w-4 h-4" />
                {editingPosId ? 'Update POS' : 'Add POS Entry'}
              </button>
              {editingPosId && (
                <button
                  type="button"
                  onClick={resetPosForm}
                  title="Cancel edit"
                  className="px-2.5 py-2 rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-50 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>
            {posError && (
              <div className="sm:col-span-6 text-xs font-semibold text-rose-600">{posError}</div>
            )}
          </form>

          <div className="divide-y divide-slate-100">
            {posLoading ? (
              <div className="p-6 text-center text-xs text-slate-400">
                Loading Pine Labs POS entries...
              </div>
            ) : posEntries.length === 0 ? (
              <div className="p-6 text-center text-xs text-slate-400">
                No Pine Labs POS entries recorded for {date}.
              </div>
            ) : (
              posEntries.map((item) => (
                <div
                  key={item.id}
                  className={`px-4 py-3 flex items-center justify-between gap-3 ${
                    editingPosId === item.id ? 'bg-emerald-50/50' : ''
                  }`}
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-sky-50 text-sky-800 border border-sky-200">
                        {item.paymentMode}
                      </span>
                      <span className="text-sm font-semibold text-slate-800 truncate">
                        {item.remarks || 'Pine Labs POS'}
                      </span>
                    </div>
                    <div className="text-xs text-slate-500 font-mono-num truncate mt-0.5">
                      RRN: {item.transactionRef || '—'} · {item.date}
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <span className="font-mono-num font-bold text-slate-900">
                      {formatINR(item.amount)}
                    </span>
                    <button
                      type="button"
                      onClick={() => handleEditPosEntry(item)}
                      title="Edit POS entry"
                      className="p-1.5 text-emerald-700 hover:bg-emerald-50 rounded-lg cursor-pointer"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeletePosEntry(item.id)}
                      title="Delete POS entry"
                      className="p-1.5 text-slate-400 hover:text-rose-600 rounded-lg cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      {/* Daily Payment Reconciliation Module */}
      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-2xs overflow-hidden">
        <div className="px-5 py-4 bg-gradient-to-r from-[#0B192C] to-[#0E2942] text-white flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-emerald-500/20 text-emerald-300 flex items-center justify-center">
              <Scale className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-bold">Daily Payment Reconciliation</h2>
              <p className="text-xs text-slate-300">
                Auto-calculated from Sales, Credit Bills, ALP, PhonePe, UFill, Bank Entry &amp;
                Expenses ({date})
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleClearTodayReconciliation}
              title="Clear reconciliation inputs for this date"
              className="inline-flex items-center gap-1 px-2.5 py-2 rounded-xl bg-white/10 hover:bg-rose-500/80 text-slate-200 hover:text-white text-xs font-semibold transition cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Clear
            </button>
            <button
              type="button"
              onClick={() => loadModuleSnapshot(date)}
              disabled={loadingSnap}
              title="Refresh live values from PhonePe, UFill, Bank Entry, Credit Ledger & Expenses"
              className="p-2 rounded-xl bg-white/10 hover:bg-white/20 text-slate-200 transition cursor-pointer disabled:opacity-50"
            >
              <RefreshCw className={`w-4 h-4 ${loadingSnap ? 'animate-spin' : ''}`} />
            </button>
            <div
              className={`px-4 py-2 rounded-xl font-mono-num text-sm font-extrabold flex items-center gap-2 ${
                autoRecon.status === 'Matched'
                  ? 'bg-emerald-500 text-white'
                  : autoRecon.status === 'Shortage'
                  ? 'bg-rose-600 text-white'
                  : 'bg-amber-500 text-slate-950'
              }`}
            >
              {autoRecon.status === 'Matched' ? (
                <CheckCircle2 className="w-4 h-4" />
              ) : (
                <AlertTriangle className="w-4 h-4" />
              )}
              <span>
                {autoRecon.status === 'Matched'
                  ? 'MATCHED (₹0.00)'
                  : `${autoRecon.status.toUpperCase()}: ${formatINR(autoRecon.shortageAbs)}`}
              </span>
            </div>
          </div>
        </div>

        <div className="p-5 grid grid-cols-1 lg:grid-cols-2 gap-5">
          {/* Cash Reconciliation */}
          <div className="rounded-2xl border border-emerald-200 bg-emerald-50/40 p-4 flex flex-col justify-between space-y-3">
            <div>
              <div className="flex items-center justify-between mb-3">
                <span className="text-xs font-bold uppercase tracking-wider text-emerald-800 flex items-center gap-1.5">
                  <Banknote className="w-4 h-4" /> Cash
                </span>
                <button
                  type="button"
                  onClick={() => setShowDrawerCalc((v) => !v)}
                  className="text-[11px] font-semibold text-emerald-700 hover:underline flex items-center gap-1 cursor-pointer"
                >
                  <Calculator className="w-3 h-3" /> Drawer Calc
                </button>
              </div>

              <label className="block text-xs font-semibold text-slate-600 mb-1">
                Received Cash (Cash Collection)
              </label>
              <input
                type="number"
                step="0.01"
                value={cashSales === 0 ? '' : cashSales}
                placeholder="0.00"
                onChange={(e) => onChangeCashSales(parseFloat(e.target.value) || 0)}
                className="w-full font-mono-num font-bold text-base px-3 py-2 rounded-xl border border-emerald-300 bg-white focus:border-emerald-600 focus:outline-none"
              />

              {showDrawerCalc && (
                <div className="mt-2 p-2.5 rounded-xl bg-white border border-emerald-200 space-y-2">
                  <div className="text-[11px] text-slate-600">
                    Enter cash counted in drawer; Cash Expenses ({formatINR(totalCashExpenses)})
                    will be added automatically:
                  </div>
                  <div className="flex gap-1.5">
                    <input
                      type="number"
                      step="0.01"
                      value={drawerCashInput}
                      onChange={(e) => setDrawerCashInput(e.target.value)}
                      placeholder="Cash in Drawer"
                      className="flex-1 font-mono-num text-xs px-2.5 py-1.5 rounded-lg border border-slate-200"
                    />
                    <button
                      type="button"
                      onClick={applyDrawerCash}
                      className="px-2.5 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-semibold cursor-pointer"
                    >
                      Set
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Reconciliation Totals (Full Auto-Calculated Formula) */}
          <div className="rounded-2xl border border-slate-900 bg-[#0B192C] text-white p-4 flex flex-col justify-between space-y-2.5">
            <div className="space-y-1 text-xs">
              <div className="text-xs font-bold uppercase tracking-wider text-emerald-400 mb-1.5">
                Reconciliation Totals
              </div>

              {/* Sales Auto-Breakdown */}
              <div className="flex justify-between text-slate-400 text-[11px]">
                <span>MS + HSD Fuel</span>
                <span className="font-mono-num">
                  {formatINR(autoRecon.msTotal + autoRecon.hsdTotal)}
                </span>
              </div>
              <div className="flex justify-between text-slate-400 text-[11px]">
                <span>2T + Lubes + AdBlue</span>
                <span className="font-mono-num">
                  {formatINR(autoRecon.twoTOil + autoRecon.lubricants + autoRecon.adBlue)}
                </span>
              </div>
              <div className="pb-1.5 mb-1.5 border-b border-white/15 flex justify-between text-sm font-bold text-white">
                <span>Total Daily Sales</span>
                <span className="font-mono-num">{formatINR(autoRecon.totalSales)}</span>
              </div>

              {/* Auto-Fetched Deductions */}
              <div className="flex justify-between text-slate-300">
                <span>(−) Credit Bills</span>
                <span className="font-mono-num">{formatINR(autoRecon.creditBills)}</span>
              </div>
              <div className="flex justify-between text-slate-300">
                <span>(−) ALP</span>
                <span className="font-mono-num">{formatINR(autoRecon.alp)}</span>
              </div>
              <div className="flex justify-between text-slate-300">
                <span>(−) UFill</span>
                <span className="font-mono-num">{formatINR(autoRecon.ufill)}</span>
              </div>
              <div className="flex justify-between text-slate-300">
                <span>(−) Bank Entry</span>
                <span className="font-mono-num">{formatINR(autoRecon.bankEntry)}</span>
              </div>
              <div className="flex justify-between text-slate-300">
                <span>(−) PhonePe Calculator</span>
                <span className="font-mono-num">{formatINR(autoRecon.phonePeCalculator)}</span>
              </div>
              <div className="flex justify-between text-slate-300">
                <span>(−) Pine Labs POS</span>
                <span className="font-mono-num">{formatINR(autoRecon.pineLabsPos)}</span>
              </div>
              <div className="flex justify-between text-slate-300">
                <span>(−) Expenses</span>
                <span className="font-mono-num">{formatINR(autoRecon.expenses)}</span>
              </div>

              {/* Reconciliation Balance & Received Cash */}
              <div className="pt-1.5 mt-1.5 border-t border-white/15 flex justify-between text-xs font-extrabold text-emerald-400">
                <span>Reconciliation Balance</span>
                <span className="font-mono-num">{formatINR(autoRecon.reconciliationBalance)}</span>
              </div>
              <div className="flex justify-between text-xs font-bold text-sky-300">
                <span>Received Cash</span>
                <span className="font-mono-num">{formatINR(autoRecon.receivedCash)}</span>
              </div>
            </div>

            <div className="pt-2 border-t border-white/15 flex justify-between items-center text-sm font-extrabold">
              <span>
                {autoRecon.status === 'Matched'
                  ? 'Matched'
                  : autoRecon.status === 'Shortage'
                  ? 'Shortage'
                  : 'Excess'}
              </span>
              <span
                className={`font-mono-num ${
                  autoRecon.status === 'Matched'
                    ? 'text-emerald-400'
                    : autoRecon.status === 'Shortage'
                    ? 'text-rose-400'
                    : 'text-amber-300'
                }`}
              >
                {autoRecon.status === 'Matched'
                  ? '₹0.00'
                  : `${autoRecon.shortageExcess > 0 ? '+' : '−'}${formatINR(autoRecon.shortageAbs)}`}
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
