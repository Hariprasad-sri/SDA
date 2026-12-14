import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Fuel,
  Wrench,
  ReceiptIndianRupee,
  Scale,
  Layers,
  Beaker,
  Truck,
  FileSpreadsheet,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Calculator,
  Building2,
} from 'lucide-react';
import type {
  BunkSettings,
  DailyAccountRecord,
  DailyAccountSummary,
  DailyReconciliationModulesSnapshot,
} from '@shared/types';
import { calculateAutoDailyReconciliation } from '@shared/calculations';
import { api } from '@/lib/api';
import { FuelNozzlesModule } from './FuelNozzlesModule';
import { OilLubricantsModule } from './OilLubricantsModule';
import { AdBlueModule } from './AdBlueModule';
import { AlpModule } from './AlpModule';
import { CreditBillsModule } from './CreditBillsModule';
import { ExpensesModule } from './ExpensesModule';
import {
  PhonePeSettlementCalcModule,
  type PhonePeSettlementCalcHandle,
} from './PhonePeSettlementCalcModule';
import { BankEntryModule } from './BankEntryModule';
import { UFillAndReconciliation } from './UFillAndReconciliation';
import { formatINR } from '@/lib/format';

type EntryTab =
  | 'all'
  | 'fuel'
  | 'oil'
  | 'adblue'
  | 'alp'
  | 'credit'
  | 'expenses'
  | 'phonepe'
  | 'bank'
  | 'reconciliation';

interface DailyEntryHubProps {
  record: DailyAccountRecord;
  summary: DailyAccountSummary;
  settings: BunkSettings;
  allTimePendingCredit: number;
  isSaving?: boolean;
  onUpdateRecord: (updater: (prev: DailyAccountRecord) => DailyAccountRecord) => void;
  onChangeCreditBills?: (creditBills: DailyAccountRecord['creditBills']) => void;
  onSave: () => Promise<void>;
  onCarryForward: () => void;
  onFinishToClosing?: () => void;
  onSelectDate?: (date: string) => void;
  onToast?: (msg: string, tone?: 'success' | 'error') => void;
  phonePeRef?: React.RefObject<PhonePeSettlementCalcHandle | null>;
}

const STEP_ORDER: EntryTab[] = [
  'fuel',
  'oil',
  'adblue',
  'alp',
  'credit',
  'expenses',
  'phonepe',
  'bank',
  'reconciliation',
];

export const DailyEntryHub: React.FC<DailyEntryHubProps> = ({
  record,
  summary,
  settings,
  allTimePendingCredit,
  isSaving = false,
  onUpdateRecord,
  onChangeCreditBills,
  onSave,
  onCarryForward,
  onFinishToClosing,
  onSelectDate,
  onToast,
  phonePeRef,
}) => {
  const [tab, setTab] = useState<EntryTab>('all');
  const [moduleSnap, setModuleSnap] = useState<DailyReconciliationModulesSnapshot | null>(null);

  const loadModuleSnap = useCallback((targetDate: string) => {
    api
      .getDailyReconciliationModules(targetDate)
      .then((res) => setModuleSnap(res))
      .catch(() => {});
  }, []);

  useEffect(() => {
    loadModuleSnap(record.date);
    const refresh = () => loadModuleSnap(record.date);
    window.addEventListener('shridevi:recon-modules-changed', refresh);
    window.addEventListener('focus', refresh);
    return () => {
      window.removeEventListener('shridevi:recon-modules-changed', refresh);
      window.removeEventListener('focus', refresh);
    };
  }, [record.date, loadModuleSnap]);

  const autoRecon = useMemo(
    () => calculateAutoDailyReconciliation(summary, moduleSnap, record.cashSales),
    [summary, moduleSnap, record.cashSales]
  );

  // Shortage / Excess = Reconciliation Balance - Received Cash (consistent with Daily Closing)
  const isExcess = autoRecon.status === 'Excess';
  const isShortage = autoRecon.status === 'Shortage';
  const shortageAbs = autoRecon.shortageAbs;

  const currentStepIdx = STEP_ORDER.indexOf(tab);
  const prevStepTab = currentStepIdx > 0 ? STEP_ORDER[currentStepIdx - 1] : null;
  const nextStepTab =
    currentStepIdx >= 0 && currentStepIdx < STEP_ORDER.length - 1
      ? STEP_ORDER[currentStepIdx + 1]
      : null;

  const validateCurrentStep = (): boolean => {
    if (tab === 'fuel' || tab === 'all') {
      const badMs = summary.msNozzles.find((n) => n.hasNegativeReading);
      const badHsd = summary.hsdNozzles.find((n) => n.hasNegativeReading);
      if (badMs || badHsd) {
        onToast?.(
          `Closing meter is less than opening meter on ${(badMs || badHsd)?.nozzleCode}. Please fix before continuing.`,
          'error'
        );
        return false;
      }
    }
    if ((tab === 'adblue' || tab === 'all') && summary.adBlue.hasNegativeStock) {
      onToast?.('AdBlue closing stock exceeds available stock. Please verify.', 'error');
      return false;
    }
    return true;
  };

  const handleNextArrow = async () => {
    if (!validateCurrentStep()) return;
    await onSave();
    if (nextStepTab) {
      setTab(nextStepTab);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } else if (tab === 'reconciliation' || tab === 'all') {
      onFinishToClosing?.();
    }
  };

  const handleBackArrow = () => {
    if (prevStepTab) {
      setTab(prevStepTab);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const tabs: Array<{
    id: EntryTab;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
  }> = [
    { id: 'all', label: 'All Sections', icon: Layers },
    { id: 'fuel', label: 'MS & HSD Meters', icon: Fuel },
    { id: 'oil', label: '2T & Lubricants', icon: Wrench },
    { id: 'adblue', label: 'AdBlue Sales', icon: Beaker },
    { id: 'alp', label: 'ALP Entry', icon: Truck },
    { id: 'credit', label: 'Credit Bills', icon: FileSpreadsheet },
    { id: 'expenses', label: 'Expenses', icon: ReceiptIndianRupee },
    { id: 'phonepe', label: 'PhonePe Calc', icon: Calculator },
    { id: 'bank', label: 'Bank Entry', icon: Building2 },
    { id: 'reconciliation', label: 'UFill & Recon', icon: Scale },
  ];

  return (
    <div className="space-y-5">
      {/* Live Sticky Summary Ribbon */}
      <div className="bg-white rounded-2xl border border-slate-200 p-3.5 shadow-2xs grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-9 gap-3 text-xs">
        <div>
          <div className="text-slate-400 font-semibold">Fuel Sales</div>
          <div className="font-mono-num font-bold text-slate-900 text-sm">
            {formatINR(summary.totalFuelSales, true)}
          </div>
        </div>
        <div>
          <div className="text-slate-400 font-semibold">2T &amp; Lubes</div>
          <div className="font-mono-num font-bold text-slate-900 text-sm">
            {formatINR(summary.totalOtherSales, true)}
          </div>
        </div>
        <div>
          <div className="text-slate-400 font-semibold">ALP + AdBlue</div>
          <div className="font-mono-num font-bold text-sky-700 text-sm">
            {formatINR(summary.totalAlpSales + summary.totalAdBlueSales, true)}
          </div>
        </div>
        <div>
          <div className="text-slate-400 font-semibold">Total Sales</div>
          <div className="font-mono-num font-extrabold text-emerald-700 text-sm">
            {formatINR(summary.totalSales, true)}
          </div>
        </div>
        <div>
          <div className="text-slate-400 font-semibold">Actual Coll.</div>
          <div className="font-mono-num font-bold text-slate-900 text-sm">
            {formatINR(summary.totalCollection, true)}
          </div>
        </div>
        <div>
          <div className="text-slate-400 font-semibold">Pending Credit</div>
          <div className="font-mono-num font-bold text-amber-700 text-sm">
            {formatINR(summary.totalPendingCreditToday, true)}
          </div>
        </div>
        <div>
          <div className="text-slate-400 font-semibold">Expenses</div>
          <div className="font-mono-num font-bold text-rose-600 text-sm">
            {formatINR(summary.totalExpenses, true)}
          </div>
        </div>
        <div>
          <div className="text-slate-400 font-semibold">Reconciliation Balance</div>
          <div className="font-mono-num font-extrabold text-emerald-700 text-sm">
            {formatINR(autoRecon.reconciliationBalance)}
          </div>
        </div>
        <div>
          <div className="text-slate-400 font-semibold">
            {isExcess ? 'Excess' : 'Shortage'}
          </div>
          <div
            className={`font-mono-num font-extrabold text-sm ${
              isShortage
                ? 'text-rose-600'
                : isExcess
                ? 'text-amber-600'
                : 'text-emerald-600'
            }`}
          >
            {isShortage || isExcess ? formatINR(shortageAbs) : '₹0.00'}
          </div>
        </div>
      </div>

      {/* Section Filter Pills */}
      <div className="flex flex-wrap gap-2">
        {tabs.map((t) => {
          const Icon = t.icon;
          const active = tab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold transition cursor-pointer ${
                active
                  ? 'bg-[#0B192C] text-white shadow-sm'
                  : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-50'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              {t.label}
            </button>
          );
        })}
      </div>

      {/* Fuel Meters (MS 1-4 & HSD 1-4) */}
      {(tab === 'all' || tab === 'fuel') && (
        <div className="space-y-6">
          <FuelNozzlesModule
            fuelType="MS"
            entries={record.msNozzles}
            calculated={summary.msNozzles}
            totalLitres={summary.totalMsLitres}
            totalSales={summary.totalMsSales}
            defaultPrice={settings.defaultMsPrice}
            onCarryForward={onCarryForward}
            onChange={(msNozzles) => onUpdateRecord((prev) => ({ ...prev, msNozzles }))}
          />
          <FuelNozzlesModule
            fuelType="HSD"
            entries={record.hsdNozzles}
            calculated={summary.hsdNozzles}
            totalLitres={summary.totalHsdLitres}
            totalSales={summary.totalHsdSales}
            defaultPrice={settings.defaultHsdPrice}
            compact
            onChange={(hsdNozzles) => onUpdateRecord((prev) => ({ ...prev, hsdNozzles }))}
          />
        </div>
      )}

      {/* 2T Oil & Lubricants */}
      {(tab === 'all' || tab === 'oil') && (
        <OilLubricantsModule
          twoTOil={record.twoTOil}
          twoTQtySold={summary.twoTQtySold}
          twoTOilSales={summary.twoTOilSales}
          lubricants={record.lubricants}
          calculatedLubricants={summary.lubricants}
          totalLubricantQty={summary.totalLubricantQty}
          totalLubricantsSales={summary.totalLubricantsSales}
          presets={settings.lubricantPresets}
          onChangeTwoT={(twoTOil) => onUpdateRecord((prev) => ({ ...prev, twoTOil }))}
          onChangeLubricants={(lubricants) => onUpdateRecord((prev) => ({ ...prev, lubricants }))}
        />
      )}

      {/* AdBlue Sales */}
      {(tab === 'all' || tab === 'adblue') && (
        <AdBlueModule
          date={record.date}
          entry={record.adBlue}
          calculated={summary.adBlue}
          lowStockThreshold={settings.adBlueLowStockThreshold}
          onCarryForward={onCarryForward}
          onChange={(adBlue) => onUpdateRecord((prev) => ({ ...prev, adBlue }))}
        />
      )}

      {/* ALP Entry */}
      {(tab === 'all' || tab === 'alp') && (
        <AlpModule
          date={record.date}
          entries={record.alpEntries}
          calculated={summary.alpEntries}
          totalQuantity={summary.totalAlpQuantity}
          totalSales={summary.totalAlpSales}
          totalReceived={summary.totalAlpReceived}
          totalPending={summary.totalAlpPending}
          settings={settings}
          onChange={(alpEntries) => onUpdateRecord((prev) => ({ ...prev, alpEntries }))}
        />
      )}

      {/* Credit Bill Entry */}
      {(tab === 'all' || tab === 'credit') && (
        <CreditBillsModule
          date={record.date}
          bills={record.creditBills}
          calculated={summary.creditBills}
          totalCreditSales={summary.totalCreditBillsSales}
          totalCreditReceived={summary.creditCollectionReceivedToday}
          totalCreditPending={summary.creditBalancePendingToday}
          allTimePendingCredit={allTimePendingCredit}
          settings={settings}
          onChange={(creditBills) =>
            onChangeCreditBills
              ? onChangeCreditBills(creditBills)
              : onUpdateRecord((prev) => ({ ...prev, creditBills }))
          }
        />
      )}

      {/* Daily Expenses */}
      {(tab === 'all' || tab === 'expenses') && (
        <ExpensesModule
          date={record.date}
          expenses={record.expenses}
          totalExpenses={summary.totalExpenses}
          cashExpenses={summary.cashExpenses}
          upiExpenses={summary.upiExpenses}
          bankExpenses={summary.bankExpenses}
          expensesByCategory={summary.expensesByCategory}
          onChange={(expenses) => onUpdateRecord((prev) => ({ ...prev, expenses }))}
        />
      )}

      {/* Complete PhonePe Calculator (Full Module Reuse) */}
      {(tab === 'all' || tab === 'phonepe') && (
        <PhonePeSettlementCalcModule
          ref={phonePeRef}
          date={record.date}
          settings={settings}
          onSelectDate={onSelectDate}
          onToast={onToast}
        />
      )}

      {/* Complete Bank Entry (Full Module Reuse) */}
      {(tab === 'all' || tab === 'bank') && (
        <BankEntryModule
          date={record.date}
          settings={settings}
          onSelectDate={onSelectDate}
          onToast={onToast}
        />
      )}

      {/* UFill & Payment Reconciliation */}
      {(tab === 'all' || tab === 'reconciliation') && (
        <UFillAndReconciliation
          date={record.date}
          cashSales={record.cashSales}
          ufillEntries={record.ufillEntries}
          otherReceipts={record.otherReceipts}
          summary={summary}
          onChangeCashSales={(cashSales) => onUpdateRecord((prev) => ({ ...prev, cashSales }))}
          onChangeUfill={(ufillEntries) => onUpdateRecord((prev) => ({ ...prev, ufillEntries }))}
          onChangeOtherReceipts={(otherReceipts) =>
            onUpdateRecord((prev) => ({ ...prev, otherReceipts }))
          }
          onUpdateTodayUpi={(todayUpiSales) =>
            onUpdateRecord((prev) => ({
              ...prev,
              phonePe: { ...prev.phonePe, todayUpiSales },
            }))
          }
          onUpdateTodayCard={(todayCardSales) =>
            onUpdateRecord((prev) => ({
              ...prev,
              pineLabs: { ...prev.pineLabs, todayCardSales },
            }))
          }
          onClearReconciliation={() =>
            onUpdateRecord((prev) => ({
              ...prev,
              cashSales: 0,
              ufillEntries: [],
              otherReceipts: [],
              phonePe: {
                ...prev.phonePe,
                yesterdayUpiSales: 0,
                yesterdayUpiReceived: 0,
                todayUpiSales: 0,
                todayUpiReceived: 0,
                charges: 0,
              },
              pineLabs: {
                ...prev.pineLabs,
                yesterdayCardSales: 0,
                yesterdayCardReceived: 0,
                todayCardSales: 0,
                todayCardReceived: 0,
                charges: 0,
              },
            }))
          }
        />
      )}

      {/* Working Back & Next Arrow Footer Bar (Validates, Saves to SQLite & Advances Step) */}
      <div className="no-print bg-white rounded-2xl border border-slate-200 px-4 sm:px-5 py-3.5 shadow-2xs flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          disabled={!prevStepTab || isSaving}
          onClick={handleBackArrow}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs sm:text-sm font-bold transition disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
        >
          <ArrowLeft className="w-4 h-4" />
          Back
        </button>

        <div className="text-xs font-semibold text-slate-500">
          {tab === 'all'
            ? `All Daily Entry Sections · ${record.date}`
            : `Step ${currentStepIdx + 1} of ${STEP_ORDER.length}: ${
                tabs.find((t) => t.id === tab)?.label ?? ''
              }`}
        </div>

        <button
          type="button"
          disabled={isSaving}
          onClick={handleNextArrow}
          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs sm:text-sm font-bold shadow-sm transition cursor-pointer disabled:opacity-60"
        >
          {isSaving ? (
            'Saving...'
          ) : nextStepTab ? (
            <>
              Save &amp; Next ({tabs.find((t) => t.id === nextStepTab)?.label})
              <ArrowRight className="w-4 h-4" />
            </>
          ) : (
            <>
              <CheckCircle2 className="w-4 h-4" />
              Save &amp; View Closing Report
              <ArrowRight className="w-4 h-4" />
            </>
          )}
        </button>
      </div>
    </div>
  );
};
