import React, { useEffect, useState } from 'react';
import { Fuel, Droplets, AlertTriangle, RefreshCw, Tag } from 'lucide-react';
import type { CalculatedFuelNozzle, FuelNozzleEntry, FuelType } from '@shared/types';
import { formatINR, formatLitres, formatNum } from '@/lib/format';

interface FuelNozzlesModuleProps {
  fuelType: FuelType;
  entries: FuelNozzleEntry[];
  calculated: CalculatedFuelNozzle[];
  totalLitres: number;
  totalSales: number;
  defaultPrice: number;
  onChange: (updated: FuelNozzleEntry[]) => void;
  onCarryForward?: () => void;
  compact?: boolean;
}

export const FuelNozzlesModule: React.FC<FuelNozzlesModuleProps> = ({
  fuelType,
  entries,
  calculated,
  totalLitres,
  totalSales,
  defaultPrice,
  onChange,
  onCarryForward,
  compact = false,
}) => {
  const isMS = fuelType === 'MS';
  const [bulkPrice, setBulkPrice] = useState<string>(String(entries[0]?.pricePerLitre ?? defaultPrice));

  useEffect(() => {
    const nextPrice = entries[0]?.pricePerLitre ?? defaultPrice;
    setBulkPrice(String(nextPrice));
  }, [entries[0]?.pricePerLitre, defaultPrice]);

  const updateField = (idx: number, field: keyof FuelNozzleEntry, rawVal: string) => {
    const val = rawVal === '' ? 0 : parseFloat(rawVal);
    const next = entries.map((item, i) =>
      i === idx ? { ...item, [field]: Number.isFinite(val) ? val : 0 } : item
    );
    onChange(next);
  };

  const applyBulkPrice = () => {
    const price = parseFloat(bulkPrice);
    if (!Number.isFinite(price) || price < 0) return;
    onChange(entries.map((item) => ({ ...item, pricePerLitre: price })));
  };

  return (
    <div className="bg-white rounded-2xl border border-slate-200/80 shadow-2xs overflow-hidden">
      {/* Header */}
      <div
        className={`px-5 py-4 flex flex-wrap items-center justify-between gap-3 border-b ${
          isMS
            ? 'bg-gradient-to-r from-[#0B192C] to-[#132C4A] text-white border-slate-800'
            : 'bg-gradient-to-r from-[#0F2744] to-[#17395E] text-white border-slate-800'
        }`}
      >
        <div className="flex items-center gap-3">
          <div
            className={`w-10 h-10 rounded-xl flex items-center justify-center ${
              isMS ? 'bg-emerald-500/20 text-emerald-300' : 'bg-sky-500/20 text-sky-300'
            }`}
          >
            {isMS ? <Fuel className="w-5 h-5" /> : <Droplets className="w-5 h-5" />}
          </div>
          <div>
            <h2 className="text-base font-bold">
              {isMS ? 'MS (Petrol) Sales – 4 Nozzles' : 'HSD (Diesel) Sales – 4 Nozzles'}
            </h2>
            <p className="text-xs text-slate-300">
              Litres Sold = Closing Meter − Opening Meter · Amount = Litres × Price/L
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Quick Apply Price to all 4 nozzles */}
          <div className="flex items-center bg-white/10 rounded-xl p-1 border border-white/15">
            <Tag className="w-3.5 h-3.5 text-emerald-300 ml-2 mr-1" />
            <input
              type="number"
              step="0.01"
              data-enter-ignore="true"
              value={bulkPrice}
              onChange={(e) => setBulkPrice(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  applyBulkPrice();
                }
              }}
              className="w-20 bg-transparent text-xs font-mono-num text-white px-1 focus:outline-none"
              placeholder="Rate"
            />
            <button
              type="button"
              onClick={applyBulkPrice}
              className="px-2.5 py-1 rounded-lg bg-emerald-500 hover:bg-emerald-600 text-white text-xs font-semibold transition cursor-pointer"
            >
              Apply All 4
            </button>
          </div>

          {onCarryForward && !compact && (
            <button
              type="button"
              onClick={onCarryForward}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-semibold text-white border border-white/15 transition cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              Pull Yesterday Closing
            </button>
          )}
        </div>
      </div>

      {/* Responsive Table */}
      <div className="overflow-x-auto" data-enter-scope="fuel-nozzles">
        <table className="w-full text-sm">
          <thead>
            <tr className="bg-slate-50 text-slate-500 text-xs uppercase tracking-wider border-b border-slate-200">
              <th className="py-3 px-4 text-left font-bold">Nozzle</th>
              <th className="py-3 px-4 text-right font-bold">Opening Meter</th>
              <th className="py-3 px-4 text-right font-bold">Closing Meter</th>
              <th className="py-3 px-4 text-right font-bold">Total Litres (Auto)</th>
              <th className="py-3 px-4 text-right font-bold">Price / Litre (₹)</th>
              <th className="py-3 px-4 text-right font-bold">Sales Amount (Auto)</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {entries.map((entry, idx) => {
              const calc = calculated[idx];
              return (
                <tr
                  key={entry.nozzleCode}
                  className={`hover:bg-slate-50/70 transition ${
                    calc?.hasNegativeReading ? 'bg-rose-50/70' : ''
                  }`}
                >
                  <td className="py-3 px-4">
                    <div className="flex items-center gap-2.5">
                      <span
                        className={`inline-flex items-center justify-center w-14 py-1 rounded-lg text-xs font-bold ${
                          isMS
                            ? 'bg-emerald-100 text-emerald-800'
                            : 'bg-sky-100 text-sky-900'
                        }`}
                      >
                        {entry.nozzleCode}
                      </span>
                      {calc?.hasNegativeReading && (
                        <span
                          title="Closing meter is less than Opening meter"
                          className="inline-flex items-center gap-1 text-xs font-semibold text-rose-600"
                        >
                          <AlertTriangle className="w-3.5 h-3.5" /> Check
                        </span>
                      )}
                    </div>
                  </td>

                  <td className="py-3 px-4 text-right">
                    <input
                      type="number"
                      step="0.01"
                      value={entry.openingMeter === 0 ? '' : entry.openingMeter}
                      placeholder="0.00"
                      onChange={(e) => updateField(idx, 'openingMeter', e.target.value)}
                      className="w-32 sm:w-36 text-right font-mono-num px-3 py-2 rounded-xl border border-slate-200 bg-white focus:border-emerald-600 focus:ring-2 focus:ring-emerald-500/20 focus:outline-none"
                    />
                  </td>

                  <td className="py-3 px-4 text-right">
                    <input
                      type="number"
                      step="0.01"
                      value={entry.closingMeter === 0 ? '' : entry.closingMeter}
                      placeholder="0.00"
                      onChange={(e) => updateField(idx, 'closingMeter', e.target.value)}
                      className={`w-32 sm:w-36 text-right font-mono-num px-3 py-2 rounded-xl border bg-white focus:outline-none focus:ring-2 ${
                        calc?.hasNegativeReading
                          ? 'border-rose-400 focus:border-rose-500 focus:ring-rose-500/20'
                          : 'border-slate-200 focus:border-emerald-600 focus:ring-emerald-500/20'
                      }`}
                    />
                  </td>

                  <td className="py-3 px-4 text-right font-mono-num font-bold text-slate-800">
                    {formatNum(calc?.litresSold ?? 0)} L
                  </td>

                  <td className="py-3 px-4 text-right">
                    <input
                      type="number"
                      step="0.01"
                      value={entry.pricePerLitre === 0 ? '' : entry.pricePerLitre}
                      placeholder={String(defaultPrice)}
                      onChange={(e) => updateField(idx, 'pricePerLitre', e.target.value)}
                      className="w-24 sm:w-28 text-right font-mono-num px-3 py-2 rounded-xl border border-slate-200 bg-white focus:border-emerald-600 focus:ring-2 focus:ring-emerald-500/20 focus:outline-none"
                    />
                  </td>

                  <td className="py-3 px-4 text-right font-mono-num font-bold text-emerald-700 text-base">
                    {formatINR(calc?.salesAmount ?? 0)}
                  </td>
                </tr>
              );
            })}
          </tbody>
          <tfoot>
            <tr className="bg-slate-900 text-white font-bold">
              <td className="py-3.5 px-4 text-xs uppercase tracking-wider" colSpan={3}>
                Total {isMS ? 'MS (Petrol)' : 'HSD (Diesel)'} Sales (4 Nozzles)
              </td>
              <td className="py-3.5 px-4 text-right font-mono-num text-emerald-300">
                {formatLitres(totalLitres)}
              </td>
              <td className="py-3.5 px-4 text-right text-xs text-slate-400">Auto Sum</td>
              <td className="py-3.5 px-4 text-right font-mono-num text-base text-emerald-400">
                {formatINR(totalSales)}
              </td>
            </tr>
          </tfoot>
        </table>
      </div>
    </div>
  );
};
