import React, { useEffect, useState } from 'react';
import {
  FileSpreadsheet,
  Plus,
  Trash2,
  ShieldAlert,
  CheckCircle2,
  Search,
  Users,
  Clock,
} from 'lucide-react';
import {
  BILL_FUEL_TYPES,
  type BillFuelType,
  type BunkSettings,
  type CalculatedCreditBillEntry,
  type CreditBillEntry,
  type CreditPaymentStatus,
  type TransportSummaryRow,
} from '@shared/types';
import { api } from '@/lib/api';
import { formatINR, formatNum, uid } from '@/lib/format';

interface CreditBillsModuleProps {
  date: string;
  bills: CreditBillEntry[];
  calculated: CalculatedCreditBillEntry[];
  totalCreditSales: number;
  totalCreditReceived: number;
  totalCreditPending: number;
  allTimePendingCredit: number;
  settings: BunkSettings;
  onChange: (next: CreditBillEntry[]) => void;
  showHistoryPanel?: boolean;
  onJumpToReports?: () => void;
}

export const CreditBillsModule: React.FC<CreditBillsModuleProps> = ({
  date,
  bills,
  calculated,
  totalCreditSales,
  totalCreditReceived,
  totalCreditPending,
  allTimePendingCredit,
  settings,
  onChange,
  showHistoryPanel = false,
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
  const [totalBillAmount, setTotalBillAmount] = useState('');
  const [remarks, setRemarks] = useState('');

  const [statusFilter, setStatusFilter] = useState<'All' | CreditPaymentStatus>('All');
  const [search, setSearch] = useState('');
  const [knownCustomers, setKnownCustomers] = useState<string[]>([]);
  const [transportRows, setTransportRows] = useState<TransportSummaryRow[]>([]);

  useEffect(() => {
    const refreshCustomerLedgers = () => {
      Promise.all([
        api.getCreditCustomers().catch(() => ({ customers: [] as string[] })),
        api.listTransports().catch(() => ({ transports: [] as TransportSummaryRow[] })),
      ]).then(([custRes, trRes]) => {
        setTransportRows(trRes.transports);
        const merged = new Set<string>();
        for (const t of trRes.transports) {
          if (t.name?.trim()) merged.add(t.name.trim());
        }
        for (const c of custRes.customers) {
          if (c?.trim()) merged.add(c.trim());
        }
        setKnownCustomers(Array.from(merged).sort((a, b) => a.localeCompare(b)));
      });
    };

    refreshCustomerLedgers();
    window.addEventListener('shridevi:recon-modules-changed', refreshCustomerLedgers);
    return () => window.removeEventListener('shridevi:recon-modules-changed', refreshCustomerLedgers);
  }, [showHistoryPanel, date, bills.length]);

  const matchedTransport = transportRows.find(
    (t) =>
      t.name.trim().toLowerCase().replace(/\s+/g, ' ') ===
      customerName.trim().toLowerCase().replace(/\s+/g, ' ')
  );

  const selectedTransportVehicles = (() => {
    if (!matchedTransport?.vehicleNumbers) return [];
    return matchedTransport.vehicleNumbers
      .split(',')
      .map((v) => v.trim())
      .filter(Boolean);
  })();

  const previewTotal = Number(
    ((parseFloat(quantity) || 0) * (parseFloat(ratePerLitre) || 0)).toFixed(2)
  );
  const previewPending = previewTotal;

  const handleFuelTypeChange = (ft: BillFuelType) => {
    setFuelType(ft);
    const suggested = defaultRateFor(ft);
    if (suggested > 0) {
      setRatePerLitre(String(suggested));
      const qty = parseFloat(quantity) || 0;
      setTotalBillAmount(qty > 0 ? String(Number((qty * suggested).toFixed(2))) : '');
    }
  };

  const handleQuantityChange = (val: string) => {
    setQuantity(val);
    const qty = parseFloat(val);
    const rate = parseFloat(ratePerLitre) || 0;
    if (Number.isFinite(qty) && qty > 0 && rate > 0) {
      setTotalBillAmount(String(Number((qty * rate).toFixed(2))));
    } else {
      setTotalBillAmount('');
    }
  };

  const handleRateChange = (val: string) => {
    setRatePerLitre(val);
    const rate = parseFloat(val);
    const qty = parseFloat(quantity) || 0;
    if (Number.isFinite(rate) && rate > 0 && qty > 0) {
      setTotalBillAmount(String(Number((qty * rate).toFixed(2))));
    } else {
      setTotalBillAmount('');
    }
  };

  const handleTotalBillChange = (val: string) => {
    setTotalBillAmount(val);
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
    const rawTot = parseFloat(totalBillAmount) || 0;
    const qty = rawQty > 0 ? rawQty : rate > 0 && rawTot > 0 ? Number((rawTot / rate).toFixed(2)) : 0;
    if (!customerName.trim() || qty <= 0 || rate <= 0) return;

    // Prevent accidental duplicate bill number for the same customer without confirmation
    const cleanBill = billNumber.trim();
    if (cleanBill) {
      const dup = bills.find(
        (b) =>
          b.customerName.trim().toLowerCase() === customerName.trim().toLowerCase() &&
          b.billNumber.trim().toLowerCase() === cleanBill.toLowerCase()
      );
      if (
        dup &&
        !window.confirm(
          `Bill No. "${cleanBill}" already exists for ${customerName.trim()} on ${date}. Add duplicate anyway?`
        )
      ) {
        return;
      }
    }

    const entry: CreditBillEntry = {
      id: uid('cb'),
      date,
      transportId: matchedTransport?.id,
      customerName: matchedTransport ? matchedTransport.name : customerName.trim(),
      vehicleNumber: vehicleNumber.trim().toUpperCase(),
      billNumber: billNumber.trim(),
      fuelType,
      quantity: qty,
      ratePerLitre: rate,
      amountReceived: 0,
      remarks: remarks.trim(),
    };
    onChange([...bills, entry]);
    setCustomerName('');
    setVehicleNumber('');
    setBillNumber('');
    setQuantity('');
    setTotalBillAmount('');
    setRemarks('');
  };

  const updateRow = (id: string, patch: Partial<CreditBillEntry>) => {
    onChange(bills.map((b) => (b.id === id ? { ...b, ...patch } : b)));
  };

  const deleteRow = (id: string) => {
    onChange(bills.filter((b) => b.id !== id));
  };

  const filteredPairs = bills
    .map((b, i) => ({ raw: b, calc: calculated[i] }))
    .filter(({ raw, calc }) => {
      if (statusFilter !== 'All' && calc?.status !== statusFilter) return false;
      if (search.trim()) {
        const q = search.toLowerCase();
        return (
          raw.customerName.toLowerCase().includes(q) ||
          raw.vehicleNumber.toLowerCase().includes(q) ||
          raw.billNumber.toLowerCase().includes(q)
        );
      }
      return true;
    });

  return (
    <div className="space-y-6">
      {/* Top 4 Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-[#0B192C] text-white rounded-2xl p-4 sm:p-5">
          <div className="text-xs font-semibold text-emerald-400">Daily Credit Bill Sales</div>
          <div className="text-2xl font-extrabold font-mono-num mt-1.5">
            {formatINR(totalCreditSales)}
          </div>
          <div className="text-xs text-slate-400 mt-1">{bills.length} credit bills today</div>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5">
          <div className="text-xs font-semibold text-slate-500">Credit Collection Received Today</div>
          <div className="text-2xl font-extrabold font-mono-num text-emerald-700 mt-1.5">
            {formatINR(totalCreditReceived)}
          </div>
          <div className="text-xs text-slate-400 mt-1">Included in Actual Collection</div>
        </div>

        <div className="bg-white rounded-2xl border border-amber-200 bg-amber-50/40 p-4 sm:p-5">
          <div className="text-xs font-semibold text-amber-800">Today&apos;s Credit Balance Pending</div>
          <div className="text-2xl font-extrabold font-mono-num text-amber-900 mt-1.5">
            {formatINR(totalCreditPending)}
          </div>
          <div className="text-xs text-amber-700 mt-1">Excluded from Cash/UPI/Card until paid</div>
        </div>

        <div className="bg-white rounded-2xl border border-rose-200 bg-rose-50/40 p-4 sm:p-5">
          <div className="flex items-center justify-between text-xs font-semibold text-rose-800">
            <span>All-Time Pending Credit</span>
            <Clock className="w-4 h-4" />
          </div>
          <div className="text-2xl font-extrabold font-mono-num text-rose-900 mt-1.5">
            {formatINR(allTimePendingCredit)}
          </div>
          <div className="text-xs text-rose-700 mt-1 flex items-center justify-between">
            <span>Cumulative customer dues</span>
            {onJumpToReports && (
              <button
                type="button"
                onClick={onJumpToReports}
                className="font-bold underline cursor-pointer"
              >
                Full Report →
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Add Credit Bill Card */}
      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-2xs overflow-hidden">
        <div className="px-5 py-4 bg-gradient-to-r from-[#0B192C] to-[#162E4D] text-white flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-amber-500/20 text-amber-300 flex items-center justify-center">
              <FileSpreadsheet className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-bold">Credit Bill Entry ({date})</h2>
              <p className="text-xs text-slate-300">
                Total Bill = Quantity × Rate · Balance Pending = Total Bill − Amount Received
              </p>
            </div>
          </div>
          <div className="text-right text-xs">
            <span className="text-slate-300">Live Preview: </span>
            <strong className="font-mono-num text-emerald-300 text-sm">
              {formatINR(previewTotal)}
            </strong>
            <span className="text-slate-400 mx-1.5">|</span>
            <span className="text-amber-300 font-mono-num font-bold">
              Pending: {formatINR(previewPending)}
            </span>
          </div>
        </div>

        {/* Accounting Anti-Double-Count Notice */}
        <div className="px-5 py-2.5 bg-amber-50/80 border-b border-amber-200/70 flex items-center gap-2.5 text-xs text-amber-900">
          <ShieldAlert className="w-4 h-4 text-amber-600 shrink-0" />
          <span>
            <strong>Zero Double-Counting:</strong> Credit bills for MS, HSD, 2T, Lubricants, and
            AdBlue are already captured in nozzle/stock sales. Unpaid balances are excluded from
            Cash/UPI/Card collections until actually received.
          </span>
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
              list="credit-customer-suggestions"
              required
              value={customerName}
              onChange={(e) => setCustomerName(e.target.value)}
              placeholder="e.g. Sri Balaji Logistics"
              className="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-sm focus:border-emerald-600 focus:outline-none"
            />
            <datalist id="credit-customer-suggestions">
              {knownCustomers.map((c) => (
                <option key={c} value={c} />
              ))}
            </datalist>
            {matchedTransport && (
              <div className="mt-1 text-[11px] font-semibold text-emerald-700">
                ✓ Auto-feeds {matchedTransport.name} Credit Ledger
              </div>
            )}
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Vehicle Number</label>
            <input
              type="text"
              list="credit-vehicle-suggestions"
              value={vehicleNumber}
              onChange={(e) => setVehicleNumber(e.target.value)}
              placeholder="KA-01-AG-4421"
              className="w-full uppercase font-mono-num px-3 py-2.5 rounded-xl border border-slate-200 text-sm focus:border-emerald-600 focus:outline-none"
            />
            <datalist id="credit-vehicle-suggestions">
              {selectedTransportVehicles.map((v) => (
                <option key={v} value={v} />
              ))}
            </datalist>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Bill Number</label>
            <input
              type="text"
              value={billNumber}
              onChange={(e) => setBillNumber(e.target.value)}
              placeholder="CB-1001"
              className="w-full font-mono-num px-3 py-2.5 rounded-xl border border-slate-200 text-sm focus:border-emerald-600 focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Fuel / Item Type</label>
            <select
              value={fuelType}
              onChange={(e) => handleFuelTypeChange(e.target.value as BillFuelType)}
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
              Quantity (Litres / Qty) *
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
              Total Bill Amount (₹) · Auto
            </label>
            <input
              type="number"
              step="0.01"
              value={totalBillAmount}
              onChange={(e) => handleTotalBillChange(e.target.value)}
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
              Add Credit Bill
            </button>
          </div>

          <div className="sm:col-span-2 lg:col-span-5">
            <input
              type="text"
              value={remarks}
              onChange={(e) => setRemarks(e.target.value)}
              placeholder="Optional remarks / driver sign / slip ref..."
              className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs focus:border-emerald-600 focus:outline-none"
            />
          </div>
        </form>
      </div>

      {/* Credit Bills Table for Date */}
      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-2xs overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-100 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            {(['All', 'Unpaid', 'Partially Paid', 'Paid'] as const).map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setStatusFilter(st)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer ${
                  statusFilter === st
                    ? 'bg-[#0B192C] text-white'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                {st}
              </button>
            ))}
          </div>

          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search customer, vehicle, bill..."
              className="pl-8 pr-3 py-1.5 rounded-xl border border-slate-200 text-xs focus:border-emerald-600 focus:outline-none w-56"
            />
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-xs sm:text-sm">
            <thead>
              <tr className="bg-slate-50 text-slate-500 text-xs uppercase tracking-wider border-b border-slate-200">
                <th className="py-3 px-4 text-left">Customer / Vehicle</th>
                <th className="py-3 px-3 text-left">Bill No.</th>
                <th className="py-3 px-3 text-center">Fuel</th>
                <th className="py-3 px-3 text-right">Qty</th>
                <th className="py-3 px-3 text-right">Rate</th>
                <th className="py-3 px-3 text-right">Total Bill</th>
                <th className="py-3 px-3 text-right">Received</th>
                <th className="py-3 px-3 text-right">Pending</th>
                <th className="py-3 px-3 text-center">Status</th>
                <th className="py-3 px-3 text-center">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredPairs.length === 0 ? (
                <tr>
                  <td colSpan={10} className="py-8 text-center text-slate-400 text-sm">
                    No credit bills match for {date}.
                  </td>
                </tr>
              ) : (
                filteredPairs.map(({ raw, calc }) => (
                  <tr key={raw.id} className="hover:bg-slate-50/70">
                    <td className="py-2.5 px-4">
                      <input
                        type="text"
                        value={raw.customerName}
                        onChange={(e) => updateRow(raw.id, { customerName: e.target.value })}
                        className="font-semibold text-slate-900 bg-transparent focus:outline-none w-full"
                      />
                      <div className="flex items-center gap-2 text-[11px] text-slate-500">
                        <span className="font-mono-num">{raw.vehicleNumber || '—'}</span>
                        {raw.remarks && <span>· {raw.remarks}</span>}
                      </div>
                    </td>
                    <td className="py-2.5 px-3 font-mono-num text-slate-700">
                      {raw.billNumber || '—'}
                    </td>
                    <td className="py-2.5 px-3 text-center">
                      <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 text-xs font-bold">
                        {raw.fuelType}
                      </span>
                    </td>
                    <td className="py-2.5 px-3 text-right">
                      <input
                        type="number"
                        step="0.01"
                        value={raw.quantity}
                        onChange={(e) =>
                          updateRow(raw.id, { quantity: parseFloat(e.target.value) || 0 })
                        }
                        className="w-20 text-right font-mono-num px-2 py-1 rounded-lg border border-slate-200"
                      />
                    </td>
                    <td className="py-2.5 px-3 text-right">
                      <input
                        type="number"
                        step="0.01"
                        value={raw.ratePerLitre}
                        onChange={(e) =>
                          updateRow(raw.id, { ratePerLitre: parseFloat(e.target.value) || 0 })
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
                        value={raw.amountReceived}
                        onChange={(e) =>
                          updateRow(raw.id, { amountReceived: parseFloat(e.target.value) || 0 })
                        }
                        className="w-24 text-right font-mono-num font-semibold text-emerald-700 px-2 py-1 rounded-lg border border-emerald-200 bg-emerald-50/40"
                      />
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono-num font-bold text-amber-800">
                      {formatINR(calc?.balancePending ?? 0)}
                    </td>
                    <td className="py-2.5 px-3 text-center">
                      <span
                        className={`inline-flex px-2 py-0.5 rounded-full text-[11px] font-bold ${
                          calc?.status === 'Paid'
                            ? 'bg-emerald-50 text-emerald-700'
                            : calc?.status === 'Partially Paid'
                            ? 'bg-amber-50 text-amber-800'
                            : 'bg-rose-50 text-rose-700'
                        }`}
                      >
                        {calc?.status}
                      </span>
                    </td>
                    <td className="py-2.5 px-3 text-center">
                      <div className="inline-flex items-center gap-1">
                        {calc && calc.balancePending > 0.01 && (
                          <button
                            type="button"
                            onClick={() =>
                              updateRow(raw.id, { amountReceived: calc.totalBillAmount })
                            }
                            title="Mark full amount received"
                            className="p-1.5 rounded-lg text-emerald-600 hover:bg-emerald-50 cursor-pointer"
                          >
                            <CheckCircle2 className="w-4 h-4" />
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => deleteRow(raw.id)}
                          title="Delete bill"
                          className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
            <tfoot>
              <tr className="bg-slate-900 text-white font-bold">
                <td className="py-3 px-4 text-xs uppercase tracking-wider" colSpan={5}>
                  Daily Credit Bills Total ({bills.length} bills)
                </td>
                <td className="py-3 px-3 text-right font-mono-num">
                  {formatINR(totalCreditSales)}
                </td>
                <td className="py-3 px-3 text-right font-mono-num text-emerald-400">
                  {formatINR(totalCreditReceived)}
                </td>
                <td className="py-3 px-3 text-right font-mono-num text-amber-300">
                  {formatINR(totalCreditPending)}
                </td>
                <td colSpan={2} />
              </tr>
            </tfoot>
          </table>
        </div>
      </div>

      {/* Customer-wise Outstanding Snapshot (Live Synced with Credit Ledger) */}
      {showHistoryPanel && transportRows.length > 0 && (
        <div className="bg-white rounded-2xl border border-slate-200/80 shadow-2xs overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-100 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Users className="w-4 h-4 text-emerald-600" />
              <h3 className="text-sm font-bold text-slate-900">
                Customer-wise Credit Balance (Live Transport Ledgers)
              </h3>
            </div>
            {onJumpToReports && (
              <button
                type="button"
                onClick={onJumpToReports}
                className="text-xs font-semibold text-emerald-700 hover:underline cursor-pointer"
              >
                Open Credit Ledger →
              </button>
            )}
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-xs sm:text-sm">
              <thead>
                <tr className="bg-slate-50 text-slate-500 text-xs uppercase border-b border-slate-200">
                  <th className="py-2.5 px-4 text-left">Customer / Transport</th>
                  <th className="py-2.5 px-3 text-right">Bills</th>
                  <th className="py-2.5 px-3 text-right">Total Billed</th>
                  <th className="py-2.5 px-3 text-right">Received</th>
                  <th className="py-2.5 px-4 text-right">Balance Pending</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 font-mono-num">
                {transportRows.map((c) => (
                  <tr key={c.id} className="hover:bg-slate-50">
                    <td className="py-2.5 px-4 font-sans font-semibold text-slate-800">
                      {c.name}
                    </td>
                    <td className="py-2.5 px-3 text-right">{formatNum(c.billCount, 0)}</td>
                    <td className="py-2.5 px-3 text-right">{formatINR(c.totalCredit)}</td>
                    <td className="py-2.5 px-3 text-right text-emerald-700">
                      {formatINR(c.totalReceived)}
                    </td>
                    <td
                      className={`py-2.5 px-4 text-right font-bold ${
                        c.outstandingBalance > 0.01 ? 'text-rose-600' : 'text-emerald-600'
                      }`}
                    >
                      {formatINR(c.outstandingBalance)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};
