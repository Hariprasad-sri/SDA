import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import path from 'node:path';
import { daysInCalendarMonth, shiftCalendarDate } from '../shared/dates.js';
import { registerSqliteCheckpointHook } from './persistence.js';
import type {
  AdBlueEntry,
  AdBluePaymentMode,
  AlpEntry,
  AlpPaymentMode,
  BankEntry,
  BankEntryType,
  BillFuelType,
  BpclDensityAuditLog,
  BpclDensityMonthHistoryRow,
  BpclDensityMonthResponse,
  BpclDensityProduct,
  BpclDensityRow,
  BpclDsrAuditLog,
  BpclDsrMonthHistoryRow,
  BpclDsrMonthResponse,
  BpclDsrRow,
  BunkExpenseCategory,
  BunkExpenseEntry,
  BunkSettings,
  CalculatedStaffSalaryEntry,
  CreditBillEntry,
  DailyAccountRecord,
  DailyReconciliationModulesSnapshot,
  DailyWizardModuleSnapshot,
  DailyWizardRecord,
  DailyWizardTransportBill,
  DensityCheckType,
  DensityEntry,
  DigitalUFillEntry,
  DigitalUFillPaymentMode,
  DsrRecord,
  EbBillEntry,
  EbBillStatus,
  ExpenseEntry,
  FuelNozzleEntry,
  FuelTank,
  FuelType,
  IntegratedDashboardSnapshot,
  IntegrationAlertItem,
  LoadInvoiceEntry,
  LoadInvoiceFuelType,
  LubricantEntry,
  MaintenanceExpenseSummary,
  MonthlyPineLabsPosSummaryRow,
  OtherReceiptEntry,
  PaymentMode,
  PhonePeSettlementCalcEntry,
  PineLabsPosEntry,
  PineLabsPosPaymentMode,
  PineLabsPosStats,
  StaffMember,
  StaffSalaryEntry,
  TankEntry,
  TankStatusRecord,
  TankStockHistoryEntry,
  TransportCreditBillRecord,
  TransportLedgerEntry,
  TransportLedgerResponse,
  TransportPaymentRecord,
  TransportProfile,
  TransportSummaryRow,
  UFillEntry,
  YolaEntryType,
  YolaLedgerEntry,
  YolaLedgerResponse,
  YolaSettings,
  CalculatedYolaLedgerRow,
} from '../shared/types.js';
import { YOLA_DEDICATED_TRANSPORT_ID } from '../shared/types.js';
import {
  calculateAutoDailyReconciliation,
  calculateCreditBill,
  calculateDailySummary,
  calculatePhonePeSettlementCalc,
  round2,
} from '../shared/calculations.js';

const DATA_DIR = path.resolve(process.cwd(), 'data');
if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}

export const INVOICE_UPLOADS_DIR = path.join(DATA_DIR, 'uploads', 'invoices');
if (!fs.existsSync(INVOICE_UPLOADS_DIR)) {
  fs.mkdirSync(INVOICE_UPLOADS_DIR, { recursive: true });
}

export const DB_PATH = path.join(DATA_DIR, 'shridevi_agency.db');

// Bootstrap from bundled seed database on fresh cloud deploys when local DB does not exist yet
if (!fs.existsSync(DB_PATH)) {
  const seedDbPath = path.resolve(process.cwd(), 'server', 'seed-data', 'shridevi_agency.db');
  if (fs.existsSync(seedDbPath)) {
    fs.copyFileSync(seedDbPath, DB_PATH);
  }
}

export const db = new DatabaseSync(DB_PATH);

registerSqliteCheckpointHook(() => {
  const ckpt = db.prepare('PRAGMA wal_checkpoint(TRUNCATE)').get() as
    | { busy?: number; log?: number; checkpointed?: number }
    | undefined;
  if (ckpt && Number(ckpt.busy) > 0) {
    console.warn('[Persistence] SQLite WAL checkpoint reported busy readers/writers:', ckpt);
  }
});
db.exec('PRAGMA journal_mode = WAL;');
db.exec('PRAGMA foreign_keys = ON;');

export const DEFAULT_SETTINGS: BunkSettings = {
  bunkName: 'Shridevi Agency',
  subtitle: 'Petrol & Diesel Bunk – Daily Accounts',
  address: 'Main Highway Road, Near Bus Stand, Karnataka',
  phone: '+91 98450 12345',
  gstNumber: '29AABCS1429B1Z5',
  dealerCode: 'SDA-PB-0421',
  defaultMsPrice: 102.86,
  defaultHsdPrice: 88.94,
  defaultTwoTRate: 38.0,
  defaultAdBlueRate: 62.0,
  adBlueLowStockThreshold: 120,
  includeMaintenanceInDailyClosing: true,
  lubricantPresets: [
    { id: 'lub-1', name: 'MAK 4T Plus 20W-40 (900ml)', defaultRate: 385 },
    { id: 'lub-2', name: 'MAK 4T Scootek 10W-30 (800ml)', defaultRate: 360 },
    { id: 'lub-3', name: 'Servo Super 20W-40 (1L)', defaultRate: 410 },
    { id: 'lub-4', name: 'Diesel Engine Oil 15W-40 (1L)', defaultRate: 440 },
    { id: 'lub-5', name: 'Gear Oil EP 90 (1L)', defaultRate: 390 },
    { id: 'lub-6', name: 'Coolant Ready-Mix (1L)', defaultRate: 260 },
    { id: 'lub-7', name: 'Multi-Purpose Grease (500g)', defaultRate: 215 },
    { id: 'lub-8', name: 'Distilled Battery Water (1L)', defaultRate: 45 },
  ],
};

export function initDatabase(): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      username TEXT UNIQUE NOT NULL,
      password_hash TEXT NOT NULL,
      full_name TEXT NOT NULL,
      role TEXT NOT NULL DEFAULT 'Admin',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS sessions (
      token TEXT PRIMARY KEY,
      user_id INTEGER NOT NULL,
      expires_at TEXT NOT NULL,
      created_at TEXT NOT NULL,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS app_settings (
      key TEXT PRIMARY KEY,
      value_json TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS daily_accounts (
      date TEXT PRIMARY KEY,
      cash_sales REAL NOT NULL DEFAULT 0,
      two_t_opening REAL NOT NULL DEFAULT 0,
      two_t_closing REAL NOT NULL DEFAULT 0,
      two_t_sold REAL NOT NULL DEFAULT 0,
      two_t_mode TEXT NOT NULL DEFAULT 'stock',
      two_t_rate REAL NOT NULL DEFAULT 0,
      closing_remarks TEXT NOT NULL DEFAULT '',
      is_closed INTEGER NOT NULL DEFAULT 0,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS fuel_readings (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      date TEXT NOT NULL,
      nozzle_code TEXT NOT NULL,
      fuel_type TEXT NOT NULL,
      sort_order INTEGER NOT NULL DEFAULT 0,
      opening_meter REAL NOT NULL DEFAULT 0,
      closing_meter REAL NOT NULL DEFAULT 0,
      price_per_litre REAL NOT NULL DEFAULT 0,
      FOREIGN KEY (date) REFERENCES daily_accounts(date) ON DELETE CASCADE
    );
    CREATE INDEX IF NOT EXISTS idx_fuel_readings_date ON fuel_readings(date);

    CREATE TABLE IF NOT EXISTS lubricant_sales (
      id TEXT PRIMARY KEY,
      date TEXT NOT NULL,
      product_name TEXT NOT NULL,
      opening_stock REAL NOT NULL DEFAULT 0,
      closing_stock REAL NOT NULL DEFAULT 0,
      quantity_sold REAL NOT NULL DEFAULT 0,
      rate REAL NOT NULL DEFAULT 0,
      FOREIGN KEY (date) REFERENCES daily_accounts(date) ON DELETE CASCADE
    );
    CREATE INDEX IF NOT EXISTS idx_lubricant_sales_date ON lubricant_sales(date);

    CREATE TABLE IF NOT EXISTS credit_bills (
      id TEXT PRIMARY KEY,
      date TEXT NOT NULL,
      customer_name TEXT NOT NULL,
      vehicle_number TEXT NOT NULL DEFAULT '',
      bill_number TEXT NOT NULL DEFAULT '',
      fuel_type TEXT NOT NULL DEFAULT 'HSD',
      quantity REAL NOT NULL DEFAULT 0,
      rate_per_litre REAL NOT NULL DEFAULT 0,
      amount_received REAL NOT NULL DEFAULT 0,
      remarks TEXT NOT NULL DEFAULT '',
      FOREIGN KEY (date) REFERENCES daily_accounts(date) ON DELETE CASCADE
    );
    CREATE INDEX IF NOT EXISTS idx_credit_bills_date ON credit_bills(date);
    CREATE INDEX IF NOT EXISTS idx_credit_bills_customer ON credit_bills(customer_name);

    CREATE TABLE IF NOT EXISTS alp_entries (
      id TEXT PRIMARY KEY,
      date TEXT NOT NULL,
      customer_name TEXT NOT NULL,
      vehicle_number TEXT NOT NULL DEFAULT '',
      bill_number TEXT NOT NULL DEFAULT '',
      fuel_type TEXT NOT NULL DEFAULT 'HSD',
      quantity REAL NOT NULL DEFAULT 0,
      rate_per_litre REAL NOT NULL DEFAULT 0,
      amount_received REAL NOT NULL DEFAULT 0,
      payment_mode TEXT NOT NULL DEFAULT 'Cash',
      remarks TEXT NOT NULL DEFAULT '',
      FOREIGN KEY (date) REFERENCES daily_accounts(date) ON DELETE CASCADE
    );
    CREATE INDEX IF NOT EXISTS idx_alp_entries_date ON alp_entries(date);

    CREATE TABLE IF NOT EXISTS adblue_sales (
      date TEXT PRIMARY KEY,
      opening_stock REAL NOT NULL DEFAULT 0,
      stock_received REAL NOT NULL DEFAULT 0,
      closing_stock REAL NOT NULL DEFAULT 0,
      rate REAL NOT NULL DEFAULT 62,
      payment_mode TEXT NOT NULL DEFAULT 'Cash',
      remarks TEXT NOT NULL DEFAULT '',
      FOREIGN KEY (date) REFERENCES daily_accounts(date) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS daily_expenses (
      id TEXT PRIMARY KEY,
      date TEXT NOT NULL,
      category TEXT NOT NULL,
      description TEXT NOT NULL,
      amount REAL NOT NULL DEFAULT 0,
      payment_mode TEXT NOT NULL DEFAULT 'Cash',
      remarks TEXT NOT NULL DEFAULT '',
      FOREIGN KEY (date) REFERENCES daily_accounts(date) ON DELETE CASCADE
    );
    CREATE INDEX IF NOT EXISTS idx_daily_expenses_date ON daily_expenses(date);

    CREATE TABLE IF NOT EXISTS ufill_entries (
      id TEXT PRIMARY KEY,
      date TEXT NOT NULL,
      amount REAL NOT NULL DEFAULT 0,
      reference_number TEXT NOT NULL DEFAULT '',
      remarks TEXT NOT NULL DEFAULT '',
      FOREIGN KEY (date) REFERENCES daily_accounts(date) ON DELETE CASCADE
    );
    CREATE INDEX IF NOT EXISTS idx_ufill_entries_date ON ufill_entries(date);

    CREATE TABLE IF NOT EXISTS other_receipts (
      id TEXT PRIMARY KEY,
      date TEXT NOT NULL,
      description TEXT NOT NULL,
      amount REAL NOT NULL DEFAULT 0,
      reference_number TEXT NOT NULL DEFAULT '',
      remarks TEXT NOT NULL DEFAULT '',
      FOREIGN KEY (date) REFERENCES daily_accounts(date) ON DELETE CASCADE
    );
    CREATE INDEX IF NOT EXISTS idx_other_receipts_date ON other_receipts(date);

    CREATE TABLE IF NOT EXISTS settlements (
      date TEXT NOT NULL,
      provider TEXT NOT NULL, -- 'pine_labs' | 'phonepe'
      yesterday_sales REAL NOT NULL DEFAULT 0,
      yesterday_received REAL NOT NULL DEFAULT 0,
      today_sales REAL NOT NULL DEFAULT 0,
      today_received REAL NOT NULL DEFAULT 0,
      charges REAL NOT NULL DEFAULT 0,
      remarks TEXT NOT NULL DEFAULT '',
      PRIMARY KEY (date, provider),
      FOREIGN KEY (date) REFERENCES daily_accounts(date) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS phonepe_settlement_calc (
      date TEXT PRIMARY KEY,
      phonepe_settlement REAL NOT NULL DEFAULT 0,
      upi_yesterday REAL NOT NULL DEFAULT 0,
      card_yesterday REAL NOT NULL DEFAULT 0,
      upi_today REAL NOT NULL DEFAULT 0,
      card_today REAL NOT NULL DEFAULT 0,
      remarks TEXT NOT NULL DEFAULT '',
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS bank_entries (
      id TEXT PRIMARY KEY,
      date TEXT NOT NULL,
      bank_name TEXT NOT NULL,
      entry_type TEXT NOT NULL DEFAULT 'Deposit',
      amount REAL NOT NULL DEFAULT 0,
      reference_number TEXT NOT NULL DEFAULT '',
      remarks TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_bank_entries_date ON bank_entries(date);

    CREATE TABLE IF NOT EXISTS digital_ufill_entries (
      id TEXT PRIMARY KEY,
      date TEXT NOT NULL,
      amount REAL NOT NULL DEFAULT 0,
      payment_mode TEXT NOT NULL DEFAULT 'UPI',
      reference_number TEXT NOT NULL DEFAULT '',
      remarks TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_digital_ufill_date ON digital_ufill_entries(date);

    CREATE TABLE IF NOT EXISTS tank_status_logs (
      date TEXT PRIMARY KEY,
      tanks_json TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS fuel_tanks (
      id TEXT PRIMARY KEY,
      tank_name TEXT NOT NULL,
      fuel_type TEXT NOT NULL DEFAULT 'MS',
      capacity_litres REAL NOT NULL DEFAULT 20000,
      current_stock REAL NOT NULL DEFAULT 0,
      low_stock_threshold REAL NOT NULL DEFAULT 4000,
      sort_order INTEGER NOT NULL DEFAULT 0,
      last_updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS tank_stock_history (
      id TEXT PRIMARY KEY,
      date TEXT NOT NULL,
      tank_id TEXT NOT NULL,
      tank_name TEXT NOT NULL,
      fuel_type TEXT NOT NULL,
      opening_stock REAL NOT NULL DEFAULT 0,
      fuel_received REAL NOT NULL DEFAULT 0,
      stock_adjustment REAL NOT NULL DEFAULT 0,
      closing_stock REAL NOT NULL DEFAULT 0,
      remarks TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL,
      FOREIGN KEY (tank_id) REFERENCES fuel_tanks(id) ON DELETE CASCADE
    );
    CREATE INDEX IF NOT EXISTS idx_tank_history_date ON tank_stock_history(date);
    CREATE INDEX IF NOT EXISTS idx_tank_history_tank ON tank_stock_history(tank_id);

    CREATE TABLE IF NOT EXISTS density_logs (
      id TEXT PRIMARY KEY,
      date TEXT NOT NULL,
      fuel_type TEXT NOT NULL DEFAULT 'MS',
      check_type TEXT NOT NULL DEFAULT 'Morning Check',
      observed_density REAL NOT NULL DEFAULT 0,
      observed_temp REAL NOT NULL DEFAULT 0,
      density_at_15c REAL NOT NULL DEFAULT 0,
      invoice_density REAL NOT NULL DEFAULT 0,
      tt_number TEXT NOT NULL DEFAULT '',
      remarks TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_density_logs_date ON density_logs(date);

    CREATE TABLE IF NOT EXISTS dsr_records (
      date TEXT PRIMARY KEY,
      ms_opening REAL NOT NULL DEFAULT 0,
      ms_load REAL NOT NULL DEFAULT 0,
      ms_invoice TEXT NOT NULL DEFAULT '',
      ms_tt TEXT NOT NULL DEFAULT '',
      ms_testing REAL NOT NULL DEFAULT 0,
      ms_dip REAL NOT NULL DEFAULT 0,
      hsd_opening REAL NOT NULL DEFAULT 0,
      hsd_load REAL NOT NULL DEFAULT 0,
      hsd_invoice TEXT NOT NULL DEFAULT '',
      hsd_tt TEXT NOT NULL DEFAULT '',
      hsd_testing REAL NOT NULL DEFAULT 0,
      hsd_dip REAL NOT NULL DEFAULT 0,
      remarks TEXT NOT NULL DEFAULT '',
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS bunk_expenses (
      id TEXT PRIMARY KEY,
      date TEXT NOT NULL,
      category TEXT NOT NULL DEFAULT 'General Bunk Expense',
      description TEXT NOT NULL,
      vendor_name TEXT NOT NULL DEFAULT '',
      amount REAL NOT NULL DEFAULT 0,
      payment_mode TEXT NOT NULL DEFAULT 'Cash',
      reference_number TEXT NOT NULL DEFAULT '',
      remarks TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_bunk_expenses_date ON bunk_expenses(date);

    CREATE TABLE IF NOT EXISTS staff_members (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      role TEXT NOT NULL DEFAULT 'Pump Attendant',
      phone TEXT NOT NULL DEFAULT '',
      base_salary REAL NOT NULL DEFAULT 0,
      is_active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS staff_salary_entries (
      id TEXT PRIMARY KEY,
      date TEXT NOT NULL,
      staff_id TEXT NOT NULL DEFAULT '',
      staff_name TEXT NOT NULL,
      salary_month TEXT NOT NULL,
      total_salary REAL NOT NULL DEFAULT 0,
      advance_paid REAL NOT NULL DEFAULT 0,
      amount_paid_today REAL NOT NULL DEFAULT 0,
      payment_mode TEXT NOT NULL DEFAULT 'Cash',
      remarks TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_staff_salary_date ON staff_salary_entries(date);
    CREATE INDEX IF NOT EXISTS idx_staff_salary_month ON staff_salary_entries(salary_month);

    CREATE TABLE IF NOT EXISTS eb_bills (
      id TEXT PRIMARY KEY,
      date TEXT NOT NULL,
      billing_month TEXT NOT NULL,
      consumer_number TEXT NOT NULL DEFAULT '',
      bill_amount REAL NOT NULL DEFAULT 0,
      due_date TEXT NOT NULL DEFAULT '',
      paid_date TEXT NOT NULL DEFAULT '',
      payment_mode TEXT NOT NULL DEFAULT 'Bank',
      transaction_ref TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL DEFAULT 'Pending',
      remarks TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_eb_bills_month ON eb_bills(billing_month);
    CREATE INDEX IF NOT EXISTS idx_eb_bills_paid_date ON eb_bills(paid_date);

    CREATE TABLE IF NOT EXISTS load_invoices (
      id TEXT PRIMARY KEY,
      invoice_date TEXT NOT NULL,
      invoice_number TEXT NOT NULL,
      supplier_name TEXT NOT NULL,
      fuel_type TEXT NOT NULL DEFAULT 'MS',
      quantity_litres REAL NOT NULL DEFAULT 0,
      invoice_amount REAL NOT NULL DEFAULT 0,
      vehicle_number TEXT NOT NULL DEFAULT '',
      file_name TEXT NOT NULL DEFAULT '',
      stored_file_name TEXT NOT NULL DEFAULT '',
      file_mime TEXT NOT NULL DEFAULT '',
      file_size INTEGER NOT NULL DEFAULT 0,
      remarks TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_load_invoices_date ON load_invoices(invoice_date);
    CREATE INDEX IF NOT EXISTS idx_load_invoices_number ON load_invoices(invoice_number);

    CREATE TABLE IF NOT EXISTS daily_accounts_wizard (
      date TEXT PRIMARY KEY,
      data_json TEXT NOT NULL,
      is_finalized INTEGER NOT NULL DEFAULT 0,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS transports (
      id TEXT PRIMARY KEY,
      name TEXT UNIQUE NOT NULL,
      contact_person TEXT NOT NULL DEFAULT '',
      phone TEXT NOT NULL DEFAULT '',
      vehicle_numbers TEXT NOT NULL DEFAULT '',
      address TEXT NOT NULL DEFAULT '',
      opening_balance REAL NOT NULL DEFAULT 0,
      is_active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS transport_credit_bills (
      id TEXT PRIMARY KEY,
      date TEXT NOT NULL,
      transport_id TEXT NOT NULL,
      transport_name TEXT NOT NULL,
      bill_amount REAL NOT NULL DEFAULT 0,
      daily_account_ref TEXT NOT NULL DEFAULT '',
      remarks TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL,
      FOREIGN KEY (transport_id) REFERENCES transports(id) ON DELETE CASCADE
    );
    CREATE INDEX IF NOT EXISTS idx_tcb_transport ON transport_credit_bills(transport_id);
    CREATE INDEX IF NOT EXISTS idx_tcb_date ON transport_credit_bills(date);
    CREATE INDEX IF NOT EXISTS idx_tcb_daily_ref ON transport_credit_bills(daily_account_ref);

    CREATE TABLE IF NOT EXISTS transport_payments (
      id TEXT PRIMARY KEY,
      date TEXT NOT NULL,
      transport_id TEXT NOT NULL,
      transport_name TEXT NOT NULL,
      amount REAL NOT NULL DEFAULT 0,
      payment_mode TEXT NOT NULL DEFAULT 'Cash',
      reference_number TEXT NOT NULL DEFAULT '',
      remarks TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL,
      FOREIGN KEY (transport_id) REFERENCES transports(id) ON DELETE CASCADE
    );
    CREATE INDEX IF NOT EXISTS idx_tp_transport ON transport_payments(transport_id);
    CREATE INDEX IF NOT EXISTS idx_tp_date ON transport_payments(date);

    CREATE TABLE IF NOT EXISTS yola_ledger_entries (
      id TEXT PRIMARY KEY,
      date TEXT NOT NULL,
      entry_type TEXT NOT NULL DEFAULT 'bill',
      bill_number TEXT NOT NULL DEFAULT '',
      vehicle_number TEXT NOT NULL DEFAULT '',
      litres REAL NOT NULL DEFAULT 0,
      rate REAL NOT NULL DEFAULT 0,
      amount REAL NOT NULL DEFAULT 0,
      received_amount REAL NOT NULL DEFAULT 0,
      remarks TEXT NOT NULL DEFAULT '',
      daily_account_ref TEXT NOT NULL DEFAULT '',
      sort_order INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_yola_date ON yola_ledger_entries(date);
    CREATE INDEX IF NOT EXISTS idx_yola_daily_ref ON yola_ledger_entries(daily_account_ref);

    CREATE TABLE IF NOT EXISTS pine_labs_pos_entries (
      id TEXT PRIMARY KEY,
      date TEXT NOT NULL,
      amount REAL NOT NULL DEFAULT 0,
      payment_mode TEXT NOT NULL DEFAULT 'Debit Card',
      transaction_ref TEXT NOT NULL DEFAULT '',
      settlement_ref TEXT NOT NULL DEFAULT '',
      remarks TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_plpos_date ON pine_labs_pos_entries(date);
    CREATE INDEX IF NOT EXISTS idx_plpos_txref ON pine_labs_pos_entries(transaction_ref);

    CREATE TABLE IF NOT EXISTS bpcl_dsr_entries (
      date TEXT NOT NULL,
      product TEXT NOT NULL DEFAULT 'EBMS',
      opening_stock REAL NOT NULL DEFAULT 0,
      opening_stock_override INTEGER NOT NULL DEFAULT 0,
      opening_stock_override_reason TEXT NOT NULL DEFAULT '',
      receipts REAL NOT NULL DEFAULT 0,
      actual_sales REAL NOT NULL DEFAULT 0,
      tank1_dip REAL NOT NULL DEFAULT 0,
      tank1_stock REAL NOT NULL DEFAULT 0,
      tank2_dip REAL NOT NULL DEFAULT 0,
      tank2_stock REAL NOT NULL DEFAULT 0,
      tank3_dip REAL NOT NULL DEFAULT 0,
      tank3_stock REAL NOT NULL DEFAULT 0,
      pump1_opening REAL NOT NULL DEFAULT 0,
      pump1_sales REAL NOT NULL DEFAULT 0,
      pump2_opening REAL NOT NULL DEFAULT 0,
      pump2_sales REAL NOT NULL DEFAULT 0,
      pump3_opening REAL NOT NULL DEFAULT 0,
      pump3_sales REAL NOT NULL DEFAULT 0,
      pump4_opening REAL NOT NULL DEFAULT 0,
      pump4_sales REAL NOT NULL DEFAULT 0,
      pump5_opening REAL NOT NULL DEFAULT 0,
      pump5_sales REAL NOT NULL DEFAULT 0,
      pump_testing REAL NOT NULL DEFAULT 0,
      water_dip REAL NOT NULL DEFAULT 0,
      remarks TEXT NOT NULL DEFAULT '',
      updated_by TEXT NOT NULL DEFAULT 'admin',
      updated_at TEXT NOT NULL,
      PRIMARY KEY (date, product)
    );
    CREATE INDEX IF NOT EXISTS idx_bpcl_dsr_ym ON bpcl_dsr_entries(product, date);

    CREATE TABLE IF NOT EXISTS bpcl_dsr_audit_logs (
      id TEXT PRIMARY KEY,
      date TEXT NOT NULL,
      product TEXT NOT NULL DEFAULT 'EBMS',
      action TEXT NOT NULL,
      summary TEXT NOT NULL DEFAULT '',
      reason TEXT NOT NULL DEFAULT '',
      updated_by TEXT NOT NULL DEFAULT 'admin',
      created_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_bpcl_dsr_audit_date ON bpcl_dsr_audit_logs(product, date, created_at);

    CREATE TABLE IF NOT EXISTS bpcl_density_entries (
      id TEXT PRIMARY KEY,
      date TEXT NOT NULL,
      product TEXT NOT NULL DEFAULT 'EBMS',
      tank_no TEXT NOT NULL DEFAULT 'Tank 1',
      entry_seq INTEGER NOT NULL DEFAULT 1,
      morning_density REAL,
      morning_temp REAL,
      morning_density_15c REAL,
      invoice_number TEXT NOT NULL DEFAULT '',
      receipt_qty REAL,
      receipt_observed_density REAL,
      receipt_temp REAL,
      receipt_density_15c REAL,
      cash_memo_density_15c REAL,
      after_decant_density REAL,
      after_decant_temp REAL,
      after_decant_density_15c REAL,
      after_50l_sold INTEGER NOT NULL DEFAULT 0,
      remarks TEXT NOT NULL DEFAULT '',
      updated_by TEXT NOT NULL DEFAULT 'admin',
      updated_at TEXT NOT NULL,
      UNIQUE (date, product, tank_no, entry_seq)
    );
    CREATE INDEX IF NOT EXISTS idx_bpcl_dens_lookup ON bpcl_density_entries(product, tank_no, date, entry_seq);

    CREATE TABLE IF NOT EXISTS bpcl_density_audit_logs (
      id TEXT PRIMARY KEY,
      entry_id TEXT NOT NULL DEFAULT '',
      date TEXT NOT NULL,
      product TEXT NOT NULL DEFAULT 'EBMS',
      tank_no TEXT NOT NULL DEFAULT 'Tank 1',
      action TEXT NOT NULL,
      summary TEXT NOT NULL DEFAULT '',
      updated_by TEXT NOT NULL DEFAULT 'admin',
      created_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_bpcl_dens_audit ON bpcl_density_audit_logs(product, tank_no, date, created_at);

    CREATE TABLE IF NOT EXISTS credit_bill_audit_logs (
      id TEXT PRIMARY KEY,
      credit_bill_id TEXT NOT NULL,
      transport_id TEXT NOT NULL DEFAULT '',
      transport_name TEXT NOT NULL DEFAULT '',
      date TEXT NOT NULL,
      action TEXT NOT NULL,
      summary TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_cb_audit_date ON credit_bill_audit_logs(date, created_at);
  `);

  // Safe migration: ensure credit_bills has transport_id column for direct customer ID linking
  try {
    const cbCols = db.prepare('PRAGMA table_info(credit_bills)').all() as Array<{ name: string }>;
    if (!cbCols.some((c) => c.name === 'transport_id')) {
      db.exec("ALTER TABLE credit_bills ADD COLUMN transport_id TEXT NOT NULL DEFAULT ''");
    }
  } catch {
    // ignore if already present
  }

  const existingSettings = db
    .prepare('SELECT value_json FROM app_settings WHERE key = ?')
    .get('bunk_settings') as { value_json: string } | undefined;

  if (!existingSettings) {
    db.prepare(
      'INSERT INTO app_settings (key, value_json, updated_at) VALUES (?, ?, ?)'
    ).run('bunk_settings', JSON.stringify(DEFAULT_SETTINGS), new Date().toISOString());
  }

  // Safe migrations for existing SQLite databases: add Excel ledger columns to transports & transport_credit_bills
  const ensureColumn = (table: string, col: string, def: string) => {
    const cols = db.prepare(`PRAGMA table_info(${table})`).all() as Array<{ name: string }>;
    if (!cols.some((c) => c.name === col)) {
      db.exec(`ALTER TABLE ${table} ADD COLUMN ${col} ${def}`);
    }
  };
  ensureColumn('transports', 'default_rate', 'REAL NOT NULL DEFAULT 99.9');
  ensureColumn('transports', 'whatsapp_phone', "TEXT NOT NULL DEFAULT ''");
  ensureColumn('transport_credit_bills', 'bill_number', "TEXT NOT NULL DEFAULT ''");
  ensureColumn('transport_credit_bills', 'vehicle_number', "TEXT NOT NULL DEFAULT ''");
  ensureColumn('transport_credit_bills', 'litres', 'REAL NOT NULL DEFAULT 0');
  ensureColumn('transport_credit_bills', 'rate', 'REAL NOT NULL DEFAULT 0');

  ensureDefaultFuelTanks();
  ensureDefaultStaffMembers();
  ensureDefaultTransports();
}

const DEFAULT_TRANSPORTS: Array<Omit<TransportProfile, 'createdAt'>> = [
  {
    id: 'tr-yola',
    name: 'Yola Logistics',
    contactPerson: 'Yola Logistics',
    phone: '',
    whatsappPhone: '',
    vehicleNumbers:
      'TN 47 BC 6232, TN 47 BC 9551, TN 47 BD 0679, TN 47 BE 2437, TN 47 BC 6526, TN 47 BE 2445, TN 47 BE 3064, TN 47 BE 2520, TN 52 B 6105',
    address: '',
    openingBalance: 0,
    defaultRate: 99.9,
    isActive: true,
  },
  { id: 'tr-1', name: 'Sri Balaji Logistics', contactPerson: 'Venkatesh Rao', phone: '9845112233', whatsappPhone: '9845112233', vehicleNumbers: 'KA-01-AG-4421, KA-01-AG-4422', address: 'Peenya Industrial Area', openingBalance: 0, defaultRate: 99.9, isActive: true },
  { id: 'tr-2', name: 'VRL Highway Carriers', contactPerson: 'Praveen Kulkarni', phone: '9845223344', whatsappPhone: '9845223344', vehicleNumbers: 'KA-25-C-8812', address: 'Hubli Highway Yard', openingBalance: 0, defaultRate: 99.9, isActive: true },
  { id: 'tr-3', name: 'Nandi Infra Projects', contactPerson: 'Harish Gowda', phone: '9845334455', whatsappPhone: '9845334455', vehicleNumbers: 'KA-04-MN-2290', address: 'Devanahalli Site', openingBalance: 0, defaultRate: 99.9, isActive: true },
  { id: 'tr-4', name: 'Kaveri Earthmovers', contactPerson: 'Manjunath', phone: '9845445566', whatsappPhone: '9845445566', vehicleNumbers: 'KA-51-B-7740', address: 'Mysore Road', openingBalance: 0, defaultRate: 99.9, isActive: true },
];

export function ensureDefaultTransports(): void {
  const seeded = db
    .prepare('SELECT value_json FROM app_settings WHERE key = ?')
    .get('transports_seeded_v2') as { value_json: string } | undefined;
  if (seeded) return;

  const now = new Date().toISOString();
  const ins = db.prepare(
    `INSERT OR IGNORE INTO transports (
      id, name, contact_person, phone, whatsapp_phone, vehicle_numbers, address, opening_balance, default_rate, is_active, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  );

  // One-time seed: ensure Yola Logistics exists on existing databases too
  const hasYola = db
    .prepare("SELECT id FROM transports WHERE LOWER(TRIM(name)) = 'yola logistics'")
    .get() as { id: string } | undefined;
  if (!hasYola) {
    const yola = DEFAULT_TRANSPORTS[0];
    ins.run(
      yola.id,
      yola.name,
      yola.contactPerson,
      yola.phone,
      yola.whatsappPhone || '',
      yola.vehicleNumbers,
      yola.address,
      yola.openingBalance,
      yola.defaultRate ?? 99.9,
      1,
      now
    );
  }

  const row = db.prepare('SELECT COUNT(*) as cnt FROM transports').get() as { cnt: number };
  if (row.cnt <= 1) {
    for (const t of DEFAULT_TRANSPORTS) {
      ins.run(
        t.id,
        t.name,
        t.contactPerson,
        t.phone,
        t.whatsappPhone || t.phone || '',
        t.vehicleNumbers,
        t.address,
        t.openingBalance,
        t.defaultRate ?? 99.9,
        1,
        now
      );
    }
  }

  db.prepare(
    `INSERT OR REPLACE INTO app_settings (key, value_json, updated_at)
     VALUES ('transports_seeded_v2', '{"seeded":true}', ?)`
  ).run(now);
}

const DEFAULT_STAFF_MEMBERS: Array<Omit<StaffMember, 'createdAt'>> = [
  { id: 'staff-1', name: 'Ramesh Kumar', role: 'Shift Supervisor', phone: '9845011223', baseSalary: 18000, isActive: true },
  { id: 'staff-2', name: 'Suresh Gowda', role: 'Pump Attendant', phone: '9845022334', baseSalary: 13500, isActive: true },
  { id: 'staff-3', name: 'Mahesh Naik', role: 'Pump Attendant', phone: '9845033445', baseSalary: 13500, isActive: true },
  { id: 'staff-4', name: 'Prakash Shetty', role: 'Night Attendant', phone: '9845044556', baseSalary: 14000, isActive: true },
];

export function ensureDefaultStaffMembers(): void {
  const row = db.prepare('SELECT COUNT(*) as cnt FROM staff_members').get() as { cnt: number };
  if (row.cnt > 0) return;
  const now = new Date().toISOString();
  const ins = db.prepare(
    'INSERT INTO staff_members (id, name, role, phone, base_salary, is_active, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)'
  );
  for (const s of DEFAULT_STAFF_MEMBERS) {
    ins.run(s.id, s.name, s.role, s.phone, s.baseSalary, s.isActive ? 1 : 0, now);
  }
}

const DEFAULT_FUEL_TANKS: Array<Omit<FuelTank, 'lastUpdatedAt'>> = [
  { id: 'ms-tank-1', tankName: 'MS Tank', fuelType: 'MS', capacityLitres: 20000, currentStock: 14250, lowStockThreshold: 4000, sortOrder: 1 },
  { id: 'hsd-tank-1', tankName: 'HSD Tank', fuelType: 'HSD', capacityLitres: 25000, currentStock: 19600, lowStockThreshold: 5000, sortOrder: 2 },
];

export function ensureDefaultFuelTanks(): void {
  const row = db.prepare('SELECT COUNT(*) as cnt FROM fuel_tanks').get() as { cnt: number };
  if (row.cnt > 0) return;

  const now = new Date().toISOString();
  const insert = db.prepare(
    `INSERT INTO fuel_tanks (
      id, tank_name, fuel_type, capacity_litres, current_stock, low_stock_threshold, sort_order, last_updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
  );
  for (const t of DEFAULT_FUEL_TANKS) {
    insert.run(
      t.id,
      t.tankName,
      t.fuelType,
      t.capacityLitres,
      t.currentStock,
      t.lowStockThreshold,
      t.sortOrder,
      now
    );
  }
}

export function getSettings(): BunkSettings {
  const row = db
    .prepare('SELECT value_json FROM app_settings WHERE key = ?')
    .get('bunk_settings') as { value_json: string } | undefined;
  if (!row) return { ...DEFAULT_SETTINGS };
  try {
    return { ...DEFAULT_SETTINGS, ...JSON.parse(row.value_json) };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

export function saveSettings(settings: BunkSettings): BunkSettings {
  const merged: BunkSettings = { ...DEFAULT_SETTINGS, ...settings };
  db.prepare(
    `INSERT INTO app_settings (key, value_json, updated_at)
     VALUES (?, ?, ?)
     ON CONFLICT(key) DO UPDATE SET value_json = excluded.value_json, updated_at = excluded.updated_at`
  ).run('bunk_settings', JSON.stringify(merged), new Date().toISOString());
  return merged;
}

export function getDailyRecord(date: string): DailyAccountRecord | null {
  const main = db
    .prepare('SELECT * FROM daily_accounts WHERE date = ?')
    .get(date) as Record<string, unknown> | undefined;

  if (!main) return null;

  const settings = getSettings();

  const fuels = db
    .prepare('SELECT * FROM fuel_readings WHERE date = ? ORDER BY fuel_type DESC, sort_order ASC')
    .all(date) as Array<Record<string, unknown>>;

  const msNozzles: FuelNozzleEntry[] = fuels
    .filter((f) => f.fuel_type === 'MS')
    .map((f) => ({
      nozzleCode: String(f.nozzle_code),
      fuelType: 'MS',
      openingMeter: Number(f.opening_meter),
      closingMeter: Number(f.closing_meter),
      pricePerLitre: Number(f.price_per_litre),
    }));

  const hsdNozzles: FuelNozzleEntry[] = fuels
    .filter((f) => f.fuel_type === 'HSD')
    .map((f) => ({
      nozzleCode: String(f.nozzle_code),
      fuelType: 'HSD',
      openingMeter: Number(f.opening_meter),
      closingMeter: Number(f.closing_meter),
      pricePerLitre: Number(f.price_per_litre),
    }));

  const lubes = db
    .prepare('SELECT * FROM lubricant_sales WHERE date = ?')
    .all(date) as Array<Record<string, unknown>>;

  const lubricants: LubricantEntry[] = lubes.map((l) => ({
    id: String(l.id),
    productName: String(l.product_name),
    openingStock: Number(l.opening_stock),
    closingStock: Number(l.closing_stock),
    quantitySold: Number(l.quantity_sold),
    rate: Number(l.rate),
  }));

  const creditRows = db
    .prepare('SELECT * FROM credit_bills WHERE date = ?')
    .all(date) as Array<Record<string, unknown>>;

  const creditBills: CreditBillEntry[] = creditRows.map((c) => ({
    id: String(c.id),
    date: String(c.date),
    transportId: c.transport_id ? String(c.transport_id) : undefined,
    customerName: String(c.customer_name),
    vehicleNumber: String(c.vehicle_number ?? ''),
    billNumber: String(c.bill_number ?? ''),
    fuelType: String(c.fuel_type ?? 'HSD') as BillFuelType,
    quantity: Number(c.quantity),
    ratePerLitre: Number(c.rate_per_litre),
    amountReceived: Number(c.amount_received),
    remarks: String(c.remarks ?? ''),
  }));

  const alpRows = db
    .prepare('SELECT * FROM alp_entries WHERE date = ?')
    .all(date) as Array<Record<string, unknown>>;

  const alpEntries: AlpEntry[] = alpRows.map((a) => ({
    id: String(a.id),
    date: String(a.date),
    customerName: String(a.customer_name),
    vehicleNumber: String(a.vehicle_number ?? ''),
    billNumber: String(a.bill_number ?? ''),
    fuelType: String(a.fuel_type ?? 'HSD') as BillFuelType,
    quantity: Number(a.quantity),
    ratePerLitre: Number(a.rate_per_litre),
    amountReceived: Number(a.amount_received),
    paymentMode: String(a.payment_mode ?? 'Cash') as AlpPaymentMode,
    remarks: String(a.remarks ?? ''),
  }));

  const adBlueRow = db
    .prepare('SELECT * FROM adblue_sales WHERE date = ?')
    .get(date) as Record<string, unknown> | undefined;

  const adBlue: AdBlueEntry = adBlueRow
    ? {
        date: String(adBlueRow.date),
        openingStock: Number(adBlueRow.opening_stock),
        stockReceived: Number(adBlueRow.stock_received),
        closingStock: Number(adBlueRow.closing_stock),
        rate: Number(adBlueRow.rate),
        paymentMode: String(adBlueRow.payment_mode ?? 'Cash') as AdBluePaymentMode,
        remarks: String(adBlueRow.remarks ?? ''),
      }
    : {
        date,
        openingStock: 0,
        stockReceived: 0,
        closingStock: 0,
        rate: settings.defaultAdBlueRate,
        paymentMode: 'Cash',
        remarks: '',
      };

  const exps = db
    .prepare('SELECT * FROM daily_expenses WHERE date = ?')
    .all(date) as Array<Record<string, unknown>>;

  const expenses: ExpenseEntry[] = exps.map((e) => ({
    id: String(e.id),
    date: String(e.date),
    category: String(e.category) as ExpenseEntry['category'],
    description: String(e.description),
    amount: Number(e.amount),
    paymentMode: String(e.payment_mode) as ExpenseEntry['paymentMode'],
    remarks: String(e.remarks ?? ''),
  }));

  const ufills = db
    .prepare('SELECT * FROM ufill_entries WHERE date = ?')
    .all(date) as Array<Record<string, unknown>>;

  const ufillEntries: UFillEntry[] = ufills.map((u) => ({
    id: String(u.id),
    date: String(u.date),
    amount: Number(u.amount),
    referenceNumber: String(u.reference_number ?? ''),
    remarks: String(u.remarks ?? ''),
  }));

  const others = db
    .prepare('SELECT * FROM other_receipts WHERE date = ?')
    .all(date) as Array<Record<string, unknown>>;

  const otherReceipts: OtherReceiptEntry[] = others.map((o) => ({
    id: String(o.id),
    description: String(o.description),
    amount: Number(o.amount),
    referenceNumber: String(o.reference_number ?? ''),
    remarks: String(o.remarks ?? ''),
  }));

  const settlementRows = db
    .prepare('SELECT * FROM settlements WHERE date = ?')
    .all(date) as Array<Record<string, unknown>>;

  const pineRow = settlementRows.find((s) => s.provider === 'pine_labs');
  const phonePeRow = settlementRows.find((s) => s.provider === 'phonepe');

  return {
    date: String(main.date),
    msNozzles:
      msNozzles.length === 4
        ? msNozzles
        : ['MS 1', 'MS 2', 'MS 3', 'MS 4'].map(
            (code, i) =>
              msNozzles[i] || {
                nozzleCode: code,
                fuelType: 'MS',
                openingMeter: 0,
                closingMeter: 0,
                pricePerLitre: settings.defaultMsPrice,
              }
          ),
    hsdNozzles:
      hsdNozzles.length === 4
        ? hsdNozzles
        : ['HSD 1', 'HSD 2', 'HSD 3', 'HSD 4'].map(
            (code, i) =>
              hsdNozzles[i] || {
                nozzleCode: code,
                fuelType: 'HSD',
                openingMeter: 0,
                closingMeter: 0,
                pricePerLitre: settings.defaultHsdPrice,
              }
          ),
    twoTOil: {
      openingStock: Number(main.two_t_opening),
      closingStock: Number(main.two_t_closing),
      soldQuantity: Number(main.two_t_sold),
      entryMode: main.two_t_mode === 'direct' ? 'direct' : 'stock',
      rate: Number(main.two_t_rate),
    },
    lubricants,
    creditBills,
    alpEntries,
    adBlue,
    expenses,
    ufillEntries,
    otherReceipts,
    cashSales: Number(main.cash_sales),
    pineLabs: {
      yesterdayCardSales: Number(pineRow?.yesterday_sales ?? 0),
      yesterdayCardReceived: Number(pineRow?.yesterday_received ?? 0),
      todayCardSales: Number(pineRow?.today_sales ?? 0),
      todayCardReceived: Number(pineRow?.today_received ?? 0),
      charges: Number(pineRow?.charges ?? 0),
      remarks: String(pineRow?.remarks ?? ''),
    },
    phonePe: {
      yesterdayUpiSales: Number(phonePeRow?.yesterday_sales ?? 0),
      yesterdayUpiReceived: Number(phonePeRow?.yesterday_received ?? 0),
      todayUpiSales: Number(phonePeRow?.today_sales ?? 0),
      todayUpiReceived: Number(phonePeRow?.today_received ?? 0),
      charges: Number(phonePeRow?.charges ?? 0),
      remarks: String(phonePeRow?.remarks ?? ''),
    },
    closingRemarks: String(main.closing_remarks ?? ''),
    isClosed: Number(main.is_closed) === 1,
    updatedAt: String(main.updated_at),
  };
}

export function getPreviousDailyRecord(date: string): DailyAccountRecord | null {
  const row = db
    .prepare('SELECT date FROM daily_accounts WHERE date < ? ORDER BY date DESC LIMIT 1')
    .get(date) as { date: string } | undefined;
  if (!row) return null;
  return getDailyRecord(row.date);
}

export function saveDailyRecord(record: DailyAccountRecord): DailyAccountRecord {
  const now = new Date().toISOString();

  db.exec('BEGIN');
  try {
    db.prepare(
      `INSERT INTO daily_accounts (
        date, cash_sales, two_t_opening, two_t_closing, two_t_sold, two_t_mode, two_t_rate,
        closing_remarks, is_closed, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(date) DO UPDATE SET
        cash_sales = excluded.cash_sales,
        two_t_opening = excluded.two_t_opening,
        two_t_closing = excluded.two_t_closing,
        two_t_sold = excluded.two_t_sold,
        two_t_mode = excluded.two_t_mode,
        two_t_rate = excluded.two_t_rate,
        closing_remarks = excluded.closing_remarks,
        is_closed = excluded.is_closed,
        updated_at = excluded.updated_at`
    ).run(
      record.date,
      Number(record.cashSales) || 0,
      Number(record.twoTOil.openingStock) || 0,
      Number(record.twoTOil.closingStock) || 0,
      Number(record.twoTOil.soldQuantity) || 0,
      record.twoTOil.entryMode === 'direct' ? 'direct' : 'stock',
      Number(record.twoTOil.rate) || 0,
      record.closingRemarks || '',
      record.isClosed ? 1 : 0,
      now
    );

    // Replace fuel readings
    db.prepare('DELETE FROM fuel_readings WHERE date = ?').run(record.date);
    const insertFuel = db.prepare(
      `INSERT INTO fuel_readings (date, nozzle_code, fuel_type, sort_order, opening_meter, closing_meter, price_per_litre)
       VALUES (?, ?, ?, ?, ?, ?, ?)`
    );
    record.msNozzles.forEach((n, idx) => {
      insertFuel.run(
        record.date,
        n.nozzleCode || `MS ${idx + 1}`,
        'MS',
        idx,
        Number(n.openingMeter) || 0,
        Number(n.closingMeter) || 0,
        Number(n.pricePerLitre) || 0
      );
    });
    record.hsdNozzles.forEach((n, idx) => {
      insertFuel.run(
        record.date,
        n.nozzleCode || `HSD ${idx + 1}`,
        'HSD',
        idx,
        Number(n.openingMeter) || 0,
        Number(n.closingMeter) || 0,
        Number(n.pricePerLitre) || 0
      );
    });

    // Replace lubricants
    db.prepare('DELETE FROM lubricant_sales WHERE date = ?').run(record.date);
    const insertLube = db.prepare(
      `INSERT INTO lubricant_sales (id, date, product_name, opening_stock, closing_stock, quantity_sold, rate)
       VALUES (?, ?, ?, ?, ?, ?, ?)`
    );
    (record.lubricants ?? []).forEach((l, idx) => {
      insertLube.run(
        l.id || `${record.date}-lube-${idx}-${Date.now()}`,
        record.date,
        l.productName || 'Lubricant',
        Number(l.openingStock) || 0,
        Number(l.closingStock) || 0,
        Number(l.quantitySold) || 0,
        Number(l.rate) || 0
      );
    });

    // Replace credit bills
    db.prepare('DELETE FROM credit_bills WHERE date = ?').run(record.date);
    const insertCredit = db.prepare(
      `INSERT INTO credit_bills (
        id, date, transport_id, customer_name, vehicle_number, bill_number, fuel_type,
        quantity, rate_per_litre, amount_received, remarks
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    );
    (record.creditBills ?? []).forEach((c, idx) => {
      insertCredit.run(
        c.id || `${record.date}-cb-${idx}-${Date.now()}`,
        record.date,
        c.transportId || '',
        c.customerName || 'Credit Customer',
        c.vehicleNumber || '',
        c.billNumber || '',
        c.fuelType || 'HSD',
        Number(c.quantity) || 0,
        Number(c.ratePerLitre) || 0,
        Number(c.amountReceived) || 0,
        c.remarks || ''
      );
    });

    // Replace ALP entries
    db.prepare('DELETE FROM alp_entries WHERE date = ?').run(record.date);
    const insertAlp = db.prepare(
      `INSERT INTO alp_entries (
        id, date, customer_name, vehicle_number, bill_number, fuel_type,
        quantity, rate_per_litre, amount_received, payment_mode, remarks
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    );
    (record.alpEntries ?? []).forEach((a, idx) => {
      insertAlp.run(
        a.id || `${record.date}-alp-${idx}-${Date.now()}`,
        record.date,
        a.customerName || 'ALP Customer',
        a.vehicleNumber || '',
        a.billNumber || '',
        a.fuelType || 'HSD',
        Number(a.quantity) || 0,
        Number(a.ratePerLitre) || 0,
        Number(a.amountReceived) || 0,
        a.paymentMode || 'Cash',
        a.remarks || ''
      );
    });

    // Upsert AdBlue sales
    const ab = record.adBlue ?? {
      date: record.date,
      openingStock: 0,
      stockReceived: 0,
      closingStock: 0,
      rate: DEFAULT_SETTINGS.defaultAdBlueRate,
      paymentMode: 'Cash',
      remarks: '',
    };
    db.prepare(
      `INSERT INTO adblue_sales (
        date, opening_stock, stock_received, closing_stock, rate, payment_mode, remarks
      ) VALUES (?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(date) DO UPDATE SET
        opening_stock = excluded.opening_stock,
        stock_received = excluded.stock_received,
        closing_stock = excluded.closing_stock,
        rate = excluded.rate,
        payment_mode = excluded.payment_mode,
        remarks = excluded.remarks`
    ).run(
      record.date,
      Number(ab.openingStock) || 0,
      Number(ab.stockReceived) || 0,
      Number(ab.closingStock) || 0,
      Number(ab.rate) || 0,
      ab.paymentMode || 'Cash',
      ab.remarks || ''
    );

    // Replace expenses
    db.prepare('DELETE FROM daily_expenses WHERE date = ?').run(record.date);
    const insertExp = db.prepare(
      `INSERT INTO daily_expenses (id, date, category, description, amount, payment_mode, remarks)
       VALUES (?, ?, ?, ?, ?, ?, ?)`
    );
    (record.expenses ?? []).forEach((e, idx) => {
      insertExp.run(
        e.id || `${record.date}-exp-${idx}-${Date.now()}`,
        record.date,
        e.category || 'Other Expenses',
        e.description || '',
        Number(e.amount) || 0,
        e.paymentMode || 'Cash',
        e.remarks || ''
      );
    });

    // Replace UFill
    db.prepare('DELETE FROM ufill_entries WHERE date = ?').run(record.date);
    const insertUfill = db.prepare(
      `INSERT INTO ufill_entries (id, date, amount, reference_number, remarks)
       VALUES (?, ?, ?, ?, ?)`
    );
    (record.ufillEntries ?? []).forEach((u, idx) => {
      insertUfill.run(
        u.id || `${record.date}-ufill-${idx}-${Date.now()}`,
        record.date,
        Number(u.amount) || 0,
        u.referenceNumber || '',
        u.remarks || ''
      );
    });

    // Replace Other Receipts
    db.prepare('DELETE FROM other_receipts WHERE date = ?').run(record.date);
    const insertOther = db.prepare(
      `INSERT INTO other_receipts (id, date, description, amount, reference_number, remarks)
       VALUES (?, ?, ?, ?, ?, ?)`
    );
    (record.otherReceipts ?? []).forEach((o, idx) => {
      insertOther.run(
        o.id || `${record.date}-other-${idx}-${Date.now()}`,
        record.date,
        o.description || 'Other Receipt',
        Number(o.amount) || 0,
        o.referenceNumber || '',
        o.remarks || ''
      );
    });

    // Upsert Settlements
    const upsertSettlement = db.prepare(
      `INSERT INTO settlements (
        date, provider, yesterday_sales, yesterday_received, today_sales, today_received, charges, remarks
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(date, provider) DO UPDATE SET
        yesterday_sales = excluded.yesterday_sales,
        yesterday_received = excluded.yesterday_received,
        today_sales = excluded.today_sales,
        today_received = excluded.today_received,
        charges = excluded.charges,
        remarks = excluded.remarks`
    );

    upsertSettlement.run(
      record.date,
      'pine_labs',
      Number(record.pineLabs.yesterdayCardSales) || 0,
      Number(record.pineLabs.yesterdayCardReceived) || 0,
      Number(record.pineLabs.todayCardSales) || 0,
      Number(record.pineLabs.todayCardReceived) || 0,
      Number(record.pineLabs.charges) || 0,
      record.pineLabs.remarks || ''
    );

    upsertSettlement.run(
      record.date,
      'phonepe',
      Number(record.phonePe.yesterdayUpiSales) || 0,
      Number(record.phonePe.yesterdayUpiReceived) || 0,
      Number(record.phonePe.todayUpiSales) || 0,
      Number(record.phonePe.todayUpiReceived) || 0,
      Number(record.phonePe.charges) || 0,
      record.phonePe.remarks || ''
    );

    // ---- AUTOMATIC CROSS-MODULE SYNCHRONIZATION (Atomic inside same SQLite transaction) ----
    // 1. Credit Bills -> Customer Credit Ledgers (create / update / reverse deleted, zero duplicates)
    syncDailyCreditBillsToLedgersInTx(record.date, record.creditBills ?? [], now);

    // 2. MS Sales -> EBMS DSR & HSD Sales -> HSD DSR (preserves tank dips, receipts & density)
    syncDailyFuelToBpclDsrInTx(record.date, 'EBMS', record.msNozzles ?? [], now);
    syncDailyFuelToBpclDsrInTx(record.date, 'HSD', record.hsdNozzles ?? [], now);

    // 3. Next-Day Pump Reading Carry-Forward (updates immediate next calendar day if already saved)
    cascadeNextDayNozzleOpeningsInTx(record.date, record.msNozzles ?? [], record.hsdNozzles ?? [], now);

    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }

  return getDailyRecord(record.date)!;
}

export function deleteDailyRecord(date: string): boolean {
  const res = db.prepare('DELETE FROM daily_accounts WHERE date = ?').run(date);
  return Number(res.changes) > 0;
}

export function listDailyRecordsInRange(fromDate?: string, toDate?: string, limit = 100): DailyAccountRecord[] {
  let rows: Array<{ date: string }>;
  if (fromDate && toDate) {
    rows = db
      .prepare('SELECT date FROM daily_accounts WHERE date >= ? AND date <= ? ORDER BY date ASC')
      .all(fromDate, toDate) as Array<{ date: string }>;
  } else {
    rows = db
      .prepare('SELECT date FROM daily_accounts ORDER BY date DESC LIMIT ?')
      .all(limit) as Array<{ date: string }>;
  }
  return rows
    .map((r) => getDailyRecord(r.date))
    .filter((r): r is DailyAccountRecord => r !== null);
}

export function getAllDailyRecords(): DailyAccountRecord[] {
  const rows = db
    .prepare('SELECT date FROM daily_accounts ORDER BY date ASC')
    .all() as Array<{ date: string }>;
  return rows
    .map((r) => getDailyRecord(r.date))
    .filter((r): r is DailyAccountRecord => r !== null);
}

export function getAllTimePendingCredit(): number {
  const rows = db
    .prepare('SELECT quantity, rate_per_litre, amount_received FROM credit_bills')
    .all() as Array<{ quantity: number; rate_per_litre: number; amount_received: number }>;

  let total = 0;
  for (const r of rows) {
    const bill = round2(Math.max(0, Number(r.quantity) * Number(r.rate_per_litre)));
    const pending = round2(Math.max(0, bill - Number(r.amount_received)));
    total += pending;
  }
  return round2(total);
}

export function updateCreditBillPayment(id: string, amountReceived: number): CreditBillEntry | null {
  const existing = db
    .prepare('SELECT * FROM credit_bills WHERE id = ?')
    .get(id) as Record<string, unknown> | undefined;
  if (!existing) return null;

  const billDate = String(existing.date);
  const nextRecv = round2(Math.max(0, Number(amountReceived) || 0));
  const now = new Date().toISOString();

  db.exec('BEGIN');
  try {
    db.prepare('UPDATE credit_bills SET amount_received = ? WHERE id = ?').run(nextRecv, id);
    const dayRows = db
      .prepare('SELECT * FROM credit_bills WHERE date = ?')
      .all(billDate) as Array<Record<string, unknown>>;
    const mappedBills: CreditBillEntry[] = dayRows.map((c) => ({
      id: String(c.id),
      date: String(c.date),
      transportId: c.transport_id ? String(c.transport_id) : undefined,
      customerName: String(c.customer_name),
      vehicleNumber: String(c.vehicle_number ?? ''),
      billNumber: String(c.bill_number ?? ''),
      fuelType: String(c.fuel_type ?? 'HSD') as BillFuelType,
      quantity: Number(c.quantity),
      ratePerLitre: Number(c.rate_per_litre),
      amountReceived: Number(c.amount_received),
      remarks: String(c.remarks ?? ''),
    }));
    syncDailyCreditBillsToLedgersInTx(billDate, mappedBills, now);
    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }

  return {
    id: String(existing.id),
    date: billDate,
    transportId: existing.transport_id ? String(existing.transport_id) : undefined,
    customerName: String(existing.customer_name),
    vehicleNumber: String(existing.vehicle_number ?? ''),
    billNumber: String(existing.bill_number ?? ''),
    fuelType: String(existing.fuel_type ?? 'HSD') as BillFuelType,
    quantity: Number(existing.quantity),
    ratePerLitre: Number(existing.rate_per_litre),
    amountReceived: nextRecv,
    remarks: String(existing.remarks ?? ''),
  };
}

export function queryCreditBills(fromDate?: string, toDate?: string): CreditBillEntry[] {
  let rows: Array<Record<string, unknown>>;
  if (fromDate && toDate) {
    rows = db
      .prepare('SELECT * FROM credit_bills WHERE date >= ? AND date <= ? ORDER BY date DESC, bill_number DESC')
      .all(fromDate, toDate) as Array<Record<string, unknown>>;
  } else {
    rows = db
      .prepare('SELECT * FROM credit_bills ORDER BY date DESC, bill_number DESC')
      .all() as Array<Record<string, unknown>>;
  }
  return rows.map((c) => ({
    id: String(c.id),
    date: String(c.date),
    customerName: String(c.customer_name),
    vehicleNumber: String(c.vehicle_number ?? ''),
    billNumber: String(c.bill_number ?? ''),
    fuelType: String(c.fuel_type ?? 'HSD') as BillFuelType,
    quantity: Number(c.quantity),
    ratePerLitre: Number(c.rate_per_litre),
    amountReceived: Number(c.amount_received),
    remarks: String(c.remarks ?? ''),
  }));
}

export function queryAlpEntries(fromDate?: string, toDate?: string): AlpEntry[] {
  let rows: Array<Record<string, unknown>>;
  if (fromDate && toDate) {
    rows = db
      .prepare('SELECT * FROM alp_entries WHERE date >= ? AND date <= ? ORDER BY date DESC, bill_number DESC')
      .all(fromDate, toDate) as Array<Record<string, unknown>>;
  } else {
    rows = db
      .prepare('SELECT * FROM alp_entries ORDER BY date DESC, bill_number DESC')
      .all() as Array<Record<string, unknown>>;
  }
  return rows.map((a) => ({
    id: String(a.id),
    date: String(a.date),
    customerName: String(a.customer_name),
    vehicleNumber: String(a.vehicle_number ?? ''),
    billNumber: String(a.bill_number ?? ''),
    fuelType: String(a.fuel_type ?? 'HSD') as BillFuelType,
    quantity: Number(a.quantity),
    ratePerLitre: Number(a.rate_per_litre),
    amountReceived: Number(a.amount_received),
    paymentMode: String(a.payment_mode ?? 'Cash') as AlpPaymentMode,
    remarks: String(a.remarks ?? ''),
  }));
}

export function queryAdBlueRows(fromDate?: string, toDate?: string): AdBlueEntry[] {
  let rows: Array<Record<string, unknown>>;
  if (fromDate && toDate) {
    rows = db
      .prepare('SELECT * FROM adblue_sales WHERE date >= ? AND date <= ? ORDER BY date ASC')
      .all(fromDate, toDate) as Array<Record<string, unknown>>;
  } else {
    rows = db
      .prepare('SELECT * FROM adblue_sales ORDER BY date ASC')
      .all() as Array<Record<string, unknown>>;
  }
  return rows.map((r) => ({
    date: String(r.date),
    openingStock: Number(r.opening_stock),
    stockReceived: Number(r.stock_received),
    closingStock: Number(r.closing_stock),
    rate: Number(r.rate),
    paymentMode: String(r.payment_mode ?? 'Cash') as AdBluePaymentMode,
    remarks: String(r.remarks ?? ''),
  }));
}

export function getDistinctCreditCustomers(): string[] {
  const rows = db
    .prepare('SELECT DISTINCT customer_name FROM credit_bills ORDER BY customer_name ASC')
    .all() as Array<{ customer_name: string }>;
  return rows.map((r) => r.customer_name);
}

export function clearAllDailyRecords(): void {
  db.exec('BEGIN');
  try {
    db.exec("DELETE FROM transport_credit_bills WHERE daily_account_ref LIKE 'daily:%';");
    db.exec("DELETE FROM transport_payments WHERE reference_number LIKE 'daily:%';");
    db.exec('DELETE FROM credit_bill_audit_logs;');
    db.exec('DELETE FROM daily_accounts;');
    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
}

// ---------- PhonePe Settlement Calculator CRUD ----------
export function getPhonePeCalcByDate(date: string): PhonePeSettlementCalcEntry | null {
  const row = db
    .prepare('SELECT * FROM phonepe_settlement_calc WHERE date = ?')
    .get(date) as Record<string, unknown> | undefined;
  if (!row) return null;
  return {
    date: String(row.date),
    phonePeSettlement: Number(row.phonepe_settlement),
    upiYesterday: Number(row.upi_yesterday),
    cardYesterday: Number(row.card_yesterday),
    upiToday: Number(row.upi_today),
    cardToday: Number(row.card_today),
    remarks: String(row.remarks ?? ''),
    updatedAt: String(row.updated_at),
  };
}

export function getPreviousPhonePeCalc(date: string): PhonePeSettlementCalcEntry | null {
  const row = db
    .prepare('SELECT * FROM phonepe_settlement_calc WHERE date < ? ORDER BY date DESC LIMIT 1')
    .get(date) as Record<string, unknown> | undefined;
  if (!row) return null;
  return {
    date: String(row.date),
    phonePeSettlement: Number(row.phonepe_settlement),
    upiYesterday: Number(row.upi_yesterday),
    cardYesterday: Number(row.card_yesterday),
    upiToday: Number(row.upi_today),
    cardToday: Number(row.card_today),
    remarks: String(row.remarks ?? ''),
    updatedAt: String(row.updated_at),
  };
}

export function savePhonePeCalc(entry: PhonePeSettlementCalcEntry): PhonePeSettlementCalcEntry {
  const now = new Date().toISOString();
  const upiToday = Number(entry.upiToday) || 0;
  const cardToday = Number(entry.cardToday) || 0;

  db.prepare(
    `INSERT INTO phonepe_settlement_calc (
      date, phonepe_settlement, upi_yesterday, card_yesterday, upi_today, card_today, remarks, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(date) DO UPDATE SET
      phonepe_settlement = excluded.phonepe_settlement,
      upi_yesterday = excluded.upi_yesterday,
      card_yesterday = excluded.card_yesterday,
      upi_today = excluded.upi_today,
      card_today = excluded.card_today,
      remarks = excluded.remarks,
      updated_at = excluded.updated_at`
  ).run(
    entry.date,
    Number(entry.phonePeSettlement) || 0,
    Number(entry.upiYesterday) || 0,
    Number(entry.cardYesterday) || 0,
    upiToday,
    cardToday,
    entry.remarks || '',
    now
  );

  // Auto-carry right-side Pump 1 (upiToday) & Pump 2 (cardToday) to next calendar day's left-side Pump 1 & Pump 2
  // ONLY if next day exists and its left-side readings have not been verified yet (still 0).
  const nextDate = shiftIsoDate(entry.date, 1);
  const nextRow = db
    .prepare('SELECT upi_yesterday, card_yesterday FROM phonepe_settlement_calc WHERE date = ?')
    .get(nextDate) as { upi_yesterday: number; card_yesterday: number } | undefined;
  if (
    nextRow &&
    Number(nextRow.upi_yesterday) === 0 &&
    Number(nextRow.card_yesterday) === 0 &&
    (upiToday > 0 || cardToday > 0)
  ) {
    db.prepare(
      'UPDATE phonepe_settlement_calc SET upi_yesterday = ?, card_yesterday = ?, updated_at = ? WHERE date = ?'
    ).run(upiToday, cardToday, now, nextDate);
  }

  return getPhonePeCalcByDate(entry.date)!;
}

export function deletePhonePeCalc(date: string): boolean {
  const res = db.prepare('DELETE FROM phonepe_settlement_calc WHERE date = ?').run(date);
  return Number(res.changes) > 0;
}

export function listPhonePeCalcHistory(limit = 60): PhonePeSettlementCalcEntry[] {
  const rows = db
    .prepare('SELECT * FROM phonepe_settlement_calc ORDER BY date DESC LIMIT ?')
    .all(limit) as Array<Record<string, unknown>>;
  return rows.map((row) => ({
    date: String(row.date),
    phonePeSettlement: Number(row.phonepe_settlement),
    upiYesterday: Number(row.upi_yesterday),
    cardYesterday: Number(row.card_yesterday),
    upiToday: Number(row.upi_today),
    cardToday: Number(row.card_today),
    remarks: String(row.remarks ?? ''),
    updatedAt: String(row.updated_at),
  }));
}

// ---------- Bank Entry CRUD ----------
export function listBankEntries(fromDate?: string, toDate?: string): BankEntry[] {
  let rows: Array<Record<string, unknown>>;
  if (fromDate && toDate) {
    rows = db
      .prepare('SELECT * FROM bank_entries WHERE date >= ? AND date <= ? ORDER BY date DESC, created_at DESC')
      .all(fromDate, toDate) as Array<Record<string, unknown>>;
  } else {
    rows = db
      .prepare('SELECT * FROM bank_entries ORDER BY date DESC, created_at DESC LIMIT 300')
      .all() as Array<Record<string, unknown>>;
  }
  return rows.map((r) => ({
    id: String(r.id),
    date: String(r.date),
    bankName: String(r.bank_name),
    entryType: String(r.entry_type) as BankEntryType,
    amount: Number(r.amount),
    referenceNumber: String(r.reference_number ?? ''),
    remarks: String(r.remarks ?? ''),
    createdAt: String(r.created_at),
  }));
}

export function upsertBankEntry(entry: BankEntry): BankEntry {
  const id = entry.id || `bank-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  const now = entry.createdAt || new Date().toISOString();
  db.prepare(
    `INSERT INTO bank_entries (id, date, bank_name, entry_type, amount, reference_number, remarks, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(id) DO UPDATE SET
       date = excluded.date,
       bank_name = excluded.bank_name,
       entry_type = excluded.entry_type,
       amount = excluded.amount,
       reference_number = excluded.reference_number,
       remarks = excluded.remarks`
  ).run(
    id,
    entry.date,
    entry.bankName.trim() || 'Bank Account',
    entry.entryType || 'Deposit',
    round2(Math.max(0, Number(entry.amount) || 0)),
    entry.referenceNumber || '',
    entry.remarks || '',
    now
  );
  const saved = db.prepare('SELECT * FROM bank_entries WHERE id = ?').get(id) as Record<string, unknown>;
  return {
    id: String(saved.id),
    date: String(saved.date),
    bankName: String(saved.bank_name),
    entryType: String(saved.entry_type) as BankEntryType,
    amount: Number(saved.amount),
    referenceNumber: String(saved.reference_number ?? ''),
    remarks: String(saved.remarks ?? ''),
    createdAt: String(saved.created_at),
  };
}

export function deleteBankEntry(id: string): boolean {
  const res = db.prepare('DELETE FROM bank_entries WHERE id = ?').run(id);
  return Number(res.changes) > 0;
}

// ---------- Digital UFill Entry CRUD ----------
export function listDigitalUFillEntries(fromDate?: string, toDate?: string): DigitalUFillEntry[] {
  let rows: Array<Record<string, unknown>>;
  if (fromDate && toDate) {
    rows = db
      .prepare('SELECT * FROM digital_ufill_entries WHERE date >= ? AND date <= ? ORDER BY date DESC, created_at DESC')
      .all(fromDate, toDate) as Array<Record<string, unknown>>;
  } else {
    rows = db
      .prepare('SELECT * FROM digital_ufill_entries ORDER BY date DESC, created_at DESC LIMIT 300')
      .all() as Array<Record<string, unknown>>;
  }
  return rows.map((r) => ({
    id: String(r.id),
    date: String(r.date),
    amount: Number(r.amount),
    paymentMode: String(r.payment_mode ?? 'UPI') as DigitalUFillPaymentMode,
    referenceNumber: String(r.reference_number ?? ''),
    remarks: String(r.remarks ?? ''),
    createdAt: String(r.created_at),
  }));
}

export function upsertDigitalUFillEntry(entry: DigitalUFillEntry): DigitalUFillEntry {
  const id = entry.id || `dufill-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  const now = entry.createdAt || new Date().toISOString();
  db.prepare(
    `INSERT INTO digital_ufill_entries (id, date, amount, payment_mode, reference_number, remarks, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(id) DO UPDATE SET
       date = excluded.date,
       amount = excluded.amount,
       payment_mode = excluded.payment_mode,
       reference_number = excluded.reference_number,
       remarks = excluded.remarks`
  ).run(
    id,
    entry.date,
    round2(Math.max(0, Number(entry.amount) || 0)),
    entry.paymentMode || 'UPI',
    entry.referenceNumber || '',
    entry.remarks || '',
    now
  );
  const saved = db
    .prepare('SELECT * FROM digital_ufill_entries WHERE id = ?')
    .get(id) as Record<string, unknown>;
  return {
    id: String(saved.id),
    date: String(saved.date),
    amount: Number(saved.amount),
    paymentMode: String(saved.payment_mode ?? 'UPI') as DigitalUFillPaymentMode,
    referenceNumber: String(saved.reference_number ?? ''),
    remarks: String(saved.remarks ?? ''),
    createdAt: String(saved.created_at),
  };
}

export function deleteDigitalUFillEntry(id: string): boolean {
  const res = db.prepare('DELETE FROM digital_ufill_entries WHERE id = ?').run(id);
  return Number(res.changes) > 0;
}

// ---------- Independent Pine Labs POS Entry CRUD & Summaries ----------
export function listPineLabsPosEntries(fromDate?: string, toDate?: string): PineLabsPosEntry[] {
  let rows: Array<Record<string, unknown>>;
  if (fromDate && toDate) {
    rows = db
      .prepare(
        'SELECT * FROM pine_labs_pos_entries WHERE date >= ? AND date <= ? ORDER BY date DESC, created_at DESC'
      )
      .all(fromDate, toDate) as Array<Record<string, unknown>>;
  } else {
    rows = db
      .prepare('SELECT * FROM pine_labs_pos_entries ORDER BY date DESC, created_at DESC LIMIT 500')
      .all() as Array<Record<string, unknown>>;
  }
  return rows.map((r) => ({
    id: String(r.id),
    date: String(r.date),
    amount: round2(Number(r.amount) || 0),
    paymentMode: String(r.payment_mode ?? 'Debit Card') as PineLabsPosPaymentMode,
    transactionRef: String(r.transaction_ref ?? ''),
    settlementRef: String(r.settlement_ref ?? ''),
    remarks: String(r.remarks ?? ''),
    createdAt: String(r.created_at),
  }));
}

export function upsertPineLabsPosEntry(entry: PineLabsPosEntry): PineLabsPosEntry {
  const id = entry.id || `plpos-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  const now = entry.createdAt || new Date().toISOString();
  const txRef = String(entry.transactionRef ?? '').trim();

  // Prevent duplicate Transaction Reference Number (RRN / Transaction ID) when provided
  if (txRef) {
    const dup = db
      .prepare(
        'SELECT id, date FROM pine_labs_pos_entries WHERE LOWER(TRIM(transaction_ref)) = LOWER(?) AND id != ?'
      )
      .get(txRef, id) as { id: string; date: string } | undefined;
    if (dup) {
      throw new Error(
        `DUPLICATE_REF:Transaction Reference "${txRef}" already exists on ${dup.date}. Duplicate transaction IDs are not allowed.`
      );
    }
  }

  db.prepare(
    `INSERT INTO pine_labs_pos_entries (
      id, date, amount, payment_mode, transaction_ref, settlement_ref, remarks, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(id) DO UPDATE SET
      date = excluded.date,
      amount = excluded.amount,
      payment_mode = excluded.payment_mode,
      transaction_ref = excluded.transaction_ref,
      settlement_ref = excluded.settlement_ref,
      remarks = excluded.remarks`
  ).run(
    id,
    entry.date,
    round2(Math.max(0, Number(entry.amount) || 0)),
    entry.paymentMode || 'Debit Card',
    txRef,
    String(entry.settlementRef ?? '').trim(),
    String(entry.remarks ?? '').trim(),
    now
  );

  const saved = db
    .prepare('SELECT * FROM pine_labs_pos_entries WHERE id = ?')
    .get(id) as Record<string, unknown>;
  return {
    id: String(saved.id),
    date: String(saved.date),
    amount: round2(Number(saved.amount) || 0),
    paymentMode: String(saved.payment_mode ?? 'Debit Card') as PineLabsPosPaymentMode,
    transactionRef: String(saved.transaction_ref ?? ''),
    settlementRef: String(saved.settlement_ref ?? ''),
    remarks: String(saved.remarks ?? ''),
    createdAt: String(saved.created_at),
  };
}

export function deletePineLabsPosEntry(id: string): boolean {
  const res = db.prepare('DELETE FROM pine_labs_pos_entries WHERE id = ?').run(id);
  return Number(res.changes) > 0;
}

export function getMonthlyPineLabsPosSummary(): MonthlyPineLabsPosSummaryRow[] {
  const rows = db
    .prepare(
      `SELECT substr(date, 1, 7) AS month, COUNT(*) AS cnt, COALESCE(SUM(amount), 0) AS total
       FROM pine_labs_pos_entries
       GROUP BY substr(date, 1, 7)
       ORDER BY month DESC`
    )
    .all() as Array<{ month: string; cnt: number; total: number }>;
  return rows.map((r) => ({
    month: String(r.month),
    count: Number(r.cnt),
    totalAmount: round2(Number(r.total)),
  }));
}

export function getPineLabsPosStats(selectedDate: string): PineLabsPosStats {
  const monthPrefix = selectedDate.slice(0, 7);
  const todayRow = db
    .prepare(
      'SELECT COUNT(*) AS cnt, COALESCE(SUM(amount), 0) AS total FROM pine_labs_pos_entries WHERE date = ?'
    )
    .get(selectedDate) as { cnt: number; total: number };
  const monthRow = db
    .prepare(
      'SELECT COUNT(*) AS cnt, COALESCE(SUM(amount), 0) AS total FROM pine_labs_pos_entries WHERE substr(date, 1, 7) = ?'
    )
    .get(monthPrefix) as { cnt: number; total: number };
  const allRow = db
    .prepare(
      'SELECT COUNT(*) AS cnt, COALESCE(SUM(amount), 0) AS total FROM pine_labs_pos_entries'
    )
    .get() as { cnt: number; total: number };

  return {
    todayTotal: round2(Number(todayRow?.total ?? 0)),
    todayCount: Number(todayRow?.cnt ?? 0),
    monthTotal: round2(Number(monthRow?.total ?? 0)),
    monthCount: Number(monthRow?.cnt ?? 0),
    allTimeTotal: round2(Number(allRow?.total ?? 0)),
    allTimeCount: Number(allRow?.cnt ?? 0),
  };
}

export function getMonthlyDigitalUFillSummary(): Array<{ month: string; count: number; totalAmount: number }> {
  const rows = db
    .prepare(
      `SELECT substr(date, 1, 7) AS month, COUNT(*) AS cnt, SUM(amount) AS total
       FROM digital_ufill_entries
       GROUP BY substr(date, 1, 7)
       ORDER BY month DESC`
    )
    .all() as Array<{ month: string; cnt: number; total: number }>;

  return rows.map((r) => ({
    month: String(r.month),
    count: Number(r.cnt),
    totalAmount: round2(Number(r.total) || 0),
  }));
}

// ---------- LOAD: Tank Status CRUD ----------
const DEFAULT_TANKS: TankEntry[] = [
  {
    id: 'tank-ms-1',
    tankName: 'MS Tank 1 (Petrol)',
    fuelType: 'MS',
    capacityLitres: 20000,
    openingStock: 0,
    loadReceived: 0,
    dipCm: 0,
    waterDipMm: 0,
    actualDipStock: 0,
    remarks: '',
  },
  {
    id: 'tank-hsd-1',
    tankName: 'HSD Tank 1 (Diesel)',
    fuelType: 'HSD',
    capacityLitres: 20000,
    openingStock: 0,
    loadReceived: 0,
    dipCm: 0,
    waterDipMm: 0,
    actualDipStock: 0,
    remarks: '',
  },
];

export function getTankStatusByDate(date: string): { exists: boolean; record: TankStatusRecord } {
  const row = db
    .prepare('SELECT * FROM tank_status_logs WHERE date = ?')
    .get(date) as { date: string; tanks_json: string; updated_at: string } | undefined;

  if (row) {
    try {
      return {
        exists: true,
        record: {
          date: row.date,
          tanks: JSON.parse(row.tanks_json) as TankEntry[],
          updatedAt: row.updated_at,
        },
      };
    } catch {
      // fallback below
    }
  }

  // Carry forward actualDipStock from previous date as today's openingStock
  const prev = db
    .prepare('SELECT * FROM tank_status_logs WHERE date < ? ORDER BY date DESC LIMIT 1')
    .get(date) as { tanks_json: string } | undefined;

  if (prev) {
    try {
      const prevTanks = JSON.parse(prev.tanks_json) as TankEntry[];
      const carried = prevTanks.map((t) => ({
        ...t,
        openingStock: Number(t.actualDipStock) || 0,
        loadReceived: 0,
        dipCm: 0,
        waterDipMm: 0,
        actualDipStock: Number(t.actualDipStock) || 0,
        remarks: '',
      }));
      return { exists: false, record: { date, tanks: carried } };
    } catch {
      // ignore
    }
  }

  return { exists: false, record: { date, tanks: DEFAULT_TANKS.map((t) => ({ ...t })) } };
}

export function saveTankStatus(record: TankStatusRecord): TankStatusRecord {
  const now = new Date().toISOString();
  db.prepare(
    `INSERT INTO tank_status_logs (date, tanks_json, updated_at)
     VALUES (?, ?, ?)
     ON CONFLICT(date) DO UPDATE SET tanks_json = excluded.tanks_json, updated_at = excluded.updated_at`
  ).run(record.date, JSON.stringify(record.tanks ?? []), now);
  return getTankStatusByDate(record.date).record;
}

export function listTankStatusHistory(limit = 30): TankStatusRecord[] {
  const rows = db
    .prepare('SELECT * FROM tank_status_logs ORDER BY date DESC LIMIT ?')
    .all(limit) as Array<{ date: string; tanks_json: string; updated_at: string }>;
  return rows.map((r) => ({
    date: r.date,
    tanks: JSON.parse(r.tanks_json) as TankEntry[],
    updatedAt: r.updated_at,
  }));
}

export interface DsrTankDipSnapshot {
  date: string;
  ebms: {
    exists: boolean;
    tank1Stock: number;
    tank2Stock: number;
    tank3Stock: number;
    totalDipStock: number;
    updatedAt: string;
  };
  hsd: {
    exists: boolean;
    tank1Stock: number;
    tank2Stock: number;
    tank3Stock: number;
    totalDipStock: number;
    updatedAt: string;
  };
}

/**
 * Exact date-wise DSR Column 14 (Total Dip Stock = Col 9 + Col 11 + Col 13)
 * for EBMS and HSD independently. Never falls back to yesterday's stock.
 */
export function getDsrDipStockSnapshotForDate(date: string): DsrTankDipSnapshot {
  const emptySide = () => ({
    exists: false,
    tank1Stock: 0,
    tank2Stock: 0,
    tank3Stock: 0,
    totalDipStock: 0,
    updatedAt: '',
  });
  const result: DsrTankDipSnapshot = {
    date,
    ebms: emptySide(),
    hsd: emptySide(),
  };
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return result;

  const rows = db
    .prepare(
      `SELECT product, tank1_stock, tank2_stock, tank3_stock, updated_at
       FROM bpcl_dsr_entries
       WHERE date = ? AND product IN ('EBMS', 'HSD')`
    )
    .all(date) as Array<Record<string, unknown>>;

  for (const r of rows) {
    const prod = String(r.product || '').toUpperCase();
    const t1 = round2(Math.max(0, Number(r.tank1_stock) || 0));
    const t2 = round2(Math.max(0, Number(r.tank2_stock) || 0));
    const t3 = round2(Math.max(0, Number(r.tank3_stock) || 0));
    const totalDipStock = round2(t1 + t2 + t3);
    const side = {
      exists: true,
      tank1Stock: t1,
      tank2Stock: t2,
      tank3Stock: t3,
      totalDipStock,
      updatedAt: String(r.updated_at || ''),
    };
    if (prod === 'EBMS') result.ebms = side;
    if (prod === 'HSD') result.hsd = side;
  }

  return result;
}

// ---------- Fuel Tanks (Live Dashboard Synced to DSR Column 14) CRUD ----------
export function listFuelTanks(date?: string): FuelTank[] {
  ensureDefaultFuelTanks();
  const rows = db
    .prepare('SELECT * FROM fuel_tanks ORDER BY sort_order ASC, tank_name ASC')
    .all() as Array<Record<string, unknown>>;

  const tanks: FuelTank[] = rows.map((r) => ({
    id: String(r.id),
    tankName: String(r.tank_name),
    fuelType: String(r.fuel_type) as FuelType,
    capacityLitres: Number(r.capacity_litres),
    currentStock: Number(r.current_stock),
    lowStockThreshold: Number(r.low_stock_threshold),
    sortOrder: Number(r.sort_order),
    lastUpdatedAt: String(r.last_updated_at),
  }));

  if (!date || !/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    return tanks;
  }

  // Exact selected date DSR Column 14 (Total Dip Stock = Col 9 + Col 11 + Col 13)
  const dsr = getDsrDipStockSnapshotForDate(date);
  const applyForFuel = (fuelType: FuelType, side: DsrTankDipSnapshot['ebms']) => {
    const matching = tanks.filter((t) => t.fuelType === fuelType);
    if (matching.length === 0) return;
    if (matching.length === 1) {
      matching[0].currentStock = side.totalDipStock;
      if (side.updatedAt) matching[0].lastUpdatedAt = side.updatedAt;
      return;
    }
    const perTank = [side.tank1Stock, side.tank2Stock, side.tank3Stock];
    matching.forEach((t, idx) => {
      t.currentStock = perTank[idx] ?? 0;
      if (side.updatedAt) t.lastUpdatedAt = side.updatedAt;
    });
  };

  applyForFuel('MS', dsr.ebms);
  applyForFuel('HSD', dsr.hsd);

  return tanks;
}

export function getFuelTankById(id: string): FuelTank | null {
  const r = db
    .prepare('SELECT * FROM fuel_tanks WHERE id = ?')
    .get(id) as Record<string, unknown> | undefined;
  if (!r) return null;
  return {
    id: String(r.id),
    tankName: String(r.tank_name),
    fuelType: String(r.fuel_type) as FuelType,
    capacityLitres: Number(r.capacity_litres),
    currentStock: Number(r.current_stock),
    lowStockThreshold: Number(r.low_stock_threshold),
    sortOrder: Number(r.sort_order),
    lastUpdatedAt: String(r.last_updated_at),
  };
}

export function updateFuelTankDetails(
  id: string,
  patch: Partial<Pick<FuelTank, 'tankName' | 'fuelType' | 'capacityLitres' | 'currentStock' | 'lowStockThreshold'>>
): FuelTank | null {
  const existing = getFuelTankById(id);
  if (!existing) return null;

  const now = new Date().toISOString();
  const tankName = patch.tankName?.trim() || existing.tankName;
  const fuelType = patch.fuelType === 'HSD' || patch.fuelType === 'MS' ? patch.fuelType : existing.fuelType;
  const capacityLitres = round2(Math.max(1, Number(patch.capacityLitres ?? existing.capacityLitres) || existing.capacityLitres));
  const currentStock = round2(Math.max(0, Number(patch.currentStock ?? existing.currentStock) || 0));
  const lowStockThreshold = round2(Math.max(0, Number(patch.lowStockThreshold ?? existing.lowStockThreshold) || 0));

  db.prepare(
    `UPDATE fuel_tanks
     SET tank_name = ?, fuel_type = ?, capacity_litres = ?, current_stock = ?, low_stock_threshold = ?, last_updated_at = ?
     WHERE id = ?`
  ).run(tankName, fuelType, capacityLitres, currentStock, lowStockThreshold, now, id);

  return getFuelTankById(id);
}

export function recordTankStockUpdate(input: {
  tankId: string;
  date: string;
  openingStock: number;
  fuelReceived: number;
  stockAdjustment: number;
  closingStock: number;
  remarks: string;
}): { tank: FuelTank; historyEntry: TankStockHistoryEntry } | null {
  const existing = getFuelTankById(input.tankId);
  if (!existing) return null;

  const now = new Date().toISOString();
  const id = `tsh-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  const openingStock = round2(Math.max(0, Number(input.openingStock) || 0));
  const fuelReceived = round2(Math.max(0, Number(input.fuelReceived) || 0));
  const closingStock = round2(Math.max(0, Number(input.closingStock) || 0));
  const stockAdjustment = round2(Number(input.stockAdjustment) || 0);

  db.exec('BEGIN');
  try {
    db.prepare(
      'UPDATE fuel_tanks SET current_stock = ?, last_updated_at = ? WHERE id = ?'
    ).run(closingStock, now, existing.id);

    db.prepare(
      `INSERT INTO tank_stock_history (
        id, date, tank_id, tank_name, fuel_type, opening_stock, fuel_received,
        stock_adjustment, closing_stock, remarks, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      id,
      input.date,
      existing.id,
      existing.tankName,
      existing.fuelType,
      openingStock,
      fuelReceived,
      stockAdjustment,
      closingStock,
      input.remarks || '',
      now
    );

    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }

  const tank = getFuelTankById(existing.id)!;
  const historyEntry: TankStockHistoryEntry = {
    id,
    date: input.date,
    tankId: existing.id,
    tankName: existing.tankName,
    fuelType: existing.fuelType,
    openingStock,
    fuelReceived,
    stockAdjustment,
    closingStock,
    remarks: input.remarks || '',
    createdAt: now,
  };

  return { tank, historyEntry };
}

export function listTankStockHistory(params?: {
  fromDate?: string;
  toDate?: string;
  tankId?: string;
  limit?: number;
}): TankStockHistoryEntry[] {
  const limit = params?.limit ?? 150;
  let sql = 'SELECT * FROM tank_stock_history WHERE 1=1';
  const args: Array<string | number> = [];

  if (params?.fromDate && params?.toDate) {
    sql += ' AND date >= ? AND date <= ?';
    args.push(params.fromDate, params.toDate);
  }
  if (params?.tankId) {
    sql += ' AND tank_id = ?';
    args.push(params.tankId);
  }
  sql += ' ORDER BY date DESC, created_at DESC LIMIT ?';
  args.push(limit);

  const rows = db.prepare(sql).all(...args) as Array<Record<string, unknown>>;
  return rows.map((r) => ({
    id: String(r.id),
    date: String(r.date),
    tankId: String(r.tank_id),
    tankName: String(r.tank_name),
    fuelType: String(r.fuel_type) as FuelType,
    openingStock: Number(r.opening_stock),
    fuelReceived: Number(r.fuel_received),
    stockAdjustment: Number(r.stock_adjustment),
    closingStock: Number(r.closing_stock),
    remarks: String(r.remarks ?? ''),
    createdAt: String(r.created_at),
  }));
}

export function deleteTankStockHistoryEntry(id: string): boolean {
  const res = db.prepare('DELETE FROM tank_stock_history WHERE id = ?').run(id);
  return Number(res.changes) > 0;
}

// ---------- LOAD: Density CRUD ----------
export function listDensityLogs(fromDate?: string, toDate?: string): DensityEntry[] {
  let rows: Array<Record<string, unknown>>;
  if (fromDate && toDate) {
    rows = db
      .prepare('SELECT * FROM density_logs WHERE date >= ? AND date <= ? ORDER BY date DESC, created_at DESC')
      .all(fromDate, toDate) as Array<Record<string, unknown>>;
  } else {
    rows = db
      .prepare('SELECT * FROM density_logs ORDER BY date DESC, created_at DESC LIMIT 200')
      .all() as Array<Record<string, unknown>>;
  }
  return rows.map((r) => ({
    id: String(r.id),
    date: String(r.date),
    fuelType: String(r.fuel_type) as FuelType,
    checkType: String(r.check_type) as DensityCheckType,
    observedDensity: Number(r.observed_density),
    observedTemp: Number(r.observed_temp),
    densityAt15C: Number(r.density_at_15c),
    invoiceDensity: Number(r.invoice_density),
    ttNumber: String(r.tt_number ?? ''),
    remarks: String(r.remarks ?? ''),
    createdAt: String(r.created_at),
  }));
}

export function upsertDensityLog(entry: DensityEntry): DensityEntry {
  const id = entry.id || `den-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  const now = entry.createdAt || new Date().toISOString();
  db.prepare(
    `INSERT INTO density_logs (
      id, date, fuel_type, check_type, observed_density, observed_temp,
      density_at_15c, invoice_density, tt_number, remarks, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(id) DO UPDATE SET
      date = excluded.date,
      fuel_type = excluded.fuel_type,
      check_type = excluded.check_type,
      observed_density = excluded.observed_density,
      observed_temp = excluded.observed_temp,
      density_at_15c = excluded.density_at_15c,
      invoice_density = excluded.invoice_density,
      tt_number = excluded.tt_number,
      remarks = excluded.remarks`
  ).run(
    id,
    entry.date,
    entry.fuelType || 'MS',
    entry.checkType || 'Morning Check',
    Number(entry.observedDensity) || 0,
    Number(entry.observedTemp) || 0,
    Number(entry.densityAt15C) || 0,
    Number(entry.invoiceDensity) || 0,
    entry.ttNumber || '',
    entry.remarks || '',
    now
  );
  const saved = db.prepare('SELECT * FROM density_logs WHERE id = ?').get(id) as Record<string, unknown>;
  return {
    id: String(saved.id),
    date: String(saved.date),
    fuelType: String(saved.fuel_type) as FuelType,
    checkType: String(saved.check_type) as DensityCheckType,
    observedDensity: Number(saved.observed_density),
    observedTemp: Number(saved.observed_temp),
    densityAt15C: Number(saved.density_at_15c),
    invoiceDensity: Number(saved.invoice_density),
    ttNumber: String(saved.tt_number ?? ''),
    remarks: String(saved.remarks ?? ''),
    createdAt: String(saved.created_at),
  };
}

export function deleteDensityLog(id: string): boolean {
  const res = db.prepare('DELETE FROM density_logs WHERE id = ?').run(id);
  return Number(res.changes) > 0;
}

// ---------- LOAD: DSR (Daily Stock Register) CRUD ----------
export function getDsrByDate(date: string): { exists: boolean; record: DsrRecord } {
  const row = db
    .prepare('SELECT * FROM dsr_records WHERE date = ?')
    .get(date) as Record<string, unknown> | undefined;

  if (row) {
    return {
      exists: true,
      record: {
        date: String(row.date),
        msOpeningStock: Number(row.ms_opening),
        msLoadReceived: Number(row.ms_load),
        msInvoiceNo: String(row.ms_invoice ?? ''),
        msTtNumber: String(row.ms_tt ?? ''),
        msTestingLitres: Number(row.ms_testing),
        msActualDipStock: Number(row.ms_dip),
        hsdOpeningStock: Number(row.hsd_opening),
        hsdLoadReceived: Number(row.hsd_load),
        hsdInvoiceNo: String(row.hsd_invoice ?? ''),
        hsdTtNumber: String(row.hsd_tt ?? ''),
        hsdTestingLitres: Number(row.hsd_testing),
        hsdActualDipStock: Number(row.hsd_dip),
        remarks: String(row.remarks ?? ''),
        updatedAt: String(row.updated_at),
      },
    };
  }

  // Carry forward previous day's dip stock as today's opening stock
  const prev = db
    .prepare('SELECT * FROM dsr_records WHERE date < ? ORDER BY date DESC LIMIT 1')
    .get(date) as Record<string, unknown> | undefined;

  return {
    exists: false,
    record: {
      date,
      msOpeningStock: Number(prev?.ms_dip ?? 0),
      msLoadReceived: 0,
      msInvoiceNo: '',
      msTtNumber: '',
      msTestingLitres: 0,
      msActualDipStock: Number(prev?.ms_dip ?? 0),
      hsdOpeningStock: Number(prev?.hsd_dip ?? 0),
      hsdLoadReceived: 0,
      hsdInvoiceNo: '',
      hsdTtNumber: '',
      hsdTestingLitres: 0,
      hsdActualDipStock: Number(prev?.hsd_dip ?? 0),
      remarks: '',
    },
  };
}

export function saveDsrRecord(record: DsrRecord): DsrRecord {
  const now = new Date().toISOString();
  db.prepare(
    `INSERT INTO dsr_records (
      date, ms_opening, ms_load, ms_invoice, ms_tt, ms_testing, ms_dip,
      hsd_opening, hsd_load, hsd_invoice, hsd_tt, hsd_testing, hsd_dip,
      remarks, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(date) DO UPDATE SET
      ms_opening = excluded.ms_opening,
      ms_load = excluded.ms_load,
      ms_invoice = excluded.ms_invoice,
      ms_tt = excluded.ms_tt,
      ms_testing = excluded.ms_testing,
      ms_dip = excluded.ms_dip,
      hsd_opening = excluded.hsd_opening,
      hsd_load = excluded.hsd_load,
      hsd_invoice = excluded.hsd_invoice,
      hsd_tt = excluded.hsd_tt,
      hsd_testing = excluded.hsd_testing,
      hsd_dip = excluded.hsd_dip,
      remarks = excluded.remarks,
      updated_at = excluded.updated_at`
  ).run(
    record.date,
    Number(record.msOpeningStock) || 0,
    Number(record.msLoadReceived) || 0,
    record.msInvoiceNo || '',
    record.msTtNumber || '',
    Number(record.msTestingLitres) || 0,
    Number(record.msActualDipStock) || 0,
    Number(record.hsdOpeningStock) || 0,
    Number(record.hsdLoadReceived) || 0,
    record.hsdInvoiceNo || '',
    record.hsdTtNumber || '',
    Number(record.hsdTestingLitres) || 0,
    Number(record.hsdActualDipStock) || 0,
    record.remarks || '',
    now
  );
  return getDsrByDate(record.date).record;
}

export function listDsrHistory(limit = 45): DsrRecord[] {
  const rows = db
    .prepare('SELECT * FROM dsr_records ORDER BY date DESC LIMIT ?')
    .all(limit) as Array<Record<string, unknown>>;
  return rows.map((row) => ({
    date: String(row.date),
    msOpeningStock: Number(row.ms_opening),
    msLoadReceived: Number(row.ms_load),
    msInvoiceNo: String(row.ms_invoice ?? ''),
    msTtNumber: String(row.ms_tt ?? ''),
    msTestingLitres: Number(row.ms_testing),
    msActualDipStock: Number(row.ms_dip),
    hsdOpeningStock: Number(row.hsd_opening),
    hsdLoadReceived: Number(row.hsd_load),
    hsdInvoiceNo: String(row.hsd_invoice ?? ''),
    hsdTtNumber: String(row.hsd_tt ?? ''),
    hsdTestingLitres: Number(row.hsd_testing),
    hsdActualDipStock: Number(row.hsd_dip),
    remarks: String(row.remarks ?? ''),
    updatedAt: String(row.updated_at),
  }));
}

// ---------- MAINTENANCE & EXPENSES: Bunk Expenses CRUD ----------
export function listBunkExpenses(fromDate?: string, toDate?: string): BunkExpenseEntry[] {
  let rows: Array<Record<string, unknown>>;
  if (fromDate && toDate) {
    rows = db
      .prepare('SELECT * FROM bunk_expenses WHERE date >= ? AND date <= ? ORDER BY date DESC, created_at DESC')
      .all(fromDate, toDate) as Array<Record<string, unknown>>;
  } else {
    rows = db
      .prepare('SELECT * FROM bunk_expenses ORDER BY date DESC, created_at DESC LIMIT 400')
      .all() as Array<Record<string, unknown>>;
  }
  return rows.map((r) => ({
    id: String(r.id),
    date: String(r.date),
    category: String(r.category) as BunkExpenseCategory,
    description: String(r.description),
    vendorName: String(r.vendor_name ?? ''),
    amount: Number(r.amount),
    paymentMode: String(r.payment_mode ?? 'Cash') as PaymentMode,
    referenceNumber: String(r.reference_number ?? ''),
    remarks: String(r.remarks ?? ''),
    createdAt: String(r.created_at),
  }));
}

export function upsertBunkExpense(entry: BunkExpenseEntry): BunkExpenseEntry {
  const id = entry.id || `bexp-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  const now = entry.createdAt || new Date().toISOString();
  db.prepare(
    `INSERT INTO bunk_expenses (
      id, date, category, description, vendor_name, amount, payment_mode, reference_number, remarks, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(id) DO UPDATE SET
      date = excluded.date,
      category = excluded.category,
      description = excluded.description,
      vendor_name = excluded.vendor_name,
      amount = excluded.amount,
      payment_mode = excluded.payment_mode,
      reference_number = excluded.reference_number,
      remarks = excluded.remarks`
  ).run(
    id,
    entry.date,
    entry.category || 'General Bunk Expense',
    entry.description.trim() || entry.category || 'Bunk Expense',
    entry.vendorName || '',
    round2(Math.max(0, Number(entry.amount) || 0)),
    entry.paymentMode || 'Cash',
    entry.referenceNumber || '',
    entry.remarks || '',
    now
  );
  const r = db.prepare('SELECT * FROM bunk_expenses WHERE id = ?').get(id) as Record<string, unknown>;
  return {
    id: String(r.id),
    date: String(r.date),
    category: String(r.category) as BunkExpenseCategory,
    description: String(r.description),
    vendorName: String(r.vendor_name ?? ''),
    amount: Number(r.amount),
    paymentMode: String(r.payment_mode ?? 'Cash') as PaymentMode,
    referenceNumber: String(r.reference_number ?? ''),
    remarks: String(r.remarks ?? ''),
    createdAt: String(r.created_at),
  };
}

export function deleteBunkExpense(id: string): boolean {
  const res = db.prepare('DELETE FROM bunk_expenses WHERE id = ?').run(id);
  return Number(res.changes) > 0;
}

// ---------- MAINTENANCE & EXPENSES: Staff Members & Staff Salary CRUD ----------
export function listStaffMembers(includeInactive = true): StaffMember[] {
  ensureDefaultStaffMembers();
  const sql = includeInactive
    ? 'SELECT * FROM staff_members ORDER BY is_active DESC, name ASC'
    : 'SELECT * FROM staff_members WHERE is_active = 1 ORDER BY name ASC';
  const rows = db.prepare(sql).all() as Array<Record<string, unknown>>;
  return rows.map((r) => ({
    id: String(r.id),
    name: String(r.name),
    role: String(r.role ?? ''),
    phone: String(r.phone ?? ''),
    baseSalary: Number(r.base_salary),
    isActive: Number(r.is_active) === 1,
    createdAt: String(r.created_at),
  }));
}

export function upsertStaffMember(staff: StaffMember): StaffMember {
  const id = staff.id || `staff-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  const now = staff.createdAt || new Date().toISOString();
  db.prepare(
    `INSERT INTO staff_members (id, name, role, phone, base_salary, is_active, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(id) DO UPDATE SET
       name = excluded.name,
       role = excluded.role,
       phone = excluded.phone,
       base_salary = excluded.base_salary,
       is_active = excluded.is_active`
  ).run(
    id,
    staff.name.trim(),
    staff.role || 'Pump Attendant',
    staff.phone || '',
    round2(Math.max(0, Number(staff.baseSalary) || 0)),
    staff.isActive !== false ? 1 : 0,
    now
  );
  const r = db.prepare('SELECT * FROM staff_members WHERE id = ?').get(id) as Record<string, unknown>;
  return {
    id: String(r.id),
    name: String(r.name),
    role: String(r.role ?? ''),
    phone: String(r.phone ?? ''),
    baseSalary: Number(r.base_salary),
    isActive: Number(r.is_active) === 1,
    createdAt: String(r.created_at),
  };
}

export function listStaffSalaryEntries(params?: {
  fromDate?: string;
  toDate?: string;
  month?: string;
}): CalculatedStaffSalaryEntry[] {
  let sql = 'SELECT * FROM staff_salary_entries WHERE 1=1';
  const args: Array<string | number> = [];
  if (params?.month) {
    sql += ' AND salary_month = ?';
    args.push(params.month);
  }
  if (params?.fromDate && params?.toDate) {
    sql += ' AND date >= ? AND date <= ?';
    args.push(params.fromDate, params.toDate);
  }
  sql += ' ORDER BY date DESC, created_at DESC LIMIT 400';

  const rows = db.prepare(sql).all(...args) as Array<Record<string, unknown>>;
  return rows.map((r) => {
    const totalSalary = round2(Math.max(0, Number(r.total_salary) || 0));
    const advancePaid = round2(Math.max(0, Number(r.advance_paid) || 0));
    const amountPaidToday = round2(Math.max(0, Number(r.amount_paid_today) || 0));
    return {
      id: String(r.id),
      date: String(r.date),
      staffId: String(r.staff_id ?? ''),
      staffName: String(r.staff_name),
      salaryMonth: String(r.salary_month),
      totalSalary,
      advancePaid,
      amountPaidToday,
      balanceSalary: round2(totalSalary - advancePaid - amountPaidToday),
      paymentMode: String(r.payment_mode ?? 'Cash') as PaymentMode,
      remarks: String(r.remarks ?? ''),
      createdAt: String(r.created_at),
    };
  });
}

export function upsertStaffSalaryEntry(entry: StaffSalaryEntry): CalculatedStaffSalaryEntry {
  const id = entry.id || `sal-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  const now = entry.createdAt || new Date().toISOString();
  const totalSalary = round2(Math.max(0, Number(entry.totalSalary) || 0));
  const advancePaid = round2(Math.max(0, Number(entry.advancePaid) || 0));
  const amountPaidToday = round2(Math.max(0, Number(entry.amountPaidToday) || 0));

  db.prepare(
    `INSERT INTO staff_salary_entries (
      id, date, staff_id, staff_name, salary_month, total_salary, advance_paid,
      amount_paid_today, payment_mode, remarks, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(id) DO UPDATE SET
      date = excluded.date,
      staff_id = excluded.staff_id,
      staff_name = excluded.staff_name,
      salary_month = excluded.salary_month,
      total_salary = excluded.total_salary,
      advance_paid = excluded.advance_paid,
      amount_paid_today = excluded.amount_paid_today,
      payment_mode = excluded.payment_mode,
      remarks = excluded.remarks`
  ).run(
    id,
    entry.date,
    entry.staffId || '',
    entry.staffName.trim(),
    entry.salaryMonth || entry.date.slice(0, 7),
    totalSalary,
    advancePaid,
    amountPaidToday,
    entry.paymentMode || 'Cash',
    entry.remarks || '',
    now
  );

  const r = db.prepare('SELECT * FROM staff_salary_entries WHERE id = ?').get(id) as Record<string, unknown>;
  return {
    id: String(r.id),
    date: String(r.date),
    staffId: String(r.staff_id ?? ''),
    staffName: String(r.staff_name),
    salaryMonth: String(r.salary_month),
    totalSalary,
    advancePaid,
    amountPaidToday,
    balanceSalary: round2(totalSalary - advancePaid - amountPaidToday),
    paymentMode: String(r.payment_mode ?? 'Cash') as PaymentMode,
    remarks: String(r.remarks ?? ''),
    createdAt: String(r.created_at),
  };
}

export function deleteStaffSalaryEntry(id: string): boolean {
  const res = db.prepare('DELETE FROM staff_salary_entries WHERE id = ?').run(id);
  return Number(res.changes) > 0;
}

// ---------- MAINTENANCE & EXPENSES: EB Bill CRUD ----------
export function listEbBills(params?: {
  fromDate?: string;
  toDate?: string;
  month?: string;
  status?: EbBillStatus;
}): EbBillEntry[] {
  let sql = 'SELECT * FROM eb_bills WHERE 1=1';
  const args: Array<string | number> = [];
  if (params?.month) {
    sql += ' AND billing_month = ?';
    args.push(params.month);
  }
  if (params?.status) {
    sql += ' AND status = ?';
    args.push(params.status);
  }
  if (params?.fromDate && params?.toDate) {
    sql += ' AND date >= ? AND date <= ?';
    args.push(params.fromDate, params.toDate);
  }
  sql += ' ORDER BY billing_month DESC, date DESC, created_at DESC LIMIT 300';

  const rows = db.prepare(sql).all(...args) as Array<Record<string, unknown>>;
  return rows.map((r) => ({
    id: String(r.id),
    date: String(r.date),
    billingMonth: String(r.billing_month),
    consumerNumber: String(r.consumer_number ?? ''),
    billAmount: Number(r.bill_amount),
    dueDate: String(r.due_date ?? ''),
    paidDate: String(r.paid_date ?? ''),
    paymentMode: String(r.payment_mode ?? 'Bank') as PaymentMode,
    transactionRef: String(r.transaction_ref ?? ''),
    status: (String(r.status) === 'Paid' ? 'Paid' : 'Pending') as EbBillStatus,
    remarks: String(r.remarks ?? ''),
    createdAt: String(r.created_at),
  }));
}

export function upsertEbBill(entry: EbBillEntry): EbBillEntry {
  const id = entry.id || `eb-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  const now = entry.createdAt || new Date().toISOString();
  const status: EbBillStatus = entry.status === 'Paid' ? 'Paid' : 'Pending';
  const paidDate = status === 'Paid' ? entry.paidDate || entry.date : '';

  db.prepare(
    `INSERT INTO eb_bills (
      id, date, billing_month, consumer_number, bill_amount, due_date, paid_date,
      payment_mode, transaction_ref, status, remarks, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(id) DO UPDATE SET
      date = excluded.date,
      billing_month = excluded.billing_month,
      consumer_number = excluded.consumer_number,
      bill_amount = excluded.bill_amount,
      due_date = excluded.due_date,
      paid_date = excluded.paid_date,
      payment_mode = excluded.payment_mode,
      transaction_ref = excluded.transaction_ref,
      status = excluded.status,
      remarks = excluded.remarks`
  ).run(
    id,
    entry.date,
    entry.billingMonth || entry.date.slice(0, 7),
    entry.consumerNumber || '',
    round2(Math.max(0, Number(entry.billAmount) || 0)),
    entry.dueDate || '',
    paidDate,
    entry.paymentMode || 'Bank',
    entry.transactionRef || '',
    status,
    entry.remarks || '',
    now
  );

  const r = db.prepare('SELECT * FROM eb_bills WHERE id = ?').get(id) as Record<string, unknown>;
  return {
    id: String(r.id),
    date: String(r.date),
    billingMonth: String(r.billing_month),
    consumerNumber: String(r.consumer_number ?? ''),
    billAmount: Number(r.bill_amount),
    dueDate: String(r.due_date ?? ''),
    paidDate: String(r.paid_date ?? ''),
    paymentMode: String(r.payment_mode ?? 'Bank') as PaymentMode,
    transactionRef: String(r.transaction_ref ?? ''),
    status: (String(r.status) === 'Paid' ? 'Paid' : 'Pending') as EbBillStatus,
    remarks: String(r.remarks ?? ''),
    createdAt: String(r.created_at),
  };
}

export function deleteEbBill(id: string): boolean {
  const res = db.prepare('DELETE FROM eb_bills WHERE id = ?').run(id);
  return Number(res.changes) > 0;
}

// ---------- Zero-Double-Counting Maintenance & Expenses Summary for Daily Closing & Monthly ----------
export function computeMaintenanceSummaryForRange(
  fromDate: string,
  toDate: string,
  includeInClosing: boolean
): MaintenanceExpenseSummary {
  const bunkList = listBunkExpenses(fromDate, toDate);
  const salaryList = listStaffSalaryEntries({ fromDate, toDate });
  const paidEbRows = db
    .prepare(
      `SELECT * FROM eb_bills
       WHERE status = 'Paid'
         AND COALESCE(NULLIF(paid_date, ''), date) >= ?
         AND COALESCE(NULLIF(paid_date, ''), date) <= ?`
    )
    .all(fromDate, toDate) as Array<Record<string, unknown>>;

  // Pull existing daily_expenses in range to prevent counting any identical transaction twice!
  const legacyRows = db
    .prepare('SELECT date, amount, payment_mode FROM daily_expenses WHERE date >= ? AND date <= ?')
    .all(fromDate, toDate) as Array<{ date: string; amount: number; payment_mode: string }>;

  const legacyBag = new Map<string, number>();
  for (const lr of legacyRows) {
    const key = `${lr.date}|${round2(Number(lr.amount))}|${lr.payment_mode}`;
    legacyBag.set(key, (legacyBag.get(key) ?? 0) + 1);
  }

  let bunkExpensesTotal = 0;
  let staffSalaryTotal = 0;
  let ebBillTotal = 0;
  let cashTotal = 0;
  let upiTotal = 0;
  let bankTotal = 0;
  let duplicateSkippedCount = 0;
  let duplicateSkippedAmount = 0;
  let effectiveAddedTotal = 0;
  let effectiveAddedCash = 0;

  const consumeOrDedup = (txDate: string, amount: number, mode: PaymentMode) => {
    const amt = round2(Math.max(0, amount));
    if (amt <= 0) return;

    if (mode === 'Cash') cashTotal += amt;
    else if (mode === 'UPI') upiTotal += amt;
    else bankTotal += amt;

    const key = `${txDate}|${amt}|${mode}`;
    const existingCount = legacyBag.get(key) ?? 0;
    if (existingCount > 0) {
      // Already entered in legacy daily_expenses — do NOT double-count!
      legacyBag.set(key, existingCount - 1);
      duplicateSkippedCount += 1;
      duplicateSkippedAmount += amt;
      return;
    }

    if (includeInClosing) {
      effectiveAddedTotal += amt;
      if (mode === 'Cash') effectiveAddedCash += amt;
    }
  };

  for (const b of bunkList) {
    bunkExpensesTotal += b.amount;
    consumeOrDedup(b.date, b.amount, b.paymentMode);
  }

  for (const s of salaryList) {
    if (s.amountPaidToday > 0) {
      staffSalaryTotal += s.amountPaidToday;
      consumeOrDedup(s.date, s.amountPaidToday, s.paymentMode);
    }
  }

  for (const eb of paidEbRows) {
    const amt = round2(Math.max(0, Number(eb.bill_amount) || 0));
    const txDate = String(eb.paid_date || eb.date);
    const mode = String(eb.payment_mode || 'Bank') as PaymentMode;
    ebBillTotal += amt;
    consumeOrDedup(txDate, amt, mode);
  }

  bunkExpensesTotal = round2(bunkExpensesTotal);
  staffSalaryTotal = round2(staffSalaryTotal);
  ebBillTotal = round2(ebBillTotal);

  return {
    bunkExpensesTotal,
    staffSalaryTotal,
    ebBillTotal,
    totalMaintenanceExpenses: round2(bunkExpensesTotal + staffSalaryTotal + ebBillTotal),
    cashTotal: round2(cashTotal),
    upiTotal: round2(upiTotal),
    bankTotal: round2(bankTotal),
    duplicateSkippedCount,
    duplicateSkippedAmount: round2(duplicateSkippedAmount),
    includedInClosing: includeInClosing,
    effectiveAddedTotal: round2(effectiveAddedTotal),
    effectiveAddedCash: round2(effectiveAddedCash),
  };
}

// ---------- LOAD: Invoice Upload CRUD & File Management ----------
export function listLoadInvoices(params?: {
  fromDate?: string;
  toDate?: string;
  fuelType?: LoadInvoiceFuelType;
}): LoadInvoiceEntry[] {
  let sql = 'SELECT * FROM load_invoices WHERE 1=1';
  const args: Array<string | number> = [];

  if (params?.fromDate && params?.toDate) {
    sql += ' AND invoice_date >= ? AND invoice_date <= ?';
    args.push(params.fromDate, params.toDate);
  }
  if (params?.fuelType) {
    sql += ' AND fuel_type = ?';
    args.push(params.fuelType);
  }
  sql += ' ORDER BY invoice_date DESC, created_at DESC LIMIT 500';

  const rows = db.prepare(sql).all(...args) as Array<Record<string, unknown>>;
  return rows.map((r) => ({
    id: String(r.id),
    invoiceDate: String(r.invoice_date),
    invoiceNumber: String(r.invoice_number),
    supplierName: String(r.supplier_name),
    fuelType: String(r.fuel_type) as LoadInvoiceFuelType,
    quantityLitres: Number(r.quantity_litres),
    invoiceAmount: Number(r.invoice_amount),
    vehicleNumber: String(r.vehicle_number ?? ''),
    fileName: String(r.file_name ?? ''),
    storedFileName: String(r.stored_file_name ?? ''),
    fileMime: String(r.file_mime ?? ''),
    fileSize: Number(r.file_size ?? 0),
    remarks: String(r.remarks ?? ''),
    createdAt: String(r.created_at),
  }));
}

export function getLoadInvoiceById(id: string): LoadInvoiceEntry | null {
  const r = db
    .prepare('SELECT * FROM load_invoices WHERE id = ?')
    .get(id) as Record<string, unknown> | undefined;
  if (!r) return null;
  return {
    id: String(r.id),
    invoiceDate: String(r.invoice_date),
    invoiceNumber: String(r.invoice_number),
    supplierName: String(r.supplier_name),
    fuelType: String(r.fuel_type) as LoadInvoiceFuelType,
    quantityLitres: Number(r.quantity_litres),
    invoiceAmount: Number(r.invoice_amount),
    vehicleNumber: String(r.vehicle_number ?? ''),
    fileName: String(r.file_name ?? ''),
    storedFileName: String(r.stored_file_name ?? ''),
    fileMime: String(r.file_mime ?? ''),
    fileSize: Number(r.file_size ?? 0),
    remarks: String(r.remarks ?? ''),
    createdAt: String(r.created_at),
  };
}

export function upsertLoadInvoice(entry: LoadInvoiceEntry): LoadInvoiceEntry {
  const id = entry.id || `inv-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  const now = entry.createdAt || new Date().toISOString();
  db.prepare(
    `INSERT INTO load_invoices (
      id, invoice_date, invoice_number, supplier_name, fuel_type, quantity_litres,
      invoice_amount, vehicle_number, file_name, stored_file_name, file_mime, file_size,
      remarks, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(id) DO UPDATE SET
      invoice_date = excluded.invoice_date,
      invoice_number = excluded.invoice_number,
      supplier_name = excluded.supplier_name,
      fuel_type = excluded.fuel_type,
      quantity_litres = excluded.quantity_litres,
      invoice_amount = excluded.invoice_amount,
      vehicle_number = excluded.vehicle_number,
      file_name = excluded.file_name,
      stored_file_name = excluded.stored_file_name,
      file_mime = excluded.file_mime,
      file_size = excluded.file_size,
      remarks = excluded.remarks`
  ).run(
    id,
    entry.invoiceDate,
    entry.invoiceNumber.trim(),
    entry.supplierName.trim(),
    entry.fuelType || 'MS',
    round2(Math.max(0, Number(entry.quantityLitres) || 0)),
    round2(Math.max(0, Number(entry.invoiceAmount) || 0)),
    entry.vehicleNumber || '',
    entry.fileName || '',
    entry.storedFileName || '',
    entry.fileMime || '',
    Number(entry.fileSize) || 0,
    entry.remarks || '',
    now
  );
  return getLoadInvoiceById(id)!;
}

export function deleteLoadInvoice(id: string): boolean {
  const existing = getLoadInvoiceById(id);
  const res = db.prepare('DELETE FROM load_invoices WHERE id = ?').run(id);
  if (existing?.storedFileName) {
    const filePath = path.join(INVOICE_UPLOADS_DIR, path.basename(existing.storedFileName));
    if (fs.existsSync(filePath)) {
      try {
        fs.unlinkSync(filePath);
      } catch {
        // ignore file unlink error
      }
    }
  }
  return Number(res.changes) > 0;
}

export function getLoadInvoiceSummary(currentMonthYm: string): {
  totalInvoices: number;
  totalMsQuantity: number;
  totalHsdQuantity: number;
  totalInvoiceAmount: number;
  currentMonthAmount: number;
} {
  const all = listLoadInvoices();
  let totalMsQuantity = 0;
  let totalHsdQuantity = 0;
  let totalInvoiceAmount = 0;
  let currentMonthAmount = 0;

  for (const inv of all) {
    if (inv.fuelType === 'MS') totalMsQuantity += inv.quantityLitres;
    else if (inv.fuelType === 'HSD') totalHsdQuantity += inv.quantityLitres;
    totalInvoiceAmount += inv.invoiceAmount;
    if (inv.invoiceDate.startsWith(currentMonthYm)) {
      currentMonthAmount += inv.invoiceAmount;
    }
  }

  return {
    totalInvoices: all.length,
    totalMsQuantity: round2(totalMsQuantity),
    totalHsdQuantity: round2(totalHsdQuantity),
    totalInvoiceAmount: round2(totalInvoiceAmount),
    currentMonthAmount: round2(currentMonthAmount),
  };
}

export function getDailyReconciliationModulesSnapshot(
  date: string
): DailyReconciliationModulesSnapshot {
  const settings = getSettings();

  // 1. PhonePe Settlement Calculator for selected date (Total Balance + UPI/Card)
  const phonePeCalc = getPhonePeCalcByDate(date);
  const phonePeCalcComputed = phonePeCalc ? calculatePhonePeSettlementCalc(phonePeCalc) : null;
  const phonePeCalcUpi = phonePeCalc ? round2(Math.max(0, phonePeCalc.upiToday)) : 0;
  const phonePeCalcCard = phonePeCalc ? round2(Math.max(0, phonePeCalc.cardToday)) : 0;
  const phonePeCalcTotal = round2(phonePeCalcUpi + phonePeCalcCard);
  const phonePeCalcTotalBalance = phonePeCalcComputed ? round2(phonePeCalcComputed.totalBalance) : 0;
  const hasPhonePeCalc = Boolean(phonePeCalc);

  // 1b. Pine Labs POS entries strictly for selected date
  const pineLabsPosRows = listPineLabsPosEntries(date, date);
  const pineLabsPosTotal = round2(
    pineLabsPosRows.reduce((s, p) => s + Math.max(0, Number(p.amount) || 0), 0)
  );

  // 2. Digital UFill entries strictly for selected date
  const digitalUfills = listDigitalUFillEntries(date, date);
  const digitalUfillTotal = round2(digitalUfills.reduce((s, u) => s + Math.max(0, u.amount), 0));

  // 3. Bank Entry Deposits strictly for selected date
  const bankRows = listBankEntries(date, date).filter((b) => b.entryType === 'Deposit');
  const bankDepositTotal = round2(bankRows.reduce((s, b) => s + Math.max(0, b.amount), 0));

  // 4. Transport Credit Bills entered directly in Credit Ledger on this date (exclude daily-synced bills so ZERO double counting!)
  const trBills = listTransportCreditBills({ fromDate: date, toDate: date }).filter(
    (b) => !b.dailyAccountRef || !b.dailyAccountRef.startsWith('daily:')
  );
  const transportBillsManualTotal = round2(
    trBills.reduce((s, b) => s + Math.max(0, b.billAmount), 0)
  );

  // 5. Maintenance & Expenses (Bunk + Staff Salary + Paid EB), deduplicated against daily_expenses
  const maint = computeMaintenanceSummaryForRange(
    date,
    date,
    settings.includeMaintenanceInDailyClosing !== false
  );

  return {
    date,
    phonePeCalcUpi,
    phonePeCalcCard,
    phonePeCalcTotal,
    phonePeCalcTotalBalance,
    hasPhonePeCalc,
    pineLabsPosTotal,
    pineLabsPosCount: pineLabsPosRows.length,
    digitalUfillTotal,
    digitalUfillCount: digitalUfills.length,
    bankDepositTotal,
    bankDepositCount: bankRows.length,
    transportBillsManualTotal,
    transportBillsManualCount: trBills.length,
    maintenanceExpensesAdded: round2(maint.effectiveAddedTotal),
    maintenanceCashAdded: round2(maint.effectiveAddedCash),
    maintenanceDuplicateSkipped: maint.duplicateSkippedCount,
  };
}

// ---------- 5-Step Daily Accounts Wizard CRUD & Live Module Auto-Fetch ----------
export function getDailyWizardModuleSnapshot(date: string): DailyWizardModuleSnapshot {
  const settings = getSettings();
  const daily = getDailyRecord(date);
  const dailySum = daily
    ? calculateDailySummary(daily, settings.adBlueLowStockThreshold)
    : null;

  const msLitres = dailySum ? dailySum.msNozzles.map((n) => n.litresSold) : [0, 0, 0, 0];
  const hsdLitres = dailySum ? dailySum.hsdNozzles.map((n) => n.litresSold) : [0, 0, 0, 0];
  const twoTLitres = dailySum ? dailySum.twoTQtySold : 0;
  const lubricantsQty = dailySum ? dailySum.totalLubricantQty : 0;
  const lubricantsAvgRate =
    dailySum && dailySum.totalLubricantQty > 0
      ? round2(dailySum.totalLubricantsSales / dailySum.totalLubricantQty)
      : 0;
  const adBlueLitres = dailySum ? dailySum.totalAdBlueQty : 0;

  // Credit Bill (from credit_bills for date)
  const creditBill = dailySum ? dailySum.creditBalancePendingToday : 0;
  const creditBillTotalBilled = dailySum ? dailySum.totalCreditBillsSales : 0;

  // ALP (from alp_entries for date)
  const alp = dailySum ? dailySum.totalAlpSales : 0;

  // PhonePe: prefer PhonePe Settlement Calculator (UPI Today + Card Today), else daily record — NEVER double-count!
  const phonePeCalc = getPhonePeCalcByDate(date);
  let phonePe = 0;
  let phonePeSource = 'No entry';
  if (phonePeCalc && (phonePeCalc.upiToday > 0 || phonePeCalc.cardToday > 0)) {
    phonePe = round2(phonePeCalc.upiToday + phonePeCalc.cardToday);
    phonePeSource = `PhonePe Calculator (UPI ₹${phonePeCalc.upiToday} + Card ₹${phonePeCalc.cardToday})`;
  } else if (dailySum && (dailySum.todayUpiSales > 0 || dailySum.todayCardSales > 0)) {
    phonePe = round2(dailySum.todayUpiSales + dailySum.todayCardSales);
    phonePeSource = 'Daily Account UPI + Card';
  }

  // UFill: prefer digital_ufill_entries for date, else daily record ufill_entries — NEVER double-count!
  const digitalUfills = listDigitalUFillEntries(date, date);
  const digitalUfillSum = round2(digitalUfills.reduce((s, u) => s + u.amount, 0));
  let ufill = 0;
  let ufillSource = 'No entry';
  if (digitalUfillSum > 0) {
    ufill = digitalUfillSum;
    ufillSource = `Digital UFill (${digitalUfills.length} entries)`;
  } else if (dailySum && dailySum.totalUfill > 0) {
    ufill = dailySum.totalUfill;
    ufillSource = 'Daily UFill Account';
  }

  // Bank Entry: sum of Deposit entries for date
  const bankRows = listBankEntries(date, date);
  const bankEntry = round2(
    bankRows.filter((b) => b.entryType === 'Deposit').reduce((s, b) => s + b.amount, 0)
  );

  // Expenses: legacy daily_expenses + deduplicated Maintenance & Expenses (Bunk + Staff Salary + Paid EB)
  const maint = computeMaintenanceSummaryForRange(
    date,
    date,
    settings.includeMaintenanceInDailyClosing !== false
  );
  const legacyExp = dailySum ? dailySum.totalExpenses : 0;
  const expenses = round2(legacyExp + maint.effectiveAddedTotal);
  const expensesBreakdown = `Daily ₹${legacyExp} + Maint ₹${maint.effectiveAddedTotal}${
    maint.duplicateSkippedCount > 0 ? ` (${maint.duplicateSkippedCount} dup skipped)` : ''
  }`;

  return {
    msLitres,
    hsdLitres,
    twoTLitres,
    lubricantsQty,
    lubricantsAvgRate,
    adBlueLitres,
    creditBill,
    creditBillTotalBilled,
    alp,
    phonePe,
    phonePeSource,
    ufill,
    ufillSource,
    bankEntry,
    expenses,
    expensesBreakdown,
  };
}

export function getDailyWizardRecord(date: string): {
  exists: boolean;
  record: DailyWizardRecord;
  moduleValues: DailyWizardModuleSnapshot;
} {
  const settings = getSettings();
  const moduleValues = getDailyWizardModuleSnapshot(date);
  const row = db
    .prepare('SELECT * FROM daily_accounts_wizard WHERE date = ?')
    .get(date) as { date: string; data_json: string; is_finalized: number; updated_at: string } | undefined;

  if (row) {
    try {
      const parsed = JSON.parse(row.data_json) as DailyWizardRecord;
      return {
        exists: true,
        record: {
          ...parsed,
          date: row.date,
          isFinalized: Number(row.is_finalized) === 1,
          updatedAt: row.updated_at,
        },
        moduleValues,
      };
    } catch {
      // fall through
    }
  }

  // Build fresh record pre-populated with default rates & live module values
  const record: DailyWizardRecord = {
    date,
    msMeters: [0, 1, 2, 3].map((i) => ({
      label: `MS ${i + 1}`,
      litres: moduleValues.msLitres[i] || 0,
      rate: settings.defaultMsPrice,
    })),
    hsdMeters: [0, 1, 2, 3].map((i) => ({
      label: `HSD ${i + 1}`,
      litres: moduleValues.hsdLitres[i] || 0,
      rate: settings.defaultHsdPrice,
    })),
    twoTLitres: moduleValues.twoTLitres,
    twoTRate: settings.defaultTwoTRate,
    lubricantsQty: moduleValues.lubricantsQty,
    lubricantsRate: moduleValues.lubricantsAvgRate,
    adBlueLitres: moduleValues.adBlueLitres,
    adBlueRate: settings.defaultAdBlueRate || 62,
    creditBill: moduleValues.creditBill,
    alp: moduleValues.alp,
    phonePe: moduleValues.phonePe,
    ufill: moduleValues.ufill,
    bankEntry: moduleValues.bankEntry,
    expenses: moduleValues.expenses,
    receivedCash: 0,
    manualOverrides: {},
    remarks: '',
    isFinalized: false,
  };

  return { exists: false, record, moduleValues };
}

export function saveDailyWizardRecord(record: DailyWizardRecord): DailyWizardRecord {
  const now = new Date().toISOString();
  const transportBills: DailyWizardTransportBill[] = Array.isArray(record.transportCreditBills)
    ? record.transportCreditBills.filter((b) => b && b.transportId && Number(b.billAmount) > 0)
    : [];

  // If transport bills are entered, automatically compute creditBill sum unless manually overridden with 0 bills
  const transportCreditTotal = round2(
    transportBills.reduce((s, b) => s + Math.max(0, Number(b.billAmount) || 0), 0)
  );
  const effectiveCreditBill =
    transportBills.length > 0 ? transportCreditTotal : round2(Math.max(0, Number(record.creditBill) || 0));

  const normalized: DailyWizardRecord = {
    ...record,
    creditBill: effectiveCreditBill,
    transportCreditBills: transportBills,
    updatedAt: now,
  };

  const dailyRef = `DAILY-${record.date}`;

  db.exec('BEGIN');
  try {
    db.prepare(
      `INSERT INTO daily_accounts_wizard (date, data_json, is_finalized, updated_at)
       VALUES (?, ?, ?, ?)
       ON CONFLICT(date) DO UPDATE SET
         data_json = excluded.data_json,
         is_finalized = excluded.is_finalized,
         updated_at = excluded.updated_at`
    ).run(record.date, JSON.stringify(normalized), record.isFinalized ? 1 : 0, now);

    // Atomically sync Daily Accounts transport credit bills into transport_credit_bills (all transports incl. Yola Logistics, zero duplicates!)
    db.prepare('DELETE FROM transport_credit_bills WHERE daily_account_ref = ?').run(dailyRef);

    const insBill = db.prepare(
      `INSERT INTO transport_credit_bills (
        id, date, transport_id, transport_name, bill_number, vehicle_number, litres, rate, bill_amount, daily_account_ref, remarks, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    );

    transportBills.forEach((b, idx) => {
      const tr = getTransportById(b.transportId);
      if (!tr) return;
      const litres = round2(Math.max(0, Number(b.litres) || 0));
      const rate = round2(Math.max(0, Number(b.rate) || 0));
      const billAmount =
        litres > 0 && rate > 0
          ? round2(litres * rate)
          : round2(Math.max(0, Number(b.billAmount) || 0));
      insBill.run(
        b.id || `tcb-${record.date}-${idx}-${Date.now()}`,
        record.date,
        tr.id,
        tr.name,
        String(b.billNumber ?? '').trim(),
        String(b.vehicleNumber ?? '').trim(),
        litres,
        rate,
        billAmount,
        dailyRef,
        b.remarks || `Daily Accounts (${record.date})`,
        now
      );
    });

    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }

  return getDailyWizardRecord(record.date).record;
}

export function deleteDailyWizardRecord(date: string): boolean {
  const dailyRef = `DAILY-${date}`;
  db.exec('BEGIN');
  try {
    db.prepare('DELETE FROM transport_credit_bills WHERE daily_account_ref = ?').run(dailyRef);
    const res = db.prepare('DELETE FROM daily_accounts_wizard WHERE date = ?').run(date);
    db.exec('COMMIT');
    return Number(res.changes) > 0;
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
}

export function listDailyWizardRecords(fromDate?: string, toDate?: string, limit = 60): DailyWizardRecord[] {
  let rows: Array<{ date: string; data_json: string; is_finalized: number; updated_at: string }>;
  if (fromDate && toDate) {
    rows = db
      .prepare('SELECT * FROM daily_accounts_wizard WHERE date >= ? AND date <= ? ORDER BY date DESC')
      .all(fromDate, toDate) as Array<{ date: string; data_json: string; is_finalized: number; updated_at: string }>;
  } else {
    rows = db
      .prepare('SELECT * FROM daily_accounts_wizard ORDER BY date DESC LIMIT ?')
      .all(limit) as Array<{ date: string; data_json: string; is_finalized: number; updated_at: string }>;
  }
  return rows.map((r) => ({
    ...(JSON.parse(r.data_json) as DailyWizardRecord),
    date: r.date,
    isFinalized: Number(r.is_finalized) === 1,
    updatedAt: r.updated_at,
  }));
}

// ---------- Transport-wise Credit Bill Ledger CRUD & Queries ----------
export function getTransportById(id: string): TransportProfile | null {
  const r = db
    .prepare('SELECT * FROM transports WHERE id = ?')
    .get(id) as Record<string, unknown> | undefined;
  if (!r) return null;
  return {
    id: String(r.id),
    name: String(r.name),
    contactPerson: String(r.contact_person ?? ''),
    phone: String(r.phone ?? ''),
    whatsappPhone: String(r.whatsapp_phone ?? r.phone ?? ''),
    vehicleNumbers: String(r.vehicle_numbers ?? ''),
    address: String(r.address ?? ''),
    openingBalance: Number(r.opening_balance ?? 0),
    defaultRate: Number(r.default_rate ?? 99.9) || 99.9,
    isActive: Number(r.is_active) === 1,
    createdAt: String(r.created_at),
  };
}

export function upsertTransport(profile: Partial<TransportProfile> & { name: string }): TransportProfile {
  ensureDefaultTransports();
  const id = profile.id || `tr-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  const now = profile.createdAt || new Date().toISOString();
  const trimmedName = profile.name.trim();
  const existing = profile.id ? getTransportById(profile.id) : null;

  db.prepare(
    `INSERT INTO transports (
      id, name, contact_person, phone, whatsapp_phone, vehicle_numbers, address, opening_balance, default_rate, is_active, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(id) DO UPDATE SET
      name = excluded.name,
      contact_person = excluded.contact_person,
      phone = excluded.phone,
      whatsapp_phone = excluded.whatsapp_phone,
      vehicle_numbers = excluded.vehicle_numbers,
      address = excluded.address,
      opening_balance = excluded.opening_balance,
      default_rate = excluded.default_rate,
      is_active = excluded.is_active`
  ).run(
    id,
    trimmedName,
    profile.contactPerson ?? existing?.contactPerson ?? '',
    profile.phone ?? existing?.phone ?? '',
    profile.whatsappPhone ?? existing?.whatsappPhone ?? profile.phone ?? '',
    profile.vehicleNumbers ?? existing?.vehicleNumbers ?? '',
    profile.address ?? existing?.address ?? '',
    round2(Math.max(0, Number(profile.openingBalance ?? existing?.openingBalance ?? 0) || 0)),
    round2(Math.max(0, Number(profile.defaultRate ?? existing?.defaultRate ?? 99.9) || 99.9)),
    profile.isActive !== false ? 1 : 0,
    now
  );

  // Keep denormalized names aligned if renamed
  db.prepare('UPDATE transport_credit_bills SET transport_name = ? WHERE transport_id = ?').run(
    trimmedName,
    id
  );
  db.prepare('UPDATE transport_payments SET transport_name = ? WHERE transport_id = ?').run(
    trimmedName,
    id
  );

  return getTransportById(id)!;
}

export function deleteTransportSafe(id: string):
  | { ok: true; deleted: true }
  | { ok: false; reason: 'not_found' }
  | { ok: false; reason: 'has_transactions'; billCount: number; paymentCount: number } {
  const tr = getTransportById(id);
  if (!tr) return { ok: false, reason: 'not_found' };

  const billRow = db
    .prepare('SELECT COUNT(*) AS cnt FROM transport_credit_bills WHERE transport_id = ?')
    .get(id) as { cnt: number };
  const payRow = db
    .prepare('SELECT COUNT(*) AS cnt FROM transport_payments WHERE transport_id = ?')
    .get(id) as { cnt: number };

  const billCount = Number(billRow?.cnt ?? 0);
  const paymentCount = Number(payRow?.cnt ?? 0);

  if (billCount > 0 || paymentCount > 0) {
    return { ok: false, reason: 'has_transactions', billCount, paymentCount };
  }

  db.prepare('DELETE FROM transports WHERE id = ?').run(id);
  return { ok: true, deleted: true };
}

export function setTransportArchived(id: string, archived: boolean): TransportProfile | null {
  const tr = getTransportById(id);
  if (!tr) return null;
  db.prepare('UPDATE transports SET is_active = ? WHERE id = ?').run(archived ? 0 : 1, id);
  return getTransportById(id);
}

export function listTransportsWithSummary(params?: {
  fromDate?: string;
  toDate?: string;
}): {
  transports: TransportSummaryRow[];
  totals: { totalCredit: number; totalReceived: number; totalOutstanding: number };
} {
  ensureDefaultTransports();
  const allTr = db
    .prepare('SELECT * FROM transports ORDER BY is_active DESC, name ASC')
    .all() as Array<Record<string, unknown>>;

  const hasRange = Boolean(params?.fromDate && params?.toDate);
  const bills = hasRange
    ? (db
        .prepare('SELECT * FROM transport_credit_bills WHERE date >= ? AND date <= ?')
        .all(params!.fromDate!, params!.toDate!) as Array<Record<string, unknown>>)
    : (db.prepare('SELECT * FROM transport_credit_bills').all() as Array<Record<string, unknown>>);

  const payments = hasRange
    ? (db
        .prepare('SELECT * FROM transport_payments WHERE date >= ? AND date <= ?')
        .all(params!.fromDate!, params!.toDate!) as Array<Record<string, unknown>>)
    : (db.prepare('SELECT * FROM transport_payments').all() as Array<Record<string, unknown>>);

  let grandCredit = 0;
  let grandReceived = 0;

  const transports: TransportSummaryRow[] = allTr.map((t) => {
    const id = String(t.id);
    const opening = hasRange ? 0 : round2(Number(t.opening_balance ?? 0));
    const trBills = bills.filter((b) => String(b.transport_id) === id);
    const trPayments = payments.filter((p) => String(p.transport_id) === id);

    const billsSum = round2(trBills.reduce((s, b) => s + Number(b.bill_amount), 0));
    const totalLitres = round2(trBills.reduce((s, b) => s + Number(b.litres ?? 0), 0));
    const totalCredit = round2(opening + billsSum);
    const totalReceived = round2(trPayments.reduce((s, p) => s + Number(p.amount), 0));
    const outstandingBalance = round2(totalCredit - totalReceived);

    const dates = [
      ...trBills.map((b) => String(b.date)),
      ...trPayments.map((p) => String(p.date)),
    ].sort();
    const lastTransactionDate = dates.length > 0 ? dates[dates.length - 1] : '';

    grandCredit += totalCredit;
    grandReceived += totalReceived;

    return {
      id,
      name: String(t.name),
      contactPerson: String(t.contact_person ?? ''),
      phone: String(t.phone ?? ''),
      whatsappPhone: String(t.whatsapp_phone ?? t.phone ?? ''),
      vehicleNumbers: String(t.vehicle_numbers ?? ''),
      address: String(t.address ?? ''),
      openingBalance: Number(t.opening_balance ?? 0),
      defaultRate: Number(t.default_rate ?? 99.9) || 99.9,
      isActive: Number(t.is_active) === 1,
      createdAt: String(t.created_at),
      billCount: trBills.length,
      paymentCount: trPayments.length,
      totalLitres,
      totalCredit,
      totalReceived,
      outstandingBalance,
      lastTransactionDate,
    };
  });

  grandCredit = round2(grandCredit);
  grandReceived = round2(grandReceived);

  return {
    transports,
    totals: {
      totalCredit: grandCredit,
      totalReceived: grandReceived,
      totalOutstanding: round2(grandCredit - grandReceived),
    },
  };
}

export function getTransportLedger(
  transportId: string,
  fromDate?: string,
  toDate?: string
): TransportLedgerResponse | null {
  const transport = getTransportById(transportId);
  if (!transport) return null;

  const allBills = db
    .prepare('SELECT * FROM transport_credit_bills WHERE transport_id = ? ORDER BY date ASC, created_at ASC')
    .all(transportId) as Array<Record<string, unknown>>;

  const allPayments = db
    .prepare('SELECT * FROM transport_payments WHERE transport_id = ? ORDER BY date ASC, created_at ASC')
    .all(transportId) as Array<Record<string, unknown>>;

  const totalLitresAllTime = round2(
    allBills.reduce((s, b) => s + Number(b.litres ?? 0), 0)
  );
  const totalCreditAllTime = round2(
    transport.openingBalance + allBills.reduce((s, b) => s + Number(b.bill_amount), 0)
  );
  const totalReceivedAllTime = round2(
    allPayments.reduce((s, p) => s + Number(p.amount), 0)
  );
  const outstandingBalance = round2(totalCreditAllTime - totalReceivedAllTime);

  const hasRange = Boolean(fromDate && toDate);
  let broughtForwardBalance = round2(transport.openingBalance);

  if (hasRange) {
    for (const b of allBills) {
      if (String(b.date) < fromDate!) broughtForwardBalance += Number(b.bill_amount);
    }
    for (const p of allPayments) {
      if (String(p.date) < fromDate!) broughtForwardBalance -= Number(p.amount);
    }
    broughtForwardBalance = round2(broughtForwardBalance);
  }

  const rawEvents: Array<{
    id: string;
    date: string;
    type: 'credit' | 'payment';
    billNumber: string;
    vehicleNumber: string;
    litres: number;
    rate: number;
    reference: string;
    billAmount: number;
    receivedAmount: number;
    paymentMode: string;
    remarks: string;
    createdAt: string;
  }> = [];

  for (const b of allBills) {
    const d = String(b.date);
    if (hasRange && (d < fromDate! || d > toDate!)) continue;
    rawEvents.push({
      id: String(b.id),
      date: d,
      type: 'credit',
      billNumber: String(b.bill_number ?? ''),
      vehicleNumber: String(b.vehicle_number ?? ''),
      litres: round2(Number(b.litres ?? 0)),
      rate: round2(Number(b.rate ?? 0)),
      reference: String(b.daily_account_ref || ''),
      billAmount: round2(Number(b.bill_amount)),
      receivedAmount: 0,
      paymentMode: '',
      remarks: String(b.remarks ?? ''),
      createdAt: String(b.created_at),
    });
  }

  for (const p of allPayments) {
    const d = String(p.date);
    if (hasRange && (d < fromDate! || d > toDate!)) continue;
    const modeLabel = String(p.payment_mode ?? 'Cash');
    rawEvents.push({
      id: String(p.id),
      date: d,
      type: 'payment',
      billNumber: '',
      vehicleNumber: modeLabel,
      litres: 0,
      rate: 0,
      reference: String(p.reference_number || ''),
      billAmount: 0,
      receivedAmount: round2(Number(p.amount)),
      paymentMode: modeLabel,
      remarks: String(p.remarks ?? ''),
      createdAt: String(p.created_at),
    });
  }

  // Sort chronologically: by date, payment before credit on same date (matches Excel statement), then bill_number ASC, then createdAt
  rawEvents.sort((a, b) => {
    const dc = a.date.localeCompare(b.date);
    if (dc !== 0) return dc;
    if (a.type !== b.type) return a.type === 'payment' ? -1 : 1;
    if (a.type === 'credit' && b.type === 'credit') {
      const na = /^\d+$/.test(a.billNumber) ? Number(a.billNumber) : Number.MAX_SAFE_INTEGER;
      const nb = /^\d+$/.test(b.billNumber) ? Number(b.billNumber) : Number.MAX_SAFE_INTEGER;
      if (na !== nb) return na - nb;
    }
    return a.createdAt.localeCompare(b.createdAt);
  });

  const entries: TransportLedgerEntry[] = [];
  let running = broughtForwardBalance;

  if (Math.abs(broughtForwardBalance) > 0.009) {
    entries.push({
      id: 'opening-bf',
      date: hasRange ? fromDate! : '',
      type: 'opening',
      billNumber: '',
      vehicleNumber: 'PREVIOUS BILL',
      litres: 0,
      rate: 0,
      reference: hasRange ? 'Brought Forward' : 'PREVIOUS BILL',
      billAmount: broughtForwardBalance > 0 ? broughtForwardBalance : 0,
      receivedAmount: broughtForwardBalance < 0 ? Math.abs(broughtForwardBalance) : 0,
      paymentMode: '—',
      remarks: hasRange ? `Balance before ${fromDate}` : 'Opening Balance',
      runningBalance: running,
      createdAt: '',
    });
  }

  let periodLitres = 0;
  let periodCredit = 0;
  let periodReceived = 0;

  for (const ev of rawEvents) {
    periodLitres += ev.litres;
    periodCredit += ev.billAmount;
    periodReceived += ev.receivedAmount;
    running = round2(running + ev.billAmount - ev.receivedAmount);
    entries.push({
      ...ev,
      runningBalance: running,
    });
  }

  return {
    transport,
    fromDate: hasRange ? fromDate! : 'ALL',
    toDate: hasRange ? toDate! : 'ALL',
    broughtForwardBalance,
    periodLitres: round2(periodLitres),
    periodCredit: round2(periodCredit),
    periodReceived: round2(periodReceived),
    totalLitresAllTime,
    totalCreditAllTime,
    totalReceivedAllTime,
    outstandingBalance,
    entries,
  };
}

export function upsertTransportCreditBill(input: {
  id?: string;
  transportId: string;
  date: string;
  billNumber?: string;
  vehicleNumber?: string;
  litres?: number;
  rate?: number;
  billAmount?: number;
  remarks?: string;
}): TransportCreditBillRecord | null {
  const tr = getTransportById(input.transportId);
  if (!tr) return null;

  const id = input.id?.trim() || `tcb-man-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  const now = new Date().toISOString();
  const litres = round2(Math.max(0, Number(input.litres) || 0));
  const rate = round2(Math.max(0, Number(input.rate) || 0));
  const billAmount =
    litres > 0 && rate > 0
      ? round2(litres * rate)
      : round2(Math.max(0, Number(input.billAmount) || 0));
  const billNumber = String(input.billNumber ?? '').trim();
  const vehicleNumber = String(input.vehicleNumber ?? '').trim();
  const remarks = String(input.remarks ?? '').trim();

  const existing = db
    .prepare('SELECT id, daily_account_ref, created_at FROM transport_credit_bills WHERE id = ?')
    .get(id) as { id: string; daily_account_ref: string; created_at: string } | undefined;

  db.prepare(
    `INSERT INTO transport_credit_bills (
      id, date, transport_id, transport_name, bill_number, vehicle_number, litres, rate, bill_amount, daily_account_ref, remarks, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(id) DO UPDATE SET
      date = excluded.date,
      bill_number = excluded.bill_number,
      vehicle_number = excluded.vehicle_number,
      litres = excluded.litres,
      rate = excluded.rate,
      bill_amount = excluded.bill_amount,
      remarks = excluded.remarks`
  ).run(
    id,
    input.date,
    tr.id,
    tr.name,
    billNumber,
    vehicleNumber,
    litres,
    rate,
    billAmount,
    existing?.daily_account_ref || '',
    remarks,
    existing?.created_at || now
  );

  // Append newly entered vehicle number to transport's known vehicleNumbers list if not already present
  if (vehicleNumber) {
    const known = tr.vehicleNumbers
      .split(',')
      .map((v) => v.trim())
      .filter(Boolean);
    if (!known.some((v) => v.toLowerCase() === vehicleNumber.toLowerCase())) {
      const nextVehicles = [...known, vehicleNumber].join(', ');
      db.prepare('UPDATE transports SET vehicle_numbers = ? WHERE id = ?').run(nextVehicles, tr.id);
    }
  }

  return {
    id,
    date: input.date,
    transportId: tr.id,
    transportName: tr.name,
    billNumber,
    vehicleNumber,
    litres,
    rate,
    billAmount,
    dailyAccountRef: existing?.daily_account_ref || '',
    remarks,
    createdAt: existing?.created_at || now,
  };
}

export function deleteTransportCreditBill(id: string): boolean {
  const res = db.prepare('DELETE FROM transport_credit_bills WHERE id = ?').run(id);
  return Number(res.changes) > 0;
}

export function createTransportPayment(input: {
  date: string;
  transportId: string;
  amount: number;
  paymentMode: string;
  referenceNumber?: string;
  remarks?: string;
}): TransportPaymentRecord | null {
  const tr = getTransportById(input.transportId);
  if (!tr) return null;

  const id = `tpay-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  const now = new Date().toISOString();
  const amount = round2(Math.max(0, Number(input.amount) || 0));
  const mode = String(input.paymentMode || 'Cash').trim() || 'Cash';

  db.prepare(
    `INSERT INTO transport_payments (
      id, date, transport_id, transport_name, amount, payment_mode, reference_number, remarks, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    id,
    input.date,
    tr.id,
    tr.name,
    amount,
    mode,
    input.referenceNumber || '',
    input.remarks || '',
    now
  );

  return {
    id,
    date: input.date,
    transportId: tr.id,
    transportName: tr.name,
    amount,
    paymentMode: mode,
    referenceNumber: input.referenceNumber || '',
    remarks: input.remarks || '',
    createdAt: now,
  };
}

export function deleteTransportPayment(id: string): boolean {
  const res = db.prepare('DELETE FROM transport_payments WHERE id = ?').run(id);
  return Number(res.changes) > 0;
}

export function listTransportPayments(params?: {
  fromDate?: string;
  toDate?: string;
  transportId?: string;
}): TransportPaymentRecord[] {
  let sql = 'SELECT * FROM transport_payments WHERE 1=1';
  const args: Array<string | number> = [];
  if (params?.fromDate && params?.toDate) {
    sql += ' AND date >= ? AND date <= ?';
    args.push(params.fromDate, params.toDate);
  }
  if (params?.transportId) {
    sql += ' AND transport_id = ?';
    args.push(params.transportId);
  }
  sql += ' ORDER BY date DESC, created_at DESC LIMIT 400';

  const rows = db.prepare(sql).all(...args) as Array<Record<string, unknown>>;
  return rows.map((p) => ({
    id: String(p.id),
    date: String(p.date),
    transportId: String(p.transport_id),
    transportName: String(p.transport_name),
    amount: Number(p.amount),
    paymentMode: String(p.payment_mode ?? 'Cash') as PaymentMode,
    referenceNumber: String(p.reference_number ?? ''),
    remarks: String(p.remarks ?? ''),
    createdAt: String(p.created_at),
  }));
}

export function listTransportCreditBills(params?: {
  fromDate?: string;
  toDate?: string;
  transportId?: string;
}): TransportCreditBillRecord[] {
  let sql = 'SELECT * FROM transport_credit_bills WHERE 1=1';
  const args: Array<string | number> = [];
  if (params?.fromDate && params?.toDate) {
    sql += ' AND date >= ? AND date <= ?';
    args.push(params.fromDate, params.toDate);
  }
  if (params?.transportId) {
    sql += ' AND transport_id = ?';
    args.push(params.transportId);
  }
  sql += ' ORDER BY date DESC, created_at DESC LIMIT 400';

  const rows = db.prepare(sql).all(...args) as Array<Record<string, unknown>>;
  return rows.map((b) => ({
    id: String(b.id),
    date: String(b.date),
    transportId: String(b.transport_id),
    transportName: String(b.transport_name),
    billNumber: String(b.bill_number ?? ''),
    vehicleNumber: String(b.vehicle_number ?? ''),
    litres: round2(Number(b.litres ?? 0)),
    rate: round2(Number(b.rate ?? 0)),
    billAmount: Number(b.bill_amount),
    dailyAccountRef: String(b.daily_account_ref ?? ''),
    remarks: String(b.remarks ?? ''),
    createdAt: String(b.created_at),
  }));
}

// ---------- Dedicated Yola Logistics Credit Ledger ----------
const DEFAULT_YOLA_SETTINGS: YolaSettings = {
  previousBillBalance: 0,
  previousBillLabel: 'PREVIOUS BILL',
  defaultRate: 99.9,
  whatsappPhone: '',
  contactName: 'Yola Logistics',
  knownVehicles: [
    'TN 47 BC 6232',
    'TN 47 BC 9551',
    'TN 47 BD 0679',
    'TN 47 BE 2437',
    'TN 47 BC 6526',
    'TN 47 BE 2445',
    'TN 47 BE 3064',
    'TN 47 BE 2520',
    'TN 52 B 6105',
  ],
};

export function getYolaSettings(): YolaSettings {
  const row = db
    .prepare('SELECT value_json FROM app_settings WHERE key = ?')
    .get('yola_settings') as { value_json: string } | undefined;
  if (!row) return { ...DEFAULT_YOLA_SETTINGS };
  try {
    const parsed = JSON.parse(row.value_json) as Partial<YolaSettings>;
    return {
      previousBillBalance: round2(Number(parsed.previousBillBalance) || 0),
      previousBillLabel: (parsed.previousBillLabel || 'PREVIOUS BILL').trim() || 'PREVIOUS BILL',
      defaultRate: round2(Number(parsed.defaultRate) || DEFAULT_YOLA_SETTINGS.defaultRate),
      whatsappPhone: String(parsed.whatsappPhone ?? '').trim(),
      contactName: String(parsed.contactName ?? 'Yola Logistics').trim() || 'Yola Logistics',
      knownVehicles: Array.isArray(parsed.knownVehicles)
        ? Array.from(new Set(parsed.knownVehicles.map((v) => String(v).trim()).filter(Boolean)))
        : [...DEFAULT_YOLA_SETTINGS.knownVehicles],
    };
  } catch {
    return { ...DEFAULT_YOLA_SETTINGS };
  }
}

export function saveYolaSettings(patch: Partial<YolaSettings>): YolaSettings {
  const current = getYolaSettings();
  const merged: YolaSettings = {
    previousBillBalance:
      patch.previousBillBalance !== undefined
        ? round2(Number(patch.previousBillBalance) || 0)
        : current.previousBillBalance,
    previousBillLabel:
      patch.previousBillLabel !== undefined
        ? String(patch.previousBillLabel).trim() || 'PREVIOUS BILL'
        : current.previousBillLabel,
    defaultRate:
      patch.defaultRate !== undefined
        ? round2(Math.max(0, Number(patch.defaultRate) || 0))
        : current.defaultRate,
    whatsappPhone:
      patch.whatsappPhone !== undefined
        ? String(patch.whatsappPhone).trim()
        : current.whatsappPhone,
    contactName:
      patch.contactName !== undefined
        ? String(patch.contactName).trim() || 'Yola Logistics'
        : current.contactName,
    knownVehicles: Array.isArray(patch.knownVehicles)
      ? Array.from(new Set(patch.knownVehicles.map((v) => String(v).trim()).filter(Boolean)))
      : current.knownVehicles,
  };

  const now = new Date().toISOString();
  db.prepare(
    `INSERT INTO app_settings (key, value_json, updated_at)
     VALUES ('yola_settings', ?, ?)
     ON CONFLICT(key) DO UPDATE SET value_json = excluded.value_json, updated_at = excluded.updated_at`
  ).run(JSON.stringify(merged), now);

  return merged;
}

function rowToYolaEntry(r: Record<string, unknown>): YolaLedgerEntry {
  return {
    id: String(r.id),
    date: String(r.date),
    entryType: (String(r.entry_type) === 'payment' ? 'payment' : 'bill') as YolaEntryType,
    billNumber: String(r.bill_number ?? ''),
    vehicleNumber: String(r.vehicle_number ?? ''),
    litres: round2(Number(r.litres) || 0),
    rate: round2(Number(r.rate) || 0),
    amount: round2(Number(r.amount) || 0),
    receivedAmount: round2(Number(r.received_amount) || 0),
    remarks: String(r.remarks ?? ''),
    dailyAccountRef: String(r.daily_account_ref ?? ''),
    sortOrder: Number(r.sort_order) || 0,
    createdAt: String(r.created_at ?? ''),
  };
}

export function upsertYolaEntry(input: {
  id?: string;
  date: string;
  entryType?: YolaEntryType;
  billNumber?: string;
  vehicleNumber?: string;
  litres?: number;
  rate?: number;
  amount?: number;
  receivedAmount?: number;
  remarks?: string;
  dailyAccountRef?: string;
  sortOrder?: number;
}): YolaLedgerEntry {
  const id = input.id?.trim() || `yola-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  const now = new Date().toISOString();
  const litres = round2(Math.max(0, Number(input.litres) || 0));
  const rate = round2(Math.max(0, Number(input.rate) || 0));
  const receivedAmount = round2(Math.max(0, Number(input.receivedAmount) || 0));

  // Auto-calculate Amount = Litres * Rate when litres & rate are provided
  const computedAmount =
    litres > 0 && rate > 0
      ? round2(litres * rate)
      : round2(Math.max(0, Number(input.amount) || 0));

  const entryType: YolaEntryType =
    input.entryType === 'payment' || (computedAmount === 0 && receivedAmount > 0)
      ? 'payment'
      : 'bill';

  const billNumber = String(input.billNumber ?? '').trim();
  const vehicleNumber = String(input.vehicleNumber ?? '').trim();
  const remarks = String(input.remarks ?? '').trim();
  const dailyAccountRef = String(input.dailyAccountRef ?? '').trim();

  const existing = db
    .prepare('SELECT id, sort_order, created_at FROM yola_ledger_entries WHERE id = ?')
    .get(id) as { id: string; sort_order: number; created_at: string } | undefined;

  let sortOrder = input.sortOrder;
  if (sortOrder === undefined) {
    if (existing) {
      sortOrder = existing.sort_order;
    } else {
      const maxRow = db
        .prepare('SELECT COALESCE(MAX(sort_order), 0) AS m FROM yola_ledger_entries WHERE date = ?')
        .get(input.date) as { m: number };
      sortOrder = Number(maxRow?.m ?? 0) + 1;
    }
  }

  db.prepare(
    `INSERT INTO yola_ledger_entries (
      id, date, entry_type, bill_number, vehicle_number, litres, rate, amount, received_amount, remarks, daily_account_ref, sort_order, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(id) DO UPDATE SET
      date = excluded.date,
      entry_type = excluded.entry_type,
      bill_number = excluded.bill_number,
      vehicle_number = excluded.vehicle_number,
      litres = excluded.litres,
      rate = excluded.rate,
      amount = excluded.amount,
      received_amount = excluded.received_amount,
      remarks = excluded.remarks,
      sort_order = excluded.sort_order`
  ).run(
    id,
    input.date,
    entryType,
    billNumber,
    vehicleNumber,
    litres,
    rate,
    computedAmount,
    receivedAmount,
    remarks,
    dailyAccountRef,
    sortOrder,
    existing?.created_at || now
  );

  // Remember new vehicle numbers for autocomplete on bill entries
  if (entryType === 'bill' && vehicleNumber && vehicleNumber.toUpperCase() !== 'DAILY ACCOUNTS') {
    const cfg = getYolaSettings();
    if (!cfg.knownVehicles.some((v) => v.toLowerCase() === vehicleNumber.toLowerCase())) {
      saveYolaSettings({ knownVehicles: [...cfg.knownVehicles, vehicleNumber] });
    }
  }

  const saved = db
    .prepare('SELECT * FROM yola_ledger_entries WHERE id = ?')
    .get(id) as Record<string, unknown>;
  return rowToYolaEntry(saved);
}

export function deleteYolaEntry(id: string): boolean {
  const res = db.prepare('DELETE FROM yola_ledger_entries WHERE id = ?').run(id);
  return Number(res.changes) > 0;
}

export function getYolaLedger(fromDate?: string, toDate?: string): YolaLedgerResponse {
  const settings = getYolaSettings();
  const rows = db
    .prepare(
      `SELECT * FROM yola_ledger_entries
       ORDER BY date ASC,
                CASE WHEN entry_type = 'payment' THEN 0 ELSE 1 END ASC,
                sort_order ASC,
                CAST(NULLIF(bill_number, '') AS INTEGER) ASC,
                created_at ASC`
    )
    .all() as Array<Record<string, unknown>>;

  const allEntries = rows.map(rowToYolaEntry);
  const hasRange = Boolean(fromDate && toDate);

  let allTimeLitres = 0;
  let allTimeAmount = 0;
  let allTimeReceived = 0;
  let allTimeRunning = round2(settings.previousBillBalance);

  let broughtForward = round2(settings.previousBillBalance);
  let periodLitres = 0;
  let periodAmount = 0;
  let periodReceived = 0;

  const filteredWithRunning: CalculatedYolaLedgerRow[] = [];

  for (const entry of allEntries) {
    allTimeLitres += entry.litres;
    allTimeAmount += entry.amount;
    allTimeReceived += entry.receivedAmount;
    allTimeRunning = round2(allTimeRunning + entry.amount - entry.receivedAmount);

    if (hasRange) {
      if (entry.date < fromDate!) {
        broughtForward = round2(broughtForward + entry.amount - entry.receivedAmount);
        continue;
      }
      if (entry.date > toDate!) {
        continue;
      }
    }

    periodLitres += entry.litres;
    periodAmount += entry.amount;
    periodReceived += entry.receivedAmount;
    filteredWithRunning.push({
      ...entry,
      runningBalance: allTimeRunning,
    });
  }

  const closingBalance =
    filteredWithRunning.length > 0
      ? filteredWithRunning[filteredWithRunning.length - 1].runningBalance
      : broughtForward;

  return {
    settings,
    fromDate: hasRange ? fromDate! : 'ALL',
    toDate: hasRange ? toDate! : 'ALL',
    previousBillBalance: round2(broughtForward),
    periodLitres: round2(periodLitres),
    periodAmount: round2(periodAmount),
    periodReceived: round2(periodReceived),
    closingBalance: round2(closingBalance),
    allTimeLitres: round2(allTimeLitres),
    allTimeAmount: round2(allTimeAmount),
    allTimeReceived: round2(allTimeReceived),
    allTimeOutstanding: round2(allTimeRunning),
    entries: filteredWithRunning,
  };
}

// Keep unused import lint-free if needed
// ---------- Independent BPCL Daily Stock Register (DSR ENTRY) ----------

function computeBpclDsrRow(raw: {
  date: string;
  product: string;
  openingStock: number;
  openingStockOverride: boolean;
  openingStockOverrideReason: string;
  receipts: number;
  actualSales: number;
  tank1Dip: number;
  tank1Stock: number;
  tank2Dip: number;
  tank2Stock: number;
  tank3Dip: number;
  tank3Stock: number;
  pump1Opening: number;
  pump1Sales: number;
  pump2Opening: number;
  pump2Sales: number;
  pump3Opening: number;
  pump3Sales: number;
  pump4Opening: number;
  pump4Sales: number;
  pump5Opening: number;
  pump5Sales: number;
  pumpTesting: number;
  waterDip: number;
  remarks: string;
  exists?: boolean;
  updatedBy?: string;
  updatedAt?: string;
}): BpclDsrRow {
  const openingStock = round2(Number(raw.openingStock) || 0);
  const receipts = round2(Math.max(0, Number(raw.receipts) || 0));
  // 1. Col 4 (Total) = Col 2 (Opening) + Col 3 (Receipts)
  const totalStock = round2(openingStock + receipts);

  const tank1Dip = round2(Math.max(0, Number(raw.tank1Dip) || 0));
  const tank1Stock = round2(Math.max(0, Number(raw.tank1Stock) || 0));
  const tank2Dip = round2(Math.max(0, Number(raw.tank2Dip) || 0));
  const tank2Stock = round2(Math.max(0, Number(raw.tank2Stock) || 0));
  const tank3Dip = round2(Math.max(0, Number(raw.tank3Dip) || 0));
  const tank3Stock = round2(Math.max(0, Number(raw.tank3Stock) || 0));
  // 5. Col 14 (Total Dip Stock) = Col 9 + Col 11 + Col 13
  const totalDipStock = round2(tank1Stock + tank2Stock + tank3Stock);

  const pump1Opening = round2(Math.max(0, Number(raw.pump1Opening) || 0));
  const pump1Sales = round2(Math.max(0, Number(raw.pump1Sales) || 0));
  const pump2Opening = round2(Math.max(0, Number(raw.pump2Opening) || 0));
  const pump2Sales = round2(Math.max(0, Number(raw.pump2Sales) || 0));
  const pump3Opening = round2(Math.max(0, Number(raw.pump3Opening) || 0));
  const pump3Sales = round2(Math.max(0, Number(raw.pump3Sales) || 0));
  const pump4Opening = round2(Math.max(0, Number(raw.pump4Opening) || 0));
  const pump4Sales = round2(Math.max(0, Number(raw.pump4Sales) || 0));
  const pump5Opening = round2(Math.max(0, Number(raw.pump5Opening) || 0));
  const pump5Sales = round2(Math.max(0, Number(raw.pump5Sales) || 0));

  // 6. Col 25 (Total Meter Sales) = Col 16 + Col 18 + Col 20 + Col 22 (Pump I..IV Sales)
  const totalMeterSales = round2(pump1Sales + pump2Sales + pump3Sales + pump4Sales);

  // 2. Col 5 (Actual Sales) = Col 25 (Total Meter Sales)
  const actualSales = totalMeterSales;

  // 3. Col 6 (Closing Stock) = Col 4 (Total Stock) - Col 5 (Actual Sales)
  const closingStock = round2(totalStock - actualSales);

  // 4. Col 7 (Variation) = Col 14 (Total Dip Stock / Col 9) - Col 6 (Closing Stock)
  const variation = round2(totalDipStock - closingStock);

  const pumpTesting = round2(Math.max(0, Number(raw.pumpTesting) || 0));
  const waterDip = round2(Math.max(0, Number(raw.waterDip) || 0));

  return {
    date: raw.date,
    product: raw.product || 'EBMS',
    openingStock,
    openingStockOverride: Boolean(raw.openingStockOverride),
    openingStockOverrideReason: String(raw.openingStockOverrideReason || ''),
    receipts,
    totalStock,
    actualSales,
    closingStock,
    variation,
    tank1Dip,
    tank1Stock,
    tank2Dip,
    tank2Stock,
    tank3Dip,
    tank3Stock,
    totalDipStock,
    pump1Opening,
    pump1Sales,
    pump2Opening,
    pump2Sales,
    pump3Opening,
    pump3Sales,
    pump4Opening,
    pump4Sales,
    pump5Opening,
    pump5Sales,
    totalMeterSales,
    pumpTesting,
    waterDip,
    remarks: String(raw.remarks || ''),
    exists: raw.exists,
    updatedBy: raw.updatedBy,
    updatedAt: raw.updatedAt,
  };
}

function mapBpclDsrDbRow(r: Record<string, unknown>): BpclDsrRow {
  return computeBpclDsrRow({
    date: String(r.date),
    product: String(r.product || 'EBMS'),
    openingStock: Number(r.opening_stock) || 0,
    openingStockOverride: Number(r.opening_stock_override) === 1,
    openingStockOverrideReason: String(r.opening_stock_override_reason || ''),
    receipts: Number(r.receipts) || 0,
    actualSales: Number(r.actual_sales) || 0,
    tank1Dip: Number(r.tank1_dip) || 0,
    tank1Stock: Number(r.tank1_stock) || 0,
    tank2Dip: Number(r.tank2_dip) || 0,
    tank2Stock: Number(r.tank2_stock) || 0,
    tank3Dip: Number(r.tank3_dip) || 0,
    tank3Stock: Number(r.tank3_stock) || 0,
    pump1Opening: Number(r.pump1_opening) || 0,
    pump1Sales: Number(r.pump1_sales) || 0,
    pump2Opening: Number(r.pump2_opening) || 0,
    pump2Sales: Number(r.pump2_sales) || 0,
    pump3Opening: Number(r.pump3_opening) || 0,
    pump3Sales: Number(r.pump3_sales) || 0,
    pump4Opening: Number(r.pump4_opening) || 0,
    pump4Sales: Number(r.pump4_sales) || 0,
    pump5Opening: Number(r.pump5_opening) || 0,
    pump5Sales: Number(r.pump5_sales) || 0,
    pumpTesting: Number(r.pump_testing) || 0,
    waterDip: Number(r.water_dip) || 0,
    remarks: String(r.remarks || ''),
    exists: true,
    updatedBy: String(r.updated_by || 'admin'),
    updatedAt: String(r.updated_at || ''),
  });
}

export function getBpclDsrMonth(
  year: number,
  month: number,
  product = 'EBMS'
): BpclDsrMonthResponse {
  const ym = `${year}-${String(month).padStart(2, '0')}`;
  const daysInMonth = daysInCalendarMonth(year, month);
  const firstDate = `${ym}-01`;
  const lastDate = `${ym}-${String(daysInMonth).padStart(2, '0')}`;

  // Previous month's last saved row for automatic Day 1 Opening Stock
  const prevRowRaw = db
    .prepare(
      `SELECT * FROM bpcl_dsr_entries
       WHERE product = ? AND date < ?
       ORDER BY date DESC
       LIMIT 1`
    )
    .get(product, firstDate) as Record<string, unknown> | undefined;

  const prevComputed = prevRowRaw ? mapBpclDsrDbRow(prevRowRaw) : null;
  const prevMonthClosingStock = prevComputed ? prevComputed.closingStock : null;
  const prevMonthLastDate = prevComputed ? prevComputed.date : null;

  // All saved rows for this month
  const monthRowsRaw = db
    .prepare(
      `SELECT * FROM bpcl_dsr_entries
       WHERE product = ? AND date >= ? AND date <= ?
       ORDER BY date ASC`
    )
    .all(product, firstDate, lastDate) as Record<string, unknown>[];

  const byDate = new Map<string, BpclDsrRow>();
  for (const r of monthRowsRaw) {
    const mapped = mapBpclDsrDbRow(r);
    byDate.set(mapped.date, mapped);
  }

  // Build full calendar month (Day 1..N) with automatic Opening Stock chaining
  // Col 5 (Actual Sales) = Col 25 (Total Meter Sales)
  // Today's Closing Stock = Previous Closing Stock + Today's Receipts - Col 5 (Actual Sales)
  const rows: BpclDsrRow[] = [];
  let carryClosing: number | null = prevMonthClosingStock;

  for (let d = 1; d <= daysInMonth; d++) {
    const dateStr = `${ym}-${String(d).padStart(2, '0')}`;
    const saved = byDate.get(dateStr);

    if (saved) {
      const opening =
        saved.openingStockOverride || carryClosing === null ? saved.openingStock : carryClosing;
      const computed = computeBpclDsrRow({
        ...saved,
        openingStock: opening,
        exists: true,
      });
      rows.push(computed);
      carryClosing = computed.closingStock;
    } else {
      const opening = carryClosing ?? 0;
      const empty = computeBpclDsrRow({
        date: dateStr,
        product,
        openingStock: opening,
        openingStockOverride: false,
        openingStockOverrideReason: '',
        receipts: 0,
        actualSales: 0,
        tank1Dip: 0,
        tank1Stock: 0,
        tank2Dip: 0,
        tank2Stock: 0,
        tank3Dip: 0,
        tank3Stock: 0,
        pump1Opening: 0,
        pump1Sales: 0,
        pump2Opening: 0,
        pump2Sales: 0,
        pump3Opening: 0,
        pump3Sales: 0,
        pump4Opening: 0,
        pump4Sales: 0,
        pump5Opening: 0,
        pump5Sales: 0,
        pumpTesting: 0,
        waterDip: 0,
        remarks: '',
        exists: false,
      });
      rows.push(empty);
      carryClosing = empty.closingStock;
    }
  }

  const monthsHistory = listBpclDsrMonthsHistory(product);
  const auditLogs = listBpclDsrAuditLogs(product, ym, 80);

  return {
    year,
    month,
    product,
    prevMonthClosingStock,
    prevMonthLastDate,
    rows,
    monthsHistory,
    auditLogs,
  };
}

export function saveBpclDsrRows(
  rows: BpclDsrRow[],
  updatedBy = 'admin',
  product = 'EBMS'
): { savedCount: number } {
  const now = new Date().toISOString();
  let savedCount = 0;

  const selectExisting = db.prepare(
    'SELECT * FROM bpcl_dsr_entries WHERE date = ? AND product = ?'
  );
  const upsertStmt = db.prepare(`
    INSERT INTO bpcl_dsr_entries (
      date, product,
      opening_stock, opening_stock_override, opening_stock_override_reason,
      receipts, actual_sales,
      tank1_dip, tank1_stock, tank2_dip, tank2_stock, tank3_dip, tank3_stock,
      pump1_opening, pump1_sales, pump2_opening, pump2_sales,
      pump3_opening, pump3_sales, pump4_opening, pump4_sales,
      pump5_opening, pump5_sales,
      pump_testing, water_dip, remarks,
      updated_by, updated_at
    ) VALUES (
      ?, ?, ?, ?, ?, ?, ?,
      ?, ?, ?, ?, ?, ?,
      ?, ?, ?, ?, ?, ?, ?, ?, ?, ?,
      ?, ?, ?, ?, ?
    )
    ON CONFLICT(date, product) DO UPDATE SET
      opening_stock = excluded.opening_stock,
      opening_stock_override = excluded.opening_stock_override,
      opening_stock_override_reason = excluded.opening_stock_override_reason,
      receipts = excluded.receipts,
      actual_sales = excluded.actual_sales,
      tank1_dip = excluded.tank1_dip,
      tank1_stock = excluded.tank1_stock,
      tank2_dip = excluded.tank2_dip,
      tank2_stock = excluded.tank2_stock,
      tank3_dip = excluded.tank3_dip,
      tank3_stock = excluded.tank3_stock,
      pump1_opening = excluded.pump1_opening,
      pump1_sales = excluded.pump1_sales,
      pump2_opening = excluded.pump2_opening,
      pump2_sales = excluded.pump2_sales,
      pump3_opening = excluded.pump3_opening,
      pump3_sales = excluded.pump3_sales,
      pump4_opening = excluded.pump4_opening,
      pump4_sales = excluded.pump4_sales,
      pump5_opening = excluded.pump5_opening,
      pump5_sales = excluded.pump5_sales,
      pump_testing = excluded.pump_testing,
      water_dip = excluded.water_dip,
      remarks = excluded.remarks,
      updated_by = excluded.updated_by,
      updated_at = excluded.updated_at
  `);

  const insertAudit = db.prepare(`
    INSERT INTO bpcl_dsr_audit_logs (
      id, date, product, action, summary, reason, updated_by, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `);

  for (const input of rows) {
    if (!input.date || !/^\d{4}-\d{2}-\d{2}$/.test(input.date)) continue;
    const prod = input.product || product || 'EBMS';
    const clean = computeBpclDsrRow({ ...input, product: prod });
    const prevRaw = selectExisting.get(clean.date, prod) as Record<string, unknown> | undefined;
    const prev = prevRaw ? mapBpclDsrDbRow(prevRaw) : null;

    upsertStmt.run(
      clean.date,
      prod,
      clean.openingStock,
      clean.openingStockOverride ? 1 : 0,
      clean.openingStockOverrideReason,
      clean.receipts,
      clean.actualSales,
      clean.tank1Dip,
      clean.tank1Stock,
      clean.tank2Dip,
      clean.tank2Stock,
      clean.tank3Dip,
      clean.tank3Stock,
      clean.pump1Opening,
      clean.pump1Sales,
      clean.pump2Opening,
      clean.pump2Sales,
      clean.pump3Opening,
      clean.pump3Sales,
      clean.pump4Opening,
      clean.pump4Sales,
      clean.pump5Opening,
      clean.pump5Sales,
      clean.pumpTesting,
      clean.waterDip,
      clean.remarks,
      updatedBy,
      now
    );

    const isOverrideChange =
      clean.openingStockOverride &&
      (!prev ||
        !prev.openingStockOverride ||
        Math.abs(prev.openingStock - clean.openingStock) > 0.009);

    const action: BpclDsrAuditLog['action'] = isOverrideChange
      ? 'opening_override'
      : prev
      ? 'update'
      : 'create';

    const summary = isOverrideChange
      ? `Opening Stock manually set to ${clean.openingStock} L (was ${prev ? prev.openingStock : 0} L); Closing ${clean.closingStock} L`
      : `Saved DSR: Open ${clean.openingStock} L, Rcpt ${clean.receipts} L, Sales ${clean.actualSales} L, Close ${clean.closingStock} L, Dip ${clean.totalDipStock} L, Var ${clean.variation >= 0 ? '+' : ''}${clean.variation} L`;

    insertAudit.run(
      `dsra-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      clean.date,
      prod,
      action,
      summary,
      clean.openingStockOverrideReason || '',
      updatedBy,
      now
    );

    savedCount++;
  }

  // Cascade recalculated Closing Stock -> subsequent saved days' Opening Stock (respecting manual overrides)
  const validDates = rows
    .map((r) => r.date)
    .filter((d) => /^\d{4}-\d{2}-\d{2}$/.test(d))
    .sort();
  const earliestDate = validDates[0];
  if (earliestDate) {
    cascadeBpclDsrOpeningStockFromInTx(product || 'EBMS', earliestDate, now);
  }

  // Sync latest saved DSR date's Column 14 (Total Dip Stock) into fuel_tanks (no duplicate records)
  const latestSavedDate = validDates[validDates.length - 1];
  if (latestSavedDate) {
    const prodKey = (product || 'EBMS').toUpperCase() === 'HSD' ? 'HSD' : 'EBMS';
    const fuelType: FuelType = prodKey === 'HSD' ? 'HSD' : 'MS';
    const dsrRow = db
      .prepare(
        `SELECT tank1_stock, tank2_stock, tank3_stock FROM bpcl_dsr_entries WHERE date = ? AND product = ?`
      )
      .get(latestSavedDate, prodKey) as Record<string, unknown> | undefined;
    if (dsrRow) {
      const col14 = round2(
        Math.max(0, Number(dsrRow.tank1_stock) || 0) +
          Math.max(0, Number(dsrRow.tank2_stock) || 0) +
          Math.max(0, Number(dsrRow.tank3_stock) || 0)
      );
      const matchingTanks = db
        .prepare('SELECT id FROM fuel_tanks WHERE fuel_type = ? ORDER BY sort_order ASC, tank_name ASC')
        .all(fuelType) as Array<{ id: string }>;
      if (matchingTanks.length === 1) {
        db.prepare('UPDATE fuel_tanks SET current_stock = ?, last_updated_at = ? WHERE id = ?').run(
          col14,
          now,
          matchingTanks[0].id
        );
      } else if (matchingTanks.length > 1) {
        const perTank = [
          round2(Math.max(0, Number(dsrRow.tank1_stock) || 0)),
          round2(Math.max(0, Number(dsrRow.tank2_stock) || 0)),
          round2(Math.max(0, Number(dsrRow.tank3_stock) || 0)),
        ];
        matchingTanks.forEach((t, idx) => {
          db.prepare('UPDATE fuel_tanks SET current_stock = ?, last_updated_at = ? WHERE id = ?').run(
            perTank[idx] ?? 0,
            now,
            t.id
          );
        });
      }
    }
  }

  return { savedCount };
}

export function listBpclDsrMonthsHistory(product = 'EBMS'): BpclDsrMonthHistoryRow[] {
  const allRows = db
    .prepare(
      `SELECT * FROM bpcl_dsr_entries
       WHERE product = ?
       ORDER BY date ASC`
    )
    .all(product) as Record<string, unknown>[];

  const byMonth = new Map<string, BpclDsrRow[]>();
  for (const r of allRows) {
    const mapped = mapBpclDsrDbRow(r);
    const ym = mapped.date.slice(0, 7);
    const arr = byMonth.get(ym) ?? [];
    arr.push(mapped);
    byMonth.set(ym, arr);
  }

  const result: BpclDsrMonthHistoryRow[] = [];
  for (const [month, list] of byMonth.entries()) {
    const last = list[list.length - 1];
    result.push({
      month,
      daysRecorded: list.length,
      totalReceipts: round2(list.reduce((s, r) => s + r.receipts, 0)),
      totalActualSales: round2(list.reduce((s, r) => s + r.actualSales, 0)),
      totalMeterSales: round2(list.reduce((s, r) => s + r.totalMeterSales, 0)),
      totalPumpTesting: round2(list.reduce((s, r) => s + r.pumpTesting, 0)),
      totalVariation: round2(list.reduce((s, r) => s + r.variation, 0)),
      lastClosingStock: last ? last.closingStock : 0,
    });
  }

  return result.sort((a, b) => b.month.localeCompare(a.month));
}

export function listBpclDsrEntriesRange(params?: {
  product?: string;
  year?: number;
  fromDate?: string;
  toDate?: string;
}): BpclDsrRow[] {
  const product = params?.product || 'EBMS';
  let rows: Record<string, unknown>[];

  if (params?.year) {
    const prefix = `${params.year}-`;
    rows = db
      .prepare(
        `SELECT * FROM bpcl_dsr_entries
         WHERE product = ? AND date LIKE ?
         ORDER BY date ASC`
      )
      .all(product, `${prefix}%`) as Record<string, unknown>[];
  } else if (params?.fromDate && params?.toDate) {
    rows = db
      .prepare(
        `SELECT * FROM bpcl_dsr_entries
         WHERE product = ? AND date >= ? AND date <= ?
         ORDER BY date ASC`
      )
      .all(product, params.fromDate, params.toDate) as Record<string, unknown>[];
  } else {
    rows = db
      .prepare(
        `SELECT * FROM bpcl_dsr_entries
         WHERE product = ?
         ORDER BY date ASC`
      )
      .all(product) as Record<string, unknown>[];
  }

  return rows.map(mapBpclDsrDbRow);
}

export function listBpclDsrAuditLogs(
  product = 'EBMS',
  monthPrefix?: string,
  limit = 100
): BpclDsrAuditLog[] {
  const rows = monthPrefix
    ? (db
        .prepare(
          `SELECT * FROM bpcl_dsr_audit_logs
           WHERE product = ? AND date LIKE ?
           ORDER BY created_at DESC
           LIMIT ?`
        )
        .all(product, `${monthPrefix}%`, limit) as Record<string, unknown>[])
    : (db
        .prepare(
          `SELECT * FROM bpcl_dsr_audit_logs
           WHERE product = ?
           ORDER BY created_at DESC
           LIMIT ?`
        )
        .all(product, limit) as Record<string, unknown>[]);

  return rows.map((r) => ({
    id: String(r.id),
    date: String(r.date),
    product: String(r.product || 'EBMS'),
    action: (String(r.action || 'update') as BpclDsrAuditLog['action']),
    summary: String(r.summary || ''),
    reason: String(r.reason || ''),
    updatedBy: String(r.updated_by || 'admin'),
    createdAt: String(r.created_at || ''),
  }));
}

// ---------- Independent BPCL 14-Column Density Register ----------

function optNum(val: unknown): number | null {
  if (val === null || val === undefined || val === '') return null;
  const n = Number(val);
  return Number.isFinite(n) ? round2(n) : null;
}

function mapBpclDensityRow(r: Record<string, unknown>): BpclDensityRow {
  const receiptDensity15C = optNum(r.receipt_density_15c);
  const cashMemoDensity15C = optNum(r.cash_memo_density_15c);
  const densityDifference =
    receiptDensity15C !== null && cashMemoDensity15C !== null
      ? round2(receiptDensity15C - cashMemoDensity15C)
      : null;

  return {
    id: String(r.id),
    date: String(r.date),
    product: (String(r.product || 'EBMS').toUpperCase() === 'HSD' ? 'HSD' : 'EBMS') as BpclDensityProduct,
    tankNo: String(r.tank_no || 'Tank 1'),
    entrySeq: Math.max(1, Number(r.entry_seq) || 1),
    morningDensity: optNum(r.morning_density),
    morningTemp: optNum(r.morning_temp),
    morningDensity15C: optNum(r.morning_density_15c),
    invoiceNumber: String(r.invoice_number || ''),
    receiptQty: optNum(r.receipt_qty),
    receiptObservedDensity: optNum(r.receipt_observed_density),
    receiptTemp: optNum(r.receipt_temp),
    receiptDensity15C,
    cashMemoDensity15C,
    densityDifference,
    afterDecantDensity: optNum(r.after_decant_density),
    afterDecantTemp: optNum(r.after_decant_temp),
    afterDecantDensity15C: optNum(r.after_decant_density_15c),
    after50LitresSold: Number(r.after_50l_sold) === 1,
    remarks: String(r.remarks || ''),
    exists: true,
    updatedBy: String(r.updated_by || 'admin'),
    updatedAt: String(r.updated_at || ''),
  };
}

export function listBpclDensityTanks(product: BpclDensityProduct): string[] {
  const defaults = product === 'HSD' ? ['Tank 2'] : ['Tank 1'];
  const rows = db
    .prepare('SELECT DISTINCT tank_no FROM bpcl_density_entries WHERE product = ? ORDER BY tank_no ASC')
    .all(product) as Array<{ tank_no: string }>;
  const set = new Set<string>(defaults);
  for (const r of rows) {
    if (r.tank_no && r.tank_no.trim()) set.add(r.tank_no.trim());
  }
  return Array.from(set);
}

export function getBpclDensityMonth(
  year: number,
  month: number,
  product: BpclDensityProduct = 'EBMS',
  tankNo?: string
): BpclDensityMonthResponse {
  const resolvedTank = (tankNo && tankNo.trim()) || (product === 'HSD' ? 'Tank 2' : 'Tank 1');
  const ym = `${year}-${String(month).padStart(2, '0')}`;
  const daysInMonth = daysInCalendarMonth(year, month);
  const firstDate = `${ym}-01`;
  const lastDate = `${ym}-${String(daysInMonth).padStart(2, '0')}`;

  const savedRaw = db
    .prepare(
      `SELECT * FROM bpcl_density_entries
       WHERE product = ? AND tank_no = ? AND date >= ? AND date <= ?
       ORDER BY date ASC, entry_seq ASC`
    )
    .all(product, resolvedTank, firstDate, lastDate) as Record<string, unknown>[];

  const byDate = new Map<string, BpclDensityRow[]>();
  for (const raw of savedRaw) {
    const mapped = mapBpclDensityRow(raw);
    const list = byDate.get(mapped.date) ?? [];
    list.push(mapped);
    byDate.set(mapped.date, list);
  }

  const rows: BpclDensityRow[] = [];
  for (let d = 1; d <= daysInMonth; d++) {
    const dateStr = `${ym}-${String(d).padStart(2, '0')}`;
    const savedList = byDate.get(dateStr);
    if (savedList && savedList.length > 0) {
      rows.push(...savedList);
    } else {
      rows.push({
        id: `dens-${product}-${resolvedTank.replace(/\s+/g, '')}-${dateStr}-1`,
        date: dateStr,
        product,
        tankNo: resolvedTank,
        entrySeq: 1,
        morningDensity: null,
        morningTemp: null,
        morningDensity15C: null,
        invoiceNumber: '',
        receiptQty: null,
        receiptObservedDensity: null,
        receiptTemp: null,
        receiptDensity15C: null,
        cashMemoDensity15C: null,
        densityDifference: null,
        afterDecantDensity: null,
        afterDecantTemp: null,
        afterDecantDensity15C: null,
        after50LitresSold: false,
        remarks: '',
        exists: false,
      });
    }
  }

  const availableTanks = listBpclDensityTanks(product);
  if (!availableTanks.includes(resolvedTank)) availableTanks.push(resolvedTank);

  return {
    year,
    month,
    product,
    tankNo: resolvedTank,
    availableTanks,
    rows,
    monthsHistory: listBpclDensityMonthsHistory(product, resolvedTank),
    auditLogs: listBpclDensityAuditLogs(product, resolvedTank, ym, 100),
  };
}

export function saveBpclDensityRows(
  rows: BpclDensityRow[],
  updatedBy = 'admin',
  product: BpclDensityProduct = 'EBMS',
  tankNo = 'Tank 1'
): { savedCount: number } {
  const now = new Date().toISOString();
  let savedCount = 0;

  const findExisting = db.prepare(
    `SELECT * FROM bpcl_density_entries
     WHERE date = ? AND product = ? AND tank_no = ? AND entry_seq = ?`
  );
  const upsertStmt = db.prepare(`
    INSERT INTO bpcl_density_entries (
      id, date, product, tank_no, entry_seq,
      morning_density, morning_temp, morning_density_15c,
      invoice_number, receipt_qty, receipt_observed_density, receipt_temp,
      receipt_density_15c, cash_memo_density_15c,
      after_decant_density, after_decant_temp, after_decant_density_15c,
      after_50l_sold, remarks, updated_by, updated_at
    ) VALUES (
      ?, ?, ?, ?, ?,
      ?, ?, ?,
      ?, ?, ?, ?,
      ?, ?,
      ?, ?, ?,
      ?, ?, ?, ?
    )
    ON CONFLICT(date, product, tank_no, entry_seq) DO UPDATE SET
      morning_density = excluded.morning_density,
      morning_temp = excluded.morning_temp,
      morning_density_15c = excluded.morning_density_15c,
      invoice_number = excluded.invoice_number,
      receipt_qty = excluded.receipt_qty,
      receipt_observed_density = excluded.receipt_observed_density,
      receipt_temp = excluded.receipt_temp,
      receipt_density_15c = excluded.receipt_density_15c,
      cash_memo_density_15c = excluded.cash_memo_density_15c,
      after_decant_density = excluded.after_decant_density,
      after_decant_temp = excluded.after_decant_temp,
      after_decant_density_15c = excluded.after_decant_density_15c,
      after_50l_sold = excluded.after_50l_sold,
      remarks = excluded.remarks,
      updated_by = excluded.updated_by,
      updated_at = excluded.updated_at
  `);
  const insertAudit = db.prepare(`
    INSERT INTO bpcl_density_audit_logs (
      id, entry_id, date, product, tank_no, action, summary, updated_by, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  for (const r of rows) {
    if (!r.date || !/^\d{4}-\d{2}-\d{2}$/.test(r.date)) continue;
    const prod: BpclDensityProduct =
      String(r.product || product).toUpperCase() === 'HSD' ? 'HSD' : 'EBMS';
    const tank = (r.tankNo || tankNo || (prod === 'HSD' ? 'Tank 2' : 'Tank 1')).trim();
    const seq = Math.max(1, Number(r.entrySeq) || 1);

    const existing = findExisting.get(r.date, prod, tank, seq) as
      | Record<string, unknown>
      | undefined;
    const id = existing
      ? String(existing.id)
      : r.id?.trim() || `dens-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

    const col9 = optNum(r.receiptDensity15C);
    const col10 = optNum(r.cashMemoDensity15C);
    const diff = col9 !== null && col10 !== null ? round2(col9 - col10) : null;

    upsertStmt.run(
      id,
      r.date,
      prod,
      tank,
      seq,
      optNum(r.morningDensity),
      optNum(r.morningTemp),
      optNum(r.morningDensity15C),
      String(r.invoiceNumber || '').trim(),
      optNum(r.receiptQty),
      optNum(r.receiptObservedDensity),
      optNum(r.receiptTemp),
      col9,
      col10,
      optNum(r.afterDecantDensity),
      optNum(r.afterDecantTemp),
      optNum(r.afterDecantDensity15C),
      r.after50LitresSold ? 1 : 0,
      String(r.remarks || '').trim(),
      updatedBy,
      now
    );

    const action: BpclDensityAuditLog['action'] = existing ? 'update' : 'create';
    const parts: string[] = [];
    if (seq > 1) parts.push(`Receipt #${seq}`);
    if (optNum(r.morningDensity15C) !== null) parts.push(`Morning 15°C: ${optNum(r.morningDensity15C)}`);
    if (r.invoiceNumber) parts.push(`Inv: ${r.invoiceNumber}`);
    if (optNum(r.receiptQty) !== null) parts.push(`Qty: ${optNum(r.receiptQty)} L`);
    if (diff !== null) parts.push(`Diff: ${diff >= 0 ? '+' : ''}${diff}`);
    if (optNum(r.afterDecantDensity15C) !== null) parts.push(`After Decant 15°C: ${optNum(r.afterDecantDensity15C)}`);
    if (r.after50LitresSold) parts.push('50L Sold: Yes');

    insertAudit.run(
      `densa-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      id,
      r.date,
      prod,
      tank,
      action,
      parts.join(' · ') || 'Saved density entry',
      updatedBy,
      now
    );

    savedCount++;
  }

  // Cascade recalculated Closing Stock -> subsequent saved days' Opening Stock (respecting manual overrides)
  const validDates = rows
    .map((r) => r.date)
    .filter((d) => /^\d{4}-\d{2}-\d{2}$/.test(d))
    .sort();
  const earliestDate = validDates[0];
  if (earliestDate) {
    cascadeBpclDsrOpeningStockFromInTx(product || 'EBMS', earliestDate, now);
  }

  // Sync latest saved DSR date's Column 14 (Total Dip Stock) into fuel_tanks (no duplicate records)
  const latestSavedDate = validDates[validDates.length - 1];
  if (latestSavedDate) {
    const prodKey = (product || 'EBMS').toUpperCase() === 'HSD' ? 'HSD' : 'EBMS';
    const fuelType: FuelType = prodKey === 'HSD' ? 'HSD' : 'MS';
    const dsrRow = db
      .prepare(
        `SELECT tank1_stock, tank2_stock, tank3_stock FROM bpcl_dsr_entries WHERE date = ? AND product = ?`
      )
      .get(latestSavedDate, prodKey) as Record<string, unknown> | undefined;
    if (dsrRow) {
      const col14 = round2(
        Math.max(0, Number(dsrRow.tank1_stock) || 0) +
          Math.max(0, Number(dsrRow.tank2_stock) || 0) +
          Math.max(0, Number(dsrRow.tank3_stock) || 0)
      );
      const matchingTanks = db
        .prepare('SELECT id FROM fuel_tanks WHERE fuel_type = ? ORDER BY sort_order ASC, tank_name ASC')
        .all(fuelType) as Array<{ id: string }>;
      if (matchingTanks.length === 1) {
        db.prepare('UPDATE fuel_tanks SET current_stock = ?, last_updated_at = ? WHERE id = ?').run(
          col14,
          now,
          matchingTanks[0].id
        );
      } else if (matchingTanks.length > 1) {
        const perTank = [
          round2(Math.max(0, Number(dsrRow.tank1_stock) || 0)),
          round2(Math.max(0, Number(dsrRow.tank2_stock) || 0)),
          round2(Math.max(0, Number(dsrRow.tank3_stock) || 0)),
        ];
        matchingTanks.forEach((t, idx) => {
          db.prepare('UPDATE fuel_tanks SET current_stock = ?, last_updated_at = ? WHERE id = ?').run(
            perTank[idx] ?? 0,
            now,
            t.id
          );
        });
      }
    }
  }

  return { savedCount };
}

export function deleteBpclDensityEntry(id: string, updatedBy = 'admin'): boolean {
  const existing = db
    .prepare('SELECT * FROM bpcl_density_entries WHERE id = ?')
    .get(id) as Record<string, unknown> | undefined;
  if (!existing) return false;

  const res = db.prepare('DELETE FROM bpcl_density_entries WHERE id = ?').run(id);
  if (Number(res.changes) > 0) {
    db.prepare(
      `INSERT INTO bpcl_density_audit_logs (
        id, entry_id, date, product, tank_no, action, summary, updated_by, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      `densa-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      id,
      String(existing.date),
      String(existing.product || 'EBMS'),
      String(existing.tank_no || 'Tank 1'),
      'delete',
      `Deleted density row (Seq #${existing.entry_seq}${existing.invoice_number ? `, Inv ${existing.invoice_number}` : ''})`,
      updatedBy,
      new Date().toISOString()
    );
    return true;
  }
  return false;
}

export function listBpclDensityMonthsHistory(
  product: BpclDensityProduct,
  tankNo: string
): BpclDensityMonthHistoryRow[] {
  const rows = db
    .prepare(
      `SELECT
         substr(date, 1, 7) AS month,
         COUNT(*) AS cnt,
         SUM(CASE WHEN COALESCE(receipt_qty, 0) > 0 OR TRIM(invoice_number) != '' THEN 1 ELSE 0 END) AS rcpt_cnt,
         COALESCE(SUM(COALESCE(receipt_qty, 0)), 0) AS total_qty
       FROM bpcl_density_entries
       WHERE product = ? AND tank_no = ?
       GROUP BY substr(date, 1, 7)
       ORDER BY month DESC`
    )
    .all(product, tankNo) as Array<{
    month: string;
    cnt: number;
    rcpt_cnt: number;
    total_qty: number;
  }>;

  return rows.map((r) => ({
    month: String(r.month),
    entriesCount: Number(r.cnt) || 0,
    receiptCount: Number(r.rcpt_cnt) || 0,
    totalReceiptQty: round2(Number(r.total_qty) || 0),
  }));
}

export function listBpclDensityRange(params?: {
  product?: BpclDensityProduct;
  tankNo?: string;
  year?: number;
  fromDate?: string;
  toDate?: string;
}): BpclDensityRow[] {
  const conditions: string[] = [];
  const binds: (string | number)[] = [];
  if (params?.product) {
    conditions.push('product = ?');
    binds.push(params.product);
  }
  if (params?.tankNo) {
    conditions.push('tank_no = ?');
    binds.push(params.tankNo);
  }
  if (params?.year) {
    conditions.push('date LIKE ?');
    binds.push(`${params.year}-%`);
  }
  if (params?.fromDate && params?.toDate) {
    conditions.push('date >= ? AND date <= ?');
    binds.push(params.fromDate, params.toDate);
  }
  const where = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
  const rows = db
    .prepare(`SELECT * FROM bpcl_density_entries ${where} ORDER BY date ASC, entry_seq ASC`)
    .all(...binds) as Record<string, unknown>[];
  return rows.map(mapBpclDensityRow);
}

export function listBpclDensityAuditLogs(
  product: BpclDensityProduct,
  tankNo: string,
  monthPrefix?: string,
  limit = 100
): BpclDensityAuditLog[] {
  const rows = monthPrefix
    ? (db
        .prepare(
          `SELECT * FROM bpcl_density_audit_logs
           WHERE product = ? AND tank_no = ? AND date LIKE ?
           ORDER BY created_at DESC
           LIMIT ?`
        )
        .all(product, tankNo, `${monthPrefix}%`, limit) as Record<string, unknown>[])
    : (db
        .prepare(
          `SELECT * FROM bpcl_density_audit_logs
           WHERE product = ? AND tank_no = ?
           ORDER BY created_at DESC
           LIMIT ?`
        )
        .all(product, tankNo, limit) as Record<string, unknown>[]);

  return rows.map((r) => ({
    id: String(r.id),
    entryId: String(r.entry_id || ''),
    date: String(r.date),
    product: (String(r.product || 'EBMS').toUpperCase() === 'HSD' ? 'HSD' : 'EBMS') as BpclDensityProduct,
    tankNo: String(r.tank_no || 'Tank 1'),
    action: String(r.action || 'update') as BpclDensityAuditLog['action'],
    summary: String(r.summary || ''),
    updatedBy: String(r.updated_by || 'admin'),
    createdAt: String(r.created_at || ''),
  }));
}

// ---------- Atomic Cross-Module Synchronization Helpers ----------

function shiftIsoDate(isoDate: string, deltaDays: number): string {
  return shiftCalendarDate(isoDate, deltaDays);
}

function syncDailyCreditBillsToLedgersInTx(
  date: string,
  creditBills: CreditBillEntry[],
  now: string
): void {
  const activeRefs = new Set<string>();
  const activePaymentIds = new Set<string>();

  const findTransportById = db.prepare(
    'SELECT id, name, vehicle_numbers FROM transports WHERE id = ? LIMIT 1'
  );
  const findTransportByName = db.prepare(
    'SELECT id, name, vehicle_numbers FROM transports WHERE LOWER(TRIM(name)) = LOWER(TRIM(?)) LIMIT 1'
  );
  const allTransportsStmt = db.prepare('SELECT id, name, vehicle_numbers FROM transports');
  const findExistingLedgerBill = db.prepare(
    'SELECT id, bill_amount FROM transport_credit_bills WHERE id = ? LIMIT 1'
  );
  const insertCbAudit = db.prepare(
    `INSERT INTO credit_bill_audit_logs (
      id, credit_bill_id, transport_id, transport_name, date, action, summary, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
  );
  const insertTransport = db.prepare(
    `INSERT INTO transports (
      id, name, contact_person, phone, whatsapp_phone, vehicle_numbers, address,
      opening_balance, default_rate, is_active, created_at
    ) VALUES (?, ?, '', '', '', ?, '', 0, ?, 1, ?)`
  );
  const upsertLedgerBill = db.prepare(
    `INSERT INTO transport_credit_bills (
      id, date, transport_id, transport_name, bill_number, vehicle_number,
      litres, rate, bill_amount, daily_account_ref, remarks, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(id) DO UPDATE SET
      date = excluded.date,
      transport_id = excluded.transport_id,
      transport_name = excluded.transport_name,
      bill_number = excluded.bill_number,
      vehicle_number = excluded.vehicle_number,
      litres = excluded.litres,
      rate = excluded.rate,
      bill_amount = excluded.bill_amount,
      remarks = excluded.remarks`
  );
  const upsertLinkedPayment = db.prepare(
    `INSERT INTO transport_payments (
      id, date, transport_id, transport_name, amount, payment_mode, reference_number, remarks, created_at
    ) VALUES (?, ?, ?, ?, ?, 'Cash', ?, ?, ?)
    ON CONFLICT(id) DO UPDATE SET
      date = excluded.date,
      transport_id = excluded.transport_id,
      transport_name = excluded.transport_name,
      amount = excluded.amount,
      remarks = excluded.remarks`
  );

  for (let i = 0; i < creditBills.length; i++) {
    const cb = creditBills[i];
    const custName = String(cb.customerName || '').replace(/\s+/g, ' ').trim();
    const qty = round2(Math.max(0, Number(cb.quantity) || 0));
    const rate = round2(Math.max(0, Number(cb.ratePerLitre) || 0));
    if (!custName || qty <= 0 || rate <= 0) continue;

    let tr: { id: string; name: string; vehicle_numbers: string } | undefined;

    // 1. Match by explicit transportId first (guaranteed exact customer ID link)
    if (cb.transportId && cb.transportId.trim()) {
      tr = findTransportById.get(cb.transportId.trim()) as
        | { id: string; name: string; vehicle_numbers: string }
        | undefined;
    }

    // 2. Fallback to exact case-insensitive name match
    if (!tr) {
      tr = findTransportByName.get(custName) as
        | { id: string; name: string; vehicle_numbers: string }
        | undefined;
    }

    // 3. Fallback to whitespace-normalized name match
    if (!tr) {
      const normalizedTarget = custName.toLowerCase().replace(/\s+/g, ' ');
      const candidates = allTransportsStmt.all() as Array<{
        id: string;
        name: string;
        vehicle_numbers: string;
      }>;
      tr = candidates.find(
        (c) => String(c.name || '').toLowerCase().replace(/\s+/g, ' ').trim() === normalizedTarget
      );
    }

    if (!tr) {
      const newId = `tr-auto-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      const veh = String(cb.vehicleNumber || '').trim().toUpperCase();
      insertTransport.run(newId, custName, veh, rate, now);
      tr = { id: newId, name: custName, vehicle_numbers: veh };
    } else if (cb.vehicleNumber && cb.vehicleNumber.trim()) {
      const veh = cb.vehicleNumber.trim().toUpperCase();
      const known = String(tr.vehicle_numbers || '')
        .split(',')
        .map((v) => v.trim())
        .filter(Boolean);
      if (!known.some((v) => v.toLowerCase() === veh.toLowerCase())) {
        db.prepare('UPDATE transports SET vehicle_numbers = ? WHERE id = ?').run(
          [...known, veh].join(', '),
          tr.id
        );
      }
    }

    const cbId = cb.id || `${date}-cb-${i}`;
    const ref = `daily:${date}:${cbId}`;
    const ledgerBillId = `tcb-daily-${cbId}`;
    const billAmount = round2(qty * rate);
    const amountReceived = round2(Math.max(0, Number(cb.amountReceived) || 0));
    const exactRemarks = String(cb.remarks || '').trim();
    const prevLedgerBill = findExistingLedgerBill.get(ledgerBillId) as
      | { id: string; bill_amount: number }
      | undefined;

    // Keep credit_bills.transport_id synchronized with resolved transport ID
    db.prepare('UPDATE credit_bills SET transport_id = ? WHERE id = ?').run(tr.id, cbId);

    upsertLedgerBill.run(
      ledgerBillId,
      date,
      tr.id,
      tr.name,
      String(cb.billNumber || '').trim(),
      String(cb.vehicleNumber || '').trim().toUpperCase(),
      qty,
      rate,
      billAmount,
      ref,
      exactRemarks,
      now
    );

    if (!prevLedgerBill || Math.abs(Number(prevLedgerBill.bill_amount) - billAmount) > 0.009) {
      insertCbAudit.run(
        `cba-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        cbId,
        tr.id,
        tr.name,
        date,
        prevLedgerBill ? 'update' : 'create',
        `${prevLedgerBill ? 'Updated' : 'Synced'} Bill #${cb.billNumber || '—'} (${qty} L @ Rs.${rate} = Rs.${billAmount})`,
        now
      );
    }

    activeRefs.add(ref);

    // Sync partial/full payment received against this credit bill into transport_payments
    if (amountReceived > 0.009) {
      const payId = `tpay-daily-${cbId}`;
      const billLabel = cb.billNumber ? `Bill #${cb.billNumber}` : 'Credit Bill';
      upsertLinkedPayment.run(
        payId,
        date,
        tr.id,
        tr.name,
        amountReceived,
        ref,
        `Received against ${billLabel}`,
        now
      );
      activePaymentIds.add(payId);
    }
  }

  // Reverse/remove any previously synced bills for this date that were deleted from Credit Bills
  const prevSynced = db
    .prepare(
      'SELECT id, transport_id, transport_name, bill_number, bill_amount, daily_account_ref FROM transport_credit_bills WHERE daily_account_ref LIKE ?'
    )
    .all(`daily:${date}:%`) as Array<{
    id: string;
    transport_id: string;
    transport_name: string;
    bill_number: string;
    bill_amount: number;
    daily_account_ref: string;
  }>;

  for (const row of prevSynced) {
    if (!activeRefs.has(row.daily_account_ref)) {
      db.prepare('DELETE FROM transport_credit_bills WHERE id = ?').run(row.id);
      insertCbAudit.run(
        `cba-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        row.daily_account_ref,
        row.transport_id,
        row.transport_name,
        date,
        'delete',
        `Reversed deleted Bill #${row.bill_number || '—'} (Rs.${row.bill_amount})`,
        now
      );
    }
  }

  // Reverse/remove any previously synced payments for this date that are no longer active
  const prevSyncedPay = db
    .prepare('SELECT id FROM transport_payments WHERE reference_number LIKE ?')
    .all(`daily:${date}:%`) as Array<{ id: string }>;

  for (const row of prevSyncedPay) {
    if (!activePaymentIds.has(row.id)) {
      db.prepare('DELETE FROM transport_payments WHERE id = ?').run(row.id);
    }
  }
}

function syncDailyFuelToBpclDsrInTx(
  date: string,
  product: 'EBMS' | 'HSD',
  nozzles: FuelNozzleEntry[],
  now: string
): void {
  const hasAnyReading = nozzles.some(
    (n) => (Number(n.openingMeter) || 0) > 0 || (Number(n.closingMeter) || 0) > 0
  );
  if (!hasAnyReading) return;

  const pOpen = (idx: number) => round2(Math.max(0, Number(nozzles[idx]?.openingMeter) || 0));
  const pSales = (idx: number) => {
    const o = Number(nozzles[idx]?.openingMeter) || 0;
    const c = Number(nozzles[idx]?.closingMeter) || 0;
    return c > o ? round2(c - o) : 0;
  };

  const p1o = pOpen(0);
  const p1s = pSales(0);
  const p2o = pOpen(1);
  const p2s = pSales(1);
  const p3o = pOpen(2);
  const p3s = pSales(2);
  const p4o = pOpen(3);
  const p4s = pSales(3);
  const totalSalesLitres = round2(p1s + p2s + p3s + p4s);

  const existing = db
    .prepare('SELECT * FROM bpcl_dsr_entries WHERE date = ? AND product = ?')
    .get(date, product) as Record<string, unknown> | undefined;

  if (existing) {
    // Update ONLY pump 1-4 openings, pump 1-4 sales, and actual_sales (preserve tank dips, receipts, opening stock, pump 5, testing, remarks!)
    db.prepare(
      `UPDATE bpcl_dsr_entries SET
         pump1_opening = ?, pump1_sales = ?,
         pump2_opening = ?, pump2_sales = ?,
         pump3_opening = ?, pump3_sales = ?,
         pump4_opening = ?, pump4_sales = ?,
         actual_sales = ?,
         updated_at = ?
       WHERE date = ? AND product = ?`
    ).run(p1o, p1s, p2o, p2s, p3o, p3s, p4o, p4s, totalSalesLitres, now, date, product);
  } else {
    // Carry Opening Stock from most recent previous DSR closing stock
    const prevRaw = db
      .prepare(
        `SELECT * FROM bpcl_dsr_entries WHERE product = ? AND date < ? ORDER BY date DESC LIMIT 1`
      )
      .get(product, date) as Record<string, unknown> | undefined;
    const openingStock = prevRaw ? mapBpclDsrDbRow(prevRaw).closingStock : 0;

    db.prepare(
      `INSERT INTO bpcl_dsr_entries (
        date, product, opening_stock, opening_stock_override, opening_stock_override_reason,
        receipts, actual_sales,
        tank1_dip, tank1_stock, tank2_dip, tank2_stock, tank3_dip, tank3_stock,
        pump1_opening, pump1_sales, pump2_opening, pump2_sales,
        pump3_opening, pump3_sales, pump4_opening, pump4_sales,
        pump5_opening, pump5_sales,
        pump_testing, water_dip, remarks, updated_by, updated_at
      ) VALUES (
        ?, ?, ?, 0, '',
        0, ?,
        0, 0, 0, 0, 0, 0,
        ?, ?, ?, ?, ?, ?, ?, ?, 0, 0,
        0, 0, '', 'auto-sync', ?
      )`
    ).run(date, product, openingStock, totalSalesLitres, p1o, p1s, p2o, p2s, p3o, p3s, p4o, p4s, now);
  }

  db.prepare(
    `INSERT INTO bpcl_dsr_audit_logs (
      id, date, product, action, summary, reason, updated_by, created_at
    ) VALUES (?, ?, ?, 'update', ?, 'Auto-sync from Daily Accounts Entry', 'auto-sync', ?)`
  ).run(
    `dsra-sync-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    date,
    product,
    `Auto-synced ${product === 'EBMS' ? 'MS' : 'HSD'} Daily Accounts Sales to ${product} DSR (Actual Sales: ${totalSalesLitres} L)`,
    now
  );

  // Cascade Today's Closing Stock -> all subsequent saved days' Opening Stock in SQLite
  cascadeBpclDsrOpeningStockFromInTx(product, date, now);
}

function cascadeBpclDsrOpeningStockFromInTx(
  product: string,
  fromDate: string,
  now: string
): void {
  const rows = db
    .prepare(
      `SELECT * FROM bpcl_dsr_entries
       WHERE product = ? AND date >= ?
       ORDER BY date ASC`
    )
    .all(product, fromDate) as Record<string, unknown>[];

  if (rows.length <= 1) return;

  const updateOpening = db.prepare(
    'UPDATE bpcl_dsr_entries SET opening_stock = ?, updated_at = ? WHERE date = ? AND product = ?'
  );

  let carryClosing = mapBpclDsrDbRow(rows[0]).closingStock;
  for (let i = 1; i < rows.length; i++) {
    const mapped = mapBpclDsrDbRow(rows[i]);
    if (mapped.openingStockOverride) {
      carryClosing = mapped.closingStock;
      continue;
    }
    if (Math.abs(mapped.openingStock - carryClosing) > 0.009) {
      updateOpening.run(carryClosing, now, mapped.date, product);
    }
    const recomputed = computeBpclDsrRow({
      ...mapped,
      openingStock: carryClosing,
    });
    carryClosing = recomputed.closingStock;
  }
}

function cascadeNextDayNozzleOpeningsInTx(
  date: string,
  msNozzles: FuelNozzleEntry[],
  hsdNozzles: FuelNozzleEntry[],
  now: string
): void {
  const nextDate = shiftIsoDate(date, 1);
  const nextAccount = db
    .prepare('SELECT date FROM daily_accounts WHERE date = ?')
    .get(nextDate) as { date: string } | undefined;
  if (!nextAccount) return;

  const updateFuelOpen = db.prepare(
    'UPDATE fuel_readings SET opening_meter = ? WHERE date = ? AND fuel_type = ? AND sort_order = ?'
  );

  msNozzles.forEach((n, idx) => {
    const closing = Number(n.closingMeter) || 0;
    if (closing > 0) {
      updateFuelOpen.run(closing, nextDate, 'MS', idx);
    }
  });
  hsdNozzles.forEach((n, idx) => {
    const closing = Number(n.closingMeter) || 0;
    if (closing > 0) {
      updateFuelOpen.run(closing, nextDate, 'HSD', idx);
    }
  });

  // Also re-sync nextDate's EBMS & HSD DSR pump readings so they stay 100% consistent
  const nextFuelRows = db
    .prepare('SELECT * FROM fuel_readings WHERE date = ? ORDER BY fuel_type, sort_order ASC')
    .all(nextDate) as Array<Record<string, unknown>>;

  const nextMs: FuelNozzleEntry[] = nextFuelRows
    .filter((r) => r.fuel_type === 'MS')
    .map((r) => ({
      nozzleCode: String(r.nozzle_code),
      fuelType: 'MS',
      openingMeter: Number(r.opening_meter) || 0,
      closingMeter: Number(r.closing_meter) || 0,
      pricePerLitre: Number(r.price_per_litre) || 0,
    }));
  const nextHsd: FuelNozzleEntry[] = nextFuelRows
    .filter((r) => r.fuel_type === 'HSD')
    .map((r) => ({
      nozzleCode: String(r.nozzle_code),
      fuelType: 'HSD',
      openingMeter: Number(r.opening_meter) || 0,
      closingMeter: Number(r.closing_meter) || 0,
      pricePerLitre: Number(r.price_per_litre) || 0,
    }));

  if (nextMs.length > 0) syncDailyFuelToBpclDsrInTx(nextDate, 'EBMS', nextMs, now);
  if (nextHsd.length > 0) syncDailyFuelToBpclDsrInTx(nextDate, 'HSD', nextHsd, now);
}

// ---------- Integrated Master Dashboard Overview & Validation Alerts ----------
export function getIntegratedDashboardSnapshot(date: string): IntegratedDashboardSnapshot {
  const settings = getSettings();
  const daily = getDailyRecord(date);
  const prevDaily = getPreviousDailyRecord(date);
  const summary = daily
    ? calculateDailySummary(daily, settings.adBlueLowStockThreshold)
    : calculateDailySummary(
        {
          date,
          msNozzles: [],
          hsdNozzles: [],
          twoTOil: { openingStock: 0, closingStock: 0, soldQuantity: 0, entryMode: 'stock', rate: 0 },
          lubricants: [],
          creditBills: [],
          alpEntries: [],
          adBlue: { date, openingStock: 0, stockReceived: 0, closingStock: 0, rate: 0, paymentMode: 'Cash', remarks: '' },
          expenses: [],
          cashSales: 0,
          ufillEntries: [],
          otherReceipts: [],
          pineLabs: { yesterdayCardSales: 0, yesterdayCardReceived: 0, todayCardSales: 0, todayCardReceived: 0, charges: 0, remarks: '' },
          phonePe: { yesterdayUpiSales: 0, yesterdayUpiReceived: 0, todayUpiSales: 0, todayUpiReceived: 0, charges: 0, remarks: '' },
          closingRemarks: '',
          isClosed: false,
        },
        settings.adBlueLowStockThreshold
      );

  const reconModules = getDailyReconciliationModulesSnapshot(date);
  const autoRecon = calculateAutoDailyReconciliation(
    summary,
    reconModules,
    daily?.cashSales ?? 0
  );

  const transportsRes = listTransportsWithSummary();
  const totalCreditOutstanding = round2(transportsRes.totals.totalOutstanding);

  const getLatestDsrStock = (product: 'EBMS' | 'HSD') => {
    const exactRaw = db
      .prepare('SELECT * FROM bpcl_dsr_entries WHERE product = ? AND date = ?')
      .get(product, date) as Record<string, unknown> | undefined;
    const latestRaw =
      exactRaw ||
      (db
        .prepare('SELECT * FROM bpcl_dsr_entries WHERE product = ? AND date <= ? ORDER BY date DESC LIMIT 1')
        .get(product, date) as Record<string, unknown> | undefined);
    if (!latestRaw) {
      return {
        exactExists: false,
        date: null as string | null,
        closingStock: 0,
        totalDipStock: 0,
        variation: 0,
        actualSales: 0,
        totalMeterSales: 0,
      };
    }
    const mapped = mapBpclDsrDbRow(latestRaw);
    return {
      exactExists: Boolean(exactRaw),
      date: mapped.date,
      closingStock: mapped.closingStock,
      totalDipStock: mapped.totalDipStock,
      variation: mapped.variation,
      actualSales: mapped.actualSales,
      totalMeterSales: mapped.totalMeterSales,
    };
  };

  const ebmsDsr = getLatestDsrStock('EBMS');
  const hsdDsr = getLatestDsrStock('HSD');

  const msNozzles = daily?.msNozzles ?? [];
  const hsdNozzles = daily?.hsdNozzles ?? [];
  const msEntered = msNozzles.filter((n) => n.closingMeter > 0).length;
  const hsdEntered = hsdNozzles.filter((n) => n.closingMeter > 0).length;

  // Smart Validation & Mismatch Alerts
  const alerts: IntegrationAlertItem[] = [];

  for (const n of [...msNozzles, ...hsdNozzles]) {
    if (n.closingMeter > 0 && n.closingMeter < n.openingMeter) {
      alerts.push({
        id: `neg-${n.nozzleCode}`,
        severity: 'error',
        module: n.fuelType === 'MS' ? 'MS Sales' : 'HSD Sales',
        message: `${n.nozzleCode}: Closing reading (${n.closingMeter}) is less than Opening reading (${n.openingMeter}).`,
      });
    }
  }

  if (daily && prevDaily) {
    daily.msNozzles.forEach((n, idx) => {
      const prevN = prevDaily.msNozzles[idx];
      if (
        prevN &&
        prevN.closingMeter > 0 &&
        n.openingMeter > 0 &&
        Math.abs(n.openingMeter - prevN.closingMeter) > 0.01
      ) {
        alerts.push({
          id: `mismatch-ms-${idx}`,
          severity: 'warning',
          module: 'MS Sales',
          message: `${n.nozzleCode} Opening (${n.openingMeter}) does not match ${prevDaily.date} Closing (${prevN.closingMeter}).`,
        });
      }
    });
    daily.hsdNozzles.forEach((n, idx) => {
      const prevN = prevDaily.hsdNozzles[idx];
      if (
        prevN &&
        prevN.closingMeter > 0 &&
        n.openingMeter > 0 &&
        Math.abs(n.openingMeter - prevN.closingMeter) > 0.01
      ) {
        alerts.push({
          id: `mismatch-hsd-${idx}`,
          severity: 'warning',
          module: 'HSD Sales',
          message: `${n.nozzleCode} Opening (${n.openingMeter}) does not match ${prevDaily.date} Closing (${prevN.closingMeter}).`,
        });
      }
    });
  }

  if (ebmsDsr.exactExists && Math.abs(ebmsDsr.actualSales - summary.totalMsLitres) > 0.05) {
    alerts.push({
      id: 'dsr-diff-ebms',
      severity: 'warning',
      module: 'EBMS DSR',
      message: `EBMS DSR Actual Sales (${ebmsDsr.actualSales} L) differs from MS Nozzle Sales (${summary.totalMsLitres} L).`,
    });
  }
  if (hsdDsr.exactExists && Math.abs(hsdDsr.actualSales - summary.totalHsdLitres) > 0.05) {
    alerts.push({
      id: 'dsr-diff-hsd',
      severity: 'warning',
      module: 'HSD DSR',
      message: `HSD DSR Actual Sales (${hsdDsr.actualSales} L) differs from HSD Nozzle Sales (${summary.totalHsdLitres} L).`,
    });
  }
  if (msEntered === 0 && hsdEntered === 0) {
    alerts.push({
      id: 'missing-pumps',
      severity: 'info',
      module: 'Pump Readings',
      message: `No MS or HSD closing pump readings saved yet for ${date}.`,
    });
  }

  return {
    date,
    dailyMsSales: autoRecon.msTotal,
    dailyMsLitres: summary.totalMsLitres,
    dailyHsdSales: autoRecon.hsdTotal,
    dailyHsdLitres: summary.totalHsdLitres,
    totalSales: autoRecon.totalSales,
    totalCreditBills: autoRecon.creditBills,
    totalCreditOutstanding,
    phonePeTotal: autoRecon.phonePeCalculator,
    pineLabsPosTotal: autoRecon.pineLabsPos,
    ufillTotal: autoRecon.ufill,
    bankEntryTotal: autoRecon.bankEntry,
    alpTotal: autoRecon.alp,
    expensesTotal: autoRecon.expenses,
    dailyNetBalance: autoRecon.reconciliationBalance,
    receivedCash: autoRecon.receivedCash,
    shortageExcess: autoRecon.shortageExcess,
    reconciliationStatus: autoRecon.status,
    ebmsStock: {
      date: ebmsDsr.date,
      closingStock: ebmsDsr.closingStock,
      totalDipStock: ebmsDsr.totalDipStock,
      variation: ebmsDsr.variation,
      actualSales: ebmsDsr.actualSales,
      totalMeterSales: ebmsDsr.totalMeterSales,
    },
    hsdStock: {
      date: hsdDsr.date,
      closingStock: hsdDsr.closingStock,
      totalDipStock: hsdDsr.totalDipStock,
      variation: hsdDsr.variation,
      actualSales: hsdDsr.actualSales,
      totalMeterSales: hsdDsr.totalMeterSales,
    },
    pumpStatus: {
      msEntered,
      msTotal: 4,
      hsdEntered,
      hsdTotal: 4,
      phonePeSaved: reconModules.hasPhonePeCalc,
      ebmsDsrSynced: ebmsDsr.exactExists,
      hsdDsrSynced: hsdDsr.exactExists,
    },
    alerts,
  };
}

export { calculateCreditBill };
