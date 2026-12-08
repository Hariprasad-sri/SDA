import React, { useState } from 'react';
import { Flame, Wrench, Plus, Trash2 } from 'lucide-react';
import type {
  CalculatedLubricantEntry,
  LubricantEntry,
  LubricantProductPreset,
  TwoTOilEntry,
} from '@shared/types';
import { formatINR, formatNum, uid } from '@/lib/format';

interface OilLubricantsModuleProps {
  twoTOil: TwoTOilEntry;
  twoTQtySold: number;
  twoTOilSales: number;
  lubricants: LubricantEntry[];
  calculatedLubricants: CalculatedLubricantEntry[];
  totalLubricantQty: number;
  totalLubricantsSales: number;
  presets: LubricantProductPreset[];
  onChangeTwoT: (next: TwoTOilEntry) => void;
  onChangeLubricants: (next: LubricantEntry[]) => void;
}

export const OilLubricantsModule: React.FC<OilLubricantsModuleProps> = ({
  twoTOil,
  twoTQtySold,
  twoTOilSales,
  lubricants,
  calculatedLubricants,
  totalLubricantQty,
  totalLubricantsSales,
  presets,
  onChangeTwoT,
  onChangeLubricants,
}) => {
  const [selectedPreset, setSelectedPreset] = useState<string>('');

  const updateTwoT = (patch: Partial<TwoTOilEntry>) => {
    const next: TwoTOilEntry = { ...twoTOil, ...patch, entryMode: 'stock' };
    next.soldQuantity = Math.max(0, Number((next.openingStock - next.closingStock).toFixed(2)));
    onChangeTwoT(next);
  };

  const addLubricantRow = (presetId?: string) => {
    const preset = presets.find((p) => p.id === presetId);
    const newRow: LubricantEntry = {
      id: uid('lub'),
      productName: preset?.name ?? '',
      openingStock: 0,
      closingStock: 0,
      quantitySold: 1,
      rate: preset?.defaultRate ?? 0,
    };
    onChangeLubricants([...lubricants, newRow]);
    setSelectedPreset('');
  };

  const updateLubricant = (id: string, patch: Partial<LubricantEntry>) => {
    onChangeLubricants(
      lubricants.map((item) => {
        if (item.id !== id) return item;
        const merged = { ...item, ...patch };
        if ('openingStock' in patch || 'closingStock' in patch) {
          if (merged.openingStock > 0 || merged.closingStock > 0) {
            merged.quantitySold = Math.max(
              0,
              Number((merged.openingStock - merged.closingStock).toFixed(2))
            );
          }
        }
        return merged;
      })
    );
  };

  const removeLubricant = (id: string) => {
    onChangeLubricants(lubricants.filter((item) => item.id !== id));
  };

  return (
    <div className="space-y-6" data-enter-scope="oil-lubricants">
      {/* 2T Oil Section */}
      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-2xs overflow-hidden">
        <div className="px-5 py-4 bg-[#0B192C] text-white flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-amber-500/20 text-amber-300 flex items-center justify-center">
              <Flame className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-bold">2T Oil Sales</h2>
              <p className="text-xs text-slate-300">Quantity Sold = Opening Stock − Closing Stock</p>
            </div>
          </div>

          <div className="inline-flex rounded-xl bg-white/10 p-1 text-xs font-semibold">
            <span className="px-3 py-1.5 rounded-lg bg-emerald-500 text-white">
              Opening / Closing Stock
            </span>
          </div>
        </div>

        <div className="p-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4 items-end">
          <div>
            <label className="block text-xs font-bold uppercase tracking-wider text-slate-500 mb-1.5">
              Opening Stock
            </label>
            <input
              type="number"
              step="0.01"
              value={twoTOil.openingStock === 0 ? '' : twoTOil.openingStock}
              placeholder="0"
              onChange={(e) => updateTwoT({ openingStock: parseFloat(e.target.value) || 0 })}
              className="w-full font-mono-num px-3.5 py-2.5 rounded-xl border border-slate-200 focus:border-emerald-600 focus:ring-2 focus:ring-emerald-500/20 focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-bold uppercase tracking-wider text-slate-500 mb-1.5">
              Closing Stock
            </label>
            <input
              type="number"
              step="0.01"
              value={twoTOil.closingStock === 0 ? '' : twoTOil.closingStock}
              placeholder="0"
              onChange={(e) => updateTwoT({ closingStock: parseFloat(e.target.value) || 0 })}
              className="w-full font-mono-num px-3.5 py-2.5 rounded-xl border border-slate-200 focus:border-emerald-600 focus:ring-2 focus:ring-emerald-500/20 focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-bold uppercase tracking-wider text-slate-500 mb-1.5">
              Quantity Sold (Auto)
            </label>
            <input
              type="number"
              step="0.01"
              disabled
              value={twoTQtySold}
              placeholder="0"
              className="w-full font-mono-num font-bold px-3.5 py-2.5 rounded-xl border border-slate-200 disabled:bg-emerald-50/60 disabled:text-emerald-900 focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-bold uppercase tracking-wider text-slate-500 mb-1.5">
              Rate per Unit (₹)
            </label>
            <input
              type="number"
              step="0.01"
              value={twoTOil.rate === 0 ? '' : twoTOil.rate}
              placeholder="0.00"
              onChange={(e) => updateTwoT({ rate: parseFloat(e.target.value) || 0 })}
              className="w-full font-mono-num px-3.5 py-2.5 rounded-xl border border-slate-200 focus:border-emerald-600 focus:ring-2 focus:ring-emerald-500/20 focus:outline-none"
            />
          </div>

          <div className="rounded-xl bg-emerald-50 border border-emerald-200 px-4 py-2.5">
            <div className="text-[11px] font-bold uppercase tracking-wider text-emerald-700">
              2T Oil Total Sales
            </div>
            <div className="text-xl font-extrabold font-mono-num text-emerald-900 mt-0.5">
              {formatINR(twoTOilSales)}
            </div>
          </div>
        </div>
      </div>

      {/* Lubricants Section */}
      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-2xs overflow-hidden">
        <div className="px-5 py-4 bg-[#0B192C] text-white flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-indigo-500/20 text-indigo-300 flex items-center justify-center">
              <Wrench className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-bold">Lubricants Sales</h2>
              <p className="text-xs text-slate-300">
                Add multiple lubricant products · Auto-calculates Quantity Sold &amp; Total Amount
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              value={selectedPreset}
              onChange={(e) => {
                if (e.target.value) addLubricantRow(e.target.value);
              }}
              className="rounded-xl bg-white/10 border border-white/15 text-xs text-white px-3 py-2 focus:outline-none cursor-pointer"
            >
              <option value="" className="text-slate-900">
                + Quick Add from Catalog...
              </option>
              {presets.map((p) => (
                <option key={p.id} value={p.id} className="text-slate-900">
                  {p.name} (₹{p.defaultRate})
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={() => addLubricantRow()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-600 text-white text-xs font-semibold transition cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              Add Product
            </button>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="bg-slate-50 text-slate-500 text-xs uppercase tracking-wider border-b border-slate-200">
                <th className="py-3 px-4 text-left font-bold">Product Name</th>
                <th className="py-3 px-3 text-right font-bold">Opening Stock</th>
                <th className="py-3 px-3 text-right font-bold">Closing Stock</th>
                <th className="py-3 px-3 text-right font-bold">Qty Sold</th>
                <th className="py-3 px-3 text-right font-bold">Rate (₹)</th>
                <th className="py-3 px-4 text-right font-bold">Total Amount</th>
                <th className="py-3 px-3 text-center font-bold w-12">Del</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {lubricants.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-8 text-center text-slate-400 text-sm">
                    No lubricant sales entered for this date. Click &quot;Add Product&quot; or pick
                    from the catalog above.
                  </td>
                </tr>
              ) : (
                lubricants.map((item, idx) => {
                  const calc = calculatedLubricants[idx];
                  const stockDriven = item.openingStock > 0 || item.closingStock > 0;
                  return (
                    <tr key={item.id} className="hover:bg-slate-50/70">
                      <td className="py-2.5 px-4">
                        <input
                          type="text"
                          value={item.productName}
                          placeholder="e.g. MAK 4T Plus 20W-40"
                          onChange={(e) => updateLubricant(item.id, { productName: e.target.value })}
                          className="w-full min-w-[180px] px-3 py-2 rounded-xl border border-slate-200 focus:border-emerald-600 focus:outline-none text-sm"
                        />
                      </td>
                      <td className="py-2.5 px-3 text-right">
                        <input
                          type="number"
                          step="1"
                          value={item.openingStock === 0 ? '' : item.openingStock}
                          placeholder="0"
                          onChange={(e) =>
                            updateLubricant(item.id, {
                              openingStock: parseFloat(e.target.value) || 0,
                            })
                          }
                          className="w-24 text-right font-mono-num px-2.5 py-2 rounded-xl border border-slate-200 focus:border-emerald-600 focus:outline-none"
                        />
                      </td>
                      <td className="py-2.5 px-3 text-right">
                        <input
                          type="number"
                          step="1"
                          value={item.closingStock === 0 ? '' : item.closingStock}
                          placeholder="0"
                          onChange={(e) =>
                            updateLubricant(item.id, {
                              closingStock: parseFloat(e.target.value) || 0,
                            })
                          }
                          className="w-24 text-right font-mono-num px-2.5 py-2 rounded-xl border border-slate-200 focus:border-emerald-600 focus:outline-none"
                        />
                      </td>
                      <td className="py-2.5 px-3 text-right">
                        <input
                          type="number"
                          step="0.5"
                          disabled={stockDriven}
                          value={stockDriven ? calc?.computedQtySold ?? 0 : item.quantitySold || ''}
                          placeholder="0"
                          onChange={(e) =>
                            updateLubricant(item.id, {
                              quantitySold: parseFloat(e.target.value) || 0,
                            })
                          }
                          className="w-24 text-right font-mono-num font-bold px-2.5 py-2 rounded-xl border border-slate-200 disabled:bg-slate-50 disabled:text-slate-700 focus:border-emerald-600 focus:outline-none"
                        />
                      </td>
                      <td className="py-2.5 px-3 text-right">
                        <input
                          type="number"
                          step="0.01"
                          value={item.rate === 0 ? '' : item.rate}
                          placeholder="0.00"
                          onChange={(e) =>
                            updateLubricant(item.id, { rate: parseFloat(e.target.value) || 0 })
                          }
                          className="w-28 text-right font-mono-num px-2.5 py-2 rounded-xl border border-slate-200 focus:border-emerald-600 focus:outline-none"
                        />
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono-num font-bold text-emerald-700">
                        {formatINR(calc?.totalAmount ?? 0)}
                      </td>
                      <td className="py-2.5 px-3 text-center">
                        <button
                          type="button"
                          onClick={() => removeLubricant(item.id)}
                          className="p-2 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition cursor-pointer"
                          title="Delete row"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
            <tfoot>
              <tr className="bg-slate-900 text-white font-bold">
                <td className="py-3.5 px-4 text-xs uppercase tracking-wider" colSpan={3}>
                  Total Lubricants Sales
                </td>
                <td className="py-3.5 px-3 text-right font-mono-num text-emerald-300">
                  {formatNum(totalLubricantQty, 0)} units
                </td>
                <td className="py-3.5 px-3 text-right text-xs text-slate-400">
                  2T + Lubes: {formatINR(twoTOilSales + totalLubricantsSales)}
                </td>
                <td className="py-3.5 px-4 text-right font-mono-num text-base text-emerald-400">
                  {formatINR(totalLubricantsSales)}
                </td>
                <td />
              </tr>
            </tfoot>
          </table>
        </div>
      </div>
    </div>
  );
};
