import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Archive,
  ArchiveRestore,
  ArrowLeft,
  Banknote,
  Calendar,
  CheckCircle2,
  CreditCard,
  Edit3,
  FileSpreadsheet,
  FileText,
  Fuel,
  History,
  Info,
  MessageCircle,
  Phone,
  Plus,
  Printer,
  RefreshCw,
  Search,
  Trash2,
  Truck,
  Wallet,
  X,
} from 'lucide-react';
import type {
  BunkSettings,
  TransportLedgerEntry,
  TransportLedgerResponse,
  TransportPaymentRecord,
  TransportSummaryRow,
} from '@shared/types';
import { api } from '@/lib/api';
import { formatDateDisplay, formatINR, formatLitres, formatNum, getTodayDate } from '@/lib/format';
import {
  exportTransportDailyExcel,
  exportTransportLedgerExcel,
  exportTransportLedgerPDF,
  exportTransportPaymentsExcel,
  exportTransportPaymentsPDF,
  exportTransportsSummaryExcel,
  exportTransportsSummaryPDF,
  formatYolaShortDate,
  shareTransportDailyExcelViaWhatsApp,
} from '@/lib/exports';

interface TransportCreditLedgerPageProps {
  date: string;
  settings: BunkSettings;
  onToast: (msg: string, tone?: 'success' | 'error') => void;
}

type MainTab = 'transports' | 'payments';
type PeriodMode = 'all' | 'month' | 'daily' | 'range';

const PAYMENT_MODE_PRESETS = ['HDFC', 'Cash', 'UPI', 'Bank', 'SBI', 'NEFT', 'Adjustment'];

export const TransportCreditLedgerPage: React.FC<TransportCreditLedgerPageProps> = ({
  date,
  settings,
  onToast,
}) => {
  const initialDate = date || getTodayDate();
  const [activeTab, setActiveTab] = useState<MainTab>('transports');

  // All-transports state
  const [transports, setTransports] = useState<TransportSummaryRow[]>([]);
  const [summaryTotals, setSummaryTotals] = useState({
    totalCredit: 0,
    totalReceived: 0,
    totalOutstanding: 0,
  });
  const [loadingList, setLoadingList] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [balanceFilter, setBalanceFilter] = useState<'all' | 'outstanding' | 'settled' | 'archived'>('all');
  const [summaryPeriodMode, setSummaryPeriodMode] = useState<'all' | 'month' | 'range'>('all');
  const [summaryMonth, setSummaryMonth] = useState(initialDate.slice(0, 7));
  const [summaryFrom, setSummaryFrom] = useState(`${initialDate.slice(0, 7)}-01`);
  const [summaryTo, setSummaryTo] = useState(initialDate);

  // Selected individual transport ledger
  const [selectedTransportId, setSelectedTransportId] = useState<string | null>(null);
  const [ledger, setLedger] = useState<TransportLedgerResponse | null>(null);
  const [loadingLedger, setLoadingLedger] = useState(false);
  const [ledgerPeriodMode, setLedgerPeriodMode] = useState<PeriodMode>('month');
  const [ledgerDay, setLedgerDay] = useState(initialDate);
  const [ledgerMonth, setLedgerMonth] = useState(initialDate.slice(0, 7));
  const [ledgerFrom, setLedgerFrom] = useState(`${initialDate.slice(0, 7)}-01`);
  const [ledgerTo, setLedgerTo] = useState(initialDate);
  const [ledgerSearch, setLedgerSearch] = useState('');

  // Inline manual Fuel Bill entry inside individual transport ledger
  const [editingBillId, setEditingBillId] = useState<string | null>(null);
  const [billDate, setBillDate] = useState(initialDate);
  const [billNumber, setBillNumber] = useState('');
  const [billVehicle, setBillVehicle] = useState('');
  const [billLitres, setBillLitres] = useState('');
  const [billRate, setBillRate] = useState('99.9');
  const [billDirectAmt, setBillDirectAmt] = useState('');
  const [billRemarks, setBillRemarks] = useState('');
  const [savingBill, setSavingBill] = useState(false);

  // Daily Excel & WhatsApp share notice inside transport ledger
  const [exportingDaily, setExportingDaily] = useState(false);
  const [whatsappNotice, setWhatsappNotice] = useState<{
    fileName: string;
    whatsappUrl?: string;
    day: string;
    transportName: string;
  } | null>(null);

  // Payment history tab state
  const [payments, setPayments] = useState<TransportPaymentRecord[]>([]);
  const [loadingPayments, setLoadingPayments] = useState(false);
  const [payFilterTransportId, setPayFilterTransportId] = useState('');
  const [payFilterMode, setPayFilterMode] = useState('ALL');
  const [payFilterFrom, setPayFilterFrom] = useState('');
  const [payFilterTo, setPayFilterTo] = useState('');
  const [paySearch, setPaySearch] = useState('');

  // Add / Edit Transport Modal state
  const [transportModalOpen, setTransportModalOpen] = useState(false);
  const [editingTransport, setEditingTransport] = useState<TransportSummaryRow | null>(null);
  const [tName, setTName] = useState('');
  const [tContact, setTContact] = useState('');
  const [tPhone, setTPhone] = useState('');
  const [tWhatsapp, setTWhatsapp] = useState('');
  const [tVehicles, setTVehicles] = useState('');
  const [tAddress, setTAddress] = useState('');
  const [tOpening, setTOpening] = useState('');
  const [tDefaultRate, setTDefaultRate] = useState('99.9');
  const [tActive, setTActive] = useState(true);
  const [savingTransport, setSavingTransport] = useState(false);

  // Receive Payment Modal state
  const [paymentModalOpen, setPaymentModalOpen] = useState(false);
  const [payTargetTransport, setPayTargetTransport] = useState<{
    id: string;
    name: string;
    outstandingBalance: number;
  } | null>(null);
  const [payDate, setPayDate] = useState(initialDate);
  const [payAmount, setPayAmount] = useState('');
  const [payMode, setPayMode] = useState('HDFC');
  const [payRef, setPayRef] = useState('');
  const [payRemarks, setPayRemarks] = useState('');
  const [savingPayment, setSavingPayment] = useState(false);

  // Delete / Archive Transport Confirmation Modal state
  const [deleteTarget, setDeleteTarget] = useState<{
    transport: TransportSummaryRow;
    allTimeBillCount: number;
    allTimePaymentCount: number;
    checkingHistory: boolean;
  } | null>(null);
  const [deletingTransport, setDeletingTransport] = useState(false);

  const loadTransports = useCallback(() => {
    setLoadingList(true);
    const params =
      summaryPeriodMode === 'month'
        ? { month: summaryMonth }
        : summaryPeriodMode === 'range'
        ? { from: summaryFrom, to: summaryTo }
        : undefined;
    api
      .listTransports(params)
      .then((res) => {
        setTransports(res.transports);
        setSummaryTotals(res.totals);
      })
      .catch(() => onToast('Failed to load transports', 'error'))
      .finally(() => setLoadingList(false));
  }, [summaryPeriodMode, summaryMonth, summaryFrom, summaryTo, onToast]);

  const loadLedger = useCallback(
    (transportId: string) => {
      setLoadingLedger(true);
      const params =
        ledgerPeriodMode === 'daily'
          ? { date: ledgerDay }
          : ledgerPeriodMode === 'month'
          ? { month: ledgerMonth }
          : ledgerPeriodMode === 'range'
          ? { from: ledgerFrom, to: ledgerTo }
          : undefined;
      api
        .getTransportLedger(transportId, params)
        .then((res) => {
          setLedger(res);
          setBillRate((prev) =>
            prev === '' || prev === '99.9'
              ? String(res.transport.defaultRate || 99.9)
              : prev
          );
        })
        .catch(() => onToast('Failed to load transport ledger', 'error'))
        .finally(() => setLoadingLedger(false));
    },
    [ledgerPeriodMode, ledgerDay, ledgerMonth, ledgerFrom, ledgerTo, onToast]
  );

  const loadPayments = useCallback(() => {
    setLoadingPayments(true);
    api
      .listTransportPayments({
        transportId: payFilterTransportId || undefined,
        from: payFilterFrom || undefined,
        to: payFilterTo || undefined,
      })
      .then((res) => setPayments(res.payments))
      .catch(() => onToast('Failed to load payment history', 'error'))
      .finally(() => setLoadingPayments(false));
  }, [payFilterTransportId, payFilterFrom, payFilterTo, onToast]);

  useEffect(() => {
    loadTransports();
  }, [loadTransports]);

  useEffect(() => {
    if (selectedTransportId) {
      loadLedger(selectedTransportId);
    }
  }, [selectedTransportId, loadLedger]);

  useEffect(() => {
    if (activeTab === 'payments') {
      loadPayments();
    }
  }, [activeTab, loadPayments]);

  const openTransportDetail = (transportId: string) => {
    setSelectedTransportId(transportId);
    setWhatsappNotice(null);
    setEditingBillId(null);
    const tr = transports.find((t) => t.id === transportId);
    if (tr) {
      setBillRate(String(tr.defaultRate || 99.9));
    }
  };

  const activeTransports = useMemo(() => transports.filter((t) => t.isActive), [transports]);
  const archivedTransports = useMemo(() => transports.filter((t) => !t.isActive), [transports]);

  // Filtered transports (archived transports hidden from active list; accessible under Archived filter)
  const filteredTransports = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return transports.filter((t) => {
      if (balanceFilter === 'archived') {
        if (t.isActive) return false;
      } else {
        if (!t.isActive) return false;
        if (balanceFilter === 'outstanding' && t.outstandingBalance <= 0.01) return false;
        if (balanceFilter === 'settled' && t.outstandingBalance > 0.01) return false;
      }
      if (!q) return true;
      return (
        t.name.toLowerCase().includes(q) ||
        t.contactPerson.toLowerCase().includes(q) ||
        t.phone.toLowerCase().includes(q) ||
        t.vehicleNumbers.toLowerCase().includes(q)
      );
    });
  }, [transports, searchQuery, balanceFilter]);

  const txLedgerEntries = useMemo(() => {
    if (!ledger) return [];
    const nonOpening = ledger.entries.filter((e) => e.type !== 'opening');
    const q = ledgerSearch.trim().toLowerCase();
    if (!q) return nonOpening;
    return nonOpening.filter(
      (e) =>
        e.date.toLowerCase().includes(q) ||
        formatYolaShortDate(e.date).toLowerCase().includes(q) ||
        e.billNumber.toLowerCase().includes(q) ||
        e.vehicleNumber.toLowerCase().includes(q) ||
        e.reference.toLowerCase().includes(q) ||
        e.remarks.toLowerCase().includes(q) ||
        e.paymentMode.toLowerCase().includes(q)
    );
  }, [ledger, ledgerSearch]);

  const ledgerPeriodClosing = useMemo(() => {
    if (!ledger) return 0;
    const nonOpening = ledger.entries.filter((e) => e.type !== 'opening');
    return nonOpening.length > 0
      ? nonOpening[nonOpening.length - 1].runningBalance
      : ledger.broughtForwardBalance;
  }, [ledger]);

  const filteredPayments = useMemo(() => {
    const q = paySearch.trim().toLowerCase();
    return payments.filter((p) => {
      if (payFilterMode !== 'ALL' && p.paymentMode.toLowerCase() !== payFilterMode.toLowerCase()) {
        return false;
      }
      if (!q) return true;
      return (
        p.transportName.toLowerCase().includes(q) ||
        p.referenceNumber.toLowerCase().includes(q) ||
        p.remarks.toLowerCase().includes(q) ||
        p.paymentMode.toLowerCase().includes(q) ||
        p.date.toLowerCase().includes(q)
      );
    });
  }, [payments, payFilterMode, paySearch]);

  const filteredPaymentsTotal = useMemo(
    () => Math.round(filteredPayments.reduce((s, p) => s + p.amount, 0) * 100) / 100,
    [filteredPayments]
  );

  // Inline bill entry live calculation
  const parsedLitres = parseFloat(billLitres) || 0;
  const parsedRate = parseFloat(billRate) || 0;
  const computedBillAmount = useMemo(() => {
    if (parsedLitres > 0 && parsedRate > 0) {
      return Math.round(parsedLitres * parsedRate * 100) / 100;
    }
    return Math.round((parseFloat(billDirectAmt) || 0) * 100) / 100;
  }, [parsedLitres, parsedRate, billDirectAmt]);

  const transportVehiclesList = useMemo(() => {
    if (!ledger?.transport.vehicleNumbers) return [];
    return ledger.transport.vehicleNumbers
      .split(',')
      .map((v) => v.trim())
      .filter(Boolean);
  }, [ledger]);

  const summaryPeriodLabel =
    summaryPeriodMode === 'month'
      ? summaryMonth
      : summaryPeriodMode === 'range'
      ? `${summaryFrom} to ${summaryTo}`
      : 'All Time';

  const ledgerPeriodLabel =
    ledgerPeriodMode === 'daily'
      ? ledgerDay
      : ledgerPeriodMode === 'month'
      ? ledgerMonth
      : ledgerPeriodMode === 'range'
      ? `${ledgerFrom} to ${ledgerTo}`
      : 'All Time';

  const activeDailyExportDate = ledgerPeriodMode === 'daily' ? ledgerDay : billDate || ledgerDay;

  const openAddTransportModal = () => {
    setEditingTransport(null);
    setTName('');
    setTContact('');
    setTPhone('');
    setTWhatsapp('');
    setTVehicles('');
    setTAddress('');
    setTOpening('');
    setTDefaultRate('99.9');
    setTActive(true);
    setTransportModalOpen(true);
  };

  const openEditTransportModal = (t: TransportSummaryRow) => {
    setEditingTransport(t);
    setTName(t.name);
    setTContact(t.contactPerson);
    setTPhone(t.phone);
    setTWhatsapp(t.whatsappPhone || t.phone || '');
    setTVehicles(t.vehicleNumbers);
    setTAddress(t.address);
    setTOpening(t.openingBalance ? String(t.openingBalance) : '');
    setTDefaultRate(String(t.defaultRate || 99.9));
    setTActive(t.isActive);
    setTransportModalOpen(true);
  };

  const handleSaveTransport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!tName.trim()) {
      onToast('Transport name is required', 'error');
      return;
    }
    setSavingTransport(true);
    try {
      const payload = {
        name: tName.trim(),
        contactPerson: tContact.trim(),
        phone: tPhone.trim(),
        whatsappPhone: tWhatsapp.trim() || tPhone.trim(),
        vehicleNumbers: tVehicles.trim(),
        address: tAddress.trim(),
        openingBalance: parseFloat(tOpening) || 0,
        defaultRate: parseFloat(tDefaultRate) || 99.9,
        isActive: tActive,
      };
      if (editingTransport) {
        await api.updateTransport(editingTransport.id, {
          id: editingTransport.id,
          ...payload,
        });
        onToast(`Updated "${payload.name}"`);
      } else {
        await api.createTransport(payload);
        onToast(`Added new transport "${payload.name}"`);
      }
      setTransportModalOpen(false);
      loadTransports();
      if (selectedTransportId) loadLedger(selectedTransportId);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Failed to save transport', 'error');
    } finally {
      setSavingTransport(false);
    }
  };

  const handleSaveManualBill = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedTransportId) return;
    if (computedBillAmount <= 0) {
      onToast('Enter Litres & Rate (or Bill Amount) greater than 0', 'error');
      return;
    }
    setSavingBill(true);
    try {
      if (editingBillId) {
        await api.updateTransportBill(editingBillId, {
          transportId: selectedTransportId,
          date: billDate,
          billNumber: billNumber.trim(),
          vehicleNumber: billVehicle.trim(),
          litres: parsedLitres,
          rate: parsedRate,
          billAmount: computedBillAmount,
          remarks: billRemarks.trim(),
        });
        onToast('Credit bill updated and running balance recalculated');
      } else {
        await api.createTransportBill(selectedTransportId, {
          date: billDate,
          billNumber: billNumber.trim(),
          vehicleNumber: billVehicle.trim(),
          litres: parsedLitres,
          rate: parsedRate,
          billAmount: computedBillAmount,
          remarks: billRemarks.trim(),
        });
        onToast(
          `Added credit bill (${parsedLitres > 0 ? `${formatLitres(parsedLitres)} · ` : ''}${formatINR(computedBillAmount)})`
        );
      }

      setEditingBillId(null);
      setBillNumber('');
      setBillVehicle('');
      setBillLitres('');
      setBillDirectAmt('');
      setBillRemarks('');

      // Sync period view if entry was added for another day/month
      if (ledgerPeriodMode === 'daily' && billDate !== ledgerDay) {
        setLedgerDay(billDate);
      } else if (ledgerPeriodMode === 'month' && billDate.slice(0, 7) !== ledgerMonth) {
        setLedgerMonth(billDate.slice(0, 7));
      } else {
        loadLedger(selectedTransportId);
      }
      loadTransports();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Failed to save credit bill', 'error');
    } finally {
      setSavingBill(false);
    }
  };

  const handleEditBillRow = (entry: TransportLedgerEntry) => {
    setEditingBillId(entry.id);
    setBillDate(entry.date);
    setBillNumber(entry.billNumber);
    setBillVehicle(entry.vehicleNumber);
    setBillLitres(entry.litres > 0 ? String(entry.litres) : '');
    setBillRate(
      entry.rate > 0 ? String(entry.rate) : String(ledger?.transport.defaultRate || 99.9)
    );
    setBillDirectAmt(entry.litres > 0 ? '' : String(entry.billAmount));
    setBillRemarks(entry.remarks);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleDeleteBillRow = async (entry: TransportLedgerEntry) => {
    if (
      !window.confirm(
        `Delete credit bill ${entry.billNumber || entry.vehicleNumber || entry.date} (${formatINR(entry.billAmount)})? Running balance will recalculate automatically.`
      )
    ) {
      return;
    }
    try {
      await api.deleteTransportBill(entry.id);
      onToast('Credit bill deleted');
      loadTransports();
      if (selectedTransportId) loadLedger(selectedTransportId);
    } catch {
      onToast('Failed to delete credit bill', 'error');
    }
  };

  const openReceivePaymentModal = (target?: {
    id: string;
    name: string;
    outstandingBalance: number;
  }) => {
    if (target) {
      setPayTargetTransport(target);
    } else {
      const first =
        transports.find((t) => t.outstandingBalance > 0.01) || transports[0] || null;
      if (!first) {
        onToast('Add a transport first before recording a payment', 'error');
        return;
      }
      setPayTargetTransport({
        id: first.id,
        name: first.name,
        outstandingBalance: first.outstandingBalance,
      });
    }
    setPayDate(selectedTransportId ? activeDailyExportDate : initialDate);
    setPayAmount('');
    setPayMode('HDFC');
    setPayRef('');
    setPayRemarks('');
    setPaymentModalOpen(true);
  };

  const handleSubmitPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!payTargetTransport) return;
    const amt = parseFloat(payAmount);
    if (!Number.isFinite(amt) || amt <= 0) {
      onToast('Enter a valid received amount greater than 0', 'error');
      return;
    }
    setSavingPayment(true);
    try {
      await api.recordTransportPayment(payTargetTransport.id, {
        date: payDate,
        amount: Math.round(amt * 100) / 100,
        paymentMode: payMode.trim() || 'Cash',
        referenceNumber: payRef.trim(),
        remarks: payRemarks.trim(),
      });
      onToast(`Recorded ${formatINR(amt)} (${payMode}) payment from ${payTargetTransport.name}`);
      setPaymentModalOpen(false);
      loadTransports();
      if (selectedTransportId) loadLedger(selectedTransportId);
      if (activeTab === 'payments') loadPayments();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Failed to save payment', 'error');
    } finally {
      setSavingPayment(false);
    }
  };

  const handleDeletePayment = async (paymentId: string) => {
    if (
      !window.confirm(
        'Delete this payment entry? The transport outstanding balance will be recalculated automatically.'
      )
    ) {
      return;
    }
    try {
      await api.deleteTransportPayment(paymentId);
      onToast('Payment entry deleted');
      loadTransports();
      if (selectedTransportId) loadLedger(selectedTransportId);
      if (activeTab === 'payments') loadPayments();
    } catch {
      onToast('Failed to delete payment entry', 'error');
    }
  };

  const openDeleteTransportDialog = async (t: TransportSummaryRow) => {
    // Immediately open confirmation dialog; verify full all-time history when period filter is active
    const needsAllTimeCheck = summaryPeriodMode !== 'all';
    setDeleteTarget({
      transport: t,
      allTimeBillCount: t.billCount,
      allTimePaymentCount: t.paymentCount,
      checkingHistory: needsAllTimeCheck,
    });

    if (needsAllTimeCheck) {
      try {
        const fullLedger = await api.getTransportLedger(t.id);
        const bills = fullLedger.entries.filter((e) => e.type === 'credit').length;
        const pays = fullLedger.entries.filter((e) => e.type === 'payment').length;
        setDeleteTarget((prev) =>
          prev && prev.transport.id === t.id
            ? {
                ...prev,
                allTimeBillCount: bills,
                allTimePaymentCount: pays,
                checkingHistory: false,
              }
            : prev
        );
      } catch {
        setDeleteTarget((prev) => (prev ? { ...prev, checkingHistory: false } : prev));
      }
    }
  };

  const handleConfirmDeleteTransport = async () => {
    if (!deleteTarget) return;
    setDeletingTransport(true);
    try {
      await api.deleteTransport(deleteTarget.transport.id);
      onToast(`Deleted transport "${deleteTarget.transport.name}"`);
      setDeleteTarget(null);
      loadTransports();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Failed to delete transport', 'error');
      // Refresh all-time history counts in case server reported HAS_TRANSACTIONS
      try {
        const fullLedger = await api.getTransportLedger(deleteTarget.transport.id);
        const bills = fullLedger.entries.filter((e) => e.type === 'credit').length;
        const pays = fullLedger.entries.filter((e) => e.type === 'payment').length;
        setDeleteTarget((prev) =>
          prev ? { ...prev, allTimeBillCount: bills, allTimePaymentCount: pays } : null
        );
      } catch {
        // ignore
      }
    } finally {
      setDeletingTransport(false);
    }
  };

  const handleArchiveTransport = async (transport: TransportSummaryRow, archived: boolean) => {
    setDeletingTransport(true);
    try {
      await api.archiveTransport(transport.id, archived);
      onToast(
        archived
          ? `Archived "${transport.name}" — removed from active list while preserving full ledger history`
          : `Restored "${transport.name}" to active transports`
      );
      setDeleteTarget(null);
      loadTransports();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Failed to update archive status', 'error');
    } finally {
      setDeletingTransport(false);
    }
  };

  const handleExportTransportDailyExcel = async () => {
    if (!selectedTransportId) return;
    setExportingDaily(true);
    try {
      const dailyLedger = await api.getTransportLedger(selectedTransportId, {
        date: activeDailyExportDate,
      });
      const fileName = exportTransportDailyExcel(dailyLedger, activeDailyExportDate);
      onToast(`Downloaded ${fileName}`);
    } catch {
      onToast('Failed to export Daily Excel', 'error');
    } finally {
      setExportingDaily(false);
    }
  };

  const handleSendTransportDailyWhatsApp = async () => {
    if (!selectedTransportId) return;
    setExportingDaily(true);
    try {
      const dailyLedger = await api.getTransportLedger(selectedTransportId, {
        date: activeDailyExportDate,
      });
      const result = await shareTransportDailyExcelViaWhatsApp(
        dailyLedger,
        activeDailyExportDate
      );
      if (result.status === 'shared') {
        onToast(`Shared ${result.fileName} via system share sheet`);
        setWhatsappNotice(null);
      } else if (result.status === 'cancelled') {
        onToast('WhatsApp share cancelled', 'error');
      } else {
        setWhatsappNotice({
          fileName: result.fileName,
          whatsappUrl: result.whatsappUrl,
          day: activeDailyExportDate,
          transportName: dailyLedger.transport.name,
        });
        onToast(
          `Excel downloaded (${result.fileName}). Attach it in the opened WhatsApp window to send.`
        );
      }
    } catch {
      onToast('Failed to prepare Daily Excel for WhatsApp', 'error');
    } finally {
      setExportingDaily(false);
    }
  };

  const pendingTransports = useMemo(
    () =>
      activeTransports
        .filter((t) => t.outstandingBalance > 0.01)
        .sort((a, b) => b.outstandingBalance - a.outstandingBalance),
    [activeTransports]
  );
  const pendingTransportsCount = pendingTransports.length;

  return (
    <div className="space-y-6">
      {/* Top Hero Header */}
      <div className="no-print bg-[#0B192C] text-white rounded-2xl p-5 sm:p-6 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-emerald-500/20 border border-emerald-400/30 flex items-center justify-center">
              <Truck className="w-6 h-6 text-emerald-400" />
            </div>
            <div>
              <div className="text-[11px] font-bold uppercase tracking-widest text-emerald-400">
                {settings.bunkName} · Transport-wise Credit Accounts
              </div>
              <h1 className="text-xl sm:text-2xl font-extrabold tracking-tight">Credit Ledger</h1>
              <p className="text-xs text-slate-300 mt-0.5">
                All transport accounts (including Yola Logistics) · Auto-synced from Daily Accounts
                · Excel A–H daily &amp; monthly statements
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {selectedTransportId && ledger ? (
              <button
                type="button"
                onClick={() => {
                  setSelectedTransportId(null);
                  setLedger(null);
                  setWhatsappNotice(null);
                }}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs font-bold cursor-pointer"
              >
                <ArrowLeft className="w-4 h-4" />
                Back to All Transports
              </button>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => openReceivePaymentModal()}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold shadow-sm cursor-pointer"
                >
                  <Banknote className="w-4 h-4" />
                  Receive Payment
                </button>
                <button
                  type="button"
                  onClick={openAddTransportModal}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-white/12 hover:bg-white/20 text-white text-xs font-bold border border-white/15 cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  Add New Transport
                </button>
              </>
            )}
          </div>
        </div>

        {/* 4 Overall Summary KPIs */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mt-5">
          <div className="rounded-xl bg-white/8 border border-white/10 p-3.5">
            <div className="text-[11px] font-semibold text-slate-300 uppercase">Total Credit</div>
            <div className="text-xl sm:text-2xl font-extrabold font-mono-num text-white mt-1">
              {formatINR(summaryTotals.totalCredit)}
            </div>
            <div className="text-[11px] text-slate-400 mt-0.5">
              Opening + all transport credit bills
            </div>
          </div>

          <div className="rounded-xl bg-white/8 border border-white/10 p-3.5">
            <div className="text-[11px] font-semibold text-emerald-300 uppercase">
              Total Received
            </div>
            <div className="text-xl sm:text-2xl font-extrabold font-mono-num text-emerald-400 mt-1">
              {formatINR(summaryTotals.totalReceived)}
            </div>
            <div className="text-[11px] text-slate-400 mt-0.5">Cumulative payments received</div>
          </div>

          <div className="rounded-xl bg-white/8 border border-white/10 p-3.5">
            <div className="text-[11px] font-semibold text-amber-300 uppercase">Total Pending</div>
            <div className="text-xl sm:text-2xl font-extrabold font-mono-num text-amber-300 mt-1">
              {formatINR(summaryTotals.totalOutstanding)}
            </div>
            <div className="text-[11px] text-slate-400 mt-0.5">Total Credit − Total Received</div>
          </div>

          <div className="rounded-xl bg-white/8 border border-white/10 p-3.5">
            <div className="text-[11px] font-semibold text-sky-300 uppercase">
              Pending Transports
            </div>
            <div className="text-xl sm:text-2xl font-extrabold font-mono-num text-white mt-1">
              {pendingTransportsCount} / {activeTransports.length}
            </div>
            <div className="text-[11px] text-slate-400 mt-0.5">
              {activeTransports.length - pendingTransportsCount} settled
              {archivedTransports.length > 0 ? ` · ${archivedTransports.length} archived` : ''}
            </div>
          </div>
        </div>
      </div>

      {/* INDIVIDUAL TRANSPORT LEDGER DETAIL VIEW (Exact Excel A–H Format for Yola Logistics & All Transports) */}
      {selectedTransportId ? (
        <div className="print-container space-y-5">
          {loadingLedger || !ledger ? (
            <div className="bg-white rounded-2xl border border-slate-200 p-12 text-center text-sm text-slate-400">
              Loading transport ledger...
            </div>
          ) : (
            <>
              {/* Honest WhatsApp Download & Attach Notice */}
              {whatsappNotice && (
                <div className="no-print rounded-2xl border border-emerald-300 bg-emerald-50 p-4 flex flex-wrap items-start justify-between gap-3">
                  <div className="flex items-start gap-2.5 text-xs text-emerald-950">
                    <Info className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
                    <div className="space-y-1">
                      <div className="font-extrabold">
                        Excel Downloaded &amp; WhatsApp Web Opened — Ready to Attach &amp; Send
                      </div>
                      <p className="text-emerald-900">
                        Your daily Excel statement{' '}
                        <strong className="font-mono">{whatsappNotice.fileName}</strong> for{' '}
                        <strong>{whatsappNotice.transportName}</strong> (
                        {formatDateDisplay(whatsappNotice.day)}) has been downloaded and WhatsApp
                        Web was opened with the summary message. Please attach the downloaded Excel
                        file in WhatsApp and press <strong>Send</strong>.
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    {whatsappNotice.whatsappUrl && (
                      <a
                        href={whatsappNotice.whatsappUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#25D366] text-slate-950 text-xs font-extrabold"
                      >
                        <MessageCircle className="w-3.5 h-3.5" /> Open WhatsApp Web
                      </a>
                    )}
                    <button
                      type="button"
                      onClick={() => setWhatsappNotice(null)}
                      className="p-1.5 text-emerald-700 hover:text-emerald-950 cursor-pointer"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              )}

              {/* Transport Header + Daily Excel / WhatsApp / Receive Payment Action Bar */}
              <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-2xs space-y-4">
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedTransportId(null);
                          setLedger(null);
                          setWhatsappNotice(null);
                        }}
                        className="no-print inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold cursor-pointer"
                      >
                        <ArrowLeft className="w-3.5 h-3.5" /> All Transports
                      </button>
                      <span className="text-[11px] font-bold uppercase tracking-wider text-emerald-700">
                        Transport Credit Ledger (Excel A–H Format)
                      </span>
                    </div>
                    <h2 className="text-xl sm:text-2xl font-extrabold text-slate-900">
                      {ledger.transport.name}
                    </h2>
                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-500">
                      {ledger.transport.contactPerson && (
                        <span>Contact: {ledger.transport.contactPerson}</span>
                      )}
                      {(ledger.transport.whatsappPhone || ledger.transport.phone) && (
                        <span className="inline-flex items-center gap-1">
                          <Phone className="w-3.5 h-3.5 text-slate-400" />
                          {ledger.transport.whatsappPhone || ledger.transport.phone}
                        </span>
                      )}
                      <span>Default Rate: ₹{ledger.transport.defaultRate || 99.9}/L</span>
                    </div>
                  </div>

                  {/* Primary Action Buttons */}
                  <div className="no-print flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        openReceivePaymentModal({
                          id: ledger.transport.id,
                          name: ledger.transport.name,
                          outstandingBalance: ledger.outstandingBalance,
                        })
                      }
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-sm cursor-pointer"
                    >
                      <Banknote className="w-4 h-4" />
                      Receive Payment
                    </button>

                    <button
                      type="button"
                      disabled={exportingDaily}
                      onClick={handleExportTransportDailyExcel}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold shadow-sm cursor-pointer disabled:opacity-60"
                    >
                      <FileSpreadsheet className="w-4 h-4" />
                      Export Daily Excel
                    </button>

                    <button
                      type="button"
                      disabled={exportingDaily}
                      onClick={handleSendTransportDailyWhatsApp}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#25D366] hover:bg-[#1fb857] text-slate-950 text-xs font-extrabold shadow-sm cursor-pointer disabled:opacity-60"
                    >
                      <MessageCircle className="w-4 h-4" />
                      WhatsApp Daily Excel
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        const row = transports.find((t) => t.id === ledger.transport.id);
                        if (row) openEditTransportModal(row);
                      }}
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-bold cursor-pointer"
                    >
                      <Edit3 className="w-3.5 h-3.5" /> Edit / Opening
                    </button>

                    <button
                      type="button"
                      onClick={() => window.print()}
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#0B192C] hover:bg-[#132948] text-white text-xs font-bold cursor-pointer"
                    >
                      <Printer className="w-3.5 h-3.5" /> Print
                    </button>

                    <button
                      type="button"
                      onClick={() => exportTransportLedgerPDF(ledger, ledgerPeriodLabel, settings)}
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold cursor-pointer"
                    >
                      <FileText className="w-3.5 h-3.5" /> PDF
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        const fn = exportTransportLedgerExcel(ledger, ledgerPeriodLabel, settings);
                        onToast(`Downloaded ${fn}`);
                      }}
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-900 text-white text-xs font-bold cursor-pointer"
                    >
                      <FileSpreadsheet className="w-3.5 h-3.5" /> Period Excel
                    </button>
                  </div>
                </div>

                {/* 5 KPI Summary Strip */}
                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3 pt-1">
                  <div className="rounded-xl bg-slate-50 border border-slate-200 p-3.5">
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-bold uppercase text-slate-500">
                        Previous Bill
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          const row = transports.find((t) => t.id === ledger.transport.id);
                          if (row) openEditTransportModal(row);
                        }}
                        className="no-print text-[10px] font-bold text-emerald-700 hover:underline cursor-pointer"
                      >
                        Edit
                      </button>
                    </div>
                    <div className="text-lg font-extrabold font-mono-num text-slate-900 mt-1">
                      {formatINR(ledger.broughtForwardBalance)}
                    </div>
                    <div className="text-[10px] text-slate-400 mt-0.5">
                      Opening: {formatINR(ledger.transport.openingBalance, true)}
                    </div>
                  </div>

                  <div className="rounded-xl bg-sky-50/70 border border-sky-200 p-3.5">
                    <div className="text-[11px] font-bold uppercase text-sky-800">
                      Period Litres
                    </div>
                    <div className="text-lg font-extrabold font-mono-num text-slate-900 mt-1">
                      {formatLitres(ledger.periodLitres)}
                    </div>
                    <div className="text-[10px] text-slate-500 mt-0.5">
                      Lifetime: {formatLitres(ledger.totalLitresAllTime)}
                    </div>
                  </div>

                  <div className="rounded-xl bg-slate-50 border border-slate-200 p-3.5">
                    <div className="text-[11px] font-bold uppercase text-slate-500">
                      Period Credit
                    </div>
                    <div className="text-lg font-extrabold font-mono-num text-slate-900 mt-1">
                      {formatINR(ledger.periodCredit)}
                    </div>
                    <div className="text-[10px] text-slate-500 mt-0.5">
                      Lifetime: {formatINR(ledger.totalCreditAllTime, true)}
                    </div>
                  </div>

                  <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-3.5">
                    <div className="text-[11px] font-bold uppercase text-emerald-800">
                      Period Received
                    </div>
                    <div className="text-lg font-extrabold font-mono-num text-emerald-700 mt-1">
                      {formatINR(ledger.periodReceived)}
                    </div>
                    <div className="text-[10px] text-emerald-700/80 mt-0.5">
                      Lifetime: {formatINR(ledger.totalReceivedAllTime, true)}
                    </div>
                  </div>

                  <div
                    className={`rounded-xl border p-3.5 col-span-2 sm:col-span-1 ${
                      ledger.outstandingBalance > 0.01
                        ? 'bg-amber-50 border-amber-200'
                        : 'bg-emerald-50 border-emerald-300'
                    }`}
                  >
                    <div className="text-[11px] font-bold uppercase text-amber-900">
                      Outstanding Bal.
                    </div>
                    <div
                      className={`text-lg font-extrabold font-mono-num mt-1 ${
                        ledger.outstandingBalance > 0.01 ? 'text-rose-700' : 'text-emerald-700'
                      }`}
                    >
                      {formatINR(ledger.outstandingBalance)}
                    </div>
                    <div className="text-[10px] text-slate-600 mt-0.5">
                      Period Closing: {formatINR(ledgerPeriodClosing, true)}
                    </div>
                  </div>
                </div>
              </div>

              {/* Fast Manual / Vehicle Bill Entry Bar inside Transport Ledger */}
              <form
                onSubmit={handleSaveManualBill}
                className="no-print bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 shadow-2xs space-y-3"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-slate-800">
                    <Fuel className="w-4 h-4 text-emerald-600" />
                    {editingBillId
                      ? 'Edit Credit Bill Entry'
                      : `Add Fuel Bill / Manual Entry for ${ledger.transport.name}`}
                  </div>
                  <div className="text-[11px] text-slate-500">
                    Daily Accounts bills sync automatically · Use this form for vehicle-wise bill
                    details or manual adjustments
                  </div>
                </div>

                <datalist id="transport-vehicles-datalist">
                  {transportVehiclesList.map((v) => (
                    <option key={v} value={v} />
                  ))}
                </datalist>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-2.5 items-end">
                  <div className="lg:col-span-2">
                    <label className="block text-[11px] font-bold text-slate-600 mb-1">
                      A · Date *
                    </label>
                    <input
                      type="date"
                      required
                      value={billDate}
                      onChange={(e) => setBillDate(e.target.value)}
                      className="w-full px-2.5 py-2 rounded-xl border border-slate-300 text-xs sm:text-sm font-semibold focus:border-emerald-600 focus:outline-none"
                    />
                  </div>

                  <div className="lg:col-span-2">
                    <label className="block text-[11px] font-bold text-slate-600 mb-1">
                      B · Bill No.
                    </label>
                    <input
                      type="text"
                      value={billNumber}
                      onChange={(e) => setBillNumber(e.target.value)}
                      placeholder="e.g. 3877"
                      className="w-full font-mono-num px-2.5 py-2 rounded-xl border border-slate-300 text-xs sm:text-sm font-semibold focus:border-emerald-600 focus:outline-none"
                    />
                  </div>

                  <div className="lg:col-span-3">
                    <label className="block text-[11px] font-bold text-slate-600 mb-1">
                      C · Vehicle Number
                    </label>
                    <input
                      type="text"
                      list="transport-vehicles-datalist"
                      value={billVehicle}
                      onChange={(e) => setBillVehicle(e.target.value.toUpperCase())}
                      placeholder="e.g. TN 47 BC 6232"
                      className="w-full px-2.5 py-2 rounded-xl border border-slate-300 text-xs sm:text-sm font-bold focus:border-emerald-600 focus:outline-none"
                    />
                  </div>

                  <div className="lg:col-span-1">
                    <label className="block text-[11px] font-bold text-slate-600 mb-1">
                      D · Litres
                    </label>
                    <input
                      type="number"
                      step="0.01"
                      min="0"
                      value={billLitres}
                      onChange={(e) => setBillLitres(e.target.value)}
                      placeholder="0.00"
                      className="w-full font-mono-num font-bold text-right px-2 py-2 rounded-xl border border-slate-300 text-xs sm:text-sm focus:border-emerald-600 focus:outline-none"
                    />
                  </div>

                  <div className="lg:col-span-1">
                    <label className="block text-[11px] font-bold text-slate-600 mb-1">
                      E · Rate
                    </label>
                    <input
                      type="number"
                      step="0.01"
                      min="0"
                      value={billRate}
                      onChange={(e) => setBillRate(e.target.value)}
                      placeholder="99.9"
                      className="w-full font-mono-num font-bold text-right px-2 py-2 rounded-xl border border-slate-300 text-xs sm:text-sm focus:border-emerald-600 focus:outline-none"
                    />
                  </div>

                  <div className="lg:col-span-2">
                    <label className="block text-[11px] font-bold text-emerald-800 mb-1">
                      F · Amount {parsedLitres > 0 ? '(Auto)' : '(₹)'}
                    </label>
                    {parsedLitres > 0 && parsedRate > 0 ? (
                      <div className="px-3 py-2 rounded-xl bg-emerald-50 border border-emerald-200 text-right font-mono-num font-extrabold text-emerald-800 text-sm">
                        {formatINR(computedBillAmount)}
                      </div>
                    ) : (
                      <input
                        type="number"
                        step="0.01"
                        min="0"
                        value={billDirectAmt}
                        onChange={(e) => setBillDirectAmt(e.target.value)}
                        placeholder="0.00"
                        className="w-full font-mono-num font-extrabold text-right px-2.5 py-2 rounded-xl border border-emerald-300 bg-emerald-50/40 text-sm focus:border-emerald-600 focus:outline-none"
                      />
                    )}
                  </div>

                  <div className="lg:col-span-1 flex gap-1">
                    <button
                      type="submit"
                      disabled={savingBill}
                      className="w-full inline-flex items-center justify-center gap-1 px-3 py-2 rounded-xl bg-[#0B192C] hover:bg-[#132948] text-white text-xs font-bold cursor-pointer disabled:opacity-60"
                    >
                      <Plus className="w-4 h-4" />
                      {editingBillId ? 'Save' : 'Add'}
                    </button>
                    {editingBillId && (
                      <button
                        type="button"
                        onClick={() => {
                          setEditingBillId(null);
                          setBillNumber('');
                          setBillVehicle('');
                          setBillLitres('');
                          setBillDirectAmt('');
                          setBillRemarks('');
                        }}
                        className="px-2 py-2 rounded-xl border border-slate-200 text-slate-500 cursor-pointer"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                </div>
              </form>

              {/* Period Filters & Exact Excel A–H Ledger Table */}
              <div className="bg-white rounded-2xl border border-slate-200 shadow-2xs overflow-hidden">
                <div className="no-print p-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <div className="inline-flex rounded-xl bg-slate-100 p-1 text-xs font-bold">
                      {(
                        [
                          { id: 'month', label: 'Monthly' },
                          { id: 'daily', label: 'Daily' },
                          { id: 'range', label: 'Date Range' },
                          { id: 'all', label: 'All Time' },
                        ] as const
                      ).map((m) => (
                        <button
                          key={m.id}
                          type="button"
                          onClick={() => setLedgerPeriodMode(m.id)}
                          className={`px-3 py-1.5 rounded-lg transition cursor-pointer ${
                            ledgerPeriodMode === m.id
                              ? 'bg-[#0B192C] text-white shadow-2xs'
                              : 'text-slate-600 hover:text-slate-900'
                          }`}
                        >
                          {m.label}
                        </button>
                      ))}
                    </div>

                    {ledgerPeriodMode === 'month' && (
                      <input
                        type="month"
                        value={ledgerMonth}
                        onChange={(e) => setLedgerMonth(e.target.value)}
                        className="px-3 py-1.5 rounded-xl border border-slate-200 text-xs font-bold text-slate-800"
                      />
                    )}

                    {ledgerPeriodMode === 'daily' && (
                      <input
                        type="date"
                        value={ledgerDay}
                        onChange={(e) => {
                          setLedgerDay(e.target.value);
                          setBillDate(e.target.value);
                        }}
                        className="px-3 py-1.5 rounded-xl border border-slate-200 text-xs font-bold text-slate-800"
                      />
                    )}

                    {ledgerPeriodMode === 'range' && (
                      <div className="flex items-center gap-1.5 text-xs">
                        <input
                          type="date"
                          value={ledgerFrom}
                          onChange={(e) => setLedgerFrom(e.target.value)}
                          className="px-2.5 py-1.5 rounded-xl border border-slate-200 font-semibold"
                        />
                        <span className="text-slate-400">to</span>
                        <input
                          type="date"
                          value={ledgerTo}
                          onChange={(e) => setLedgerTo(e.target.value)}
                          className="px-2.5 py-1.5 rounded-xl border border-slate-200 font-semibold"
                        />
                      </div>
                    )}

                    <span className="text-[11px] text-slate-500">
                      Daily Excel / WhatsApp date:{' '}
                      <strong className="text-emerald-700">
                        {formatYolaShortDate(activeDailyExportDate)}
                      </strong>
                    </span>
                  </div>

                  <div className="relative w-full sm:w-56">
                    <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={ledgerSearch}
                      onChange={(e) => setLedgerSearch(e.target.value)}
                      placeholder="Search bill, vehicle, mode..."
                      className="w-full pl-8 pr-3 py-1.5 rounded-xl border border-slate-200 text-xs focus:border-emerald-600 focus:outline-none"
                    />
                  </div>
                </div>

                {/* Exact Excel A–H Table */}
                <div className="overflow-x-auto">
                  <table className="w-full text-xs sm:text-sm border-collapse">
                    <thead>
                      <tr className="bg-[#0B192C] text-white text-[11px] uppercase">
                        <th className="py-3 px-3 text-left border-r border-white/10">A · Date</th>
                        <th className="py-3 px-3 text-right border-r border-white/10">
                          B · Bill No.
                        </th>
                        <th className="py-3 px-3 text-left border-r border-white/10">
                          C · Vehicle Number
                        </th>
                        <th className="py-3 px-3 text-right border-r border-white/10">
                          D · Litres
                        </th>
                        <th className="py-3 px-3 text-right border-r border-white/10">E · Rate</th>
                        <th className="py-3 px-3 text-right border-r border-white/10">
                          F · Amount
                        </th>
                        <th className="py-3 px-3 text-right border-r border-white/10">
                          G · Received / Adj.
                        </th>
                        <th className="py-3 px-4 text-right">H · Running Balance</th>
                        <th className="no-print py-3 px-3 text-center w-20">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200/80 font-mono-num">
                      {/* Row 2: PREVIOUS BILL */}
                      <tr className="bg-slate-100/90 font-bold text-slate-900">
                        <td colSpan={2} className="py-2.5 px-3 font-sans font-extrabold tracking-wide">
                          PREVIOUS BILL
                        </td>
                        <td className="py-2.5 px-3 font-sans text-xs text-slate-500">
                          {ledgerPeriodMode === 'all'
                            ? 'Opening Outstanding Balance'
                            : `Brought Forward (${ledgerPeriodLabel})`}
                        </td>
                        <td className="py-2.5 px-3 text-right text-slate-300">—</td>
                        <td className="py-2.5 px-3 text-right text-slate-300">—</td>
                        <td className="py-2.5 px-3 text-right text-slate-300">—</td>
                        <td className="py-2.5 px-3 text-right text-slate-300">—</td>
                        <td className="py-2.5 px-4 text-right text-sm font-extrabold text-slate-900">
                          {formatNum(ledger.broughtForwardBalance, 2)}
                        </td>
                        <td className="no-print py-2.5 px-3 text-center">
                          <button
                            type="button"
                            onClick={() => {
                              const row = transports.find((t) => t.id === ledger.transport.id);
                              if (row) openEditTransportModal(row);
                            }}
                            title="Edit opening balance"
                            className="p-1 text-slate-500 hover:text-emerald-700 cursor-pointer"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </button>
                        </td>
                      </tr>

                      {txLedgerEntries.length === 0 ? (
                        <tr>
                          <td colSpan={9} className="py-10 text-center font-sans text-slate-400">
                            No credit bills or payments recorded for {ledgerPeriodLabel}.
                          </td>
                        </tr>
                      ) : (
                        txLedgerEntries.map((entry) => {
                          const isPay = entry.type === 'payment';
                          const colCLabel = isPay
                            ? entry.paymentMode || entry.vehicleNumber || 'PAYMENT'
                            : entry.vehicleNumber || entry.remarks || 'Credit Bill';

                          return (
                            <tr
                              key={entry.id}
                              className={
                                isPay
                                  ? 'bg-emerald-50/55 hover:bg-emerald-50'
                                  : 'hover:bg-slate-50/80'
                              }
                            >
                              <td
                                className="py-2.5 px-3 text-left font-semibold text-slate-800 whitespace-nowrap"
                                title={formatDateDisplay(entry.date)}
                              >
                                {formatYolaShortDate(entry.date)}
                              </td>
                              <td className="py-2.5 px-3 text-right font-semibold text-slate-700 whitespace-nowrap">
                                {entry.billNumber || ''}
                              </td>
                              <td className="py-2.5 px-3 text-left font-sans font-bold text-slate-900 whitespace-nowrap">
                                <span>{colCLabel}</span>
                                {!isPay && entry.reference && (
                                  <span className="ml-2 px-1.5 py-0.5 rounded bg-sky-100 text-sky-800 text-[10px] font-mono">
                                    {entry.reference}
                                  </span>
                                )}
                                {isPay && entry.reference && (
                                  <span className="ml-2 text-[11px] font-mono font-normal text-slate-500">
                                    Ref: {entry.reference}
                                  </span>
                                )}
                                {entry.remarks &&
                                  entry.remarks !== colCLabel &&
                                  !entry.remarks.startsWith('Daily Accounts (') && (
                                    <span className="ml-2 text-[11px] font-normal text-slate-400">
                                      ({entry.remarks})
                                    </span>
                                  )}
                              </td>
                              <td className="py-2.5 px-3 text-right text-slate-800">
                                {entry.litres > 0 ? formatNum(entry.litres, 2) : ''}
                              </td>
                              <td className="py-2.5 px-3 text-right text-slate-600">
                                {entry.rate > 0 ? entry.rate : ''}
                              </td>
                              <td className="py-2.5 px-3 text-right font-bold text-slate-900">
                                {entry.billAmount > 0 ? formatNum(entry.billAmount, 2) : ''}
                              </td>
                              <td className="py-2.5 px-3 text-right font-extrabold text-emerald-700">
                                {entry.receivedAmount > 0 ? formatNum(entry.receivedAmount, 2) : ''}
                              </td>
                              <td className="py-2.5 px-4 text-right font-extrabold text-slate-900 bg-slate-50/40 whitespace-nowrap">
                                {formatNum(entry.runningBalance, 2)}
                              </td>
                              <td className="no-print py-2.5 px-3 text-center whitespace-nowrap">
                                {isPay ? (
                                  <button
                                    type="button"
                                    onClick={() => handleDeletePayment(entry.id)}
                                    title="Delete payment entry"
                                    className="p-1 text-slate-400 hover:text-rose-600 rounded cursor-pointer"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                ) : (
                                  <div className="inline-flex items-center gap-1">
                                    <button
                                      type="button"
                                      onClick={() => handleEditBillRow(entry)}
                                      title="Edit credit bill details"
                                      className="p-1 text-slate-400 hover:text-emerald-700 rounded cursor-pointer"
                                    >
                                      <Edit3 className="w-3.5 h-3.5" />
                                    </button>
                                    {!entry.reference && (
                                      <button
                                        type="button"
                                        onClick={() => handleDeleteBillRow(entry)}
                                        title="Delete manual credit bill"
                                        className="p-1 text-slate-400 hover:text-rose-600 rounded cursor-pointer"
                                      >
                                        <Trash2 className="w-3.5 h-3.5" />
                                      </button>
                                    )}
                                  </div>
                                )}
                              </td>
                            </tr>
                          );
                        })
                      )}
                    </tbody>
                    <tfoot>
                      <tr className="bg-slate-100 border-t-2 border-slate-300 font-bold text-slate-900 font-mono-num">
                        <td colSpan={3} className="py-3 px-3 font-sans text-xs font-extrabold uppercase">
                          TOTAL ({ledgerPeriodLabel})
                        </td>
                        <td className="py-3 px-3 text-right font-extrabold">
                          {formatNum(ledger.periodLitres, 2)}
                        </td>
                        <td className="py-3 px-3 text-right text-slate-400">—</td>
                        <td className="py-3 px-3 text-right font-extrabold text-slate-900">
                          {formatNum(ledger.periodCredit, 2)}
                        </td>
                        <td className="py-3 px-3 text-right font-extrabold text-emerald-700">
                          {formatNum(ledger.periodReceived, 2)}
                        </td>
                        <td className="py-3 px-4 text-right text-base font-extrabold text-rose-700">
                          {formatNum(ledgerPeriodClosing, 2)}
                        </td>
                        <td className="no-print" />
                      </tr>
                    </tfoot>
                  </table>
                </div>
              </div>
            </>
          )}
        </div>
      ) : (
        /* MAIN CREDIT LEDGER PAGE (All Transports incl. Yola Logistics | Payment History) */
        <div className="space-y-5">
          {/* Transport-wise Pending List Strip */}
          {pendingTransports.length > 0 && (
            <div className="no-print bg-white rounded-2xl border border-amber-200/90 p-4 shadow-2xs space-y-2.5">
              <div className="flex items-center justify-between">
                <div className="text-xs font-extrabold uppercase tracking-wider text-amber-900">
                  Transport-wise Pending List ({pendingTransports.length})
                </div>
                <div className="text-xs font-mono-num font-extrabold text-rose-700">
                  Total Pending: {formatINR(summaryTotals.totalOutstanding)}
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
                {pendingTransports.map((t) => (
                  <div
                    key={t.id}
                    className="rounded-xl border border-amber-200/70 bg-amber-50/40 px-3 py-2 flex items-center justify-between gap-2"
                  >
                    <button
                      type="button"
                      onClick={() => openTransportDetail(t.id)}
                      className="text-left min-w-0 flex-1 cursor-pointer group"
                    >
                      <div className="text-xs font-extrabold text-slate-900 group-hover:text-emerald-700 truncate">
                        {t.name}
                      </div>
                      <div className="text-xs font-mono-num font-extrabold text-rose-700">
                        {formatINR(t.outstandingBalance)}
                      </div>
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        openReceivePaymentModal({
                          id: t.id,
                          name: t.name,
                          outstandingBalance: t.outstandingBalance,
                        })
                      }
                      className="px-2 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold shrink-0 cursor-pointer"
                    >
                      Pay
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Tab Switcher */}
          <div className="no-print flex flex-wrap items-center justify-between gap-3">
            <div className="inline-flex rounded-xl bg-white border border-slate-200 p-1 shadow-2xs">
              <button
                type="button"
                onClick={() => setActiveTab('transports')}
                className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-bold transition cursor-pointer ${
                  activeTab === 'transports'
                    ? 'bg-[#0B192C] text-white shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Truck className="w-3.5 h-3.5" />
                Active Transports ({activeTransports.length})
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('payments')}
                className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-bold transition cursor-pointer ${
                  activeTab === 'payments'
                    ? 'bg-[#0B192C] text-white shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <History className="w-3.5 h-3.5" />
                Payment History
              </button>
            </div>
          </div>

          {/* TAB 1: ALL TRANSPORTS LIST */}
          {activeTab === 'transports' && (
            <div className="print-container bg-white rounded-2xl border border-slate-200 shadow-2xs overflow-hidden">
              <div className="no-print p-4 sm:p-5 border-b border-slate-100 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="relative flex-1 min-w-[220px] max-w-md">
                    <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="Search transport name, phone, vehicle..."
                      className="w-full pl-10 pr-4 py-2 rounded-xl border border-slate-200 text-sm focus:border-emerald-600 focus:outline-none"
                    />
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <div className="inline-flex rounded-xl bg-slate-100 p-1 text-xs font-bold">
                      {(['all', 'outstanding', 'settled', 'archived'] as const).map((f) => (
                        <button
                          key={f}
                          type="button"
                          onClick={() => setBalanceFilter(f)}
                          className={`px-3 py-1.5 rounded-lg cursor-pointer ${
                            balanceFilter === f
                              ? f === 'archived'
                                ? 'bg-amber-600 text-white shadow-2xs'
                                : 'bg-white text-slate-900 shadow-2xs'
                              : 'text-slate-500 hover:text-slate-800'
                          }`}
                        >
                          {f === 'all'
                            ? 'All'
                            : f === 'outstanding'
                            ? 'Outstanding'
                            : f === 'settled'
                            ? 'Settled'
                            : `Archived (${archivedTransports.length})`}
                        </button>
                      ))}
                    </div>

                    <button
                      type="button"
                      onClick={() => loadTransports()}
                      title="Refresh"
                      className="p-2 rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-50 cursor-pointer"
                    >
                      <RefreshCw className="w-4 h-4" />
                    </button>

                    <button
                      type="button"
                      onClick={() => window.print()}
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#0B192C] hover:bg-[#132948] text-white text-xs font-bold cursor-pointer"
                    >
                      <Printer className="w-3.5 h-3.5" /> Print
                    </button>

                    <button
                      type="button"
                      onClick={() =>
                        exportTransportsSummaryPDF(
                          filteredTransports,
                          summaryTotals,
                          summaryPeriodLabel,
                          settings
                        )
                      }
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold cursor-pointer"
                    >
                      <FileText className="w-3.5 h-3.5" /> PDF
                    </button>

                    <button
                      type="button"
                      onClick={() =>
                        exportTransportsSummaryExcel(
                          filteredTransports,
                          summaryTotals,
                          summaryPeriodLabel,
                          settings
                        )
                      }
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer"
                    >
                      <FileSpreadsheet className="w-3.5 h-3.5" /> Excel
                    </button>
                  </div>
                </div>

                {/* Statement Period Filter */}
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <span className="font-bold text-slate-500 flex items-center gap-1">
                    <Calendar className="w-3.5 h-3.5" /> Statement Period:
                  </span>
                  {(['all', 'month', 'range'] as const).map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => setSummaryPeriodMode(m)}
                      className={`px-2.5 py-1 rounded-lg font-bold cursor-pointer ${
                        summaryPeriodMode === m
                          ? 'bg-emerald-600 text-white'
                          : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                      }`}
                    >
                      {m === 'all' ? 'All Time' : m === 'month' ? 'Monthly' : 'Date Range'}
                    </button>
                  ))}
                  {summaryPeriodMode === 'month' && (
                    <input
                      type="month"
                      value={summaryMonth}
                      onChange={(e) => setSummaryMonth(e.target.value)}
                      className="px-2.5 py-1 rounded-lg border border-slate-200 font-bold"
                    />
                  )}
                  {summaryPeriodMode === 'range' && (
                    <div className="flex items-center gap-1.5">
                      <input
                        type="date"
                        value={summaryFrom}
                        onChange={(e) => setSummaryFrom(e.target.value)}
                        className="px-2 py-1 rounded-lg border border-slate-200 font-semibold"
                      />
                      <span>to</span>
                      <input
                        type="date"
                        value={summaryTo}
                        onChange={(e) => setSummaryTo(e.target.value)}
                        className="px-2 py-1 rounded-lg border border-slate-200 font-semibold"
                      />
                    </div>
                  )}
                </div>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-xs sm:text-sm">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200 text-slate-500 text-[11px] uppercase">
                      <th className="py-3 px-4 text-left">Transport Name (Click for Ledger)</th>
                      <th className="py-3 px-3 text-left">Contact &amp; Vehicles</th>
                      <th className="py-3 px-3 text-center">Bills</th>
                      <th className="py-3 px-3 text-right">Total Credit Bill</th>
                      <th className="py-3 px-3 text-right">Total Received</th>
                      <th className="py-3 px-3 text-right">Outstanding Balance</th>
                      <th className="no-print py-3 px-4 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {loadingList ? (
                      <tr>
                        <td colSpan={7} className="py-10 text-center text-slate-400">
                          Loading transports...
                        </td>
                      </tr>
                    ) : filteredTransports.length === 0 ? (
                      <tr>
                        <td colSpan={7} className="py-10 text-center text-slate-400">
                          No transports found matching your search.
                        </td>
                      </tr>
                    ) : (
                      filteredTransports.map((t) => (
                        <tr key={t.id} className="hover:bg-slate-50/80 transition">
                          <td className="py-3.5 px-4">
                            <button
                              type="button"
                              onClick={() => openTransportDetail(t.id)}
                              className="text-left group cursor-pointer"
                            >
                              <div className="font-extrabold text-slate-900 group-hover:text-emerald-700 transition flex items-center gap-1.5">
                                <span>{t.name}</span>
                                {!t.isActive && (
                                  <span className="px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 text-[10px]">
                                    Archived
                                  </span>
                                )}
                              </div>
                              <div className="text-[11px] text-slate-400">
                                {t.lastTransactionDate
                                  ? `Last activity: ${formatDateDisplay(t.lastTransactionDate)}`
                                  : 'Click to open A–H ledger'}
                                {t.paymentCount > 0 ? ` · ${t.paymentCount} payment(s)` : ''}
                              </div>
                            </button>
                          </td>
                          <td className="py-3.5 px-3 text-xs text-slate-600 max-w-xs">
                            <div>{t.contactPerson || '—'}</div>
                            <div className="text-[11px] text-slate-400 truncate" title={t.vehicleNumbers}>
                              {t.whatsappPhone || t.phone || ''}
                              {t.vehicleNumbers ? ` · ${t.vehicleNumbers}` : ''}
                            </div>
                          </td>
                          <td className="py-3.5 px-3 text-center font-mono-num font-bold text-slate-700">
                            {t.billCount}
                          </td>
                          <td className="py-3.5 px-3 text-right font-mono-num font-bold text-slate-900">
                            {formatINR(t.totalCredit)}
                            {t.openingBalance > 0 && (
                              <div className="text-[10px] font-normal text-slate-400">
                                incl. prev {formatINR(t.openingBalance, true)}
                              </div>
                            )}
                          </td>
                          <td className="py-3.5 px-3 text-right font-mono-num font-bold text-emerald-700">
                            {formatINR(t.totalReceived)}
                          </td>
                          <td className="py-3.5 px-3 text-right font-mono-num">
                            {t.outstandingBalance > 0.01 ? (
                              <span className="inline-flex px-2.5 py-1 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 font-extrabold">
                                {formatINR(t.outstandingBalance)}
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-700 font-bold text-xs">
                                <CheckCircle2 className="w-3.5 h-3.5" /> Settled
                              </span>
                            )}
                          </td>
                          <td className="no-print py-3.5 px-4 text-right whitespace-nowrap">
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => openTransportDetail(t.id)}
                                className="px-2.5 py-1.5 rounded-lg bg-[#0B192C] hover:bg-[#132948] text-white text-xs font-bold cursor-pointer"
                              >
                                Ledger
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  openReceivePaymentModal({
                                    id: t.id,
                                    name: t.name,
                                    outstandingBalance: t.outstandingBalance,
                                  })
                                }
                                className="px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer"
                              >
                                + Pay
                              </button>
                              <button
                                type="button"
                                onClick={() => openEditTransportModal(t)}
                                title="Edit transport details"
                                className="p-1.5 rounded-lg border border-slate-200 text-slate-500 hover:text-slate-900 hover:bg-slate-50 cursor-pointer"
                              >
                                <Edit3 className="w-3.5 h-3.5" />
                              </button>
                              {!t.isActive && (
                                <button
                                  type="button"
                                  onClick={() => handleArchiveTransport(t, false)}
                                  title="Restore archived transport"
                                  className="inline-flex items-center gap-1 px-2 py-1.5 rounded-lg border border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100 text-xs font-bold cursor-pointer"
                                >
                                  <ArchiveRestore className="w-3.5 h-3.5" />
                                  Restore
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => openDeleteTransportDialog(t)}
                                title="Delete transport"
                                className="p-1.5 rounded-lg border border-rose-200 bg-rose-50/60 text-rose-600 hover:bg-rose-100 hover:text-rose-700 cursor-pointer"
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
          )}

          {/* TAB 2: PAYMENT HISTORY */}
          {activeTab === 'payments' && (
            <div className="bg-white rounded-2xl border border-slate-200 shadow-2xs overflow-hidden">
              <div className="p-4 sm:p-5 border-b border-slate-100 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h3 className="text-sm font-extrabold text-slate-900">
                      Permanent Payment Received History
                    </h3>
                    <p className="text-xs text-slate-500">
                      Showing {filteredPayments.length} payment(s) · Total Received:{' '}
                      <strong className="font-mono-num text-emerald-700">
                        {formatINR(filteredPaymentsTotal)}
                      </strong>
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        exportTransportPaymentsPDF(
                          filteredPayments,
                          payFilterFrom && payFilterTo
                            ? `${payFilterFrom} to ${payFilterTo}`
                            : 'All Time',
                          settings
                        )
                      }
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold cursor-pointer"
                    >
                      <FileText className="w-3.5 h-3.5" /> PDF
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        exportTransportPaymentsExcel(
                          filteredPayments,
                          payFilterFrom && payFilterTo
                            ? `${payFilterFrom} to ${payFilterTo}`
                            : 'All Time',
                          settings
                        )
                      }
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer"
                    >
                      <FileSpreadsheet className="w-3.5 h-3.5" /> Excel
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5">
                  <select
                    value={payFilterTransportId}
                    onChange={(e) => setPayFilterTransportId(e.target.value)}
                    className="px-3 py-2 rounded-xl border border-slate-200 text-xs font-semibold"
                  >
                    <option value="">All Transports</option>
                    {transports.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.name}
                      </option>
                    ))}
                  </select>

                  <select
                    value={payFilterMode}
                    onChange={(e) => setPayFilterMode(e.target.value)}
                    className="px-3 py-2 rounded-xl border border-slate-200 text-xs font-semibold"
                  >
                    <option value="ALL">All Payment Modes</option>
                    {PAYMENT_MODE_PRESETS.map((m) => (
                      <option key={m} value={m}>
                        {m}
                      </option>
                    ))}
                  </select>

                  <input
                    type="date"
                    value={payFilterFrom}
                    onChange={(e) => setPayFilterFrom(e.target.value)}
                    className="px-3 py-2 rounded-xl border border-slate-200 text-xs font-semibold"
                  />

                  <input
                    type="date"
                    value={payFilterTo}
                    onChange={(e) => setPayFilterTo(e.target.value)}
                    className="px-3 py-2 rounded-xl border border-slate-200 text-xs font-semibold"
                  />

                  <input
                    type="text"
                    value={paySearch}
                    onChange={(e) => setPaySearch(e.target.value)}
                    placeholder="Search mode / ref / remarks..."
                    className="px-3 py-2 rounded-xl border border-slate-200 text-xs"
                  />
                </div>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-xs sm:text-sm">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200 text-slate-500 text-[11px] uppercase">
                      <th className="py-3 px-4 text-left">Date</th>
                      <th className="py-3 px-3 text-left">Transport Name</th>
                      <th className="py-3 px-3 text-center">Mode / Bank</th>
                      <th className="py-3 px-3 text-left">Reference Number</th>
                      <th className="py-3 px-3 text-left">Remarks</th>
                      <th className="py-3 px-4 text-right">Received Amount</th>
                      <th className="py-3 px-3 text-center w-12">Del</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {loadingPayments ? (
                      <tr>
                        <td colSpan={7} className="py-10 text-center text-slate-400">
                          Loading payment history...
                        </td>
                      </tr>
                    ) : filteredPayments.length === 0 ? (
                      <tr>
                        <td colSpan={7} className="py-10 text-center text-slate-400">
                          No payments recorded yet.
                        </td>
                      </tr>
                    ) : (
                      filteredPayments.map((p) => (
                        <tr key={p.id} className="hover:bg-slate-50">
                          <td className="py-3 px-4 font-semibold whitespace-nowrap">
                            {formatDateDisplay(p.date)}
                          </td>
                          <td className="py-3 px-3">
                            <button
                              type="button"
                              onClick={() => openTransportDetail(p.transportId)}
                              className="font-bold text-slate-900 hover:text-emerald-700 cursor-pointer"
                            >
                              {p.transportName}
                            </button>
                          </td>
                          <td className="py-3 px-3 text-center">
                            <span className="inline-flex px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-emerald-100 text-emerald-800">
                              {p.paymentMode}
                            </span>
                          </td>
                          <td className="py-3 px-3 font-mono text-xs text-slate-600">
                            {p.referenceNumber || '—'}
                          </td>
                          <td className="py-3 px-3 text-slate-600">{p.remarks || '—'}</td>
                          <td className="py-3 px-4 text-right font-mono-num font-extrabold text-emerald-700">
                            {formatINR(p.amount)}
                          </td>
                          <td className="py-3 px-3 text-center">
                            <button
                              type="button"
                              onClick={() => handleDeletePayment(p.id)}
                              className="p-1.5 text-slate-400 hover:text-rose-600 rounded-lg cursor-pointer"
                              title="Delete payment entry"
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
          )}
        </div>
      )}

      {/* MODAL 1: ADD / EDIT TRANSPORT (Includes Previous Bill Opening Balance, Default Rate & WhatsApp) */}
      {transportModalOpen && (
        <div className="no-print fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-lg overflow-hidden">
            <div className="px-5 py-4 bg-[#0B192C] text-white flex items-center justify-between">
              <div className="flex items-center gap-2 font-bold">
                <Truck className="w-5 h-5 text-emerald-400" />
                {editingTransport ? 'Edit Transport & Opening Balance' : 'Add New Transport'}
              </div>
              <button
                type="button"
                onClick={() => setTransportModalOpen(false)}
                className="p-1 text-slate-300 hover:text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveTransport} className="p-5 space-y-3.5">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Transport Name *
                </label>
                <input
                  type="text"
                  required
                  value={tName}
                  onChange={(e) => setTName(e.target.value)}
                  placeholder="e.g. Yola Logistics"
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-sm font-semibold focus:border-emerald-600 focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    PREVIOUS BILL / Opening Balance (₹)
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    value={tOpening}
                    onChange={(e) => setTOpening(e.target.value)}
                    placeholder="e.g. 290839.42"
                    className="w-full font-mono-num font-extrabold text-right px-3 py-2 rounded-xl border border-slate-300 text-sm focus:border-emerald-600 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Default Fuel Rate (₹/L)
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    value={tDefaultRate}
                    onChange={(e) => setTDefaultRate(e.target.value)}
                    placeholder="99.9"
                    className="w-full font-mono-num font-bold text-right px-3 py-2 rounded-xl border border-slate-300 text-sm focus:border-emerald-600 focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    WhatsApp Number
                  </label>
                  <input
                    type="text"
                    value={tWhatsapp}
                    onChange={(e) => setTWhatsapp(e.target.value)}
                    placeholder="10-digit or 91XXXXXXXXXX"
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm focus:border-emerald-600 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Phone Number
                  </label>
                  <input
                    type="text"
                    value={tPhone}
                    onChange={(e) => setTPhone(e.target.value)}
                    placeholder="Mobile number"
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm focus:border-emerald-600 focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Contact Person
                  </label>
                  <input
                    type="text"
                    value={tContact}
                    onChange={(e) => setTContact(e.target.value)}
                    placeholder="Owner / Manager name"
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm focus:border-emerald-600 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Address</label>
                  <input
                    type="text"
                    value={tAddress}
                    onChange={(e) => setTAddress(e.target.value)}
                    placeholder="Optional address"
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm focus:border-emerald-600 focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Vehicle Numbers (comma-separated for autocomplete)
                </label>
                <input
                  type="text"
                  value={tVehicles}
                  onChange={(e) => setTVehicles(e.target.value)}
                  placeholder="TN 47 BC 6232, TN 47 BC 9551, ..."
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm focus:border-emerald-600 focus:outline-none"
                />
              </div>

              {editingTransport && (
                <label className="inline-flex items-center gap-2 text-xs font-bold text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={tActive}
                    onChange={(e) => setTActive(e.target.checked)}
                    className="rounded border-slate-300 text-emerald-600"
                  />
                  Active (show in Daily Accounts dropdown)
                </label>
              )}

              <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setTransportModalOpen(false)}
                  className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-bold text-slate-600 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingTransport}
                  className="px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-sm cursor-pointer disabled:opacity-60"
                >
                  {savingTransport
                    ? 'Saving...'
                    : editingTransport
                    ? 'Save Changes'
                    : 'Create Transport'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 2: RECEIVE PAYMENT / ADJUSTMENT */}
      {paymentModalOpen && payTargetTransport && (
        <div className="no-print fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-lg overflow-hidden">
            <div className="px-5 py-4 bg-emerald-700 text-white flex items-center justify-between">
              <div className="flex items-center gap-2 font-bold">
                <Wallet className="w-5 h-5" />
                Receive Payment / Adjustment
              </div>
              <button
                type="button"
                onClick={() => setPaymentModalOpen(false)}
                className="p-1 text-emerald-100 hover:text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSubmitPayment} className="p-5 space-y-4">
              <div className="rounded-xl bg-slate-50 border border-slate-200 p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex-1 min-w-0">
                  <label className="block text-[11px] font-bold uppercase text-slate-500 mb-1">
                    Transport Name
                  </label>
                  <select
                    value={payTargetTransport.id}
                    onChange={(e) => {
                      const found = transports.find((t) => t.id === e.target.value);
                      if (found) {
                        setPayTargetTransport({
                          id: found.id,
                          name: found.name,
                          outstandingBalance: found.outstandingBalance,
                        });
                      }
                    }}
                    className="w-full px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-sm font-extrabold text-slate-900 focus:border-emerald-600 focus:outline-none"
                  >
                    {transports.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="text-right shrink-0">
                  <div className="text-[11px] font-bold uppercase text-slate-500">
                    Current Outstanding
                  </div>
                  <div className="text-lg font-extrabold font-mono-num text-rose-700">
                    {formatINR(payTargetTransport.outstandingBalance)}
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Payment Date *
                  </label>
                  <input
                    type="date"
                    required
                    value={payDate}
                    onChange={(e) => setPayDate(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm font-semibold focus:border-emerald-600 focus:outline-none"
                  />
                </div>
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="text-xs font-bold text-slate-700">
                      Received Amount (₹) *
                    </label>
                    {payTargetTransport.outstandingBalance > 0 && (
                      <button
                        type="button"
                        onClick={() =>
                          setPayAmount(String(payTargetTransport.outstandingBalance))
                        }
                        className="text-[11px] font-bold text-emerald-700 hover:underline cursor-pointer"
                      >
                        Fill Full Due
                      </button>
                    )}
                  </div>
                  <input
                    type="number"
                    step="0.01"
                    min="0.01"
                    required
                    value={payAmount}
                    onChange={(e) => setPayAmount(e.target.value)}
                    placeholder="e.g. 150000"
                    className="w-full font-mono-num font-extrabold text-right px-3 py-2 rounded-xl border-2 border-emerald-400 text-base focus:border-emerald-600 focus:outline-none"
                  />
                </div>
              </div>

              {/* Bank / Payment Mode Selector (supports HDFC, Cash, UPI, Bank, SBI, NEFT, Adjustment, or custom) */}
              <div className="space-y-2">
                <label className="block text-xs font-bold text-slate-700">
                  Payment Mode / Bank (Shown in Column C) *
                </label>
                <div className="flex flex-wrap gap-1.5">
                  {PAYMENT_MODE_PRESETS.map((mode) => (
                    <button
                      key={mode}
                      type="button"
                      onClick={() => setPayMode(mode)}
                      className={`px-3 py-1.5 rounded-lg border text-xs font-bold transition cursor-pointer ${
                        payMode === mode
                          ? 'bg-[#0B192C] text-white border-[#0B192C]'
                          : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                      }`}
                    >
                      {mode}
                    </button>
                  ))}
                </div>
                <input
                  type="text"
                  required
                  value={payMode}
                  onChange={(e) => setPayMode(e.target.value)}
                  placeholder="e.g. HDFC, Cash, UPI, Bank..."
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm font-bold focus:border-emerald-600 focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Reference Number
                  </label>
                  <input
                    type="text"
                    value={payRef}
                    onChange={(e) => setPayRef(e.target.value)}
                    placeholder="UTR / Cheque / Receipt No."
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm focus:border-emerald-600 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Remarks</label>
                  <input
                    type="text"
                    value={payRemarks}
                    onChange={(e) => setPayRemarks(e.target.value)}
                    placeholder="Optional notes"
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm focus:border-emerald-600 focus:outline-none"
                  />
                </div>
              </div>

              <div className="rounded-xl bg-emerald-50 border border-emerald-200 px-3.5 py-2.5 text-[11px] text-emerald-900 flex items-start gap-2">
                <CreditCard className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
                <span>
                  Partial &amp; multiple payments are supported. Original credit bills remain
                  untouched and this payment will <strong>not</strong> affect daily sales totals.
                </span>
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setPaymentModalOpen(false)}
                  className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-bold text-slate-600 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingPayment}
                  className="px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-sm cursor-pointer disabled:opacity-60"
                >
                  {savingPayment ? 'Recording...' : 'Save Payment Entry'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
      {/* MODAL 3: DELETE / ARCHIVE TRANSPORT CONFIRMATION */}
      {deleteTarget && (
        <div className="no-print fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-md overflow-hidden">
            {(() => {
              const hasHistory =
                deleteTarget.allTimeBillCount > 0 || deleteTarget.allTimePaymentCount > 0;
              return (
                <>
                  <div
                    className={`px-5 py-4 text-white flex items-center justify-between ${
                      hasHistory ? 'bg-amber-600' : 'bg-rose-600'
                    }`}
                  >
                    <div className="flex items-center gap-2 font-bold">
                      {hasHistory ? (
                        <AlertTriangle className="w-5 h-5" />
                      ) : (
                        <Trash2 className="w-5 h-5" />
                      )}
                      {hasHistory ? 'Transaction History Protected' : 'Delete Transport'}
                    </div>
                    <button
                      type="button"
                      onClick={() => setDeleteTarget(null)}
                      className="p-1 text-white/80 hover:text-white cursor-pointer"
                    >
                      <X className="w-5 h-5" />
                    </button>
                  </div>

                  <div className="p-5 space-y-4">
                    <div className="rounded-xl bg-slate-50 border border-slate-200 px-3.5 py-2.5">
                      <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                        Transport Account
                      </div>
                      <div className="text-base font-extrabold text-slate-900 mt-0.5">
                        {deleteTarget.transport.name}
                      </div>
                      {deleteTarget.transport.outstandingBalance > 0.01 && (
                        <div className="text-xs font-mono-num font-bold text-rose-700 mt-0.5">
                          Outstanding Balance: {formatINR(deleteTarget.transport.outstandingBalance)}
                        </div>
                      )}
                    </div>

                    {deleteTarget.checkingHistory ? (
                      <div className="text-xs text-slate-500 py-2">
                        Checking ledger transaction history...
                      </div>
                    ) : hasHistory ? (
                      <div className="space-y-3">
                        <div className="rounded-xl bg-amber-50 border border-amber-200 p-3.5 text-xs text-amber-950 space-y-1.5">
                          <div className="font-extrabold flex items-center gap-1.5 text-amber-900">
                            <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
                            Cannot Permanently Delete Transport
                          </div>
                          <p>
                            This transport has{' '}
                            <strong>{deleteTarget.allTimeBillCount} credit bill(s)</strong> and{' '}
                            <strong>{deleteTarget.allTimePaymentCount} payment(s)</strong> in its
                            ledger history. Permanent deletion is blocked to protect your Daily
                            Accounts and financial records.
                          </p>
                        </div>

                        {deleteTarget.transport.isActive ? (
                          <p className="text-xs text-slate-600">
                            Would you like to <strong>Archive Transport</strong> instead? It will
                            be hidden from the active transport list and Daily Accounts dropdown,
                            while its complete ledger history remains permanently accessible under{' '}
                            <strong>Archived</strong>.
                          </p>
                        ) : (
                          <p className="text-xs text-slate-600">
                            This transport is already <strong>Archived</strong>. Its ledger history
                            remains safely preserved and viewable at any time.
                          </p>
                        )}
                      </div>
                    ) : (
                      <div className="space-y-2">
                        <p className="text-sm font-bold text-slate-900">
                          Are you sure you want to delete this transport?
                        </p>
                        <p className="text-xs text-slate-500">
                          This transport has no credit bills or payment history. Deleting it will
                          permanently remove <strong>{deleteTarget.transport.name}</strong> from
                          the Credit Ledger.
                        </p>
                      </div>
                    )}

                    <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
                      <button
                        type="button"
                        disabled={deletingTransport}
                        onClick={() => setDeleteTarget(null)}
                        className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-bold text-slate-600 hover:bg-slate-50 cursor-pointer disabled:opacity-60"
                      >
                        Cancel
                      </button>

                      {!deleteTarget.checkingHistory &&
                        (hasHistory ? (
                          deleteTarget.transport.isActive ? (
                            <button
                              type="button"
                              disabled={deletingTransport}
                              onClick={() => handleArchiveTransport(deleteTarget.transport, true)}
                              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold shadow-sm cursor-pointer disabled:opacity-60"
                            >
                              <Archive className="w-3.5 h-3.5" />
                              {deletingTransport ? 'Archiving...' : 'Archive Transport'}
                            </button>
                          ) : null
                        ) : (
                          <button
                            type="button"
                            disabled={deletingTransport}
                            onClick={handleConfirmDeleteTransport}
                            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold shadow-sm cursor-pointer disabled:opacity-60"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            {deletingTransport ? 'Deleting...' : 'Delete'}
                          </button>
                        ))}
                    </div>
                  </div>
                </>
              );
            })()}
          </div>
        </div>
      )}
    </div>
  );
};
