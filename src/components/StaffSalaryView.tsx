import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  UsersRound,
  Plus,
  Pencil,
  Trash2,
  FileSpreadsheet,
  FileText,
  UserCog,
  X,
  CheckCircle2,
  Ban,
} from 'lucide-react';
import {
  PAYMENT_MODES,
  type BunkSettings,
  type CalculatedStaffSalaryEntry,
  type PaymentMode,
  type StaffMember,
} from '@shared/types';
import { api } from '@/lib/api';
import { formatINR } from '@/lib/format';
import { exportStaffSalaryExcel, exportStaffSalaryPDF } from '@/lib/exports';

interface StaffSalaryViewProps {
  date: string;
  settings: BunkSettings;
  onDataChanged: () => void;
  onToast: (msg: string, tone?: 'success' | 'error') => void;
}

export const StaffSalaryView: React.FC<StaffSalaryViewProps> = ({
  date,
  settings,
  onDataChanged,
  onToast,
}) => {
  const [staffList, setStaffList] = useState<StaffMember[]>([]);
  const [entries, setEntries] = useState<CalculatedStaffSalaryEntry[]>([]);
  const [loading, setLoading] = useState(false);

  // Filter
  const [scope, setScope] = useState<'month' | 'day' | 'all'>('month');
  const [filterMonth, setFilterMonth] = useState(date.slice(0, 7));

  // Staff Manager Drawer/Modal
  const [showStaffModal, setShowStaffModal] = useState(false);
  const [editStaffId, setEditStaffId] = useState<string | null>(null);
  const [stName, setStName] = useState('');
  const [stRole, setStRole] = useState('Pump Attendant');
  const [stPhone, setStPhone] = useState('');
  const [stBase, setStBase] = useState('');

  // Salary Entry Form
  const [editingId, setEditingId] = useState<string | null>(null);
  const [entryDate, setEntryDate] = useState(date);
  const [staffId, setStaffId] = useState('');
  const [staffName, setStaffName] = useState('');
  const [salaryMonth, setSalaryMonth] = useState(date.slice(0, 7));
  const [totalSalary, setTotalSalary] = useState('');
  const [advancePaid, setAdvancePaid] = useState('0');
  const [amountPaidToday, setAmountPaidToday] = useState('');
  const [paymentMode, setPaymentMode] = useState<PaymentMode>('Cash');
  const [remarks, setRemarks] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!editingId) {
      setEntryDate(date);
      setSalaryMonth(date.slice(0, 7));
    }
    setFilterMonth(date.slice(0, 7));
  }, [date, editingId]);

  const load = useCallback(() => {
    setLoading(true);
    const params =
      scope === 'month'
        ? { month: filterMonth }
        : scope === 'day'
        ? { from: date, to: date }
        : undefined;

    Promise.all([api.listStaffMembers(false), api.listStaffSalary(params)])
      .then(([sRes, salRes]) => {
        setStaffList(sRes.staff);
        setEntries(salRes.entries);
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [scope, filterMonth, date]);

  useEffect(() => {
    load();
  }, [load]);

  const activeStaff = useMemo(() => staffList.filter((s) => s.isActive), [staffList]);

  const previewBalance = Number(
    (
      (parseFloat(totalSalary) || 0) -
      (parseFloat(advancePaid) || 0) -
      (parseFloat(amountPaidToday) || 0)
    ).toFixed(2)
  );

  const totals = useMemo(() => {
    return {
      totalSalary: entries.reduce((s, e) => s + e.totalSalary, 0),
      totalAdvance: entries.reduce((s, e) => s + e.advancePaid, 0),
      totalPaid: entries.reduce((s, e) => s + e.amountPaidToday, 0),
      totalBalance: entries.reduce((s, e) => s + e.balanceSalary, 0),
    };
  }, [entries]);

  const periodLabel = scope === 'month' ? filterMonth : scope === 'day' ? date : 'All History';

  const handleSelectStaff = (selectedId: string) => {
    setStaffId(selectedId);
    const found = staffList.find((s) => s.id === selectedId);
    if (found) {
      setStaffName(found.name);
      setTotalSalary(String(found.baseSalary));
    }
  };

  const resetForm = () => {
    setEditingId(null);
    setEntryDate(date);
    setStaffId('');
    setStaffName('');
    setSalaryMonth(date.slice(0, 7));
    setTotalSalary('');
    setAdvancePaid('0');
    setAmountPaidToday('');
    setPaymentMode('Cash');
    setRemarks('');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!staffName.trim()) return;
    setSaving(true);
    try {
      const payload = {
        date: entryDate,
        staffId,
        staffName: staffName.trim(),
        salaryMonth,
        totalSalary: parseFloat(totalSalary) || 0,
        advancePaid: parseFloat(advancePaid) || 0,
        amountPaidToday: parseFloat(amountPaidToday) || 0,
        paymentMode,
        remarks: remarks.trim(),
      };
      if (editingId) {
        await api.updateStaffSalary(editingId, { id: editingId, ...payload });
        onToast('Staff salary record updated');
      } else {
        await api.createStaffSalary(payload);
        onToast('Staff salary entry saved');
      }
      resetForm();
      load();
      onDataChanged();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Failed to save salary entry', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleEdit = (item: CalculatedStaffSalaryEntry) => {
    setEditingId(item.id);
    setEntryDate(item.date);
    setStaffId(item.staffId);
    setStaffName(item.staffName);
    setSalaryMonth(item.salaryMonth);
    setTotalSalary(String(item.totalSalary));
    setAdvancePaid(String(item.advancePaid));
    setAmountPaidToday(String(item.amountPaidToday));
    setPaymentMode(item.paymentMode);
    setRemarks(item.remarks);
  };

  const handleDelete = async (id: string) => {
    if (!window.confirm('Delete this staff salary entry?')) return;
    try {
      await api.deleteStaffSalary(id);
      if (editingId === id) resetForm();
      onToast('Salary record deleted');
      load();
      onDataChanged();
    } catch {
      onToast('Failed to delete record', 'error');
    }
  };

  const saveStaffMember = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!stName.trim()) return;
    try {
      const payload = {
        name: stName.trim(),
        role: stRole.trim() || 'Pump Attendant',
        phone: stPhone.trim(),
        baseSalary: parseFloat(stBase) || 0,
        isActive: true,
      };
      if (editStaffId) {
        const cur = staffList.find((s) => s.id === editStaffId);
        await api.updateStaffMember(editStaffId, {
          id: editStaffId,
          ...payload,
          isActive: cur?.isActive ?? true,
        });
        onToast('Staff member updated');
      } else {
        await api.createStaffMember(payload);
        onToast('Staff member added');
      }
      setEditStaffId(null);
      setStName('');
      setStRole('Pump Attendant');
      setStPhone('');
      setStBase('');
      load();
    } catch {
      onToast('Failed to save staff member', 'error');
    }
  };

  const toggleStaffActive = async (member: StaffMember) => {
    try {
      await api.updateStaffMember(member.id, { ...member, isActive: !member.isActive });
      onToast(member.isActive ? `${member.name} deactivated` : `${member.name} reactivated`);
      load();
    } catch {
      onToast('Failed to update staff status', 'error');
    }
  };

  return (
    <div className="space-y-6">
      {/* KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-[#0B192C] text-white rounded-2xl p-4">
          <div className="text-xs font-bold uppercase text-emerald-400">Total Salary ({periodLabel})</div>
          <div className="text-2xl font-extrabold font-mono-num mt-1">{formatINR(totals.totalSalary)}</div>
          <div className="text-[11px] text-slate-300 mt-1">{entries.length} salary records</div>
        </div>
        <div className="bg-white rounded-2xl border border-slate-200 p-4">
          <div className="text-xs font-semibold text-slate-500">Total Advance Paid</div>
          <div className="text-2xl font-extrabold font-mono-num text-amber-800 mt-1">
            {formatINR(totals.totalAdvance)}
          </div>
        </div>
        <div className="bg-emerald-50/60 rounded-2xl border border-emerald-200 p-4">
          <div className="text-xs font-semibold text-emerald-800">Amount Paid</div>
          <div className="text-2xl font-extrabold font-mono-num text-emerald-950 mt-1">
            {formatINR(totals.totalPaid)}
          </div>
        </div>
        <div className="bg-rose-50/60 rounded-2xl border border-rose-200 p-4">
          <div className="text-xs font-semibold text-rose-800">Pending Salary Balance</div>
          <div className="text-2xl font-extrabold font-mono-num text-rose-900 mt-1">
            {formatINR(totals.totalBalance)}
          </div>
        </div>
      </div>

      {/* Salary Entry Card */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-2xs overflow-hidden">
        <div className="px-5 py-4 bg-gradient-to-r from-[#0B192C] to-[#12304D] text-white flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-emerald-500/20 text-emerald-300 flex items-center justify-center">
              <UsersRound className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-extrabold">Staff Salary Entry &amp; Payroll</h2>
              <p className="text-xs text-slate-300">
                Salary Balance = Total Salary − Advance Paid − Amount Paid Today
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setShowStaffModal(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs font-semibold border border-white/15 cursor-pointer"
            >
              <UserCog className="w-4 h-4 text-emerald-300" />
              Manage Staff ({activeStaff.length})
            </button>
            <button
              type="button"
              onClick={() => exportStaffSalaryPDF(entries, periodLabel, settings)}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold cursor-pointer"
            >
              <FileText className="w-3.5 h-3.5" /> PDF
            </button>
            <button
              type="button"
              onClick={() => exportStaffSalaryExcel(entries, periodLabel, settings)}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold cursor-pointer"
            >
              <FileSpreadsheet className="w-3.5 h-3.5" /> Excel
            </button>
          </div>
        </div>

        <form
          onSubmit={handleSubmit}
          className="p-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3.5 items-end"
        >
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Payment Date *</label>
            <input
              type="date"
              required
              value={entryDate}
              onChange={(e) => setEntryDate(e.target.value)}
              className="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-sm font-semibold"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Select Staff</label>
            <select
              value={staffId}
              onChange={(e) => handleSelectStaff(e.target.value)}
              className="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-sm bg-white font-semibold"
            >
              <option value="">-- Choose Staff --</option>
              {activeStaff.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name} (₹{s.baseSalary})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Staff Name *</label>
            <input
              type="text"
              required
              value={staffName}
              onChange={(e) => setStaffName(e.target.value)}
              placeholder="Staff full name"
              className="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-sm font-semibold"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Salary Month</label>
            <input
              type="month"
              required
              value={salaryMonth}
              onChange={(e) => setSalaryMonth(e.target.value)}
              className="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-sm font-semibold"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Payment Mode</label>
            <select
              value={paymentMode}
              onChange={(e) => setPaymentMode(e.target.value as PaymentMode)}
              className="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-sm bg-white font-semibold"
            >
              {PAYMENT_MODES.map((m) => (
                <option key={m} value={m}>
                  {m}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Total Salary (₹)</label>
            <input
              type="number"
              step="0.01"
              required
              value={totalSalary}
              onChange={(e) => setTotalSalary(e.target.value)}
              placeholder="0.00"
              className="w-full font-mono-num font-bold px-3 py-2.5 rounded-xl border border-slate-200 text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Advance Paid (₹)</label>
            <input
              type="number"
              step="0.01"
              value={advancePaid}
              onChange={(e) => setAdvancePaid(e.target.value)}
              placeholder="0.00"
              className="w-full font-mono-num px-3 py-2.5 rounded-xl border border-slate-200 text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-emerald-700 mb-1">
              Amount Paid Today (₹)
            </label>
            <input
              type="number"
              step="0.01"
              value={amountPaidToday}
              onChange={(e) => setAmountPaidToday(e.target.value)}
              placeholder="0.00"
              className="w-full font-mono-num font-bold px-3 py-2.5 rounded-xl border border-emerald-300 bg-emerald-50/40 text-sm"
            />
          </div>

          <div className="rounded-xl bg-slate-900 text-white px-3.5 py-2">
            <div className="text-[10px] font-bold uppercase text-emerald-400">Balance Salary (Auto)</div>
            <div className="text-lg font-extrabold font-mono-num">{formatINR(previewBalance)}</div>
          </div>

          <div className="flex gap-2">
            <button
              type="submit"
              disabled={saving}
              className="flex-1 inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold cursor-pointer disabled:opacity-60"
            >
              <Plus className="w-4 h-4" />
              {editingId ? 'Update' : 'Save Salary'}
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

          <div className="sm:col-span-2 lg:col-span-5">
            <input
              type="text"
              value={remarks}
              onChange={(e) => setRemarks(e.target.value)}
              placeholder="Optional remarks / shift note..."
              className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs"
            />
          </div>
        </form>
      </div>

      {/* Salary History Table */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-2xs overflow-hidden">
        <div className="px-5 py-3 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex flex-wrap items-center gap-2">
            {(['month', 'day', 'all'] as const).map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => setScope(s)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                  scope === s
                    ? 'bg-[#0B192C] text-white'
                    : 'bg-white border border-slate-200 text-slate-600'
                }`}
              >
                {s === 'month' ? 'Salary Month' : s === 'day' ? `Date (${date})` : 'All History'}
              </button>
            ))}
            {scope === 'month' && (
              <input
                type="month"
                value={filterMonth}
                onChange={(e) => setFilterMonth(e.target.value)}
                className="px-2.5 py-1 rounded-lg border border-slate-200 bg-white text-xs font-semibold"
              />
            )}
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-xs sm:text-sm">
            <thead>
              <tr className="bg-slate-50 text-slate-500 text-xs uppercase border-b border-slate-200">
                <th className="py-3 px-4 text-left">Date</th>
                <th className="py-3 px-3 text-left">Staff Name</th>
                <th className="py-3 px-3 text-center">Month</th>
                <th className="py-3 px-3 text-right">Total Salary</th>
                <th className="py-3 px-3 text-right">Advance</th>
                <th className="py-3 px-3 text-right">Paid Today</th>
                <th className="py-3 px-3 text-right">Balance</th>
                <th className="py-3 px-3 text-center">Mode</th>
                <th className="py-3 px-3 text-center">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 font-mono-num">
              {loading ? (
                <tr>
                  <td colSpan={9} className="py-8 text-center font-sans text-slate-400">
                    Loading staff salary records...
                  </td>
                </tr>
              ) : entries.length === 0 ? (
                <tr>
                  <td colSpan={9} className="py-8 text-center font-sans text-slate-400">
                    No salary entries recorded for {periodLabel}.
                  </td>
                </tr>
              ) : (
                entries.map((item) => (
                  <tr key={item.id} className="hover:bg-slate-50">
                    <td className="py-2.5 px-4 whitespace-nowrap font-semibold text-slate-700">
                      {item.date}
                    </td>
                    <td className="py-2.5 px-3 font-sans">
                      <div className="font-bold text-slate-900">{item.staffName}</div>
                      {item.remarks && <div className="text-[11px] text-slate-400">{item.remarks}</div>}
                    </td>
                    <td className="py-2.5 px-3 text-center">{item.salaryMonth}</td>
                    <td className="py-2.5 px-3 text-right">{formatINR(item.totalSalary)}</td>
                    <td className="py-2.5 px-3 text-right text-amber-800">
                      {formatINR(item.advancePaid)}
                    </td>
                    <td className="py-2.5 px-3 text-right font-bold text-emerald-700">
                      {formatINR(item.amountPaidToday)}
                    </td>
                    <td
                      className={`py-2.5 px-3 text-right font-extrabold ${
                        item.balanceSalary > 0.01 ? 'text-rose-600' : 'text-emerald-600'
                      }`}
                    >
                      {formatINR(item.balanceSalary)}
                    </td>
                    <td className="py-2.5 px-3 text-center font-sans">
                      <span className="px-2 py-0.5 rounded-full bg-slate-100 text-xs font-semibold">
                        {item.paymentMode}
                      </span>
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
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Staff List Manager Modal */}
      {showStaffModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-2xl max-h-[85vh] flex flex-col overflow-hidden">
            <div className="px-5 py-4 bg-[#0B192C] text-white flex items-center justify-between">
              <div>
                <h3 className="text-base font-bold">Staff List Management</h3>
                <p className="text-xs text-slate-300">Add, edit, or deactivate bunk staff members</p>
              </div>
              <button
                type="button"
                onClick={() => setShowStaffModal(false)}
                className="p-1.5 text-slate-400 hover:text-white rounded-lg cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form
              onSubmit={saveStaffMember}
              className="p-4 border-b border-slate-100 grid grid-cols-1 sm:grid-cols-5 gap-2.5"
            >
              <input
                type="text"
                required
                value={stName}
                onChange={(e) => setStName(e.target.value)}
                placeholder="Staff Name *"
                className="sm:col-span-2 px-3 py-2 rounded-xl border border-slate-200 text-sm"
              />
              <input
                type="text"
                value={stRole}
                onChange={(e) => setStRole(e.target.value)}
                placeholder="Role"
                className="px-3 py-2 rounded-xl border border-slate-200 text-sm"
              />
              <input
                type="number"
                value={stBase}
                onChange={(e) => setStBase(e.target.value)}
                placeholder="Salary (₹)"
                className="font-mono-num px-3 py-2 rounded-xl border border-slate-200 text-sm"
              />
              <button
                type="submit"
                className="px-3 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer"
              >
                {editStaffId ? 'Update' : '+ Add Staff'}
              </button>
            </form>

            <div className="overflow-y-auto divide-y divide-slate-100">
              {staffList.map((s) => (
                <div
                  key={s.id}
                  className={`px-5 py-3 flex items-center justify-between gap-3 ${
                    !s.isActive ? 'bg-slate-50 opacity-60' : ''
                  }`}
                >
                  <div>
                    <div className="font-bold text-sm text-slate-900">
                      {s.name}{' '}
                      {!s.isActive && (
                        <span className="ml-1 px-1.5 py-0.5 rounded bg-slate-200 text-slate-600 text-[10px]">
                          Inactive
                        </span>
                      )}
                    </div>
                    <div className="text-xs text-slate-500">
                      {s.role} · Base Salary:{' '}
                      <strong className="font-mono-num">{formatINR(s.baseSalary)}</strong>
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        setEditStaffId(s.id);
                        setStName(s.name);
                        setStRole(s.role);
                        setStPhone(s.phone);
                        setStBase(String(s.baseSalary));
                      }}
                      className="p-1.5 text-emerald-700 hover:bg-emerald-50 rounded-lg cursor-pointer"
                      title="Edit staff"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => toggleStaffActive(s)}
                      className={`p-1.5 rounded-lg cursor-pointer ${
                        s.isActive
                          ? 'text-rose-600 hover:bg-rose-50'
                          : 'text-emerald-600 hover:bg-emerald-50'
                      }`}
                      title={s.isActive ? 'Deactivate staff' : 'Activate staff'}
                    >
                      {s.isActive ? <Ban className="w-3.5 h-3.5" /> : <CheckCircle2 className="w-3.5 h-3.5" />}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
