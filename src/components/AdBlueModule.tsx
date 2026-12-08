import React, { useEffect, useState } from 'react';
import { Beaker, AlertTriangle, History, RefreshCw } from 'lucide-react';
import {
  ADBLUE_PAYMENT_MODES,
  type AdBlueEntry,
  type AdBluePaymentMode,
  type CalculatedAdBlueEntry,
} from '@shared/types';
import { api } from '@/lib/api';
import { formatINR, formatLitres, formatNum } from '@/lib/format';

interface AdBlueModuleProps {
  date: string;
  entry: AdBlueEntry;
  calculated: CalculatedAdBlueEntry;
  lowStockThreshold: number;
  onChange: (next: AdBlueEntry) => void;
  onCarryForward?: () => void;
  onSelectDate?: (date: string) => void;
  showHistory?: boolean;
  onJumpToReports?: () => void;
}

export const AdBlueModule: React.FC<AdBlueModuleProps> = ({
  date,
  entry,
  calculated,
  lowStockThreshold,
  onChange,
  onCarryForward,
  onSelectDate,
  showHistory = false,
  onJumpToReports,
}) => {
  const [history, setHistory] = useState<CalculatedAdBlueEntry[]>([]);

  useEffect(() => {
    if (!showHistory) return;
    const end = date;
    const startObj = new Date(`${date}T00:00:00`);
    startObj.setDate(startObj.getDate() - 29);
    const start = startObj.toISOString().slice(0, 10);
    api
      .getAdBlueReport({ from: start, to: end })
      .then((res) => setHistory([...res.rows].reverse()))
      .catch(() => {});
  }, [showHistory, date]);

  const setNum = (field: 'openingStock' | 'stockReceived' | 'closingStock' | 'rate', val: string) => {
    onChange({ ...entry, date, [field]: parseFloat(val) || 0 });
  };

  return (
    <div className="space-y-6">
      {/* Main AdBlue Card */}
      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-2xs overflow-hidden">
        <div className="px-5 py-4 bg-gradient-to-r from-[#0B192C] via-[#0F2A4D] to-[#0C4A6E] text-white flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-sky-400/20 text-sky-300 flex items-center justify-center">
              <Beaker className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-bold">AdBlue Sales &amp; Stock Entry ({date})</h2>
              <p className="text-xs text-slate-300">
                Available = Opening + Received · Qty Sold = Available − Closing · Total = Qty × Rate
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            {onCarryForward && (
              <button
                type="button"
                onClick={onCarryForward}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-semibold text-white border border-white/15 cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5" /> Pull Prev Closing
              </button>
            )}
            <div className="rounded-xl bg-white/10 border border-white/15 px-4 py-2 text-right">
              <div className="text-[10px] uppercase tracking-wider text-sky-300 font-bold">
                AdBlue Sales Today
              </div>
              <div className="text-xl font-extrabold font-mono-num">
                {formatINR(calculated.totalSalesAmount)}
              </div>
            </div>
          </div>
        </div>

        {/* Low Stock / Negative Stock Alerts */}
        {calculated.isLowStock && (
          <div className="px-5 py-3 bg-amber-50 border-b border-amber-200 flex items-center justify-between gap-3 text-amber-900 text-xs sm:text-sm">
            <div className="flex items-center gap-2.5">
              <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0" />
              <span>
                <strong>Low AdBlue Stock Warning:</strong> Closing stock is{' '}
                <strong className="font-mono-num">{formatLitres(calculated.closingStock)}</strong>{' '}
                (threshold: {formatLitres(lowStockThreshold)}). Plan replenishment soon!
              </span>
            </div>
          </div>
        )}

        {calculated.hasNegativeStock && (
          <div className="px-5 py-3 bg-rose-50 border-b border-rose-200 flex items-center gap-2.5 text-rose-800 text-xs sm:text-sm">
            <AlertTriangle className="w-5 h-5 text-rose-600 shrink-0" />
            <span>
              <strong>Stock Mismatch:</strong> Closing Stock ({formatLitres(calculated.closingStock)})
              exceeds Available Stock ({formatLitres(calculated.availableStock)}). Please check
              Stock Received or Closing Stock.
            </span>
          </div>
        )}

        <div
          className="p-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4"
          data-enter-scope="adblue"
        >
          <div>
            <label className="block text-xs font-bold uppercase tracking-wider text-slate-500 mb-1.5">
              Opening Stock (L)
            </label>
            <input
              type="number"
              step="0.01"
              value={entry.openingStock === 0 ? '' : entry.openingStock}
              placeholder="0.00"
              onChange={(e) => setNum('openingStock', e.target.value)}
              className="w-full font-mono-num px-3.5 py-2.5 rounded-xl border border-slate-200 focus:border-emerald-600 focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-bold uppercase tracking-wider text-slate-500 mb-1.5">
              Stock Received (L)
            </label>
            <input
              type="number"
              step="0.01"
              value={entry.stockReceived === 0 ? '' : entry.stockReceived}
              placeholder="0.00"
              onChange={(e) => setNum('stockReceived', e.target.value)}
              className="w-full font-mono-num px-3.5 py-2.5 rounded-xl border border-slate-200 focus:border-emerald-600 focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-bold uppercase tracking-wider text-slate-500 mb-1.5">
              Available Stock (Auto)
            </label>
            <div className="w-full font-mono-num font-bold px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-slate-800">
              {formatLitres(calculated.availableStock)}
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold uppercase tracking-wider text-slate-500 mb-1.5">
              Closing Stock (L)
            </label>
            <input
              type="number"
              step="0.01"
              value={entry.closingStock === 0 ? '' : entry.closingStock}
              placeholder="0.00"
              onChange={(e) => setNum('closingStock', e.target.value)}
              className={`w-full font-mono-num font-bold px-3.5 py-2.5 rounded-xl border focus:outline-none ${
                calculated.isLowStock
                  ? 'border-amber-400 bg-amber-50/40'
                  : 'border-slate-200 focus:border-emerald-600'
              }`}
            />
          </div>

          <div>
            <label className="block text-xs font-bold uppercase tracking-wider text-slate-500 mb-1.5">
              Quantity Sold (Auto)
            </label>
            <div className="w-full font-mono-num font-extrabold px-3.5 py-2.5 rounded-xl border border-emerald-200 bg-emerald-50/60 text-emerald-900">
              {formatLitres(calculated.quantitySold)}
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold uppercase tracking-wider text-slate-500 mb-1.5">
              Rate Per Litre (₹)
            </label>
            <input
              type="number"
              step="0.01"
              value={entry.rate === 0 ? '' : entry.rate}
              placeholder="62.00"
              onChange={(e) => setNum('rate', e.target.value)}
              className="w-full font-mono-num px-3.5 py-2.5 rounded-xl border border-slate-200 focus:border-emerald-600 focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-bold uppercase tracking-wider text-slate-500 mb-1.5">
              Payment Mode
            </label>
            <select
              value={entry.paymentMode}
              onChange={(e) =>
                onChange({ ...entry, date, paymentMode: e.target.value as AdBluePaymentMode })
              }
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-white font-semibold text-sm focus:border-emerald-600 focus:outline-none"
            >
              {ADBLUE_PAYMENT_MODES.map((m) => (
                <option key={m} value={m}>
                  {m}
                </option>
              ))}
            </select>
          </div>

          <div className="rounded-xl bg-[#0B192C] text-white px-4 py-2.5 flex flex-col justify-center">
            <div className="text-[10px] font-bold uppercase tracking-wider text-emerald-400">
              Total AdBlue Sales
            </div>
            <div className="text-xl font-extrabold font-mono-num">
              {formatINR(calculated.totalSalesAmount)}
            </div>
          </div>

          <div className="sm:col-span-2 lg:col-span-4">
            <label className="block text-xs font-semibold text-slate-600 mb-1">Remarks</label>
            <input
              type="text"
              value={entry.remarks}
              onChange={(e) => onChange({ ...entry, date, remarks: e.target.value })}
              placeholder="e.g. Drum/tanker batch note, customer fleet note..."
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm focus:border-emerald-600 focus:outline-none"
            />
          </div>
        </div>
      </div>

      {/* AdBlue Stock History Table */}
      {showHistory && (
        <div className="bg-white rounded-2xl border border-slate-200/80 shadow-2xs overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <History className="w-4 h-4 text-sky-600" />
              <h3 className="text-sm font-bold text-slate-900">AdBlue Stock &amp; Sales History</h3>
            </div>
            {onJumpToReports && (
              <button
                type="button"
                onClick={onJumpToReports}
                className="text-xs font-semibold text-emerald-700 hover:underline cursor-pointer"
              >
                Full AdBlue Stock &amp; Monthly Reports →
              </button>
            )}
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-xs sm:text-sm">
              <thead>
                <tr className="bg-slate-50 text-slate-500 text-xs uppercase border-b border-slate-200">
                  <th className="py-3 px-4 text-left">Date</th>
                  <th className="py-3 px-3 text-right">Opening</th>
                  <th className="py-3 px-3 text-right">Received</th>
                  <th className="py-3 px-3 text-right">Available</th>
                  <th className="py-3 px-3 text-right">Closing</th>
                  <th className="py-3 px-3 text-right">Qty Sold</th>
                  <th className="py-3 px-3 text-right">Rate</th>
                  <th className="py-3 px-3 text-center">Mode</th>
                  <th className="py-3 px-4 text-right">Total Sales</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 font-mono-num">
                {history.length === 0 ? (
                  <tr>
                    <td colSpan={9} className="py-6 text-center text-slate-400 font-sans">
                      No AdBlue history recorded yet.
                    </td>
                  </tr>
                ) : (
                  history.map((r) => (
                    <tr
                      key={r.date}
                      onClick={() => onSelectDate?.(r.date)}
                      className={`cursor-pointer ${
                        r.date === date ? 'bg-sky-50/70 font-semibold' : 'hover:bg-slate-50'
                      }`}
                    >
                      <td className="py-2.5 px-4 font-sans font-semibold text-slate-800">
                        {r.date}
                        {r.isLowStock && (
                          <span className="ml-2 px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 text-[10px] font-bold">
                            LOW
                          </span>
                        )}
                      </td>
                      <td className="py-2.5 px-3 text-right">{formatNum(r.openingStock)} L</td>
                      <td className="py-2.5 px-3 text-right text-emerald-700">
                        {r.stockReceived > 0 ? `+${formatNum(r.stockReceived)} L` : '—'}
                      </td>
                      <td className="py-2.5 px-3 text-right">{formatNum(r.availableStock)} L</td>
                      <td className="py-2.5 px-3 text-right font-semibold">
                        {formatNum(r.closingStock)} L
                      </td>
                      <td className="py-2.5 px-3 text-right font-bold text-sky-800">
                        {formatNum(r.quantitySold)} L
                      </td>
                      <td className="py-2.5 px-3 text-right">{formatINR(r.rate)}</td>
                      <td className="py-2.5 px-3 text-center font-sans">
                        <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 text-[11px] font-semibold">
                          {r.paymentMode}
                        </span>
                      </td>
                      <td className="py-2.5 px-4 text-right font-bold text-slate-900">
                        {formatINR(r.totalSalesAmount)}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};
