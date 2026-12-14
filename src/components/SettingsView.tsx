import React, { useEffect, useRef, useState } from 'react';
import {
  Building2,
  Fuel,
  Plus,
  Trash2,
  Download,
  Upload,
  RotateCcw,
  KeyRound,
  Save,
  ShieldAlert,
} from 'lucide-react';
import type { BunkSettings } from '@shared/types';
import { api } from '@/lib/api';
import { getTodayDate, uid } from '@/lib/format';

interface SettingsViewProps {
  settings: BunkSettings;
  onSaveSettings: (next: BunkSettings) => Promise<void>;
  onDataChanged: () => void;
  onToast: (msg: string, tone?: 'success' | 'error') => void;
}

export const SettingsView: React.FC<SettingsViewProps> = ({
  settings,
  onSaveSettings,
  onDataChanged,
  onToast,
}) => {
  const [form, setForm] = useState<BunkSettings>(settings);
  const [saving, setSaving] = useState(false);
  const [persistenceHealth, setPersistenceHealth] = useState<{
    storageMode: 'postgresql' | 'local-sqlite' | 'ephemeral-warning';
    persistent: boolean;
    version: number;
    dbSizeBytes: number;
    lastSyncedAt: string | null;
    lastError: string | null;
  } | null>(null);

  useEffect(() => {
    setForm(settings);
  }, [settings]);

  useEffect(() => {
    api
      .getPersistenceHealth()
      .then((res) => setPersistenceHealth(res))
      .catch(() => {});
  }, []);

  const [newProdName, setNewProdName] = useState('');
  const [newProdRate, setNewProdRate] = useState('');

  const [currPass, setCurrPass] = useState('');
  const [newPass, setNewPass] = useState('');
  const [confirmPass, setConfirmPass] = useState('');
  const [changingPass, setChangingPass] = useState(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await onSaveSettings(form);
      onToast('Settings saved successfully');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Failed to save settings', 'error');
    } finally {
      setSaving(false);
    }
  };

  const addPreset = () => {
    const rate = parseFloat(newProdRate);
    if (!newProdName.trim() || !Number.isFinite(rate)) return;
    setForm((prev) => ({
      ...prev,
      lubricantPresets: [
        ...prev.lubricantPresets,
        { id: uid('preset'), name: newProdName.trim(), defaultRate: rate },
      ],
    }));
    setNewProdName('');
    setNewProdRate('');
  };

  const removePreset = (id: string) => {
    setForm((prev) => ({
      ...prev,
      lubricantPresets: prev.lubricantPresets.filter((p) => p.id !== id),
    }));
  };

  const handleExportBackup = async () => {
    try {
      const data = await api.exportBackup();
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `shridevi-agency-backup-${getTodayDate()}.json`;
      a.click();
      URL.revokeObjectURL(url);
      onToast('Backup JSON downloaded');
    } catch {
      onToast('Failed to export backup', 'error');
    }
  };

  const handleRestoreFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      const res = await api.restoreBackup(parsed);
      onToast(`Restored ${res.restored} daily records successfully`);
      onDataChanged();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Invalid backup JSON file', 'error');
    } finally {
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleResetDemo = async () => {
    if (!window.confirm('Reset database to 10 days of sample Shridevi Agency accounts?')) return;
    try {
      const res = await api.resetDemoData();
      onToast(`Loaded ${res.seeded} days of sample data`);
      onDataChanged();
    } catch {
      onToast('Failed to reset demo data', 'error');
    }
  };

  const handleClearAll = async () => {
    if (
      !window.confirm(
        'WARNING: This will permanently delete ALL daily account records. Download a backup first! Proceed?'
      )
    )
      return;
    try {
      await api.clearAllData();
      onToast('All daily records cleared');
      onDataChanged();
    } catch {
      onToast('Failed to clear records', 'error');
    }
  };

  const handlePasswordChange = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newPass !== confirmPass) {
      onToast('New passwords do not match', 'error');
      return;
    }
    setChangingPass(true);
    try {
      await api.changePassword(currPass, newPass);
      setCurrPass('');
      setNewPass('');
      setConfirmPass('');
      onToast('Admin password updated securely');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Password update failed', 'error');
    } finally {
      setChangingPass(false);
    }
  };

  return (
    <div className="space-y-6 max-w-5xl">
      <form onSubmit={handleSave} className="space-y-6">
        {/* Bunk Profile */}
        <div className="bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 shadow-2xs">
          <div className="flex items-center gap-2.5 mb-4">
            <Building2 className="w-5 h-5 text-emerald-600" />
            <h2 className="text-base font-bold text-slate-900">Bunk Profile &amp; Report Header</h2>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Agency / Bunk Name</label>
              <input
                type="text"
                value={form.bunkName}
                onChange={(e) => setForm({ ...form, bunkName: e.target.value })}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Subtitle</label>
              <input
                type="text"
                value={form.subtitle}
                onChange={(e) => setForm({ ...form, subtitle: e.target.value })}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-slate-600 mb-1">Address</label>
              <input
                type="text"
                value={form.address}
                onChange={(e) => setForm({ ...form, address: e.target.value })}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Phone</label>
              <input
                type="text"
                value={form.phone}
                onChange={(e) => setForm({ ...form, phone: e.target.value })}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">GST Number</label>
              <input
                type="text"
                value={form.gstNumber}
                onChange={(e) => setForm({ ...form, gstNumber: e.target.value })}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm font-mono-num"
              />
            </div>
          </div>
        </div>

        {/* Default Fuel Rates */}
        <div className="bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 shadow-2xs">
          <div className="flex items-center gap-2.5 mb-4">
            <Fuel className="w-5 h-5 text-emerald-600" />
            <h2 className="text-base font-bold text-slate-900">Default Daily Fuel &amp; 2T Rates</h2>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                Default MS (Petrol) Rate (₹/L)
              </label>
              <input
                type="number"
                step="0.01"
                value={form.defaultMsPrice}
                onChange={(e) =>
                  setForm({ ...form, defaultMsPrice: parseFloat(e.target.value) || 0 })
                }
                className="w-full font-mono-num font-bold px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                Default HSD (Diesel) Rate (₹/L)
              </label>
              <input
                type="number"
                step="0.01"
                value={form.defaultHsdPrice}
                onChange={(e) =>
                  setForm({ ...form, defaultHsdPrice: parseFloat(e.target.value) || 0 })
                }
                className="w-full font-mono-num font-bold px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                Default 2T Oil Rate (₹/unit)
              </label>
              <input
                type="number"
                step="0.01"
                value={form.defaultTwoTRate}
                onChange={(e) =>
                  setForm({ ...form, defaultTwoTRate: parseFloat(e.target.value) || 0 })
                }
                className="w-full font-mono-num font-bold px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                Default AdBlue Rate (₹/L)
              </label>
              <input
                type="number"
                step="0.01"
                value={form.defaultAdBlueRate ?? 62}
                onChange={(e) =>
                  setForm({ ...form, defaultAdBlueRate: parseFloat(e.target.value) || 0 })
                }
                className="w-full font-mono-num font-bold px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                AdBlue Low Stock Alert (L)
              </label>
              <input
                type="number"
                step="1"
                value={form.adBlueLowStockThreshold ?? 120}
                onChange={(e) =>
                  setForm({ ...form, adBlueLowStockThreshold: parseFloat(e.target.value) || 0 })
                }
                className="w-full font-mono-num font-bold px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm"
              />
            </div>
          </div>

          {/* Maintenance & Expenses Daily Closing Integration Toggle */}
          <div className="mt-5 pt-4 border-t border-slate-100 flex items-start justify-between gap-4">
            <div>
              <div className="text-sm font-bold text-slate-900">
                Include Maintenance &amp; Expenses in Daily Closing &amp; Monthly Totals
              </div>
              <p className="text-xs text-slate-500 mt-0.5">
                When enabled, entries from Bunk Expenses, Staff Salary (Paid Today), and Paid EB
                Bills are automatically included in Daily Closing &amp; Monthly Report expenses —
                with automatic duplicate protection so identical transactions already in the legacy
                Expenses module are never counted twice.
              </p>
            </div>
            <label className="inline-flex items-center cursor-pointer shrink-0 pt-1">
              <input
                type="checkbox"
                checked={form.includeMaintenanceInDailyClosing !== false}
                onChange={(e) =>
                  setForm({ ...form, includeMaintenanceInDailyClosing: e.target.checked })
                }
                className="w-5 h-5 accent-emerald-600 rounded cursor-pointer"
              />
            </label>
          </div>
        </div>

        {/* Lubricant Presets Catalog */}
        <div className="bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 shadow-2xs">
          <h2 className="text-base font-bold text-slate-900 mb-1">Lubricant Product Catalog</h2>
          <p className="text-xs text-slate-500 mb-4">
            Quick-select products available in the 2T &amp; Lubricants module
          </p>

          <div className="flex flex-wrap gap-2 mb-4">
            <input
              type="text"
              value={newProdName}
              onChange={(e) => setNewProdName(e.target.value)}
              placeholder="Product name (e.g. Servo 4T 1L)"
              className="flex-1 min-w-[200px] px-3.5 py-2 rounded-xl border border-slate-200 text-sm"
            />
            <input
              type="number"
              step="0.01"
              value={newProdRate}
              onChange={(e) => setNewProdRate(e.target.value)}
              placeholder="Default Rate (₹)"
              className="w-36 font-mono-num px-3.5 py-2 rounded-xl border border-slate-200 text-sm"
            />
            <button
              type="button"
              onClick={addPreset}
              className="inline-flex items-center gap-1 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold cursor-pointer"
            >
              <Plus className="w-4 h-4" /> Add
            </button>
          </div>

          <div className="divide-y divide-slate-100 border border-slate-100 rounded-xl">
            {form.lubricantPresets.map((p) => (
              <div key={p.id} className="px-4 py-2.5 flex items-center justify-between text-sm">
                <span className="font-medium text-slate-800">{p.name}</span>
                <div className="flex items-center gap-4">
                  <span className="font-mono-num font-bold text-emerald-700">₹{p.defaultRate}</span>
                  <button
                    type="button"
                    onClick={() => removePreset(p.id)}
                    className="text-slate-400 hover:text-rose-600 cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>

          <div className="mt-5 flex justify-end">
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#0B192C] hover:bg-[#132948] text-white text-sm font-semibold shadow-sm cursor-pointer disabled:opacity-60"
            >
              <Save className="w-4 h-4" />
              {saving ? 'Saving...' : 'Save Configuration'}
            </button>
          </div>
        </div>
      </form>

      {/* Data Backup & Restore */}
      <div className="bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 shadow-2xs">
        <h2 className="text-base font-bold text-slate-900 mb-1">Database Backup &amp; Restore</h2>
        <p className="text-xs text-slate-500 mb-3">
          Daily accounts are stored in SQLite (`data/shridevi_agency.db`) and synced to PostgreSQL when configured. Export a full JSON backup anytime.
        </p>
        {persistenceHealth && (
          <div
            className={`mb-4 rounded-xl border px-3.5 py-2.5 text-xs ${
              persistenceHealth.storageMode === 'ephemeral-warning' || persistenceHealth.lastError
                ? 'bg-rose-50 border-rose-200 text-rose-800'
                : 'bg-emerald-50 border-emerald-200 text-emerald-900'
            }`}
          >
            <div className="font-bold">
              Storage Mode: {persistenceHealth.storageMode}
              {persistenceHealth.storageMode === 'postgresql'
                ? ` (Durable · v${persistenceHealth.version})`
                : persistenceHealth.storageMode === 'local-sqlite'
                ? ' (Local Persistent SQLite)'
                : ' — WARNING: Ephemeral disk without DATABASE_URL!'}
            </div>
            {persistenceHealth.lastSyncedAt && (
              <div className="text-[11px] opacity-80 mt-0.5">
                Last PostgreSQL sync: {new Date(persistenceHealth.lastSyncedAt).toLocaleString('en-IN')}
              </div>
            )}
            {persistenceHealth.lastError && (
              <div className="text-[11px] font-semibold mt-0.5">
                Sync Error: {persistenceHealth.lastError}
              </div>
            )}
          </div>
        )}

        <div className="flex flex-wrap gap-3">
          <button
            type="button"
            onClick={handleExportBackup}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold cursor-pointer"
          >
            <Download className="w-4 h-4" /> Download Full Backup (.json)
          </button>

          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#0B192C] hover:bg-[#132948] text-white text-xs font-semibold cursor-pointer"
          >
            <Upload className="w-4 h-4" /> Restore from Backup (.json)
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept=".json,application/json"
            onChange={handleRestoreFile}
            className="hidden"
          />

          <button
            type="button"
            onClick={handleResetDemo}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-slate-200 hover:bg-slate-50 text-slate-700 text-xs font-semibold cursor-pointer"
          >
            <RotateCcw className="w-4 h-4" /> Load 10-Day Sample Data
          </button>

          <button
            type="button"
            onClick={handleClearAll}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-rose-200 text-rose-600 hover:bg-rose-50 text-xs font-semibold cursor-pointer"
          >
            <ShieldAlert className="w-4 h-4" /> Clear All Daily Records
          </button>
        </div>
      </div>

      {/* Security: Change Admin Password */}
      <div className="bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 shadow-2xs">
        <div className="flex items-center gap-2.5 mb-4">
          <KeyRound className="w-5 h-5 text-emerald-600" />
          <h2 className="text-base font-bold text-slate-900">Change Admin Password</h2>
        </div>

        <form onSubmit={handlePasswordChange} className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <input
            type="password"
            required
            value={currPass}
            onChange={(e) => setCurrPass(e.target.value)}
            placeholder="Current Password"
            className="px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm"
          />
          <input
            type="password"
            required
            minLength={6}
            value={newPass}
            onChange={(e) => setNewPass(e.target.value)}
            placeholder="New Password (min 6 chars)"
            className="px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm"
          />
          <input
            type="password"
            required
            minLength={6}
            value={confirmPass}
            onChange={(e) => setConfirmPass(e.target.value)}
            placeholder="Confirm New Password"
            className="px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm"
          />
          <div className="sm:col-span-3 flex justify-end">
            <button
              type="submit"
              disabled={changingPass}
              className="px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold cursor-pointer disabled:opacity-60"
            >
              {changingPass ? 'Updating...' : 'Update Admin Password'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
