import express from 'express';
import cookieParser from 'cookie-parser';
import path from 'node:path';
import fs from 'node:fs';
import {
  daysInCalendarMonth,
  getCurrentIstYearMonth,
  getTodayIstDate,
  shiftCalendarDate,
} from '../shared/dates.js';
import {
  createWriteThroughPersistenceMiddleware,
  getPersistenceStatus,
  syncDatabaseToPostgres,
} from './persistence.js';
import {
  clearAllDailyRecords,
  computeMaintenanceSummaryForRange,
  createTransportPayment,
  deleteBankEntry,
  deleteBpclDensityEntry,
  deleteBunkExpense,
  deleteDailyRecord,
  deleteDailyWizardRecord,
  deleteDensityLog,
  deleteDigitalUFillEntry,
  deleteEbBill,
  deleteLoadInvoice,
  deletePhonePeCalc,
  deletePineLabsPosEntry,
  deleteStaffSalaryEntry,
  deleteTankStockHistoryEntry,
  deleteTransportCreditBill,
  deleteTransportPayment,
  deleteTransportSafe,
  deleteYolaEntry,
  getAllDailyRecords,
  getAllTimePendingCredit,
  getBpclDensityMonth,
  getBpclDsrMonth,
  getDailyRecord,
  getDailyReconciliationModulesSnapshot,
  getDailyWizardRecord,
  getDistinctCreditCustomers,
  getDsrByDate,
  getDsrDipStockSnapshotForDate,
  getIntegratedDashboardSnapshot,
  getLoadInvoiceById,
  getLoadInvoiceSummary,
  getMonthlyDigitalUFillSummary,
  getMonthlyPineLabsPosSummary,
  getPhonePeCalcByDate,
  getPineLabsPosStats,
  getPreviousDailyRecord,
  getPreviousPhonePeCalc,
  getSettings,
  getTankStatusByDate,
  getTransportLedger,
  getYolaLedger,
  getYolaSettings,
  INVOICE_UPLOADS_DIR,
  initDatabase,
  listBankEntries,
  listBpclDensityAuditLogs,
  listBpclDensityRange,
  listBpclDsrAuditLogs,
  listBpclDsrEntriesRange,
  listBpclDsrMonthsHistory,
  listBunkExpenses,
  listDailyRecordsInRange,
  listDailyWizardRecords,
  listDensityLogs,
  listDigitalUFillEntries,
  listDsrHistory,
  listEbBills,
  listFuelTanks,
  listLoadInvoices,
  listPhonePeCalcHistory,
  listPineLabsPosEntries,
  listStaffMembers,
  listStaffSalaryEntries,
  listTankStatusHistory,
  listTankStockHistory,
  listTransportCreditBills,
  listTransportPayments,
  listTransportsWithSummary,
  queryAdBlueRows,
  queryAlpEntries,
  queryCreditBills,
  recordTankStockUpdate,
  saveBpclDensityRows,
  saveBpclDsrRows,
  saveDailyRecord,
  saveDailyWizardRecord,
  saveDsrRecord,
  savePhonePeCalc,
  saveSettings,
  saveTankStatus,
  saveYolaSettings,
  setTransportArchived,
  updateCreditBillPayment,
  updateFuelTankDetails,
  upsertBankEntry,
  upsertBunkExpense,
  upsertDensityLog,
  upsertDigitalUFillEntry,
  upsertEbBill,
  upsertLoadInvoice,
  upsertPineLabsPosEntry,
  upsertStaffMember,
  upsertStaffSalaryEntry,
  upsertTransport,
  upsertTransportCreditBill,
  upsertYolaEntry,
} from './db.js';
import {
  authenticateUser,
  AuthedRequest,
  createSession,
  deleteSession,
  ensureDefaultAdmin,
  getUserBySession,
  requireAuth,
  SESSION_COOKIE_NAME,
  updatePassword,
} from './auth.js';
import { seedDemoDataIfEmpty } from './seed.js';
import {
  buildEmptyAdBluePaymentMap,
  buildEmptyAlpPaymentMap,
  calculateAdBlue,
  calculateAlpEntry,
  calculateBankSummary,
  calculateCreditBill,
  calculateDailySummary,
  calculateDailyWizard,
  calculateMonthlyReport,
  calculatePhonePeSettlementCalc,
  createEmptyDailyRecord,
  round2,
} from '../shared/calculations.js';
import type {
  AdBlueReportResponse,
  AlpReportResponse,
  BankEntry,
  BunkExpenseEntry,
  BunkSettings,
  CreditReportResponse,
  CustomerOutstandingSummary,
  DailyAccountRecord,
  DailyWizardRecord,
  DensityEntry,
  DigitalUFillEntry,
  DsrRecord,
  EbBillEntry,
  EbBillStatus,
  LoadInvoiceFuelType,
  PhonePeSettlementCalcEntry,
  PineLabsPosEntry,
  StaffMember,
  StaffSalaryEntry,
  TankStatusRecord,
} from '../shared/types.js';

initDatabase();
ensureDefaultAdmin();
// Do not auto-seed demo/sample daily data on startup; users start with a clean ledger
// (Demo data can still be loaded manually from Settings -> Reset Demo Data if desired.)

const app = express();
const PORT = Number(process.env.PORT) || 3001;

app.use(express.json({ limit: '30mb' }));
app.use(cookieParser());
// Prevent Safari / browser / proxy caching on all /api/* responses so refreshes always read live DB data
app.use('/api', (_req, res, next) => {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
  res.setHeader('Pragma', 'no-cache');
  res.setHeader('Expires', '0');
  next();
});
app.use(createWriteThroughPersistenceMiddleware());

// Persistence & Health Diagnostics
app.get('/api/health/persistence', (_req, res) => {
  res.json(getPersistenceStatus());
});

function isValidDateStr(s: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(s);
}

function resolveDateRange(req: express.Request): { fromDate: string; toDate: string } {
  const month = typeof req.query.month === 'string' ? req.query.month : undefined;
  let fromDate = typeof req.query.from === 'string' ? req.query.from : '';
  let toDate = typeof req.query.to === 'string' ? req.query.to : '';

  if (month && /^\d{4}-\d{2}$/.test(month)) {
    const [y, m] = month.split('-').map(Number);
    const lastDay = daysInCalendarMonth(y, m);
    fromDate = `${month}-01`;
    toDate = `${month}-${String(lastDay).padStart(2, '0')}`;
  }

  if (!isValidDateStr(fromDate) || !isValidDateStr(toDate)) {
    const { year: y, month: m, ym } = getCurrentIstYearMonth();
    const lastDay = daysInCalendarMonth(y, m);
    fromDate = `${ym}-01`;
    toDate = `${ym}-${String(lastDay).padStart(2, '0')}`;
  }
  return { fromDate, toDate };
}

// ---------- Auth Routes ----------
app.post('/api/auth/login', (req, res) => {
  const { username, password } = req.body ?? {};
  if (typeof username !== 'string' || typeof password !== 'string') {
    res.status(400).json({ error: 'Username and password are required' });
    return;
  }

  const user = authenticateUser(username, password);
  if (!user) {
    res.status(401).json({ error: 'Invalid username or password' });
    return;
  }

  const token = createSession(user.id);
  res.cookie(SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: false,
    maxAge: 1000 * 60 * 60 * 24 * 14,
    path: '/',
  });

  res.json({ user });
});

app.post('/api/auth/logout', (req, res) => {
  const token = req.cookies?.[SESSION_COOKIE_NAME] as string | undefined;
  if (token) deleteSession(token);
  res.clearCookie(SESSION_COOKIE_NAME, { path: '/' });
  res.json({ ok: true });
});

app.get('/api/auth/me', (req, res) => {
  const token = req.cookies?.[SESSION_COOKIE_NAME] as string | undefined;
  const user = getUserBySession(token);
  if (!user) {
    res.status(401).json({ error: 'Not authenticated' });
    return;
  }
  res.json({ user });
});

app.post('/api/auth/change-password', requireAuth, (req: AuthedRequest, res) => {
  const { currentPassword, newPassword } = req.body ?? {};
  if (typeof currentPassword !== 'string' || typeof newPassword !== 'string') {
    res.status(400).json({ error: 'Current and new passwords are required' });
    return;
  }
  const result = updatePassword(req.user!.id, currentPassword, newPassword);
  if (!result.ok) {
    res.status(400).json({ error: result.error });
    return;
  }
  res.json({ ok: true });
});

// ---------- Settings Routes ----------
app.get('/api/settings', requireAuth, (_req, res) => {
  res.json(getSettings());
});

app.put('/api/settings', requireAuth, (req, res) => {
  const updated = saveSettings(req.body as BunkSettings);
  res.json(updated);
});

// ---------- Daily Accounts Routes ----------
app.get('/api/daily', requireAuth, (req, res) => {
  const from = typeof req.query.from === 'string' ? req.query.from : undefined;
  const to = typeof req.query.to === 'string' ? req.query.to : undefined;
  const limit = Number(req.query.limit) || 60;
  const settings = getSettings();

  const records = listDailyRecordsInRange(from, to, limit);
  const items = records.map((r) => ({
    date: r.date,
    isClosed: r.isClosed,
    updatedAt: r.updatedAt,
    summary: calculateDailySummary(r, settings.adBlueLowStockThreshold),
  }));
  res.json({ items });
});

app.get('/api/daily/:date/reconciliation-modules', requireAuth, (req, res) => {
  const date = String(req.params.date);
  if (!isValidDateStr(date)) {
    res.status(400).json({ error: 'Invalid date format' });
    return;
  }
  res.json(getDailyReconciliationModulesSnapshot(date));
});

app.get('/api/dashboard/integrated/:date', requireAuth, (req, res) => {
  const date = String(req.params.date);
  if (!isValidDateStr(date)) {
    res.status(400).json({ error: 'Invalid date format' });
    return;
  }
  res.json(getIntegratedDashboardSnapshot(date));
});

app.get('/api/daily/:date', requireAuth, (req, res) => {
  const date = String(req.params.date);
  if (!isValidDateStr(date)) {
    res.status(400).json({ error: 'Invalid date format. Expected YYYY-MM-DD' });
    return;
  }

  const existing = getDailyRecord(date);
  const previous = getPreviousDailyRecord(date);
  const settings = getSettings();

  if (existing) {
    res.json({
      exists: true,
      previousDate: previous?.date ?? null,
      record: existing,
      summary: calculateDailySummary(existing, settings.adBlueLowStockThreshold),
    });
    return;
  }

  const fresh = createEmptyDailyRecord(date, settings, previous);
  res.json({
    exists: false,
    previousDate: previous?.date ?? null,
    record: fresh,
    summary: calculateDailySummary(fresh, settings.adBlueLowStockThreshold),
  });
});

app.post('/api/daily/:date/carry-forward', requireAuth, (req, res) => {
  const date = String(req.params.date);
  if (!isValidDateStr(date)) {
    res.status(400).json({ error: 'Invalid date format' });
    return;
  }
  const previous = getPreviousDailyRecord(date);
  const settings = getSettings();
  const template = createEmptyDailyRecord(date, settings, previous);
  res.json({
    previousDate: previous?.date ?? null,
    record: template,
    summary: calculateDailySummary(template, settings.adBlueLowStockThreshold),
  });
});

app.put('/api/daily/:date', requireAuth, (req, res) => {
  const date = String(req.params.date);
  if (!isValidDateStr(date)) {
    res.status(400).json({ error: 'Invalid date format' });
    return;
  }

  const payload = req.body as DailyAccountRecord;
  if (!payload || !Array.isArray(payload.msNozzles) || !Array.isArray(payload.hsdNozzles)) {
    res.status(400).json({ error: 'Invalid daily account payload' });
    return;
  }

  const settings = getSettings();
  const normalized: DailyAccountRecord = {
    ...payload,
    date,
  };

  const saved = saveDailyRecord(normalized);
  res.json({
    exists: true,
    record: saved,
    summary: calculateDailySummary(saved, settings.adBlueLowStockThreshold),
  });
});

app.delete('/api/daily/:date', requireAuth, (req, res) => {
  const date = String(req.params.date);
  if (!isValidDateStr(date)) {
    res.status(400).json({ error: 'Invalid date format' });
    return;
  }
  const deleted = deleteDailyRecord(date);
  res.json({ ok: true, deleted });
});

// ---------- Credit Bill Payment Quick-Update ----------
app.patch('/api/credit-bills/:id/receive', requireAuth, (req, res) => {
  const id = String(req.params.id);
  const amountReceived = Number(req.body?.amountReceived);
  if (!Number.isFinite(amountReceived) || amountReceived < 0) {
    res.status(400).json({ error: 'Valid amountReceived is required' });
    return;
  }
  const updated = updateCreditBillPayment(id, amountReceived);
  if (!updated) {
    res.status(404).json({ error: 'Credit bill not found' });
    return;
  }
  res.json({ bill: calculateCreditBill(updated) });
});

app.get('/api/credit-bills/customers', requireAuth, (_req, res) => {
  res.json({ customers: getDistinctCreditCustomers() });
});

// ---------- Reports & Dashboard Analytics ----------
app.get('/api/reports/dashboard', requireAuth, (req, res) => {
  const todayStr = getTodayIstDate();
  const date =
    typeof req.query.date === 'string' && isValidDateStr(req.query.date)
      ? req.query.date
      : todayStr;

  const settings = getSettings();
  const existing = getDailyRecord(date);
  const previous = getPreviousDailyRecord(date);
  const record = existing ?? createEmptyDailyRecord(date, settings, previous);
  const summary = calculateDailySummary(record, settings.adBlueLowStockThreshold);

  const from14 = shiftCalendarDate(date, -13);
  const recentRecords = listDailyRecordsInRange(from14, date);
  const trend = recentRecords.map((r) =>
    calculateDailySummary(r, settings.adBlueLowStockThreshold)
  );

  const monthStart = `${date.slice(0, 7)}-01`;
  const monthRecords = listDailyRecordsInRange(monthStart, date);
  const mtd = calculateMonthlyReport(
    monthRecords,
    monthStart,
    date,
    settings.adBlueLowStockThreshold
  );

  const allTimePendingCredit = getAllTimePendingCredit();
  const maintenanceSummary = computeMaintenanceSummaryForRange(
    date,
    date,
    settings.includeMaintenanceInDailyClosing !== false
  );

  res.json({
    date,
    exists: Boolean(existing),
    record,
    summary,
    trend,
    mtd,
    allTimePendingCredit,
    maintenanceSummary,
  });
});

app.get('/api/reports/monthly', requireAuth, (req, res) => {
  const { fromDate, toDate } = resolveDateRange(req);
  const settings = getSettings();
  const records = listDailyRecordsInRange(fromDate, toDate);
  const report = calculateMonthlyReport(
    records,
    fromDate,
    toDate,
    settings.adBlueLowStockThreshold
  );
  const maintenanceSummary = computeMaintenanceSummaryForRange(
    fromDate,
    toDate,
    settings.includeMaintenanceInDailyClosing !== false
  );
  res.json({ ...report, maintenanceSummary });
});

// ---------- Credit Bill & Customer Outstanding Reports ----------
app.get('/api/reports/credit', requireAuth, (req, res) => {
  const allTime = req.query.allTime === 'true';
  const { fromDate, toDate } = resolveDateRange(req);
  const rawBills = allTime ? queryCreditBills() : queryCreditBills(fromDate, toDate);
  const bills = rawBills.map(calculateCreditBill);

  const customerMap = new Map<string, CustomerOutstandingSummary>();
  let totalBilled = 0;
  let totalReceived = 0;
  let totalPending = 0;

  for (const b of bills) {
    totalBilled += b.totalBillAmount;
    totalReceived += b.amountReceived;
    totalPending += b.balancePending;

    const key = b.customerName.trim() || 'Unnamed Customer';
    const existing = customerMap.get(key) ?? {
      customerName: key,
      billCount: 0,
      totalBilled: 0,
      totalReceived: 0,
      balancePending: 0,
      lastBillDate: b.date,
      unpaidCount: 0,
      partialCount: 0,
      paidCount: 0,
    };

    existing.billCount += 1;
    existing.totalBilled = round2(existing.totalBilled + b.totalBillAmount);
    existing.totalReceived = round2(existing.totalReceived + b.amountReceived);
    existing.balancePending = round2(existing.balancePending + b.balancePending);
    if (b.date > existing.lastBillDate) existing.lastBillDate = b.date;
    if (b.status === 'Paid') existing.paidCount += 1;
    else if (b.status === 'Partially Paid') existing.partialCount += 1;
    else existing.unpaidCount += 1;

    customerMap.set(key, existing);
  }

  const customers = Array.from(customerMap.values()).sort(
    (a, b) => b.balancePending - a.balancePending || b.totalBilled - a.totalBilled
  );

  const payload: CreditReportResponse = {
    fromDate: allTime ? 'ALL' : fromDate,
    toDate: allTime ? 'ALL' : toDate,
    totalBilled: round2(totalBilled),
    totalReceived: round2(totalReceived),
    totalPending: round2(totalPending),
    allTimePendingCredit: getAllTimePendingCredit(),
    bills,
    customers,
  };

  res.json(payload);
});

// ---------- ALP Reports (Daily & Monthly) ----------
app.get('/api/reports/alp', requireAuth, (req, res) => {
  const { fromDate, toDate } = resolveDateRange(req);
  const raw = queryAlpEntries(fromDate, toDate);
  const entries = raw.map(calculateAlpEntry);

  const byPaymentMode = buildEmptyAlpPaymentMap();
  const dailyMap = new Map<
    string,
    { date: string; count: number; quantity: number; sales: number; received: number; pending: number }
  >();

  let totalQuantity = 0;
  let totalSales = 0;
  let totalReceived = 0;
  let totalPending = 0;

  for (const e of entries) {
    totalQuantity += e.quantity;
    totalSales += e.totalBillAmount;
    totalReceived += e.amountReceived;
    totalPending += e.balancePending;

    const pm = byPaymentMode[e.paymentMode] ?? byPaymentMode.Cash;
    pm.count += 1;
    pm.quantity = round2(pm.quantity + e.quantity);
    pm.amount = round2(pm.amount + e.totalBillAmount);
    pm.received = round2(pm.received + e.amountReceived);

    const day = dailyMap.get(e.date) ?? {
      date: e.date,
      count: 0,
      quantity: 0,
      sales: 0,
      received: 0,
      pending: 0,
    };
    day.count += 1;
    day.quantity = round2(day.quantity + e.quantity);
    day.sales = round2(day.sales + e.totalBillAmount);
    day.received = round2(day.received + e.amountReceived);
    day.pending = round2(day.pending + e.balancePending);
    dailyMap.set(e.date, day);
  }

  const dailyTotals = Array.from(dailyMap.values()).sort((a, b) => a.date.localeCompare(b.date));

  const payload: AlpReportResponse = {
    fromDate,
    toDate,
    totalQuantity: round2(totalQuantity),
    totalSales: round2(totalSales),
    totalReceived: round2(totalReceived),
    totalPending: round2(totalPending),
    byPaymentMode,
    dailyTotals,
    entries,
  };

  res.json(payload);
});

// ---------- AdBlue Reports (Daily, Stock & Monthly) ----------
app.get('/api/reports/adblue', requireAuth, (req, res) => {
  const { fromDate, toDate } = resolveDateRange(req);
  const settings = getSettings();
  const threshold = settings.adBlueLowStockThreshold || 120;

  const raw = queryAdBlueRows(fromDate, toDate);
  const rows = raw.map((r) => calculateAdBlue(r, r.date, threshold));

  const byPaymentMode = buildEmptyAdBluePaymentMap();
  let totalQuantitySold = 0;
  let totalStockReceived = 0;
  let totalSales = 0;

  for (const r of rows) {
    totalQuantitySold += r.quantitySold;
    totalStockReceived += r.stockReceived;
    totalSales += r.totalSalesAmount;

    if (r.quantitySold > 0) {
      const pm = byPaymentMode[r.paymentMode] ?? byPaymentMode.Cash;
      pm.days += 1;
      pm.quantity = round2(pm.quantity + r.quantitySold);
      pm.amount = round2(pm.amount + r.totalSalesAmount);
    }
  }

  const latest = rows[rows.length - 1];
  const latestClosingStock = latest ? latest.closingStock : 0;
  const isCurrentlyLowStock = latest ? latest.isLowStock : false;

  const payload: AdBlueReportResponse = {
    fromDate,
    toDate,
    lowStockThreshold: threshold,
    totalQuantitySold: round2(totalQuantitySold),
    totalStockReceived: round2(totalStockReceived),
    totalSales: round2(totalSales),
    latestClosingStock,
    isCurrentlyLowStock,
    byPaymentMode,
    rows,
  };

  res.json(payload);
});

app.get('/api/settlements/history', requireAuth, (req, res) => {
  const limit = Number(req.query.limit) || 30;
  const settings = getSettings();
  const records = listDailyRecordsInRange(undefined, undefined, limit);
  const rows = records
    .map((r) => {
      const s = calculateDailySummary(r, settings.adBlueLowStockThreshold);
      return {
        date: r.date,
        isClosed: r.isClosed,
        phonePe: {
          yesterdaySales: s.yesterdayUpiSales,
          yesterdayReceived: s.yesterdayUpiReceived,
          yesterdayPending: s.yesterdayUpiPending,
          todaySales: s.todayUpiSales,
          todayReceived: s.todayUpiReceived,
          todayPending: s.todayUpiPending,
          charges: s.upiCharges,
          totalPending: s.totalUpiPending,
          remarks: r.phonePe.remarks,
        },
        pineLabs: {
          yesterdaySales: s.yesterdayCardSales,
          yesterdayReceived: s.yesterdayCardReceived,
          yesterdayPending: s.yesterdayCardPending,
          todaySales: s.todayCardSales,
          todayReceived: s.todayCardReceived,
          todayPending: s.todayCardPending,
          charges: s.cardCharges,
          totalPending: s.totalCardPending,
          remarks: r.pineLabs.remarks,
        },
        ufill: s.totalUfill,
      };
    })
    .sort((a, b) => b.date.localeCompare(a.date));

  res.json({ rows });
});

// ---------- PhonePe Settlement Calculator Routes ----------
app.get('/api/phonepe-calc', requireAuth, (req, res) => {
  const limit = Number(req.query.limit) || 60;
  const rows = listPhonePeCalcHistory(limit).map(calculatePhonePeSettlementCalc);
  res.json({ rows });
});

app.get('/api/phonepe-calc/:date', requireAuth, (req, res) => {
  const date = String(req.params.date);
  if (!isValidDateStr(date)) {
    res.status(400).json({ error: 'Invalid date format. Expected YYYY-MM-DD' });
    return;
  }
  const existing = getPhonePeCalcByDate(date);
  if (existing) {
    res.json({ exists: true, carriedFromDate: null, entry: calculatePhonePeSettlementCalc(existing) });
    return;
  }
  // Auto-carry right-side Pump 1 (upiToday) & Pump 2 (cardToday) from the most recent previous day
  const prev = getPreviousPhonePeCalc(date);
  res.json({
    exists: false,
    carriedFromDate: prev ? prev.date : null,
    entry: calculatePhonePeSettlementCalc({
      date,
      phonePeSettlement: 0,
      upiYesterday: prev ? prev.upiToday : 0,
      cardYesterday: prev ? prev.cardToday : 0,
      upiToday: 0,
      cardToday: 0,
      remarks: '',
    }),
  });
});

app.put('/api/phonepe-calc/:date', requireAuth, (req, res) => {
  const date = String(req.params.date);
  if (!isValidDateStr(date)) {
    res.status(400).json({ error: 'Invalid date format. Expected YYYY-MM-DD' });
    return;
  }
  const body = req.body as Partial<PhonePeSettlementCalcEntry>;
  const saved = savePhonePeCalc({
    date,
    phonePeSettlement: Number(body?.phonePeSettlement) || 0,
    upiYesterday: Number(body?.upiYesterday) || 0,
    cardYesterday: Number(body?.cardYesterday) || 0,
    upiToday: Number(body?.upiToday) || 0,
    cardToday: Number(body?.cardToday) || 0,
    remarks: typeof body?.remarks === 'string' ? body.remarks : '',
  });
  res.json({ exists: true, entry: calculatePhonePeSettlementCalc(saved) });
});

app.delete('/api/phonepe-calc/:date', requireAuth, (req, res) => {
  const date = String(req.params.date);
  if (!isValidDateStr(date)) {
    res.status(400).json({ error: 'Invalid date format' });
    return;
  }
  const deleted = deletePhonePeCalc(date);
  res.json({ ok: true, deleted });
});

// ---------- Bank Entry Routes ----------
app.get('/api/bank-entries', requireAuth, (req, res) => {
  const from = typeof req.query.from === 'string' && isValidDateStr(req.query.from) ? req.query.from : undefined;
  const to = typeof req.query.to === 'string' && isValidDateStr(req.query.to) ? req.query.to : undefined;
  const entries = listBankEntries(from, to);
  res.json({
    entries,
    summary: calculateBankSummary(entries),
  });
});

app.post('/api/bank-entries', requireAuth, (req, res) => {
  const body = req.body as Partial<BankEntry>;
  if (!body?.date || !isValidDateStr(body.date) || !body?.bankName) {
    res.status(400).json({ error: 'Valid date and bankName are required' });
    return;
  }
  const saved = upsertBankEntry({
    id: body.id || '',
    date: body.date,
    bankName: body.bankName,
    entryType: body.entryType || 'Deposit',
    amount: Number(body.amount) || 0,
    referenceNumber: body.referenceNumber || '',
    remarks: body.remarks || '',
  });
  res.json({ entry: saved });
});

app.put('/api/bank-entries/:id', requireAuth, (req, res) => {
  const id = String(req.params.id);
  const body = req.body as Partial<BankEntry>;
  if (!body?.date || !isValidDateStr(body.date) || !body?.bankName) {
    res.status(400).json({ error: 'Valid date and bankName are required' });
    return;
  }
  const saved = upsertBankEntry({
    id,
    date: body.date,
    bankName: body.bankName,
    entryType: body.entryType || 'Deposit',
    amount: Number(body.amount) || 0,
    referenceNumber: body.referenceNumber || '',
    remarks: body.remarks || '',
  });
  res.json({ entry: saved });
});

app.delete('/api/bank-entries/:id', requireAuth, (req, res) => {
  const deleted = deleteBankEntry(String(req.params.id));
  res.json({ ok: true, deleted });
});

// ---------- Digital UFill Entry Routes ----------
app.get('/api/digital-ufill', requireAuth, (req, res) => {
  const from = typeof req.query.from === 'string' && isValidDateStr(req.query.from) ? req.query.from : undefined;
  const to = typeof req.query.to === 'string' && isValidDateStr(req.query.to) ? req.query.to : undefined;
  const entries = listDigitalUFillEntries(from, to);
  const totalAmount = round2(entries.reduce((s, e) => s + e.amount, 0));
  const monthlySummary = getMonthlyDigitalUFillSummary();
  res.json({
    entries,
    totalAmount,
    monthlySummary,
  });
});

app.post('/api/digital-ufill', requireAuth, (req, res) => {
  const body = req.body as Partial<DigitalUFillEntry>;
  if (!body?.date || !isValidDateStr(body.date)) {
    res.status(400).json({ error: 'Valid date is required' });
    return;
  }
  const saved = upsertDigitalUFillEntry({
    id: body.id || '',
    date: body.date,
    amount: Number(body.amount) || 0,
    paymentMode: body.paymentMode || 'UPI',
    referenceNumber: body.referenceNumber || '',
    remarks: body.remarks || '',
  });
  res.json({ entry: saved });
});

app.put('/api/digital-ufill/:id', requireAuth, (req, res) => {
  const id = String(req.params.id);
  const body = req.body as Partial<DigitalUFillEntry>;
  if (!body?.date || !isValidDateStr(body.date)) {
    res.status(400).json({ error: 'Valid date is required' });
    return;
  }
  const saved = upsertDigitalUFillEntry({
    id,
    date: body.date,
    amount: Number(body.amount) || 0,
    paymentMode: body.paymentMode || 'UPI',
    referenceNumber: body.referenceNumber || '',
    remarks: body.remarks || '',
  });
  res.json({ entry: saved });
});

app.delete('/api/digital-ufill/:id', requireAuth, (req, res) => {
  const deleted = deleteDigitalUFillEntry(String(req.params.id));
  res.json({ ok: true, deleted });
});

// ---------- Independent Pine Labs POS Entry Routes ----------
app.get('/api/pine-labs-pos', requireAuth, (req, res) => {
  const from = typeof req.query.from === 'string' && isValidDateStr(req.query.from) ? req.query.from : undefined;
  const to = typeof req.query.to === 'string' && isValidDateStr(req.query.to) ? req.query.to : undefined;
  const refDate =
    typeof req.query.date === 'string' && isValidDateStr(req.query.date)
      ? req.query.date
      : getTodayIstDate();
  const entries = listPineLabsPosEntries(from, to);
  const totalAmount = round2(entries.reduce((s, e) => s + e.amount, 0));
  const monthlySummary = getMonthlyPineLabsPosSummary();
  const stats = getPineLabsPosStats(refDate);
  res.json({
    entries,
    totalAmount,
    monthlySummary,
    stats,
  });
});

app.post('/api/pine-labs-pos', requireAuth, (req, res) => {
  const body = req.body as Partial<PineLabsPosEntry>;
  if (!body?.date || !isValidDateStr(body.date)) {
    res.status(400).json({ error: 'Valid date is required' });
    return;
  }
  const amount = Number(body.amount);
  if (!Number.isFinite(amount) || amount <= 0) {
    res.status(400).json({ error: 'POS Amount must be greater than zero' });
    return;
  }
  try {
    const saved = upsertPineLabsPosEntry({
      id: body.id || '',
      date: body.date,
      amount,
      paymentMode: body.paymentMode || 'Debit Card',
      transactionRef: body.transactionRef || '',
      settlementRef: body.settlementRef || '',
      remarks: body.remarks || '',
    });
    res.json({ entry: saved });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Failed to save POS entry';
    if (msg.startsWith('DUPLICATE_REF:')) {
      res.status(409).json({ error: msg.replace('DUPLICATE_REF:', '') });
      return;
    }
    res.status(400).json({ error: msg });
  }
});

app.put('/api/pine-labs-pos/:id', requireAuth, (req, res) => {
  const id = String(req.params.id);
  const body = req.body as Partial<PineLabsPosEntry>;
  if (!body?.date || !isValidDateStr(body.date)) {
    res.status(400).json({ error: 'Valid date is required' });
    return;
  }
  const amount = Number(body.amount);
  if (!Number.isFinite(amount) || amount <= 0) {
    res.status(400).json({ error: 'POS Amount must be greater than zero' });
    return;
  }
  try {
    const saved = upsertPineLabsPosEntry({
      id,
      date: body.date,
      amount,
      paymentMode: body.paymentMode || 'Debit Card',
      transactionRef: body.transactionRef || '',
      settlementRef: body.settlementRef || '',
      remarks: body.remarks || '',
    });
    res.json({ entry: saved });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Failed to update POS entry';
    if (msg.startsWith('DUPLICATE_REF:')) {
      res.status(409).json({ error: msg.replace('DUPLICATE_REF:', '') });
      return;
    }
    res.status(400).json({ error: msg });
  }
});

app.delete('/api/pine-labs-pos/:id', requireAuth, (req, res) => {
  const deleted = deletePineLabsPosEntry(String(req.params.id));
  res.json({ ok: true, deleted });
});

// ---------- Independent BPCL Daily Stock Register (DSR ENTRY) Routes ----------
app.get('/api/bpcl-dsr/month', requireAuth, (req, res) => {
  const istNow = getCurrentIstYearMonth();
  const year = Math.max(2000, Math.min(2100, Number(req.query.year) || istNow.year));
  const month = Math.max(1, Math.min(12, Number(req.query.month) || istNow.month));
  const product = typeof req.query.product === 'string' && req.query.product.trim()
    ? req.query.product.trim().toUpperCase()
    : 'EBMS';
  res.json(getBpclDsrMonth(year, month, product));
});

app.post('/api/bpcl-dsr/save', requireAuth, (req, res) => {
  try {
    const body = req.body ?? {};
    const product =
      typeof body.product === 'string' && body.product.trim()
        ? body.product.trim().toUpperCase()
        : 'EBMS';
    const rows = Array.isArray(body.rows) ? body.rows : [];
    const userObj = (req as unknown as { user?: { username?: string } }).user;
    const updatedBy = userObj?.username || 'admin';
    const { savedCount } = saveBpclDsrRows(rows, updatedBy, product);

    const istNow = getCurrentIstYearMonth();
    const year = Number(body.year) || istNow.year;
    const month = Number(body.month) || istNow.month;
    const monthData = getBpclDsrMonth(year, month, product);
    res.json({ ok: true, savedCount, monthData });
  } catch (err) {
    res.status(400).json({
      error: err instanceof Error ? err.message : 'Failed to save BPCL DSR entries',
    });
  }
});

app.get('/api/bpcl-dsr/range', requireAuth, (req, res) => {
  const product = typeof req.query.product === 'string' && req.query.product.trim()
    ? req.query.product.trim().toUpperCase()
    : 'EBMS';
  const year = req.query.year ? Number(req.query.year) : undefined;
  const fromDate = typeof req.query.from === 'string' ? req.query.from : undefined;
  const toDate = typeof req.query.to === 'string' ? req.query.to : undefined;
  const rows = listBpclDsrEntriesRange({ product, year, fromDate, toDate });
  const monthsHistory = listBpclDsrMonthsHistory(product);
  res.json({ rows, monthsHistory });
});

app.get('/api/bpcl-dsr/audit', requireAuth, (req, res) => {
  const product = typeof req.query.product === 'string' && req.query.product.trim()
    ? req.query.product.trim().toUpperCase()
    : 'EBMS';
  const monthPrefix = typeof req.query.month === 'string' ? req.query.month : undefined;
  res.json({ auditLogs: listBpclDsrAuditLogs(product, monthPrefix, 150) });
});

// ---------- Independent BPCL 14-Column Density Register Routes ----------
app.get('/api/bpcl-density/month', requireAuth, (req, res) => {
  const istNow = getCurrentIstYearMonth();
  const year = Math.max(2000, Math.min(2100, Number(req.query.year) || istNow.year));
  const month = Math.max(1, Math.min(12, Number(req.query.month) || istNow.month));
  const product = String(req.query.product || 'EBMS').toUpperCase() === 'HSD' ? 'HSD' : 'EBMS';
  const tankNo = typeof req.query.tankNo === 'string' ? req.query.tankNo.trim() : undefined;
  res.json(getBpclDensityMonth(year, month, product, tankNo));
});

app.post('/api/bpcl-density/save', requireAuth, (req, res) => {
  try {
    const body = req.body ?? {};
    const product = String(body.product || 'EBMS').toUpperCase() === 'HSD' ? 'HSD' : 'EBMS';
    const tankNo =
      typeof body.tankNo === 'string' && body.tankNo.trim()
        ? body.tankNo.trim()
        : product === 'HSD'
        ? 'Tank 2'
        : 'Tank 1';
    const rows = Array.isArray(body.rows) ? body.rows : [];
    const userObj = (req as unknown as { user?: { username?: string } }).user;
    const updatedBy = userObj?.username || 'admin';
    const { savedCount } = saveBpclDensityRows(rows, updatedBy, product, tankNo);

    const istNow = getCurrentIstYearMonth();
    const year = Number(body.year) || istNow.year;
    const month = Number(body.month) || istNow.month;
    const monthData = getBpclDensityMonth(year, month, product, tankNo);
    res.json({ ok: true, savedCount, monthData });
  } catch (err) {
    res.status(400).json({
      error: err instanceof Error ? err.message : 'Failed to save BPCL Density entries',
    });
  }
});

app.delete('/api/bpcl-density/:id', requireAuth, (req, res) => {
  const userObj = (req as unknown as { user?: { username?: string } }).user;
  const updatedBy = userObj?.username || 'admin';
  const deleted = deleteBpclDensityEntry(String(req.params.id), updatedBy);
  res.json({ ok: true, deleted });
});

app.get('/api/bpcl-density/range', requireAuth, (req, res) => {
  const productRaw = typeof req.query.product === 'string' ? req.query.product.toUpperCase() : '';
  const product = productRaw === 'EBMS' || productRaw === 'HSD' ? productRaw : undefined;
  const tankNo = typeof req.query.tankNo === 'string' && req.query.tankNo.trim()
    ? req.query.tankNo.trim()
    : undefined;
  const year = req.query.year ? Number(req.query.year) : undefined;
  const fromDate = typeof req.query.from === 'string' ? req.query.from : undefined;
  const toDate = typeof req.query.to === 'string' ? req.query.to : undefined;
  const rows = listBpclDensityRange({ product, tankNo, year, fromDate, toDate });
  res.json({ rows });
});

app.get('/api/bpcl-density/audit', requireAuth, (req, res) => {
  const product = String(req.query.product || 'EBMS').toUpperCase() === 'HSD' ? 'HSD' : 'EBMS';
  const tankNo =
    typeof req.query.tankNo === 'string' && req.query.tankNo.trim()
      ? req.query.tankNo.trim()
      : product === 'HSD'
      ? 'Tank 2'
      : 'Tank 1';
  const monthPrefix = typeof req.query.month === 'string' ? req.query.month : undefined;
  res.json({ auditLogs: listBpclDensityAuditLogs(product, tankNo, monthPrefix, 150) });
});

// ---------- LOAD: Live Fuel Tank Dashboard Routes (Synced to DSR Column 14) ----------
app.get('/api/tanks', requireAuth, (req, res) => {
  const date =
    typeof req.query.date === 'string' && isValidDateStr(req.query.date)
      ? req.query.date
      : getTodayIstDate();
  res.json({
    date,
    tanks: listFuelTanks(date),
    dsrSync: getDsrDipStockSnapshotForDate(date),
  });
});

app.put('/api/tanks/:id', requireAuth, (req, res) => {
  const id = String(req.params.id);
  const updated = updateFuelTankDetails(id, req.body ?? {});
  if (!updated) {
    res.status(404).json({ error: 'Tank not found' });
    return;
  }
  res.json({ tank: updated });
});

app.post('/api/tanks/:id/stock-update', requireAuth, (req, res) => {
  const tankId = String(req.params.id);
  const body = req.body ?? {};
  const date = typeof body.date === 'string' && isValidDateStr(body.date)
    ? body.date
    : getTodayIstDate();

  const result = recordTankStockUpdate({
    tankId,
    date,
    openingStock: Number(body.openingStock) || 0,
    fuelReceived: Number(body.fuelReceived) || 0,
    stockAdjustment: Number(body.stockAdjustment) || 0,
    closingStock: Number(body.closingStock) || 0,
    remarks: typeof body.remarks === 'string' ? body.remarks : '',
  });

  if (!result) {
    res.status(404).json({ error: 'Tank not found' });
    return;
  }
  res.json(result);
});

app.get('/api/tanks/history', requireAuth, (req, res) => {
  const fromDate = typeof req.query.from === 'string' && isValidDateStr(req.query.from) ? req.query.from : undefined;
  const toDate = typeof req.query.to === 'string' && isValidDateStr(req.query.to) ? req.query.to : undefined;
  const tankId = typeof req.query.tankId === 'string' && req.query.tankId ? req.query.tankId : undefined;
  const limit = Number(req.query.limit) || 150;
  res.json({ history: listTankStockHistory({ fromDate, toDate, tankId, limit }) });
});

app.delete('/api/tanks/history/:id', requireAuth, (req, res) => {
  const deleted = deleteTankStockHistoryEntry(String(req.params.id));
  res.json({ ok: true, deleted });
});

// ---------- LOAD: Tank Status, Density & DSR Routes ----------
app.get('/api/load/tank-status', requireAuth, (req, res) => {
  const limit = Number(req.query.limit) || 30;
  res.json({ rows: listTankStatusHistory(limit) });
});

app.get('/api/load/tank-status/:date', requireAuth, (req, res) => {
  const date = String(req.params.date);
  if (!isValidDateStr(date)) {
    res.status(400).json({ error: 'Invalid date format' });
    return;
  }
  res.json(getTankStatusByDate(date));
});

app.put('/api/load/tank-status/:date', requireAuth, (req, res) => {
  const date = String(req.params.date);
  if (!isValidDateStr(date)) {
    res.status(400).json({ error: 'Invalid date format' });
    return;
  }
  const body = req.body as Partial<TankStatusRecord>;
  const saved = saveTankStatus({ date, tanks: Array.isArray(body?.tanks) ? body.tanks : [] });
  res.json({ exists: true, record: saved });
});

app.get('/api/load/density', requireAuth, (req, res) => {
  const from = typeof req.query.from === 'string' && isValidDateStr(req.query.from) ? req.query.from : undefined;
  const to = typeof req.query.to === 'string' && isValidDateStr(req.query.to) ? req.query.to : undefined;
  res.json({ entries: listDensityLogs(from, to) });
});

app.post('/api/load/density', requireAuth, (req, res) => {
  const body = req.body as Partial<DensityEntry>;
  if (!body?.date || !isValidDateStr(body.date)) {
    res.status(400).json({ error: 'Valid date is required' });
    return;
  }
  const saved = upsertDensityLog({
    id: body.id || '',
    date: body.date,
    fuelType: body.fuelType || 'MS',
    checkType: body.checkType || 'Morning Check',
    observedDensity: Number(body.observedDensity) || 0,
    observedTemp: Number(body.observedTemp) || 0,
    densityAt15C: Number(body.densityAt15C) || 0,
    invoiceDensity: Number(body.invoiceDensity) || 0,
    ttNumber: body.ttNumber || '',
    remarks: body.remarks || '',
  });
  res.json({ entry: saved });
});

app.put('/api/load/density/:id', requireAuth, (req, res) => {
  const id = String(req.params.id);
  const body = req.body as Partial<DensityEntry>;
  if (!body?.date || !isValidDateStr(body.date)) {
    res.status(400).json({ error: 'Valid date is required' });
    return;
  }
  const saved = upsertDensityLog({
    id,
    date: body.date,
    fuelType: body.fuelType || 'MS',
    checkType: body.checkType || 'Morning Check',
    observedDensity: Number(body.observedDensity) || 0,
    observedTemp: Number(body.observedTemp) || 0,
    densityAt15C: Number(body.densityAt15C) || 0,
    invoiceDensity: Number(body.invoiceDensity) || 0,
    ttNumber: body.ttNumber || '',
    remarks: body.remarks || '',
  });
  res.json({ entry: saved });
});

app.delete('/api/load/density/:id', requireAuth, (req, res) => {
  const deleted = deleteDensityLog(String(req.params.id));
  res.json({ ok: true, deleted });
});

app.get('/api/load/dsr', requireAuth, (req, res) => {
  const limit = Number(req.query.limit) || 45;
  const settings = getSettings();
  const rows = listDsrHistory(limit).map((r) => {
    const daily = getDailyRecord(r.date);
    const sum = daily ? calculateDailySummary(daily, settings.adBlueLowStockThreshold) : null;
    return {
      ...r,
      msMeterSales: sum?.totalMsLitres ?? 0,
      hsdMeterSales: sum?.totalHsdLitres ?? 0,
    };
  });
  res.json({ rows });
});

app.get('/api/load/dsr/:date', requireAuth, (req, res) => {
  const date = String(req.params.date);
  if (!isValidDateStr(date)) {
    res.status(400).json({ error: 'Invalid date format' });
    return;
  }
  res.json(getDsrByDate(date));
});

app.put('/api/load/dsr/:date', requireAuth, (req, res) => {
  const date = String(req.params.date);
  if (!isValidDateStr(date)) {
    res.status(400).json({ error: 'Invalid date format' });
    return;
  }
  const body = req.body as Partial<DsrRecord>;
  const saved = saveDsrRecord({
    date,
    msOpeningStock: Number(body?.msOpeningStock) || 0,
    msLoadReceived: Number(body?.msLoadReceived) || 0,
    msInvoiceNo: body?.msInvoiceNo || '',
    msTtNumber: body?.msTtNumber || '',
    msTestingLitres: Number(body?.msTestingLitres) || 0,
    msActualDipStock: Number(body?.msActualDipStock) || 0,
    hsdOpeningStock: Number(body?.hsdOpeningStock) || 0,
    hsdLoadReceived: Number(body?.hsdLoadReceived) || 0,
    hsdInvoiceNo: body?.hsdInvoiceNo || '',
    hsdTtNumber: body?.hsdTtNumber || '',
    hsdTestingLitres: Number(body?.hsdTestingLitres) || 0,
    hsdActualDipStock: Number(body?.hsdActualDipStock) || 0,
    remarks: body?.remarks || '',
  });
  res.json({ exists: true, record: saved });
});

// ---------- LOAD: Invoice Upload & File Storage Routes ----------
const ALLOWED_INVOICE_MIMES: Record<string, string> = {
  'application/pdf': '.pdf',
  'image/jpeg': '.jpg',
  'image/jpg': '.jpg',
  'image/png': '.png',
};

function saveBase64InvoiceFile(
  fileDataBase64: string,
  originalName: string,
  mimeType: string
): { storedFileName: string; fileMime: string; fileSize: number; fileName: string } {
  const normalizedMime = mimeType.toLowerCase().trim();
  const extFromMime = ALLOWED_INVOICE_MIMES[normalizedMime];
  const extFromName = path.extname(originalName).toLowerCase();
  const allowedExts = ['.pdf', '.jpg', '.jpeg', '.png'];

  let ext = extFromMime || (allowedExts.includes(extFromName) ? extFromName : '');
  if (!ext) {
    throw new Error('Unsupported file format. Only PDF, JPG, JPEG, and PNG files are allowed.');
  }

  let resolvedMime = normalizedMime;
  if (!ALLOWED_INVOICE_MIMES[resolvedMime]) {
    if (ext === '.pdf') resolvedMime = 'application/pdf';
    else if (ext === '.png') resolvedMime = 'image/png';
    else resolvedMime = 'image/jpeg';
  }

  const cleanBase64 = fileDataBase64.includes(',')
    ? fileDataBase64.slice(fileDataBase64.indexOf(',') + 1)
    : fileDataBase64;

  const buffer = Buffer.from(cleanBase64, 'base64');
  if (buffer.length === 0) {
    throw new Error('Uploaded file is empty');
  }
  if (buffer.length > 20 * 1024 * 1024) {
    throw new Error('File exceeds maximum size of 20 MB');
  }

  const storedFileName = `inv-${Date.now()}-${Math.random().toString(36).slice(2, 8)}${ext}`;
  const fullPath = path.join(INVOICE_UPLOADS_DIR, storedFileName);
  fs.writeFileSync(fullPath, buffer);

  return {
    storedFileName,
    fileMime: resolvedMime,
    fileSize: buffer.length,
    fileName: path.basename(originalName || storedFileName),
  };
}

app.get('/api/load/invoices', requireAuth, (req, res) => {
  const fromDate = typeof req.query.from === 'string' && isValidDateStr(req.query.from) ? req.query.from : undefined;
  const toDate = typeof req.query.to === 'string' && isValidDateStr(req.query.to) ? req.query.to : undefined;
  const fuelType =
    req.query.fuelType === 'MS' || req.query.fuelType === 'HSD' || req.query.fuelType === 'Other'
      ? (req.query.fuelType as LoadInvoiceFuelType)
      : undefined;
  const monthYm =
    typeof req.query.currentMonth === 'string' && /^\d{4}-\d{2}$/.test(req.query.currentMonth)
      ? req.query.currentMonth
      : getCurrentIstYearMonth().ym;

  const entries = listLoadInvoices({ fromDate, toDate, fuelType });
  const summary = getLoadInvoiceSummary(monthYm);
  res.json({ entries, summary });
});

app.post('/api/load/invoices', requireAuth, (req, res) => {
  try {
    const body = req.body ?? {};
    if (!body.invoiceDate || !isValidDateStr(body.invoiceDate) || !body.invoiceNumber?.trim() || !body.supplierName?.trim()) {
      res.status(400).json({ error: 'Invoice Date, Invoice Number, and Supplier Name are required' });
      return;
    }

    let fileMeta = {
      fileName: '',
      storedFileName: '',
      fileMime: '',
      fileSize: 0,
    };

    if (typeof body.fileDataBase64 === 'string' && body.fileDataBase64.length > 0) {
      fileMeta = saveBase64InvoiceFile(
        body.fileDataBase64,
        String(body.fileName || 'invoice'),
        String(body.fileMime || '')
      );
    }

    const saved = upsertLoadInvoice({
      id: '',
      invoiceDate: body.invoiceDate,
      invoiceNumber: body.invoiceNumber,
      supplierName: body.supplierName,
      fuelType: body.fuelType || 'MS',
      quantityLitres: Number(body.quantityLitres) || 0,
      invoiceAmount: Number(body.invoiceAmount) || 0,
      vehicleNumber: body.vehicleNumber || '',
      ...fileMeta,
      remarks: body.remarks || '',
    });

    res.json({ entry: saved });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Invoice upload failed' });
  }
});

app.put('/api/load/invoices/:id', requireAuth, (req, res) => {
  try {
    const id = String(req.params.id);
    const existing = getLoadInvoiceById(id);
    if (!existing) {
      res.status(404).json({ error: 'Invoice not found' });
      return;
    }

    const body = req.body ?? {};
    let fileMeta = {
      fileName: existing.fileName,
      storedFileName: existing.storedFileName,
      fileMime: existing.fileMime,
      fileSize: existing.fileSize,
    };

    if (typeof body.fileDataBase64 === 'string' && body.fileDataBase64.length > 0) {
      const nextMeta = saveBase64InvoiceFile(
        body.fileDataBase64,
        String(body.fileName || 'invoice'),
        String(body.fileMime || '')
      );
      // Clean up replaced old file
      if (existing.storedFileName) {
        const oldPath = path.join(INVOICE_UPLOADS_DIR, path.basename(existing.storedFileName));
        if (fs.existsSync(oldPath)) {
          try {
            fs.unlinkSync(oldPath);
          } catch {
            // ignore
          }
        }
      }
      fileMeta = nextMeta;
    }

    const saved = upsertLoadInvoice({
      id,
      invoiceDate: body.invoiceDate && isValidDateStr(body.invoiceDate) ? body.invoiceDate : existing.invoiceDate,
      invoiceNumber: body.invoiceNumber?.trim() || existing.invoiceNumber,
      supplierName: body.supplierName?.trim() || existing.supplierName,
      fuelType: body.fuelType || existing.fuelType,
      quantityLitres: body.quantityLitres !== undefined ? Number(body.quantityLitres) || 0 : existing.quantityLitres,
      invoiceAmount: body.invoiceAmount !== undefined ? Number(body.invoiceAmount) || 0 : existing.invoiceAmount,
      vehicleNumber: body.vehicleNumber !== undefined ? String(body.vehicleNumber) : existing.vehicleNumber,
      ...fileMeta,
      remarks: body.remarks !== undefined ? String(body.remarks) : existing.remarks,
    });

    res.json({ entry: saved });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to update invoice' });
  }
});

app.get('/api/load/invoices/:id/file', requireAuth, (req, res) => {
  const invoice = getLoadInvoiceById(String(req.params.id));
  if (!invoice || !invoice.storedFileName) {
    res.status(404).json({ error: 'Invoice file not found' });
    return;
  }

  const safeName = path.basename(invoice.storedFileName);
  const fullPath = path.join(INVOICE_UPLOADS_DIR, safeName);
  if (!fs.existsSync(fullPath)) {
    res.status(404).json({ error: 'Stored invoice file missing on disk' });
    return;
  }

  const isDownload = req.query.download === '1' || req.query.download === 'true';
  const downloadName = (invoice.fileName || safeName).replace(/"/g, '');
  res.setHeader('Content-Type', invoice.fileMime || 'application/octet-stream');
  res.setHeader(
    'Content-Disposition',
    `${isDownload ? 'attachment' : 'inline'}; filename="${downloadName}"`
  );
  res.sendFile(fullPath);
});

app.delete('/api/load/invoices/:id', requireAuth, (req, res) => {
  res.json({ ok: true, deleted: deleteLoadInvoice(String(req.params.id)) });
});

// ---------- MAINTENANCE & EXPENSES: Bunk Expenses, Staff Salary & EB Bill Routes ----------
app.get('/api/maintenance/summary', requireAuth, (req, res) => {
  const from = typeof req.query.from === 'string' && isValidDateStr(req.query.from)
    ? req.query.from
    : getTodayIstDate();
  const to = typeof req.query.to === 'string' && isValidDateStr(req.query.to) ? req.query.to : from;
  const settings = getSettings();
  res.json(
    computeMaintenanceSummaryForRange(
      from,
      to,
      settings.includeMaintenanceInDailyClosing !== false
    )
  );
});

app.get('/api/maintenance/bunk-expenses', requireAuth, (req, res) => {
  const from = typeof req.query.from === 'string' && isValidDateStr(req.query.from) ? req.query.from : undefined;
  const to = typeof req.query.to === 'string' && isValidDateStr(req.query.to) ? req.query.to : undefined;
  const entries = listBunkExpenses(from, to);
  res.json({
    entries,
    total: round2(entries.reduce((s, e) => s + e.amount, 0)),
  });
});

app.post('/api/maintenance/bunk-expenses', requireAuth, (req, res) => {
  const body = req.body as Partial<BunkExpenseEntry>;
  if (!body?.date || !isValidDateStr(body.date)) {
    res.status(400).json({ error: 'Valid date is required' });
    return;
  }
  const saved = upsertBunkExpense({
    id: body.id || '',
    date: body.date,
    category: body.category || 'General Bunk Expense',
    description: body.description || '',
    vendorName: body.vendorName || '',
    amount: Number(body.amount) || 0,
    paymentMode: body.paymentMode || 'Cash',
    referenceNumber: body.referenceNumber || '',
    remarks: body.remarks || '',
  });
  res.json({ entry: saved });
});

app.put('/api/maintenance/bunk-expenses/:id', requireAuth, (req, res) => {
  const id = String(req.params.id);
  const body = req.body as Partial<BunkExpenseEntry>;
  if (!body?.date || !isValidDateStr(body.date)) {
    res.status(400).json({ error: 'Valid date is required' });
    return;
  }
  const saved = upsertBunkExpense({
    id,
    date: body.date,
    category: body.category || 'General Bunk Expense',
    description: body.description || '',
    vendorName: body.vendorName || '',
    amount: Number(body.amount) || 0,
    paymentMode: body.paymentMode || 'Cash',
    referenceNumber: body.referenceNumber || '',
    remarks: body.remarks || '',
  });
  res.json({ entry: saved });
});

app.delete('/api/maintenance/bunk-expenses/:id', requireAuth, (req, res) => {
  res.json({ ok: true, deleted: deleteBunkExpense(String(req.params.id)) });
});

// Staff Members
app.get('/api/maintenance/staff', requireAuth, (req, res) => {
  const includeInactive = req.query.activeOnly !== 'true';
  res.json({ staff: listStaffMembers(includeInactive) });
});

app.post('/api/maintenance/staff', requireAuth, (req, res) => {
  const body = req.body as Partial<StaffMember>;
  if (!body?.name?.trim()) {
    res.status(400).json({ error: 'Staff name is required' });
    return;
  }
  const saved = upsertStaffMember({
    id: body.id || '',
    name: body.name,
    role: body.role || 'Pump Attendant',
    phone: body.phone || '',
    baseSalary: Number(body.baseSalary) || 0,
    isActive: body.isActive !== false,
  });
  res.json({ staff: saved });
});

app.put('/api/maintenance/staff/:id', requireAuth, (req, res) => {
  const id = String(req.params.id);
  const body = req.body as Partial<StaffMember>;
  if (!body?.name?.trim()) {
    res.status(400).json({ error: 'Staff name is required' });
    return;
  }
  const saved = upsertStaffMember({
    id,
    name: body.name,
    role: body.role || 'Pump Attendant',
    phone: body.phone || '',
    baseSalary: Number(body.baseSalary) || 0,
    isActive: body.isActive !== false,
  });
  res.json({ staff: saved });
});

// Staff Salary Entries
app.get('/api/maintenance/staff-salary', requireAuth, (req, res) => {
  const fromDate = typeof req.query.from === 'string' && isValidDateStr(req.query.from) ? req.query.from : undefined;
  const toDate = typeof req.query.to === 'string' && isValidDateStr(req.query.to) ? req.query.to : undefined;
  const month = typeof req.query.month === 'string' && /^\d{4}-\d{2}$/.test(req.query.month) ? req.query.month : undefined;
  const entries = listStaffSalaryEntries({ fromDate, toDate, month });
  res.json({ entries });
});

app.post('/api/maintenance/staff-salary', requireAuth, (req, res) => {
  const body = req.body as Partial<StaffSalaryEntry>;
  if (!body?.date || !isValidDateStr(body.date) || !body?.staffName?.trim()) {
    res.status(400).json({ error: 'Valid date and staffName are required' });
    return;
  }
  const saved = upsertStaffSalaryEntry({
    id: body.id || '',
    date: body.date,
    staffId: body.staffId || '',
    staffName: body.staffName,
    salaryMonth: body.salaryMonth || body.date.slice(0, 7),
    totalSalary: Number(body.totalSalary) || 0,
    advancePaid: Number(body.advancePaid) || 0,
    amountPaidToday: Number(body.amountPaidToday) || 0,
    paymentMode: body.paymentMode || 'Cash',
    remarks: body.remarks || '',
  });
  res.json({ entry: saved });
});

app.put('/api/maintenance/staff-salary/:id', requireAuth, (req, res) => {
  const id = String(req.params.id);
  const body = req.body as Partial<StaffSalaryEntry>;
  if (!body?.date || !isValidDateStr(body.date) || !body?.staffName?.trim()) {
    res.status(400).json({ error: 'Valid date and staffName are required' });
    return;
  }
  const saved = upsertStaffSalaryEntry({
    id,
    date: body.date,
    staffId: body.staffId || '',
    staffName: body.staffName,
    salaryMonth: body.salaryMonth || body.date.slice(0, 7),
    totalSalary: Number(body.totalSalary) || 0,
    advancePaid: Number(body.advancePaid) || 0,
    amountPaidToday: Number(body.amountPaidToday) || 0,
    paymentMode: body.paymentMode || 'Cash',
    remarks: body.remarks || '',
  });
  res.json({ entry: saved });
});

app.delete('/api/maintenance/staff-salary/:id', requireAuth, (req, res) => {
  res.json({ ok: true, deleted: deleteStaffSalaryEntry(String(req.params.id)) });
});

// EB Bills
app.get('/api/maintenance/eb-bills', requireAuth, (req, res) => {
  const fromDate = typeof req.query.from === 'string' && isValidDateStr(req.query.from) ? req.query.from : undefined;
  const toDate = typeof req.query.to === 'string' && isValidDateStr(req.query.to) ? req.query.to : undefined;
  const month = typeof req.query.month === 'string' && /^\d{4}-\d{2}$/.test(req.query.month) ? req.query.month : undefined;
  const status = req.query.status === 'Paid' || req.query.status === 'Pending'
    ? (req.query.status as EbBillStatus)
    : undefined;
  const entries = listEbBills({ fromDate, toDate, month, status });
  res.json({ entries });
});

app.post('/api/maintenance/eb-bills', requireAuth, (req, res) => {
  const body = req.body as Partial<EbBillEntry>;
  if (!body?.date || !isValidDateStr(body.date)) {
    res.status(400).json({ error: 'Valid date is required' });
    return;
  }
  const saved = upsertEbBill({
    id: body.id || '',
    date: body.date,
    billingMonth: body.billingMonth || body.date.slice(0, 7),
    consumerNumber: body.consumerNumber || '',
    billAmount: Number(body.billAmount) || 0,
    dueDate: body.dueDate || '',
    paidDate: body.paidDate || '',
    paymentMode: body.paymentMode || 'Bank',
    transactionRef: body.transactionRef || '',
    status: body.status === 'Paid' ? 'Paid' : 'Pending',
    remarks: body.remarks || '',
  });
  res.json({ entry: saved });
});

app.put('/api/maintenance/eb-bills/:id', requireAuth, (req, res) => {
  const id = String(req.params.id);
  const body = req.body as Partial<EbBillEntry>;
  if (!body?.date || !isValidDateStr(body.date)) {
    res.status(400).json({ error: 'Valid date is required' });
    return;
  }
  const saved = upsertEbBill({
    id,
    date: body.date,
    billingMonth: body.billingMonth || body.date.slice(0, 7),
    consumerNumber: body.consumerNumber || '',
    billAmount: Number(body.billAmount) || 0,
    dueDate: body.dueDate || '',
    paidDate: body.paidDate || '',
    paymentMode: body.paymentMode || 'Bank',
    transactionRef: body.transactionRef || '',
    status: body.status === 'Paid' ? 'Paid' : 'Pending',
    remarks: body.remarks || '',
  });
  res.json({ entry: saved });
});

app.delete('/api/maintenance/eb-bills/:id', requireAuth, (req, res) => {
  res.json({ ok: true, deleted: deleteEbBill(String(req.params.id)) });
});

// ---------- 5-Step Daily Accounts Wizard Routes ----------
app.get('/api/daily-wizard', requireAuth, (req, res) => {
  const month = typeof req.query.month === 'string' && /^\d{4}-\d{2}$/.test(req.query.month)
    ? req.query.month
    : undefined;
  let from = typeof req.query.from === 'string' && isValidDateStr(req.query.from) ? req.query.from : undefined;
  let to = typeof req.query.to === 'string' && isValidDateStr(req.query.to) ? req.query.to : undefined;

  if (month) {
    const [y, m] = month.split('-').map(Number);
    const last = daysInCalendarMonth(y, m);
    from = `${month}-01`;
    to = `${month}-${String(last).padStart(2, '0')}`;
  }

  const records = listDailyWizardRecords(from, to, 90);
  const rows = records.map((r) => ({
    record: r,
    calculated: calculateDailyWizard(r),
  }));

  const totals = rows.reduce(
    (acc, { calculated: c }) => {
      acc.totalMs += c.totalMsAmount;
      acc.totalHsd += c.totalHsdAmount;
      acc.totalOther += c.twoTAmount + c.lubricantsAmount + c.adBlueAmount;
      acc.totalSales += c.totalSales;
      acc.totalDeductions += c.totalDeductions;
      acc.totalBalance += c.balance;
      acc.totalCash += c.receivedCash;
      acc.netShortage += c.shortage;
      return acc;
    },
    {
      totalMs: 0,
      totalHsd: 0,
      totalOther: 0,
      totalSales: 0,
      totalDeductions: 0,
      totalBalance: 0,
      totalCash: 0,
      netShortage: 0,
    }
  );

  res.json({
    rows,
    totals: {
      totalMs: round2(totals.totalMs),
      totalHsd: round2(totals.totalHsd),
      totalOther: round2(totals.totalOther),
      totalSales: round2(totals.totalSales),
      totalDeductions: round2(totals.totalDeductions),
      totalBalance: round2(totals.totalBalance),
      totalCash: round2(totals.totalCash),
      netShortage: round2(totals.netShortage),
    },
  });
});

app.get('/api/daily-wizard/:date', requireAuth, (req, res) => {
  const date = String(req.params.date);
  if (!isValidDateStr(date)) {
    res.status(400).json({ error: 'Invalid date format' });
    return;
  }
  const data = getDailyWizardRecord(date);
  res.json({
    ...data,
    calculated: calculateDailyWizard(data.record),
  });
});

app.put('/api/daily-wizard/:date', requireAuth, (req, res) => {
  const date = String(req.params.date);
  if (!isValidDateStr(date)) {
    res.status(400).json({ error: 'Invalid date format' });
    return;
  }
  const body = req.body as DailyWizardRecord;
  const saved = saveDailyWizardRecord({ ...body, date });
  res.json({
    exists: true,
    record: saved,
    calculated: calculateDailyWizard(saved),
  });
});

app.delete('/api/daily-wizard/:date', requireAuth, (req, res) => {
  const date = String(req.params.date);
  if (!isValidDateStr(date)) {
    res.status(400).json({ error: 'Invalid date format' });
    return;
  }
  res.json({ ok: true, deleted: deleteDailyWizardRecord(date) });
});

// ---------- Transport-wise Credit Bill Ledger Routes ----------
app.get('/api/transports', requireAuth, (req, res) => {
  const month = typeof req.query.month === 'string' && /^\d{4}-\d{2}$/.test(req.query.month)
    ? req.query.month
    : undefined;
  let fromDate = typeof req.query.from === 'string' && isValidDateStr(req.query.from) ? req.query.from : undefined;
  let toDate = typeof req.query.to === 'string' && isValidDateStr(req.query.to) ? req.query.to : undefined;

  if (month) {
    const [y, m] = month.split('-').map(Number);
    const last = daysInCalendarMonth(y, m);
    fromDate = `${month}-01`;
    toDate = `${month}-${String(last).padStart(2, '0')}`;
  }

  res.json(listTransportsWithSummary({ fromDate, toDate }));
});

app.post('/api/transports', requireAuth, (req, res) => {
  try {
    const body = req.body ?? {};
    if (!body?.name?.trim()) {
      res.status(400).json({ error: 'Transport name is required' });
      return;
    }
    const transport = upsertTransport({
      name: body.name,
      contactPerson: body.contactPerson || '',
      phone: body.phone || '',
      whatsappPhone: body.whatsappPhone ?? body.phone ?? '',
      vehicleNumbers: body.vehicleNumbers || '',
      address: body.address || '',
      openingBalance: Number(body.openingBalance) || 0,
      defaultRate: body.defaultRate !== undefined ? Number(body.defaultRate) : 99.9,
      isActive: body.isActive !== false,
    });
    res.json({ transport });
  } catch (err) {
    res.status(400).json({
      error: err instanceof Error && err.message.includes('UNIQUE')
        ? 'A transport with this name already exists'
        : err instanceof Error
        ? err.message
        : 'Failed to create transport',
    });
  }
});

app.put('/api/transports/:id', requireAuth, (req, res) => {
  try {
    const id = String(req.params.id);
    const body = req.body ?? {};
    if (!body?.name?.trim()) {
      res.status(400).json({ error: 'Transport name is required' });
      return;
    }
    const transport = upsertTransport({
      id,
      name: body.name,
      contactPerson: body.contactPerson || '',
      phone: body.phone || '',
      whatsappPhone: body.whatsappPhone ?? body.phone ?? '',
      vehicleNumbers: body.vehicleNumbers || '',
      address: body.address || '',
      openingBalance: Number(body.openingBalance) || 0,
      defaultRate: body.defaultRate !== undefined ? Number(body.defaultRate) : undefined,
      isActive: body.isActive !== false,
    });
    res.json({ transport });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to update transport' });
  }
});

app.delete('/api/transports/:id', requireAuth, (req, res) => {
  const id = String(req.params.id);
  const result = deleteTransportSafe(id);
  if (!result.ok) {
    if (result.reason === 'not_found') {
      res.status(404).json({ error: 'Transport not found' });
      return;
    }
    res.status(409).json({
      error: `Cannot permanently delete transport with existing ledger history (${result.billCount} credit bill(s), ${result.paymentCount} payment(s)). Archive it instead to preserve transaction history.`,
      code: 'HAS_TRANSACTIONS',
      billCount: result.billCount,
      paymentCount: result.paymentCount,
    });
    return;
  }
  res.json({ ok: true, deleted: true });
});

app.patch('/api/transports/:id/archive', requireAuth, (req, res) => {
  const id = String(req.params.id);
  const archived = req.body?.archived !== false;
  const transport = setTransportArchived(id, archived);
  if (!transport) {
    res.status(404).json({ error: 'Transport not found' });
    return;
  }
  res.json({ ok: true, transport });
});

app.get('/api/transports/:id/ledger', requireAuth, (req, res) => {
  const id = String(req.params.id);
  const dateParam = typeof req.query.date === 'string' && isValidDateStr(req.query.date)
    ? req.query.date
    : undefined;
  const month = typeof req.query.month === 'string' && /^\d{4}-\d{2}$/.test(req.query.month)
    ? req.query.month
    : undefined;
  let fromDate = typeof req.query.from === 'string' && isValidDateStr(req.query.from) ? req.query.from : undefined;
  let toDate = typeof req.query.to === 'string' && isValidDateStr(req.query.to) ? req.query.to : undefined;

  if (dateParam) {
    fromDate = dateParam;
    toDate = dateParam;
  } else if (month) {
    const [y, m] = month.split('-').map(Number);
    const last = daysInCalendarMonth(y, m);
    fromDate = `${month}-01`;
    toDate = `${month}-${String(last).padStart(2, '0')}`;
  }

  const ledger = getTransportLedger(id, fromDate, toDate);
  if (!ledger) {
    res.status(404).json({ error: 'Transport not found' });
    return;
  }
  res.json(ledger);
});

app.post('/api/transports/:id/bills', requireAuth, (req, res) => {
  const transportId = String(req.params.id);
  const body = req.body ?? {};
  const date = typeof body.date === 'string' && isValidDateStr(body.date)
    ? body.date
    : getTodayIstDate();
  const bill = upsertTransportCreditBill({
    transportId,
    date,
    billNumber: body.billNumber || '',
    vehicleNumber: body.vehicleNumber || '',
    litres: Number(body.litres) || 0,
    rate: Number(body.rate) || 0,
    billAmount: Number(body.billAmount) || 0,
    remarks: body.remarks || '',
  });
  if (!bill) {
    res.status(404).json({ error: 'Transport not found' });
    return;
  }
  res.json({ bill, ledger: getTransportLedger(transportId) });
});

app.put('/api/transport-bills/:id', requireAuth, (req, res) => {
  const id = String(req.params.id);
  const body = req.body ?? {};
  if (!body?.transportId) {
    res.status(400).json({ error: 'transportId is required' });
    return;
  }
  const date = typeof body.date === 'string' && isValidDateStr(body.date)
    ? body.date
    : getTodayIstDate();
  const bill = upsertTransportCreditBill({
    id,
    transportId: String(body.transportId),
    date,
    billNumber: body.billNumber || '',
    vehicleNumber: body.vehicleNumber || '',
    litres: Number(body.litres) || 0,
    rate: Number(body.rate) || 0,
    billAmount: Number(body.billAmount) || 0,
    remarks: body.remarks || '',
  });
  if (!bill) {
    res.status(404).json({ error: 'Transport not found' });
    return;
  }
  res.json({ bill });
});

app.delete('/api/transport-bills/:id', requireAuth, (req, res) => {
  res.json({ ok: true, deleted: deleteTransportCreditBill(String(req.params.id)) });
});

app.post('/api/transports/:id/payments', requireAuth, (req, res) => {
  const transportId = String(req.params.id);
  const body = req.body ?? {};
  const date = typeof body.date === 'string' && isValidDateStr(body.date)
    ? body.date
    : getTodayIstDate();
  const amount = Number(body.amount);
  if (!Number.isFinite(amount) || amount <= 0) {
    res.status(400).json({ error: 'Received amount must be greater than zero' });
    return;
  }
  const payment = createTransportPayment({
    date,
    transportId,
    amount,
    paymentMode: body.paymentMode || 'Cash',
    referenceNumber: body.referenceNumber || '',
    remarks: body.remarks || '',
  });
  if (!payment) {
    res.status(404).json({ error: 'Transport not found' });
    return;
  }
  res.json({ payment, ledger: getTransportLedger(transportId) });
});

app.get('/api/transport-payments', requireAuth, (req, res) => {
  const fromDate = typeof req.query.from === 'string' && isValidDateStr(req.query.from) ? req.query.from : undefined;
  const toDate = typeof req.query.to === 'string' && isValidDateStr(req.query.to) ? req.query.to : undefined;
  const transportId = typeof req.query.transportId === 'string' && req.query.transportId ? req.query.transportId : undefined;
  res.json({ payments: listTransportPayments({ fromDate, toDate, transportId }) });
});

app.delete('/api/transport-payments/:id', requireAuth, (req, res) => {
  res.json({ ok: true, deleted: deleteTransportPayment(String(req.params.id)) });
});

app.get('/api/transport-bills', requireAuth, (req, res) => {
  const fromDate = typeof req.query.from === 'string' && isValidDateStr(req.query.from) ? req.query.from : undefined;
  const toDate = typeof req.query.to === 'string' && isValidDateStr(req.query.to) ? req.query.to : undefined;
  const transportId = typeof req.query.transportId === 'string' && req.query.transportId ? req.query.transportId : undefined;
  res.json({ bills: listTransportCreditBills({ fromDate, toDate, transportId }) });
});

// ---------- Dedicated Yola Logistics Credit Ledger Routes ----------
app.get('/api/yola/ledger', requireAuth, (req, res) => {
  const dateParam = typeof req.query.date === 'string' && isValidDateStr(req.query.date) ? req.query.date : undefined;
  const monthParam = typeof req.query.month === 'string' && /^\d{4}-\d{2}$/.test(req.query.month) ? req.query.month : undefined;
  let fromDate = typeof req.query.from === 'string' && isValidDateStr(req.query.from) ? req.query.from : undefined;
  let toDate = typeof req.query.to === 'string' && isValidDateStr(req.query.to) ? req.query.to : undefined;

  if (dateParam) {
    fromDate = dateParam;
    toDate = dateParam;
  } else if (monthParam) {
    const [y, m] = monthParam.split('-').map(Number);
    const last = daysInCalendarMonth(y, m);
    fromDate = `${monthParam}-01`;
    toDate = `${monthParam}-${String(last).padStart(2, '0')}`;
  }

  res.json(getYolaLedger(fromDate, toDate));
});

app.get('/api/yola/settings', requireAuth, (_req, res) => {
  res.json({ settings: getYolaSettings() });
});

app.put('/api/yola/settings', requireAuth, (req, res) => {
  const body = req.body ?? {};
  const saved = saveYolaSettings({
    previousBillBalance: body.previousBillBalance !== undefined ? Number(body.previousBillBalance) : undefined,
    previousBillLabel: body.previousBillLabel !== undefined ? String(body.previousBillLabel) : undefined,
    defaultRate: body.defaultRate !== undefined ? Number(body.defaultRate) : undefined,
    whatsappPhone: body.whatsappPhone !== undefined ? String(body.whatsappPhone) : undefined,
    contactName: body.contactName !== undefined ? String(body.contactName) : undefined,
    knownVehicles: Array.isArray(body.knownVehicles) ? body.knownVehicles : undefined,
  });
  res.json({ settings: saved });
});

app.post('/api/yola/entries', requireAuth, (req, res) => {
  const body = req.body ?? {};
  const date = typeof body.date === 'string' && isValidDateStr(body.date)
    ? body.date
    : getTodayIstDate();
  const entry = upsertYolaEntry({
    date,
    entryType: body.entryType === 'payment' ? 'payment' : 'bill',
    billNumber: body.billNumber || '',
    vehicleNumber: body.vehicleNumber || '',
    litres: Number(body.litres) || 0,
    rate: Number(body.rate) || 0,
    amount: Number(body.amount) || 0,
    receivedAmount: Number(body.receivedAmount) || 0,
    remarks: body.remarks || '',
    sortOrder: body.sortOrder !== undefined ? Number(body.sortOrder) : undefined,
  });
  res.json({ entry });
});

app.put('/api/yola/entries/:id', requireAuth, (req, res) => {
  const id = String(req.params.id);
  const body = req.body ?? {};
  const date = typeof body.date === 'string' && isValidDateStr(body.date)
    ? body.date
    : getTodayIstDate();
  const entry = upsertYolaEntry({
    id,
    date,
    entryType: body.entryType === 'payment' ? 'payment' : 'bill',
    billNumber: body.billNumber || '',
    vehicleNumber: body.vehicleNumber || '',
    litres: Number(body.litres) || 0,
    rate: Number(body.rate) || 0,
    amount: Number(body.amount) || 0,
    receivedAmount: Number(body.receivedAmount) || 0,
    remarks: body.remarks || '',
    sortOrder: body.sortOrder !== undefined ? Number(body.sortOrder) : undefined,
  });
  res.json({ entry });
});

app.delete('/api/yola/entries/:id', requireAuth, (req, res) => {
  res.json({ ok: true, deleted: deleteYolaEntry(String(req.params.id)) });
});

// ---------- Backup & Restore ----------
app.get('/api/backup/export', requireAuth, (_req, res) => {
  const payload = {
    app: 'Shridevi Agency Fuel Bunk Accounts',
    version: '1.3.0',
    exportedAt: new Date().toISOString(),
    settings: getSettings(),
    records: getAllDailyRecords(),
    phonePeCalcHistory: listPhonePeCalcHistory(10000),
    bankEntries: listBankEntries(),
    digitalUfillEntries: listDigitalUFillEntries(),
  };
  res.setHeader(
    'Content-Disposition',
    `attachment; filename="shridevi-agency-backup-${getTodayIstDate()}.json"`
  );
  res.json(payload);
});

app.post('/api/backup/restore', requireAuth, (req, res) => {
  const { settings, records, phonePeCalcHistory, bankEntries, digitalUfillEntries } = req.body ?? {};
  if (!Array.isArray(records)) {
    res.status(400).json({ error: 'Invalid backup file: missing records array' });
    return;
  }

  if (settings && typeof settings === 'object') {
    saveSettings(settings as BunkSettings);
  }

  let restored = 0;
  for (const rec of records as DailyAccountRecord[]) {
    if (rec && typeof rec.date === 'string' && isValidDateStr(rec.date)) {
      saveDailyRecord(rec);
      restored++;
    }
  }

  if (Array.isArray(phonePeCalcHistory)) {
    for (const calc of phonePeCalcHistory as PhonePeSettlementCalcEntry[]) {
      if (calc && typeof calc.date === 'string' && isValidDateStr(calc.date)) {
        savePhonePeCalc(calc);
      }
    }
  }

  if (Array.isArray(bankEntries)) {
    for (const b of bankEntries as BankEntry[]) {
      if (b && typeof b.date === 'string' && isValidDateStr(b.date)) {
        upsertBankEntry(b);
      }
    }
  }

  if (Array.isArray(digitalUfillEntries)) {
    for (const u of digitalUfillEntries as DigitalUFillEntry[]) {
      if (u && typeof u.date === 'string' && isValidDateStr(u.date)) {
        upsertDigitalUFillEntry(u);
      }
    }
  }

  res.json({ ok: true, restored });
});

app.post('/api/backup/reset-demo', requireAuth, (_req, res) => {
  clearAllDailyRecords();
  const seeded = seedDemoDataIfEmpty(true);
  res.json({ ok: true, seeded });
});

app.post('/api/backup/clear-all', requireAuth, (_req, res) => {
  clearAllDailyRecords();
  res.json({ ok: true });
});

// ---------- Production Static Frontend ----------
const distPath = path.resolve(process.cwd(), 'dist');
if (fs.existsSync(distPath)) {
  app.use(express.static(distPath));
  app.get('*', (req, res, next) => {
    if (req.path.startsWith('/api/')) return next();
    res.sendFile(path.join(distPath, 'index.html'));
  });
}

app.listen(PORT, () => {
  const status = getPersistenceStatus();
  console.log(
    `Shridevi Agency Accounts API listening on http://localhost:${PORT} [storage: ${status.storageMode}, v${status.version}]`
  );
  void syncDatabaseToPostgres('startup-schema').catch(() => {});
});
