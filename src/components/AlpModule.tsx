import React, { useState } from 'react';
import { Truck, Plus, Trash2, CheckCircle2 } from 'lucide-react';
import {
  BILL_FUEL_TYPES,
  type AlpEntry,
  type BillFuelType,
  type BunkSettings,
  type CalculatedAlpEntry,
} from '@shared/types';
import { formatINR, formatLitres, formatNum, uid } from '@/lib/format';

interface AlpModuleProps {
  date: string;
  entries: AlpEntry[];
  calculated: CalculatedAlpEntry[];
  totalQuantity: number;
  totalSales: number;
  totalReceived: number;
  totalPending: number;
  settings: BunkSettings;
  onChange: (next: AlpEntry[]) => void;
  onJumpToReports?: () => void;
}

export const AlpModule: React.FC<AlpModuleProps> = ({
  date,
  entries,
  calculated,
  totalQuantity,
  totalSales,
  totalReceived,
  totalPending,
  settings,
  onChange,
  onJumpToReports,
}) => {
  const defaultRateFor = (ft: BillFuelType): number => {
    if (ft === 'MS') return settings.defaultMsPrice;
    if (ft === 'HSD') return settings.defaultHsdPrice;
    if (ft === '2T') return settings.defaultTwoTRate;
    if (ft === 'AdBlue') return settings.defaultAdBlueRate || 62;
    return 0;
  };

  const [customerName, setCustomerName] = useState('');
  const [vehicleNumber, setVehicleNumber] = useState('');
  const [billNumber, setBillNumber] = useState('');
  const [fuelType, setFuelType] = useState<BillFuelType>('HSD');
  const [quantity, setQuantity] = useState('');
  const [ratePerLitre, setRatePerLitre] = useState(String(settings.defaultHsdPrice));
  const [totalAmount, setTotalAmount] = useState('');
  const [remarks, setRemarks] = useState('');

  const previewTotal = Number(
    ((parseFloat(quantity) || 0) * (parseFloat(ratePerLitre) || 0)).toFixed(2)
  );

  const handleFuelChange = (ft: BillFuelType) => {
    setFuelType(ft);
    const rate = defaultRateFor(ft);
    if (rate > 0) {
      setRatePerLitre(String(rate));
      const qty = parseFloat(quantity) || 0;
      setTotalAmount(qty > 0 ? String(Number((qty * rate).toFixed(2))) : '');
    }
  };

  const handleQuantityChange = (val: string) => {
    setQuantity(val);
    const qty = parseFloat(val);
    const rate = parseFloat(ratePerLitre) || 0;
    if (Number.isFinite(qty) && qty > 0 && rate > 0) {
      setTotalAmount(String(Number((qty * rate).toFixed(2))));
    } else {
      setTotalAmount('');
    }
  };

  const handleRateChange = (val: string) => {
    setRatePerLitre(val);
    const rate = parseFloat(val);
    const qty = parseFloat(quantity) || 0;
    if (Number.isFinite(rate) && rate > 0 && qty > 0) {
      setTotalAmount(String(Number((qty * rate).toFixed(2))));
    } else {
      setTotalAmount('');
    }
  };

  const handleTotalAmountChange = (val: string) => {
    setTotalAmount(val);
    const tot = parseFloat(val);
    const rate = parseFloat(ratePerLitre) || 0;
    if (Number.isFinite(tot) && tot > 0 && rate > 0) {
      setQuantity(String(Number((tot / rate).toFixed(2))));
    } else if (val.trim() === '') {
      setQuantity('');
    }
  };

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    const rate = parseFloat(ratePerLitre) || 0;
    const rawQty = parseFloat(quantity) || 0;
    const rawTot = parseFloat(totalAmount) || 0;
    const qty = rawQty > 0 ? rawQty : rate > 0 && rawTot > 0 ? Number((rawTot / rate).toFixed(2)) : 0;
    if (!customerName.trim() || qty <= 0 || rate <= 0) return;

    const autoTotal = Number((qty * rate).toFixed(2));

    onChange([
      ...entries,
      {
        id: uid('alp'),
        date,
        customerName: customerName.trim(),
        vehicleNumber: vehicleNumber.trim().toUpperCase(),
        billNumber: billNumber.trim(),
        fuelType,
        quantity: qty,
        ratePerLitre: rate,
        amountReceived: autoTotal,
        paymentMode: 'Cash',
        remarks: remarks.trim(),
      },
    ]);

    setCustomerName('');
    setVehicleNumber('');
    setBillNumber('');
    setQuantity('');
    setTotalAmount('');
    setRemarks('');
  };

  const updateRow = (id: string, patch: Partial<AlpEntry>) => {
    onChange(entries.map((item) => (item.id === id ? { ...item, ...patch } : item)));
  };

  const removeRow = (id: string) => {
    onChange(entries.filter((item) => item.id !== id));
  };

  return (
    <div className="space-y-6">
      {/* KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-[#0B192C] text-white rounded-2xl p-4 sm:p-5">
          <div className="text-xs font-semibold text-emerald-400">Daily ALP Sales Total</div>
          <div className="text-2xl font-extrabold font-mono-num mt-1.5">
            {formatINR(totalSales)}
          </div>
          <div className="text-xs text-slate-400 mt-1">
            {entries.length} entries · Included in Total Daily Sales
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5">
          <div className="text-xs font-semibold text-slate-500">Total ALP Quantity</div>
          <div className="text-2xl font-extrabold font-mono-num text-slate-900 mt-1.5">
            {formatLitres(totalQuantity)}
          </div>
          <div className="text-xs text-slate-400 mt-1">Tracked across all fuel types</div>
        </div>

        <div className="bg-white rounded-2xl border border-emerald-200 bg-emerald-50/40 p-4 sm:p-5">
          <div className="text-xs font-semibold text-emerald-800">ALP Amount Received</div>
          <div className="text-2xl font-extrabold font-mono-num text-emerald-900 mt-1.5">
            {formatINR(totalReceived)}
          </div>
          <div className="text-xs text-emerald-700 mt-1">Counted in Actual Collection</div>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5">
          <div className="text-xs font-semibold text-slate-500">ALP Balance Pending</div>
          <div className="text-2xl font-extrabold font-mono-num text-amber-800 mt-1.5">
            {formatINR(totalPending)}
          </div>
          <div className="text-xs text-slate-500 mt-1 flex items-center justify-between">
            <span>Pending dues on ALP</span>
            {onJumpToReports && (
              <button
                type="button"
                onClick={onJumpToReports}
                className="font-bold text-emerald-700 underline cursor-pointer"
              >
                ALP Reports →
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Add ALP Entry Card */}
      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-2xs overflow-hidden">
        <div className="px-5 py-4 bg-gradient-to-r from-[#0B192C] to-[#13334C] text-white flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-emerald-500/20 text-emerald-300 flex items-center justify-center">
              <Truck className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-bold">ALP Sales Entry ({date})</h2>
              <p className="text-xs text-slate-300">
                Total ALP Amount = Quantity × Rate · Automatically included in Daily Sales &amp; Closing
              </p>
            </div>
          </div>
          <div className="text-right text-xs">
            <span className="text-slate-300">Auto Bill Total: </span>
            <strong className="font-mono-num text-emerald-300 text-base">
              {formatINR(previewTotal)}
            </strong>
          </div>
        </div>

        <form
          onSubmit={handleAdd}
          className="p-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3.5 items-end"
        >
          <div className="lg:col-span-2">
            <label className="block text-xs font-semibold text-slate-600 mb-1">
              Customer / Company Name *
            </label>
            <input
              type="text"
              required
              value={customerName}
              onChange={(e) => setCustomerName(e.target.value)}
              placeholder="e.g. Deccan Fleet ALP"
              className="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-sm focus:border-emerald-600 focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Vehicle Number</label>
            <input
              type="text"
              value={vehicleNumber}
              onChange={(e) => setVehicleNumber(e.target.value)}
              placeholder="KA-01-F-9012"
              className="w-full uppercase font-mono-num px-3 py-2.5 rounded-xl border border-slate-200 text-sm focus:border-emerald-600 focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Bill Number</label>
            <input
              type="text"
              value={billNumber}
              onChange={(e) => setBillNumber(e.target.value)}
              placeholder="ALP-501"
              className="w-full font-mono-num px-3 py-2.5 rounded-xl border border-slate-200 text-sm focus:border-emerald-600 focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Fuel Type</label>
            <select
              value={fuelType}
              onChange={(e) => handleFuelChange(e.target.value as BillFuelType)}
              className="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-sm bg-white focus:border-emerald-600 focus:outline-none"
            >
              {BILL_FUEL_TYPES.map((ft) => (
                <option key={ft} value={ft}>
                  {ft}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">
              Quantity (Litres) *
            </label>
            <input
              type="number"
              step="0.01"
              required
              value={quantity}
              onChange={(e) => handleQuantityChange(e.target.value)}
              placeholder="0.00"
              className="w-full font-mono-num px-3 py-2.5 rounded-xl border border-slate-200 text-sm focus:border-emerald-600 focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">
              Rate Per Litre (₹) *
            </label>
            <input
              type="number"
              step="0.01"
              required
              value={ratePerLitre}
              onChange={(e) => handleRateChange(e.target.value)}
              placeholder="0.00"
              className="w-full font-mono-num px-3 py-2.5 rounded-xl border border-slate-200 text-sm focus:border-emerald-600 focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-emerald-700 mb-1">
              Total Amount (₹) · Auto
            </label>
            <input
              type="number"
              step="0.01"
              value={totalAmount}
              onChange={(e) => handleTotalAmountChange(e.target.value)}
              placeholder="0.00"
              className="w-full font-mono-num font-bold text-emerald-900 bg-emerald-50/50 px-3 py-2.5 rounded-xl border border-emerald-200 text-sm focus:border-emerald-600 focus:outline-none"
            />
          </div>

          <div className="lg:col-span-2">
            <button
              type="submit"
              className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold transition cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              Add ALP Entry
            </button>
          </div>

          <div className="sm:col-span-2 lg:col-span-5">
            <input
              type="text"
              value={remarks}
              onChange={(e) => setRemarks(e.target.value)}
              placeholder="Optional ALP remarks or voucher note..."
              className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs focus:border-emerald-600 focus:outline-none"
            />
          </div>
        </form>
      </div>

      {/* Entries Table */}
      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-2xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-xs sm:text-sm">
            <thead>
              <tr className="bg-slate-50 text-slate-500 text-xs uppercase tracking-wider border-b border-slate-200">
                <th className="py-3 px-4 text-left">Customer / Vehicle</th>
                <th className="py-3 px-3 text-left">Bill No.</th>
                <th className="py-3 px-3 text-center">Fuel</th>
                <th className="py-3 px-3 text-right">Qty (L)</th>
                <th className="py-3 px-3 text-right">Rate (₹)</th>
                <th className="py-3 px-3 text-right">Total ALP Amt</th>
                <th className="py-3 px-3 text-right">Received</th>
                <th className="py-3 px-3 text-right">Pending</th>
                <th className="py-3 px-3 text-center">Del</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {entries.length === 0 ? (
                <tr>
                  <td colSpan={9} className="py-8 text-center text-slate-400 text-sm">
                    No ALP entries recorded for {date}.
                  </td>
                </tr>
              ) : (
                entries.map((item, idx) => {
                  const calc = calculated[idx];
                  return (
                    <tr key={item.id} className="hover:bg-slate-50/70">
                      <td className="py-2.5 px-4">
                        <input
                          type="text"
                          value={item.customerName}
                          onChange={(e) => updateRow(item.id, { customerName: e.target.value })}
                          className="font-semibold text-slate-900 bg-transparent focus:outline-none w-full"
                        />
                        <div className="text-[11px] text-slate-500 font-mono-num">
                          {item.vehicleNumber || '—'}
                        </div>
                      </td>
                      <td className="py-2.5 px-3 font-mono-num text-slate-700">
                        {item.billNumber || '—'}
                      </td>
                      <td className="py-2.5 px-3 text-center">
                        <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 text-xs font-bold">
                          {item.fuelType}
                        </span>
                      </td>
                      <td className="py-2.5 px-3 text-right">
                        <input
                          type="number"
                          step="0.01"
                          value={item.quantity}
                          onChange={(e) =>
                            updateRow(item.id, { quantity: parseFloat(e.target.value) || 0 })
                          }
                          className="w-20 text-right font-mono-num px-2 py-1 rounded-lg border border-slate-200"
                        />
                      </td>
                      <td className="py-2.5 px-3 text-right">
                        <input
                          type="number"
                          step="0.01"
                          value={item.ratePerLitre}
                          onChange={(e) =>
                            updateRow(item.id, { ratePerLitre: parseFloat(e.target.value) || 0 })
                          }
                          className="w-20 text-right font-mono-num px-2 py-1 rounded-lg border border-slate-200"
                        />
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono-num font-bold text-slate-900">
                        {formatINR(calc?.totalBillAmount ?? 0)}
                      </td>
                      <td className="py-2.5 px-3 text-right">
                        <input
                          type="number"
                          step="0.01"
                          value={item.amountReceived}
                          onChange={(e) =>
                            updateRow(item.id, { amountReceived: parseFloat(e.target.value) || 0 })
                          }
                          className="w-24 text-right font-mono-num font-semibold text-emerald-700 px-2 py-1 rounded-lg border border-emerald-200 bg-emerald-50/40"
                        />
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono-num font-bold text-amber-800">
                        {formatINR(calc?.balancePending ?? 0)}
                      </td>
                      <td className="py-2.5 px-3 text-center">
                        <div className="inline-flex items-center gap-1">
                          {calc && calc.balancePending > 0.01 && (
                            <button
                              type="button"
                              onClick={() =>
                                updateRow(item.id, { amountReceived: calc.totalBillAmount })
                              }
                              title="Mark full received"
                              className="p-1.5 text-emerald-600 hover:bg-emerald-50 rounded-lg cursor-pointer"
                            >
                              <CheckCircle2 className="w-4 h-4" />
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => removeRow(item.id)}
                            className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
            <tfoot>
              <tr className="bg-slate-900 text-white font-bold">
                <td className="py-3 px-4 text-xs uppercase tracking-wider" colSpan={3}>
                  Total ALP Sales
                </td>
                <td className="py-3 px-3 text-right font-mono-num text-emerald-300">
                  {formatNum(totalQuantity)} L
                </td>
                <td />
                <td className="py-3 px-3 text-right font-mono-num">{formatINR(totalSales)}</td>
                <td className="py-3 px-3 text-right font-mono-num text-emerald-400">
                  {formatINR(totalReceived)}
                </td>
                <td className="py-3 px-3 text-right font-mono-num text-amber-300">
                  {formatINR(totalPending)}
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
