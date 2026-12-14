import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BookOpenCheck,
  ChevronLeft,
  ChevronRight,
  Save,
  FileText,
  FileSpreadsheet,
  Lock,
  Unlock,
  History,
  Calendar,
  Search,
  AlertCircle,
  CheckCircle2,
  X,
  Download,
} from 'lucide-react';
import type {
  BpclDsrAuditLog,
  BpclDsrMonthHistoryRow,
  BpclDsrRow,
  BunkSettings,
} from '@shared/types';
import { api } from '@/lib/api';
import { formatDateDDMMYYYY } from '@/lib/format';
import { exportBpclDsrExcel, exportBpclDsrPDF } from '@/lib/exports';

interface BpclDsrModuleProps {
  date: string;
  product?: 'EBMS' | 'HSD';
  settings: BunkSettings;
  onToast?: (msg: string, tone?: 'success' | 'error') => void;
}

const MONTH_NAMES = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

type EditableColKey =
  | 'openingStock'
  | 'receipts'
  | 'tank1Dip'
  | 'tank1Stock'
  | 'tank2Dip'
  | 'tank2Stock'
  | 'tank3Dip'
  | 'tank3Stock'
  | 'pump1Opening'
  | 'pump1Sales'
  | 'pump2Opening'
  | 'pump2Sales'
  | 'pump3Opening'
  | 'pump3Sales'
  | 'pump4Opening'
  | 'pump4Sales'
  | 'pump5Opening'
  | 'pump5Sales'
  | 'pumpTesting'
  | 'waterDip'
  | 'remarks';

const EDITABLE_COL_ORDER: EditableColKey[] = [
  'openingStock',
  'receipts',
  'tank1Dip',
  'tank1Stock',
  'tank2Dip',
  'tank2Stock',
  'tank3Dip',
  'tank3Stock',
  'pump1Opening',
  'pump1Sales',
  'pump2Opening',
  'pump2Sales',
  'pump3Opening',
  'pump3Sales',
  'pump4Opening',
  'pump4Sales',
  'pump5Opening',
  'pump5Sales',
  'pumpTesting',
  'waterDip',
  'remarks',
];

function r2(n: number): number {
  if (!Number.isFinite(n)) return 0;
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

function toWholeNumber(n: number): number {
  if (!Number.isFinite(n)) return 0;
  const rounded = Math.round(n);
  return Object.is(rounded, -0) ? 0 : rounded;
}

function fmtNum(n: number, showZero = false): string {
  if (!Number.isFinite(n)) return '';
  const whole = toWholeNumber(n);
  if (!showZero && whole === 0) return '';
  return whole.toLocaleString('en-IN', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  });
}

function fmtInputInt(n: number): string {
  if (!Number.isFinite(n)) return '';
  const whole = toWholeNumber(n);
  return whole === 0 ? '' : String(whole);
}

function recalcMonthChain(
  rawRows: BpclDsrRow[],
  prevMonthClosing: number | null
): BpclDsrRow[] {
  let carry: number | null = prevMonthClosing;
  return rawRows.map((row, idx) => {
    const opening =
      row.openingStockOverride || (idx === 0 && carry === null)
        ? r2(Number(row.openingStock) || 0)
        : r2(carry ?? 0);
    const receipts = r2(Math.max(0, Number(row.receipts) || 0));
    // 1. Col 4 (Total) = Col 2 + Col 3
    const totalStock = r2(opening + receipts);

    const pump1Sales = r2(Math.max(0, Number(row.pump1Sales) || 0));
    const pump2Sales = r2(Math.max(0, Number(row.pump2Sales) || 0));
    const pump3Sales = r2(Math.max(0, Number(row.pump3Sales) || 0));
    const pump4Sales = r2(Math.max(0, Number(row.pump4Sales) || 0));
    const pump5Sales = r2(Math.max(0, Number(row.pump5Sales) || 0));

    // 6. Col 25 (Total Meter Sales) = Pump I..IV Sales
    const totalMeterSales = r2(pump1Sales + pump2Sales + pump3Sales + pump4Sales);
    const pumpTesting = r2(Math.max(0, Number(row.pumpTesting) || 0));

    // 2. Col 5 (Actual Sales) = Col 25 (Total Meter Sales)
    const actualSales = totalMeterSales;

    // 3. Col 6 (Closing Stock) = Col 4 - Col 5
    const closingStock = r2(totalStock - actualSales);

    const tank1Stock = r2(Math.max(0, Number(row.tank1Stock) || 0));
    const tank2Stock = r2(Math.max(0, Number(row.tank2Stock) || 0));
    const tank3Stock = r2(Math.max(0, Number(row.tank3Stock) || 0));
    // 5. Col 14 (Total Dip Stock) = Col 9 + Col 11 + Col 13
    const totalDipStock = r2(tank1Stock + tank2Stock + tank3Stock);
    // 4. Col 7 (Variation) = Col 14 (Dip Stock / Col 9) - Col 6 (Closing Stock)
    const variation = r2(totalDipStock - closingStock);

    carry = closingStock;

    return {
      ...row,
      openingStock: opening,
      receipts,
      totalStock,
      actualSales,
      closingStock,
      variation,
      tank1Stock,
      tank2Stock,
      tank3Stock,
      totalDipStock,
      pump1Sales,
      pump2Sales,
      pump3Sales,
      pump4Sales,
      pump5Sales,
      totalMeterSales,
      pumpTesting,
    };
  });
}

export const BpclDsrModule: React.FC<BpclDsrModuleProps> = ({
  date,
  product = 'EBMS',
  settings,
  onToast,
}) => {
  const PRODUCT = product;
  const initialYear = Number(date.slice(0, 4)) || new Date().getFullYear();
  const initialMonth = Number(date.slice(5, 7)) || new Date().getMonth() + 1;

  const [year, setYear] = useState<number>(initialYear);
  const [month, setMonth] = useState<number>(initialMonth);
  const [rows, setRows] = useState<BpclDsrRow[]>([]);
  const [prevMonthClosing, setPrevMonthClosing] = useState<number | null>(null);
  const [prevMonthLastDate, setPrevMonthLastDate] = useState<string | null>(null);
  const [monthsHistory, setMonthsHistory] = useState<BpclDsrMonthHistoryRow[]>([]);
  const [auditLogs, setAuditLogs] = useState<BpclDsrAuditLog[]>([]);
  const [dirtyDates, setDirtyDates] = useState<Set<string>>(new Set());
  const dirtyDatesRef = useRef<Set<string>>(dirtyDates);
  dirtyDatesRef.current = dirtyDates;
  const rowsRef = useRef<BpclDsrRow[]>(rows);
  rowsRef.current = rows;
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);

  // Utility panels & filters
  const [dateSearch, setDateSearch] = useState('');
  const [showHistoryPanel, setShowHistoryPanel] = useState(false);
  const [showAuditPanel, setShowAuditPanel] = useState(false);
  const [showReportsMenu, setShowReportsMenu] = useState(false);
  const [day1PromptInput, setDay1PromptInput] = useState('');

  // Cell ref registry for spreadsheet keyboard navigation: key = `${rowIdx}:${colKey}`
  const cellRefs = useRef<Map<string, HTMLInputElement>>(new Map());

  const ym = `${year}-${String(month).padStart(2, '0')}`;
  const periodLabel = `${MONTH_NAMES[month - 1]} ${year}`;

  const loadMonth = useCallback(
    (targetYear: number, targetMonth: number) => {
      setLoading(true);
      api
        .getBpclDsrMonth(targetYear, targetMonth, PRODUCT)
        .then((res) => {
          setPrevMonthClosing(res.prevMonthClosingStock);
          setPrevMonthLastDate(res.prevMonthLastDate);
          setRows(recalcMonthChain(res.rows, res.prevMonthClosingStock));
          setMonthsHistory(res.monthsHistory);
          setAuditLogs(res.auditLogs);
          setDirtyDates(new Set());
        })
        .catch(() => onToast?.('Failed to load BPCL Daily Stock Register', 'error'))
        .finally(() => setLoading(false));
    },
    [PRODUCT, onToast]
  );

  useEffect(() => {
    loadMonth(year, month);
  }, [year, month, loadMonth]);

  // Keep DSR month synchronized when the global selected date changes
  useEffect(() => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return;
    const targetYear = Number(date.slice(0, 4));
    const targetMonth = Number(date.slice(5, 7));
    if (targetYear && targetMonth && (targetYear !== year || targetMonth !== month)) {
      setYear(targetYear);
      setMonth(targetMonth);
    }
  }, [date]);

  // Warn before closing/refreshing tab if DSR has unsaved changes
  useEffect(() => {
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      if (dirtyDatesRef.current.size === 0) return;
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => window.removeEventListener('beforeunload', onBeforeUnload);
  }, []);

  // Auto-refresh DSR when Daily Entry saves sales/receipts (preserve unsaved DSR edits if any)
  useEffect(() => {
    const refresh = () => {
      if (dirtyDatesRef.current.size > 0) return;
      loadMonth(year, month);
    };
    window.addEventListener('shridevi:recon-modules-changed', refresh);
    return () => window.removeEventListener('shridevi:recon-modules-changed', refresh);
  }, [year, month, loadMonth]);

  const handlePrevMonth = () => {
    if (dirtyDates.size > 0 && !window.confirm('You have unsaved DSR changes. Switch month anyway?')) {
      return;
    }
    if (month === 1) {
      setYear((y) => y - 1);
      setMonth(12);
    } else {
      setMonth((m) => m - 1);
    }
  };

  const handleNextMonth = () => {
    if (dirtyDates.size > 0 && !window.confirm('You have unsaved DSR changes. Switch month anyway?')) {
      return;
    }
    if (month === 12) {
      setYear((y) => y + 1);
      setMonth(1);
    } else {
      setMonth((m) => m + 1);
    }
  };

  const updateCell = (rowIdx: number, field: EditableColKey, rawVal: string) => {
    setRows((prev) => {
      const next = prev.map((r, i) => {
        if (i !== rowIdx) return r;
        if (field === 'remarks') {
          return { ...r, remarks: rawVal };
        }
        const num = rawVal === '' ? 0 : Math.round(parseFloat(rawVal));
        return { ...r, [field]: Number.isFinite(num) ? num : 0 };
      });
      return recalcMonthChain(next, prevMonthClosing);
    });
    const targetDate = rows[rowIdx]?.date;
    if (targetDate) {
      setDirtyDates((prev) => {
        const s = new Set(prev);
        s.add(targetDate);
        // Any subsequent saved days whose Opening Stock cascades from this day are also marked dirty
        for (let i = rowIdx + 1; i < rows.length; i++) {
          if (rows[i].exists && !rows[i].openingStockOverride) {
            s.add(rows[i].date);
          }
        }
        return s;
      });
    }
  };

  const handleToggleOpeningOverride = (rowIdx: number) => {
    const row = rows[rowIdx];
    if (!row) return;
    if (row.openingStockOverride) {
      if (!window.confirm(`Revert ${row.date} Opening Stock back to automatic carry-forward?`)) {
        return;
      }
      setRows((prev) =>
        recalcMonthChain(
          prev.map((r, i) =>
            i === rowIdx
              ? { ...r, openingStockOverride: false, openingStockOverrideReason: '' }
              : r
          ),
          prevMonthClosing
        )
      );
      setDirtyDates((prev) => new Set(prev).add(row.date));
      return;
    }

    const reason = window.prompt(
      `Authorized Manual Opening Stock Correction for ${row.date}.\nEnter audit reason (required):`,
      row.openingStockOverrideReason || 'Physical dip reconciliation'
    );
    if (reason === null) return;
    const trimmed = reason.trim() || 'Authorized manual correction';
    setRows((prev) =>
      recalcMonthChain(
        prev.map((r, i) =>
          i === rowIdx
            ? { ...r, openingStockOverride: true, openingStockOverrideReason: trimmed }
            : r
        ),
        prevMonthClosing
      )
    );
    setDirtyDates((prev) => new Set(prev).add(row.date));
    window.setTimeout(() => {
      cellRefs.current.get(`${rowIdx}:openingStock`)?.focus();
    }, 30);
  };

  const handleApplyDay1Opening = (e: React.FormEvent) => {
    e.preventDefault();
    const val = Math.round(parseFloat(day1PromptInput));
    if (!Number.isFinite(val) || val < 0) return;
    setRows((prev) =>
      recalcMonthChain(
        prev.map((r, i) =>
          i === 0
            ? {
                ...r,
                openingStock: val,
                openingStockOverride: true,
                openingStockOverrideReason: 'Initial opening stock (no previous month record)',
              }
            : r
        ),
        prevMonthClosing
      )
    );
    if (rows[0]) {
      setDirtyDates((prev) => new Set(prev).add(rows[0].date));
    }
    setDay1PromptInput('');
    onToast?.(`Day 1 Opening Stock set to ${fmtNum(val, true)} L — press Save DSR to store`);
  };

  const handleSave = useCallback(async () => {
    const dirtySet = dirtyDatesRef.current;
    const currentRows = rowsRef.current;
    const toSave = currentRows.filter((r) => dirtySet.has(r.date));
    if (toSave.length === 0) {
      onToast?.('All BPCL DSR entries are already saved');
      return;
    }
    setSaving(true);
    try {
      const res = await api.saveBpclDsrRows({
        year,
        month,
        product: PRODUCT,
        rows: toSave,
      });
      setPrevMonthClosing(res.monthData.prevMonthClosingStock);
      setPrevMonthLastDate(res.monthData.prevMonthLastDate);
      setRows(recalcMonthChain(res.monthData.rows, res.monthData.prevMonthClosingStock));
      setMonthsHistory(res.monthData.monthsHistory);
      setAuditLogs(res.monthData.auditLogs);
      setDirtyDates(new Set());
      window.dispatchEvent(new CustomEvent('shridevi:recon-modules-changed'));
      onToast?.(`Saved ${res.savedCount} DSR ${res.savedCount === 1 ? 'day' : 'days'} (${periodLabel})`);
    } catch (err) {
      onToast?.(err instanceof Error ? err.message : 'Failed to save BPCL DSR', 'error');
    } finally {
      setSaving(false);
    }
  }, [year, month, PRODUCT, periodLabel, onToast]);

  // Ctrl+S / Cmd+S shortcut
  useEffect(() => {
    const onGlobalKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
        e.preventDefault();
        void handleSave();
      }
    };
    window.addEventListener('keydown', onGlobalKey);
    return () => window.removeEventListener('keydown', onGlobalKey);
  }, [handleSave]);

  const visibleRowIndices = useMemo(() => {
    const q = dateSearch.trim().toLowerCase();
    return rows
      .map((r, idx) => ({ r, idx }))
      .filter(({ r }) => {
        if (!q) return true;
        return r.date.toLowerCase().includes(q) || r.remarks.toLowerCase().includes(q);
      })
      .map((x) => x.idx);
  }, [rows, dateSearch]);

  // Monthly transaction totals ONLY (never sum opening/closing stock or readings)
  const monthlyTotals = useMemo(() => {
    const sum = (fn: (r: BpclDsrRow) => number) =>
      r2(rows.reduce((s, r) => s + (Number(fn(r)) || 0), 0));
    return {
      receipts: sum((r) => r.receipts),
      actualSales: sum((r) => r.actualSales),
      variation: sum((r) => r.variation),
      pump1Sales: sum((r) => r.pump1Sales),
      pump2Sales: sum((r) => r.pump2Sales),
      pump3Sales: sum((r) => r.pump3Sales),
      pump4Sales: sum((r) => r.pump4Sales),
      pump5Sales: sum((r) => r.pump5Sales),
      totalMeterSales: sum((r) => r.totalMeterSales),
      pumpTesting: sum((r) => r.pumpTesting),
    };
  }, [rows]);

  // Spreadsheet keyboard navigation (Enter, ArrowLeft/Right/Up/Down)
  const focusCell = (rowIdx: number, colKey: EditableColKey) => {
    const el = cellRefs.current.get(`${rowIdx}:${colKey}`);
    if (el && !el.disabled) {
      el.focus();
      try {
        el.select();
      } catch {
        // ignore
      }
      return true;
    }
    return false;
  };

  const handleCellKeyDown = (
    e: React.KeyboardEvent<HTMLInputElement>,
    rowIdx: number,
    colKey: EditableColKey
  ) => {
    const colIdx = EDITABLE_COL_ORDER.indexOf(colKey);
    if (colIdx === -1) return;

    if (e.key === 'Enter') {
      e.preventDefault();
      // Move left-to-right; after last column, jump to next visible day's first editable cell
      for (let c = colIdx + 1; c < EDITABLE_COL_ORDER.length; c++) {
        if (focusCell(rowIdx, EDITABLE_COL_ORDER[c])) return;
      }
      const visPos = visibleRowIndices.indexOf(rowIdx);
      if (visPos >= 0 && visPos < visibleRowIndices.length - 1) {
        const nextRowIdx = visibleRowIndices[visPos + 1];
        for (let c = 0; c < EDITABLE_COL_ORDER.length; c++) {
          if (focusCell(nextRowIdx, EDITABLE_COL_ORDER[c])) return;
        }
      }
      return;
    }

    if (e.key === 'ArrowRight') {
      const el = e.currentTarget;
      if (el.type === 'text' && el.selectionStart !== null && el.selectionStart < el.value.length) {
        return;
      }
      e.preventDefault();
      for (let c = colIdx + 1; c < EDITABLE_COL_ORDER.length; c++) {
        if (focusCell(rowIdx, EDITABLE_COL_ORDER[c])) return;
      }
      return;
    }

    if (e.key === 'ArrowLeft') {
      const el = e.currentTarget;
      if (el.type === 'text' && el.selectionStart !== null && el.selectionStart > 0) {
        return;
      }
      e.preventDefault();
      for (let c = colIdx - 1; c >= 0; c--) {
        if (focusCell(rowIdx, EDITABLE_COL_ORDER[c])) return;
      }
      return;
    }

    if (e.key === 'ArrowDown') {
      e.preventDefault();
      const visPos = visibleRowIndices.indexOf(rowIdx);
      if (visPos >= 0 && visPos < visibleRowIndices.length - 1) {
        focusCell(visibleRowIndices[visPos + 1], colKey);
      }
      return;
    }

    if (e.key === 'ArrowUp') {
      e.preventDefault();
      const visPos = visibleRowIndices.indexOf(rowIdx);
      if (visPos > 0) {
        focusCell(visibleRowIndices[visPos - 1], colKey);
      }
    }
  };

  // Report export handlers
  const handleExportMonthlyPDF = () => {
    exportBpclDsrPDF(rows, settings, {
      title: `Monthly DSR (${periodLabel})`,
      periodLabel,
      product: PRODUCT,
      fileName: `BPCL-DSR-${PRODUCT}-${ym}.pdf`,
    });
    setShowReportsMenu(false);
    onToast?.(`Exported Monthly DSR PDF (${periodLabel})`);
  };

  const handleExportMonthlyExcel = () => {
    exportBpclDsrExcel(rows, settings, {
      title: `Monthly DSR (${periodLabel})`,
      periodLabel,
      product: PRODUCT,
      fileName: `BPCL-DSR-${PRODUCT}-${ym}.xlsx`,
      monthsHistory,
    });
    setShowReportsMenu(false);
    onToast?.(`Exported Monthly DSR Excel (${periodLabel})`);
  };

  const handleExportDailyPDF = (row: BpclDsrRow) => {
    exportBpclDsrPDF([row], settings, {
      title: `Daily DSR (${row.date})`,
      periodLabel: row.date,
      product: PRODUCT,
      fileName: `BPCL-DSR-${PRODUCT}-${row.date}.pdf`,
      includeTotals: false,
    });
    onToast?.(`Exported Daily DSR PDF (${row.date})`);
  };

  const handleExportYearlyExcel = async () => {
    setShowReportsMenu(false);
    try {
      const res = await api.listBpclDsrRange({ product: PRODUCT, year });
      if (res.rows.length === 0) {
        onToast?.(`No saved DSR entries found for ${year}`, 'error');
        return;
      }
      exportBpclDsrExcel(res.rows, settings, {
        title: `Yearly DSR Register (${year})`,
        periodLabel: `Year ${year}`,
        product: PRODUCT,
        fileName: `BPCL-DSR-${PRODUCT}-YEAR-${year}.xlsx`,
        monthsHistory: res.monthsHistory.filter((m) => m.month.startsWith(`${year}-`)),
      });
      onToast?.(`Exported Yearly DSR Excel (${year})`);
    } catch {
      onToast?.('Failed to export Yearly DSR Excel', 'error');
    }
  };

  const handleExportCompleteRegisterPDF = async () => {
    setShowReportsMenu(false);
    try {
      const res = await api.listBpclDsrRange({ product: PRODUCT });
      if (res.rows.length === 0) {
        onToast?.('No saved DSR entries found yet', 'error');
        return;
      }
      exportBpclDsrPDF(res.rows, settings, {
        title: 'Complete DSR Register (All Saved Dates)',
        periodLabel: `${res.rows[0].date} to ${res.rows[res.rows.length - 1].date}`,
        product: PRODUCT,
        fileName: `BPCL-DSR-${PRODUCT}-COMPLETE-REGISTER.pdf`,
      });
      onToast?.(`Exported Complete DSR Register PDF (${res.rows.length} days)`);
    } catch {
      onToast?.('Failed to export Complete DSR Register PDF', 'error');
    }
  };

  const needsInitialOpening =
    !loading &&
    prevMonthClosing === null &&
    rows.length > 0 &&
    !rows[0].exists &&
    rows[0].openingStock === 0;

  const yearOptions = Array.from({ length: 11 }, (_, i) => initialYear - 5 + i);

  const registerCell = (rowIdx: number, colKey: EditableColKey) => (el: HTMLInputElement | null) => {
    const k = `${rowIdx}:${colKey}`;
    if (el) cellRefs.current.set(k, el);
    else cellRefs.current.delete(k);
  };

  const numInputClass =
    'w-full h-7 px-1.5 text-right font-mono-num text-[11px] bg-transparent hover:bg-sky-50/70 focus:bg-white focus:outline-none focus:ring-1 focus:ring-emerald-600 rounded-xs';

  return (
    <div className="space-y-3" data-enter-ignore="true">
      {/* Compact BPCL Register Header Bar */}
      <div className="bg-white rounded-xl border border-slate-300 shadow-xs overflow-visible">
        <div className="px-4 py-3 bg-[#0B192C] text-white rounded-t-xl flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-lg bg-amber-400/20 text-amber-300 flex items-center justify-center shrink-0">
              <BookOpenCheck className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-[10px] font-extrabold uppercase tracking-widest px-2 py-0.5 rounded bg-amber-400 text-[#0B192C]">
                  BPCL · {PRODUCT}
                </span>
                <h2 className="text-sm sm:text-base font-extrabold tracking-tight">
                  {settings.bunkName.toUpperCase()} — DAILY STOCK REGISTER
                </h2>
              </div>
              <p className="text-[11px] text-slate-300">
                28-Column Digital BPCL DSR Sheet · Enter/Arrows navigate cells · Ctrl+S saves
              </p>
            </div>
          </div>

          {/* Month / Year Controls & Primary Actions */}
          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex items-center bg-white/10 rounded-lg border border-white/15 p-0.5">
              <button
                type="button"
                onClick={handlePrevMonth}
                title="Previous Month"
                className="p-1.5 rounded hover:bg-white/15 text-white cursor-pointer"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <select
                value={month}
                onChange={(e) => setMonth(Number(e.target.value))}
                className="bg-transparent text-white text-xs font-bold px-2 py-1 focus:outline-none cursor-pointer"
              >
                {MONTH_NAMES.map((name, idx) => (
                  <option key={name} value={idx + 1} className="text-slate-900">
                    {name}
                  </option>
                ))}
              </select>
              <select
                value={year}
                onChange={(e) => setYear(Number(e.target.value))}
                className="bg-transparent text-white text-xs font-bold px-1.5 py-1 focus:outline-none cursor-pointer"
              >
                {yearOptions.map((y) => (
                  <option key={y} value={y} className="text-slate-900">
                    {y}
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={handleNextMonth}
                title="Next Month"
                className="p-1.5 rounded hover:bg-white/15 text-white cursor-pointer"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>

            <button
              type="button"
              onClick={handleSave}
              disabled={saving}
              className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-bold shadow-xs transition cursor-pointer disabled:opacity-60 ${
                dirtyDates.size > 0
                  ? 'bg-emerald-500 hover:bg-emerald-600 text-white ring-2 ring-emerald-300/40'
                  : 'bg-emerald-600/90 hover:bg-emerald-600 text-white'
              }`}
            >
              <Save className="w-3.5 h-3.5" />
              {saving
                ? 'Saving...'
                : dirtyDates.size > 0
                ? `Save DSR (${dirtyDates.size})`
                : 'Save DSR'}
            </button>

            <button
              type="button"
              onClick={handleExportMonthlyPDF}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold cursor-pointer"
            >
              <FileText className="w-3.5 h-3.5" /> Export PDF
            </button>

            <button
              type="button"
              onClick={handleExportMonthlyExcel}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-700 text-white text-xs font-semibold cursor-pointer"
            >
              <FileSpreadsheet className="w-3.5 h-3.5" /> Export Excel
            </button>

            <div className="relative">
              <button
                type="button"
                onClick={() => setShowReportsMenu((v) => !v)}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white text-xs font-semibold border border-white/15 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" /> Reports
              </button>
              {showReportsMenu && (
                <div className="absolute right-0 mt-1.5 w-56 bg-white text-slate-800 rounded-xl border border-slate-200 shadow-lg py-1 z-40 text-xs">
                  <button
                    type="button"
                    onClick={handleExportMonthlyPDF}
                    className="w-full text-left px-3.5 py-2 hover:bg-slate-50 font-semibold cursor-pointer"
                  >
                    Monthly DSR PDF ({periodLabel})
                  </button>
                  <button
                    type="button"
                    onClick={handleExportCompleteRegisterPDF}
                    className="w-full text-left px-3.5 py-2 hover:bg-slate-50 font-semibold cursor-pointer"
                  >
                    Complete DSR Register PDF
                  </button>
                  <button
                    type="button"
                    onClick={handleExportYearlyExcel}
                    className="w-full text-left px-3.5 py-2 hover:bg-slate-50 font-semibold cursor-pointer"
                  >
                    Yearly DSR Excel ({year})
                  </button>
                  <button
                    type="button"
                    onClick={handleExportMonthlyExcel}
                    className="w-full text-left px-3.5 py-2 hover:bg-slate-50 font-semibold cursor-pointer"
                  >
                    Monthly DSR Excel ({periodLabel})
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Compact Utility Toolbar */}
        <div className="px-4 py-2 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex flex-wrap items-center gap-3">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={dateSearch}
                onChange={(e) => setDateSearch(e.target.value)}
                placeholder="Search date or remarks..."
                className="pl-7 pr-2.5 py-1 rounded-lg border border-slate-200 bg-white text-xs w-44 focus:border-emerald-600 focus:outline-none"
              />
            </div>

            <span className="text-[11px] text-slate-600">
              Prev Month Closing:{' '}
              <strong className="font-mono-num text-slate-900">
                {prevMonthClosing !== null
                  ? `${fmtNum(prevMonthClosing, true)} L (${prevMonthLastDate ? formatDateDDMMYYYY(prevMonthLastDate) : ''})`
                  : 'Not Available'}
              </strong>
            </span>

            <span className="text-[11px] font-semibold text-emerald-800 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-md">
              Auto: Col 4 = 2+3 · Col 5 = Col 25 · Col 6 = 4−5 · Col 7 = Dip−6
            </span>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setShowHistoryPanel((v) => !v);
                setShowAuditPanel(false);
              }}
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border text-[11px] font-semibold cursor-pointer ${
                showHistoryPanel
                  ? 'bg-[#0B192C] text-white border-[#0B192C]'
                  : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-100'
              }`}
            >
              <Calendar className="w-3.5 h-3.5" /> Months ({monthsHistory.length})
            </button>
            <button
              type="button"
              onClick={() => {
                setShowAuditPanel((v) => !v);
                setShowHistoryPanel(false);
              }}
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border text-[11px] font-semibold cursor-pointer ${
                showAuditPanel
                  ? 'bg-[#0B192C] text-white border-[#0B192C]'
                  : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-100'
              }`}
            >
              <History className="w-3.5 h-3.5" /> Audit Log ({auditLogs.length})
            </button>
          </div>
        </div>

        {/* Prompt for Initial Opening Stock when previous month is unavailable */}
        {needsInitialOpening && (
          <form
            onSubmit={handleApplyDay1Opening}
            className="px-4 py-2 bg-amber-50 border-b border-amber-200 flex flex-wrap items-center justify-between gap-2 text-xs"
          >
            <div className="flex items-center gap-2 text-amber-900">
              <AlertCircle className="w-4 h-4 text-amber-600 shrink-0" />
              <span>
                Previous month closing stock is unavailable for <strong>{periodLabel}</strong>.
                Enter Day 1 Opening Stock (Litres) to start automatic daily carry-forward:
              </span>
            </div>
            <div className="flex items-center gap-1.5">
              <input
                type="number"
                step="1"
                inputMode="numeric"
                required
                value={day1PromptInput}
                onChange={(e) => setDay1PromptInput(e.target.value)}
                placeholder="Opening Stock (L)"
                className="w-36 px-2.5 py-1 rounded-lg border border-amber-300 bg-white font-mono-num text-xs focus:outline-none focus:border-emerald-600"
              />
              <button
                type="submit"
                className="px-3 py-1 rounded-lg bg-amber-600 hover:bg-amber-700 text-white font-bold text-xs cursor-pointer"
              >
                Set Day 1 Opening
              </button>
            </div>
          </form>
        )}

        {/* Collapsible Month-wise History Panel */}
        {showHistoryPanel && (
          <div className="px-4 py-3 bg-slate-50 border-b border-slate-200">
            <div className="flex items-center justify-between mb-2">
              <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-700">
                Month-wise DSR History ({PRODUCT})
              </h3>
              <button
                type="button"
                onClick={() => setShowHistoryPanel(false)}
                className="text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            {monthsHistory.length === 0 ? (
              <div className="text-xs text-slate-400 py-2">No saved monthly DSR records yet.</div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
                {monthsHistory.map((m) => {
                  const [my, mm] = m.month.split('-').map(Number);
                  return (
                    <button
                      key={m.month}
                      type="button"
                      onClick={() => {
                        setYear(my);
                        setMonth(mm);
                        setShowHistoryPanel(false);
                      }}
                      className={`text-left p-2.5 rounded-lg border text-xs transition cursor-pointer ${
                        m.month === ym
                          ? 'bg-emerald-50 border-emerald-400'
                          : 'bg-white border-slate-200 hover:border-emerald-300'
                      }`}
                    >
                      <div className="flex items-center justify-between font-bold text-slate-900">
                        <span>
                          {MONTH_NAMES[(mm || 1) - 1]} {my}
                        </span>
                        <span className="text-[10px] text-slate-500">{m.daysRecorded} days</span>
                      </div>
                      <div className="mt-1 grid grid-cols-2 gap-x-2 text-[11px] font-mono-num text-slate-600">
                        <span>Sales: {fmtNum(m.totalActualSales, true)}</span>
                        <span>Rcpt: {fmtNum(m.totalReceipts, true)}</span>
                        <span>Close: {fmtNum(m.lastClosingStock, true)}</span>
                        <span
                          className={
                            toWholeNumber(m.totalVariation) > 0
                              ? 'text-emerald-700 font-bold'
                              : toWholeNumber(m.totalVariation) < 0
                              ? 'text-rose-700 font-bold'
                              : ''
                          }
                        >
                          Var: {toWholeNumber(m.totalVariation) > 0 ? '+' : ''}
                          {fmtNum(m.totalVariation, true)}
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* Collapsible Audit Trail Panel */}
        {showAuditPanel && (
          <div className="px-4 py-3 bg-slate-50 border-b border-slate-200 max-h-56 overflow-y-auto">
            <div className="flex items-center justify-between mb-2">
              <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-700">
                DSR Modification &amp; Override Audit Trail ({periodLabel})
              </h3>
              <button
                type="button"
                onClick={() => setShowAuditPanel(false)}
                className="text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            {auditLogs.length === 0 ? (
              <div className="text-xs text-slate-400 py-2">No audit logs recorded for {periodLabel}.</div>
            ) : (
              <div className="space-y-1 text-[11px]">
                {auditLogs.map((log) => (
                  <div
                    key={log.id}
                    className="bg-white border border-slate-200 rounded-lg px-3 py-1.5 flex flex-wrap items-center justify-between gap-2"
                  >
                    <div>
                      <span className="font-mono-num font-bold text-slate-900 mr-2">{log.date}</span>
                      <span
                        className={`inline-block px-1.5 py-0.5 rounded text-[10px] font-bold uppercase mr-2 ${
                          log.action === 'opening_override'
                            ? 'bg-amber-100 text-amber-900'
                            : log.action === 'create'
                            ? 'bg-emerald-100 text-emerald-800'
                            : 'bg-sky-100 text-sky-800'
                        }`}
                      >
                        {log.action.replace('_', ' ')}
                      </span>
                      <span className="text-slate-700">{log.summary}</span>
                      {log.reason && (
                        <span className="ml-2 text-amber-800 font-semibold">
                          [Reason: {log.reason}]
                        </span>
                      )}
                    </div>
                    <div className="text-slate-400 font-mono-num">
                      @{log.updatedBy} · {new Date(log.createdAt).toLocaleString('en-IN')}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* FULL-WIDTH 28-COLUMN BPCL DSR REGISTER TABLE (Common X/Y Scroll Container for Safari & Chrome) */}
        <div className="w-full overflow-x-auto overflow-y-auto max-h-[72vh] relative">
          <table className="w-max min-w-[2436px] table-fixed border-separate border-spacing-0 text-[11px] bg-white">
            <colgroup>
              <col className="w-[122px]" />
              <col className="w-[104px]" />
              <col className="w-[86px]" />
              <col className="w-[90px]" />
              <col className="w-[92px]" />
              <col className="w-[92px]" />
              <col className="w-[86px]" />
              <col className="w-[68px]" />
              <col className="w-[82px]" />
              <col className="w-[68px]" />
              <col className="w-[82px]" />
              <col className="w-[68px]" />
              <col className="w-[82px]" />
              <col className="w-[90px]" />
              <col className="w-[90px]" />
              <col className="w-[78px]" />
              <col className="w-[90px]" />
              <col className="w-[78px]" />
              <col className="w-[90px]" />
              <col className="w-[78px]" />
              <col className="w-[90px]" />
              <col className="w-[78px]" />
              <col className="w-[90px]" />
              <col className="w-[78px]" />
              <col className="w-[90px]" />
              <col className="w-[76px]" />
              <col className="w-[76px]" />
              <col className="w-[156px]" />
            </colgroup>
            <thead className="text-white select-none">
              {/* Group Header Row 1 — scrolls horizontally in exact lockstep with columns */}
              <tr className="h-7 text-[10px] font-extrabold uppercase tracking-wider">
                <th
                  colSpan={7}
                  className="sticky top-0 z-20 h-7 bg-[#0B192C] border-b border-r-2 border-b-slate-600 border-r-amber-400/70 px-2 py-1 text-center whitespace-nowrap"
                >
                  A. Stock Details (1–7)
                </th>
                <th
                  colSpan={2}
                  className="sticky top-0 z-20 h-7 bg-[#14304E] border-b border-r border-slate-600 px-2 py-1 text-center whitespace-nowrap"
                >
                  B. Tank I (8–9)
                </th>
                <th
                  colSpan={2}
                  className="sticky top-0 z-20 h-7 bg-[#0B192C] border-b border-r border-slate-600 px-2 py-1 text-center whitespace-nowrap"
                >
                  Tank II (10–11)
                </th>
                <th
                  colSpan={2}
                  className="sticky top-0 z-20 h-7 bg-[#14304E] border-b border-r border-slate-600 px-2 py-1 text-center whitespace-nowrap"
                >
                  Tank III (12–13)
                </th>
                <th
                  colSpan={1}
                  className="sticky top-0 z-20 h-7 bg-[#0B192C] border-b border-r-2 border-b-slate-600 border-r-amber-400/70 px-2 py-1 text-center whitespace-nowrap"
                >
                  Dip (14)
                </th>
                <th
                  colSpan={2}
                  className="sticky top-0 z-20 h-7 bg-[#14304E] border-b border-r border-slate-600 px-2 py-1 text-center whitespace-nowrap"
                >
                  C. Pump I (15–16)
                </th>
                <th
                  colSpan={2}
                  className="sticky top-0 z-20 h-7 bg-[#0B192C] border-b border-r border-slate-600 px-2 py-1 text-center whitespace-nowrap"
                >
                  Pump II (17–18)
                </th>
                <th
                  colSpan={2}
                  className="sticky top-0 z-20 h-7 bg-[#14304E] border-b border-r border-slate-600 px-2 py-1 text-center whitespace-nowrap"
                >
                  Pump III (19–20)
                </th>
                <th
                  colSpan={2}
                  className="sticky top-0 z-20 h-7 bg-[#0B192C] border-b border-r border-slate-600 px-2 py-1 text-center whitespace-nowrap"
                >
                  Pump IV (21–22)
                </th>
                <th
                  colSpan={2}
                  className="sticky top-0 z-20 h-7 bg-[#14304E] border-b border-r-2 border-b-slate-600 border-r-amber-400/70 px-2 py-1 text-center whitespace-nowrap"
                >
                  Pump V (23–24)
                </th>
                <th
                  colSpan={4}
                  className="sticky top-0 z-20 h-7 bg-[#0B192C] border-b border-r border-slate-600 px-2 py-1 text-center whitespace-nowrap"
                >
                  D. Final Details (25–28)
                </th>
              </tr>

              {/* Column Header Row 2 (All 28 BPCL Columns) */}
              <tr className="h-8 bg-[#132948] text-[10px] font-bold">
                <th className="sticky top-7 left-0 z-30 h-8 bg-[#0B192C] border-b border-r border-slate-600 px-2 py-1 text-left whitespace-nowrap">
                  1. Date
                </th>
                <th className="sticky top-7 z-20 h-8 bg-[#132948] border-b border-r border-slate-600 px-1.5 py-1 text-right whitespace-nowrap">
                  2. Opening Stock
                </th>
                <th className="sticky top-7 z-20 h-8 bg-[#132948] border-b border-r border-slate-600 px-1.5 py-1 text-right whitespace-nowrap">
                  3. Receipts
                </th>
                <th className="sticky top-7 z-20 h-8 bg-[#0F233D] border-b border-r border-slate-600 px-1.5 py-1 text-right whitespace-nowrap">
                  4. Total
                </th>
                <th className="sticky top-7 z-20 h-8 bg-[#0F233D] border-b border-r border-slate-600 px-1.5 py-1 text-right whitespace-nowrap">
                  5. Actual Sales
                </th>
                <th className="sticky top-7 z-20 h-8 bg-[#0F233D] border-b border-r border-slate-600 px-1.5 py-1 text-right whitespace-nowrap">
                  6. Closing Stock
                </th>
                <th className="sticky top-7 z-20 h-8 bg-[#0F233D] border-b border-r-2 border-b-slate-600 border-r-amber-400/70 px-1.5 py-1 text-right whitespace-nowrap">
                  7. Variation
                </th>

                {/* Tank I, II, III, Total Dip */}
                <th className="sticky top-7 z-20 h-8 bg-[#132948] border-b border-r border-slate-600 px-1.5 py-1 text-right whitespace-nowrap">
                  8. Dip
                </th>
                <th className="sticky top-7 z-20 h-8 bg-[#132948] border-b border-r-2 border-b-slate-600 border-r-slate-500 px-1.5 py-1 text-right whitespace-nowrap">
                  9. Stock
                </th>
                <th className="sticky top-7 z-20 h-8 bg-[#132948] border-b border-r border-slate-600 px-1.5 py-1 text-right whitespace-nowrap">
                  10. Dip
                </th>
                <th className="sticky top-7 z-20 h-8 bg-[#132948] border-b border-r-2 border-b-slate-600 border-r-slate-500 px-1.5 py-1 text-right whitespace-nowrap">
                  11. Stock
                </th>
                <th className="sticky top-7 z-20 h-8 bg-[#132948] border-b border-r border-slate-600 px-1.5 py-1 text-right whitespace-nowrap">
                  12. Dip
                </th>
                <th className="sticky top-7 z-20 h-8 bg-[#132948] border-b border-r-2 border-b-slate-600 border-r-slate-500 px-1.5 py-1 text-right whitespace-nowrap">
                  13. Stock
                </th>
                <th className="sticky top-7 z-20 h-8 bg-[#0F233D] border-b border-r-2 border-b-slate-600 border-r-amber-400/70 px-1.5 py-1 text-right whitespace-nowrap">
                  14. Total Dip
                </th>

                {/* Pumps I..V */}
                <th className="sticky top-7 z-20 h-8 bg-[#132948] border-b border-r border-slate-600 px-1.5 py-1 text-right whitespace-nowrap">
                  15. Open Mtr
                </th>
                <th className="sticky top-7 z-20 h-8 bg-[#132948] border-b border-r-2 border-b-slate-600 border-r-slate-500 px-1.5 py-1 text-right whitespace-nowrap">
                  16. Sales
                </th>
                <th className="sticky top-7 z-20 h-8 bg-[#132948] border-b border-r border-slate-600 px-1.5 py-1 text-right whitespace-nowrap">
                  17. Open Mtr
                </th>
                <th className="sticky top-7 z-20 h-8 bg-[#132948] border-b border-r-2 border-b-slate-600 border-r-slate-500 px-1.5 py-1 text-right whitespace-nowrap">
                  18. Sales
                </th>
                <th className="sticky top-7 z-20 h-8 bg-[#132948] border-b border-r border-slate-600 px-1.5 py-1 text-right whitespace-nowrap">
                  19. Open Mtr
                </th>
                <th className="sticky top-7 z-20 h-8 bg-[#132948] border-b border-r-2 border-b-slate-600 border-r-slate-500 px-1.5 py-1 text-right whitespace-nowrap">
                  20. Sales
                </th>
                <th className="sticky top-7 z-20 h-8 bg-[#132948] border-b border-r border-slate-600 px-1.5 py-1 text-right whitespace-nowrap">
                  21. Open Mtr
                </th>
                <th className="sticky top-7 z-20 h-8 bg-[#132948] border-b border-r-2 border-b-slate-600 border-r-slate-500 px-1.5 py-1 text-right whitespace-nowrap">
                  22. Sales
                </th>
                <th className="sticky top-7 z-20 h-8 bg-[#132948] border-b border-r border-slate-600 px-1.5 py-1 text-right whitespace-nowrap">
                  23. Open Mtr
                </th>
                <th className="sticky top-7 z-20 h-8 bg-[#132948] border-b border-r-2 border-b-slate-600 border-r-amber-400/70 px-1.5 py-1 text-right whitespace-nowrap">
                  24. Sales
                </th>

                {/* Final Details */}
                <th className="sticky top-7 z-20 h-8 bg-[#0F233D] border-b border-r border-slate-600 px-1.5 py-1 text-right whitespace-nowrap">
                  25. Tot Meter
                </th>
                <th className="sticky top-7 z-20 h-8 bg-[#132948] border-b border-r border-slate-600 px-1.5 py-1 text-right whitespace-nowrap">
                  26. Testing
                </th>
                <th className="sticky top-7 z-20 h-8 bg-[#132948] border-b border-r border-slate-600 px-1.5 py-1 text-right whitespace-nowrap">
                  27. Water Dip
                </th>
                <th className="sticky top-7 z-20 h-8 bg-[#132948] border-b border-r border-slate-600 px-2 py-1 text-left whitespace-nowrap">
                  28. Remarks
                </th>
              </tr>
            </thead>

            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={28} className="py-10 text-center text-slate-400 text-xs">
                    Loading BPCL Daily Stock Register for {periodLabel}...
                  </td>
                </tr>
              ) : (
                visibleRowIndices.map((rowIdx) => {
                  const row = rows[rowIdx];
                  const isDirty = dirtyDates.has(row.date);
                  const isSelectedDate = row.date === date;
                  const canEditOpening =
                    row.openingStockOverride || (rowIdx === 0 && prevMonthClosing === null);
                  const rowBg = isDirty
                    ? 'bg-amber-50/60'
                    : isSelectedDate
                    ? 'bg-emerald-50/60'
                    : rowIdx % 2 === 1
                    ? 'bg-slate-50/40'
                    : 'bg-white';

                  return (
                    <tr key={row.date} className={`${rowBg} hover:bg-sky-50/40`}>
                      {/* 1. Sticky Date Column (DD-MM-YYYY) */}
                      <td
                        className={`sticky left-0 z-10 border border-slate-200 px-2 py-0.5 whitespace-nowrap ${
                          isDirty
                            ? 'bg-amber-50'
                            : isSelectedDate
                            ? 'bg-emerald-50'
                            : rowIdx % 2 === 1
                            ? 'bg-slate-50'
                            : 'bg-white'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-1">
                          <span
                            className={`font-mono-num font-bold ${
                              isSelectedDate ? 'text-emerald-900' : 'text-slate-800'
                            }`}
                          >
                            {formatDateDDMMYYYY(row.date)}
                          </span>
                          <div className="flex items-center gap-1">
                            {isDirty ? (
                              <span
                                title="Unsaved changes"
                                className="w-2 h-2 rounded-full bg-amber-500 inline-block"
                              />
                            ) : row.exists ? (
                              <CheckCircle2
                                className="w-3 h-3 text-emerald-600"
                                aria-label="Saved"
                              />
                            ) : null}
                            <button
                              type="button"
                              onClick={() => handleExportDailyPDF(row)}
                              title={`Export Daily DSR PDF (${row.date})`}
                              className="p-0.5 text-slate-400 hover:text-rose-600 cursor-pointer"
                            >
                              <FileText className="w-3 h-3" />
                            </button>
                          </div>
                        </div>
                      </td>

                      {/* 2. Opening Stock (Auto-Chained + Authorized Override) */}
                      <td className="border border-slate-200 px-1 py-0.5">
                        <div className="flex items-center gap-0.5">
                          <input
                            ref={registerCell(rowIdx, 'openingStock')}
                            type="number"
                            step="1"
                            inputMode="numeric"
                            disabled={!canEditOpening}
                            value={fmtInputInt(row.openingStock)}
                            placeholder={toWholeNumber(row.openingStock) === 0 ? '0' : ''}
                            onChange={(e) => updateCell(rowIdx, 'openingStock', e.target.value)}
                            onKeyDown={(e) => handleCellKeyDown(e, rowIdx, 'openingStock')}
                            className={`${numInputClass} ${
                              canEditOpening
                                ? 'bg-amber-50/70 font-bold text-amber-950'
                                : 'text-slate-700 font-semibold disabled:cursor-default'
                            }`}
                          />
                          <button
                            type="button"
                            onClick={() => handleToggleOpeningOverride(rowIdx)}
                            title={
                              row.openingStockOverride
                                ? `Manual override (${row.openingStockOverrideReason}) — click to revert`
                                : 'Authorized manual opening stock correction'
                            }
                            className={`p-0.5 rounded shrink-0 cursor-pointer ${
                              row.openingStockOverride
                                ? 'text-amber-600 hover:bg-amber-100'
                                : 'text-slate-300 hover:text-slate-600'
                            }`}
                          >
                            {row.openingStockOverride ? (
                              <Unlock className="w-3 h-3" />
                            ) : (
                              <Lock className="w-3 h-3" />
                            )}
                          </button>
                        </div>
                      </td>

                      {/* 3. Receipts */}
                      <td className="border border-slate-200 px-0.5 py-0.5">
                        <input
                          ref={registerCell(rowIdx, 'receipts')}
                          type="number"
                          step="1"
                          inputMode="numeric"
                          value={fmtInputInt(row.receipts)}
                          onChange={(e) => updateCell(rowIdx, 'receipts', e.target.value)}
                          onKeyDown={(e) => handleCellKeyDown(e, rowIdx, 'receipts')}
                          className={numInputClass}
                        />
                      </td>

                      {/* 4. Total (Opening + Receipts) */}
                      <td className="border border-slate-200 px-1.5 py-0.5 text-right font-mono-num font-bold text-slate-800 bg-slate-50/90">
                        {fmtNum(row.totalStock, Boolean(row.exists || row.totalStock > 0))}
                      </td>

                      {/* 5. Actual Sales (Auto = Col 25 Total Meter Sales, read-only) */}
                      <td className="border border-slate-200 px-1.5 py-0.5 text-right font-mono-num font-bold text-slate-900 bg-slate-50/90">
                        {fmtNum(row.actualSales, Boolean(row.actualSales > 0))}
                      </td>

                      {/* 6. Closing Stock (Total - Actual Sales) */}
                      <td className="border border-slate-200 px-1.5 py-0.5 text-right font-mono-num font-bold text-[#0B192C] bg-slate-50/90">
                        {fmtNum(row.closingStock, Boolean(row.exists || row.totalStock > 0))}
                      </td>

                      {/* 7. Variation (Total Dip - Closing Stock) */}
                      <td
                        className={`border border-slate-200 border-r-2 border-r-slate-400 px-1.5 py-0.5 text-right font-mono-num font-extrabold bg-slate-50/90 ${
                          toWholeNumber(row.variation) > 0
                            ? 'text-emerald-700'
                            : toWholeNumber(row.variation) < 0
                            ? 'text-rose-700'
                            : 'text-slate-500'
                        }`}
                      >
                        {row.exists || toWholeNumber(row.variation) !== 0
                          ? `${toWholeNumber(row.variation) > 0 ? '+' : ''}${fmtNum(row.variation, true)}`
                          : ''}
                      </td>

                      {/* 8-9. TANK I */}
                      <td className="border border-slate-200 px-0.5 py-0.5">
                        <input
                          ref={registerCell(rowIdx, 'tank1Dip')}
                          type="number"
                          step="1"
                          inputMode="numeric"
                          value={fmtInputInt(row.tank1Dip)}
                          onChange={(e) => updateCell(rowIdx, 'tank1Dip', e.target.value)}
                          onKeyDown={(e) => handleCellKeyDown(e, rowIdx, 'tank1Dip')}
                          className={numInputClass}
                        />
                      </td>
                      <td className="border border-slate-200 border-r-2 border-r-slate-300 px-0.5 py-0.5">
                        <input
                          ref={registerCell(rowIdx, 'tank1Stock')}
                          type="number"
                          step="1"
                          inputMode="numeric"
                          value={fmtInputInt(row.tank1Stock)}
                          onChange={(e) => updateCell(rowIdx, 'tank1Stock', e.target.value)}
                          onKeyDown={(e) => handleCellKeyDown(e, rowIdx, 'tank1Stock')}
                          className={numInputClass}
                        />
                      </td>

                      {/* 10-11. TANK II */}
                      <td className="border border-slate-200 px-0.5 py-0.5">
                        <input
                          ref={registerCell(rowIdx, 'tank2Dip')}
                          type="number"
                          step="1"
                          inputMode="numeric"
                          value={fmtInputInt(row.tank2Dip)}
                          onChange={(e) => updateCell(rowIdx, 'tank2Dip', e.target.value)}
                          onKeyDown={(e) => handleCellKeyDown(e, rowIdx, 'tank2Dip')}
                          className={numInputClass}
                        />
                      </td>
                      <td className="border border-slate-200 border-r-2 border-r-slate-300 px-0.5 py-0.5">
                        <input
                          ref={registerCell(rowIdx, 'tank2Stock')}
                          type="number"
                          step="1"
                          inputMode="numeric"
                          value={fmtInputInt(row.tank2Stock)}
                          onChange={(e) => updateCell(rowIdx, 'tank2Stock', e.target.value)}
                          onKeyDown={(e) => handleCellKeyDown(e, rowIdx, 'tank2Stock')}
                          className={numInputClass}
                        />
                      </td>

                      {/* 12-13. TANK III */}
                      <td className="border border-slate-200 px-0.5 py-0.5">
                        <input
                          ref={registerCell(rowIdx, 'tank3Dip')}
                          type="number"
                          step="1"
                          inputMode="numeric"
                          value={fmtInputInt(row.tank3Dip)}
                          onChange={(e) => updateCell(rowIdx, 'tank3Dip', e.target.value)}
                          onKeyDown={(e) => handleCellKeyDown(e, rowIdx, 'tank3Dip')}
                          className={numInputClass}
                        />
                      </td>
                      <td className="border border-slate-200 border-r-2 border-r-slate-300 px-0.5 py-0.5">
                        <input
                          ref={registerCell(rowIdx, 'tank3Stock')}
                          type="number"
                          step="1"
                          inputMode="numeric"
                          value={fmtInputInt(row.tank3Stock)}
                          onChange={(e) => updateCell(rowIdx, 'tank3Stock', e.target.value)}
                          onKeyDown={(e) => handleCellKeyDown(e, rowIdx, 'tank3Stock')}
                          className={numInputClass}
                        />
                      </td>

                      {/* 14. Total Dip Stock */}
                      <td className="border border-slate-200 border-r-2 border-r-slate-400 px-1.5 py-0.5 text-right font-mono-num font-bold text-emerald-900 bg-emerald-50/40">
                        {fmtNum(row.totalDipStock, Boolean(row.exists || row.totalDipStock > 0))}
                      </td>

                      {/* 15-24. PUMPS I to V */}
                      {(
                        [
                          ['pump1Opening', 'pump1Sales'],
                          ['pump2Opening', 'pump2Sales'],
                          ['pump3Opening', 'pump3Sales'],
                          ['pump4Opening', 'pump4Sales'],
                          ['pump5Opening', 'pump5Sales'],
                        ] as [EditableColKey, EditableColKey][]
                      ).map(([openKey, salesKey], pIdx) => (
                        <React.Fragment key={openKey}>
                          <td className="border border-slate-200 px-0.5 py-0.5">
                            <input
                              ref={registerCell(rowIdx, openKey)}
                              type="number"
                              step="1"
                              inputMode="numeric"
                              value={fmtInputInt(Number(row[openKey]))}
                              onChange={(e) => updateCell(rowIdx, openKey, e.target.value)}
                              onKeyDown={(e) => handleCellKeyDown(e, rowIdx, openKey)}
                              className={numInputClass}
                            />
                          </td>
                          <td
                            className={`border border-slate-200 border-r-2 ${
                              pIdx === 4 ? 'border-r-slate-400' : 'border-r-slate-300'
                            } px-0.5 py-0.5`}
                          >
                            <input
                              ref={registerCell(rowIdx, salesKey)}
                              type="number"
                              step="1"
                              inputMode="numeric"
                              value={fmtInputInt(Number(row[salesKey]))}
                              onChange={(e) => updateCell(rowIdx, salesKey, e.target.value)}
                              onKeyDown={(e) => handleCellKeyDown(e, rowIdx, salesKey)}
                              className={numInputClass}
                            />
                          </td>
                        </React.Fragment>
                      ))}

                      {/* 25. Total Meter Sales */}
                      <td className="border border-slate-200 px-1.5 py-0.5 text-right font-mono-num font-bold text-slate-900 bg-slate-50/90">
                        {fmtNum(row.totalMeterSales, Boolean(row.totalMeterSales > 0))}
                      </td>

                      {/* 26. Pump Testing */}
                      <td className="border border-slate-200 px-0.5 py-0.5">
                        <input
                          ref={registerCell(rowIdx, 'pumpTesting')}
                          type="number"
                          step="1"
                          inputMode="numeric"
                          value={fmtInputInt(row.pumpTesting)}
                          onChange={(e) => updateCell(rowIdx, 'pumpTesting', e.target.value)}
                          onKeyDown={(e) => handleCellKeyDown(e, rowIdx, 'pumpTesting')}
                          className={numInputClass}
                        />
                      </td>

                      {/* 27. Water Dip */}
                      <td className="border border-slate-200 px-0.5 py-0.5">
                        <input
                          ref={registerCell(rowIdx, 'waterDip')}
                          type="number"
                          step="1"
                          inputMode="numeric"
                          value={fmtInputInt(row.waterDip)}
                          onChange={(e) => updateCell(rowIdx, 'waterDip', e.target.value)}
                          onKeyDown={(e) => handleCellKeyDown(e, rowIdx, 'waterDip')}
                          className={numInputClass}
                        />
                      </td>

                      {/* 28. Remarks */}
                      <td className="border border-slate-200 px-0.5 py-0.5">
                        <input
                          ref={registerCell(rowIdx, 'remarks')}
                          type="text"
                          value={row.remarks}
                          onChange={(e) => updateCell(rowIdx, 'remarks', e.target.value)}
                          onKeyDown={(e) => handleCellKeyDown(e, rowIdx, 'remarks')}
                          placeholder=""
                          className="w-full h-7 px-1.5 text-left text-[11px] bg-transparent hover:bg-sky-50/70 focus:bg-white focus:outline-none focus:ring-1 focus:ring-emerald-600 rounded-xs"
                        />
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>

            {/* MONTHLY TOTAL ROW (Transaction Totals Only — Never Sums Stock or Readings) */}
            <tfoot>
              <tr className="bg-[#0B192C] text-white font-bold font-mono-num text-[11px]">
                <td className="sticky bottom-0 left-0 z-30 bg-[#0B192C] border-t border-r border-slate-600 px-2 py-2 font-sans text-[10px] uppercase tracking-wider">
                  Monthly Total
                </td>
                <td className="sticky bottom-0 z-20 bg-[#0B192C] border-t border-r border-slate-600 px-1.5 py-2 text-right text-slate-400">
                  —
                </td>
                <td className="sticky bottom-0 z-20 bg-[#0B192C] border-t border-r border-slate-600 px-1.5 py-2 text-right text-emerald-300">
                  {fmtNum(monthlyTotals.receipts, true)}
                </td>
                <td className="sticky bottom-0 z-20 bg-[#0B192C] border-t border-r border-slate-600 px-1.5 py-2 text-right text-slate-400">
                  —
                </td>
                <td className="sticky bottom-0 z-20 bg-[#0B192C] border-t border-r border-slate-600 px-1.5 py-2 text-right text-amber-300">
                  {fmtNum(monthlyTotals.actualSales, true)}
                </td>
                <td className="sticky bottom-0 z-20 bg-[#0B192C] border-t border-r border-slate-600 px-1.5 py-2 text-right text-slate-400">
                  —
                </td>
                <td
                  className={`sticky bottom-0 z-20 bg-[#0B192C] border-t border-r-2 border-t-slate-600 border-r-amber-400/70 px-1.5 py-2 text-right ${
                    toWholeNumber(monthlyTotals.variation) > 0
                      ? 'text-emerald-300'
                      : toWholeNumber(monthlyTotals.variation) < 0
                      ? 'text-rose-300'
                      : 'text-slate-300'
                  }`}
                >
                  {toWholeNumber(monthlyTotals.variation) > 0 ? '+' : ''}
                  {fmtNum(monthlyTotals.variation, true)}
                </td>

                {/* Tank I-III & Total Dip: Not summed */}
                <td className="sticky bottom-0 z-20 bg-[#0B192C] border-t border-r border-slate-600 px-1.5 py-2 text-right text-slate-400">
                  —
                </td>
                <td className="sticky bottom-0 z-20 bg-[#0B192C] border-t border-r border-slate-600 px-1.5 py-2 text-right text-slate-400">
                  —
                </td>
                <td className="sticky bottom-0 z-20 bg-[#0B192C] border-t border-r border-slate-600 px-1.5 py-2 text-right text-slate-400">
                  —
                </td>
                <td className="sticky bottom-0 z-20 bg-[#0B192C] border-t border-r border-slate-600 px-1.5 py-2 text-right text-slate-400">
                  —
                </td>
                <td className="sticky bottom-0 z-20 bg-[#0B192C] border-t border-r border-slate-600 px-1.5 py-2 text-right text-slate-400">
                  —
                </td>
                <td className="sticky bottom-0 z-20 bg-[#0B192C] border-t border-r border-slate-600 px-1.5 py-2 text-right text-slate-400">
                  —
                </td>
                <td className="sticky bottom-0 z-20 bg-[#0B192C] border-t border-r-2 border-t-slate-600 border-r-amber-400/70 px-1.5 py-2 text-right text-slate-400">
                  —
                </td>

                {/* Pumps I-V: Opening not summed, Sales summed */}
                <td className="sticky bottom-0 z-20 bg-[#0B192C] border-t border-r border-slate-600 px-1.5 py-2 text-right text-slate-400">
                  —
                </td>
                <td className="sticky bottom-0 z-20 bg-[#0B192C] border-t border-r border-slate-600 px-1.5 py-2 text-right text-sky-300">
                  {fmtNum(monthlyTotals.pump1Sales, true)}
                </td>
                <td className="sticky bottom-0 z-20 bg-[#0B192C] border-t border-r border-slate-600 px-1.5 py-2 text-right text-slate-400">
                  —
                </td>
                <td className="sticky bottom-0 z-20 bg-[#0B192C] border-t border-r border-slate-600 px-1.5 py-2 text-right text-sky-300">
                  {fmtNum(monthlyTotals.pump2Sales, true)}
                </td>
                <td className="sticky bottom-0 z-20 bg-[#0B192C] border-t border-r border-slate-600 px-1.5 py-2 text-right text-slate-400">
                  —
                </td>
                <td className="sticky bottom-0 z-20 bg-[#0B192C] border-t border-r border-slate-600 px-1.5 py-2 text-right text-sky-300">
                  {fmtNum(monthlyTotals.pump3Sales, true)}
                </td>
                <td className="sticky bottom-0 z-20 bg-[#0B192C] border-t border-r border-slate-600 px-1.5 py-2 text-right text-slate-400">
                  —
                </td>
                <td className="sticky bottom-0 z-20 bg-[#0B192C] border-t border-r border-slate-600 px-1.5 py-2 text-right text-sky-300">
                  {fmtNum(monthlyTotals.pump4Sales, true)}
                </td>
                <td className="sticky bottom-0 z-20 bg-[#0B192C] border-t border-r border-slate-600 px-1.5 py-2 text-right text-slate-400">
                  —
                </td>
                <td className="sticky bottom-0 z-20 bg-[#0B192C] border-t border-r-2 border-t-slate-600 border-r-amber-400/70 px-1.5 py-2 text-right text-sky-300">
                  {fmtNum(monthlyTotals.pump5Sales, true)}
                </td>

                {/* Final Details */}
                <td className="sticky bottom-0 z-20 bg-[#0B192C] border-t border-r border-slate-600 px-1.5 py-2 text-right text-emerald-300">
                  {fmtNum(monthlyTotals.totalMeterSales, true)}
                </td>
                <td className="sticky bottom-0 z-20 bg-[#0B192C] border-t border-r border-slate-600 px-1.5 py-2 text-right text-amber-300">
                  {fmtNum(monthlyTotals.pumpTesting, true)}
                </td>
                <td className="sticky bottom-0 z-20 bg-[#0B192C] border-t border-r border-slate-600 px-1.5 py-2 text-right text-slate-400">
                  —
                </td>
                <td className="sticky bottom-0 z-20 bg-[#0B192C] border-t border-r border-slate-600 px-2 py-2 text-left font-sans text-[10px] text-slate-300">
                  {rows.filter((r) => r.exists).length}/{rows.length} days saved
                </td>
              </tr>
            </tfoot>
          </table>
        </div>
      </div>
    </div>
  );
};
