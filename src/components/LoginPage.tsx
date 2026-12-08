import React, { useState } from 'react';
import { Fuel, Lock, User, Eye, EyeOff, ShieldCheck, AlertCircle } from 'lucide-react';
import { api } from '@/lib/api';
import type { AuthUser } from '@shared/types';

interface LoginPageProps {
  onSuccess: (user: AuthUser) => void;
}

export const LoginPage: React.FC<LoginPageProps> = ({ onSuccess }) => {
  const [username, setUsername] = useState('admin');
  const [password, setPassword] = useState('shridevi@2026');
  const [showPass, setShowPass] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const res = await api.login(username, password);
      onSuccess(res.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Login failed');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#081322] flex flex-col lg:flex-row">
      {/* Left Brand Panel */}
      <div className="lg:w-1/2 relative overflow-hidden bg-gradient-to-br from-[#0B192C] via-[#102642] to-[#071322] p-8 lg:p-16 flex flex-col justify-between text-white border-b lg:border-b-0 lg:border-r border-slate-800">
        <div className="absolute -top-24 -right-24 w-96 h-96 rounded-full bg-emerald-500/10 blur-3xl pointer-events-none" />
        <div className="absolute -bottom-32 -left-20 w-80 h-80 rounded-full bg-sky-500/10 blur-3xl pointer-events-none" />

        <div className="relative z-10">
          <div className="inline-flex items-center gap-3 px-4 py-2 rounded-xl bg-white/5 border border-white/10 mb-8">
            <div className="w-10 h-10 rounded-lg bg-emerald-500 flex items-center justify-center shadow-lg shadow-emerald-500/25">
              <Fuel className="w-6 h-6 text-white" />
            </div>
            <div>
              <div className="text-sm font-bold tracking-wider uppercase text-emerald-400">
                Shridevi Agency
              </div>
              <div className="text-xs text-slate-300">Petrol &amp; Diesel Bunk Management</div>
            </div>
          </div>

          <h1 className="text-3xl lg:text-5xl font-extrabold tracking-tight leading-tight mb-5">
            Daily Fuel Bunk
            <span className="block text-emerald-400">Accounts &amp; Settlement</span>
            Command Center
          </h1>
          <p className="text-slate-300 text-base lg:text-lg max-w-lg leading-relaxed">
            Accurate nozzle meter tracking for MS &amp; HSD, 2T oil &amp; lubricants stock, daily
            expenses, UFill vouchers, PhonePe UPI &amp; Pine Labs Card settlement reconciliation,
            and instant daily closing reports.
          </p>
        </div>

        <div className="relative z-10 grid grid-cols-2 sm:grid-cols-3 gap-4 mt-10 pt-8 border-t border-white/10">
          <div>
            <div className="text-emerald-400 font-bold text-lg">8 Nozzles</div>
            <div className="text-xs text-slate-400">4 MS + 4 HSD Auto-Calc</div>
          </div>
          <div>
            <div className="text-emerald-400 font-bold text-lg">Zero Double-Count</div>
            <div className="text-xs text-slate-400">Strict T+1 UPI &amp; Card Tracking</div>
          </div>
          <div className="col-span-2 sm:col-span-1">
            <div className="text-emerald-400 font-bold text-lg">SQLite Backed</div>
            <div className="text-xs text-slate-400">PDF, Excel &amp; Backup Ready</div>
          </div>
        </div>
      </div>

      {/* Right Login Card */}
      <div className="lg:w-1/2 flex items-center justify-center p-6 sm:p-12 bg-slate-50">
        <div className="w-full max-w-md bg-white rounded-2xl shadow-xl shadow-slate-200/70 border border-slate-200/80 p-8 sm:p-10">
          <div className="flex items-center gap-2.5 text-emerald-700 font-semibold text-xs uppercase tracking-wider mb-2">
            <ShieldCheck className="w-4 h-4" />
            Secure Admin Portal
          </div>
          <h2 className="text-2xl font-bold text-slate-900 mb-1">Sign in to Shridevi Agency</h2>
          <p className="text-sm text-slate-500 mb-7">
            Enter your manager credentials to access daily accounts and reports.
          </p>

          {error && (
            <div className="mb-5 flex items-center gap-2.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 px-4 py-3 text-sm">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-5">
            <div>
              <label className="block text-sm font-semibold text-slate-700 mb-1.5">
                Username
              </label>
              <div className="relative">
                <User className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  required
                  autoComplete="username"
                  placeholder="Enter admin username"
                  className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-slate-300 text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500/30 focus:border-emerald-600 transition"
                />
              </div>
            </div>

            <div>
              <label className="block text-sm font-semibold text-slate-700 mb-1.5">
                Password
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type={showPass ? 'text' : 'password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                  autoComplete="current-password"
                  placeholder="Enter password"
                  className="w-full pl-10 pr-11 py-2.5 rounded-xl border border-slate-300 text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500/30 focus:border-emerald-600 transition"
                />
                <button
                  type="button"
                  onClick={() => setShowPass((v) => !v)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 p-1"
                  aria-label="Toggle password visibility"
                >
                  {showPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full py-3 rounded-xl bg-[#0B192C] hover:bg-[#132948] text-white font-semibold shadow-lg shadow-slate-900/15 transition flex items-center justify-center gap-2 disabled:opacity-60 cursor-pointer"
            >
              {loading ? 'Signing in...' : 'Sign In to Dashboard'}
            </button>
          </form>

          <div className="mt-7 pt-5 border-t border-slate-100 text-xs text-slate-500 bg-slate-50 -mx-8 sm:-mx-10 -mb-8 sm:-mb-10 px-8 sm:px-10 py-4 rounded-b-2xl">
            <div className="font-semibold text-slate-700 mb-1">Default Manager Login:</div>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 font-mono-num">
              <span>
                User: <strong className="text-slate-900">admin</strong>
              </span>
              <span>
                Pass: <strong className="text-slate-900">shridevi@2026</strong>
              </span>
            </div>
            <div className="mt-1 text-[11px] text-slate-400">
              You can change this password anytime inside Settings.
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
