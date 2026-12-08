import {
  ADBLUE_PAYMENT_MODES,
  ALP_PAYMENT_MODES,
  type AdBlueEntry,
  type AdBluePaymentMode,
  type AlpEntry,
  type AlpPaymentMode,
  type BankEntry,
  type BankSummary,
  type BunkSettings,
  type CalculatedAdBlueEntry,
  type CalculatedAlpEntry,
  type CalculatedCreditBillEntry,
  type CalculatedDailyWizard,
  type CalculatedFuelNozzle,
  type CalculatedLubricantEntry,
  type CalculatedPhonePeSettlementCalc,
  type CalculatedWizardFuelMeter,
  type CreditBillEntry,
  type CreditPaymentStatus,
  type DailyAccountRecord,
  type DailyAccountSummary,
  type DailyReconciliationModulesSnapshot,
  type DailyWizardRecord,
  type DifferenceStatus,
  EXPENSE_CATEGORIES,
  type ExpenseCategory,
  type FuelNozzleEntry,
  type MonthlyReportSummary,
  type PhonePeSettlementCalcEntry,
} from './types.js';

export function round2(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export function safeNum(value: unknown): number {
  const num = Number(value);
  return Number.isFinite(num) ? num : 0;
}

export function calculateNozzle(entry: FuelNozzleEntry): CalculatedFuelNozzle {
  const opening = safeNum(entry.openingMeter);
  const closing = safeNum(entry.closingMeter);
  const price = safeNum(entry.pricePerLitre);
  const rawDiff = closing - opening;
  const hasNegativeReading = closing > 0 && rawDiff < 0;
  const litresSold = round2(Math.max(0, rawDiff));
  const salesAmount = round2(litresSold * price);

  return {
    ...entry,
    openingMeter: opening,
    closingMeter: closing,
    pricePerLitre: price,
    litresSold,
    salesAmount,
    hasNegativeReading,
  };
}

export function calculateCreditBill(entry: CreditBillEntry): CalculatedCreditBillEntry {
  const quantity = round2(Math.max(0, safeNum(entry.quantity)));
  const ratePerLitre = round2(Math.max(0, safeNum(entry.ratePerLitre)));
  const totalBillAmount = round2(quantity * ratePerLitre);
  const amountReceived = round2(Math.max(0, safeNum(entry.amountReceived)));
  const balancePending = round2(Math.max(0, totalBillAmount - amountReceived));

  let status: CreditPaymentStatus = 'Unpaid';
  if (totalBillAmount <= 0.009 || balancePending <= 0.009) {
    status = 'Paid';
  } else if (amountReceived > 0.009) {
    status = 'Partially Paid';
  }

  return {
    ...entry,
    quantity,
    ratePerLitre,
    amountReceived,
    totalBillAmount,
    balancePending,
    status,
  };
}

export function calculateAlpEntry(entry: AlpEntry): CalculatedAlpEntry {
  const quantity = round2(Math.max(0, safeNum(entry.quantity)));
  const ratePerLitre = round2(Math.max(0, safeNum(entry.ratePerLitre)));
  const totalBillAmount = round2(quantity * ratePerLitre);
  const amountReceived = round2(Math.max(0, safeNum(entry.amountReceived)));
  const balancePending = round2(Math.max(0, totalBillAmount - amountReceived));

  return {
    ...entry,
    quantity,
    ratePerLitre,
    amountReceived,
    paymentMode: entry.paymentMode || 'Cash',
    totalBillAmount,
    balancePending,
  };
}

export function calculateAdBlue(
  entry: AdBlueEntry | undefined,
  date: string,
  lowStockThreshold = 100
): CalculatedAdBlueEntry {
  const openingStock = round2(Math.max(0, safeNum(entry?.openingStock)));
  const stockReceived = round2(Math.max(0, safeNum(entry?.stockReceived)));
  const closingStock = round2(Math.max(0, safeNum(entry?.closingStock)));
  const rate = round2(Math.max(0, safeNum(entry?.rate)));
  const availableStock = round2(openingStock + stockReceived);
  const rawSold = availableStock - closingStock;
  const hasNegativeStock = rawSold < -0.001;
  const quantitySold = round2(Math.max(0, rawSold));
  const totalSalesAmount = round2(quantitySold * rate);
  const isLowStock = (availableStock > 0 || closingStock > 0) && closingStock <= lowStockThreshold;

  return {
    date: entry?.date || date,
    openingStock,
    stockReceived,
    closingStock,
    rate,
    paymentMode: entry?.paymentMode || 'Cash',
    remarks: entry?.remarks || '',
    availableStock,
    quantitySold,
    totalSalesAmount,
    isLowStock,
    hasNegativeStock,
  };
}

export function getDifferenceStatus(diff: number): DifferenceStatus {
  if (diff > 0.009) return 'Shortage';
  if (diff < -0.009) return 'Excess';
  return 'Matched';
}

export function calculateDailySummary(
  record: DailyAccountRecord,
  lowStockThreshold = 100
): DailyAccountSummary {
  // 1. MS (Petrol) 4 nozzles
  const msNozzles = record.msNozzles.map(calculateNozzle);
  const totalMsLitres = round2(msNozzles.reduce((s, n) => s + n.litresSold, 0));
  const totalMsSales = round2(msNozzles.reduce((s, n) => s + n.salesAmount, 0));

  // 2. HSD (Diesel) 4 nozzles
  const hsdNozzles = record.hsdNozzles.map(calculateNozzle);
  const totalHsdLitres = round2(hsdNozzles.reduce((s, n) => s + n.litresSold, 0));
  const totalHsdSales = round2(hsdNozzles.reduce((s, n) => s + n.salesAmount, 0));

  // Total Fuel Sales
  const totalFuelLitres = round2(totalMsLitres + totalHsdLitres);
  const totalFuelSales = round2(totalMsSales + totalHsdSales);

  // 3. 2T Oil Sales
  const twoT = record.twoTOil;
  const twoTQtySold =
    twoT.entryMode === 'direct'
      ? round2(Math.max(0, safeNum(twoT.soldQuantity)))
      : round2(Math.max(0, safeNum(twoT.openingStock) - safeNum(twoT.closingStock)));
  const twoTOilSales = round2(twoTQtySold * safeNum(twoT.rate));

  // 4. Lubricants Sales
  const lubricants: CalculatedLubricantEntry[] = record.lubricants.map((item) => {
    const opening = safeNum(item.openingStock);
    const closing = safeNum(item.closingStock);
    const computedQtySold =
      opening > 0 || closing > 0
        ? round2(Math.max(0, opening - closing))
        : round2(Math.max(0, safeNum(item.quantitySold)));
    const rate = safeNum(item.rate);
    const totalAmount = round2(computedQtySold * rate);
    return {
      ...item,
      openingStock: opening,
      closingStock: closing,
      quantitySold: computedQtySold,
      rate,
      computedQtySold,
      totalAmount,
    };
  });
  const totalLubricantQty = round2(lubricants.reduce((s, l) => s + l.computedQtySold, 0));
  const totalLubricantsSales = round2(lubricants.reduce((s, l) => s + l.totalAmount, 0));

  const totalOtherSales = round2(twoTOilSales + totalLubricantsSales);

  // 5. ALP Sales (additive to daily sales)
  const alpEntries = (record.alpEntries ?? []).map(calculateAlpEntry);
  const totalAlpQuantity = round2(alpEntries.reduce((s, a) => s + a.quantity, 0));
  const totalAlpSales = round2(alpEntries.reduce((s, a) => s + a.totalBillAmount, 0));
  const totalAlpReceived = round2(alpEntries.reduce((s, a) => s + a.amountReceived, 0));
  const totalAlpPending = round2(alpEntries.reduce((s, a) => s + a.balancePending, 0));

  // 6. AdBlue Sales (additive to daily sales)
  const adBlue = calculateAdBlue(record.adBlue, record.date, lowStockThreshold);
  const totalAdBlueQty = adBlue.quantitySold;
  const totalAdBlueSales = adBlue.totalSalesAmount;
  const adBlueCreditPending = adBlue.paymentMode === 'Credit' ? totalAdBlueSales : 0;

  // 7. Credit Bills (MS/HSD/2T/Lubricants/AdBlue are already captured in meters/stock — NO double counting! Only 'Other' is additive.)
  const creditBills = (record.creditBills ?? []).map(calculateCreditBill);
  const totalCreditBillsSales = round2(creditBills.reduce((s, c) => s + c.totalBillAmount, 0));
  const creditOtherSales = round2(
    creditBills
      .filter((c) => c.fuelType === 'Other')
      .reduce((s, c) => s + c.totalBillAmount, 0)
  );
  const creditCollectionReceivedToday = round2(
    creditBills.reduce((s, c) => s + c.amountReceived, 0)
  );
  const creditBalancePendingToday = round2(
    creditBills.reduce((s, c) => s + c.balancePending, 0)
  );
  const totalPendingCreditToday = round2(
    creditBalancePendingToday + totalAlpPending + adBlueCreditPending
  );

  // Total Daily Sales (Including Credit — without double counting nozzle/stock fuel credit bills)
  const totalSales = round2(
    totalFuelSales + totalOtherSales + totalAlpSales + totalAdBlueSales + creditOtherSales
  );

  // 8. Daily Expenses
  const expensesByCategory = EXPENSE_CATEGORIES.reduce(
    (acc, cat) => {
      acc[cat] = 0;
      return acc;
    },
    {} as Record<ExpenseCategory, number>
  );

  let totalExpenses = 0;
  let cashExpenses = 0;
  let upiExpenses = 0;
  let bankExpenses = 0;

  for (const exp of record.expenses) {
    const amt = round2(Math.max(0, safeNum(exp.amount)));
    totalExpenses += amt;
    if (exp.paymentMode === 'Cash') cashExpenses += amt;
    else if (exp.paymentMode === 'UPI') upiExpenses += amt;
    else if (exp.paymentMode === 'Bank') bankExpenses += amt;

    if (exp.category in expensesByCategory) {
      expensesByCategory[exp.category] = round2(expensesByCategory[exp.category] + amt);
    } else {
      expensesByCategory['Other Expenses'] = round2(expensesByCategory['Other Expenses'] + amt);
    }
  }

  totalExpenses = round2(totalExpenses);
  cashExpenses = round2(cashExpenses);
  upiExpenses = round2(upiExpenses);
  bankExpenses = round2(bankExpenses);

  // 9. Cash Reconciliation
  const totalCashCollection = round2(Math.max(0, safeNum(record.cashSales)));
  const expectedClosingCash = round2(totalCashCollection - cashExpenses);

  // 10. PhonePe UPI Settlement (strictly separate yesterday vs today)
  const yesterdayUpiSales = round2(Math.max(0, safeNum(record.phonePe.yesterdayUpiSales)));
  const yesterdayUpiReceived = round2(Math.max(0, safeNum(record.phonePe.yesterdayUpiReceived)));
  const yesterdayUpiPending = round2(yesterdayUpiSales - yesterdayUpiReceived);
  const todayUpiSales = round2(Math.max(0, safeNum(record.phonePe.todayUpiSales)));
  const todayUpiReceived = round2(Math.max(0, safeNum(record.phonePe.todayUpiReceived)));
  const todayUpiPending = round2(todayUpiSales - todayUpiReceived);
  const upiCharges = round2(Math.max(0, safeNum(record.phonePe.charges)));
  const totalUpiPending = round2(yesterdayUpiPending + todayUpiPending - upiCharges);

  // 11. Pine Labs Card Settlement (strictly separate yesterday vs today)
  const yesterdayCardSales = round2(Math.max(0, safeNum(record.pineLabs.yesterdayCardSales)));
  const yesterdayCardReceived = round2(Math.max(0, safeNum(record.pineLabs.yesterdayCardReceived)));
  const yesterdayCardPending = round2(yesterdayCardSales - yesterdayCardReceived);
  const todayCardSales = round2(Math.max(0, safeNum(record.pineLabs.todayCardSales)));
  const todayCardReceived = round2(Math.max(0, safeNum(record.pineLabs.todayCardReceived)));
  const todayCardPending = round2(todayCardSales - todayCardReceived);
  const cardCharges = round2(Math.max(0, safeNum(record.pineLabs.charges)));
  const totalCardPending = round2(yesterdayCardPending + todayCardPending - cardCharges);

  // 12. UFill & Other Receipts
  const totalUfill = round2(
    record.ufillEntries.reduce((s, u) => s + Math.max(0, safeNum(u.amount)), 0)
  );
  const totalOtherReceipts = round2(
    record.otherReceipts.reduce((s, r) => s + Math.max(0, safeNum(r.amount)), 0)
  );
  const totalOtherCollection = round2(totalUfill + totalOtherReceipts);

  // 13. Total Actual Collection (excludes unpaid credit balances; never double-counts yesterday UPI/Card)
  const totalCollection = round2(
    totalCashCollection +
      todayUpiSales +
      todayCardSales +
      totalOtherCollection +
      creditCollectionReceivedToday +
      totalAlpReceived
  );

  // Accounted For = Actual Collection + Today's Pending Credit (Credit Bills + ALP Pending + AdBlue Credit)
  const totalAccountedFor = round2(totalCollection + totalPendingCreditToday);

  const totalPendingSettlement = round2(totalUpiPending + totalCardPending);

  // Daily Difference = Total Sales - Total Accounted For
  const dailyDifference = round2(totalSales - totalAccountedFor);
  const differenceStatus = getDifferenceStatus(dailyDifference);
  const differenceAbs = round2(Math.abs(dailyDifference));

  const hasValidationWarnings =
    msNozzles.some((n) => n.hasNegativeReading) ||
    hsdNozzles.some((n) => n.hasNegativeReading) ||
    adBlue.hasNegativeStock;

  return {
    date: record.date,
    msNozzles,
    hsdNozzles,
    totalMsLitres,
    totalMsSales,
    totalHsdLitres,
    totalHsdSales,
    totalFuelLitres,
    totalFuelSales,

    twoTQtySold,
    twoTOilSales,
    lubricants,
    totalLubricantQty,
    totalLubricantsSales,
    totalOtherSales,

    alpEntries,
    totalAlpQuantity,
    totalAlpSales,
    totalAlpReceived,
    totalAlpPending,

    adBlue,
    totalAdBlueQty,
    totalAdBlueSales,
    adBlueCreditPending,

    creditBills,
    totalCreditBillsSales,
    creditOtherSales,
    creditCollectionReceivedToday,
    creditBalancePendingToday,
    totalPendingCreditToday,

    totalSales,

    totalExpenses,
    cashExpenses,
    upiExpenses,
    bankExpenses,
    expensesByCategory,

    totalCashCollection,
    expectedClosingCash,

    yesterdayUpiSales,
    yesterdayUpiReceived,
    yesterdayUpiPending,
    todayUpiSales,
    todayUpiReceived,
    todayUpiPending,
    upiCharges,
    totalUpiPending,

    yesterdayCardSales,
    yesterdayCardReceived,
    yesterdayCardPending,
    todayCardSales,
    todayCardReceived,
    todayCardPending,
    cardCharges,
    totalCardPending,

    totalUfill,
    totalOtherReceipts,
    totalOtherCollection,

    totalCollection,
    totalAccountedFor,
    totalPendingSettlement,

    dailyDifference,
    differenceStatus,
    differenceAbs,
    hasValidationWarnings,
  };
}

export function createEmptyDailyRecord(
  date: string,
  settings: BunkSettings,
  previousRecord?: DailyAccountRecord | null
): DailyAccountRecord {
  const prevSummary = previousRecord
    ? calculateDailySummary(previousRecord, settings.adBlueLowStockThreshold)
    : null;

  const msNozzles: FuelNozzleEntry[] = ['MS 1', 'MS 2', 'MS 3', 'MS 4'].map((code, idx) => {
    const prevNozzle = previousRecord?.msNozzles[idx];
    const opening = prevNozzle ? safeNum(prevNozzle.closingMeter) : 0;
    return {
      nozzleCode: code,
      fuelType: 'MS',
      openingMeter: opening,
      closingMeter: opening,
      pricePerLitre: prevNozzle?.pricePerLitre || settings.defaultMsPrice,
    };
  });

  const hsdNozzles: FuelNozzleEntry[] = ['HSD 1', 'HSD 2', 'HSD 3', 'HSD 4'].map((code, idx) => {
    const prevNozzle = previousRecord?.hsdNozzles[idx];
    const opening = prevNozzle ? safeNum(prevNozzle.closingMeter) : 0;
    return {
      nozzleCode: code,
      fuelType: 'HSD',
      openingMeter: opening,
      closingMeter: opening,
      pricePerLitre: prevNozzle?.pricePerLitre || settings.defaultHsdPrice,
    };
  });

  const prevTwoTClosing = previousRecord ? safeNum(previousRecord.twoTOil.closingStock) : 0;
  const prevAdBlueClosing = previousRecord?.adBlue
    ? safeNum(previousRecord.adBlue.closingStock)
    : 0;

  return {
    date,
    msNozzles,
    hsdNozzles,
    twoTOil: {
      openingStock: prevTwoTClosing,
      closingStock: prevTwoTClosing,
      soldQuantity: 0,
      entryMode: 'stock',
      rate: previousRecord?.twoTOil.rate || settings.defaultTwoTRate,
    },
    lubricants: [],
    creditBills: [],
    alpEntries: [],
    adBlue: {
      date,
      openingStock: prevAdBlueClosing,
      stockReceived: 0,
      closingStock: prevAdBlueClosing,
      rate: previousRecord?.adBlue?.rate || settings.defaultAdBlueRate || 62,
      paymentMode: 'Cash',
      remarks: '',
    },
    expenses: [],
    ufillEntries: [],
    otherReceipts: [],
    cashSales: 0,
    pineLabs: {
      yesterdayCardSales: prevSummary ? Math.max(0, prevSummary.totalCardPending) : 0,
      yesterdayCardReceived: 0,
      todayCardSales: 0,
      todayCardReceived: 0,
      charges: 0,
      remarks: '',
    },
    phonePe: {
      yesterdayUpiSales: prevSummary ? Math.max(0, prevSummary.totalUpiPending) : 0,
      yesterdayUpiReceived: 0,
      todayUpiSales: 0,
      todayUpiReceived: 0,
      charges: 0,
      remarks: '',
    },
    closingRemarks: '',
    isClosed: false,
  };
}

export function calculateMonthlyReport(
  records: DailyAccountRecord[],
  fromDate: string,
  toDate: string,
  lowStockThreshold = 100
): MonthlyReportSummary {
  const sorted = [...records].sort((a, b) => a.date.localeCompare(b.date));
  const dailyRows = sorted.map((r) => calculateDailySummary(r, lowStockThreshold));

  const expensesByCategory = EXPENSE_CATEGORIES.reduce(
    (acc, cat) => {
      acc[cat] = 0;
      return acc;
    },
    {} as Record<ExpenseCategory, number>
  );

  let totalMsLitres = 0;
  let totalMsSales = 0;
  let totalHsdLitres = 0;
  let totalHsdSales = 0;
  let totalFuelSales = 0;
  let totalTwoTSales = 0;
  let totalLubricantsSales = 0;
  let totalAlpQuantity = 0;
  let totalAlpSales = 0;
  let totalAlpReceived = 0;
  let totalAlpPending = 0;
  let totalAdBlueQty = 0;
  let totalAdBlueSales = 0;
  let totalAdBlueReceived = 0;
  let totalCreditBillsSales = 0;
  let totalCreditReceived = 0;
  let totalCreditPending = 0;
  let totalSales = 0;
  let totalExpenses = 0;
  let totalCashExpenses = 0;
  let totalUpiExpenses = 0;
  let totalBankExpenses = 0;
  let totalCashCollection = 0;
  let totalUpiCollection = 0;
  let totalCardCollection = 0;
  let totalUfill = 0;
  let totalOtherReceipts = 0;
  let totalCollection = 0;
  let totalShortage = 0;
  let totalExcess = 0;

  for (const row of dailyRows) {
    totalMsLitres += row.totalMsLitres;
    totalMsSales += row.totalMsSales;
    totalHsdLitres += row.totalHsdLitres;
    totalHsdSales += row.totalHsdSales;
    totalFuelSales += row.totalFuelSales;
    totalTwoTSales += row.twoTOilSales;
    totalLubricantsSales += row.totalLubricantsSales;
    totalAlpQuantity += row.totalAlpQuantity;
    totalAlpSales += row.totalAlpSales;
    totalAlpReceived += row.totalAlpReceived;
    totalAlpPending += row.totalAlpPending;
    totalAdBlueQty += row.totalAdBlueQty;
    totalAdBlueSales += row.totalAdBlueSales;
    totalAdBlueReceived += row.adBlue.stockReceived;
    totalCreditBillsSales += row.totalCreditBillsSales;
    totalCreditReceived += row.creditCollectionReceivedToday;
    totalCreditPending += row.totalPendingCreditToday;
    totalSales += row.totalSales;
    totalExpenses += row.totalExpenses;
    totalCashExpenses += row.cashExpenses;
    totalUpiExpenses += row.upiExpenses;
    totalBankExpenses += row.bankExpenses;
    totalCashCollection += row.totalCashCollection;
    totalUpiCollection += row.todayUpiSales;
    totalCardCollection += row.todayCardSales;
    totalUfill += row.totalUfill;
    totalOtherReceipts += row.totalOtherReceipts;
    totalCollection += row.totalCollection;

    if (row.dailyDifference > 0.009) totalShortage += row.dailyDifference;
    else if (row.dailyDifference < -0.009) totalExcess += Math.abs(row.dailyDifference);

    for (const cat of EXPENSE_CATEGORIES) {
      expensesByCategory[cat] = round2(expensesByCategory[cat] + row.expensesByCategory[cat]);
    }
  }

  const latest = dailyRows[dailyRows.length - 1];
  const latestUpiPending = latest ? latest.totalUpiPending : 0;
  const latestCardPending = latest ? latest.totalCardPending : 0;
  const latestTotalPending = latest ? latest.totalPendingSettlement : 0;

  const netDifference = round2(dailyRows.reduce((s, r) => s + r.dailyDifference, 0));

  return {
    fromDate,
    toDate,
    daysRecorded: dailyRows.length,
    totalMsLitres: round2(totalMsLitres),
    totalMsSales: round2(totalMsSales),
    totalHsdLitres: round2(totalHsdLitres),
    totalHsdSales: round2(totalHsdSales),
    totalFuelSales: round2(totalFuelSales),
    totalTwoTSales: round2(totalTwoTSales),
    totalLubricantsSales: round2(totalLubricantsSales),
    totalAlpQuantity: round2(totalAlpQuantity),
    totalAlpSales: round2(totalAlpSales),
    totalAlpReceived: round2(totalAlpReceived),
    totalAlpPending: round2(totalAlpPending),
    totalAdBlueQty: round2(totalAdBlueQty),
    totalAdBlueSales: round2(totalAdBlueSales),
    totalAdBlueReceived: round2(totalAdBlueReceived),
    totalCreditBillsSales: round2(totalCreditBillsSales),
    totalCreditReceived: round2(totalCreditReceived),
    totalCreditPending: round2(totalCreditPending),
    totalSales: round2(totalSales),
    totalExpenses: round2(totalExpenses),
    totalCashExpenses: round2(totalCashExpenses),
    totalUpiExpenses: round2(totalUpiExpenses),
    totalBankExpenses: round2(totalBankExpenses),
    totalCashCollection: round2(totalCashCollection),
    totalUpiCollection: round2(totalUpiCollection),
    totalCardCollection: round2(totalCardCollection),
    totalUfill: round2(totalUfill),
    totalOtherReceipts: round2(totalOtherReceipts),
    totalCollection: round2(totalCollection),
    latestUpiPending: round2(latestUpiPending),
    latestCardPending: round2(latestCardPending),
    latestTotalPending: round2(latestTotalPending),
    netDifference,
    differenceStatus: getDifferenceStatus(netDifference),
    totalShortage: round2(totalShortage),
    totalExcess: round2(totalExcess),
    expensesByCategory,
    dailyRows,
  };
}

export function buildEmptyAlpPaymentMap(): Record<
  AlpPaymentMode,
  { count: number; quantity: number; amount: number; received: number }
> {
  return ALP_PAYMENT_MODES.reduce(
    (acc, mode) => {
      acc[mode] = { count: 0, quantity: 0, amount: 0, received: 0 };
      return acc;
    },
    {} as Record<AlpPaymentMode, { count: number; quantity: number; amount: number; received: number }>
  );
}

export function buildEmptyAdBluePaymentMap(): Record<
  AdBluePaymentMode,
  { days: number; quantity: number; amount: number }
> {
  return ADBLUE_PAYMENT_MODES.reduce(
    (acc, mode) => {
      acc[mode] = { days: 0, quantity: 0, amount: 0 };
      return acc;
    },
    {} as Record<AdBluePaymentMode, { days: number; quantity: number; amount: number }>
  );
}

export function calculatePhonePeSettlementCalc(
  entry: PhonePeSettlementCalcEntry
): CalculatedPhonePeSettlementCalc {
  const phonePeSettlement = round2(safeNum(entry.phonePeSettlement));
  const upiYesterday = round2(safeNum(entry.upiYesterday));
  const cardYesterday = round2(safeNum(entry.cardYesterday));
  const upiToday = round2(safeNum(entry.upiToday));
  const cardToday = round2(safeNum(entry.cardToday));

  // Balance = PhonePe Settlement - UPI Yesterday - Card Yesterday
  const balance = round2(phonePeSettlement - upiYesterday - cardYesterday);
  // Total Balance = Balance + UPI Today + Card Today
  const totalBalance = round2(balance + upiToday + cardToday);

  return {
    ...entry,
    phonePeSettlement,
    upiYesterday,
    cardYesterday,
    upiToday,
    cardToday,
    balance,
    totalBalance,
  };
}

export function calculateBankSummary(entries: BankEntry[]): BankSummary {
  let totalDeposit = 0;
  let totalWithdrawal = 0;
  let totalTransfer = 0;

  for (const e of entries) {
    const amt = round2(Math.max(0, safeNum(e.amount)));
    if (e.entryType === 'Deposit') totalDeposit += amt;
    else if (e.entryType === 'Withdrawal') totalWithdrawal += amt;
    else if (e.entryType === 'Transfer') totalTransfer += amt;
  }

  totalDeposit = round2(totalDeposit);
  totalWithdrawal = round2(totalWithdrawal);
  totalTransfer = round2(totalTransfer);
  const netMovement = round2(totalDeposit - totalWithdrawal);

  return {
    totalDeposit,
    totalWithdrawal,
    totalTransfer,
    netMovement,
    count: entries.length,
  };
}

export function calculateDailyWizard(record: DailyWizardRecord): CalculatedDailyWizard {
  const warnings: string[] = [];

  const msMeters: CalculatedWizardFuelMeter[] = ['MS 1', 'MS 2', 'MS 3', 'MS 4'].map(
    (fallbackLabel, idx) => {
      const m = record.msMeters?.[idx] ?? { label: fallbackLabel, litres: 0, rate: 0 };
      const litres = round2(Math.max(0, safeNum(m.litres)));
      const rate = round2(Math.max(0, safeNum(m.rate)));
      if (litres > 0 && rate <= 0) {
        warnings.push(`${m.label || fallbackLabel}: Litres entered without a Rate per litre.`);
      }
      return {
        label: m.label || fallbackLabel,
        litres,
        rate,
        amount: round2(litres * rate),
      };
    }
  );

  const hsdMeters: CalculatedWizardFuelMeter[] = ['HSD 1', 'HSD 2', 'HSD 3', 'HSD 4'].map(
    (fallbackLabel, idx) => {
      const m = record.hsdMeters?.[idx] ?? { label: fallbackLabel, litres: 0, rate: 0 };
      const litres = round2(Math.max(0, safeNum(m.litres)));
      const rate = round2(Math.max(0, safeNum(m.rate)));
      if (litres > 0 && rate <= 0) {
        warnings.push(`${m.label || fallbackLabel}: Litres entered without a Rate per litre.`);
      }
      return {
        label: m.label || fallbackLabel,
        litres,
        rate,
        amount: round2(litres * rate),
      };
    }
  );

  const totalMsLitres = round2(msMeters.reduce((s, m) => s + m.litres, 0));
  const totalMsAmount = round2(msMeters.reduce((s, m) => s + m.amount, 0));
  const totalHsdLitres = round2(hsdMeters.reduce((s, m) => s + m.litres, 0));
  const totalHsdAmount = round2(hsdMeters.reduce((s, m) => s + m.amount, 0));

  const twoTLitres = round2(Math.max(0, safeNum(record.twoTLitres)));
  const twoTRate = round2(Math.max(0, safeNum(record.twoTRate)));
  if (twoTLitres > 0 && twoTRate <= 0) {
    warnings.push('2T Oil: Litres entered without Rate.');
  }
  const twoTAmount = round2(twoTLitres * twoTRate);

  const lubricantsQty = round2(Math.max(0, safeNum(record.lubricantsQty)));
  const lubricantsRate = round2(Math.max(0, safeNum(record.lubricantsRate)));
  if (lubricantsQty > 0 && lubricantsRate <= 0) {
    warnings.push('Lubricants: Quantity entered without Rate.');
  }
  const lubricantsAmount = round2(lubricantsQty * lubricantsRate);

  const adBlueLitres = round2(Math.max(0, safeNum(record.adBlueLitres)));
  const adBlueRate = round2(Math.max(0, safeNum(record.adBlueRate)));
  if (adBlueLitres > 0 && adBlueRate <= 0) {
    warnings.push('AdBlue: Litres entered without Rate.');
  }
  const adBlueAmount = round2(adBlueLitres * adBlueRate);

  // TOTAL SALES = Total MS + Total HSD + 2T Oil + Lubricants + AdBlue
  const totalSales = round2(
    totalMsAmount + totalHsdAmount + twoTAmount + lubricantsAmount + adBlueAmount
  );

  // DEDUCTIONS (each applied strictly once)
  const creditBill = round2(Math.max(0, safeNum(record.creditBill)));
  const alp = round2(Math.max(0, safeNum(record.alp)));
  const phonePe = round2(Math.max(0, safeNum(record.phonePe)));
  const ufill = round2(Math.max(0, safeNum(record.ufill)));
  const bankEntry = round2(Math.max(0, safeNum(record.bankEntry)));
  const expenses = round2(Math.max(0, safeNum(record.expenses)));

  const totalDeductions = round2(creditBill + alp + phonePe + ufill + bankEntry + expenses);

  // BALANCE = Total Sales - Credit Bill - ALP - PhonePe - UFill - Bank Entry - Expenses
  const balance = round2(totalSales - totalDeductions);

  const receivedCash = round2(Math.max(0, safeNum(record.receivedCash)));

  if (totalSales <= 0) {
    warnings.push('No fuel or product sales entered yet (Total Sales is ₹0.00).');
  }
  if (balance > 0 && receivedCash <= 0) {
    warnings.push('Received Cash is ₹0.00 while Balance is positive — enter cash received before closing.');
  }

  // SHORTAGE = BALANCE - RECEIVED CASH
  const shortage = round2(balance - receivedCash);
  const status = getDifferenceStatus(shortage);
  const shortageAbs = round2(Math.abs(shortage));

  return {
    date: record.date,
    msMeters,
    hsdMeters,
    totalMsLitres,
    totalMsAmount,
    totalHsdLitres,
    totalHsdAmount,
    twoTAmount,
    lubricantsAmount,
    adBlueAmount,
    totalSales,
    creditBill,
    alp,
    phonePe,
    ufill,
    bankEntry,
    expenses,
    totalDeductions,
    balance,
    receivedCash,
    shortage,
    shortageAbs,
    status,
    warnings,
  };
}

export interface AutoDailyReconciliationResult {
  msTotal: number;
  hsdTotal: number;
  twoTOil: number;
  lubricants: number;
  adBlue: number;
  totalSales: number;
  creditBills: number;
  alp: number;
  effectiveUpi: number;
  effectiveCard: number;
  phonePe: number;
  phonePeCalculator: number;
  pineLabsPos: number;
  ufill: number;
  bankEntry: number;
  expenses: number;
  totalDeductions: number;
  reconciliationBalance: number;
  receivedCash: number;
  shortageExcess: number; // Reconciliation Balance - Received Cash (+ = Shortage, - = Excess, 0 = Matched)
  shortageAbs: number;
  status: DifferenceStatus;
}

export function calculateAutoDailyReconciliation(
  summary: DailyAccountSummary,
  modules: DailyReconciliationModulesSnapshot | null,
  receivedCashInput: number
): AutoDailyReconciliationResult {
  // 1. Automatic Total Sales = MS (1-4) + HSD (1-4) + 2T Oil + Lubricants + AdBlue
  const msTotal = round2(summary.totalMsSales);
  const hsdTotal = round2(summary.totalHsdSales);
  const twoTOil = round2(summary.twoTOilSales);
  const lubricants = round2(summary.totalLubricantsSales);
  const adBlue = round2(summary.totalAdBlueSales);
  const totalSales = round2(msTotal + hsdTotal + twoTOil + lubricants + adBlue);

  // 2. Auto-fetched date-wise deductions (strictly zero double counting)
  const creditBills = round2(
    summary.totalCreditBillsSales + (modules?.transportBillsManualTotal ?? 0)
  );
  const alp = round2(summary.totalAlpSales);

  // PhonePe / Digital UPI + Card: use daily record values if entered, else auto-fetch from PhonePe Calculator
  const effectiveUpi = round2(
    summary.todayUpiSales > 0 ? summary.todayUpiSales : modules?.phonePeCalcUpi ?? 0
  );
  const effectiveCard = round2(
    summary.todayCardSales > 0 ? summary.todayCardSales : modules?.phonePeCalcCard ?? 0
  );
  const phonePe = round2(effectiveUpi + effectiveCard);

  // UFill: prefer Digital UFill entries for selected date if present, else Daily UFill entries
  const ufill = round2(
    (modules?.digitalUfillTotal ?? 0) > 0 ? modules!.digitalUfillTotal : summary.totalUfill
  );

  // Bank Entry deposits for selected date
  const bankEntry = round2(modules?.bankDepositTotal ?? 0);

  // PhonePe Calculator Total Balance for selected date
  const phonePeCalculator = round2(modules?.phonePeCalcTotalBalance ?? 0);

  // Pine Labs POS Entry total for selected date
  const pineLabsPos = round2(modules?.pineLabsPosTotal ?? 0);

  // Expenses: Daily Expenses + deduplicated Maintenance & Expenses for selected date
  const expenses = round2(summary.totalExpenses + (modules?.maintenanceExpensesAdded ?? 0));

  const totalDeductions = round2(
    creditBills + alp + ufill + bankEntry + phonePeCalculator + pineLabsPos + expenses
  );

  // 3. Net / Reconciliation Balance = Total Sales - Credit Bills - ALP - UFill - Bank Entry - PhonePe Calculator - Pine Labs POS - Expenses
  const reconciliationBalance = round2(totalSales - totalDeductions);

  // 4. Shortage / Excess = Reconciliation Balance - Received Cash
  const receivedCash = round2(Math.max(0, safeNum(receivedCashInput)));
  const shortageExcess = round2(reconciliationBalance - receivedCash);
  const status = getDifferenceStatus(shortageExcess);
  const shortageAbs = round2(Math.abs(shortageExcess));

  return {
    msTotal,
    hsdTotal,
    twoTOil,
    lubricants,
    adBlue,
    totalSales,
    creditBills,
    alp,
    effectiveUpi,
    effectiveCard,
    phonePe,
    phonePeCalculator,
    pineLabsPos,
    ufill,
    bankEntry,
    expenses,
    totalDeductions,
    reconciliationBalance,
    receivedCash,
    shortageExcess,
    shortageAbs,
    status,
  };
}
