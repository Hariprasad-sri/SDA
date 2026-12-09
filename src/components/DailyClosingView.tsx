import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Printer,
  FileSpreadsheet,
  FileText,
  Lock,
  Unlock,
  Trash2,
  Fuel,
} from 'lucide-react';
import type {
  BunkSettings,
  DailyAccountRecord,
  DailyAccountSummary,
  DailyReconciliationModulesSnapshot,
  MaintenanceExpenseSummary,
} from '@shared/types';
import { calculateAutoDailyReconciliation } from '@shared/calculations';
import { api } from '@/lib/api';
import { formatDateDisplay, formatINR, formatLitres, formatNum } from '@/lib/format';
import { exportDailyClosingExcel, exportDailyClosingPDF } from '@/lib/exports';

interface DailyClosingViewProps {
  record: DailyAccountRecord;
  summary: DailyAccountSummary;
  settings: BunkSettings;
  allTimePendingCredit: number;
  maintenanceSummary: MaintenanceExpenseSummary | null;
  recordExists: boolean;
  onChangeRemarks: (remarks: string) => void;
  onToggleClosed: () => void;
  onDeleteDay: () => void;
}

export const DailyClosingView: React.FC<DailyClosingViewProps> = ({
  record,
  summary,
  settings,
  allTimePendingCredit,
  maintenanceSummary,
  recordExists,
  onChangeRemarks,
  onToggleClosed,
  onDeleteDay,
}) => {
  const [moduleSnap, setModuleSnap] = useState<DailyReconciliationModulesSnapshot | null>(null);

  const loadModuleSnap = useCallback((targetDate: string) => {
    api
      .getDailyReconciliationModules(targetDate)
      .then((res) => setModuleSnap(res))
      .catch(() => {});
  }, []);

  useEffect(() => {
    loadModuleSnap(record.date);
    const refresh = () => loadModuleSnap(record.date);
    window.addEventListener('shridevi:recon-modules-changed', refresh);
    window.addEventListener('focus', refresh);
    return () => {
      window.removeEventListener('shridevi:recon-modules-changed', refresh);
      window.removeEventListener('focus', refresh);
    };
  }, [record.date, loadModuleSnap]);

  const autoRecon = useMemo(
    () => calculateAutoDailyReconciliation(summary, moduleSnap, record.cashSales),
    [summary, moduleSnap, record.cashSales]
  );

  return (
    <div className="space-y-5">
      {/* Action Toolbar */}
      <div className="no-print bg-white rounded-2xl border border-slate-200 p-4 flex flex-wrap items-center justify-between gap-3 shadow-2xs">
        <div>
          <h2 className="text-base font-bold text-slate-900">
            Daily Closing Report — {formatDateDisplay(record.date)}
          </h2>
          <p className="text-xs text-slate-500">
            Automatically generated from daily meter readings, expenses &amp; settlements
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#0B192C] hover:bg-[#132948] text-white text-xs font-semibold transition cursor-pointer"
          >
            <Printer className="w-4 h-4" />
            Print Report
          </button>
          <button
            type="button"
            onClick={() => exportDailyClosingPDF(record, summary, settings, autoRecon)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold transition cursor-pointer"
          >
            <FileText className="w-4 h-4" />
            Export PDF
          </button>
          <button
            type="button"
            onClick={() => exportDailyClosingExcel(record, summary, settings, autoRecon)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold transition cursor-pointer"
          >
            <FileSpreadsheet className="w-4 h-4" />
            Export Excel
          </button>
          <button
            type="button"
            onClick={onToggleClosed}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border text-xs font-semibold transition cursor-pointer ${
              record.isClosed
                ? 'bg-slate-100 border-slate-300 text-slate-800 hover:bg-slate-200'
                : 'bg-amber-50 border-amber-300 text-amber-900 hover:bg-amber-100'
            }`}
          >
            {record.isClosed ? <Unlock className="w-4 h-4" /> : <Lock className="w-4 h-4" />}
            {record.isClosed ? 'Reopen Day' : 'Mark Closed'}
          </button>
          {recordExists && (
            <button
              type="button"
              onClick={onDeleteDay}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-rose-200 text-rose-600 hover:bg-rose-50 text-xs font-semibold transition cursor-pointer"
              title="Delete this day's record"
            >
              <Trash2 className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      {/* Printable Closing Sheet */}
      <div className="print-container bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
        {/* Letterhead */}
        <div className="bg-[#0B192C] text-white px-6 py-5 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <div className="w-11 h-11 rounded-xl bg-emerald-500 flex items-center justify-center shrink-0">
              <Fuel className="w-6 h-6 text-white" />
            </div>
            <div>
              <h1 className="text-xl font-extrabold tracking-wide uppercase">
                {settings.bunkName}
              </h1>
              <p className="text-xs text-slate-300">
                {settings.subtitle} · {settings.address}
              </p>
              <p className="text-[11px] text-slate-400 mt-0.5">
                GST: {settings.gstNumber} · Dealer Code: {settings.dealerCode} · Ph:{' '}
                {settings.phone}
              </p>
            </div>
          </div>

          <div className="text-right">
            <div className="text-xs font-bold uppercase tracking-widest text-emerald-400">
              Daily Accounts Closing Statement
            </div>
            <div className="text-lg font-extrabold mt-0.5">{formatDateDisplay(record.date)}</div>
            <div className="text-xs text-slate-300 mt-0.5">
              Status: <strong>{record.isClosed ? 'CLOSED' : 'OPEN'}</strong>
            </div>
          </div>
        </div>

        <div className="p-6 space-y-6">
          {/* Fuel Nozzle Readings Table */}
          <div className="print-break-avoid">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-2">
              1. Fuel Nozzle Meter Readings (MS &amp; HSD)
            </h3>
            <div className="overflow-x-auto border border-slate-200 rounded-xl">
              <table className="w-full text-xs sm:text-sm">
                <thead>
                  <tr className="bg-slate-50 text-slate-600 text-xs uppercase border-b border-slate-200">
                    <th className="py-2 px-3 text-left">Nozzle</th>
                    <th className="py-2 px-3 text-right">Opening</th>
                    <th className="py-2 px-3 text-right">Closing</th>
                    <th className="py-2 px-3 text-right">Litres Sold</th>
                    <th className="py-2 px-3 text-right">Price/L</th>
                    <th className="py-2 px-3 text-right">Sales Amount</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 font-mono-num">
                  {summary.msNozzles.map((n) => (
                    <tr key={n.nozzleCode}>
                      <td className="py-1.5 px-3 font-sans font-semibold text-slate-800">
                        {n.nozzleCode} (MS)
                      </td>
                      <td className="py-1.5 px-3 text-right">{formatNum(n.openingMeter)}</td>
                      <td className="py-1.5 px-3 text-right">{formatNum(n.closingMeter)}</td>
                      <td className="py-1.5 px-3 text-right font-semibold">
                        {formatNum(n.litresSold)} L
                      </td>
                      <td className="py-1.5 px-3 text-right">{formatINR(n.pricePerLitre)}</td>
                      <td className="py-1.5 px-3 text-right font-bold">{formatINR(n.salesAmount)}</td>
                    </tr>
                  ))}
                  <tr className="bg-emerald-50/70 font-bold text-emerald-950">
                    <td className="py-2 px-3 font-sans" colSpan={3}>
                      Total MS (Petrol) Sales
                    </td>
                    <td className="py-2 px-3 text-right">{formatLitres(summary.totalMsLitres)}</td>
                    <td />
                    <td className="py-2 px-3 text-right">{formatINR(summary.totalMsSales)}</td>
                  </tr>

                  {summary.hsdNozzles.map((n) => (
                    <tr key={n.nozzleCode}>
                      <td className="py-1.5 px-3 font-sans font-semibold text-slate-800">
                        {n.nozzleCode} (HSD)
                      </td>
                      <td className="py-1.5 px-3 text-right">{formatNum(n.openingMeter)}</td>
                      <td className="py-1.5 px-3 text-right">{formatNum(n.closingMeter)}</td>
                      <td className="py-1.5 px-3 text-right font-semibold">
                        {formatNum(n.litresSold)} L
                      </td>
                      <td className="py-1.5 px-3 text-right">{formatINR(n.pricePerLitre)}</td>
                      <td className="py-1.5 px-3 text-right font-bold">{formatINR(n.salesAmount)}</td>
                    </tr>
                  ))}
                  <tr className="bg-sky-50/70 font-bold text-slate-900">
                    <td className="py-2 px-3 font-sans" colSpan={3}>
                      Total HSD (Diesel) Sales
                    </td>
                    <td className="py-2 px-3 text-right">{formatLitres(summary.totalHsdLitres)}</td>
                    <td />
                    <td className="py-2 px-3 text-right">{formatINR(summary.totalHsdSales)}</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>

          {/* Two-Column Core Closing Statement */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 print-break-avoid">
            {/* Left: Sales & Expenses */}
            <div className="border border-slate-200 rounded-xl overflow-hidden">
              <div className="bg-slate-50 px-4 py-2.5 border-b border-slate-200 text-xs font-bold uppercase tracking-wider text-slate-700">
                2. Sales, Credit &amp; Expenses Summary
              </div>
              <div className="divide-y divide-slate-100 text-sm">
                <Row label="Total MS Sales" sub={formatLitres(summary.totalMsLitres)} value={formatINR(summary.totalMsSales)} />
                <Row label="Total HSD Sales" sub={formatLitres(summary.totalHsdLitres)} value={formatINR(summary.totalHsdSales)} />
                <Row label="Total 2T Oil Sales" sub={`${summary.twoTQtySold} units`} value={formatINR(summary.twoTOilSales)} />
                <Row label="Total Lubricants Sales" sub={`${summary.totalLubricantQty} units`} value={formatINR(summary.totalLubricantsSales)} />
                <Row
                  label="ALP Sales"
                  sub={`${formatLitres(summary.totalAlpQuantity)} · Recv ${formatINR(summary.totalAlpReceived, true)}`}
                  value={formatINR(summary.totalAlpSales)}
                />
                <Row
                  label="AdBlue Sales"
                  sub={`${formatLitres(summary.totalAdBlueQty)} · ${summary.adBlue.paymentMode} · Closing ${formatLitres(summary.adBlue.closingStock)}`}
                  value={formatINR(summary.totalAdBlueSales)}
                />
                <Row
                  label="Credit Bill Sales (Memo – Included in Fuel/Stock)"
                  sub={`${summary.creditBills.length} bills · No double counting`}
                  value={formatINR(summary.totalCreditBillsSales)}
                />
                <Row label="TOTAL SALES INCLUDING CREDIT" value={formatINR(summary.totalSales)} bold highlight />
                {maintenanceSummary && (
                  <>
                    <Row
                      label="Bunk Expenses Total"
                      sub="From Maintenance & Expenses"
                      value={formatINR(maintenanceSummary.bunkExpensesTotal)}
                    />
                    <Row
                      label="Staff Salary Total"
                      sub="Paid today in Staff Salary"
                      value={formatINR(maintenanceSummary.staffSalaryTotal)}
                    />
                    <Row
                      label="EB Bill Total"
                      sub="Paid today in EB Bill"
                      value={formatINR(maintenanceSummary.ebBillTotal)}
                    />
                    <Row
                      label="Total Maintenance & Expenses"
                      sub={
                        maintenanceSummary.includedInClosing
                          ? maintenanceSummary.duplicateSkippedCount > 0
                            ? `Included in closing (${maintenanceSummary.duplicateSkippedCount} duplicate skipped)`
                            : 'Included in Daily Closing totals'
                          : 'Memo only (toggle in Settings to include)'
                      }
                      value={formatINR(maintenanceSummary.totalMaintenanceExpenses)}
                      danger
                    />
                  </>
                )}
                <Row
                  label={
                    autoRecon.status === 'Excess'
                      ? 'Excess Amount'
                      : autoRecon.status === 'Matched'
                      ? 'Shortage Amount (Matched)'
                      : 'Shortage Amount'
                  }
                  sub={`Received Cash (${formatINR(autoRecon.receivedCash)}) − Reconciliation Balance (${formatINR(autoRecon.reconciliationBalance)})`}
                  value={
                    autoRecon.status === 'Matched'
                      ? '₹0.00'
                      : formatINR(autoRecon.shortageAbs)
                  }
                  bold
                  danger={autoRecon.status === 'Shortage'}
                  emerald={autoRecon.status === 'Matched'}
                />
              </div>
            </div>

            {/* Right: Collections, Credit Pending, Settlements & Difference */}
            <div className="border border-slate-200 rounded-xl overflow-hidden">
              <div className="bg-slate-50 px-4 py-2.5 border-b border-slate-200 text-xs font-bold uppercase tracking-wider text-slate-700">
                3. Actual Collections, Pending Credit &amp; Settlements
              </div>
              <div className="divide-y divide-slate-100 text-sm">
                <Row
                  label="Daily Expenses"
                  sub={`Cash ${formatINR(summary.cashExpenses, true)} · UPI ${formatINR(summary.upiExpenses, true)} · Bank ${formatINR(summary.bankExpenses, true)}`}
                  value={formatINR(summary.totalExpenses)}
                  danger
                />
                <Row
                  label="ALP Amount"
                  sub={
                    summary.totalAlpQuantity > 0
                      ? `${formatLitres(summary.totalAlpQuantity)} · Recv ${formatINR(summary.totalAlpReceived, true)}`
                      : 'Selected date ALP module total'
                  }
                  value={formatINR(autoRecon.alp)}
                />
                <Row
                  label="UFill Amount"
                  sub="Selected date UFill module total"
                  value={formatINR(autoRecon.ufill)}
                />
                <Row
                  label="PhonePe Calculator"
                  sub="Selected date PhonePe Calculator total"
                  value={formatINR(autoRecon.phonePeCalculator)}
                />
                <Row
                  label="Pine Labs POS"
                  sub="Selected date Pine Labs POS Entry total"
                  value={formatINR(autoRecon.pineLabsPos)}
                />
                <Row
                  label="Bank Entry"
                  sub="Selected date Bank Entry total"
                  value={formatINR(autoRecon.bankEntry)}
                />
                <Row
                  label="Pending Credit"
                  sub={`Credit Bills ${formatINR(summary.creditBalancePendingToday, true)} · ALP ${formatINR(summary.totalAlpPending, true)} · All-Time ${formatINR(allTimePendingCredit, true)}`}
                  value={formatINR(summary.totalPendingCreditToday)}
                  bold
                  danger
                />
              </div>
            </div>
          </div>

          {/* Closing Remarks */}
          <div className="print-break-avoid">
            <label className="block text-xs font-bold uppercase tracking-wider text-slate-500 mb-1.5">
              Closing Remarks
            </label>
            <textarea
              rows={3}
              value={record.closingRemarks}
              onChange={(e) => onChangeRemarks(e.target.value)}
              placeholder="Enter shift closing notes, tank dip observations, shortage explanation, or bank deposit reference..."
              className="no-print w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm focus:border-emerald-600 focus:outline-none"
            />
            <div className="print-only border border-slate-300 rounded-lg p-3 min-h-[48px] text-xs">
              {record.closingRemarks || 'No closing remarks recorded.'}
            </div>
          </div>

          {/* Print-only Signatures */}
          <div className="print-only pt-10 grid grid-cols-2 gap-16 text-center text-xs">
            <div className="border-t border-slate-500 pt-2 font-semibold">
              Bunk Manager Signature
            </div>
            <div className="border-t border-slate-500 pt-2 font-semibold">
              Proprietor / Auditor Signature
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

const Row: React.FC<{
  label: string;
  sub?: string;
  value: string;
  bold?: boolean;
  highlight?: boolean;
  emerald?: boolean;
  danger?: boolean;
}> = ({ label, sub, value, bold, highlight, emerald, danger }) => (
  <div
    className={`px-4 py-2.5 flex items-center justify-between gap-2 ${
      highlight ? 'bg-slate-900 text-white' : emerald ? 'bg-emerald-50/70' : ''
    }`}
  >
    <div className="min-w-0">
      <div className={bold ? 'font-bold' : 'font-medium text-slate-700'}>{label}</div>
      {sub && (
        <div className={`text-[11px] ${highlight ? 'text-slate-300' : 'text-slate-400'}`}>
          {sub}
        </div>
      )}
    </div>
    <div
      className={`font-mono-num shrink-0 ${bold ? 'font-extrabold text-base' : 'font-semibold'} ${
        highlight
          ? 'text-emerald-400'
          : emerald
          ? 'text-emerald-800'
          : danger
          ? 'text-rose-600'
          : 'text-slate-900'
      }`}
    >
      {value}
    </div>
  </div>
);
