import React, { forwardRef, useCallback, useEffect, useImperativeHandle, useMemo, useRef, useState } from 'react';
import {
  Calculator,
  Save,
  RotateCcw,
  Printer,
  FileSpreadsheet,
  History,
  Pencil,
  Trash2,
  Fuel,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react';
import type {
  BunkSettings,
  CalculatedPhonePeSettlementCalc,
  PhonePeSettlementCalcEntry,
} from '@shared/types';
import { calculatePhonePeSettlementCalc } from '@shared/calculations';
import { api } from '@/lib/api';
import { formatDateDisplay, formatINR, shiftDate } from '@/lib/format';
import { exportPhonePeCalcExcel } from '@/lib/exports';

export interface PhonePeSettlementCalcHandle {
  saveIfDirty: () => Promise<boolean>;
}

interface PhonePeSettlementCalcModuleProps {
  date: string;
  settings: BunkSettings;
  onSelectDate?: (date: string) => void;
  onToast?: (msg: string, tone?: 'success' | 'error') => void;
  compact?: boolean;
}

export const PhonePeSettlementCalcModule = forwardRef<
  PhonePeSettlementCalcHandle,
  PhonePeSettlementCalcModuleProps
>(({
  date,
  settings,
  onSelectDate,
  onToast,
  compact = false,
}, ref) => {
  const [entry, setEntry] = useState<PhonePeSettlementCalcEntry>({
    date,
    phonePeSettlement: 0,
    upiYesterday: 0,
    cardYesterday: 0,
    upiToday: 0,
    cardToday: 0,
    remarks: '',
  });
  const [exists, setExists] = useState(false);
  const [carriedFromDate, setCarriedFromDate] = useState<string | null>(null);
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [loading, setLoading] = useState(false);
  const [history, setHistory] = useState<CalculatedPhonePeSettlementCalc[]>([]);

  const loadHistory = useCallback(() => {
    api
      .listPhonePeCalcHistory(60)
      .then((res) => setHistory(res.rows))
      .catch(() => {});
  }, []);

  const loadForDate = useCallback((targetDate: string) => {
    setLoading(true);
    api
      .getPhonePeCalc(targetDate)
      .then((res) => {
        setEntry({
          date: res.entry.date,
          phonePeSettlement: res.entry.phonePeSettlement,
          upiYesterday: res.entry.upiYesterday,
          cardYesterday: res.entry.cardYesterday,
          upiToday: res.entry.upiToday,
          cardToday: res.entry.cardToday,
          remarks: res.entry.remarks,
          updatedAt: res.entry.updatedAt,
        });
        setExists(res.exists);
        setCarriedFromDate(res.carriedFromDate ?? null);
        setDirty(false);
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    loadForDate(date);
    loadHistory();
  }, [date, loadForDate, loadHistory]);

  const calc = useMemo(() => calculatePhonePeSettlementCalc(entry), [entry]);

  const setNumField = (
    field: 'phonePeSettlement' | 'upiYesterday' | 'cardYesterday' | 'upiToday' | 'cardToday',
    raw: string
  ) => {
    const num = raw === '' ? 0 : parseFloat(raw);
    setEntry((prev) => ({
      ...prev,
      date,
      [field]: Number.isFinite(num) ? num : 0,
    }));
    setDirty(true);
  };

  const dirtyRef = useRef(dirty);
  dirtyRef.current = dirty;
  const entryRef = useRef(entry);
  entryRef.current = entry;

  const handleSave = useCallback(async () => {
    setSaving(true);
    try {
      const currentEntry = { ...entryRef.current, date };
      const res = await api.savePhonePeCalc(date, currentEntry);
      setEntry(res.entry);
      entryRef.current = res.entry;
      setExists(true);
      setDirty(false);
      dirtyRef.current = false;
      loadHistory();
      window.dispatchEvent(new CustomEvent('shridevi:recon-modules-changed'));
      onToast?.(`PhonePe Settlement saved for ${date}`);
      return true;
    } catch (err) {
      onToast?.(
        err instanceof Error ? err.message : 'Failed to save PhonePe Settlement',
        'error'
      );
      return false;
    } finally {
      setSaving(false);
    }
  }, [date, loadHistory, onToast]);

  useImperativeHandle(
    ref,
    () => ({
      saveIfDirty: async () => {
        if (!dirtyRef.current) return true;
        return handleSave();
      },
    }),
    [handleSave]
  );

  const handleReset = () => {
    setEntry({
      date,
      phonePeSettlement: 0,
      upiYesterday: 0,
      cardYesterday: 0,
      upiToday: 0,
      cardToday: 0,
      remarks: '',
    });
    setDirty(true);
  };

  const handleDelete = async (targetDate: string) => {
    if (!window.confirm(`Delete saved PhonePe Settlement entry for ${targetDate}?`)) return;
    try {
      await api.deletePhonePeCalc(targetDate);
      onToast?.(`Deleted PhonePe Settlement for ${targetDate}`);
      loadHistory();
      window.dispatchEvent(new CustomEvent('shridevi:recon-modules-changed'));
      if (targetDate === date) {
        loadForDate(date);
      }
    } catch {
      onToast?.('Failed to delete entry', 'error');
    }
  };

  const handleEditDate = (targetDate: string) => {
    if (onSelectDate) {
      onSelectDate(targetDate);
    } else {
      loadForDate(targetDate);
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <div className="space-y-6">
      {/* Main Accounting Calculator Card */}
      <div
        className="print-container bg-white rounded-2xl border border-slate-200/90 shadow-sm overflow-hidden"
        data-enter-scope="phonepe-calc"
      >
        {/* Header Bar */}
        <div className="bg-gradient-to-r from-[#0B192C] via-[#132948] to-[#1D1B52] text-white px-5 sm:px-6 py-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-emerald-500/20 text-emerald-300 flex items-center justify-center shrink-0">
              <Calculator className="w-5 h-5" />
            </div>
            <div>
              <div className="text-[10px] font-bold uppercase tracking-widest text-emerald-400">
                Digital Settlement · Section 1
              </div>
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="text-base sm:text-lg font-extrabold tracking-tight">
                  PHONEPE CALCULATOR
                </h2>
                {exists && !dirty && (
                  <span className="no-print inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 text-[11px] font-bold">
                    <CheckCircle2 className="w-3 h-3" /> Saved
                  </span>
                )}
                {!exists && carriedFromDate && (
                  <span className="no-print inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-sky-500/20 text-sky-200 text-[11px] font-bold">
                    Pump 1 &amp; 2 auto-carried from {carriedFromDate}
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-300">
                {settings.bunkName} · {formatDateDisplay(date)}
              </p>
            </div>
          </div>

          {/* Action Buttons */}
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
              data-enter-submit="true"
              onClick={handleSave}
              disabled={saving}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-600 text-white text-xs sm:text-sm font-bold shadow-sm transition cursor-pointer disabled:opacity-60"
            >
              <Save className="w-4 h-4" />
              {saving ? 'Saving...' : dirty ? 'Save Entry' : 'Save'}
            </button>
            <button
              type="button"
              onClick={handleReset}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs font-semibold border border-white/15 transition cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Reset
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs font-semibold border border-white/15 transition cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" />
              Print
            </button>
            <button
              type="button"
              onClick={() => exportPhonePeCalcExcel(calc, history, settings)}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-emerald-300 text-xs font-semibold border border-white/15 transition cursor-pointer"
            >
              <FileSpreadsheet className="w-3.5 h-3.5" />
              Excel
            </button>
          </div>
        </div>

        {/* Print-only Letterhead Sub-bar */}
        <div className="print-only px-6 py-3 border-b border-slate-300 flex items-center justify-between text-xs">
          <div className="flex items-center gap-2 font-bold">
            <Fuel className="w-4 h-4" />
            <span>
              {settings.bunkName} — {settings.address}
            </span>
          </div>
          <span>PhonePe Settlement Statement · Date: {date}</span>
        </div>

        {/* Calculator Body: Top Row + Side-by-Side Two Columns */}
        {loading ? (
          <div className="p-10 text-center text-sm text-slate-400">
            Loading PhonePe Settlement entry for {date}...
          </div>
        ) : (
          <div className="p-5 sm:p-6 space-y-5">
            {/* TOP ROW: PHONEPE SETTLEMENT spanning across both columns */}
            <div className="rounded-2xl border-2 border-slate-200 bg-slate-50/90 px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <div className="text-xs font-bold uppercase tracking-widest text-emerald-700">
                  Top Entry · Settlement Credit
                </div>
                <div className="text-lg sm:text-xl font-extrabold tracking-wide text-slate-900 mt-0.5">
                  PHONEPE SETTLEMENT
                </div>
                <div className="text-xs text-slate-500">
                  Total PhonePe settlement amount received
                </div>
              </div>

              <div className="relative sm:w-80">
                <span className="absolute left-4 top-1/2 -translate-y-1/2 text-xl font-extrabold text-slate-400 pointer-events-none">
                  ₹
                </span>
                <input
                  type="number"
                  step="0.01"
                  value={entry.phonePeSettlement === 0 ? '' : entry.phonePeSettlement}
                  placeholder="Enter Amount"
                  onChange={(e) => setNumField('phonePeSettlement', e.target.value)}
                  className="no-print w-full pl-10 pr-4 py-3 text-right text-2xl sm:text-3xl font-extrabold font-mono-num text-slate-900 rounded-xl border-2 border-slate-300 bg-white focus:border-emerald-600 focus:ring-2 focus:ring-emerald-500/20 focus:outline-none"
                />
                <div className="print-only text-right text-2xl font-extrabold font-mono-num">
                  {formatINR(entry.phonePeSettlement)}
                </div>
              </div>
            </div>

            {/* Divider */}
            <div className="border-t-2 border-dashed border-slate-200" />

            {/* TWO-COLUMN ACCOUNTING LAYOUT (Side by side on desktop, stacked on mobile) */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6 items-stretch">
              {/* LEFT COLUMN – YESTERDAY / BALANCE */}
              <div className="rounded-2xl border border-slate-200 bg-slate-50/50 p-4 sm:p-5 flex flex-col justify-between gap-4">
                <div className="space-y-4">
                  <div className="flex items-center justify-between border-b border-slate-200 pb-2.5">
                    <div>
                      <h3 className="text-xs font-extrabold uppercase tracking-widest text-slate-700">
                        Yesterday / Balance
                      </h3>
                      <p className="text-[11px] text-slate-500">
                        Deducted from PhonePe Settlement
                      </p>
                    </div>
                    <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-rose-50 text-rose-700 border border-rose-200">
                      LEFT
                    </span>
                  </div>

                  {/* PUMP 1 (Yesterday) */}
                  <ColumnInputField
                    label="PUMP 1"
                    sign="−"
                    value={entry.upiYesterday}
                    onChange={(v) => setNumField('upiYesterday', v)}
                  />

                  {/* PUMP 2 (Yesterday) */}
                  <ColumnInputField
                    label="PUMP 2"
                    sign="−"
                    value={entry.cardYesterday}
                    onChange={(v) => setNumField('cardYesterday', v)}
                  />
                </div>

                {/* BALANCE (Bottom of LEFT Column) */}
                <div
                  className={`rounded-2xl border-2 px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2 mt-2 ${
                    calc.balance < -0.009
                      ? 'bg-rose-50 border-rose-300 text-rose-900'
                      : calc.balance > 0.009
                      ? 'bg-amber-50 border-amber-300 text-amber-950'
                      : 'bg-emerald-50 border-emerald-300 text-emerald-950'
                  }`}
                >
                  <div>
                    <div className="text-xs font-bold uppercase tracking-wider opacity-75">
                      Auto Calculated
                    </div>
                    <div className="text-base sm:text-lg font-extrabold tracking-wide uppercase">
                      BALANCE
                    </div>
                    <div className="text-[11px] opacity-75">
                      Settlement − Pump 1 − Pump 2
                    </div>
                  </div>
                  <div className="text-2xl sm:text-3xl font-extrabold font-mono-num tracking-tight">
                    {formatINR(calc.balance)}
                  </div>
                </div>
              </div>

              {/* RIGHT COLUMN – TODAY / TOTAL BALANCE */}
              <div className="rounded-2xl border border-emerald-200/90 bg-emerald-50/20 p-4 sm:p-5 flex flex-col justify-between gap-4">
                <div className="space-y-4">
                  <div className="flex items-center justify-between border-b border-emerald-200/80 pb-2.5">
                    <div>
                      <h3 className="text-xs font-extrabold uppercase tracking-widest text-emerald-900">
                        Today / Total Balance
                      </h3>
                      <p className="text-[11px] text-slate-500">Added to Balance</p>
                    </div>
                    <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-200">
                      RIGHT
                    </span>
                  </div>

                  {/* PUMP 1 (Today) */}
                  <ColumnInputField
                    label="PUMP 1"
                    sign="+"
                    value={entry.upiToday}
                    onChange={(v) => setNumField('upiToday', v)}
                  />

                  {/* PUMP 2 (Today) */}
                  <ColumnInputField
                    label="PUMP 2"
                    sign="+"
                    value={entry.cardToday}
                    onChange={(v) => setNumField('cardToday', v)}
                  />
                </div>

                {/* TOTAL BALANCE (Bottom of RIGHT Column) */}
                <div className="rounded-2xl bg-[#0B192C] text-white px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2 mt-2 shadow-lg shadow-slate-900/15">
                  <div>
                    <div className="text-xs font-bold uppercase tracking-wider text-emerald-400">
                      Final Auto Calculated
                    </div>
                    <div className="text-base sm:text-lg font-extrabold tracking-wide uppercase">
                      TOTAL BALANCE
                    </div>
                    <div className="text-[11px] text-slate-300">
                      Balance + Pump 1 + Pump 2
                    </div>
                  </div>
                  <div className="text-2xl sm:text-3xl font-extrabold font-mono-num text-emerald-400 tracking-tight">
                    {formatINR(calc.totalBalance)}
                  </div>
                </div>
              </div>
            </div>

            {/* Optional Remarks */}
            <div className="pt-1">
              <input
                type="text"
                value={entry.remarks}
                onChange={(e) => {
                  setEntry((prev) => ({ ...prev, remarks: e.target.value }));
                  setDirty(true);
                }}
                placeholder="Optional remarks / UTR reference note..."
                className="no-print w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm focus:border-emerald-600 focus:outline-none"
              />
              {entry.remarks && (
                <div className="print-only text-xs text-slate-700 mt-2">
                  <strong>Remarks:</strong> {entry.remarks}
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Date-wise History Table */}
      {!compact && (
        <div className="no-print bg-white rounded-2xl border border-slate-200/80 shadow-2xs overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-100 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <History className="w-4 h-4 text-emerald-600" />
              <div>
                <h3 className="text-sm font-bold text-slate-900">
                  PhonePe Settlement Date-wise History
                </h3>
                <p className="text-xs text-slate-500">
                  Click edit on any saved entry to load it in the calculator
                </p>
              </div>
            </div>
            <span className="text-xs font-semibold text-slate-500">
              {history.length} saved {history.length === 1 ? 'day' : 'days'}
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-xs sm:text-sm">
              <thead>
                <tr className="bg-slate-50 text-slate-500 text-xs uppercase tracking-wider border-b border-slate-200">
                  <th className="py-3 px-4 text-left">Date</th>
                  <th className="py-3 px-3 text-right">PhonePe Sett.</th>
                  <th className="py-3 px-3 text-right">Pump 1 (Yest.)</th>
                  <th className="py-3 px-3 text-right">Pump 2 (Yest.)</th>
                  <th className="py-3 px-3 text-right">Balance</th>
                  <th className="py-3 px-3 text-right">Pump 1 (Today)</th>
                  <th className="py-3 px-3 text-right">Pump 2 (Today)</th>
                  <th className="py-3 px-4 text-right">Total Balance</th>
                  <th className="py-3 px-3 text-center">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 font-mono-num">
                {history.length === 0 ? (
                  <tr>
                    <td colSpan={9} className="py-8 text-center font-sans text-slate-400">
                      No saved PhonePe Settlement entries yet. Enter amounts above and click{' '}
                      <strong>Save Entry</strong>.
                    </td>
                  </tr>
                ) : (
                  history.map((row) => {
                    const isActive = row.date === date;
                    return (
                      <tr
                        key={row.date}
                        className={`transition ${
                          isActive ? 'bg-emerald-50/70 font-semibold' : 'hover:bg-slate-50'
                        }`}
                      >
                        <td className="py-2.5 px-4 font-sans font-bold text-slate-800 whitespace-nowrap">
                          {row.date}
                        </td>
                        <td className="py-2.5 px-3 text-right">
                          {formatINR(row.phonePeSettlement)}
                        </td>
                        <td className="py-2.5 px-3 text-right text-slate-600">
                          {formatINR(row.upiYesterday)}
                        </td>
                        <td className="py-2.5 px-3 text-right text-slate-600">
                          {formatINR(row.cardYesterday)}
                        </td>
                        <td
                          className={`py-2.5 px-3 text-right font-bold ${
                            row.balance < -0.009
                              ? 'text-rose-600'
                              : row.balance > 0.009
                              ? 'text-amber-700'
                              : 'text-emerald-700'
                          }`}
                        >
                          {formatINR(row.balance)}
                        </td>
                        <td className="py-2.5 px-3 text-right">{formatINR(row.upiToday)}</td>
                        <td className="py-2.5 px-3 text-right">{formatINR(row.cardToday)}</td>
                        <td className="py-2.5 px-4 text-right font-extrabold text-[#0B192C]">
                          {formatINR(row.totalBalance)}
                        </td>
                        <td className="py-2.5 px-3 text-center">
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => handleEditDate(row.date)}
                              title="Edit saved entry"
                              className="p-1.5 rounded-lg text-emerald-700 hover:bg-emerald-50 cursor-pointer"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDelete(row.date)}
                              title="Delete entry"
                              className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 cursor-pointer"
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
      )}
    </div>
  );
});

PhonePeSettlementCalcModule.displayName = 'PhonePeSettlementCalcModule';

const ColumnInputField: React.FC<{
  label: string;
  sign: '+' | '−';
  value: number;
  onChange: (val: string) => void;
}> = ({ label, sign, value, onChange }) => (
  <div className="rounded-xl border border-slate-200 bg-white px-4 py-3.5 flex flex-col xl:flex-row xl:items-center justify-between gap-2.5 shadow-2xs">
    <div className="flex items-center gap-2.5 min-w-0">
      <span
        className={`w-7 h-7 rounded-lg flex items-center justify-center font-bold text-sm shrink-0 ${
          sign === '+' ? 'bg-emerald-100 text-emerald-700' : 'bg-rose-100 text-rose-700'
        }`}
      >
        {sign}
      </span>
      <span className="text-sm sm:text-base font-extrabold tracking-wide text-slate-900 truncate">
        {label}
      </span>
    </div>

    <div className="relative xl:w-52 shrink-0">
      <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-lg font-bold text-slate-400 pointer-events-none">
        ₹
      </span>
      <input
        type="number"
        step="0.01"
        value={value === 0 ? '' : value}
        placeholder="0.00"
        onChange={(e) => onChange(e.target.value)}
        className="no-print w-full pl-9 pr-3.5 py-2.5 text-right text-xl sm:text-2xl font-extrabold font-mono-num text-slate-900 rounded-xl border border-slate-300 bg-white focus:border-emerald-600 focus:ring-2 focus:ring-emerald-500/20 focus:outline-none"
      />
      <div className="print-only text-right text-xl font-extrabold font-mono-num">
        {formatINR(value)}
      </div>
    </div>
  </div>
);
