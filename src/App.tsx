import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { CheckCircle2, AlertCircle } from 'lucide-react';
import type {
  AuthUser,
  BunkSettings,
  DailyAccountRecord,
  DailyAccountSummary,
  MaintenanceExpenseSummary,
  MonthlyReportSummary,
} from '@shared/types';
import { calculateDailySummary, createEmptyDailyRecord } from '@shared/calculations';
import { api } from '@/lib/api';
import { getTodayDate } from '@/lib/format';
import { installDashboardEnterNavigation } from '@/lib/keyboardNav';
import { LoginPage } from '@/components/LoginPage';
import { Layout, type NavSection } from '@/components/Layout';
import { DashboardView } from '@/components/DashboardView';
import { DailyEntryHub } from '@/components/DailyEntryHub';
import { FuelNozzlesModule } from '@/components/FuelNozzlesModule';
import { OilLubricantsModule } from '@/components/OilLubricantsModule';
import { AdBlueModule } from '@/components/AdBlueModule';
import { AlpModule } from '@/components/AlpModule';
import { CreditBillsModule } from '@/components/CreditBillsModule';
import { TransportCreditLedgerPage } from '@/components/TransportCreditLedgerPage';
import { ExpensesModule } from '@/components/ExpensesModule';
import { PhonePeSettlementCalcModule } from '@/components/PhonePeSettlementCalcModule';
import { BankEntryModule } from '@/components/BankEntryModule';
import { DigitalUFillModule } from '@/components/DigitalUFillModule';
import { PineLabsPosModule } from '@/components/PineLabsPosModule';
import { TankStatusView } from '@/components/TankStatusView';
import { BpclDensityModule } from '@/components/BpclDensityModule';
import { BpclDsrModule } from '@/components/BpclDsrModule';
import { InvoiceUploadView } from '@/components/InvoiceUploadView';
import { BunkExpensesView } from '@/components/BunkExpensesView';
import { StaffSalaryView } from '@/components/StaffSalaryView';
import { EbBillView } from '@/components/EbBillView';
import { DailyClosingView } from '@/components/DailyClosingView';
import { MonthlyReportsView } from '@/components/MonthlyReportsView';
import { CreditReportsView } from '@/components/CreditReportsView';
import { AlpAdBlueReportsView } from '@/components/AlpAdBlueReportsView';
import { SettingsView } from '@/components/SettingsView';

const FALLBACK_SETTINGS: BunkSettings = {
  bunkName: 'Shridevi Agency',
  subtitle: 'Petrol & Diesel Bunk – Daily Accounts',
  address: 'Main Highway Road, Karnataka',
  phone: '+91 98450 12345',
  gstNumber: '',
  dealerCode: '',
  defaultMsPrice: 102.86,
  defaultHsdPrice: 88.94,
  defaultTwoTRate: 38,
  defaultAdBlueRate: 62,
  adBlueLowStockThreshold: 120,
  includeMaintenanceInDailyClosing: true,
  lubricantPresets: [],
};

export const App: React.FC = () => {
  const [authChecked, setAuthChecked] = useState(false);
  const [user, setUser] = useState<AuthUser | null>(null);
  const [activeSection, setActiveSection] = useState<NavSection>('dashboard');
  const [selectedDate, setSelectedDate] = useState<string>(getTodayDate());

  const [settings, setSettings] = useState<BunkSettings>(FALLBACK_SETTINGS);
  const [record, setRecord] = useState<DailyAccountRecord>(() =>
    createEmptyDailyRecord(getTodayDate(), FALLBACK_SETTINGS)
  );
  const [recordExists, setRecordExists] = useState(false);
  const [isDirty, setIsDirty] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [loadingDay, setLoadingDay] = useState(false);

  const [trend, setTrend] = useState<DailyAccountSummary[]>([]);
  const [mtd, setMtd] = useState<MonthlyReportSummary | null>(null);
  const [allTimePendingCredit, setAllTimePendingCredit] = useState<number>(0);
  const [maintenanceSummary, setMaintenanceSummary] = useState<MaintenanceExpenseSummary | null>(
    null
  );

  const [toast, setToast] = useState<{ msg: string; tone: 'success' | 'error' } | null>(null);

  const showToast = useCallback((msg: string, tone: 'success' | 'error' = 'success') => {
    setToast({ msg, tone });
  }, []);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 3500);
    return () => clearTimeout(t);
  }, [toast]);

  useEffect(() => {
    return installDashboardEnterNavigation();
  }, []);

  useEffect(() => {
    api
      .me()
      .then((res) => setUser(res.user))
      .catch(() => setUser(null))
      .finally(() => setAuthChecked(true));
  }, []);

  const loadSettings = useCallback(async () => {
    try {
      const s = await api.getSettings();
      setSettings(s);
    } catch {
      // ignore
    }
  }, []);

  const loadDateData = useCallback(
    async (date: string) => {
      setLoadingDay(true);
      try {
        const dash = await api.getDashboard(date);
        setRecord(dash.record);
        setRecordExists(dash.exists);
        setTrend(dash.trend);
        setMtd(dash.mtd);
        setAllTimePendingCredit(dash.allTimePendingCredit ?? 0);
        setMaintenanceSummary(dash.maintenanceSummary ?? null);
        setIsDirty(false);
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Failed to load daily record', 'error');
      } finally {
        setLoadingDay(false);
      }
    },
    [showToast]
  );

  useEffect(() => {
    if (!user) return;
    loadSettings();
  }, [user, loadSettings]);

  useEffect(() => {
    if (!user) return;
    loadDateData(selectedDate);
  }, [user, selectedDate, loadDateData]);

  const summary = useMemo(
    () => calculateDailySummary(record, settings.adBlueLowStockThreshold),
    [record, settings.adBlueLowStockThreshold]
  );

  // Race-free ref for latest DailyAccountRecord across rapid edits & Save button clicks
  const creditSyncTimerRef = useRef<number | null>(null);
  const latestRecordRef = useRef<DailyAccountRecord>(record);
  latestRecordRef.current = record;

  const updateRecord = useCallback((updater: (prev: DailyAccountRecord) => DailyAccountRecord) => {
    setRecord((prev) => {
      const next = updater(prev);
      latestRecordRef.current = next;
      return next;
    });
    setIsDirty(true);
  }, []);

  const handleSave = useCallback(async () => {
    setIsSaving(true);
    try {
      const current = latestRecordRef.current;
      const payload: DailyAccountRecord = {
        ...current,
        date: selectedDate,
        adBlue: { ...current.adBlue, date: selectedDate },
        creditBills: current.creditBills.map((b) => ({ ...b, date: selectedDate })),
        alpEntries: current.alpEntries.map((a) => ({ ...a, date: selectedDate })),
        expenses: current.expenses.map((e) => ({ ...e, date: selectedDate })),
        ufillEntries: current.ufillEntries.map((u) => ({ ...u, date: selectedDate })),
      };
      const res = await api.saveDaily(selectedDate, payload);
      setRecord(res.record);
      latestRecordRef.current = res.record;
      setRecordExists(true);
      setIsDirty(false);

      // Re-fetch authoritative state from backend database before confirming save
      try {
        const dash = await api.getDashboard(selectedDate);
        setRecord(dash.record);
        latestRecordRef.current = dash.record;
        setRecordExists(dash.exists);
        setTrend(dash.trend);
        setMtd(dash.mtd);
        setAllTimePendingCredit(dash.allTimePendingCredit ?? 0);
        setMaintenanceSummary(dash.maintenanceSummary ?? null);
      } catch {
        // Save already succeeded on backend
      }

      window.dispatchEvent(new CustomEvent('shridevi:recon-modules-changed'));
      showToast(`Daily accounts for ${selectedDate} saved`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to save record', 'error');
    } finally {
      setIsSaving(false);
    }
  }, [selectedDate, showToast]);

  const handleCreditBillsChange = useCallback(
    (creditBills: DailyAccountRecord['creditBills']) => {
      const prevCount = latestRecordRef.current.creditBills.length;
      const nextRecord: DailyAccountRecord = {
        ...latestRecordRef.current,
        date: selectedDate,
        creditBills,
      };
      latestRecordRef.current = nextRecord;
      setRecord(nextRecord);

      if (creditSyncTimerRef.current) {
        window.clearTimeout(creditSyncTimerRef.current);
      }

      const persistNow = () => {
        setIsSaving(true);
        api
          .saveDaily(selectedDate, latestRecordRef.current)
          .then((res) => {
            setRecord(res.record);
            setRecordExists(true);
            setIsDirty(false);
            window.dispatchEvent(new CustomEvent('shridevi:recon-modules-changed'));
            if (creditBills.length > prevCount) {
              const lastBill = creditBills[creditBills.length - 1];
              showToast(
                `Credit Bill${lastBill?.billNumber ? ` #${lastBill.billNumber}` : ''} synced to ${lastBill?.customerName || 'Transport'} Ledger`
              );
            } else if (creditBills.length < prevCount) {
              showToast('Credit bill deleted & reversed from Transport Ledger');
            }
            api
              .listTransports()
              .then((tr) => setAllTimePendingCredit(tr.totals.totalOutstanding))
              .catch(() => {});
          })
          .catch((err) => {
            setIsDirty(true);
            showToast(
              err instanceof Error ? err.message : 'Failed to sync credit bill to ledger',
              'error'
            );
          })
          .finally(() => setIsSaving(false));
      };

      // Immediate save on Add / Delete; 300ms debounce on inline cell edits so rapid typing never races
      if (creditBills.length !== prevCount) {
        persistNow();
      } else {
        creditSyncTimerRef.current = window.setTimeout(persistNow, 300);
      }
    },
    [selectedDate, showToast]
  );

  const isReportOrSettings =
    activeSection === 'credit-ledger' ||
    activeSection === 'monthly-reports' ||
    activeSection === 'credit-reports' ||
    activeSection === 'alp-adblue-reports' ||
    activeSection === 'settings';

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 's') {
        e.preventDefault();
        if (user && !isReportOrSettings) {
          handleSave();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [user, isReportOrSettings, handleSave]);

  const handleCarryForward = async () => {
    try {
      const res = await api.carryForward(selectedDate);
      setRecord((prev) => ({
        ...prev,
        msNozzles: res.record.msNozzles,
        hsdNozzles: res.record.hsdNozzles,
        twoTOil: {
          ...prev.twoTOil,
          openingStock: res.record.twoTOil.openingStock,
          closingStock: res.record.twoTOil.closingStock,
        },
        adBlue: {
          ...prev.adBlue,
          openingStock: res.record.adBlue.openingStock,
          closingStock: res.record.adBlue.closingStock,
        },
        phonePe: {
          ...prev.phonePe,
          yesterdayUpiSales: res.record.phonePe.yesterdayUpiSales,
        },
        pineLabs: {
          ...prev.pineLabs,
          yesterdayCardSales: res.record.pineLabs.yesterdayCardSales,
        },
      }));
      setIsDirty(true);
      showToast(
        res.previousDate
          ? `Carried forward meters, AdBlue stock & pending from ${res.previousDate}`
          : 'No earlier date found to carry forward from'
      );
    } catch {
      showToast('Carry forward failed', 'error');
    }
  };

  const handleToggleClosed = async () => {
    const nextRecord: DailyAccountRecord = { ...record, isClosed: !record.isClosed };
    setRecord(nextRecord);
    setIsSaving(true);
    try {
      const res = await api.saveDaily(selectedDate, nextRecord);
      setRecord(res.record);
      setRecordExists(true);
      setIsDirty(false);
      showToast(res.record.isClosed ? 'Day marked as CLOSED' : 'Day reopened for editing');
    } catch {
      showToast('Failed to update day status', 'error');
    } finally {
      setIsSaving(false);
    }
  };

  const handleDeleteDay = async () => {
    if (!window.confirm(`Delete all saved daily entries for ${selectedDate}?`)) return;
    try {
      await api.deleteDaily(selectedDate);
      showToast(`Deleted record for ${selectedDate}`);
      await loadDateData(selectedDate);
    } catch {
      showToast('Failed to delete record', 'error');
    }
  };

  const handleDateChange = (nextDate: string) => {
    if (isDirty) {
      const ok = window.confirm(
        'You have unsaved changes for this date. Switch date without saving?'
      );
      if (!ok) return;
    }
    setSelectedDate(nextDate);
  };

  const handleLogout = async () => {
    await api.logout().catch(() => { });
    setUser(null);
  };

  if (!authChecked) {
    return (
      <div className="min-h-screen bg-[#0B192C] flex items-center justify-center text-white text-sm font-medium">
        Loading Shridevi Agency Accounts...
      </div>
    );
  }

  if (!user) {
    return <LoginPage onSuccess={(u) => setUser(u)} />;
  }

  return (
    <Layout
      activeSection={activeSection}
      onNavigate={setActiveSection}
      selectedDate={selectedDate}
      onDateChange={handleDateChange}
      settings={settings}
      user={user}
      summary={summary}
      isDirty={isDirty}
      isSaving={isSaving}
      isClosed={record.isClosed}
      recordExists={recordExists}
      onSave={handleSave}
      onCarryForward={handleCarryForward}
      onLogout={handleLogout}
    >
      {toast && (
        <div
          className={`no-print fixed bottom-5 right-5 z-50 flex items-center gap-2.5 px-4 py-3 rounded-xl shadow-xl text-sm font-semibold border transition ${toast.tone === 'success'
              ? 'bg-[#0B192C] text-white border-emerald-500/40'
              : 'bg-rose-600 text-white border-rose-400'
            }`}
        >
          {toast.tone === 'success' ? (
            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
          ) : (
            <AlertCircle className="w-4 h-4 text-white shrink-0" />
          )}
          <span>{toast.msg}</span>
        </div>
      )}

      {loadingDay && !isReportOrSettings ? (
        <div className="bg-white rounded-2xl border border-slate-200 p-12 text-center text-slate-500 text-sm">
          Loading accounts for {selectedDate}...
        </div>
      ) : (
        <>
          {activeSection === 'dashboard' && (
            <DashboardView
              summary={summary}
              trend={trend}
              mtd={mtd}
              allTimePendingCredit={allTimePendingCredit}
              onNavigate={setActiveSection}
            />
          )}

          {activeSection === 'daily-entry' && (
            <DailyEntryHub
              record={record}
              summary={summary}
              settings={settings}
              allTimePendingCredit={allTimePendingCredit}
              isSaving={isSaving}
              onUpdateRecord={updateRecord}
              onChangeCreditBills={handleCreditBillsChange}
              onSave={handleSave}
              onCarryForward={handleCarryForward}
              onFinishToClosing={() => setActiveSection('daily-closing')}
              onSelectDate={handleDateChange}
              onToast={showToast}
            />
          )}

          {activeSection === 'ms-sales' && (
            <FuelNozzlesModule
              fuelType="MS"
              entries={record.msNozzles}
              calculated={summary.msNozzles}
              totalLitres={summary.totalMsLitres}
              totalSales={summary.totalMsSales}
              defaultPrice={settings.defaultMsPrice}
              onCarryForward={handleCarryForward}
              onChange={(msNozzles) => updateRecord((prev) => ({ ...prev, msNozzles }))}
            />
          )}

          {activeSection === 'hsd-sales' && (
            <FuelNozzlesModule
              fuelType="HSD"
              entries={record.hsdNozzles}
              calculated={summary.hsdNozzles}
              totalLitres={summary.totalHsdLitres}
              totalSales={summary.totalHsdSales}
              defaultPrice={settings.defaultHsdPrice}
              onCarryForward={handleCarryForward}
              onChange={(hsdNozzles) => updateRecord((prev) => ({ ...prev, hsdNozzles }))}
            />
          )}

          {activeSection === 'oil-lubricants' && (
            <OilLubricantsModule
              twoTOil={record.twoTOil}
              twoTQtySold={summary.twoTQtySold}
              twoTOilSales={summary.twoTOilSales}
              lubricants={record.lubricants}
              calculatedLubricants={summary.lubricants}
              totalLubricantQty={summary.totalLubricantQty}
              totalLubricantsSales={summary.totalLubricantsSales}
              presets={settings.lubricantPresets}
              onChangeTwoT={(twoTOil) => updateRecord((prev) => ({ ...prev, twoTOil }))}
              onChangeLubricants={(lubricants) =>
                updateRecord((prev) => ({ ...prev, lubricants }))
              }
            />
          )}

          {activeSection === 'adblue-sales' && (
            <AdBlueModule
              date={record.date}
              entry={record.adBlue}
              calculated={summary.adBlue}
              lowStockThreshold={settings.adBlueLowStockThreshold}
              onCarryForward={handleCarryForward}
              onSelectDate={handleDateChange}
              showHistory
              onJumpToReports={() => setActiveSection('alp-adblue-reports')}
              onChange={(adBlue) => updateRecord((prev) => ({ ...prev, adBlue }))}
            />
          )}

          {activeSection === 'alp-entry' && (
            <AlpModule
              date={record.date}
              entries={record.alpEntries}
              calculated={summary.alpEntries}
              totalQuantity={summary.totalAlpQuantity}
              totalSales={summary.totalAlpSales}
              totalReceived={summary.totalAlpReceived}
              totalPending={summary.totalAlpPending}
              settings={settings}
              onJumpToReports={() => setActiveSection('alp-adblue-reports')}
              onChange={(alpEntries) => updateRecord((prev) => ({ ...prev, alpEntries }))}
            />
          )}

          {activeSection === 'credit-bills' && (
            <CreditBillsModule
              date={record.date}
              bills={record.creditBills}
              calculated={summary.creditBills}
              totalCreditSales={summary.totalCreditBillsSales}
              totalCreditReceived={summary.creditCollectionReceivedToday}
              totalCreditPending={summary.creditBalancePendingToday}
              allTimePendingCredit={allTimePendingCredit}
              settings={settings}
              showHistoryPanel
              onJumpToReports={() => setActiveSection('credit-ledger')}
              onChange={handleCreditBillsChange}
            />
          )}

          {activeSection === 'credit-ledger' && (
            <TransportCreditLedgerPage
              date={selectedDate}
              settings={settings}
              onToast={showToast}
            />
          )}

          {activeSection === 'expenses' && (
            <ExpensesModule
              date={record.date}
              expenses={record.expenses}
              totalExpenses={summary.totalExpenses}
              cashExpenses={summary.cashExpenses}
              upiExpenses={summary.upiExpenses}
              bankExpenses={summary.bankExpenses}
              expensesByCategory={summary.expensesByCategory}
              onChange={(expenses) => updateRecord((prev) => ({ ...prev, expenses }))}
            />
          )}

          {activeSection === 'phonepe-settlement' && (
            <PhonePeSettlementCalcModule
              date={selectedDate}
              settings={settings}
              onSelectDate={handleDateChange}
              onToast={showToast}
            />
          )}

          {activeSection === 'bank-entry' && (
            <BankEntryModule
              date={selectedDate}
              settings={settings}
              onSelectDate={handleDateChange}
              onToast={showToast}
            />
          )}

          {activeSection === 'ufill-entry' && (
            <DigitalUFillModule date={selectedDate} settings={settings} onToast={showToast} />
          )}

          {activeSection === 'pine-labs-pos' && (
            <PineLabsPosModule date={selectedDate} settings={settings} onToast={showToast} />
          )}

          {activeSection === 'tank-status' && (
            <TankStatusView
              date={selectedDate}
              dailySummary={summary}
              onSelectDate={handleDateChange}
              onToast={showToast}
            />
          )}

          {activeSection === 'density' && (
            <BpclDensityModule date={selectedDate} settings={settings} onToast={showToast} />
          )}

          {activeSection === 'dsr-entry' && (
            <BpclDsrModule
              key="EBMS"
              product="EBMS"
              date={selectedDate}
              settings={settings}
              onToast={showToast}
            />
          )}

          {activeSection === 'hsd-dsr-entry' && (
            <BpclDsrModule
              key="HSD"
              product="HSD"
              date={selectedDate}
              settings={settings}
              onToast={showToast}
            />
          )}

          {activeSection === 'invoice-upload' && (
            <InvoiceUploadView date={selectedDate} settings={settings} onToast={showToast} />
          )}

          {activeSection === 'bunk-expenses' && (
            <BunkExpensesView
              date={selectedDate}
              settings={settings}
              onDataChanged={() => loadDateData(selectedDate)}
              onToast={showToast}
            />
          )}

          {activeSection === 'staff-salary' && (
            <StaffSalaryView
              date={selectedDate}
              settings={settings}
              onDataChanged={() => loadDateData(selectedDate)}
              onToast={showToast}
            />
          )}

          {activeSection === 'eb-bill' && (
            <EbBillView
              date={selectedDate}
              settings={settings}
              onDataChanged={() => loadDateData(selectedDate)}
              onToast={showToast}
            />
          )}

          {activeSection === 'daily-closing' && (
            <DailyClosingView
              record={record}
              summary={summary}
              settings={settings}
              allTimePendingCredit={allTimePendingCredit}
              maintenanceSummary={maintenanceSummary}
              recordExists={recordExists}
              onChangeRemarks={(closingRemarks) =>
                updateRecord((prev) => ({ ...prev, closingRemarks }))
              }
              onToggleClosed={handleToggleClosed}
              onDeleteDay={handleDeleteDay}
            />
          )}

          {activeSection === 'monthly-reports' && (
            <MonthlyReportsView
              settings={settings}
              onJumpToDate={(d) => {
                setSelectedDate(d);
                setActiveSection('daily-closing');
              }}
            />
          )}

          {activeSection === 'credit-reports' && (
            <CreditReportsView
              settings={settings}
              onJumpToDate={(d) => {
                setSelectedDate(d);
                setActiveSection('credit-bills');
              }}
              onPaymentUpdated={() => loadDateData(selectedDate)}
              onToast={showToast}
            />
          )}

          {activeSection === 'alp-adblue-reports' && (
            <AlpAdBlueReportsView
              settings={settings}
              onJumpToDate={(d) => {
                setSelectedDate(d);
                setActiveSection('daily-entry');
              }}
            />
          )}

          {activeSection === 'settings' && (
            <SettingsView
              settings={settings}
              onSaveSettings={async (next) => {
                const saved = await api.saveSettings(next);
                setSettings(saved);
                loadDateData(selectedDate);
              }}
              onDataChanged={() => loadDateData(selectedDate)}
              onToast={showToast}
            />
          )}
        </>
      )}
    </Layout>
  );
};
