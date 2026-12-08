export type FuelType = 'MS' | 'HSD';

export type BillFuelType = 'MS' | 'HSD' | '2T' | 'Lubricants' | 'AdBlue' | 'Other';

export const BILL_FUEL_TYPES: BillFuelType[] = [
  'MS',
  'HSD',
  '2T',
  'Lubricants',
  'AdBlue',
  'Other',
];

export type CreditPaymentStatus = 'Paid' | 'Partially Paid' | 'Unpaid';

export type AdBluePaymentMode = 'Cash' | 'UPI' | 'Card' | 'Credit';

export const ADBLUE_PAYMENT_MODES: AdBluePaymentMode[] = ['Cash', 'UPI', 'Card', 'Credit'];

export type AlpPaymentMode = 'Cash' | 'UPI' | 'Card' | 'Credit' | 'Bank';

export const ALP_PAYMENT_MODES: AlpPaymentMode[] = ['Cash', 'UPI', 'Card', 'Credit', 'Bank'];

export type ExpenseCategory =
  | 'Staff Salary'
  | 'Tea / Food'
  | 'Transport'
  | 'Electricity'
  | 'Maintenance'
  | 'Bunk Expenses'
  | 'Other Expenses';

export const EXPENSE_CATEGORIES: ExpenseCategory[] = [
  'Staff Salary',
  'Tea / Food',
  'Transport',
  'Electricity',
  'Maintenance',
  'Bunk Expenses',
  'Other Expenses',
];

export type PaymentMode = 'Cash' | 'UPI' | 'Bank';

export const PAYMENT_MODES: PaymentMode[] = ['Cash', 'UPI', 'Bank'];

export interface FuelNozzleEntry {
  nozzleCode: string; // 'MS 1'..'MS 4' or 'HSD 1'..'HSD 4'
  fuelType: FuelType;
  openingMeter: number;
  closingMeter: number;
  pricePerLitre: number;
}

export interface CalculatedFuelNozzle extends FuelNozzleEntry {
  litresSold: number;
  salesAmount: number;
  hasNegativeReading: boolean;
}

export interface TwoTOilEntry {
  openingStock: number;
  closingStock: number;
  soldQuantity: number;
  entryMode: 'stock' | 'direct';
  rate: number;
}

export interface LubricantEntry {
  id: string;
  productName: string;
  openingStock: number;
  closingStock: number;
  quantitySold: number;
  rate: number;
}

export interface CalculatedLubricantEntry extends LubricantEntry {
  computedQtySold: number;
  totalAmount: number;
}

export interface CreditBillEntry {
  id: string;
  date: string;
  transportId?: string;
  customerName: string;
  vehicleNumber: string;
  billNumber: string;
  fuelType: BillFuelType;
  quantity: number;
  ratePerLitre: number;
  amountReceived: number;
  remarks: string;
}

export interface CalculatedCreditBillEntry extends CreditBillEntry {
  totalBillAmount: number;
  balancePending: number;
  status: CreditPaymentStatus;
}

export interface AlpEntry {
  id: string;
  date: string;
  customerName: string;
  vehicleNumber: string;
  billNumber: string;
  fuelType: BillFuelType;
  quantity: number;
  ratePerLitre: number;
  amountReceived: number;
  paymentMode: AlpPaymentMode;
  remarks: string;
}

export interface CalculatedAlpEntry extends AlpEntry {
  totalBillAmount: number;
  balancePending: number;
}

export interface AdBlueEntry {
  date: string;
  openingStock: number;
  stockReceived: number;
  closingStock: number;
  rate: number;
  paymentMode: AdBluePaymentMode;
  remarks: string;
}

export interface CalculatedAdBlueEntry extends AdBlueEntry {
  availableStock: number;
  quantitySold: number;
  totalSalesAmount: number;
  isLowStock: boolean;
  hasNegativeStock: boolean;
}

export interface ExpenseEntry {
  id: string;
  date: string;
  category: ExpenseCategory;
  description: string;
  amount: number;
  paymentMode: PaymentMode;
  remarks: string;
}

export interface UFillEntry {
  id: string;
  date: string;
  amount: number;
  referenceNumber: string;
  remarks: string;
}

export interface OtherReceiptEntry {
  id: string;
  description: string;
  amount: number;
  referenceNumber: string;
  remarks: string;
}

export interface PineLabsSettlement {
  yesterdayCardSales: number;
  yesterdayCardReceived: number;
  todayCardSales: number;
  todayCardReceived: number;
  charges: number;
  remarks: string;
}

export interface PhonePeSettlement {
  yesterdayUpiSales: number;
  yesterdayUpiReceived: number;
  todayUpiSales: number;
  todayUpiReceived: number;
  charges: number;
  remarks: string;
}

export interface DailyAccountRecord {
  date: string; // YYYY-MM-DD
  msNozzles: FuelNozzleEntry[];
  hsdNozzles: FuelNozzleEntry[];
  twoTOil: TwoTOilEntry;
  lubricants: LubricantEntry[];
  creditBills: CreditBillEntry[];
  alpEntries: AlpEntry[];
  adBlue: AdBlueEntry;
  expenses: ExpenseEntry[];
  ufillEntries: UFillEntry[];
  otherReceipts: OtherReceiptEntry[];
  cashSales: number; // Total Cash Sales (Cash Collection)
  pineLabs: PineLabsSettlement;
  phonePe: PhonePeSettlement;
  closingRemarks: string;
  isClosed: boolean;
  updatedAt?: string;
}

export type DifferenceStatus = 'Shortage' | 'Excess' | 'Matched';

export interface DailyAccountSummary {
  date: string;
  msNozzles: CalculatedFuelNozzle[];
  hsdNozzles: CalculatedFuelNozzle[];
  totalMsLitres: number;
  totalMsSales: number;
  totalHsdLitres: number;
  totalHsdSales: number;
  totalFuelLitres: number;
  totalFuelSales: number;

  twoTQtySold: number;
  twoTOilSales: number;
  lubricants: CalculatedLubricantEntry[];
  totalLubricantQty: number;
  totalLubricantsSales: number;
  totalOtherSales: number;

  // New: ALP
  alpEntries: CalculatedAlpEntry[];
  totalAlpQuantity: number;
  totalAlpSales: number;
  totalAlpReceived: number;
  totalAlpPending: number;

  // New: AdBlue
  adBlue: CalculatedAdBlueEntry;
  totalAdBlueQty: number;
  totalAdBlueSales: number;
  adBlueCreditPending: number;

  // New: Credit Bills
  creditBills: CalculatedCreditBillEntry[];
  totalCreditBillsSales: number; // Sum of all credit bills today
  creditOtherSales: number; // Only fuelType === 'Other' (non-nozzle/non-stock) to avoid double counting
  creditCollectionReceivedToday: number; // Sum of amountReceived on credit bills today
  creditBalancePendingToday: number; // Sum of balancePending on credit bills today
  totalPendingCreditToday: number; // creditBalancePendingToday + totalAlpPending + adBlueCreditPending

  totalSales: number; // Total Daily Sales (Including Credit, ALP & AdBlue — no double counting)

  totalExpenses: number;
  cashExpenses: number;
  upiExpenses: number;
  bankExpenses: number;
  expensesByCategory: Record<ExpenseCategory, number>;

  totalCashCollection: number;
  expectedClosingCash: number; // Cash Available = Cash Collection - Cash Expenses

  yesterdayUpiSales: number;
  yesterdayUpiReceived: number;
  yesterdayUpiPending: number;
  todayUpiSales: number; // Today's UPI Collection
  todayUpiReceived: number;
  todayUpiPending: number;
  upiCharges: number;
  totalUpiPending: number;

  yesterdayCardSales: number;
  yesterdayCardReceived: number;
  yesterdayCardPending: number;
  todayCardSales: number; // Today's Card Collection
  todayCardReceived: number;
  todayCardPending: number;
  cardCharges: number;
  totalCardPending: number;

  totalUfill: number;
  totalOtherReceipts: number;
  totalOtherCollection: number;

  totalCollection: number; // Total Actual Collection received (Cash + UPI + Card + UFill + Other + Credit Recv + ALP Recv)
  totalAccountedFor: number; // totalCollection + totalPendingCreditToday
  totalPendingSettlement: number;

  dailyDifference: number; // Total Sales - Total Accounted For
  differenceStatus: DifferenceStatus;
  differenceAbs: number;
  hasValidationWarnings: boolean;
}

export interface LubricantProductPreset {
  id: string;
  name: string;
  defaultRate: number;
}

export interface BunkSettings {
  bunkName: string;
  subtitle: string;
  address: string;
  phone: string;
  gstNumber: string;
  dealerCode: string;
  defaultMsPrice: number;
  defaultHsdPrice: number;
  defaultTwoTRate: number;
  defaultAdBlueRate: number;
  adBlueLowStockThreshold: number;
  includeMaintenanceInDailyClosing: boolean;
  lubricantPresets: LubricantProductPreset[];
}

export interface MonthlyReportSummary {
  fromDate: string;
  toDate: string;
  daysRecorded: number;
  totalMsLitres: number;
  totalMsSales: number;
  totalHsdLitres: number;
  totalHsdSales: number;
  totalFuelSales: number;
  totalTwoTSales: number;
  totalLubricantsSales: number;
  totalAlpQuantity: number;
  totalAlpSales: number;
  totalAlpReceived: number;
  totalAlpPending: number;
  totalAdBlueQty: number;
  totalAdBlueSales: number;
  totalAdBlueReceived: number;
  totalCreditBillsSales: number;
  totalCreditReceived: number;
  totalCreditPending: number;
  totalSales: number;
  totalExpenses: number;
  totalCashExpenses: number;
  totalUpiExpenses: number;
  totalBankExpenses: number;
  totalCashCollection: number;
  totalUpiCollection: number;
  totalCardCollection: number;
  totalUfill: number;
  totalOtherReceipts: number;
  totalCollection: number;
  latestUpiPending: number;
  latestCardPending: number;
  latestTotalPending: number;
  netDifference: number;
  differenceStatus: DifferenceStatus;
  totalShortage: number;
  totalExcess: number;
  expensesByCategory: Record<ExpenseCategory, number>;
  dailyRows: DailyAccountSummary[];
}

export interface CustomerOutstandingSummary {
  customerName: string;
  billCount: number;
  totalBilled: number;
  totalReceived: number;
  balancePending: number;
  lastBillDate: string;
  unpaidCount: number;
  partialCount: number;
  paidCount: number;
}

export interface CreditReportResponse {
  fromDate: string;
  toDate: string;
  totalBilled: number;
  totalReceived: number;
  totalPending: number;
  allTimePendingCredit: number;
  bills: CalculatedCreditBillEntry[];
  customers: CustomerOutstandingSummary[];
}

export interface AlpReportResponse {
  fromDate: string;
  toDate: string;
  totalQuantity: number;
  totalSales: number;
  totalReceived: number;
  totalPending: number;
  byPaymentMode: Record<AlpPaymentMode, { count: number; quantity: number; amount: number; received: number }>;
  dailyTotals: Array<{
    date: string;
    count: number;
    quantity: number;
    sales: number;
    received: number;
    pending: number;
  }>;
  entries: CalculatedAlpEntry[];
}

export interface AdBlueReportResponse {
  fromDate: string;
  toDate: string;
  lowStockThreshold: number;
  totalQuantitySold: number;
  totalStockReceived: number;
  totalSales: number;
  latestClosingStock: number;
  isCurrentlyLowStock: boolean;
  byPaymentMode: Record<AdBluePaymentMode, { days: number; quantity: number; amount: number }>;
  rows: CalculatedAdBlueEntry[];
}

export interface PhonePeSettlementCalcEntry {
  date: string;
  phonePeSettlement: number;
  upiYesterday: number;
  cardYesterday: number;
  upiToday: number;
  cardToday: number;
  remarks: string;
  updatedAt?: string;
}

export interface CalculatedPhonePeSettlementCalc extends PhonePeSettlementCalcEntry {
  balance: number; // PhonePe Settlement - UPI Yesterday - Card Yesterday
  totalBalance: number; // Balance + UPI Today + Card Today
}

export type BankEntryType = 'Deposit' | 'Withdrawal' | 'Transfer';

export const BANK_ENTRY_TYPES: BankEntryType[] = ['Deposit', 'Withdrawal', 'Transfer'];

export interface BankEntry {
  id: string;
  date: string;
  bankName: string;
  entryType: BankEntryType;
  amount: number;
  referenceNumber: string;
  remarks: string;
  createdAt?: string;
}

export interface BankSummary {
  totalDeposit: number;
  totalWithdrawal: number;
  totalTransfer: number;
  netMovement: number; // totalDeposit - totalWithdrawal
  count: number;
}

export type DigitalUFillPaymentMode = 'UPI' | 'Card' | 'Cash' | 'Bank' | 'UFill Wallet' | 'Other';

export const DIGITAL_UFILL_MODES: DigitalUFillPaymentMode[] = [
  'UPI',
  'Card',
  'Cash',
  'Bank',
  'UFill Wallet',
  'Other',
];

export interface DigitalUFillEntry {
  id: string;
  date: string;
  amount: number;
  paymentMode: DigitalUFillPaymentMode;
  referenceNumber: string;
  remarks: string;
  createdAt?: string;
}

export interface MonthlyUFillSummaryRow {
  month: string; // YYYY-MM
  count: number;
  totalAmount: number;
}

// ---------- LOAD Section: Tank Status, Density & DSR ----------
export interface TankEntry {
  id: string;
  tankName: string;
  fuelType: FuelType;
  capacityLitres: number;
  openingStock: number;
  loadReceived: number;
  dipCm: number;
  waterDipMm: number;
  actualDipStock: number;
  remarks: string;
}

export interface TankStatusRecord {
  date: string;
  tanks: TankEntry[];
  updatedAt?: string;
}

export type TankStockLevelStatus = 'Normal' | 'Low' | 'Critical';

export interface FuelTank {
  id: string;
  tankName: string;
  fuelType: FuelType;
  capacityLitres: number;
  currentStock: number;
  lowStockThreshold: number;
  sortOrder: number;
  lastUpdatedAt: string;
}

export interface TankStockHistoryEntry {
  id: string;
  date: string;
  tankId: string;
  tankName: string;
  fuelType: FuelType;
  openingStock: number;
  fuelReceived: number;
  stockAdjustment: number;
  closingStock: number;
  remarks: string;
  createdAt: string;
}

// ---------- MAINTENANCE & EXPENSES Section ----------
export type BunkExpenseCategory =
  | 'Maintenance'
  | 'Cleaning'
  | 'Tea / Food'
  | 'Vehicle / Transport'
  | 'Equipment Repair'
  | 'Office Supplies'
  | 'General Bunk Expense'
  | 'Other';

export const BUNK_EXPENSE_CATEGORIES: BunkExpenseCategory[] = [
  'Maintenance',
  'Cleaning',
  'Tea / Food',
  'Vehicle / Transport',
  'Equipment Repair',
  'Office Supplies',
  'General Bunk Expense',
  'Other',
];

export interface BunkExpenseEntry {
  id: string;
  date: string;
  category: BunkExpenseCategory;
  description: string;
  vendorName: string;
  amount: number;
  paymentMode: PaymentMode;
  referenceNumber: string;
  remarks: string;
  createdAt?: string;
}

export interface StaffMember {
  id: string;
  name: string;
  role: string;
  phone: string;
  baseSalary: number;
  isActive: boolean;
  createdAt?: string;
}

export interface StaffSalaryEntry {
  id: string;
  date: string;
  staffId: string;
  staffName: string;
  salaryMonth: string; // YYYY-MM
  totalSalary: number;
  advancePaid: number;
  amountPaidToday: number;
  paymentMode: PaymentMode;
  remarks: string;
  createdAt?: string;
}

export interface CalculatedStaffSalaryEntry extends StaffSalaryEntry {
  balanceSalary: number; // totalSalary - advancePaid - amountPaidToday
}

export type EbBillStatus = 'Pending' | 'Paid';

export interface EbBillEntry {
  id: string;
  date: string;
  billingMonth: string; // YYYY-MM
  consumerNumber: string;
  billAmount: number;
  dueDate: string;
  paidDate: string;
  paymentMode: PaymentMode;
  transactionRef: string;
  status: EbBillStatus;
  remarks: string;
  createdAt?: string;
}

export interface MaintenanceExpenseSummary {
  bunkExpensesTotal: number;
  staffSalaryTotal: number;
  ebBillTotal: number;
  totalMaintenanceExpenses: number;
  cashTotal: number;
  upiTotal: number;
  bankTotal: number;
  duplicateSkippedCount: number;
  duplicateSkippedAmount: number;
  includedInClosing: boolean;
  effectiveAddedTotal: number;
  effectiveAddedCash: number;
}

// ---------- LOAD: Invoice Upload & Document Management ----------
export type LoadInvoiceFuelType = 'MS' | 'HSD' | 'Other';

export const LOAD_INVOICE_FUEL_TYPES: LoadInvoiceFuelType[] = ['MS', 'HSD', 'Other'];

export interface LoadInvoiceEntry {
  id: string;
  invoiceDate: string;
  invoiceNumber: string;
  supplierName: string;
  fuelType: LoadInvoiceFuelType;
  quantityLitres: number;
  invoiceAmount: number;
  vehicleNumber: string;
  fileName: string;
  storedFileName: string;
  fileMime: string;
  fileSize: number;
  remarks: string;
  createdAt?: string;
}

export interface LoadInvoiceSummary {
  totalInvoices: number;
  totalMsQuantity: number;
  totalHsdQuantity: number;
  totalInvoiceAmount: number;
  currentMonthAmount: number;
}

// ---------- 5-Step Automatic Daily Accounts Calculator ----------
export interface WizardFuelMeter {
  label: string; // 'MS 1'..'MS 4' or 'HSD 1'..'HSD 4'
  litres: number;
  rate: number;
}

export interface CalculatedWizardFuelMeter extends WizardFuelMeter {
  amount: number; // litres * rate
}

export interface DailyWizardModuleSnapshot {
  msLitres: number[];
  hsdLitres: number[];
  twoTLitres: number;
  lubricantsQty: number;
  lubricantsAvgRate: number;
  adBlueLitres: number;
  creditBill: number;
  creditBillTotalBilled: number;
  alp: number;
  phonePe: number;
  phonePeSource: string;
  ufill: number;
  ufillSource: string;
  bankEntry: number;
  expenses: number;
  expensesBreakdown: string;
}

export interface DailyWizardRecord {
  date: string;
  msMeters: WizardFuelMeter[]; // 4 items: MS 1..4
  hsdMeters: WizardFuelMeter[]; // 4 items: HSD 1..4
  twoTLitres: number;
  twoTRate: number;
  lubricantsQty: number;
  lubricantsRate: number;
  adBlueLitres: number;
  adBlueRate: number;
  creditBill: number;
  transportCreditBills?: DailyWizardTransportBill[];
  alp: number;
  phonePe: number;
  ufill: number;
  bankEntry: number;
  expenses: number;
  receivedCash: number;
  manualOverrides: {
    creditBill?: boolean;
    alp?: boolean;
    phonePe?: boolean;
    ufill?: boolean;
    bankEntry?: boolean;
    expenses?: boolean;
  };
  remarks: string;
  isFinalized: boolean;
  updatedAt?: string;
}

// ---------- Transport-wise Credit Bill Ledger ----------
export interface DailyWizardTransportBill {
  id: string;
  transportId: string;
  transportName: string;
  billNumber?: string;
  vehicleNumber?: string;
  litres?: number;
  rate?: number;
  billAmount: number;
  remarks: string;
}

export interface TransportProfile {
  id: string;
  name: string;
  contactPerson: string;
  phone: string;
  whatsappPhone?: string;
  vehicleNumbers: string;
  address: string;
  openingBalance: number;
  defaultRate?: number;
  isActive: boolean;
  createdAt?: string;
}

export interface TransportSummaryRow extends TransportProfile {
  billCount: number;
  paymentCount: number;
  totalLitres?: number;
  totalCredit: number; // openingBalance + sum(bills)
  totalReceived: number; // sum(payments)
  outstandingBalance: number; // totalCredit - totalReceived
  lastTransactionDate: string;
}

export interface TransportCreditBillRecord {
  id: string;
  date: string;
  transportId: string;
  transportName: string;
  billNumber: string;
  vehicleNumber: string;
  litres: number;
  rate: number;
  billAmount: number;
  dailyAccountRef: string;
  remarks: string;
  createdAt?: string;
}

export interface TransportPaymentRecord {
  id: string;
  date: string;
  transportId: string;
  transportName: string;
  amount: number;
  paymentMode: string;
  referenceNumber: string;
  remarks: string;
  createdAt?: string;
}

export interface TransportLedgerEntry {
  id: string;
  date: string;
  type: 'opening' | 'credit' | 'payment';
  billNumber: string;
  vehicleNumber: string; // Vehicle Number on credit bill rows, Bank / Mode (e.g. HDFC) on payment rows
  litres: number;
  rate: number;
  reference: string;
  billAmount: number;
  receivedAmount: number;
  paymentMode: string;
  remarks: string;
  runningBalance: number;
  createdAt: string;
}

export interface TransportLedgerResponse {
  transport: TransportProfile;
  fromDate: string;
  toDate: string;
  broughtForwardBalance: number;
  periodLitres: number;
  periodCredit: number;
  periodReceived: number;
  totalLitresAllTime: number;
  totalCreditAllTime: number;
  totalReceivedAllTime: number;
  outstandingBalance: number;
  entries: TransportLedgerEntry[];
}

export interface CalculatedDailyWizard {
  date: string;
  msMeters: CalculatedWizardFuelMeter[];
  hsdMeters: CalculatedWizardFuelMeter[];
  totalMsLitres: number;
  totalMsAmount: number;
  totalHsdLitres: number;
  totalHsdAmount: number;
  twoTAmount: number;
  lubricantsAmount: number;
  adBlueAmount: number;
  totalSales: number;
  creditBill: number;
  alp: number;
  phonePe: number;
  ufill: number;
  bankEntry: number;
  expenses: number;
  totalDeductions: number;
  balance: number; // totalSales - totalDeductions
  receivedCash: number;
  shortage: number; // balance - receivedCash
  shortageAbs: number;
  status: DifferenceStatus; // 'Shortage' | 'Excess' | 'Matched'
  warnings: string[];
}

export type DensityCheckType = 'Morning Check' | 'Tanker Load';

export interface DensityEntry {
  id: string;
  date: string;
  fuelType: FuelType;
  checkType: DensityCheckType;
  observedDensity: number;
  observedTemp: number;
  densityAt15C: number;
  invoiceDensity: number;
  ttNumber: string;
  remarks: string;
  createdAt?: string;
}

export interface DsrRecord {
  date: string;
  msOpeningStock: number;
  msLoadReceived: number;
  msInvoiceNo: string;
  msTtNumber: string;
  msTestingLitres: number;
  msActualDipStock: number;
  hsdOpeningStock: number;
  hsdLoadReceived: number;
  hsdInvoiceNo: string;
  hsdTtNumber: string;
  hsdTestingLitres: number;
  hsdActualDipStock: number;
  remarks: string;
  updatedAt?: string;
}

export interface DailyReconciliationModulesSnapshot {
  date: string;
  phonePeCalcUpi: number;
  phonePeCalcCard: number;
  phonePeCalcTotal: number;
  phonePeCalcTotalBalance: number;
  hasPhonePeCalc: boolean;
  pineLabsPosTotal: number;
  pineLabsPosCount: number;
  digitalUfillTotal: number;
  digitalUfillCount: number;
  bankDepositTotal: number;
  bankDepositCount: number;
  transportBillsManualTotal: number;
  transportBillsManualCount: number;
  maintenanceExpensesAdded: number;
  maintenanceCashAdded: number;
  maintenanceDuplicateSkipped: number;
}

export interface AuthUser {
  id: number;
  username: string;
  fullName: string;
  role: string;
}

// ---------- Dedicated Yola Logistics Credit Ledger ----------
export const YOLA_DEDICATED_TRANSPORT_ID = 'yola_logistics_dedicated';

export type YolaEntryType = 'bill' | 'payment';

export interface YolaSettings {
  previousBillBalance: number;
  previousBillLabel: string;
  defaultRate: number;
  whatsappPhone: string;
  contactName: string;
  knownVehicles: string[];
}

export interface YolaLedgerEntry {
  id: string;
  date: string; // YYYY-MM-DD
  entryType: YolaEntryType;
  billNumber: string;
  vehicleNumber: string; // Vehicle No. for bills, or Bank/Mode (e.g. HDFC) for received/adjustment
  litres: number;
  rate: number;
  amount: number; // Litres * Rate (or manual credit amount)
  receivedAmount: number;
  remarks: string;
  dailyAccountRef: string;
  sortOrder: number;
  createdAt?: string;
}

export interface CalculatedYolaLedgerRow extends YolaLedgerEntry {
  runningBalance: number;
}

export interface YolaLedgerResponse {
  settings: YolaSettings;
  fromDate: string;
  toDate: string;
  previousBillBalance: number; // Brought-forward balance before fromDate (or opening balance for ALL)
  periodLitres: number;
  periodAmount: number;
  periodReceived: number;
  closingBalance: number;
  allTimeLitres: number;
  allTimeAmount: number;
  allTimeReceived: number;
  allTimeOutstanding: number;
  entries: CalculatedYolaLedgerRow[];
}

// ---------- Independent Pine Labs POS Entry Module ----------
export const PINE_LABS_POS_MODES = ['Debit Card', 'Credit Card', 'UPI', 'Other'] as const;
export type PineLabsPosPaymentMode = (typeof PINE_LABS_POS_MODES)[number];

export interface PineLabsPosEntry {
  id: string;
  date: string; // YYYY-MM-DD
  amount: number;
  paymentMode: PineLabsPosPaymentMode;
  transactionRef: string; // RRN / Transaction ID
  settlementRef: string; // Bank Settlement Reference
  remarks: string;
  createdAt?: string;
}

export interface MonthlyPineLabsPosSummaryRow {
  month: string; // YYYY-MM
  totalAmount: number;
  count: number;
}

export interface PineLabsPosStats {
  todayTotal: number;
  todayCount: number;
  monthTotal: number;
  monthCount: number;
  allTimeTotal: number;
  allTimeCount: number;
}

// ---------- Independent BPCL Daily Stock Register (DSR ENTRY) Module ----------
export interface BpclDsrRow {
  date: string; // YYYY-MM-DD (Col 1)
  product: string; // e.g. 'EBMS'
  // A. Stock Details (Cols 2-7)
  openingStock: number; // Col 2
  openingStockOverride: boolean;
  openingStockOverrideReason: string;
  receipts: number; // Col 3
  totalStock: number; // Col 4 = Opening + Receipts (Auto)
  actualSales: number; // Col 5 (Independent, or optional BPCL Col 25 - Col 26)
  closingStock: number; // Col 6 = Total - Actual Sales (Auto)
  variation: number; // Col 7 = Total Dip Stock - Closing Stock (Auto)
  // B. Tank Details (Cols 8-14)
  tank1Dip: number; // Col 8
  tank1Stock: number; // Col 9
  tank2Dip: number; // Col 10
  tank2Stock: number; // Col 11
  tank3Dip: number; // Col 12
  tank3Stock: number; // Col 13
  totalDipStock: number; // Col 14 = Tank I + Tank II + Tank III Stock (Auto)
  // C. Pump Details (Cols 15-24)
  pump1Opening: number; // Col 15
  pump1Sales: number; // Col 16
  pump2Opening: number; // Col 17
  pump2Sales: number; // Col 18
  pump3Opening: number; // Col 19
  pump3Sales: number; // Col 20
  pump4Opening: number; // Col 21
  pump4Sales: number; // Col 22
  pump5Opening: number; // Col 23
  pump5Sales: number; // Col 24
  // D. Final Details (Cols 25-28)
  totalMeterSales: number; // Col 25 = Pump I..V Sales (Auto)
  pumpTesting: number; // Col 26
  waterDip: number; // Col 27
  remarks: string; // Col 28
  // Metadata
  exists?: boolean;
  updatedBy?: string;
  updatedAt?: string;
}

export interface BpclDsrAuditLog {
  id: string;
  date: string;
  product: string;
  action: 'create' | 'update' | 'opening_override';
  summary: string;
  reason: string;
  updatedBy: string;
  createdAt: string;
}

export interface BpclDsrMonthHistoryRow {
  month: string; // YYYY-MM
  daysRecorded: number;
  totalReceipts: number;
  totalActualSales: number;
  totalMeterSales: number;
  totalPumpTesting: number;
  totalVariation: number;
  lastClosingStock: number;
}

export interface BpclDsrMonthResponse {
  year: number;
  month: number; // 1-12
  product: string;
  prevMonthClosingStock: number | null;
  prevMonthLastDate: string | null;
  rows: BpclDsrRow[];
  monthsHistory: BpclDsrMonthHistoryRow[];
  auditLogs: BpclDsrAuditLog[];
}

// ---------- Independent BPCL 14-Column Density Register Module ----------
export type BpclDensityProduct = 'EBMS' | 'HSD';

export interface BpclDensityRow {
  id: string;
  date: string; // YYYY-MM-DD (Col 1)
  product: BpclDensityProduct;
  tankNo: string; // e.g. 'Tank 1', 'Tank 2', or custom tank
  entrySeq: number; // 1 = primary daily row (morning + receipt + decant), 2+ = additional receipt rows on same date
  // A. Morning Density Observed (Cols 2-4)
  morningDensity: number | null; // Col 2
  morningTemp: number | null; // Col 3
  morningDensity15C: number | null; // Col 4 (Manual entry preserved)
  // B. Receipts (Cols 5-8)
  invoiceNumber: string; // Col 5
  receiptQty: number | null; // Col 6 (Litres)
  receiptObservedDensity: number | null; // Col 7
  receiptTemp: number | null; // Col 8
  // C. As Per Cash Memo (Cols 9-11)
  receiptDensity15C: number | null; // Col 9 (Density Converted to 15°C)
  cashMemoDensity15C: number | null; // Col 10 (Density at 15°C)
  densityDifference: number | null; // Col 11 = Col 9 - Col 10 (Auto)
  // D. After Decantation Density (Cols 12-14)
  afterDecantDensity: number | null; // Col 12
  afterDecantTemp: number | null; // Col 13
  afterDecantDensity15C: number | null; // Col 14
  after50LitresSold: boolean; // Special rule: "To be recorded after selling 50 litres." (never auto-marked)
  remarks: string;
  exists?: boolean;
  updatedBy?: string;
  updatedAt?: string;
}

export interface BpclDensityAuditLog {
  id: string;
  entryId: string;
  date: string;
  product: BpclDensityProduct;
  tankNo: string;
  action: 'create' | 'update' | 'delete';
  summary: string;
  updatedBy: string;
  createdAt: string;
}

export interface BpclDensityMonthHistoryRow {
  month: string; // YYYY-MM
  entriesCount: number;
  receiptCount: number;
  totalReceiptQty: number;
}

export interface BpclDensityMonthResponse {
  year: number;
  month: number;
  product: BpclDensityProduct;
  tankNo: string;
  availableTanks: string[];
  rows: BpclDensityRow[];
  monthsHistory: BpclDensityMonthHistoryRow[];
  auditLogs: BpclDensityAuditLog[];
}

// ---------- Integrated Master Dashboard Snapshot & Smart Alerts ----------
export interface IntegrationAlertItem {
  id: string;
  severity: 'error' | 'warning' | 'info';
  module: string;
  message: string;
}

export interface IntegratedDashboardSnapshot {
  date: string;
  dailyMsSales: number;
  dailyMsLitres: number;
  dailyHsdSales: number;
  dailyHsdLitres: number;
  totalSales: number;
  totalCreditBills: number;
  totalCreditOutstanding: number;
  phonePeTotal: number;
  pineLabsPosTotal: number;
  ufillTotal: number;
  bankEntryTotal: number;
  alpTotal: number;
  expensesTotal: number;
  dailyNetBalance: number;
  receivedCash: number;
  shortageExcess: number;
  reconciliationStatus: DifferenceStatus;
  ebmsStock: {
    date: string | null;
    closingStock: number;
    totalDipStock: number;
    variation: number;
    actualSales: number;
    totalMeterSales: number;
  };
  hsdStock: {
    date: string | null;
    closingStock: number;
    totalDipStock: number;
    variation: number;
    actualSales: number;
    totalMeterSales: number;
  };
  pumpStatus: {
    msEntered: number;
    msTotal: number;
    hsdEntered: number;
    hsdTotal: number;
    phonePeSaved: boolean;
    ebmsDsrSynced: boolean;
    hsdDsrSynced: boolean;
  };
  alerts: IntegrationAlertItem[];
}
