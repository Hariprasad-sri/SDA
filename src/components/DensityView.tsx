import React, { useCallback, useEffect, useState } from 'react';
import { Thermometer, Plus, Pencil, Trash2, CheckCircle2, AlertTriangle, X } from 'lucide-react';
import type { DensityCheckType, DensityEntry, FuelType } from '@shared/types';
import { api } from '@/lib/api';
import { formatNum } from '@/lib/format';

interface DensityViewProps {
  date: string;
  onToast: (msg: string, tone?: 'success' | 'error') => void;
}

export const DensityView: React.FC<DensityViewProps> = ({ date, onToast }) => {
  const [entries, setEntries] = useState<DensityEntry[]>([]);
  const [loading, setLoading] = useState(false);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [entryDate, setEntryDate] = useState(date);
  const [fuelType, setFuelType] = useState<FuelType>('MS');
  const [checkType, setCheckType] = useState<DensityCheckType>('Morning Check');
  const [observedDensity, setObservedDensity] = useState('');
  const [observedTemp, setObservedTemp] = useState('');
  const [densityAt15C, setDensityAt15C] = useState('');
  const [invoiceDensity, setInvoiceDensity] = useState('');
  const [ttNumber, setTtNumber] = useState('');
  const [remarks, setRemarks] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!editingId) setEntryDate(date);
  }, [date, editingId]);

  const load = useCallback(() => {
    setLoading(true);
    api
      .listDensityLogs()
      .then((res) => setEntries(res.entries))
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const resetForm = () => {
    setEditingId(null);
    setEntryDate(date);
    setFuelType('MS');
    setCheckType('Morning Check');
    setObservedDensity('');
    setObservedTemp('');
    setDensityAt15C('');
    setInvoiceDensity('');
    setTtNumber('');
    setRemarks('');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const d15 = parseFloat(densityAt15C);
    if (!Number.isFinite(d15) || d15 <= 0) return;

    setSaving(true);
    try {
      const payload = {
        date: entryDate,
        fuelType,
        checkType,
        observedDensity: parseFloat(observedDensity) || 0,
        observedTemp: parseFloat(observedTemp) || 0,
        densityAt15C: d15,
        invoiceDensity: parseFloat(invoiceDensity) || 0,
        ttNumber: ttNumber.trim().toUpperCase(),
        remarks: remarks.trim(),
      };
      if (editingId) {
        await api.updateDensityLog(editingId, { id: editingId, ...payload });
        onToast('Density record updated');
      } else {
        await api.createDensityLog(payload);
        onToast('Density record saved');
      }
      resetForm();
      load();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Failed to save density log', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleEdit = (item: DensityEntry) => {
    setEditingId(item.id);
    setEntryDate(item.date);
    setFuelType(item.fuelType);
    setCheckType(item.checkType);
    setObservedDensity(String(item.observedDensity || ''));
    setObservedTemp(String(item.observedTemp || ''));
    setDensityAt15C(String(item.densityAt15C || ''));
    setInvoiceDensity(String(item.invoiceDensity || ''));
    setTtNumber(item.ttNumber);
    setRemarks(item.remarks);
  };

  const handleDelete = async (id: string) => {
    if (!window.confirm('Delete this density check entry?')) return;
    try {
      await api.deleteDensityLog(id);
      if (editingId === id) resetForm();
      onToast('Density entry deleted');
      load();
    } catch {
      onToast('Failed to delete density entry', 'error');
    }
  };

  const previewDiff =
    densityAt15C && invoiceDensity
      ? Number(((parseFloat(densityAt15C) || 0) - (parseFloat(invoiceDensity) || 0)).toFixed(2))
      : null;

  return (
    <div className="space-y-6">
      <div className="bg-white rounded-2xl border border-slate-200 shadow-2xs overflow-hidden">
        <div className="px-5 sm:px-6 py-4 bg-gradient-to-r from-[#0B192C] to-[#12304D] text-white flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-emerald-500/20 text-emerald-300 flex items-center justify-center">
              <Thermometer className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base sm:text-lg font-extrabold">
                Fuel Density Register (15°C ASTM Check)
              </h2>
              <p className="text-xs text-slate-300">
                Standard permissible tolerance: ±3.0 kg/m³ between 15°C Density &amp; Invoice / Last Density
              </p>
            </div>
          </div>

          {previewDiff !== null && (
            <div
              className={`px-3.5 py-1.5 rounded-xl text-xs font-bold font-mono-num ${
                Math.abs(previewDiff) <= 3
                  ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-400/30'
                  : 'bg-rose-500 text-white'
              }`}
            >
              Diff: {previewDiff >= 0 ? '+' : ''}
              {previewDiff} kg/m³ ({Math.abs(previewDiff) <= 3 ? 'WITHIN LIMIT' : 'ALERT'})
            </div>
          )}
        </div>

        {/* Form */}
        <form
          onSubmit={handleSubmit}
          className="p-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3.5 items-end border-b border-slate-100"
        >
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Date</label>
            <input
              type="date"
              required
              value={entryDate}
              onChange={(e) => setEntryDate(e.target.value)}
              className="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-sm font-semibold"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Fuel Type</label>
            <select
              value={fuelType}
              onChange={(e) => setFuelType(e.target.value as FuelType)}
              className="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-sm bg-white font-semibold"
            >
              <option value="MS">MS (Petrol)</option>
              <option value="HSD">HSD (Diesel)</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Check Type</label>
            <select
              value={checkType}
              onChange={(e) => setCheckType(e.target.value as DensityCheckType)}
              className="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-sm bg-white font-semibold"
            >
              <option value="Morning Check">Morning Check</option>
              <option value="Tanker Load">Tanker Load</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">
              Observed Density (kg/m³)
            </label>
            <input
              type="number"
              step="0.1"
              value={observedDensity}
              onChange={(e) => setObservedDensity(e.target.value)}
              placeholder={fuelType === 'MS' ? '738.5' : '828.0'}
              className="w-full font-mono-num px-3 py-2.5 rounded-xl border border-slate-200 text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">
              Observed Temp (°C)
            </label>
            <input
              type="number"
              step="0.1"
              value={observedTemp}
              onChange={(e) => setObservedTemp(e.target.value)}
              placeholder="28.5"
              className="w-full font-mono-num px-3 py-2.5 rounded-xl border border-slate-200 text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">
              Density @ 15°C (kg/m³) *
            </label>
            <input
              type="number"
              step="0.1"
              required
              value={densityAt15C}
              onChange={(e) => setDensityAt15C(e.target.value)}
              placeholder={fuelType === 'MS' ? '748.2' : '836.5'}
              className="w-full font-mono-num font-bold px-3 py-2.5 rounded-xl border border-emerald-300 bg-emerald-50/40 text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">
              Invoice / Ref Density (kg/m³)
            </label>
            <input
              type="number"
              step="0.1"
              value={invoiceDensity}
              onChange={(e) => setInvoiceDensity(e.target.value)}
              placeholder={fuelType === 'MS' ? '747.8' : '836.0'}
              className="w-full font-mono-num px-3 py-2.5 rounded-xl border border-slate-200 text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">
              TT / Tanker No.
            </label>
            <input
              type="text"
              value={ttNumber}
              onChange={(e) => setTtNumber(e.target.value)}
              placeholder="KA-01-TT-1234"
              className="w-full uppercase font-mono-num px-3 py-2.5 rounded-xl border border-slate-200 text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Remarks</label>
            <input
              type="text"
              value={remarks}
              onChange={(e) => setRemarks(e.target.value)}
              placeholder="Hydrometer verified"
              className="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-sm"
            />
          </div>

          <div className="flex gap-2">
            <button
              type="submit"
              disabled={saving}
              className="flex-1 inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold cursor-pointer disabled:opacity-60"
            >
              <Plus className="w-4 h-4" />
              {editingId ? 'Update' : 'Save Density'}
            </button>
            {editingId && (
              <button
                type="button"
                onClick={resetForm}
                className="px-3 py-2.5 rounded-xl border border-slate-200 text-slate-600 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>
        </form>

        {/* Density Register Table */}
        <div className="overflow-x-auto">
          <table className="w-full text-xs sm:text-sm">
            <thead>
              <tr className="bg-slate-50 text-slate-500 text-xs uppercase border-b border-slate-200">
                <th className="py-3 px-4 text-left">Date</th>
                <th className="py-3 px-3 text-center">Fuel</th>
                <th className="py-3 px-3 text-left">Check Type</th>
                <th className="py-3 px-3 text-right">Obs. Density</th>
                <th className="py-3 px-3 text-right">Temp (°C)</th>
                <th className="py-3 px-3 text-right">15°C Density</th>
                <th className="py-3 px-3 text-right">Invoice Density</th>
                <th className="py-3 px-3 text-right">Diff (±3.0)</th>
                <th className="py-3 px-3 text-center">Status</th>
                <th className="py-3 px-3 text-center">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 font-mono-num">
              {loading ? (
                <tr>
                  <td colSpan={10} className="py-8 text-center font-sans text-slate-400">
                    Loading density register...
                  </td>
                </tr>
              ) : entries.length === 0 ? (
                <tr>
                  <td colSpan={10} className="py-8 text-center font-sans text-slate-400">
                    No density logs recorded yet. Add your daily MS &amp; HSD density reading above.
                  </td>
                </tr>
              ) : (
                entries.map((item) => {
                  const hasInv = item.invoiceDensity > 0;
                  const diff = hasInv
                    ? Number((item.densityAt15C - item.invoiceDensity).toFixed(2))
                    : 0;
                  const pass = !hasInv || Math.abs(diff) <= 3.0;
                  return (
                    <tr key={item.id} className="hover:bg-slate-50">
                      <td className="py-2.5 px-4 font-sans font-bold text-slate-800 whitespace-nowrap">
                        {item.date}
                      </td>
                      <td className="py-2.5 px-3 text-center font-sans">
                        <span
                          className={`px-2 py-0.5 rounded-md text-xs font-bold ${
                            item.fuelType === 'MS'
                              ? 'bg-emerald-100 text-emerald-800'
                              : 'bg-sky-100 text-sky-900'
                          }`}
                        >
                          {item.fuelType}
                        </span>
                      </td>
                      <td className="py-2.5 px-3 font-sans text-xs">
                        <div className="font-semibold text-slate-800">{item.checkType}</div>
                        {item.ttNumber && (
                          <div className="text-[11px] text-slate-500 font-mono-num">
                            TT: {item.ttNumber}
                          </div>
                        )}
                      </td>
                      <td className="py-2.5 px-3 text-right">{formatNum(item.observedDensity, 1)}</td>
                      <td className="py-2.5 px-3 text-right">{formatNum(item.observedTemp, 1)}°</td>
                      <td className="py-2.5 px-3 text-right font-bold text-slate-900">
                        {formatNum(item.densityAt15C, 1)}
                      </td>
                      <td className="py-2.5 px-3 text-right">
                        {hasInv ? formatNum(item.invoiceDensity, 1) : '—'}
                      </td>
                      <td
                        className={`py-2.5 px-3 text-right font-bold ${
                          pass ? 'text-emerald-700' : 'text-rose-600'
                        }`}
                      >
                        {hasInv ? `${diff >= 0 ? '+' : ''}${formatNum(diff, 2)}` : '—'}
                      </td>
                      <td className="py-2.5 px-3 text-center font-sans">
                        {pass ? (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 text-[11px] font-bold">
                            <CheckCircle2 className="w-3 h-3" /> OK
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-rose-50 text-rose-700 text-[11px] font-bold">
                            <AlertTriangle className="w-3 h-3" /> ALERT
                          </span>
                        )}
                      </td>
                      <td className="py-2.5 px-3 text-center">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => handleEdit(item)}
                            className="p-1.5 text-emerald-700 hover:bg-emerald-50 rounded-lg cursor-pointer"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDelete(item.id)}
                            className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg cursor-pointer"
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
    </div>
  );
};
