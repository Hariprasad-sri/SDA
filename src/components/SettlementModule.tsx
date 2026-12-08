import React, { useEffect, useState } from 'react';
import { Smartphone, CreditCard, ShieldAlert, History, CheckCircle2 } from 'lucide-react';
import type {
  DailyAccountSummary,
  PhonePeSettlement,
  PineLabsSettlement,
} from '@shared/types';
import { api, type SettlementHistoryRow } from '@/lib/api';
import { formatINR } from '@/lib/format';

interface SettlementModuleProps {
  mode: 'upi' | 'card';
  date: string;
  phonePe: PhonePeSettlement;
  pineLabs: PineLabsSettlement;
  summary: DailyAccountSummary;
  onChangePhonePe: (next: PhonePeSettlement) => void;
  onChangePineLabs: (next: PineLabsSettlement) => void;
  onSelectDate?: (date: string) => void;
  showHistory?: boolean;
}

export const SettlementModule: React.FC<SettlementModuleProps> = ({
  mode,
  date,
  phonePe,
  pineLabs,
  summary,
  onChangePhonePe,
  onChangePineLabs,
  onSelectDate,
  showHistory = true,
}) => {
  const isUpi = mode === 'upi';
  const [history, setHistory] = useState<SettlementHistoryRow[]>([]);
  const [loadingHist, setLoadingHist] = useState(false);

  useEffect(() => {
    if (!showHistory) return;
    setLoadingHist(true);
    api
      .getSettlementHistory(20)
      .then((res) => setHistory(res.rows))
      .catch(() => {})
      .finally(() => setLoadingHist(false));
  }, [showHistory, date]);

  const yesterdaySales = isUpi ? phonePe.yesterdayUpiSales : pineLabs.yesterdayCardSales;
  const yesterdayReceived = isUpi ? phonePe.yesterdayUpiReceived : pineLabs.yesterdayCardReceived;
  const yesterdayPending = isUpi ? summary.yesterdayUpiPending : summary.yesterdayCardPending;
  const todaySales = isUpi ? phonePe.todayUpiSales : pineLabs.todayCardSales;
  const todayReceived = isUpi ? phonePe.todayUpiReceived : pineLabs.todayCardReceived;
  const todayPending = isUpi ? summary.todayUpiPending : summary.todayCardPending;
  const charges = isUpi ? phonePe.charges : pineLabs.charges;
  const totalPending = isUpi ? summary.totalUpiPending : summary.totalCardPending;
  const remarks = isUpi ? phonePe.remarks : pineLabs.remarks;

  const setField = (
    field: 'yesterdaySales' | 'yesterdayReceived' | 'todaySales' | 'todayReceived' | 'charges' | 'remarks',
    value: string
  ) => {
    const num = parseFloat(value) || 0;
    if (isUpi) {
      const map: Record<string, Partial<PhonePeSettlement>> = {
        yesterdaySales: { yesterdayUpiSales: num },
        yesterdayReceived: { yesterdayUpiReceived: num },
        todaySales: { todayUpiSales: num },
        todayReceived: { todayUpiReceived: num },
        charges: { charges: num },
        remarks: { remarks: value },
      };
      onChangePhonePe({ ...phonePe, ...map[field] });
    } else {
      const map: Record<string, Partial<PineLabsSettlement>> = {
        yesterdaySales: { yesterdayCardSales: num },
        yesterdayReceived: { yesterdayCardReceived: num },
        todaySales: { todayCardSales: num },
        todayReceived: { todayCardReceived: num },
        charges: { charges: num },
        remarks: { remarks: value },
      };
      onChangePineLabs({ ...pineLabs, ...map[field] });
    }
  };

  return (
    <div className="space-y-6">
      {/* Main Settlement Card */}
      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-2xs overflow-hidden">
        <div
          className={`px-5 py-4 text-white flex flex-wrap items-center justify-between gap-3 ${
            isUpi
              ? 'bg-gradient-to-r from-[#0B192C] via-[#1B1948] to-[#2B1F60]'
              : 'bg-gradient-to-r from-[#0B192C] via-[#0F2C4C] to-[#0B3B49]'
          }`}
        >
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-white/15 flex items-center justify-center">
              {isUpi ? <Smartphone className="w-5 h-5 text-emerald-300" /> : <CreditCard className="w-5 h-5 text-emerald-300" />}
            </div>
            <div>
              <h2 className="text-base font-bold">
                {isUpi ? 'PhonePe UPI Settlement Tracker' : 'Pine Labs Card Settlement Tracker'}
              </h2>
              <p className="text-xs text-slate-300">
                {isUpi
                  ? 'Tracks Yesterday UPI Pending Settlement separately from Today’s PhonePe UPI Sales'
                  : 'Tracks Yesterday Card Pending Settlement separately from Today’s Pine Labs Card Sales'}
              </p>
            </div>
          </div>

          <div className="rounded-xl bg-white/10 border border-white/15 px-4 py-2 text-right">
            <div className="text-[10px] uppercase tracking-wider text-emerald-300 font-bold">
              Total {isUpi ? 'UPI' : 'Card'} Pending Settlement
            </div>
            <div className="text-xl font-extrabold font-mono-num">{formatINR(totalPending)}</div>
          </div>
        </div>

        {/* Anti-Double-Counting Notice */}
        <div className="px-5 py-2.5 bg-amber-50/80 border-b border-amber-200/70 flex items-center gap-2.5 text-xs text-amber-900">
          <ShieldAlert className="w-4 h-4 text-amber-600 shrink-0" />
          <span>
            <strong>Accounting Rule:</strong> Yesterday&apos;s {isUpi ? 'UPI' : 'Card'} sales &amp;
            settlement received are tracked exclusively for bank reconciliation and are{' '}
            <strong>NOT counted in Today&apos;s Sales or Today&apos;s Collection</strong>. Only{' '}
            <strong>Today&apos;s {isUpi ? 'UPI' : 'Card'} Sales</strong> enters today&apos;s
            collection.
          </span>
        </div>

        <div className="p-5 grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Column 1: Yesterday Pending Settlement */}
          <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4 sm:p-5 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <div>
                <h3 className="text-sm font-bold text-slate-900">
                  1. Yesterday {isUpi ? 'UPI' : 'Card'} Settlement (T+1 Credit)
                </h3>
                <p className="text-xs text-slate-500">
                  Reconcile previous day&apos;s pending amount credited to bank today
                </p>
              </div>
              {yesterdaySales > 0 && yesterdayReceived === 0 && (
                <button
                  type="button"
                  onClick={() => setField('yesterdayReceived', String(yesterdaySales))}
                  className="text-xs font-semibold px-2.5 py-1 rounded-lg bg-emerald-600 text-white hover:bg-emerald-700 cursor-pointer"
                >
                  Mark Full Received
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Yesterday {isUpi ? 'UPI' : 'Card'} Sales (₹)
                </label>
                <input
                  type="number"
                  step="0.01"
                  value={yesterdaySales === 0 ? '' : yesterdaySales}
                  placeholder="0.00"
                  onChange={(e) => setField('yesterdaySales', e.target.value)}
                  className="w-full font-mono-num px-3.5 py-2.5 rounded-xl border border-slate-200 bg-white focus:border-emerald-600 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Yesterday Settlement Received (₹)
                </label>
                <input
                  type="number"
                  step="0.01"
                  value={yesterdayReceived === 0 ? '' : yesterdayReceived}
                  placeholder="0.00"
                  onChange={(e) => setField('yesterdayReceived', e.target.value)}
                  className="w-full font-mono-num px-3.5 py-2.5 rounded-xl border border-slate-200 bg-white focus:border-emerald-600 focus:outline-none"
                />
              </div>
            </div>

            <div className="rounded-xl bg-white border border-slate-200 px-4 py-3 flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
                Yesterday Pending {isUpi ? 'UPI' : 'Card'} Settlement
              </span>
              <span
                className={`text-base font-extrabold font-mono-num ${
                  yesterdayPending > 0.01 ? 'text-amber-700' : 'text-emerald-700'
                }`}
              >
                {formatINR(yesterdayPending)}
              </span>
            </div>
          </div>

          {/* Column 2: Today's Sales & Settlement */}
          <div className="rounded-2xl border border-emerald-200 bg-emerald-50/30 p-4 sm:p-5 space-y-4">
            <div className="border-b border-emerald-200/70 pb-3">
              <h3 className="text-sm font-bold text-slate-900">
                2. Today&apos;s {isUpi ? 'PhonePe UPI' : 'Pine Labs Card'} Sales &amp; Charges
              </h3>
              <p className="text-xs text-slate-500">
                Today&apos;s sales are counted automatically in Today&apos;s Collection
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Today&apos;s {isUpi ? 'UPI' : 'Card'} Sales (₹)
                </label>
                <input
                  type="number"
                  step="0.01"
                  value={todaySales === 0 ? '' : todaySales}
                  placeholder="0.00"
                  onChange={(e) => setField('todaySales', e.target.value)}
                  className="w-full font-mono-num font-bold px-3 py-2.5 rounded-xl border border-emerald-300 bg-white focus:border-emerald-600 focus:ring-2 focus:ring-emerald-500/20 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Received Today (₹)
                </label>
                <input
                  type="number"
                  step="0.01"
                  value={todayReceived === 0 ? '' : todayReceived}
                  placeholder="0.00"
                  onChange={(e) => setField('todayReceived', e.target.value)}
                  className="w-full font-mono-num px-3 py-2.5 rounded-xl border border-slate-200 bg-white focus:border-emerald-600 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  {isUpi ? 'UPI' : 'Pine Labs'} Charges (₹)
                </label>
                <input
                  type="number"
                  step="0.01"
                  value={charges === 0 ? '' : charges}
                  placeholder="0.00"
                  onChange={(e) => setField('charges', e.target.value)}
                  className="w-full font-mono-num px-3 py-2.5 rounded-xl border border-slate-200 bg-white focus:border-emerald-600 focus:outline-none"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="rounded-xl bg-white border border-slate-200 px-3.5 py-2.5">
                <div className="text-[11px] font-semibold text-slate-500">Today Pending</div>
                <div className="text-sm font-extrabold font-mono-num text-slate-900 mt-0.5">
                  {formatINR(todayPending)}
                </div>
              </div>
              <div className="rounded-xl bg-[#0B192C] text-white px-3.5 py-2.5">
                <div className="text-[11px] font-semibold text-emerald-300">
                  Net Pending (Carry Forward)
                </div>
                <div className="text-sm font-extrabold font-mono-num mt-0.5">
                  {formatINR(totalPending)}
                </div>
              </div>
            </div>
          </div>

          {/* Remarks */}
          <div className="lg:col-span-2">
            <label className="block text-xs font-semibold text-slate-600 mb-1">
              Settlement Remarks / Batch UTR Reference
            </label>
            <input
              type="text"
              value={remarks}
              onChange={(e) => setField('remarks', e.target.value)}
              placeholder={
                isUpi
                  ? 'e.g. PhonePe UTR reference, QR settlement timing...'
                  : 'e.g. Pine Labs Batch ID, POS terminal settlement note...'
              }
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm focus:border-emerald-600 focus:outline-none"
            />
          </div>
        </div>
      </div>

      {/* Historical Settlement Ledger */}
      {showHistory && (
        <div className="bg-white rounded-2xl border border-slate-200/80 shadow-2xs overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <History className="w-4 h-4 text-emerald-600" />
              <h3 className="text-sm font-bold text-slate-900">
                Recent {isUpi ? 'PhonePe UPI' : 'Pine Labs Card'} Settlement History
              </h3>
            </div>
            <span className="text-xs text-slate-500">Click any date to inspect or edit</span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-xs sm:text-sm">
              <thead>
                <tr className="bg-slate-50 text-slate-500 text-xs uppercase tracking-wider border-b border-slate-200">
                  <th className="py-3 px-4 text-left">Date</th>
                  <th className="py-3 px-3 text-right">Yest. Sales</th>
                  <th className="py-3 px-3 text-right">Yest. Recv.</th>
                  <th className="py-3 px-3 text-right">Yest. Pend.</th>
                  <th className="py-3 px-3 text-right">Today Sales</th>
                  <th className="py-3 px-3 text-right">Today Recv.</th>
                  <th className="py-3 px-3 text-right">Charges</th>
                  <th className="py-3 px-4 text-right">Total Pending</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 font-mono-num">
                {loadingHist ? (
                  <tr>
                    <td colSpan={8} className="py-6 text-center text-slate-400 font-sans">
                      Loading settlement ledger...
                    </td>
                  </tr>
                ) : history.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="py-6 text-center text-slate-400 font-sans">
                      No saved settlement records yet.
                    </td>
                  </tr>
                ) : (
                  history.map((row) => {
                    const data = isUpi ? row.phonePe : row.pineLabs;
                    const active = row.date === date;
                    return (
                      <tr
                        key={row.date}
                        onClick={() => onSelectDate?.(row.date)}
                        className={`cursor-pointer transition ${
                          active ? 'bg-emerald-50/70 font-semibold' : 'hover:bg-slate-50'
                        }`}
                      >
                        <td className="py-2.5 px-4 font-sans font-semibold text-slate-800 flex items-center gap-1.5">
                          <span>{row.date}</span>
                          {data.yesterdayPending <= 0.01 && (
                            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" />
                          )}
                        </td>
                        <td className="py-2.5 px-3 text-right">{formatINR(data.yesterdaySales)}</td>
                        <td className="py-2.5 px-3 text-right text-emerald-700">
                          {formatINR(data.yesterdayReceived)}
                        </td>
                        <td
                          className={`py-2.5 px-3 text-right ${
                            data.yesterdayPending > 0.01 ? 'text-amber-700 font-bold' : 'text-slate-400'
                          }`}
                        >
                          {formatINR(data.yesterdayPending)}
                        </td>
                        <td className="py-2.5 px-3 text-right font-semibold text-slate-900">
                          {formatINR(data.todaySales)}
                        </td>
                        <td className="py-2.5 px-3 text-right">{formatINR(data.todayReceived)}</td>
                        <td className="py-2.5 px-3 text-right text-rose-600">
                          {formatINR(data.charges)}
                        </td>
                        <td className="py-2.5 px-4 text-right font-bold text-[#0B192C]">
                          {formatINR(data.totalPending)}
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
};
