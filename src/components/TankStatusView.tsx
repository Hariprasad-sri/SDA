import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Gauge,
  Fuel,
  Droplets,
  AlertTriangle,
  CheckCircle2,
  Pencil,
  RefreshCw,
  History,
  X,
  Save,
  Trash2,
  Clock,
  ArrowUpDown,
} from 'lucide-react';
import type {
  DailyAccountSummary,
  FuelTank,
  FuelType,
  TankStockHistoryEntry,
  TankStockLevelStatus,
} from '@shared/types';
import { api } from '@/lib/api';
import { formatDateDDMMYYYY, formatLitres, formatNum } from '@/lib/format';

interface TankStatusViewProps {
  date: string;
  dailySummary: DailyAccountSummary;
  onSelectDate: (date: string) => void;
  onToast: (msg: string, tone?: 'success' | 'error') => void;
}

export function getTankStatus(tank: FuelTank): {
  pct: number;
  status: TankStockLevelStatus;
} {
  const cap = Math.max(1, Number(tank.capacityLitres) || 1);
  const stock = Math.max(0, Number(tank.currentStock) || 0);
  const pct = Math.min(100, Number(((stock / cap) * 100).toFixed(2)));
  const lowThresh = Math.max(0, Number(tank.lowStockThreshold) || 0);
  const critThresh = Math.max(lowThresh * 0.5, cap * 0.12);

  if (stock <= critThresh) {
    return { pct, status: 'Critical' };
  }
  if (stock <= lowThresh) {
    return { pct, status: 'Low' };
  }
  return { pct, status: 'Normal' };
}

function formatDateTime(iso: string): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  });
}

export const TankStatusView: React.FC<TankStatusViewProps> = ({
  date,
  onToast,
}) => {
  const [tanks, setTanks] = useState<FuelTank[]>([]);
  const [dsrSync, setDsrSync] = useState<{
    date: string;
    ebms: { exists: boolean; tank1Stock: number; tank2Stock: number; tank3Stock: number; totalDipStock: number };
    hsd: { exists: boolean; tank1Stock: number; tank2Stock: number; tank3Stock: number; totalDipStock: number };
  } | null>(null);
  const [history, setHistory] = useState<TankStockHistoryEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [fuelFilter, setFuelFilter] = useState<'ALL' | 'MS' | 'HSD' | 'LOW'>('ALL');
  const [historyTankFilter, setHistoryTankFilter] = useState<string>('');

  // Modal states
  const [editingTank, setEditingTank] = useState<FuelTank | null>(null);
  const [updatingTank, setUpdatingTank] = useState<FuelTank | null>(null);

  const loadAll = useCallback(() => {
    setLoading(true);
    Promise.all([
      api.listFuelTanks(date),
      api.listTankStockHistory({ tankId: historyTankFilter || undefined, limit: 100 }),
    ])
      .then(([tankRes, histRes]) => {
        setTanks(tankRes.tanks);
        setDsrSync(tankRes.dsrSync ?? null);
        setHistory(histRes.history);
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [date, historyTankFilter]);

  useEffect(() => {
    loadAll();
    const refresh = () => loadAll();
    window.addEventListener('shridevi:recon-modules-changed', refresh);
    window.addEventListener('focus', refresh);
    return () => {
      window.removeEventListener('shridevi:recon-modules-changed', refresh);
      window.removeEventListener('focus', refresh);
    };
  }, [loadAll]);

  // Top Summary Dashboard Calculations — Total MS & HSD Stock sourced directly from DSR Column 14 (Col 9 + Col 11 + Col 13)
  const summary = useMemo(() => {
    const msTanks = tanks.filter((t) => t.fuelType === 'MS');
    const hsdTanks = tanks.filter((t) => t.fuelType === 'HSD');
    const totalMsStock = dsrSync
      ? dsrSync.ebms.totalDipStock
      : msTanks.reduce((s, t) => s + t.currentStock, 0);
    const totalHsdStock = dsrSync
      ? dsrSync.hsd.totalDipStock
      : hsdTanks.reduce((s, t) => s + t.currentStock, 0);
    const totalMsCap = msTanks.reduce((s, t) => s + t.capacityLitres, 0);
    const totalHsdCap = hsdTanks.reduce((s, t) => s + t.capacityLitres, 0);
    const totalCap = totalMsCap + totalHsdCap;
    const totalStock = totalMsStock + totalHsdStock;
    const overallPct = totalCap > 0 ? Number(((totalStock / totalCap) * 100).toFixed(2)) : 0;
    const lowStockCount = tanks.filter((t) => getTankStatus(t).status !== 'Normal').length;
    const criticalCount = tanks.filter((t) => getTankStatus(t).status === 'Critical').length;

    return {
      totalTanks: tanks.length,
      msCount: msTanks.length,
      hsdCount: hsdTanks.length,
      totalMsStock,
      totalHsdStock,
      totalMsCap,
      totalHsdCap,
      totalStock,
      totalCap,
      overallPct,
      lowStockCount,
      criticalCount,
    };
  }, [tanks, dsrSync]);

  const visibleTanks = useMemo(() => {
    if (fuelFilter === 'MS') return tanks.filter((t) => t.fuelType === 'MS');
    if (fuelFilter === 'HSD') return tanks.filter((t) => t.fuelType === 'HSD');
    if (fuelFilter === 'LOW') return tanks.filter((t) => getTankStatus(t).status !== 'Normal');
    return tanks;
  }, [tanks, fuelFilter]);

  const handleDeleteHistory = async (id: string) => {
    if (!window.confirm('Delete this stock history log entry?')) return;
    try {
      await api.deleteTankStockHistory(id);
      onToast('Stock history entry deleted');
      loadAll();
    } catch {
      onToast('Failed to delete history entry', 'error');
    }
  };

  return (
    <div className="space-y-6">
      {/* Top Banner Header */}
      <div className="rounded-2xl bg-gradient-to-r from-[#0B192C] via-[#102845] to-[#0B2A3E] text-white p-5 sm:p-6 shadow-md flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3.5">
          <div className="w-12 h-12 rounded-2xl bg-emerald-500/20 border border-emerald-400/30 flex items-center justify-center shrink-0">
            <Gauge className="w-6 h-6 text-emerald-300" />
          </div>
          <div>
            <div className="text-[11px] font-bold uppercase tracking-widest text-emerald-400">
              Shridevi Agency · Underground Storage Monitoring · {formatDateDDMMYYYY(date)}
            </div>
            <h2 className="text-xl sm:text-2xl font-extrabold tracking-tight">
              Fuel Tank Status Dashboard
            </h2>
            <p className="text-xs sm:text-sm text-slate-300 mt-0.5">
              Synced automatically to EBMS &amp; HSD DSR Column 14 (Total Dip Stock = Col 9 + Col 11 + Col 13) for {formatDateDDMMYYYY(date)}
            </p>
          </div>
        </div>

        {/* Overall Fill Pill */}
        <div className="rounded-2xl bg-white/10 border border-white/15 px-5 py-3 min-w-[210px]">
          <div className="flex items-center justify-between text-xs text-slate-300 font-semibold">
            <span>Overall Stock Level</span>
            <span className="font-mono-num font-extrabold text-emerald-300 text-base">
              {summary.overallPct.toFixed(2)}%
            </span>
          </div>
          <div className="mt-2 h-2.5 rounded-full bg-white/15 overflow-hidden">
            <div
              className={`h-full rounded-full transition-all duration-500 ${
                summary.overallPct < 20
                  ? 'bg-rose-500'
                  : summary.overallPct < 35
                  ? 'bg-amber-400'
                  : 'bg-emerald-400'
              }`}
              style={{ width: `${Math.min(100, summary.overallPct)}%` }}
            />
          </div>
          <div className="mt-1.5 text-[11px] text-slate-300 font-mono-num">
            {formatLitres(summary.totalStock)} / {formatLitres(summary.totalCap)}
          </div>
        </div>
      </div>

      {/* 7-KPI Tank Summary Dashboard */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-7 gap-3.5">
        <SummaryCard
          label="Total Tanks"
          value={String(summary.totalTanks)}
          sub={`${summary.msCount} MS · ${summary.hsdCount} HSD`}
          accent="navy"
        />
        <SummaryCard
          label="Total MS Stock"
          value={formatLitres(summary.totalMsStock)}
          sub={
            summary.totalMsCap > 0
              ? `${((summary.totalMsStock / summary.totalMsCap) * 100).toFixed(1)}% full`
              : '0%'
          }
          accent="emerald"
        />
        <SummaryCard
          label="Total HSD Stock"
          value={formatLitres(summary.totalHsdStock)}
          sub={
            summary.totalHsdCap > 0
              ? `${((summary.totalHsdStock / summary.totalHsdCap) * 100).toFixed(1)}% full`
              : '0%'
          }
          accent="sky"
        />
        <SummaryCard
          label="Total MS Capacity"
          value={formatLitres(summary.totalMsCap)}
          sub={`${summary.msCount} MS Tank`}
        />
        <SummaryCard
          label="Total HSD Capacity"
          value={formatLitres(summary.totalHsdCap)}
          sub={`${summary.hsdCount} HSD Tank`}
        />
        <SummaryCard
          label="Low Stock Tanks"
          value={String(summary.lowStockCount)}
          sub={summary.criticalCount > 0 ? `${summary.criticalCount} Critical` : 'All healthy'}
          accent={summary.lowStockCount > 0 ? 'danger' : 'emerald'}
        />
        <SummaryCard
          label="Overall Stock %"
          value={`${summary.overallPct.toFixed(2)}%`}
          sub={`${formatNum(summary.totalStock, 0)} L avail.`}
          accent="navy"
        />
      </div>

      {/* Filter Bar + Legend */}
      <div className="bg-white rounded-2xl border border-slate-200 px-4 py-3 flex flex-wrap items-center justify-between gap-3 shadow-2xs">
        <div className="flex flex-wrap items-center gap-2">
          {(
            [
              { id: 'ALL', label: `All Tanks (${tanks.length})` },
              { id: 'MS', label: `MS Petrol (${summary.msCount})` },
              { id: 'HSD', label: `HSD Diesel (${summary.hsdCount})` },
              { id: 'LOW', label: `Low / Critical (${summary.lowStockCount})` },
            ] as const
          ).map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => setFuelFilter(f.id)}
              className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold transition cursor-pointer ${
                fuelFilter === f.id
                  ? 'bg-[#0B192C] text-white shadow-xs'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-4 text-xs font-semibold text-slate-600">
          <span className="inline-flex items-center gap-1.5">
            <span className="w-3 h-3 rounded-full bg-emerald-500" /> Normal Stock
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-3 h-3 rounded-full bg-amber-400" /> Low Stock
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-3 h-3 rounded-full bg-rose-500" /> Critical Stock
          </span>
        </div>
      </div>

      {/* 8 Visual Tank Cards Grid */}
      {loading ? (
        <div className="bg-white rounded-2xl border border-slate-200 p-12 text-center text-sm text-slate-400">
          Loading tank status gauges...
        </div>
      ) : visibleTanks.length === 0 ? (
        <div className="bg-white rounded-2xl border border-slate-200 p-12 text-center text-sm text-slate-500">
          No tanks match the selected filter.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 max-w-4xl">
          {visibleTanks.map((tank) => (
            <TankCard
              key={tank.id}
              tank={tank}
              onUpdateStock={() => setUpdatingTank(tank)}
              onEditDetails={() => setEditingTank(tank)}
            />
          ))}
        </div>
      )}

      {/* Date-wise Tank Stock History */}
      <div className="bg-white rounded-2xl border border-slate-200/90 shadow-2xs overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-100 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <History className="w-4 h-4 text-emerald-600" />
            <div>
              <h3 className="text-sm font-bold text-slate-900">Date-wise Tank Stock Update History</h3>
              <p className="text-xs text-slate-500">
                Permanent log of every tank filling, dip closing stock &amp; adjustment
              </p>
            </div>
          </div>

          <select
            value={historyTankFilter}
            onChange={(e) => setHistoryTankFilter(e.target.value)}
            className="px-3 py-1.5 rounded-xl border border-slate-200 bg-slate-50 text-xs font-semibold text-slate-700 focus:outline-none focus:border-emerald-600"
          >
            <option value="">All Tanks History</option>
            {tanks.map((t) => (
              <option key={t.id} value={t.id}>
                {t.tankName} ({t.fuelType})
              </option>
            ))}
          </select>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-xs sm:text-sm">
            <thead>
              <tr className="bg-slate-50 text-slate-500 text-xs uppercase tracking-wider border-b border-slate-200">
                <th className="py-3 px-4 text-left">Date</th>
                <th className="py-3 px-3 text-left">Tank</th>
                <th className="py-3 px-3 text-right">Opening (L)</th>
                <th className="py-3 px-3 text-right">Received / Filled</th>
                <th className="py-3 px-3 text-right">Adjustment (L)</th>
                <th className="py-3 px-3 text-right">Closing Stock</th>
                <th className="py-3 px-3 text-left">Remarks</th>
                <th className="py-3 px-3 text-center">Del</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {history.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-8 text-center text-slate-400">
                    No stock update history yet. Click <strong>Update Stock</strong> on any tank
                    card above to log a refill or closing stock reading.
                  </td>
                </tr>
              ) : (
                history.map((h) => (
                  <tr key={h.id} className="hover:bg-slate-50/80">
                    <td className="py-2.5 px-4 font-mono-num font-bold text-slate-800 whitespace-nowrap">
                      {h.date}
                    </td>
                    <td className="py-2.5 px-3">
                      <span
                        className={`inline-flex px-2 py-0.5 rounded-md text-[10px] font-bold mr-1.5 ${
                          h.fuelType === 'MS'
                            ? 'bg-emerald-100 text-emerald-800'
                            : 'bg-sky-100 text-sky-900'
                        }`}
                      >
                        {h.fuelType}
                      </span>
                      <span className="font-semibold text-slate-900">{h.tankName}</span>
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono-num">
                      {formatNum(h.openingStock)} L
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono-num text-emerald-700 font-semibold">
                      {h.fuelReceived > 0 ? `+${formatNum(h.fuelReceived)} L` : '—'}
                    </td>
                    <td
                      className={`py-2.5 px-3 text-right font-mono-num font-semibold ${
                        h.stockAdjustment < 0
                          ? 'text-rose-600'
                          : h.stockAdjustment > 0
                          ? 'text-emerald-700'
                          : 'text-slate-400'
                      }`}
                    >
                      {h.stockAdjustment !== 0
                        ? `${h.stockAdjustment > 0 ? '+' : ''}${formatNum(h.stockAdjustment)} L`
                        : '0.00 L'}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono-num font-extrabold text-[#0B192C]">
                      {formatLitres(h.closingStock)}
                    </td>
                    <td className="py-2.5 px-3 text-xs text-slate-500">{h.remarks || '—'}</td>
                    <td className="py-2.5 px-3 text-center">
                      <button
                        type="button"
                        onClick={() => handleDeleteHistory(h.id)}
                        className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg cursor-pointer"
                        title="Delete log entry"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Edit Tank Details Modal */}
      {editingTank && (
        <EditTankModal
          tank={editingTank}
          onClose={() => setEditingTank(null)}
          onSaved={() => {
            setEditingTank(null);
            onToast(`${editingTank.tankName} details updated`);
            loadAll();
          }}
          onError={(msg) => onToast(msg, 'error')}
        />
      )}

      {/* Update Stock Modal */}
      {updatingTank && (
        <StockUpdateModal
          tank={updatingTank}
          defaultDate={date}
          onClose={() => setUpdatingTank(null)}
          onSaved={() => {
            setUpdatingTank(null);
            onToast(`${updatingTank.tankName} stock updated & logged`);
            loadAll();
          }}
          onError={(msg) => onToast(msg, 'error')}
        />
      )}
    </div>
  );
};

// ---------- Individual Visual Tank Card ----------
const TankCard: React.FC<{
  tank: FuelTank;
  onUpdateStock: () => void;
  onEditDetails: () => void;
}> = ({ tank, onUpdateStock, onEditDetails }) => {
  const { pct, status } = getTankStatus(tank);
  const isMS = tank.fuelType === 'MS';

  const statusStyles = {
    Normal: {
      badge: 'bg-emerald-50 text-emerald-700 border-emerald-200',
      border: 'border-slate-200/90 hover:border-emerald-300',
      fillTop: '#34D399',
      fillBottom: '#059669',
      wave: '#6EE7B7',
      pctText: 'text-emerald-700',
    },
    Low: {
      badge: 'bg-amber-50 text-amber-800 border-amber-300',
      border: 'border-amber-300 hover:border-amber-400',
      fillTop: '#FBBF24',
      fillBottom: '#D97706',
      wave: '#FDE68A',
      pctText: 'text-amber-700',
    },
    Critical: {
      badge: 'bg-rose-50 text-rose-700 border-rose-300',
      border: 'border-rose-300 hover:border-rose-400 ring-1 ring-rose-200/70',
      fillTop: '#F87171',
      fillBottom: '#DC2626',
      wave: '#FCA5A5',
      pctText: 'text-rose-700',
    },
  }[status];

  return (
    <div
      className={`bg-white rounded-2xl border shadow-xs transition hover:shadow-md overflow-hidden flex flex-col ${statusStyles.border}`}
    >
      {/* Card Top Bar */}
      <div className="px-4 py-3 bg-[#0B192C] text-white flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <span
            className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 ${
              isMS ? 'bg-emerald-500/20 text-emerald-300' : 'bg-sky-500/20 text-sky-300'
            }`}
          >
            {isMS ? <Fuel className="w-4 h-4" /> : <Droplets className="w-4 h-4" />}
          </span>
          <div className="min-w-0">
            <h3 className="text-sm font-extrabold uppercase tracking-wide truncate">
              {tank.tankName}
            </h3>
            <div className="text-[10px] text-slate-300 font-semibold">
              {isMS ? 'MS (Petrol)' : 'HSD (Diesel)'}
            </div>
          </div>
        </div>

        <span
          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold border shrink-0 ${statusStyles.badge}`}
        >
          {status === 'Normal' ? (
            <CheckCircle2 className="w-3 h-3" />
          ) : (
            <AlertTriangle className="w-3 h-3" />
          )}
          {status === 'Normal' ? 'Normal' : status === 'Low' ? 'Low Stock' : 'Critical'}
        </span>
      </div>

      {/* Realistic Vertical Fuel Tank SVG Graphic */}
      <div className="px-4 pt-5 pb-3 bg-gradient-to-b from-slate-50 to-white flex flex-col items-center">
        <VerticalTankGraphic
          id={tank.id}
          pct={pct}
          fillTop={statusStyles.fillTop}
          fillBottom={statusStyles.fillBottom}
          waveColor={statusStyles.wave}
        />
      </div>

      {/* Tank Metrics */}
      <div className="px-4 pb-4 space-y-2 text-xs flex-1">
        <div className="rounded-xl bg-slate-50 border border-slate-100 divide-y divide-slate-200/70">
          <div className="px-3 py-2 flex items-center justify-between">
            <span className="text-slate-500 font-medium">Capacity</span>
            <span className="font-mono-num font-bold text-slate-800">
              {formatNum(tank.capacityLitres, 0)} L
            </span>
          </div>
          <div className="px-3 py-2 flex items-center justify-between">
            <span className="text-slate-500 font-medium">Current Stock</span>
            <span className="font-mono-num font-extrabold text-slate-900 text-sm">
              {formatNum(tank.currentStock, 0)} L
            </span>
          </div>
          <div className="px-3 py-2 flex items-center justify-between">
            <span className="text-slate-500 font-medium">Stock Level</span>
            <span className={`font-mono-num font-extrabold text-sm ${statusStyles.pctText}`}>
              {pct.toFixed(2)}%
            </span>
          </div>
          <div className="px-3 py-1.5 flex items-center justify-between text-[11px]">
            <span className="text-slate-400">Low Stock Alert</span>
            <span className="font-mono-num font-semibold text-slate-600">
              ≤ {formatNum(tank.lowStockThreshold, 0)} L
            </span>
          </div>
        </div>

        <div className="flex items-center gap-1.5 text-[11px] text-slate-400 pt-1">
          <Clock className="w-3 h-3 shrink-0" />
          <span className="truncate">Updated: {formatDateTime(tank.lastUpdatedAt)}</span>
        </div>
      </div>

      {/* Card Footer Actions */}
      <div className="px-4 pb-4 grid grid-cols-2 gap-2">
        <button
          type="button"
          onClick={onUpdateStock}
          className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition cursor-pointer"
        >
          <ArrowUpDown className="w-3.5 h-3.5" />
          Update Stock
        </button>
        <button
          type="button"
          onClick={onEditDetails}
          className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-bold transition cursor-pointer"
        >
          <Pencil className="w-3.5 h-3.5" />
          Edit Tank
        </button>
      </div>
    </div>
  );
};

// ---------- Realistic Vertical Cylindrical Fuel Tank SVG ----------
const VerticalTankGraphic: React.FC<{
  id: string;
  pct: number;
  fillTop: string;
  fillBottom: string;
  waveColor: string;
}> = ({ id, pct, fillTop, fillBottom, waveColor }) => {
  const safeId = id.replace(/[^a-zA-Z0-9_-]/g, '');
  const clamped = Math.max(0, Math.min(100, pct));
  // Tank inner cavity runs from y = 26 to y = 148 (height = 122)
  const cavityTop = 26;
  const cavityHeight = 122;
  const liquidHeight = (clamped / 100) * cavityHeight;
  const liquidY = cavityTop + (cavityHeight - liquidHeight);

  return (
    <div className="relative w-40 h-44 flex items-center justify-center select-none">
      <svg viewBox="0 0 160 176" className="w-full h-full drop-shadow-sm">
        <defs>
          {/* Cylindrical Metallic Shell Gradient */}
          <linearGradient id={`shell-${safeId}`} x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor="#cbd5e1" />
            <stop offset="22%" stopColor="#f1f5f9" />
            <stop offset="55%" stopColor="#e2e8f0" />
            <stop offset="88%" stopColor="#94a3b8" />
            <stop offset="100%" stopColor="#64748b" />
          </linearGradient>

          {/* Liquid Vertical Gradient */}
          <linearGradient id={`liq-${safeId}`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={fillTop} />
            <stop offset="100%" stopColor={fillBottom} />
          </linearGradient>

          {/* Gloss Overlay */}
          <linearGradient id={`gloss-${safeId}`} x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor="rgba(255,255,255,0.28)" />
            <stop offset="25%" stopColor="rgba(255,255,255,0.06)" />
            <stop offset="75%" stopColor="rgba(15,23,42,0.04)" />
            <stop offset="100%" stopColor="rgba(15,23,42,0.18)" />
          </linearGradient>

          {/* Tank Inner Cavity Clip */}
          <clipPath id={`clip-${safeId}`}>
            <rect x="30" y="26" width="100" height="122" rx="18" ry="18" />
          </clipPath>
        </defs>

        {/* Top Manhole / Fill Pipe Assembly */}
        <rect x="66" y="8" width="28" height="10" rx="3" fill="#334155" />
        <rect x="60" y="15" width="40" height="6" rx="2" fill="#475569" />
        <rect x="44" y="16" width="10" height="8" rx="2" fill="#64748b" />
        <rect x="106" y="16" width="10" height="8" rx="2" fill="#64748b" />

        {/* Outer Steel Tank Shell */}
        <rect
          x="26"
          y="22"
          width="108"
          height="130"
          rx="22"
          ry="22"
          fill={`url(#shell-${safeId})`}
          stroke="#475569"
          strokeWidth="2"
        />

        {/* Inner Cutaway Window Background */}
        <rect
          x="30"
          y="26"
          width="100"
          height="122"
          rx="18"
          ry="18"
          fill="#0f172a"
          fillOpacity="0.08"
        />

        {/* Dynamic Fuel Liquid Fill */}
        <g clipPath={`url(#clip-${safeId})`}>
          {clamped > 0 && (
            <>
              <rect
                x="28"
                y={liquidY}
                width="104"
                height={liquidHeight + 6}
                fill={`url(#liq-${safeId})`}
                className="transition-all duration-500"
              />
              {/* Liquid Surface Meniscus / Wave */}
              <ellipse
                cx="80"
                cy={liquidY}
                rx="52"
                ry="5"
                fill={waveColor}
                fillOpacity="0.75"
                className="transition-all duration-500"
              />
            </>
          )}
          {/* Cylindrical Glass Specular Highlight */}
          <rect x="30" y="26" width="100" height="122" fill={`url(#gloss-${safeId})`} />
        </g>

        {/* Calibration Level Ticks (Right Side Gauge) */}
        {[25, 50, 75].map((mark) => {
          const y = cavityTop + ((100 - mark) / 100) * cavityHeight;
          return (
            <g key={mark}>
              <line x1="116" y1={y} x2="128" y2={y} stroke="#334155" strokeWidth="1.5" opacity="0.65" />
              <text x="135" y={y + 3} fontSize="8" fontWeight="700" fill="#64748b">
                {mark}%
              </text>
            </g>
          );
        })}

        {/* Heavy Industrial Base Supports */}
        <path d="M40 151 L34 166 L52 166 L54 152 Z" fill="#1e293b" />
        <path d="M120 151 L126 166 L108 166 L106 152 Z" fill="#1e293b" />
        <rect x="26" y="165" width="108" height="5" rx="2.5" fill="#0f172a" opacity="0.85" />
      </svg>

      {/* Center Percentage Badge */}
      <div className="absolute inset-0 flex items-center justify-center pointer-events-none pb-2">
        <div className="px-2.5 py-1 rounded-xl bg-white/92 backdrop-blur-xs shadow-sm border border-slate-200/90 text-center">
          <div className="text-sm font-extrabold font-mono-num text-slate-900 leading-none">
            {clamped.toFixed(1)}%
          </div>
        </div>
      </div>
    </div>
  );
};

// ---------- Summary Card ----------
const SummaryCard: React.FC<{
  label: string;
  value: string;
  sub: string;
  accent?: 'navy' | 'emerald' | 'sky' | 'danger';
}> = ({ label, value, sub, accent }) => {
  const cls =
    accent === 'navy'
      ? 'bg-[#0B192C] text-white border-slate-800'
      : accent === 'emerald'
      ? 'bg-emerald-50/70 text-emerald-950 border-emerald-200'
      : accent === 'sky'
      ? 'bg-sky-50/70 text-slate-900 border-sky-200'
      : accent === 'danger'
      ? 'bg-rose-50 text-rose-900 border-rose-200'
      : 'bg-white text-slate-900 border-slate-200';

  return (
    <div className={`rounded-2xl border p-3.5 sm:p-4 shadow-2xs ${cls}`}>
      <div
        className={`text-[11px] font-bold uppercase tracking-wider ${
          accent === 'navy' ? 'text-emerald-400' : 'opacity-70'
        }`}
      >
        {label}
      </div>
      <div className="text-lg sm:text-xl font-extrabold font-mono-num mt-1 leading-tight">
        {value}
      </div>
      <div
        className={`text-[11px] mt-1 font-medium ${
          accent === 'navy' ? 'text-slate-300' : 'opacity-70'
        }`}
      >
        {sub}
      </div>
    </div>
  );
};

// ---------- Edit Tank Details Modal ----------
const EditTankModal: React.FC<{
  tank: FuelTank;
  onClose: () => void;
  onSaved: () => void;
  onError: (msg: string) => void;
}> = ({ tank, onClose, onSaved, onError }) => {
  const [tankName, setTankName] = useState(tank.tankName);
  const [fuelType, setFuelType] = useState<FuelType>(tank.fuelType);
  const [capacityLitres, setCapacityLitres] = useState(String(tank.capacityLitres));
  const [currentStock, setCurrentStock] = useState(String(tank.currentStock));
  const [lowStockThreshold, setLowStockThreshold] = useState(String(tank.lowStockThreshold));
  const [saving, setSaving] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await api.updateFuelTank(tank.id, {
        tankName: tankName.trim() || tank.tankName,
        fuelType,
        capacityLitres: parseFloat(capacityLitres) || tank.capacityLitres,
        currentStock: parseFloat(currentStock) || 0,
        lowStockThreshold: parseFloat(lowStockThreshold) || 0,
      });
      onSaved();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Failed to update tank');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4">
      <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-md overflow-hidden">
        <div className="px-5 py-4 bg-[#0B192C] text-white flex items-center justify-between">
          <div>
            <h3 className="text-base font-bold">Edit Tank Details</h3>
            <p className="text-xs text-slate-300">{tank.tankName}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/10 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Tank Name</label>
            <input
              type="text"
              required
              value={tankName}
              onChange={(e) => setTankName(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm font-semibold focus:border-emerald-600 focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Fuel Type</label>
              <select
                value={fuelType}
                onChange={(e) => setFuelType(e.target.value as FuelType)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-white text-sm font-semibold focus:border-emerald-600 focus:outline-none"
              >
                <option value="MS">MS (Petrol)</option>
                <option value="HSD">HSD (Diesel)</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                Tank Capacity (L)
              </label>
              <input
                type="number"
                step="1"
                required
                min="1"
                value={capacityLitres}
                onChange={(e) => setCapacityLitres(e.target.value)}
                className="w-full font-mono-num font-bold px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm focus:border-emerald-600 focus:outline-none"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                Current Stock (L)
              </label>
              <input
                type="number"
                step="0.01"
                required
                min="0"
                value={currentStock}
                onChange={(e) => setCurrentStock(e.target.value)}
                className="w-full font-mono-num font-bold px-3.5 py-2.5 rounded-xl border border-emerald-300 bg-emerald-50/40 text-sm focus:border-emerald-600 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                Low Stock Threshold (L)
              </label>
              <input
                type="number"
                step="1"
                required
                min="0"
                value={lowStockThreshold}
                onChange={(e) => setLowStockThreshold(e.target.value)}
                className="w-full font-mono-num font-bold px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm focus:border-emerald-600 focus:outline-none"
              />
            </div>
          </div>

          <div className="pt-2 flex justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl border border-slate-200 text-slate-600 text-xs font-semibold hover:bg-slate-50 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-1.5 px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer disabled:opacity-60"
            >
              <Save className="w-4 h-4" />
              {saving ? 'Saving...' : 'Save Tank Details'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

// ---------- Stock Update Modal ----------
const StockUpdateModal: React.FC<{
  tank: FuelTank;
  defaultDate: string;
  onClose: () => void;
  onSaved: () => void;
  onError: (msg: string) => void;
}> = ({ tank, defaultDate, onClose, onSaved, onError }) => {
  const [date, setDate] = useState(defaultDate);
  const [openingStock, setOpeningStock] = useState(String(tank.currentStock));
  const [fuelReceived, setFuelReceived] = useState('0');
  const [stockAdjustment, setStockAdjustment] = useState('0');
  const [closingStock, setClosingStock] = useState(String(tank.currentStock));
  const [remarks, setRemarks] = useState('');
  const [saving, setSaving] = useState(false);

  const recalcClosing = (openStr: string, recvStr: string, adjStr: string) => {
    const o = parseFloat(openStr) || 0;
    const r = parseFloat(recvStr) || 0;
    const a = parseFloat(adjStr) || 0;
    setClosingStock(String(Math.max(0, Number((o + r + a).toFixed(2)))));
  };

  const handleClosingManual = (val: string) => {
    setClosingStock(val);
    const o = parseFloat(openingStock) || 0;
    const r = parseFloat(fuelReceived) || 0;
    const c = parseFloat(val) || 0;
    setStockAdjustment(String(Number((c - (o + r)).toFixed(2))));
  };

  const numClosing = Math.max(0, parseFloat(closingStock) || 0);
  const previewPct =
    tank.capacityLitres > 0
      ? Math.min(100, Number(((numClosing / tank.capacityLitres) * 100).toFixed(2)))
      : 0;
  const exceedsCap = numClosing > tank.capacityLitres;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await api.recordTankStockUpdate(tank.id, {
        date,
        openingStock: parseFloat(openingStock) || 0,
        fuelReceived: parseFloat(fuelReceived) || 0,
        stockAdjustment: parseFloat(stockAdjustment) || 0,
        closingStock: numClosing,
        remarks: remarks.trim(),
      });
      onSaved();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Stock update failed');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4">
      <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-lg overflow-hidden">
        <div className="px-5 py-4 bg-gradient-to-r from-[#0B192C] to-[#133252] text-white flex items-center justify-between">
          <div>
            <div className="text-[10px] font-bold uppercase tracking-widest text-emerald-400">
              {tank.fuelType} · Capacity {formatNum(tank.capacityLitres, 0)} L
            </div>
            <h3 className="text-base font-extrabold">Update Stock — {tank.tankName}</h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/10 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Update Date</label>
              <input
                type="date"
                required
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm font-semibold"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                Opening Stock (L)
              </label>
              <input
                type="number"
                step="0.01"
                value={openingStock}
                onChange={(e) => {
                  setOpeningStock(e.target.value);
                  recalcClosing(e.target.value, fuelReceived, stockAdjustment);
                }}
                className="w-full font-mono-num font-bold px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-emerald-700 mb-1">
                + Fuel Received / Tank Filling (L)
              </label>
              <input
                type="number"
                step="0.01"
                value={fuelReceived}
                onChange={(e) => {
                  setFuelReceived(e.target.value);
                  recalcClosing(openingStock, e.target.value, stockAdjustment);
                }}
                placeholder="0.00"
                className="w-full font-mono-num font-bold px-3.5 py-2.5 rounded-xl border border-emerald-300 bg-emerald-50/40 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                ± Stock Adjustment / Sales (L)
              </label>
              <input
                type="number"
                step="0.01"
                value={stockAdjustment}
                onChange={(e) => {
                  setStockAdjustment(e.target.value);
                  recalcClosing(openingStock, fuelReceived, e.target.value);
                }}
                placeholder="e.g. -1200"
                className="w-full font-mono-num font-bold px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm"
              />
            </div>
          </div>

          {/* Closing Stock Auto Balance Box */}
          <div className="rounded-2xl bg-[#0B192C] text-white p-4 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <div className="text-[11px] font-bold uppercase tracking-wider text-emerald-400">
                  Closing Stock / New Tank Balance (L)
                </div>
                <div className="text-[11px] text-slate-300">
                  Auto-calculated (or type physical dip directly)
                </div>
              </div>
              <input
                type="number"
                step="0.01"
                value={closingStock}
                onChange={(e) => handleClosingManual(e.target.value)}
                className="w-36 text-right font-mono-num font-extrabold text-xl text-emerald-300 bg-white/10 border border-white/20 rounded-xl px-3 py-1.5 focus:outline-none focus:border-emerald-400"
              />
            </div>

            <div className="flex items-center justify-between text-xs pt-1">
              <span className="text-slate-300">New Tank Level</span>
              <span className="font-mono-num font-bold text-emerald-300">
                {previewPct.toFixed(2)}% of {formatNum(tank.capacityLitres, 0)} L
              </span>
            </div>

            {exceedsCap && (
              <div className="text-xs text-amber-300 flex items-center gap-1.5 pt-1">
                <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                Warning: Closing stock exceeds configured tank capacity!
              </div>
            )}
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">
              Remarks / Invoice / Tanker Note
            </label>
            <input
              type="text"
              value={remarks}
              onChange={(e) => setRemarks(e.target.value)}
              placeholder="e.g. BPCL 12KL decanted, Morning dip verified..."
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm focus:border-emerald-600 focus:outline-none"
            />
          </div>

          <div className="pt-2 flex justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl border border-slate-200 text-slate-600 text-xs font-semibold hover:bg-slate-50 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-1.5 px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer disabled:opacity-60"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              {saving ? 'Updating...' : 'Save Stock Update'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
