import React, { useState } from 'react';
import {
  LayoutDashboard,
  ClipboardEdit,
  Fuel,
  Droplets,
  Wrench,
  ReceiptIndianRupee,
  FileCheck2,
  BarChart3,
  Settings,
  LogOut,
  Menu,
  X,
  ChevronLeft,
  ChevronRight,
  Calendar,
  Save,
  Lock,
  RefreshCw,
  FileSpreadsheet,
  Truck,
  Beaker,
  Users,
  ClipboardList,
  Calculator,
  Building2,
  QrCode,
  CreditCard,
  Gauge,
  Thermometer,
  BookOpen,
  ReceiptText,
  UsersRound,
  Zap,
  FileUp,
} from 'lucide-react';
import type { AuthUser, BunkSettings, DailyAccountSummary } from '@shared/types';
import { formatINR, formatDateDisplay, getTodayDate, shiftDate } from '@/lib/format';

export type NavSection =
  | 'dashboard'
  | 'daily-entry'
  | 'ms-sales'
  | 'hsd-sales'
  | 'oil-lubricants'
  | 'adblue-sales'
  | 'alp-entry'
  | 'credit-bills'
  | 'credit-ledger'
  | 'expenses'
  | 'phonepe-settlement'
  | 'bank-entry'
  | 'ufill-entry'
  | 'pine-labs-pos'
  | 'tank-status'
  | 'density'
  | 'dsr-entry'
  | 'hsd-dsr-entry'
  | 'invoice-upload'
  | 'bunk-expenses'
  | 'staff-salary'
  | 'eb-bill'
  | 'daily-closing'
  | 'monthly-reports'
  | 'credit-reports'
  | 'alp-adblue-reports'
  | 'settings';

interface NavItem {
  id: NavSection;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  group: 'overview' | 'daily' | 'settlements' | 'load' | 'maintenance' | 'reports';
}

export const DIGITAL_SETTLEMENT_CHILDREN: NavItem[] = [
  { id: 'phonepe-settlement', label: 'PhonePe Calculator', icon: Calculator, group: 'settlements' },
  { id: 'bank-entry', label: 'Bank Entry', icon: Building2, group: 'settlements' },
  { id: 'ufill-entry', label: 'UFill Entry', icon: QrCode, group: 'settlements' },
  { id: 'pine-labs-pos', label: 'Pine Labs POS Entry', icon: CreditCard, group: 'settlements' },
];

export const NAV_ITEMS: NavItem[] = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard, group: 'overview' },
  { id: 'daily-entry', label: 'Daily Entry', icon: ClipboardEdit, group: 'overview' },
  { id: 'ms-sales', label: 'MS Sales', icon: Fuel, group: 'daily' },
  { id: 'hsd-sales', label: 'HSD Sales', icon: Droplets, group: 'daily' },
  { id: 'oil-lubricants', label: '2T & Lubricants', icon: Wrench, group: 'daily' },
  { id: 'adblue-sales', label: 'AdBlue Sales', icon: Beaker, group: 'daily' },
  { id: 'alp-entry', label: 'ALP Entry', icon: Truck, group: 'daily' },
  { id: 'credit-bills', label: 'Credit Bills', icon: FileSpreadsheet, group: 'daily' },
  { id: 'credit-ledger', label: 'Credit Ledger', icon: BookOpen, group: 'daily' },
  { id: 'expenses', label: 'Expenses', icon: ReceiptIndianRupee, group: 'daily' },
  ...DIGITAL_SETTLEMENT_CHILDREN,
  { id: 'tank-status', label: 'Tank Status', icon: Gauge, group: 'load' },
  { id: 'density', label: 'Density', icon: Thermometer, group: 'load' },
  { id: 'dsr-entry', label: 'EBMS DSR', icon: ClipboardList, group: 'load' },
  { id: 'hsd-dsr-entry', label: 'HSD DSR', icon: ClipboardList, group: 'load' },
  { id: 'invoice-upload', label: 'Invoice Upload', icon: FileUp, group: 'load' },
  { id: 'bunk-expenses', label: 'Bunk Expenses', icon: ReceiptText, group: 'maintenance' },
  { id: 'staff-salary', label: 'Staff Salary', icon: UsersRound, group: 'maintenance' },
  { id: 'eb-bill', label: 'EB Bill', icon: Zap, group: 'maintenance' },
  { id: 'daily-closing', label: 'Daily Closing', icon: FileCheck2, group: 'reports' },
  { id: 'monthly-reports', label: 'Monthly Reports', icon: BarChart3, group: 'reports' },
  { id: 'credit-reports', label: 'Credit Reports', icon: Users, group: 'reports' },
  { id: 'alp-adblue-reports', label: 'ALP & AdBlue Reports', icon: ClipboardList, group: 'reports' },
  { id: 'settings', label: 'Settings', icon: Settings, group: 'reports' },
];

export const DAILY_RECORD_SECTIONS: ReadonlySet<NavSection> = new Set<NavSection>([
  'dashboard',
  'daily-entry',
  'ms-sales',
  'hsd-sales',
  'oil-lubricants',
  'adblue-sales',
  'alp-entry',
  'credit-bills',
  'expenses',
  'daily-closing',
]);

interface LayoutProps {
  activeSection: NavSection;
  onNavigate: (section: NavSection) => void;
  selectedDate: string;
  onDateChange: (date: string) => void;
  settings: BunkSettings;
  user: AuthUser;
  summary: DailyAccountSummary;
  isDirty: boolean;
  isSaving: boolean;
  isClosed: boolean;
  recordExists: boolean;
  onSave: () => void;
  onCarryForward: () => void;
  onLogout: () => void;
  children: React.ReactNode;
}

export const Layout: React.FC<LayoutProps> = ({
  activeSection,
  onNavigate,
  selectedDate,
  onDateChange,
  settings,
  user,
  summary,
  isDirty,
  isSaving,
  isClosed,
  recordExists,
  onSave,
  onCarryForward,
  onLogout,
  children,
}) => {
  const [mobileOpen, setMobileOpen] = useState(false);

  const showDailyControls =
    activeSection !== 'credit-ledger' &&
    activeSection !== 'monthly-reports' &&
    activeSection !== 'credit-reports' &&
    activeSection !== 'alp-adblue-reports' &&
    activeSection !== 'settings';

  const showDailyRecordSave = DAILY_RECORD_SECTIONS.has(activeSection);

  const renderNavGroup = (title: string, group: NavItem['group']) => {
    const items = NAV_ITEMS.filter((i) => i.group === group);
    return (
      <div className="mb-4">
        <div className="px-3 mb-1.5 text-[10px] font-bold uppercase tracking-widest text-slate-400/80">
          {title}
        </div>
        <div className="space-y-0.5">
          {items.map((item) => {
            const Icon = item.icon;
            const active = activeSection === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  onNavigate(item.id);
                  setMobileOpen(false);
                }}
                className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition cursor-pointer ${
                  active
                    ? 'bg-emerald-500 text-white shadow-md shadow-emerald-950/30'
                    : 'text-slate-300 hover:bg-white/8 hover:text-white'
                }`}
              >
                <Icon className={`w-4 h-4 shrink-0 ${active ? 'text-white' : 'text-slate-400'}`} />
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </div>
      </div>
    );
  };

  const sidebarContent = (
    <div className="flex flex-col h-full bg-[#0B192C] text-white">
      {/* Brand */}
      <div className="px-4 py-5 border-b border-white/10 flex items-center justify-between">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-emerald-400 to-emerald-600 flex items-center justify-center shrink-0 shadow-lg shadow-emerald-500/20">
            <Fuel className="w-5 h-5 text-white" />
          </div>
          <div className="min-w-0">
            <div className="font-bold text-sm tracking-wide uppercase truncate text-white">
              {settings.bunkName}
            </div>
            <div className="text-[11px] text-emerald-300/90 truncate">Petrol &amp; Diesel Bunk</div>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setMobileOpen(false)}
          className="lg:hidden p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/10"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      {/* Nav Links */}
      <nav className="flex-1 overflow-y-auto px-3 py-4">
        {renderNavGroup('Overview', 'overview')}
        {renderNavGroup('Daily Sales & Expenses', 'daily')}
        {renderNavGroup('Digital Settlement', 'settlements')}
        {renderNavGroup('Load', 'load')}
        {renderNavGroup('Maintenance & Expenses', 'maintenance')}
        {renderNavGroup('Reports & Admin', 'reports')}
      </nav>

      {/* Footer User */}
      <div className="p-3 border-t border-white/10 bg-[#081322]">
        <div className="flex items-center justify-between gap-2 px-2 py-1.5">
          <div className="min-w-0">
            <div className="text-xs font-semibold text-white truncate">{user.fullName}</div>
            <div className="text-[11px] text-slate-400 truncate">
              @{user.username} · {user.role}
            </div>
          </div>
          <button
            type="button"
            onClick={onLogout}
            title="Sign out"
            className="p-2 rounded-lg text-slate-400 hover:text-rose-400 hover:bg-white/5 transition cursor-pointer"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex bg-[#f3f6fa]">
      {/* Desktop Sidebar */}
      <aside className="no-print hidden lg:flex lg:flex-col lg:w-64 lg:fixed lg:inset-y-0 z-30 border-r border-slate-800 shadow-xl">
        {sidebarContent}
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="no-print fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs"
            onClick={() => setMobileOpen(false)}
          />
          <div className="relative w-72 max-w-[82vw] h-full shadow-2xl z-10">{sidebarContent}</div>
        </div>
      )}

      {/* Main Content */}
      <div className="flex-1 lg:pl-64 flex flex-col min-w-0">
        {/* Sticky Top Header */}
        <header className="no-print sticky top-0 z-20 bg-white/95 backdrop-blur border-b border-slate-200 px-4 sm:px-6 py-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            {/* Left: Menu + Page Title */}
            <div className="flex items-center gap-3 min-w-0">
              <button
                type="button"
                onClick={() => setMobileOpen(true)}
                className="lg:hidden p-2 rounded-xl border border-slate-200 text-slate-700 hover:bg-slate-50"
                aria-label="Open navigation"
              >
                <Menu className="w-5 h-5" />
              </button>
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <h1 className="text-base sm:text-lg font-bold text-slate-900 truncate">
                    {NAV_ITEMS.find((i) => i.id === activeSection)?.label ?? 'Dashboard'}
                  </h1>
                  {showDailyRecordSave && isClosed && (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-semibold bg-slate-900 text-white">
                      <Lock className="w-3 h-3" /> Closed
                    </span>
                  )}
                  {showDailyRecordSave && !recordExists && (
                    <span className="inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-semibold bg-sky-50 text-sky-700 border border-sky-200">
                      New Day Draft
                    </span>
                  )}
                </div>
                {showDailyControls && (
                  <p className="text-xs text-slate-500 hidden sm:block">
                    {formatDateDisplay(selectedDate)} · Total Sales:{' '}
                    <span className="font-mono-num font-semibold text-slate-800">
                      {formatINR(summary.totalSales)}
                    </span>
                  </p>
                )}
              </div>
            </div>

            {/* Right: Date Navigation + Reconciliation Pill + Save */}
            {showDailyControls && (
              <div className="flex flex-wrap items-center gap-2 sm:gap-2.5">
                {/* Date Picker Group */}
                <div className="inline-flex items-center rounded-xl border border-slate-200 bg-slate-50 p-0.5">
                  <button
                    type="button"
                    onClick={() => onDateChange(shiftDate(selectedDate, -1))}
                    title="Previous Day"
                    className="p-1.5 rounded-lg text-slate-600 hover:bg-white hover:text-slate-900 transition cursor-pointer"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                  <div className="relative flex items-center px-1.5">
                    <Calendar className="w-3.5 h-3.5 text-slate-400 mr-1.5 pointer-events-none" />
                    <input
                      type="date"
                      value={selectedDate}
                      onChange={(e) => e.target.value && onDateChange(e.target.value)}
                      className="bg-transparent text-xs sm:text-sm font-semibold text-slate-800 focus:outline-none cursor-pointer"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() => onDateChange(shiftDate(selectedDate, 1))}
                    title="Next Day"
                    className="p-1.5 rounded-lg text-slate-600 hover:bg-white hover:text-slate-900 transition cursor-pointer"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                  {selectedDate !== getTodayDate() && (
                    <button
                      type="button"
                      onClick={() => onDateChange(getTodayDate())}
                      className="ml-1 px-2 py-1 text-[11px] font-semibold text-emerald-700 hover:bg-emerald-50 rounded-lg cursor-pointer"
                    >
                      Today
                    </button>
                  )}
                </div>

                {/* Carry Forward Button */}
                {showDailyRecordSave && !recordExists && (
                  <button
                    type="button"
                    onClick={onCarryForward}
                    title="Pull yesterday's closing meters and pending settlements"
                    className="hidden sm:inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 transition cursor-pointer"
                  >
                    <RefreshCw className="w-3.5 h-3.5 text-emerald-600" />
                    Sync Prev Day
                  </button>
                )}

                {/* Save Button (only shown on Daily Account modules so independent modules use their own Save) */}
                {showDailyRecordSave && (
                  <button
                    type="button"
                    data-enter-global-submit="true"
                    onClick={onSave}
                    disabled={isSaving}
                    className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs sm:text-sm font-semibold shadow-sm transition cursor-pointer ${
                      isDirty
                        ? 'bg-emerald-600 hover:bg-emerald-700 text-white shadow-emerald-600/25 ring-2 ring-emerald-500/20'
                        : 'bg-[#0B192C] hover:bg-[#132948] text-white'
                    } disabled:opacity-60`}
                  >
                    <Save className="w-4 h-4" />
                    <span>{isSaving ? 'Saving...' : isDirty ? 'Save Changes' : 'Save Day'}</span>
                  </button>
                )}
              </div>
            )}
          </div>
        </header>

        {/* Page Body */}
        <main className="flex-1 p-4 sm:p-6 max-w-[1600px] w-full mx-auto">{children}</main>
      </div>
    </div>
  );
};
