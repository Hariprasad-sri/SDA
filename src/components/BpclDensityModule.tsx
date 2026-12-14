import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Thermometer,
  ChevronLeft,
  ChevronRight,
  Save,
  FileText,
  FileSpreadsheet,
  Plus,
  Trash2,
  History,
  Calendar,
  Download,
  CheckCircle2,
  X,
  ClipboardEdit,
  Info,
} from 'lucide-react';
import type {
  BpclDensityAuditLog,
  BpclDensityMonthHistoryRow,
  BpclDensityProduct,
  BpclDensityRow,
  BunkSettings,
} from '@shared/types';
import { api } from '@/lib/api';
import { exportBpclDensityExcel, exportBpclDensityPDF } from '@/lib/exports';

interface BpclDensityModuleProps {
  date: string;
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

const SHORT_MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

type EditableDensCol =
  | 'morningDensity'
  | 'morningTemp'
  | 'morningDensity15C'
  | 'invoiceNumber'
  | 'receiptQty'
  | 'receiptObservedDensity'
  | 'receiptTemp'
  | 'receiptDensity15C'
  | 'cashMemoDensity15C'
  | 'afterDecantDensity'
  | 'afterDecantTemp'
  | 'afterDecantDensity15C';

const EDITABLE_COLS: EditableDensCol[] = [
  'morningDensity',
  'morningTemp',
  'morningDensity15C',
  'invoiceNumber',
  'receiptQty',
  'receiptObservedDensity',
  'receiptTemp',
  'receiptDensity15C',
  'cashMemoDensity15C',
  'afterDecantDensity',
  'afterDecantTemp',
  'afterDecantDensity15C',
];

function r2(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

function parseOptNum(val: string): number | null {
  if (val.trim() === '') return null;
  const n = parseFloat(val);
  return Number.isFinite(n) ? r2(n) : null;
}

function fmtDiff(val: number | null): string {
  if (val === null || !Number.isFinite(val)) return '';
  const sign = val > 0 ? '+' : '';
  return `${sign}${val.toFixed(2)}`;
}

function computeRowDiff(row: BpclDensityRow): BpclDensityRow {
  const diff =
    row.receiptDensity15C !== null && row.cashMemoDensity15C !== null
      ? r2(row.receiptDensity15C - row.cashMemoDensity15C)
      : null;
  return { ...row, densityDifference: diff };
}

export const BpclDensityModule: React.FC<BpclDensityModuleProps> = ({
  date,
  settings,
  onToast,
}) => {
  const initialYear = Number(date.slice(0, 4)) || new Date().getFullYear();
  const initialMonth = Number(date.slice(5, 7)) || new Date().getMonth() + 1;

  const [year, setYear] = useState<number>(initialYear);
  const [month, setMonth] = useState<number>(initialMonth);
  const [product, setProduct] = useState<BpclDensityProduct>('EBMS');
  const [tankNo, setTankNo] = useState<string>('Tank 1');
  const [availableTanks, setAvailableTanks] = useState<string[]>(['Tank 1']);

  const [rows, setRows] = useState<BpclDensityRow[]>([]);
  const [monthsHistory, setMonthsHistory] = useState<BpclDensityMonthHistoryRow[]>([]);
  const [auditLogs, setAuditLogs] = useState<BpclDensityAuditLog[]>([]);
  const [dirtyIds, setDirtyIds] = useState<Set<string>>(new Set());
  const dirtyIdsRef = useRef<Set<string>>(dirtyIds);
  dirtyIdsRef.current = dirtyIds;
  const rowsRef = useRef<BpclDensityRow[]>(rows);
  rowsRef.current = rows;
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);

  // Utility panels
  const [showQuickForm, setShowQuickForm] = useState(false);
  const [quickDate, setQuickDate] = useState(date);
  const [showHistoryPanel, setShowHistoryPanel] = useState(false);
  const [showAuditPanel, setShowAuditPanel] = useState(false);
  const [showReportsMenu, setShowReportsMenu] = useState(false);

  // Quick Entry Form state
  const [qfMorningDensity, setQfMorningDensity] = useState('');
  const [qfMorningTemp, setQfMorningTemp] = useState('');
  const [qfMorning15, setQfMorning15] = useState('');
  const [qfInvoice, setQfInvoice] = useState('');
  const [qfQty, setQfQty] = useState('');
  const [qfRcptDens, setQfRcptDens] = useState('');
  const [qfRcptTemp, setQfRcptTemp] = useState('');
  const [qfRcpt15, setQfRcpt15] = useState('');
  const [qfMemo15, setQfMemo15] = useState('');
  const [qfAfterDens, setQfAfterDens] = useState('');
  const [qfAfterTemp, setQfAfterTemp] = useState('');
  const [qfAfter15, setQfAfter15] = useState('');
  const [qf50LSold, setQf50LSold] = useState(false);
  const [qfNewReceiptRow, setQfNewReceiptRow] = useState(false);

  const cellRefs = useRef<Map<string, HTMLInputElement>>(new Map());

  const ym = `${year}-${String(month).padStart(2, '0')}`;
  const periodLabel = `${MONTH_NAMES[month - 1]} ${year}`;

  const loadMonth = useCallback(
    (y: number, m: number, prod: BpclDensityProduct, tank: string) => {
      setLoading(true);
      api
        .getBpclDensityMonth(y, m, prod, tank)
        .then((res) => {
          setRows(res.rows.map(computeRowDiff));
          setAvailableTanks(res.availableTanks);
          setMonthsHistory(res.monthsHistory);
          setAuditLogs(res.auditLogs);
          setDirtyIds(new Set());
        })
        .catch(() => onToast?.('Failed to load BPCL Density Register', 'error'))
        .finally(() => setLoading(false));
    },
    [onToast]
  );

  useEffect(() => {
    loadMonth(year, month, product, tankNo);
  }, [year, month, product, tankNo, loadMonth]);

  useEffect(() => {
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      if (dirtyIdsRef.current.size === 0) return;
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => window.removeEventListener('beforeunload', onBeforeUnload);
  }, []);

  const handleProductChange = (nextProd: BpclDensityProduct) => {
    if (dirtyIds.size > 0 && !window.confirm('You have unsaved density entries. Switch product?')) {
      return;
    }
    setProduct(nextProd);
    setTankNo(nextProd === 'HSD' ? 'Tank 2' : 'Tank 1');
  };

  const handleAddTank = () => {
    const custom = window.prompt(`Enter new Tank No. for ${product} (e.g. Tank 3):`);
    if (!custom || !custom.trim()) return;
    const clean = custom.trim();
    if (!availableTanks.includes(clean)) {
      setAvailableTanks((prev) => [...prev, clean]);
    }
    setTankNo(clean);
  };

  const handlePrevMonth = () => {
    if (dirtyIds.size > 0 && !window.confirm('You have unsaved density entries. Switch month?')) {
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
    if (dirtyIds.size > 0 && !window.confirm('You have unsaved density entries. Switch month?')) {
      return;
    }
    if (month === 12) {
      setYear((y) => y + 1);
      setMonth(1);
    } else {
      setMonth((m) => m + 1);
    }
  };

  const updateCell = (rowIdx: number, col: EditableDensCol, raw: string) => {
    const target = rows[rowIdx];
    if (!target) return;
    setRows((prev) =>
      prev.map((r, i) => {
        if (i !== rowIdx) return r;
        const patched: BpclDensityRow =
          col === 'invoiceNumber'
            ? { ...r, invoiceNumber: raw }
            : { ...r, [col]: parseOptNum(raw) };
        return computeRowDiff(patched);
      })
    );
    setDirtyIds((prev) => new Set(prev).add(target.id));
  };

  const toggle50LSold = (rowIdx: number, checked: boolean) => {
    const target = rows[rowIdx];
    if (!target) return;
    setRows((prev) =>
      prev.map((r, i) => (i === rowIdx ? { ...r, after50LitresSold: checked } : r))
    );
    setDirtyIds((prev) => new Set(prev).add(target.id));
  };

  const handleAddReceiptRow = (dateStr: string) => {
    const sameDateRows = rows.filter((r) => r.date === dateStr);
    const maxSeq = sameDateRows.reduce((m, r) => Math.max(m, r.entrySeq), 1);
    const nextSeq = maxSeq + 1;
    const newRow: BpclDensityRow = {
      id: `dens-${product}-${tankNo.replace(/\s+/g, '')}-${dateStr}-${nextSeq}-${Date.now()}`,
      date: dateStr,
      product,
      tankNo,
      entrySeq: nextSeq,
      morningDensity: null,
      morningTemp: null,
      morningDensity15C: null,
      invoiceNumber: '',
      receiptQty: null,
      receiptObservedDensity: null,
      receiptTemp: null,
      receiptDensity15C: null,
      cashMemoDensity15C: null,
      densityDifference: null,
      afterDecantDensity: null,
      afterDecantTemp: null,
      afterDecantDensity15C: null,
      after50LitresSold: false,
      remarks: '',
      exists: false,
    };

    setRows((prev) => {
      let insertAt = prev.length;
      for (let i = prev.length - 1; i >= 0; i--) {
        if (prev[i].date === dateStr) {
          insertAt = i + 1;
          break;
        }
      }
      const next = [...prev];
      next.splice(insertAt, 0, newRow);
      return next;
    });
    setDirtyIds((prev) => new Set(prev).add(newRow.id));
    onToast?.(`Added extra receipt row (#${nextSeq}) for ${dateStr}`);
  };

  const handleDeleteRow = async (row: BpclDensityRow) => {
    if (!row.exists) {
      if (row.entrySeq > 1) {
        setRows((prev) => prev.filter((r) => r.id !== row.id));
        setDirtyIds((prev) => {
          const s = new Set(prev);
          s.delete(row.id);
          return s;
        });
      }
      return;
    }
    if (
      !window.confirm(
        `Delete density record for ${row.date}${row.entrySeq > 1 ? ` (Receipt #${row.entrySeq})` : ''}? This will be logged in audit history.`
      )
    ) {
      return;
    }
    try {
      await api.deleteBpclDensityEntry(row.id);
      onToast?.(`Deleted density entry (${row.date})`);
      loadMonth(year, month, product, tankNo);
    } catch {
      onToast?.('Failed to delete density entry', 'error');
    }
  };

  const handleSave = useCallback(async () => {
    const toSave = rowsRef.current.filter((r) => dirtyIdsRef.current.has(r.id));
    if (toSave.length === 0) {
      onToast?.('All BPCL Density entries are already saved');
      return;
    }
    setSaving(true);
    try {
      const res = await api.saveBpclDensityRows({
        year,
        month,
        product,
        tankNo,
        rows: toSave,
      });
      setRows(res.monthData.rows.map(computeRowDiff));
      setAvailableTanks(res.monthData.availableTanks);
      setMonthsHistory(res.monthData.monthsHistory);
      setAuditLogs(res.monthData.auditLogs);
      setDirtyIds(new Set());
      onToast?.(
        `Saved ${res.savedCount} density ${res.savedCount === 1 ? 'entry' : 'entries'} (${product} · ${tankNo})`
      );
    } catch (err) {
      onToast?.(err instanceof Error ? err.message : 'Failed to save density entries', 'error');
    } finally {
      setSaving(false);
    }
  }, [year, month, product, tankNo, onToast]);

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

  const handleQuickFormSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const sameDate = rows.filter((r) => r.date === quickDate);
    const entrySeq = qfNewReceiptRow
      ? sameDate.reduce((m, r) => Math.max(m, r.entrySeq), 0) + 1
      : 1;
    const existingSeq1 = !qfNewReceiptRow ? sameDate.find((r) => r.entrySeq === 1) : undefined;

    const entry: BpclDensityRow = computeRowDiff({
      id:
        existingSeq1?.id ||
        `dens-${product}-${tankNo.replace(/\s+/g, '')}-${quickDate}-${entrySeq}-${Date.now()}`,
      date: quickDate,
      product,
      tankNo,
      entrySeq,
      morningDensity: entrySeq > 1 ? null : parseOptNum(qfMorningDensity),
      morningTemp: entrySeq > 1 ? null : parseOptNum(qfMorningTemp),
      morningDensity15C: entrySeq > 1 ? null : parseOptNum(qfMorning15),
      invoiceNumber: qfInvoice.trim(),
      receiptQty: parseOptNum(qfQty),
      receiptObservedDensity: parseOptNum(qfRcptDens),
      receiptTemp: parseOptNum(qfRcptTemp),
      receiptDensity15C: parseOptNum(qfRcpt15),
      cashMemoDensity15C: parseOptNum(qfMemo15),
      densityDifference: null,
      afterDecantDensity: parseOptNum(qfAfterDens),
      afterDecantTemp: parseOptNum(qfAfterTemp),
      afterDecantDensity15C: parseOptNum(qfAfter15),
      after50LitresSold: qf50LSold,
      remarks: '',
    });

    setSaving(true);
    try {
      const targetY = Number(quickDate.slice(0, 4)) || year;
      const targetM = Number(quickDate.slice(5, 7)) || month;
      const res = await api.saveBpclDensityRows({
        year: targetY,
        month: targetM,
        product,
        tankNo,
        rows: [entry],
      });
      if (targetY !== year) setYear(targetY);
      if (targetM !== month) setMonth(targetM);
      setRows(res.monthData.rows.map(computeRowDiff));
      setMonthsHistory(res.monthData.monthsHistory);
      setAuditLogs(res.monthData.auditLogs);
      setDirtyIds(new Set());
      setQfMorningDensity('');
      setQfMorningTemp('');
      setQfMorning15('');
      setQfInvoice('');
      setQfQty('');
      setQfRcptDens('');
      setQfRcptTemp('');
      setQfRcpt15('');
      setQfMemo15('');
      setQfAfterDens('');
      setQfAfterTemp('');
      setQfAfter15('');
      setQf50LSold(false);
      setQfNewReceiptRow(false);
      onToast?.(`Saved Density entry for ${quickDate} (${product} · ${tankNo})`);
    } catch (err) {
      onToast?.(err instanceof Error ? err.message : 'Failed to save entry', 'error');
    } finally {
      setSaving(false);
    }
  };

  // Spreadsheet keyboard navigation
  const focusCell = (rowIdx: number, col: EditableDensCol) => {
    const el = cellRefs.current.get(`${rowIdx}:${col}`);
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
    col: EditableDensCol
  ) => {
    const colIdx = EDITABLE_COLS.indexOf(col);
    if (colIdx === -1) return;

    if (e.key === 'Enter') {
      e.preventDefault();
      for (let c = colIdx + 1; c < EDITABLE_COLS.length; c++) {
        if (focusCell(rowIdx, EDITABLE_COLS[c])) return;
      }
      if (rowIdx < rows.length - 1) {
        for (let c = 0; c < EDITABLE_COLS.length; c++) {
          if (focusCell(rowIdx + 1, EDITABLE_COLS[c])) return;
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
      for (let c = colIdx + 1; c < EDITABLE_COLS.length; c++) {
        if (focusCell(rowIdx, EDITABLE_COLS[c])) return;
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
        if (focusCell(rowIdx, EDITABLE_COLS[c])) return;
      }
      return;
    }

    if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (rowIdx < rows.length - 1) focusCell(rowIdx + 1, col);
      return;
    }

    if (e.key === 'ArrowUp') {
      e.preventDefault();
      if (rowIdx > 0) focusCell(rowIdx - 1, col);
    }
  };

  // Report exports
  const handleExportMonthlyPDF = () => {
    exportBpclDensityPDF(rows, settings, {
      title: `Monthly Density Register (${periodLabel})`,
      periodLabel,
      product,
      tankNo,
      fileName: `BPCL-Density-${product}-${tankNo.replace(/\s+/g, '')}-${ym}.pdf`,
    });
    setShowReportsMenu(false);
    onToast?.(`Exported Monthly Density PDF (${product} · ${tankNo})`);
  };

  const handleExportMonthlyExcel = () => {
    exportBpclDensityExcel(rows, settings, {
      title: `Monthly Density Register (${periodLabel})`,
      periodLabel,
      product,
      tankNo,
      fileName: `BPCL-Density-${product}-${tankNo.replace(/\s+/g, '')}-${ym}.xlsx`,
    });
    setShowReportsMenu(false);
    onToast?.(`Exported Monthly Density Excel (${product} · ${tankNo})`);
  };

  const handleExportDailyPDF = (row: BpclDensityRow) => {
    const sameDay = rows.filter((r) => r.date === row.date);
    exportBpclDensityPDF(sameDay, settings, {
      title: `Daily Density Report (${row.date})`,
      periodLabel: row.date,
      product,
      tankNo,
      fileName: `BPCL-Density-${product}-${tankNo.replace(/\s+/g, '')}-${row.date}.pdf`,
    });
    onToast?.(`Exported Daily Density PDF (${row.date})`);
  };

  const handleExportProductReport = async (targetProd: BpclDensityProduct, targetTank?: string) => {
    setShowReportsMenu(false);
    try {
      const res = await api.listBpclDensityRange({
        product: targetProd,
        tankNo: targetTank,
      });
      if (res.rows.length === 0) {
        onToast?.(`No saved ${targetProd}${targetTank ? ` (${targetTank})` : ''} density records yet`, 'error');
        return;
      }
      exportBpclDensityPDF(res.rows, settings, {
        title: targetTank
          ? `Tank-wise Density History (${targetProd} · ${targetTank})`
          : `${targetProd} Complete Density Report`,
        periodLabel: `${res.rows[0].date} to ${res.rows[res.rows.length - 1].date}`,
        product: targetProd,
        tankNo: targetTank || 'All Tanks',
        fileName: `BPCL-Density-${targetProd}${targetTank ? `-${targetTank.replace(/\s+/g, '')}` : ''}-History.pdf`,
      });
      onToast?.(`Exported ${targetProd} Density Report (${res.rows.length} rows)`);
    } catch {
      onToast?.('Failed to export Density Report', 'error');
    }
  };

  const registerCell = (rowIdx: number, col: EditableDensCol) => (el: HTMLInputElement | null) => {
    const key = `${rowIdx}:${col}`;
    if (el) cellRefs.current.set(key, el);
    else cellRefs.current.delete(key);
  };

  const qfLiveDiff = useMemo(() => {
    const c9 = parseOptNum(qfRcpt15);
    const c10 = parseOptNum(qfMemo15);
    return c9 !== null && c10 !== null ? r2(c9 - c10) : null;
  }, [qfRcpt15, qfMemo15]);

  const yearOptions = Array.from({ length: 11 }, (_, i) => initialYear - 5 + i);

  const numInputClass =
    'w-full h-7 px-1.5 text-right font-mono-num text-[11px] bg-transparent hover:bg-sky-50/70 focus:bg-white focus:outline-none focus:ring-1 focus:ring-emerald-600 rounded-xs';

  return (
    <div className="space-y-3" data-enter-ignore="true">
      <div className="bg-white rounded-xl border border-slate-300 shadow-xs overflow-visible">
        {/* BPCL Density Register Header */}
        <div className="px-4 py-3 bg-[#0B192C] text-white rounded-t-xl flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-lg bg-amber-400/20 text-amber-300 flex items-center justify-center shrink-0">
              <Thermometer className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-[10px] font-extrabold uppercase tracking-widest px-2 py-0.5 rounded bg-amber-400 text-[#0B192C]">
                  BPCL · {product} · {tankNo}
                </span>
                <h2 className="text-sm sm:text-base font-extrabold tracking-tight">
                  DENSITY REGISTER
                </h2>
              </div>
              <p className="text-[11px] text-slate-300">
                Dealer Name &amp; Location: <strong className="text-white">Shridevi Agency, Velliyanai</strong> · 14-Column BPCL Format · Ctrl+S saves
              </p>
            </div>
          </div>

          {/* Controls: Product, Tank, Month/Year, Save, PDF, Excel, Reports */}
          <div className="flex flex-wrap items-center gap-2">
            {/* Product Toggle (EBMS / HSD) */}
            <div className="inline-flex rounded-lg bg-white/10 p-0.5 border border-white/15 text-xs font-bold">
              {(['EBMS', 'HSD'] as BpclDensityProduct[]).map((p) => (
                <button
                  key={p}
                  type="button"
                  onClick={() => handleProductChange(p)}
                  className={`px-2.5 py-1 rounded-md transition cursor-pointer ${
                    product === p ? 'bg-amber-400 text-[#0B192C]' : 'text-slate-200 hover:text-white'
                  }`}
                >
                  {p}
                </button>
              ))}
            </div>

            {/* Tank Selector + Add Tank */}
            <div className="inline-flex items-center bg-white/10 rounded-lg border border-white/15 px-1.5 py-0.5 gap-1">
              <select
                value={tankNo}
                onChange={(e) => setTankNo(e.target.value)}
                className="bg-transparent text-white text-xs font-bold py-1 focus:outline-none cursor-pointer"
              >
                {availableTanks.map((t) => (
                  <option key={t} value={t} className="text-slate-900">
                    {t}
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={handleAddTank}
                title="Add another tank"
                className="p-1 rounded hover:bg-white/15 text-emerald-300 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
              </button>
            </div>

            {/* Month / Year Navigator */}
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
                className="bg-transparent text-white text-xs font-bold px-1.5 py-1 focus:outline-none cursor-pointer"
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
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold shadow-xs transition cursor-pointer disabled:opacity-60 ${
                dirtyIds.size > 0
                  ? 'bg-emerald-500 hover:bg-emerald-600 text-white ring-2 ring-emerald-300/40'
                  : 'bg-emerald-600/90 hover:bg-emerald-600 text-white'
              }`}
            >
              <Save className="w-3.5 h-3.5" />
              {saving ? 'Saving...' : dirtyIds.size > 0 ? `Save Entry (${dirtyIds.size})` : 'Save Entry'}
            </button>

            <button
              type="button"
              onClick={handleExportMonthlyPDF}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold cursor-pointer"
            >
              <FileText className="w-3.5 h-3.5" /> PDF
            </button>

            <button
              type="button"
              onClick={handleExportMonthlyExcel}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-700 text-white text-xs font-semibold cursor-pointer"
            >
              <FileSpreadsheet className="w-3.5 h-3.5" /> Excel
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
                <div className="absolute right-0 mt-1.5 w-60 bg-white text-slate-800 rounded-xl border border-slate-200 shadow-lg py-1 z-40 text-xs">
                  <button
                    type="button"
                    onClick={handleExportMonthlyPDF}
                    className="w-full text-left px-3.5 py-2 hover:bg-slate-50 font-semibold cursor-pointer"
                  >
                    Monthly Density Register ({periodLabel})
                  </button>
                  <button
                    type="button"
                    onClick={() => handleExportProductReport('EBMS')}
                    className="w-full text-left px-3.5 py-2 hover:bg-slate-50 font-semibold cursor-pointer"
                  >
                    EBMS Density Report (All Dates)
                  </button>
                  <button
                    type="button"
                    onClick={() => handleExportProductReport('HSD')}
                    className="w-full text-left px-3.5 py-2 hover:bg-slate-50 font-semibold cursor-pointer"
                  >
                    HSD Density Report (All Dates)
                  </button>
                  <button
                    type="button"
                    onClick={() => handleExportProductReport(product, tankNo)}
                    className="w-full text-left px-3.5 py-2 hover:bg-slate-50 font-semibold cursor-pointer"
                  >
                    Tank-wise History ({product} · {tankNo})
                  </button>
                  <button
                    type="button"
                    onClick={handleExportMonthlyExcel}
                    className="w-full text-left px-3.5 py-2 hover:bg-slate-50 font-semibold cursor-pointer"
                  >
                    Export Excel ({periodLabel})
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Compact Utility Bar */}
        <div className="px-4 py-2 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setShowQuickForm((v) => !v)}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-[11px] font-bold cursor-pointer ${
                showQuickForm
                  ? 'bg-emerald-600 text-white border-emerald-600'
                  : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-100'
              }`}
            >
              <ClipboardEdit className="w-3.5 h-3.5" />
              {showQuickForm ? 'Hide Daily Entry Form' : 'Daily Entry Form'}
            </button>
            <span className="text-[11px] text-slate-500">
              Col 11 auto-calculates <strong className="text-slate-700">Col 9 − Col 10</strong> · All 15°C values preserved as entered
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

        {/* Collapsible Quick Daily Entry Form */}
        {showQuickForm && (
          <form
            onSubmit={handleQuickFormSubmit}
            className="p-4 bg-slate-50/80 border-b border-slate-200 space-y-3 text-xs"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-3">
                <label className="font-bold text-slate-700">Date:</label>
                <input
                  type="date"
                  required
                  value={quickDate}
                  onChange={(e) => setQuickDate(e.target.value)}
                  className="px-2.5 py-1 rounded-lg border border-slate-300 bg-white font-semibold"
                />
                <label className="inline-flex items-center gap-1.5 font-semibold text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={qfNewReceiptRow}
                    onChange={(e) => setQfNewReceiptRow(e.target.checked)}
                    className="rounded border-slate-300"
                  />
                  Add as additional receipt row on this date
                </label>
              </div>
              <button
                type="submit"
                disabled={saving}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-bold cursor-pointer"
              >
                <Save className="w-3.5 h-3.5" /> Save Daily Density
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-3">
              {/* A. Morning Density */}
              <div className="bg-white p-3 rounded-lg border border-slate-200 space-y-2">
                <div className="text-[10px] font-extrabold uppercase tracking-wider text-[#0B192C]">
                  A. Morning Density Observed (2–4)
                </div>
                <div className="grid grid-cols-3 gap-1.5">
                  <input
                    type="number"
                    step="0.01"
                    disabled={qfNewReceiptRow}
                    value={qfMorningDensity}
                    onChange={(e) => setQfMorningDensity(e.target.value)}
                    placeholder="Density"
                    className="px-2 py-1.5 rounded border border-slate-200 font-mono-num disabled:bg-slate-100"
                  />
                  <input
                    type="number"
                    step="0.01"
                    disabled={qfNewReceiptRow}
                    value={qfMorningTemp}
                    onChange={(e) => setQfMorningTemp(e.target.value)}
                    placeholder="Temp °C"
                    className="px-2 py-1.5 rounded border border-slate-200 font-mono-num disabled:bg-slate-100"
                  />
                  <input
                    type="number"
                    step="0.01"
                    disabled={qfNewReceiptRow}
                    value={qfMorning15}
                    onChange={(e) => setQfMorning15(e.target.value)}
                    placeholder="@ 15°C"
                    className="px-2 py-1.5 rounded border border-slate-200 font-mono-num disabled:bg-slate-100"
                  />
                </div>
              </div>

              {/* B. Receipts */}
              <div className="bg-white p-3 rounded-lg border border-slate-200 space-y-2">
                <div className="text-[10px] font-extrabold uppercase tracking-wider text-[#0B192C]">
                  B. Receipts (5–8)
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  <input
                    type="text"
                    value={qfInvoice}
                    onChange={(e) => setQfInvoice(e.target.value)}
                    placeholder="Invoice No."
                    className="px-2 py-1.5 rounded border border-slate-200 font-mono-num"
                  />
                  <input
                    type="number"
                    step="0.01"
                    value={qfQty}
                    onChange={(e) => setQfQty(e.target.value)}
                    placeholder="Qty (Litres)"
                    className="px-2 py-1.5 rounded border border-slate-200 font-mono-num"
                  />
                  <input
                    type="number"
                    step="0.01"
                    value={qfRcptDens}
                    onChange={(e) => setQfRcptDens(e.target.value)}
                    placeholder="Obs. Density"
                    className="px-2 py-1.5 rounded border border-slate-200 font-mono-num"
                  />
                  <input
                    type="number"
                    step="0.01"
                    value={qfRcptTemp}
                    onChange={(e) => setQfRcptTemp(e.target.value)}
                    placeholder="Temp °C"
                    className="px-2 py-1.5 rounded border border-slate-200 font-mono-num"
                  />
                </div>
              </div>

              {/* C. As Per Cash Memo */}
              <div className="bg-white p-3 rounded-lg border border-slate-200 space-y-2">
                <div className="text-[10px] font-extrabold uppercase tracking-wider text-[#0B192C]">
                  C. As Per Cash Memo (9–11)
                </div>
                <div className="grid grid-cols-3 gap-1.5">
                  <input
                    type="number"
                    step="0.01"
                    value={qfRcpt15}
                    onChange={(e) => setQfRcpt15(e.target.value)}
                    placeholder="Col 9 (15°C)"
                    className="px-2 py-1.5 rounded border border-slate-200 font-mono-num"
                  />
                  <input
                    type="number"
                    step="0.01"
                    value={qfMemo15}
                    onChange={(e) => setQfMemo15(e.target.value)}
                    placeholder="Col 10 (15°C)"
                    className="px-2 py-1.5 rounded border border-slate-200 font-mono-num"
                  />
                  <div className="px-2 py-1.5 rounded border border-slate-200 bg-slate-50 font-mono-num font-bold text-right">
                    {qfLiveDiff !== null ? fmtDiff(qfLiveDiff) : 'Diff'}
                  </div>
                </div>
              </div>

              {/* D. After Decantation */}
              <div className="bg-white p-3 rounded-lg border border-slate-200 space-y-2">
                <div className="text-[10px] font-extrabold uppercase tracking-wider text-[#0B192C]">
                  D. After Decantation Density (12–14)
                </div>
                <div className="grid grid-cols-3 gap-1.5">
                  <input
                    type="number"
                    step="0.01"
                    value={qfAfterDens}
                    onChange={(e) => setQfAfterDens(e.target.value)}
                    placeholder="Obs. Dens"
                    className="px-2 py-1.5 rounded border border-slate-200 font-mono-num"
                  />
                  <input
                    type="number"
                    step="0.01"
                    value={qfAfterTemp}
                    onChange={(e) => setQfAfterTemp(e.target.value)}
                    placeholder="Temp °C"
                    className="px-2 py-1.5 rounded border border-slate-200 font-mono-num"
                  />
                  <input
                    type="number"
                    step="0.01"
                    value={qfAfter15}
                    onChange={(e) => setQfAfter15(e.target.value)}
                    placeholder="@ 15°C"
                    className="px-2 py-1.5 rounded border border-slate-200 font-mono-num"
                  />
                </div>
                <label className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-amber-900 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={qf50LSold}
                    onChange={(e) => setQf50LSold(e.target.checked)}
                    className="rounded border-amber-400"
                  />
                  50-litre sale condition met (To be recorded after selling 50 litres)
                </label>
              </div>
            </div>
          </form>
        )}

        {/* Collapsible Month History Panel */}
        {showHistoryPanel && (
          <div className="px-4 py-3 bg-slate-50 border-b border-slate-200">
            <div className="flex items-center justify-between mb-2">
              <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-700">
                Month-wise Density History ({product} · {tankNo})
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
              <div className="text-xs text-slate-400 py-2">No saved monthly records yet.</div>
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
                      <div className="font-bold text-slate-900">
                        {MONTH_NAMES[(mm || 1) - 1]} {my}
                      </div>
                      <div className="text-[11px] text-slate-600 mt-0.5 font-mono-num">
                        {m.entriesCount} entries · {m.receiptCount} receipts ({m.totalReceiptQty} L)
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* Collapsible Audit Log Panel */}
        {showAuditPanel && (
          <div className="px-4 py-3 bg-slate-50 border-b border-slate-200 max-h-52 overflow-y-auto">
            <div className="flex items-center justify-between mb-2">
              <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-700">
                Density Register Audit History ({product} · {tankNo} · {periodLabel})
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
              <div className="text-xs text-slate-400 py-2">No audit logs for {periodLabel}.</div>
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
                          log.action === 'delete'
                            ? 'bg-rose-100 text-rose-800'
                            : log.action === 'create'
                            ? 'bg-emerald-100 text-emerald-800'
                            : 'bg-sky-100 text-sky-800'
                        }`}
                      >
                        {log.action}
                      </span>
                      <span className="text-slate-700">{log.summary}</span>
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

        {/* 14-COLUMN BPCL DENSITY REGISTER TABLE (Common X/Y Scroll Container for Mac Safari & Chrome) */}
        <div className="w-full overflow-x-auto overflow-y-auto max-h-[70vh] relative">
          <table className="w-max min-w-[1520px] table-fixed border-separate border-spacing-0 text-[11px] bg-white">
            <colgroup>
              <col className="w-[126px]" />
              <col className="w-[88px]" />
              <col className="w-[82px]" />
              <col className="w-[104px]" />
              <col className="w-[120px]" />
              <col className="w-[96px]" />
              <col className="w-[96px]" />
              <col className="w-[84px]" />
              <col className="w-[106px]" />
              <col className="w-[106px]" />
              <col className="w-[104px]" />
              <col className="w-[96px]" />
              <col className="w-[84px]" />
              <col className="w-[106px]" />
              <col className="w-[74px]" />
            </colgroup>
            <thead className="text-white select-none">
              {/* Row 1: Grouped Headers (scroll horizontally in lockstep with their columns) */}
              <tr className="h-7 text-[10px] font-extrabold uppercase tracking-wider">
                <th
                  colSpan={4}
                  className="sticky top-0 z-20 h-7 bg-[#0B192C] border-b border-r-2 border-b-slate-600 border-r-slate-500 px-2 py-1 text-center whitespace-nowrap"
                >
                  A. Morning Density Observed (1–4)
                </th>
                <th
                  colSpan={4}
                  className="sticky top-0 z-20 h-7 bg-[#14304E] border-b border-r-2 border-b-slate-600 border-r-amber-400/80 px-2 py-1 text-center whitespace-nowrap"
                >
                  B. Receipts (5–8)
                </th>
                <th
                  colSpan={3}
                  className="sticky top-0 z-20 h-7 bg-[#0B192C] border-b border-r-2 border-b-slate-600 border-r-slate-500 px-2 py-1 text-center whitespace-nowrap"
                >
                  C. As Per Cash Memo (9–11)
                </th>
                <th
                  colSpan={4}
                  className="sticky top-0 z-20 h-7 bg-[#14304E] border-b border-r border-slate-600 px-2 py-1 text-center whitespace-nowrap"
                >
                  D. After Decantation Density (12–14)
                </th>
              </tr>

              {/* Row 2: All 14 BPCL Column Headers + 50L Sale Check */}
              <tr className="h-9 bg-[#132948] text-[10px] font-bold">
                <th className="sticky top-7 left-0 z-30 h-9 bg-[#0B192C] border-b border-r border-slate-600 px-2 py-1 text-left whitespace-nowrap">
                  1. Date
                </th>
                <th className="sticky top-7 z-20 h-9 bg-[#132948] border-b border-r border-slate-600 px-1.5 py-1 text-right">
                  2. Density
                </th>
                <th className="sticky top-7 z-20 h-9 bg-[#132948] border-b border-r border-slate-600 px-1.5 py-1 text-right">
                  3. Temperature
                </th>
                <th className="sticky top-7 z-20 h-9 bg-[#132948] border-b border-r-2 border-b-slate-600 border-r-slate-500 px-1.5 py-1 text-right leading-tight">
                  4. Density @ 15°C
                </th>

                <th className="sticky top-7 z-20 h-9 bg-[#132948] border-b border-r border-slate-600 px-1.5 py-1 text-left">
                  5. Invoice No.
                </th>
                <th className="sticky top-7 z-20 h-9 bg-[#132948] border-b border-r border-slate-600 px-1.5 py-1 text-right">
                  6. Qty (Litres)
                </th>
                <th className="sticky top-7 z-20 h-9 bg-[#132948] border-b border-r border-slate-600 px-1.5 py-1 text-right leading-tight">
                  7. Obs. Density
                </th>
                <th className="sticky top-7 z-20 h-9 bg-[#132948] border-b border-r-2 border-b-slate-600 border-r-amber-400/80 px-1.5 py-1 text-right">
                  8. Temp
                </th>

                <th className="sticky top-7 z-20 h-9 bg-[#132948] border-b border-r border-slate-600 px-1.5 py-1 text-right leading-tight">
                  9. Density @ 15°C
                </th>
                <th className="sticky top-7 z-20 h-9 bg-[#132948] border-b border-r border-slate-600 px-1.5 py-1 text-right leading-tight">
                  10. Density at 15°C
                </th>
                <th className="sticky top-7 z-20 h-9 bg-[#0F233D] border-b border-r-2 border-b-slate-600 border-r-slate-500 px-1.5 py-1 text-right leading-tight">
                  11. Diff (9 − 10)
                </th>

                <th className="sticky top-7 z-20 h-9 bg-[#132948] border-b border-r border-slate-600 px-1.5 py-1 text-right leading-tight">
                  12. Obs. Density
                </th>
                <th className="sticky top-7 z-20 h-9 bg-[#132948] border-b border-r border-slate-600 px-1.5 py-1 text-right">
                  13. Temp
                </th>
                <th className="sticky top-7 z-20 h-9 bg-[#132948] border-b border-r border-slate-600 px-1.5 py-1 text-right leading-tight">
                  14. Density @ 15°C
                </th>
                <th className="sticky top-7 z-20 h-9 bg-[#132948] border-b border-r border-slate-600 px-1 py-1 text-center leading-tight">
                  50L Sold
                </th>
              </tr>
            </thead>

            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={15} className="py-10 text-center text-slate-400 text-xs">
                    Loading BPCL Density Register ({product} · {tankNo} · {periodLabel})...
                  </td>
                </tr>
              ) : (
                rows.map((row, rowIdx) => {
                  const dayNum = Number(row.date.slice(8, 10));
                  const isDirty = dirtyIds.has(row.id);
                  const isExtraReceipt = row.entrySeq > 1;
                  const rowBg = isDirty
                    ? 'bg-amber-50/60'
                    : isExtraReceipt
                    ? 'bg-sky-50/35'
                    : rowIdx % 2 === 1
                    ? 'bg-slate-50/40'
                    : 'bg-white';

                  return (
                    <tr key={row.id} className={`${rowBg} hover:bg-sky-50/40`}>
                      {/* 1. Sticky Date Column */}
                      <td
                        className={`sticky left-0 z-10 border-b border-r border-slate-200 px-2 py-0.5 whitespace-nowrap ${
                          isDirty
                            ? 'bg-amber-50'
                            : isExtraReceipt
                            ? 'bg-sky-50'
                            : rowIdx % 2 === 1
                            ? 'bg-slate-50'
                            : 'bg-white'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-1">
                          <span className="font-mono-num font-bold text-slate-800">
                            {isExtraReceipt
                              ? `↳ #${row.entrySeq}`
                              : `${String(dayNum).padStart(2, '0')} ${SHORT_MONTHS[month - 1]}`}
                          </span>
                          <div className="flex items-center gap-0.5">
                            {isDirty ? (
                              <span
                                title="Unsaved changes"
                                className="w-2 h-2 rounded-full bg-amber-500 inline-block mr-0.5"
                              />
                            ) : row.exists ? (
                              <CheckCircle2 className="w-3 h-3 text-emerald-600 mr-0.5" />
                            ) : null}
                            {!isExtraReceipt && (
                              <button
                                type="button"
                                onClick={() => handleAddReceiptRow(row.date)}
                                title={`Add another receipt row for ${row.date}`}
                                className="p-0.5 text-slate-400 hover:text-emerald-600 cursor-pointer"
                              >
                                <Plus className="w-3 h-3" />
                              </button>
                            )}
                            {!isExtraReceipt && (
                              <button
                                type="button"
                                onClick={() => handleExportDailyPDF(row)}
                                title={`Daily Density PDF (${row.date})`}
                                className="p-0.5 text-slate-400 hover:text-rose-600 cursor-pointer"
                              >
                                <FileText className="w-3 h-3" />
                              </button>
                            )}
                            {(row.exists || isExtraReceipt) && (
                              <button
                                type="button"
                                onClick={() => handleDeleteRow(row)}
                                title="Delete entry"
                                className="p-0.5 text-slate-300 hover:text-rose-600 cursor-pointer"
                              >
                                <Trash2 className="w-3 h-3" />
                              </button>
                            )}
                          </div>
                        </div>
                      </td>

                      {/* 2-4. Morning Density Observed (disabled on extra receipt sub-rows) */}
                      <td className="border-b border-r border-slate-200 px-0.5 py-0.5">
                        <input
                          ref={registerCell(rowIdx, 'morningDensity')}
                          type="number"
                          step="0.01"
                          disabled={isExtraReceipt}
                          value={row.morningDensity ?? ''}
                          onChange={(e) => updateCell(rowIdx, 'morningDensity', e.target.value)}
                          onKeyDown={(e) => handleCellKeyDown(e, rowIdx, 'morningDensity')}
                          className={`${numInputClass} disabled:bg-slate-100/60`}
                        />
                      </td>
                      <td className="border-b border-r border-slate-200 px-0.5 py-0.5">
                        <input
                          ref={registerCell(rowIdx, 'morningTemp')}
                          type="number"
                          step="0.01"
                          disabled={isExtraReceipt}
                          value={row.morningTemp ?? ''}
                          onChange={(e) => updateCell(rowIdx, 'morningTemp', e.target.value)}
                          onKeyDown={(e) => handleCellKeyDown(e, rowIdx, 'morningTemp')}
                          className={`${numInputClass} disabled:bg-slate-100/60`}
                        />
                      </td>
                      <td className="border-b border-r-2 border-b-slate-200 border-r-slate-300 px-0.5 py-0.5">
                        <input
                          ref={registerCell(rowIdx, 'morningDensity15C')}
                          type="number"
                          step="0.01"
                          disabled={isExtraReceipt}
                          value={row.morningDensity15C ?? ''}
                          onChange={(e) => updateCell(rowIdx, 'morningDensity15C', e.target.value)}
                          onKeyDown={(e) => handleCellKeyDown(e, rowIdx, 'morningDensity15C')}
                          className={`${numInputClass} font-bold text-slate-900 disabled:bg-slate-100/60`}
                        />
                      </td>

                      {/* 5-8. Receipts */}
                      <td className="border-b border-r border-slate-200 px-0.5 py-0.5">
                        <input
                          ref={registerCell(rowIdx, 'invoiceNumber')}
                          type="text"
                          value={row.invoiceNumber}
                          onChange={(e) => updateCell(rowIdx, 'invoiceNumber', e.target.value)}
                          onKeyDown={(e) => handleCellKeyDown(e, rowIdx, 'invoiceNumber')}
                          className="w-full h-7 px-1.5 text-left font-mono-num text-[11px] bg-transparent hover:bg-sky-50/70 focus:bg-white focus:outline-none focus:ring-1 focus:ring-emerald-600 rounded-xs"
                        />
                      </td>
                      <td className="border-b border-r border-slate-200 px-0.5 py-0.5">
                        <input
                          ref={registerCell(rowIdx, 'receiptQty')}
                          type="number"
                          step="0.01"
                          value={row.receiptQty ?? ''}
                          onChange={(e) => updateCell(rowIdx, 'receiptQty', e.target.value)}
                          onKeyDown={(e) => handleCellKeyDown(e, rowIdx, 'receiptQty')}
                          className={numInputClass}
                        />
                      </td>
                      <td className="border-b border-r border-slate-200 px-0.5 py-0.5">
                        <input
                          ref={registerCell(rowIdx, 'receiptObservedDensity')}
                          type="number"
                          step="0.01"
                          value={row.receiptObservedDensity ?? ''}
                          onChange={(e) =>
                            updateCell(rowIdx, 'receiptObservedDensity', e.target.value)
                          }
                          onKeyDown={(e) => handleCellKeyDown(e, rowIdx, 'receiptObservedDensity')}
                          className={numInputClass}
                        />
                      </td>
                      <td className="border-b border-r-2 border-b-slate-200 border-r-amber-400/70 px-0.5 py-0.5">
                        <input
                          ref={registerCell(rowIdx, 'receiptTemp')}
                          type="number"
                          step="0.01"
                          value={row.receiptTemp ?? ''}
                          onChange={(e) => updateCell(rowIdx, 'receiptTemp', e.target.value)}
                          onKeyDown={(e) => handleCellKeyDown(e, rowIdx, 'receiptTemp')}
                          className={numInputClass}
                        />
                      </td>

                      {/* 9-11. As Per Cash Memo */}
                      <td className="border-b border-r border-slate-200 px-0.5 py-0.5">
                        <input
                          ref={registerCell(rowIdx, 'receiptDensity15C')}
                          type="number"
                          step="0.01"
                          value={row.receiptDensity15C ?? ''}
                          onChange={(e) => updateCell(rowIdx, 'receiptDensity15C', e.target.value)}
                          onKeyDown={(e) => handleCellKeyDown(e, rowIdx, 'receiptDensity15C')}
                          className={`${numInputClass} font-semibold`}
                        />
                      </td>
                      <td className="border-b border-r border-slate-200 px-0.5 py-0.5">
                        <input
                          ref={registerCell(rowIdx, 'cashMemoDensity15C')}
                          type="number"
                          step="0.01"
                          value={row.cashMemoDensity15C ?? ''}
                          onChange={(e) => updateCell(rowIdx, 'cashMemoDensity15C', e.target.value)}
                          onKeyDown={(e) => handleCellKeyDown(e, rowIdx, 'cashMemoDensity15C')}
                          className={`${numInputClass} font-semibold`}
                        />
                      </td>
                      <td
                        className={`border-b border-r-2 border-b-slate-200 border-r-slate-300 px-1.5 py-0.5 text-right font-mono-num font-extrabold bg-slate-50/90 ${
                          row.densityDifference === null
                            ? 'text-slate-400'
                            : row.densityDifference > 0.009
                            ? 'text-emerald-700'
                            : row.densityDifference < -0.009
                            ? 'text-rose-700'
                            : 'text-slate-600'
                        }`}
                      >
                        {fmtDiff(row.densityDifference)}
                      </td>

                      {/* 12-14. After Decantation Density */}
                      <td className="border-b border-r border-slate-200 px-0.5 py-0.5">
                        <input
                          ref={registerCell(rowIdx, 'afterDecantDensity')}
                          type="number"
                          step="0.01"
                          value={row.afterDecantDensity ?? ''}
                          onChange={(e) => updateCell(rowIdx, 'afterDecantDensity', e.target.value)}
                          onKeyDown={(e) => handleCellKeyDown(e, rowIdx, 'afterDecantDensity')}
                          className={numInputClass}
                        />
                      </td>
                      <td className="border-b border-r border-slate-200 px-0.5 py-0.5">
                        <input
                          ref={registerCell(rowIdx, 'afterDecantTemp')}
                          type="number"
                          step="0.01"
                          value={row.afterDecantTemp ?? ''}
                          onChange={(e) => updateCell(rowIdx, 'afterDecantTemp', e.target.value)}
                          onKeyDown={(e) => handleCellKeyDown(e, rowIdx, 'afterDecantTemp')}
                          className={numInputClass}
                        />
                      </td>
                      <td className="border-b border-r border-slate-200 px-0.5 py-0.5">
                        <input
                          ref={registerCell(rowIdx, 'afterDecantDensity15C')}
                          type="number"
                          step="0.01"
                          value={row.afterDecantDensity15C ?? ''}
                          onChange={(e) =>
                            updateCell(rowIdx, 'afterDecantDensity15C', e.target.value)
                          }
                          onKeyDown={(e) => handleCellKeyDown(e, rowIdx, 'afterDecantDensity15C')}
                          className={`${numInputClass} font-bold text-slate-900`}
                        />
                      </td>
                      <td className="border-b border-r border-slate-200 px-1 py-0.5 text-center">
                        <input
                          type="checkbox"
                          checked={row.after50LitresSold}
                          onChange={(e) => toggle50LSold(rowIdx, e.target.checked)}
                          title="Confirm 50-litre sale condition met before After Decantation Density"
                          className="rounded border-slate-300 text-emerald-600 focus:ring-emerald-500 cursor-pointer"
                        />
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Special BPCL Decantation Rule Note */}
        <div className="px-4 py-2.5 bg-amber-50/90 border-t border-amber-200 rounded-b-xl flex flex-wrap items-center justify-between gap-2 text-xs text-amber-950">
          <div className="flex items-center gap-2 font-semibold">
            <Info className="w-4 h-4 text-amber-600 shrink-0" />
            <span>
              <strong>After Decantation Density (Cols 12–14):</strong> To be recorded after selling
              50 litres.
            </span>
          </div>
          <span className="text-[11px] text-amber-800">
            Tick the <strong>50L Sold</strong> checkbox manually only after the 50-litre sale condition is met.
          </span>
        </div>
      </div>
    </div>
  );
};
