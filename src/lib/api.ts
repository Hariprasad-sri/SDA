import type {
  AdBlueReportResponse,
  AlpReportResponse,
  AuthUser,
  BankEntry,
  BankSummary,
  BpclDensityAuditLog,
  BpclDensityMonthResponse,
  BpclDensityProduct,
  BpclDensityRow,
  BpclDsrAuditLog,
  BpclDsrMonthHistoryRow,
  BpclDsrMonthResponse,
  BpclDsrRow,
  BunkExpenseEntry,
  BunkSettings,
  CalculatedCreditBillEntry,
  CalculatedDailyWizard,
  CalculatedPhonePeSettlementCalc,
  CalculatedStaffSalaryEntry,
  CreditReportResponse,
  DailyAccountRecord,
  DailyAccountSummary,
  DailyReconciliationModulesSnapshot,
  DailyWizardModuleSnapshot,
  DailyWizardRecord,
  DensityEntry,
  DigitalUFillEntry,
  DsrRecord,
  EbBillEntry,
  EbBillStatus,
  FuelTank,
  IntegratedDashboardSnapshot,
  LoadInvoiceEntry,
  LoadInvoiceFuelType,
  LoadInvoiceSummary,
  MaintenanceExpenseSummary,
  MonthlyReportSummary,
  MonthlyUFillSummaryRow,
  MonthlyPineLabsPosSummaryRow,
  PhonePeSettlementCalcEntry,
  PineLabsPosEntry,
  PineLabsPosStats,
  StaffMember,
  StaffSalaryEntry,
  TankStatusRecord,
  TankStockHistoryEntry,
  TransportCreditBillRecord,
  TransportLedgerResponse,
  TransportPaymentRecord,
  TransportProfile,
  TransportSummaryRow,
  YolaEntryType,
  YolaLedgerEntry,
  YolaLedgerResponse,
  YolaSettings,
} from '@shared/types';

async function request<T>(url: string, options?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    credentials: 'include',
    cache: 'no-store',
    headers: {
      'Content-Type': 'application/json',
      'Cache-Control': 'no-cache',
      ...(options?.headers ?? {}),
    },
    ...options,
  });

  if (!res.ok) {
    let message = `Request failed (${res.status})`;
    try {
      const body = (await res.json()) as { error?: string };
      if (body.error) message = body.error;
    } catch {
      // ignore json parse error
    }
    throw new Error(message);
  }

  return res.json() as Promise<T>;
}

export interface DailyResponse {
  exists: boolean;
  previousDate: string | null;
  record: DailyAccountRecord;
  summary: DailyAccountSummary;
}

export interface DashboardResponse {
  date: string;
  exists: boolean;
  record: DailyAccountRecord;
  summary: DailyAccountSummary;
  trend: DailyAccountSummary[];
  mtd: MonthlyReportSummary;
  allTimePendingCredit: number;
  maintenanceSummary: MaintenanceExpenseSummary;
}

export interface MonthlyReportWithMaintenance extends MonthlyReportSummary {
  maintenanceSummary?: MaintenanceExpenseSummary;
}

export interface SettlementHistoryRow {
  date: string;
  isClosed: boolean;
  phonePe: {
    yesterdaySales: number;
    yesterdayReceived: number;
    yesterdayPending: number;
    todaySales: number;
    todayReceived: number;
    todayPending: number;
    charges: number;
    totalPending: number;
    remarks: string;
  };
  pineLabs: {
    yesterdaySales: number;
    yesterdayReceived: number;
    yesterdayPending: number;
    todaySales: number;
    todayReceived: number;
    todayPending: number;
    charges: number;
    totalPending: number;
    remarks: string;
  };
  ufill: number;
}

export const api = {
  // Auth
  me: () => request<{ user: AuthUser }>('/api/auth/me'),
  login: (username: string, password: string) =>
    request<{ user: AuthUser }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ username, password }),
    }),
  logout: () => request<{ ok: boolean }>('/api/auth/logout', { method: 'POST' }),
  changePassword: (currentPassword: string, newPassword: string) =>
    request<{ ok: boolean }>('/api/auth/change-password', {
      method: 'POST',
      body: JSON.stringify({ currentPassword, newPassword }),
    }),

  // Settings
  getSettings: () => request<BunkSettings>('/api/settings'),
  saveSettings: (settings: BunkSettings) =>
    request<BunkSettings>('/api/settings', {
      method: 'PUT',
      body: JSON.stringify(settings),
    }),

  // Daily
  getDaily: (date: string) => request<DailyResponse>(`/api/daily/${date}`),
  getDailyReconciliationModules: (date: string) =>
    request<DailyReconciliationModulesSnapshot>(
      `/api/daily/${encodeURIComponent(date)}/reconciliation-modules`
    ),
  getIntegratedDashboard: (date: string) =>
    request<IntegratedDashboardSnapshot>(
      `/api/dashboard/integrated/${encodeURIComponent(date)}`
    ),
  saveDaily: (date: string, record: DailyAccountRecord) =>
    request<DailyResponse>(`/api/daily/${date}`, {
      method: 'PUT',
      body: JSON.stringify(record),
    }),
  deleteDaily: (date: string) =>
    request<{ ok: boolean; deleted: boolean }>(`/api/daily/${date}`, {
      method: 'DELETE',
    }),
  carryForward: (date: string) =>
    request<DailyResponse>(`/api/daily/${date}/carry-forward`, {
      method: 'POST',
    }),
  listDaily: (limit = 30) =>
    request<{
      items: Array<{
        date: string;
        isClosed: boolean;
        updatedAt?: string;
        summary: DailyAccountSummary;
      }>;
    }>(`/api/daily?limit=${limit}`),

  // Credit Bill helpers
  getCreditCustomers: () => request<{ customers: string[] }>('/api/credit-bills/customers'),
  updateCreditBillPayment: (id: string, amountReceived: number) =>
    request<{ bill: CalculatedCreditBillEntry }>(`/api/credit-bills/${encodeURIComponent(id)}/receive`, {
      method: 'PATCH',
      body: JSON.stringify({ amountReceived }),
    }),

  // Reports
  getDashboard: (date: string) =>
    request<DashboardResponse>(`/api/reports/dashboard?date=${encodeURIComponent(date)}`),
  getMonthlyReport: (params: { month?: string; from?: string; to?: string }) => {
    const qs = new URLSearchParams();
    if (params.month) qs.set('month', params.month);
    if (params.from) qs.set('from', params.from);
    if (params.to) qs.set('to', params.to);
    return request<MonthlyReportWithMaintenance>(`/api/reports/monthly?${qs.toString()}`);
  },
  getCreditReport: (params: { month?: string; from?: string; to?: string; allTime?: boolean }) => {
    const qs = new URLSearchParams();
    if (params.month) qs.set('month', params.month);
    if (params.from) qs.set('from', params.from);
    if (params.to) qs.set('to', params.to);
    if (params.allTime) qs.set('allTime', 'true');
    return request<CreditReportResponse>(`/api/reports/credit?${qs.toString()}`);
  },
  getAlpReport: (params: { month?: string; from?: string; to?: string }) => {
    const qs = new URLSearchParams();
    if (params.month) qs.set('month', params.month);
    if (params.from) qs.set('from', params.from);
    if (params.to) qs.set('to', params.to);
    return request<AlpReportResponse>(`/api/reports/alp?${qs.toString()}`);
  },
  getAdBlueReport: (params: { month?: string; from?: string; to?: string }) => {
    const qs = new URLSearchParams();
    if (params.month) qs.set('month', params.month);
    if (params.from) qs.set('from', params.from);
    if (params.to) qs.set('to', params.to);
    return request<AdBlueReportResponse>(`/api/reports/adblue?${qs.toString()}`);
  },
  getSettlementHistory: (limit = 30) =>
    request<{ rows: SettlementHistoryRow[] }>(`/api/settlements/history?limit=${limit}`),

  // PhonePe Settlement Calculator
  listPhonePeCalcHistory: (limit = 60) =>
    request<{ rows: CalculatedPhonePeSettlementCalc[] }>(`/api/phonepe-calc?limit=${limit}`),
  getPhonePeCalc: (date: string) =>
    request<{
      exists: boolean;
      carriedFromDate?: string | null;
      entry: CalculatedPhonePeSettlementCalc;
    }>(`/api/phonepe-calc/${encodeURIComponent(date)}`),
  savePhonePeCalc: (date: string, entry: PhonePeSettlementCalcEntry) =>
    request<{ exists: boolean; entry: CalculatedPhonePeSettlementCalc }>(
      `/api/phonepe-calc/${encodeURIComponent(date)}`,
      {
        method: 'PUT',
        body: JSON.stringify(entry),
      }
    ),
  deletePhonePeCalc: (date: string) =>
    request<{ ok: boolean; deleted: boolean }>(`/api/phonepe-calc/${encodeURIComponent(date)}`, {
      method: 'DELETE',
    }),

  // Bank Entries
  listBankEntries: (params?: { from?: string; to?: string }) => {
    const qs = new URLSearchParams();
    if (params?.from) qs.set('from', params.from);
    if (params?.to) qs.set('to', params.to);
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    return request<{ entries: BankEntry[]; summary: BankSummary }>(`/api/bank-entries${suffix}`);
  },
  createBankEntry: (entry: Omit<BankEntry, 'id'> & { id?: string }) =>
    request<{ entry: BankEntry }>('/api/bank-entries', {
      method: 'POST',
      body: JSON.stringify(entry),
    }),
  updateBankEntry: (id: string, entry: BankEntry) =>
    request<{ entry: BankEntry }>(`/api/bank-entries/${encodeURIComponent(id)}`, {
      method: 'PUT',
      body: JSON.stringify(entry),
    }),
  deleteBankEntry: (id: string) =>
    request<{ ok: boolean; deleted: boolean }>(`/api/bank-entries/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    }),

  // Digital UFill Entries
  listDigitalUFill: (params?: { from?: string; to?: string }) => {
    const qs = new URLSearchParams();
    if (params?.from) qs.set('from', params.from);
    if (params?.to) qs.set('to', params.to);
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    return request<{
      entries: DigitalUFillEntry[];
      totalAmount: number;
      monthlySummary: MonthlyUFillSummaryRow[];
    }>(`/api/digital-ufill${suffix}`);
  },
  createDigitalUFill: (entry: Omit<DigitalUFillEntry, 'id'> & { id?: string }) =>
    request<{ entry: DigitalUFillEntry }>('/api/digital-ufill', {
      method: 'POST',
      body: JSON.stringify(entry),
    }),
  updateDigitalUFill: (id: string, entry: DigitalUFillEntry) =>
    request<{ entry: DigitalUFillEntry }>(`/api/digital-ufill/${encodeURIComponent(id)}`, {
      method: 'PUT',
      body: JSON.stringify(entry),
    }),
  deleteDigitalUFill: (id: string) =>
    request<{ ok: boolean; deleted: boolean }>(`/api/digital-ufill/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    }),

  // Independent Pine Labs POS Entry
  listPineLabsPos: (params?: { from?: string; to?: string; date?: string }) => {
    const qs = new URLSearchParams();
    if (params?.from) qs.set('from', params.from);
    if (params?.to) qs.set('to', params.to);
    if (params?.date) qs.set('date', params.date);
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    return request<{
      entries: PineLabsPosEntry[];
      totalAmount: number;
      monthlySummary: MonthlyPineLabsPosSummaryRow[];
      stats: PineLabsPosStats;
    }>(`/api/pine-labs-pos${suffix}`);
  },
  createPineLabsPos: (entry: Omit<PineLabsPosEntry, 'id'> & { id?: string }) =>
    request<{ entry: PineLabsPosEntry }>('/api/pine-labs-pos', {
      method: 'POST',
      body: JSON.stringify(entry),
    }),
  updatePineLabsPos: (id: string, entry: PineLabsPosEntry) =>
    request<{ entry: PineLabsPosEntry }>(`/api/pine-labs-pos/${encodeURIComponent(id)}`, {
      method: 'PUT',
      body: JSON.stringify(entry),
    }),
  deletePineLabsPos: (id: string) =>
    request<{ ok: boolean; deleted: boolean }>(`/api/pine-labs-pos/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    }),

  // Independent BPCL Daily Stock Register (DSR ENTRY)
  getBpclDsrMonth: (year: number, month: number, product = 'EBMS') =>
    request<BpclDsrMonthResponse>(
      `/api/bpcl-dsr/month?year=${year}&month=${month}&product=${encodeURIComponent(product)}`
    ),
  saveBpclDsrRows: (payload: {
    year: number;
    month: number;
    product?: string;
    rows: BpclDsrRow[];
  }) =>
    request<{ ok: boolean; savedCount: number; monthData: BpclDsrMonthResponse }>(
      '/api/bpcl-dsr/save',
      {
        method: 'POST',
        body: JSON.stringify(payload),
      }
    ),
  listBpclDsrRange: (params?: { product?: string; year?: number; from?: string; to?: string }) => {
    const qs = new URLSearchParams();
    if (params?.product) qs.set('product', params.product);
    if (params?.year) qs.set('year', String(params.year));
    if (params?.from) qs.set('from', params.from);
    if (params?.to) qs.set('to', params.to);
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    return request<{ rows: BpclDsrRow[]; monthsHistory: BpclDsrMonthHistoryRow[] }>(
      `/api/bpcl-dsr/range${suffix}`
    );
  },
  listBpclDsrAudit: (product = 'EBMS', month?: string) => {
    const qs = new URLSearchParams({ product });
    if (month) qs.set('month', month);
    return request<{ auditLogs: BpclDsrAuditLog[] }>(`/api/bpcl-dsr/audit?${qs.toString()}`);
  },

  // Independent BPCL 14-Column Density Register
  getBpclDensityMonth: (
    year: number,
    month: number,
    product: BpclDensityProduct = 'EBMS',
    tankNo?: string
  ) => {
    const qs = new URLSearchParams({
      year: String(year),
      month: String(month),
      product,
    });
    if (tankNo) qs.set('tankNo', tankNo);
    return request<BpclDensityMonthResponse>(`/api/bpcl-density/month?${qs.toString()}`);
  },
  saveBpclDensityRows: (payload: {
    year: number;
    month: number;
    product: BpclDensityProduct;
    tankNo: string;
    rows: BpclDensityRow[];
  }) =>
    request<{ ok: boolean; savedCount: number; monthData: BpclDensityMonthResponse }>(
      '/api/bpcl-density/save',
      {
        method: 'POST',
        body: JSON.stringify(payload),
      }
    ),
  deleteBpclDensityEntry: (id: string) =>
    request<{ ok: boolean; deleted: boolean }>(`/api/bpcl-density/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    }),
  listBpclDensityRange: (params?: {
    product?: BpclDensityProduct;
    tankNo?: string;
    year?: number;
    from?: string;
    to?: string;
  }) => {
    const qs = new URLSearchParams();
    if (params?.product) qs.set('product', params.product);
    if (params?.tankNo) qs.set('tankNo', params.tankNo);
    if (params?.year) qs.set('year', String(params.year));
    if (params?.from) qs.set('from', params.from);
    if (params?.to) qs.set('to', params.to);
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    return request<{ rows: BpclDensityRow[] }>(`/api/bpcl-density/range${suffix}`);
  },
  listBpclDensityAudit: (product: BpclDensityProduct, tankNo: string, month?: string) => {
    const qs = new URLSearchParams({ product, tankNo });
    if (month) qs.set('month', month);
    return request<{ auditLogs: BpclDensityAuditLog[] }>(`/api/bpcl-density/audit?${qs.toString()}`);
  },

  // LOAD: 8-Tank Status Dashboard
  listFuelTanks: (date?: string) => {
    const qs = date ? `?date=${encodeURIComponent(date)}` : '';
    return request<{
      date?: string;
      tanks: FuelTank[];
      dsrSync?: {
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
      };
    }>(`/api/tanks${qs}`);
  },
  updateFuelTank: (
    id: string,
    patch: Partial<Pick<FuelTank, 'tankName' | 'fuelType' | 'capacityLitres' | 'currentStock' | 'lowStockThreshold'>>
  ) =>
    request<{ tank: FuelTank }>(`/api/tanks/${encodeURIComponent(id)}`, {
      method: 'PUT',
      body: JSON.stringify(patch),
    }),
  recordTankStockUpdate: (
    id: string,
    payload: {
      date: string;
      openingStock: number;
      fuelReceived: number;
      stockAdjustment: number;
      closingStock: number;
      remarks: string;
    }
  ) =>
    request<{ tank: FuelTank; historyEntry: TankStockHistoryEntry }>(
      `/api/tanks/${encodeURIComponent(id)}/stock-update`,
      {
        method: 'POST',
        body: JSON.stringify(payload),
      }
    ),
  listTankStockHistory: (params?: { from?: string; to?: string; tankId?: string; limit?: number }) => {
    const qs = new URLSearchParams();
    if (params?.from) qs.set('from', params.from);
    if (params?.to) qs.set('to', params.to);
    if (params?.tankId) qs.set('tankId', params.tankId);
    if (params?.limit) qs.set('limit', String(params.limit));
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    return request<{ history: TankStockHistoryEntry[] }>(`/api/tanks/history${suffix}`);
  },
  deleteTankStockHistory: (id: string) =>
    request<{ ok: boolean; deleted: boolean }>(`/api/tanks/history/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    }),

  // LOAD: Tank Status, Density & DSR
  getTankStatus: (date: string) =>
    request<{ exists: boolean; record: TankStatusRecord }>(
      `/api/load/tank-status/${encodeURIComponent(date)}`
    ),
  saveTankStatus: (date: string, record: TankStatusRecord) =>
    request<{ exists: boolean; record: TankStatusRecord }>(
      `/api/load/tank-status/${encodeURIComponent(date)}`,
      { method: 'PUT', body: JSON.stringify(record) }
    ),
  listTankStatusHistory: (limit = 30) =>
    request<{ rows: TankStatusRecord[] }>(`/api/load/tank-status?limit=${limit}`),

  listDensityLogs: (params?: { from?: string; to?: string }) => {
    const qs = new URLSearchParams();
    if (params?.from) qs.set('from', params.from);
    if (params?.to) qs.set('to', params.to);
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    return request<{ entries: DensityEntry[] }>(`/api/load/density${suffix}`);
  },
  createDensityLog: (entry: Omit<DensityEntry, 'id'> & { id?: string }) =>
    request<{ entry: DensityEntry }>('/api/load/density', {
      method: 'POST',
      body: JSON.stringify(entry),
    }),
  updateDensityLog: (id: string, entry: DensityEntry) =>
    request<{ entry: DensityEntry }>(`/api/load/density/${encodeURIComponent(id)}`, {
      method: 'PUT',
      body: JSON.stringify(entry),
    }),
  deleteDensityLog: (id: string) =>
    request<{ ok: boolean; deleted: boolean }>(`/api/load/density/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    }),

  getDsr: (date: string) =>
    request<{ exists: boolean; record: DsrRecord }>(`/api/load/dsr/${encodeURIComponent(date)}`),
  saveDsr: (date: string, record: DsrRecord) =>
    request<{ exists: boolean; record: DsrRecord }>(`/api/load/dsr/${encodeURIComponent(date)}`, {
      method: 'PUT',
      body: JSON.stringify(record),
    }),
  listDsrHistory: (limit = 45) =>
    request<{
      rows: Array<DsrRecord & { msMeterSales: number; hsdMeterSales: number }>;
    }>(`/api/load/dsr?limit=${limit}`),

  // LOAD: Invoice Upload & Documents
  listLoadInvoices: (params?: {
    from?: string;
    to?: string;
    fuelType?: LoadInvoiceFuelType;
    currentMonth?: string;
  }) => {
    const qs = new URLSearchParams();
    if (params?.from) qs.set('from', params.from);
    if (params?.to) qs.set('to', params.to);
    if (params?.fuelType) qs.set('fuelType', params.fuelType);
    if (params?.currentMonth) qs.set('currentMonth', params.currentMonth);
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    return request<{ entries: LoadInvoiceEntry[]; summary: LoadInvoiceSummary }>(
      `/api/load/invoices${suffix}`
    );
  },
  uploadLoadInvoice: (payload: {
    invoiceDate: string;
    invoiceNumber: string;
    supplierName: string;
    fuelType: LoadInvoiceFuelType;
    quantityLitres: number;
    invoiceAmount: number;
    vehicleNumber: string;
    remarks: string;
    fileName?: string;
    fileMime?: string;
    fileDataBase64?: string;
  }) =>
    request<{ entry: LoadInvoiceEntry }>('/api/load/invoices', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  updateLoadInvoice: (
    id: string,
    payload: {
      invoiceDate?: string;
      invoiceNumber?: string;
      supplierName?: string;
      fuelType?: LoadInvoiceFuelType;
      quantityLitres?: number;
      invoiceAmount?: number;
      vehicleNumber?: string;
      remarks?: string;
      fileName?: string;
      fileMime?: string;
      fileDataBase64?: string;
    }
  ) =>
    request<{ entry: LoadInvoiceEntry }>(`/api/load/invoices/${encodeURIComponent(id)}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),
  deleteLoadInvoice: (id: string) =>
    request<{ ok: boolean; deleted: boolean }>(`/api/load/invoices/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    }),
  getLoadInvoiceFileUrl: (id: string, download = false) =>
    `/api/load/invoices/${encodeURIComponent(id)}/file${download ? '?download=1' : ''}`,

  // MAINTENANCE & EXPENSES: Bunk Expenses, Staff Salary & EB Bill
  getMaintenanceSummary: (from: string, to: string) =>
    request<MaintenanceExpenseSummary>(
      `/api/maintenance/summary?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}`
    ),
  listBunkExpenses: (params?: { from?: string; to?: string }) => {
    const qs = new URLSearchParams();
    if (params?.from) qs.set('from', params.from);
    if (params?.to) qs.set('to', params.to);
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    return request<{ entries: BunkExpenseEntry[]; total: number }>(
      `/api/maintenance/bunk-expenses${suffix}`
    );
  },
  createBunkExpense: (entry: Omit<BunkExpenseEntry, 'id'> & { id?: string }) =>
    request<{ entry: BunkExpenseEntry }>('/api/maintenance/bunk-expenses', {
      method: 'POST',
      body: JSON.stringify(entry),
    }),
  updateBunkExpense: (id: string, entry: BunkExpenseEntry) =>
    request<{ entry: BunkExpenseEntry }>(`/api/maintenance/bunk-expenses/${encodeURIComponent(id)}`, {
      method: 'PUT',
      body: JSON.stringify(entry),
    }),
  deleteBunkExpense: (id: string) =>
    request<{ ok: boolean; deleted: boolean }>(
      `/api/maintenance/bunk-expenses/${encodeURIComponent(id)}`,
      { method: 'DELETE' }
    ),

  listStaffMembers: (activeOnly = false) =>
    request<{ staff: StaffMember[] }>(
      `/api/maintenance/staff${activeOnly ? '?activeOnly=true' : ''}`
    ),
  createStaffMember: (staff: Omit<StaffMember, 'id'> & { id?: string }) =>
    request<{ staff: StaffMember }>('/api/maintenance/staff', {
      method: 'POST',
      body: JSON.stringify(staff),
    }),
  updateStaffMember: (id: string, staff: StaffMember) =>
    request<{ staff: StaffMember }>(`/api/maintenance/staff/${encodeURIComponent(id)}`, {
      method: 'PUT',
      body: JSON.stringify(staff),
    }),

  listStaffSalary: (params?: { from?: string; to?: string; month?: string }) => {
    const qs = new URLSearchParams();
    if (params?.from) qs.set('from', params.from);
    if (params?.to) qs.set('to', params.to);
    if (params?.month) qs.set('month', params.month);
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    return request<{ entries: CalculatedStaffSalaryEntry[] }>(
      `/api/maintenance/staff-salary${suffix}`
    );
  },
  createStaffSalary: (entry: Omit<StaffSalaryEntry, 'id'> & { id?: string }) =>
    request<{ entry: CalculatedStaffSalaryEntry }>('/api/maintenance/staff-salary', {
      method: 'POST',
      body: JSON.stringify(entry),
    }),
  updateStaffSalary: (id: string, entry: StaffSalaryEntry) =>
    request<{ entry: CalculatedStaffSalaryEntry }>(
      `/api/maintenance/staff-salary/${encodeURIComponent(id)}`,
      { method: 'PUT', body: JSON.stringify(entry) }
    ),
  deleteStaffSalary: (id: string) =>
    request<{ ok: boolean; deleted: boolean }>(
      `/api/maintenance/staff-salary/${encodeURIComponent(id)}`,
      { method: 'DELETE' }
    ),

  listEbBills: (params?: { from?: string; to?: string; month?: string; status?: EbBillStatus }) => {
    const qs = new URLSearchParams();
    if (params?.from) qs.set('from', params.from);
    if (params?.to) qs.set('to', params.to);
    if (params?.month) qs.set('month', params.month);
    if (params?.status) qs.set('status', params.status);
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    return request<{ entries: EbBillEntry[] }>(`/api/maintenance/eb-bills${suffix}`);
  },
  createEbBill: (entry: Omit<EbBillEntry, 'id'> & { id?: string }) =>
    request<{ entry: EbBillEntry }>('/api/maintenance/eb-bills', {
      method: 'POST',
      body: JSON.stringify(entry),
    }),
  updateEbBill: (id: string, entry: EbBillEntry) =>
    request<{ entry: EbBillEntry }>(`/api/maintenance/eb-bills/${encodeURIComponent(id)}`, {
      method: 'PUT',
      body: JSON.stringify(entry),
    }),
  deleteEbBill: (id: string) =>
    request<{ ok: boolean; deleted: boolean }>(
      `/api/maintenance/eb-bills/${encodeURIComponent(id)}`,
      { method: 'DELETE' }
    ),

  // 5-Step Daily Accounts Wizard
  getDailyWizard: (date: string) =>
    request<{
      exists: boolean;
      record: DailyWizardRecord;
      moduleValues: DailyWizardModuleSnapshot;
      calculated: CalculatedDailyWizard;
    }>(`/api/daily-wizard/${encodeURIComponent(date)}`),
  saveDailyWizard: (date: string, record: DailyWizardRecord) =>
    request<{
      exists: boolean;
      record: DailyWizardRecord;
      calculated: CalculatedDailyWizard;
    }>(`/api/daily-wizard/${encodeURIComponent(date)}`, {
      method: 'PUT',
      body: JSON.stringify(record),
    }),
  deleteDailyWizard: (date: string) =>
    request<{ ok: boolean; deleted: boolean }>(`/api/daily-wizard/${encodeURIComponent(date)}`, {
      method: 'DELETE',
    }),
  listDailyWizardHistory: (params?: { month?: string; from?: string; to?: string }) => {
    const qs = new URLSearchParams();
    if (params?.month) qs.set('month', params.month);
    if (params?.from) qs.set('from', params.from);
    if (params?.to) qs.set('to', params.to);
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    return request<{
      rows: Array<{ record: DailyWizardRecord; calculated: CalculatedDailyWizard }>;
      totals: {
        totalMs: number;
        totalHsd: number;
        totalOther: number;
        totalSales: number;
        totalDeductions: number;
        totalBalance: number;
        totalCash: number;
        netShortage: number;
      };
    }>(`/api/daily-wizard${suffix}`);
  },

  // Transport-wise Credit Bill Ledger
  listTransports: (params?: { month?: string; from?: string; to?: string }) => {
    const qs = new URLSearchParams();
    if (params?.month) qs.set('month', params.month);
    if (params?.from) qs.set('from', params.from);
    if (params?.to) qs.set('to', params.to);
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    return request<{
      transports: TransportSummaryRow[];
      totals: { totalCredit: number; totalReceived: number; totalOutstanding: number };
    }>(`/api/transports${suffix}`);
  },
  createTransport: (payload: Omit<TransportProfile, 'id'>) =>
    request<{ transport: TransportProfile }>('/api/transports', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  updateTransport: (id: string, payload: TransportProfile) =>
    request<{ transport: TransportProfile }>(`/api/transports/${encodeURIComponent(id)}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),
  deleteTransport: (id: string) =>
    request<{ ok: boolean; deleted: boolean }>(`/api/transports/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    }),
  archiveTransport: (id: string, archived = true) =>
    request<{ ok: boolean; transport: TransportProfile }>(
      `/api/transports/${encodeURIComponent(id)}/archive`,
      { method: 'PATCH', body: JSON.stringify({ archived }) }
    ),
  getTransportLedger: (id: string, params?: { date?: string; month?: string; from?: string; to?: string }) => {
    const qs = new URLSearchParams();
    if (params?.date) qs.set('date', params.date);
    if (params?.month) qs.set('month', params.month);
    if (params?.from) qs.set('from', params.from);
    if (params?.to) qs.set('to', params.to);
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    return request<TransportLedgerResponse>(`/api/transports/${encodeURIComponent(id)}/ledger${suffix}`);
  },
  createTransportBill: (
    transportId: string,
    payload: {
      date: string;
      billNumber?: string;
      vehicleNumber?: string;
      litres?: number;
      rate?: number;
      billAmount?: number;
      remarks?: string;
    }
  ) =>
    request<{ bill: TransportCreditBillRecord; ledger: TransportLedgerResponse }>(
      `/api/transports/${encodeURIComponent(transportId)}/bills`,
      { method: 'POST', body: JSON.stringify(payload) }
    ),
  updateTransportBill: (
    id: string,
    payload: {
      transportId: string;
      date: string;
      billNumber?: string;
      vehicleNumber?: string;
      litres?: number;
      rate?: number;
      billAmount?: number;
      remarks?: string;
    }
  ) =>
    request<{ bill: TransportCreditBillRecord }>(
      `/api/transport-bills/${encodeURIComponent(id)}`,
      { method: 'PUT', body: JSON.stringify(payload) }
    ),
  deleteTransportBill: (id: string) =>
    request<{ ok: boolean; deleted: boolean }>(
      `/api/transport-bills/${encodeURIComponent(id)}`,
      { method: 'DELETE' }
    ),
  recordTransportPayment: (
    transportId: string,
    payload: {
      date: string;
      amount: number;
      paymentMode: string;
      referenceNumber?: string;
      remarks?: string;
    }
  ) =>
    request<{ payment: TransportPaymentRecord; ledger: TransportLedgerResponse }>(
      `/api/transports/${encodeURIComponent(transportId)}/payments`,
      { method: 'POST', body: JSON.stringify(payload) }
    ),
  listTransportPayments: (params?: { from?: string; to?: string; transportId?: string }) => {
    const qs = new URLSearchParams();
    if (params?.from) qs.set('from', params.from);
    if (params?.to) qs.set('to', params.to);
    if (params?.transportId) qs.set('transportId', params.transportId);
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    return request<{ payments: TransportPaymentRecord[] }>(`/api/transport-payments${suffix}`);
  },
  deleteTransportPayment: (id: string) =>
    request<{ ok: boolean; deleted: boolean }>(
      `/api/transport-payments/${encodeURIComponent(id)}`,
      { method: 'DELETE' }
    ),
  listTransportBills: (params?: { from?: string; to?: string; transportId?: string }) => {
    const qs = new URLSearchParams();
    if (params?.from) qs.set('from', params.from);
    if (params?.to) qs.set('to', params.to);
    if (params?.transportId) qs.set('transportId', params.transportId);
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    return request<{ bills: TransportCreditBillRecord[] }>(`/api/transport-bills${suffix}`);
  },

  // Dedicated Yola Logistics Credit Ledger
  getYolaLedger: (params?: { date?: string; month?: string; from?: string; to?: string }) => {
    const qs = new URLSearchParams();
    if (params?.date) qs.set('date', params.date);
    if (params?.month) qs.set('month', params.month);
    if (params?.from) qs.set('from', params.from);
    if (params?.to) qs.set('to', params.to);
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    return request<YolaLedgerResponse>(`/api/yola/ledger${suffix}`);
  },
  updateYolaSettings: (patch: Partial<YolaSettings>) =>
    request<{ settings: YolaSettings }>('/api/yola/settings', {
      method: 'PUT',
      body: JSON.stringify(patch),
    }),
  createYolaEntry: (payload: {
    date: string;
    entryType: YolaEntryType;
    billNumber?: string;
    vehicleNumber?: string;
    litres?: number;
    rate?: number;
    amount?: number;
    receivedAmount?: number;
    remarks?: string;
  }) =>
    request<{ entry: YolaLedgerEntry }>('/api/yola/entries', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  updateYolaEntry: (
    id: string,
    payload: {
      date: string;
      entryType: YolaEntryType;
      billNumber?: string;
      vehicleNumber?: string;
      litres?: number;
      rate?: number;
      amount?: number;
      receivedAmount?: number;
      remarks?: string;
    }
  ) =>
    request<{ entry: YolaLedgerEntry }>(`/api/yola/entries/${encodeURIComponent(id)}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),
  deleteYolaEntry: (id: string) =>
    request<{ ok: boolean; deleted: boolean }>(`/api/yola/entries/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    }),

  // Persistence Health
  getPersistenceHealth: () =>
    request<{
      ok: boolean;
      storageMode: 'postgresql' | 'local-sqlite' | 'ephemeral-warning';
      persistent: boolean;
      databaseConfigured: boolean;
      version: number;
      dbSizeBytes: number;
      lastSyncedAt: string | null;
      lastError: string | null;
      backupCount: number;
    }>('/api/health/persistence'),

  // Backup
  exportBackup: async () => {
    const res = await fetch('/api/backup/export', { credentials: 'include' });
    if (!res.ok) throw new Error('Failed to export backup');
    return res.json();
  },
  restoreBackup: (data: unknown) =>
    request<{ ok: boolean; restored: number }>('/api/backup/restore', {
      method: 'POST',
      body: JSON.stringify(data),
    }),
  resetDemoData: () =>
    request<{ ok: boolean; seeded: number }>('/api/backup/reset-demo', {
      method: 'POST',
    }),
  clearAllData: () =>
    request<{ ok: boolean }>('/api/backup/clear-all', {
      method: 'POST',
    }),
};
