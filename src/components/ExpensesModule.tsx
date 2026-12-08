import React, { useState } from 'react';
import { ReceiptIndianRupee, Plus, Trash2, Banknote, Smartphone, Building2 } from 'lucide-react';
import {
  EXPENSE_CATEGORIES,
  PAYMENT_MODES,
  type ExpenseCategory,
  type ExpenseEntry,
  type PaymentMode,
} from '@shared/types';
import { formatINR, uid } from '@/lib/format';

interface ExpensesModuleProps {
  date: string;
  expenses: ExpenseEntry[];
  totalExpenses: number;
  cashExpenses: number;
  upiExpenses: number;
  bankExpenses: number;
  expensesByCategory: Record<ExpenseCategory, number>;
  onChange: (next: ExpenseEntry[]) => void;
}

export const ExpensesModule: React.FC<ExpensesModuleProps> = ({
  date,
  expenses,
  totalExpenses,
  cashExpenses,
  upiExpenses,
  bankExpenses,
  expensesByCategory,
  onChange,
}) => {
  const [category, setCategory] = useState<ExpenseCategory>('Tea / Food');
  const [description, setDescription] = useState('');
  const [amount, setAmount] = useState('');
  const [paymentMode, setPaymentMode] = useState<PaymentMode>('Cash');
  const [remarks, setRemarks] = useState('');

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    const numAmt = parseFloat(amount);
    if (!Number.isFinite(numAmt) || numAmt <= 0) return;
    const entry: ExpenseEntry = {
      id: uid('exp'),
      date,
      category,
      description: description.trim() || category,
      amount: numAmt,
      paymentMode,
      remarks: remarks.trim(),
    };
    onChange([...expenses, entry]);
    setDescription('');
    setAmount('');
    setRemarks('');
  };

  const updateRow = (id: string, patch: Partial<ExpenseEntry>) => {
    onChange(expenses.map((item) => (item.id === id ? { ...item, ...patch } : item)));
  };

  const deleteRow = (id: string) => {
    onChange(expenses.filter((item) => item.id !== id));
  };

  return (
    <div className="space-y-6">
      {/* Top 4 Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-[#0B192C] text-white rounded-2xl p-4 sm:p-5">
          <div className="flex items-center justify-between text-xs text-slate-300 font-semibold">
            <span>Total Daily Expenses</span>
            <ReceiptIndianRupee className="w-4 h-4 text-emerald-400" />
          </div>
          <div className="text-2xl font-extrabold font-mono-num mt-2">{formatINR(totalExpenses)}</div>
          <div className="text-xs text-slate-400 mt-1">{expenses.length} entries recorded</div>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5">
          <div className="flex items-center justify-between text-xs text-slate-500 font-semibold">
            <span>Cash Expenses</span>
            <Banknote className="w-4 h-4 text-emerald-600" />
          </div>
          <div className="text-2xl font-extrabold font-mono-num text-slate-900 mt-2">
            {formatINR(cashExpenses)}
          </div>
          <div className="text-xs text-slate-400 mt-1">Deducted from Cash Available</div>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5">
          <div className="flex items-center justify-between text-xs text-slate-500 font-semibold">
            <span>UPI Expenses</span>
            <Smartphone className="w-4 h-4 text-purple-600" />
          </div>
          <div className="text-2xl font-extrabold font-mono-num text-slate-900 mt-2">
            {formatINR(upiExpenses)}
          </div>
          <div className="text-xs text-slate-400 mt-1">Paid via UPI / PhonePe</div>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5">
          <div className="flex items-center justify-between text-xs text-slate-500 font-semibold">
            <span>Bank Expenses</span>
            <Building2 className="w-4 h-4 text-sky-600" />
          </div>
          <div className="text-2xl font-extrabold font-mono-num text-slate-900 mt-2">
            {formatINR(bankExpenses)}
          </div>
          <div className="text-xs text-slate-400 mt-1">NEFT / Cheque / Bank Debit</div>
        </div>
      </div>

      {/* Add Expense Form */}
      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-2xs overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
          <div>
            <h3 className="text-sm font-bold text-slate-900">Add Daily Expense Entry</h3>
            <p className="text-xs text-slate-500">Record bunk expenses by category and payment mode</p>
          </div>
        </div>

        <form onSubmit={handleAdd} className="p-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3.5 items-end">
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Category</label>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value as ExpenseCategory)}
              className="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-sm bg-white focus:border-emerald-600 focus:outline-none"
            >
              {EXPENSE_CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>

          <div className="lg:col-span-2">
            <label className="block text-xs font-semibold text-slate-600 mb-1">Description</label>
            <input
              type="text"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="e.g. Shift tea, staff advance, hose repair..."
              className="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-sm focus:border-emerald-600 focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Amount (₹)</label>
            <input
              type="number"
              step="0.01"
              required
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              placeholder="0.00"
              className="w-full font-mono-num px-3 py-2.5 rounded-xl border border-slate-200 text-sm focus:border-emerald-600 focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Payment Mode</label>
            <select
              value={paymentMode}
              onChange={(e) => setPaymentMode(e.target.value as PaymentMode)}
              className="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-sm bg-white focus:border-emerald-600 focus:outline-none"
            >
              {PAYMENT_MODES.map((m) => (
                <option key={m} value={m}>
                  {m}
                </option>
              ))}
            </select>
          </div>

          <div>
            <button
              type="submit"
              className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold transition cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              Add Expense
            </button>
          </div>

          <div className="sm:col-span-2 lg:col-span-6">
            <input
              type="text"
              value={remarks}
              onChange={(e) => setRemarks(e.target.value)}
              placeholder="Optional remarks / bill or voucher reference..."
              className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs focus:border-emerald-600 focus:outline-none"
            />
          </div>
        </form>
      </div>

      {/* Expense Table + Category Summary */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
        <div className="xl:col-span-2 bg-white rounded-2xl border border-slate-200/80 shadow-2xs overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-100 flex items-center justify-between">
            <h3 className="text-sm font-bold text-slate-900">Expenses List ({date})</h3>
            <span className="text-xs font-mono-num font-bold text-rose-600">
              {formatINR(totalExpenses)}
            </span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="bg-slate-50 text-slate-500 text-xs uppercase tracking-wider border-b border-slate-200">
                  <th className="py-3 px-4 text-left">Category</th>
                  <th className="py-3 px-3 text-left">Description &amp; Remarks</th>
                  <th className="py-3 px-3 text-center">Mode</th>
                  <th className="py-3 px-4 text-right">Amount</th>
                  <th className="py-3 px-3 text-center w-12">Del</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {expenses.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-8 text-center text-slate-400 text-sm">
                      No expenses entered for {date}.
                    </td>
                  </tr>
                ) : (
                  expenses.map((exp) => (
                    <tr key={exp.id} className="hover:bg-slate-50/70">
                      <td className="py-2.5 px-4">
                        <select
                          value={exp.category}
                          onChange={(e) =>
                            updateRow(exp.id, { category: e.target.value as ExpenseCategory })
                          }
                          className="text-xs font-semibold px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white"
                        >
                          {EXPENSE_CATEGORIES.map((c) => (
                            <option key={c} value={c}>
                              {c}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td className="py-2.5 px-3">
                        <input
                          type="text"
                          value={exp.description}
                          onChange={(e) => updateRow(exp.id, { description: e.target.value })}
                          className="w-full text-sm font-medium text-slate-800 bg-transparent border-b border-transparent focus:border-emerald-500 focus:outline-none"
                        />
                        <input
                          type="text"
                          value={exp.remarks}
                          placeholder="Add remarks..."
                          onChange={(e) => updateRow(exp.id, { remarks: e.target.value })}
                          className="w-full text-xs text-slate-400 bg-transparent focus:text-slate-600 focus:outline-none mt-0.5"
                        />
                      </td>
                      <td className="py-2.5 px-3 text-center">
                        <select
                          value={exp.paymentMode}
                          onChange={(e) =>
                            updateRow(exp.id, { paymentMode: e.target.value as PaymentMode })
                          }
                          className={`text-xs font-bold px-2.5 py-1 rounded-full border cursor-pointer ${
                            exp.paymentMode === 'Cash'
                              ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                              : exp.paymentMode === 'UPI'
                              ? 'bg-purple-50 text-purple-700 border-purple-200'
                              : 'bg-sky-50 text-sky-700 border-sky-200'
                          }`}
                        >
                          {PAYMENT_MODES.map((m) => (
                            <option key={m} value={m}>
                              {m}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td className="py-2.5 px-4 text-right">
                        <input
                          type="number"
                          step="0.01"
                          value={exp.amount}
                          onChange={(e) =>
                            updateRow(exp.id, { amount: parseFloat(e.target.value) || 0 })
                          }
                          className="w-28 text-right font-mono-num font-bold text-slate-900 px-2.5 py-1.5 rounded-lg border border-slate-200 focus:border-emerald-600 focus:outline-none"
                        />
                      </td>
                      <td className="py-2.5 px-3 text-center">
                        <button
                          type="button"
                          onClick={() => deleteRow(exp.id)}
                          className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Category-wise Expense Summary */}
        <div className="bg-white rounded-2xl border border-slate-200/80 shadow-2xs p-5">
          <h3 className="text-sm font-bold text-slate-900 mb-1">Category-wise Summary</h3>
          <p className="text-xs text-slate-500 mb-4">Automatic breakdown across expense heads</p>
          <div className="space-y-3">
            {EXPENSE_CATEGORIES.map((cat) => {
              const val = expensesByCategory[cat] || 0;
              const pct = totalExpenses > 0 ? Math.min(100, (val / totalExpenses) * 100) : 0;
              return (
                <div key={cat}>
                  <div className="flex justify-between text-xs mb-1">
                    <span className="font-medium text-slate-700">{cat}</span>
                    <span className="font-mono-num font-bold text-slate-900">
                      {formatINR(val)}
                    </span>
                  </div>
                  <div className="h-2 rounded-full bg-slate-100 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-emerald-600 transition-all"
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
};
