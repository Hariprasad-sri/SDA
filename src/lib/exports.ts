import * as XLSX from 'xlsx';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import type {
  AdBlueReportResponse,
  AlpReportResponse,
  BankEntry,
  BankSummary,
  BpclDensityRow,
  BpclDsrMonthHistoryRow,
  BpclDsrRow,
  BunkExpenseEntry,
  BunkSettings,
  CalculatedCreditBillEntry,
  CalculatedDailyWizard,
  CalculatedPhonePeSettlementCalc,
  CalculatedStaffSalaryEntry,
  CustomerOutstandingSummary,
  DailyAccountRecord,
  DailyAccountSummary,
  DailyWizardRecord,
  DigitalUFillEntry,
  EbBillEntry,
  LoadInvoiceEntry,
  MaintenanceExpenseSummary,
  MonthlyPineLabsPosSummaryRow,
  MonthlyReportSummary,
  MonthlyUFillSummaryRow,
  PineLabsPosEntry,
  TransportLedgerResponse,
  TransportPaymentRecord,
  TransportSummaryRow,
  YolaLedgerResponse,
} from '@shared/types';
import { EXPENSE_CATEGORIES } from '@shared/types';
import type { AutoDailyReconciliationResult } from '@shared/calculations';
import { formatDateDDMMYYYY, formatDateDisplay, formatNum } from './format';

function rs(val: number): string {
  return `Rs. ${formatNum(val, 2)}`;
}

export function exportDailyClosingExcel(
  record: DailyAccountRecord,
  summary: DailyAccountSummary,
  settings: BunkSettings,
  autoRecon?: AutoDailyReconciliationResult
): void {
  const wb = XLSX.utils.book_new();
  const receivedCash = autoRecon ? autoRecon.receivedCash : record.cashSales;
  const reconBalance = autoRecon ? autoRecon.reconciliationBalance : summary.totalSales;
  const reconDiff = Number((receivedCash - reconBalance).toFixed(2));
  const reconDiffStatus =
    Math.abs(reconDiff) < 0.01 ? 'Matched' : reconDiff < 0 ? 'Shortage' : 'Excess';

  // Sheet 1: Daily Closing Summary
  const summaryRows = [
    [settings.bunkName.toUpperCase(), settings.subtitle],
    ['Date', formatDateDDMMYYYY(record.date), 'Status', record.isClosed ? 'CLOSED' : 'OPEN'],
    [],
    ['SALES SUMMARY', 'Litres / Qty', 'Amount (INR)'],
    ['Total MS (Petrol) Sales', summary.totalMsLitres, summary.totalMsSales],
    ['Total HSD (Diesel) Sales', summary.totalHsdLitres, summary.totalHsdSales],
    ['Total Fuel Sales', summary.totalFuelLitres, summary.totalFuelSales],
    ['2T Oil Sales', summary.twoTQtySold, summary.twoTOilSales],
    ['Lubricants Sales', summary.totalLubricantQty, summary.totalLubricantsSales],
    ['ALP Sales', summary.totalAlpQuantity, summary.totalAlpSales],
    ['AdBlue Sales', summary.totalAdBlueQty, summary.totalAdBlueSales],
    ['Credit Bill Sales (Memo - No Double Count)', summary.creditBills.length, summary.totalCreditBillsSales],
    ['TOTAL SALES INCLUDING CREDIT', '', summary.totalSales],
    [],
    ['DEDUCTIONS & RECONCILIATION', 'Notes', 'Amount (INR)'],
    ['Daily Expenses', `Cash: ${summary.cashExpenses}`, summary.totalExpenses],
    ['ALP Amount', '', autoRecon ? autoRecon.alp : summary.totalAlpSales],
    ['UFill Amount', '', autoRecon ? autoRecon.ufill : summary.totalUfill],
    ['PhonePe Calculator', '', autoRecon ? autoRecon.phonePeCalculator : 0],
    ['Pine Labs POS', '', autoRecon ? autoRecon.pineLabsPos : 0],
    ['Bank Entry', '', autoRecon ? autoRecon.bankEntry : 0],
    ['Pending Credit', '', summary.totalPendingCreditToday],
    ['Reconciliation Balance', '', reconBalance],
    ['Received Cash', '', receivedCash],
    ['Shortage / Excess (Received Cash - Reconciliation Balance)', reconDiffStatus, reconDiff],
    [],
    ['Closing Remarks', record.closingRemarks || '-'],
  ];
  const wsSummary = XLSX.utils.aoa_to_sheet(summaryRows);
  wsSummary['!cols'] = [{ wch: 46 }, { wch: 24 }, { wch: 20 }];
  XLSX.utils.book_append_sheet(wb, wsSummary, 'Daily Closing');

  // Sheet 2: Fuel Nozzles
  const fuelRows = [
    ['Nozzle', 'Fuel Type', 'Opening Meter', 'Closing Meter', 'Litres Sold', 'Price / L (INR)', 'Sales Amount (INR)'],
    ...summary.msNozzles.map((n) => [
      n.nozzleCode,
      'MS (Petrol)',
      n.openingMeter,
      n.closingMeter,
      n.litresSold,
      n.pricePerLitre,
      n.salesAmount,
    ]),
    ['TOTAL MS', '', '', '', summary.totalMsLitres, '', summary.totalMsSales],
    [],
    ...summary.hsdNozzles.map((n) => [
      n.nozzleCode,
      'HSD (Diesel)',
      n.openingMeter,
      n.closingMeter,
      n.litresSold,
      n.pricePerLitre,
      n.salesAmount,
    ]),
    ['TOTAL HSD', '', '', '', summary.totalHsdLitres, '', summary.totalHsdSales],
  ];
  const wsFuel = XLSX.utils.aoa_to_sheet(fuelRows);
  wsFuel['!cols'] = [{ wch: 14 }, { wch: 14 }, { wch: 16 }, { wch: 16 }, { wch: 14 }, { wch: 16 }, { wch: 18 }];
  XLSX.utils.book_append_sheet(wb, wsFuel, 'Fuel Readings');

  // Sheet 3: Credit Bills & ALP & AdBlue
  const creditAlpRows = [
    ['CREDIT BILLS'],
    ['Bill No', 'Customer', 'Vehicle', 'Fuel', 'Qty', 'Rate', 'Total Bill', 'Received', 'Pending', 'Status', 'Remarks'],
    ...summary.creditBills.map((c) => [
      c.billNumber,
      c.customerName,
      c.vehicleNumber,
      c.fuelType,
      c.quantity,
      c.ratePerLitre,
      c.totalBillAmount,
      c.amountReceived,
      c.balancePending,
      c.status,
      c.remarks,
    ]),
    [],
    ['ALP ENTRIES'],
    ['Bill No', 'Customer', 'Vehicle', 'Fuel', 'Qty', 'Rate', 'Total ALP', 'Received', 'Pending', 'Mode', 'Remarks'],
    ...summary.alpEntries.map((a) => [
      a.billNumber,
      a.customerName,
      a.vehicleNumber,
      a.fuelType,
      a.quantity,
      a.ratePerLitre,
      a.totalBillAmount,
      a.amountReceived,
      a.balancePending,
      a.paymentMode,
      a.remarks,
    ]),
    [],
    ['ADBLUE SALES'],
    ['Opening', 'Received', 'Available', 'Closing', 'Qty Sold', 'Rate', 'Total Sales', 'Payment Mode', 'Remarks'],
    [
      summary.adBlue.openingStock,
      summary.adBlue.stockReceived,
      summary.adBlue.availableStock,
      summary.adBlue.closingStock,
      summary.adBlue.quantitySold,
      summary.adBlue.rate,
      summary.adBlue.totalSalesAmount,
      summary.adBlue.paymentMode,
      summary.adBlue.remarks,
    ],
  ];
  const wsCreditAlp = XLSX.utils.aoa_to_sheet(creditAlpRows);
  XLSX.utils.book_append_sheet(wb, wsCreditAlp, 'Credit ALP AdBlue');

  // Sheet 4: Expenses
  const expRows = [
    ['Date', 'Category', 'Description', 'Payment Mode', 'Amount (INR)', 'Remarks'],
    ...record.expenses.map((e) => [e.date, e.category, e.description, e.paymentMode, e.amount, e.remarks]),
    ['', '', 'TOTAL EXPENSES', '', summary.totalExpenses, ''],
  ];
  const wsExp = XLSX.utils.aoa_to_sheet(expRows);
  XLSX.utils.book_append_sheet(wb, wsExp, 'Expenses');

  XLSX.writeFile(wb, `Shridevi-Agency-Daily-Closing-${record.date}.xlsx`);
}

export function exportDailyClosingPDF(
  record: DailyAccountRecord,
  summary: DailyAccountSummary,
  settings: BunkSettings,
  autoRecon?: AutoDailyReconciliationResult
): void {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });

  doc.setFillColor(11, 25, 44);
  doc.rect(0, 0, 210, 28, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFontSize(16);
  doc.setFont('helvetica', 'bold');
  doc.text(settings.bunkName.toUpperCase(), 14, 12);
  doc.setFontSize(9);
  doc.setFont('helvetica', 'normal');
  doc.text(`${settings.subtitle}  |  ${settings.address}`, 14, 18);
  doc.text(`GST: ${settings.gstNumber}  |  Ph: ${settings.phone}`, 14, 23);

  doc.setFontSize(11);
  doc.setFont('helvetica', 'bold');
  doc.text('DAILY CLOSING REPORT', 196, 12, { align: 'right' });
  doc.setFontSize(9.5);
  doc.setFont('helvetica', 'normal');
  doc.text(`Date: ${formatDateDisplay(record.date)}`, 196, 18, { align: 'right' });
  doc.text(`Status: ${record.isClosed ? 'CLOSED' : 'OPEN'}`, 196, 23, { align: 'right' });

  doc.setTextColor(15, 23, 42);

  autoTable(doc, {
    startY: 32,
    head: [['Nozzle', 'Fuel', 'Opening', 'Closing', 'Litres Sold', 'Rate', 'Sales Amount']],
    body: [
      ...summary.msNozzles.map((n) => [
        n.nozzleCode,
        'MS',
        formatNum(n.openingMeter),
        formatNum(n.closingMeter),
        formatNum(n.litresSold),
        rs(n.pricePerLitre),
        rs(n.salesAmount),
      ]),
      ['MS Total', '', '', '', `${formatNum(summary.totalMsLitres)} L`, '', rs(summary.totalMsSales)],
      ...summary.hsdNozzles.map((n) => [
        n.nozzleCode,
        'HSD',
        formatNum(n.openingMeter),
        formatNum(n.closingMeter),
        formatNum(n.litresSold),
        rs(n.pricePerLitre),
        rs(n.salesAmount),
      ]),
      ['HSD Total', '', '', '', `${formatNum(summary.totalHsdLitres)} L`, '', rs(summary.totalHsdSales)],
    ],
    theme: 'grid',
    headStyles: { fillColor: [15, 33, 56], fontSize: 8 },
    bodyStyles: { fontSize: 7.5 },
    columnStyles: { 2: { halign: 'right' }, 3: { halign: 'right' }, 4: { halign: 'right' }, 5: { halign: 'right' }, 6: { halign: 'right', fontStyle: 'bold' } },
  });

  const afterFuelY = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 5;

  const receivedCash = autoRecon ? autoRecon.receivedCash : record.cashSales;
  const reconBalance = autoRecon ? autoRecon.reconciliationBalance : summary.totalSales;
  const reconDiff = Number((receivedCash - reconBalance).toFixed(2));
  const reconDiffLabel =
    Math.abs(reconDiff) < 0.01
      ? 'SHORTAGE (MATCHED)'
      : reconDiff < 0
      ? 'SHORTAGE (Received Cash - Reconciliation Balance)'
      : 'EXCESS (Received Cash - Reconciliation Balance)';
  const reconDiffValue =
    Math.abs(reconDiff) < 0.01
      ? 'Rs. 0.00'
      : `${reconDiff > 0 ? '+' : '-'}${rs(Math.abs(reconDiff))}`;

  autoTable(doc, {
    startY: afterFuelY,
    head: [['Daily Accounts Closing Summary', 'Amount (INR)']],
    body: [
      ['Total MS (Petrol) Sales', rs(summary.totalMsSales)],
      ['Total HSD (Diesel) Sales', rs(summary.totalHsdSales)],
      ['Total 2T Oil + Lubricants Sales', rs(summary.totalOtherSales)],
      ['ALP Sales', `${rs(summary.totalAlpSales)} (${formatNum(summary.totalAlpQuantity)} L)`],
      ['AdBlue Sales', `${rs(summary.totalAdBlueSales)} (${formatNum(summary.totalAdBlueQty)} L)`],
      ['Credit Bill Sales (Memo - No Double Count)', rs(summary.totalCreditBillsSales)],
      ['TOTAL SALES INCLUDING CREDIT', rs(summary.totalSales)],
      ['Daily Expenses', rs(summary.totalExpenses)],
      ['ALP Amount', rs(autoRecon ? autoRecon.alp : summary.totalAlpSales)],
      ['UFill Amount', rs(autoRecon ? autoRecon.ufill : summary.totalUfill)],
      ['PhonePe Calculator', rs(autoRecon ? autoRecon.phonePeCalculator : 0)],
      ['Pine Labs POS', rs(autoRecon ? autoRecon.pineLabsPos : 0)],
      ['Bank Entry', rs(autoRecon ? autoRecon.bankEntry : 0)],
      ['Pending Credit', rs(summary.totalPendingCreditToday)],
      ['Received Cash', rs(receivedCash)],
      ['Reconciliation Balance', rs(reconBalance)],
      [reconDiffLabel, reconDiffValue],
    ],
    theme: 'striped',
    headStyles: { fillColor: [5, 150, 105], fontSize: 8.5 },
    bodyStyles: { fontSize: 7.8 },
    columnStyles: { 1: { halign: 'right', fontStyle: 'bold' } },
  });

  const afterSummaryY = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 5;
  doc.setFontSize(8.5);
  doc.setFont('helvetica', 'bold');
  doc.text('Closing Remarks:', 14, afterSummaryY);
  doc.setFont('helvetica', 'normal');
  doc.text(record.closingRemarks || 'No remarks recorded.', 14, afterSummaryY + 4.5, { maxWidth: 182 });

  const sigY = Math.min(284, afterSummaryY + 18);
  doc.setDrawColor(148, 163, 184);
  doc.line(14, sigY, 74, sigY);
  doc.line(136, sigY, 196, sigY);
  doc.setFontSize(8);
  doc.text('Bunk Manager Signature', 44, sigY + 4, { align: 'center' });
  doc.text('Proprietor / Auditor Signature', 166, sigY + 4, { align: 'center' });

  doc.save(`Shridevi-Agency-Daily-Closing-${record.date}.pdf`);
}

export function exportMonthlyReportExcel(
  report: MonthlyReportSummary,
  settings: BunkSettings
): void {
  const wb = XLSX.utils.book_new();

  const overview = [
    [settings.bunkName.toUpperCase(), 'MONTHLY ACCOUNTS REPORT'],
    ['Period', `${report.fromDate} to ${report.toDate}`, 'Days Recorded', report.daysRecorded],
    [],
    ['METRIC', 'VALUE'],
    ['Monthly MS Sales (INR)', report.totalMsSales],
    ['Monthly HSD Sales (INR)', report.totalHsdSales],
    ['Monthly 2T Oil Sales (INR)', report.totalTwoTSales],
    ['Monthly Lubricants Sales (INR)', report.totalLubricantsSales],
    ['Monthly ALP Sales (INR)', report.totalAlpSales],
    ['Monthly AdBlue Sales (INR)', report.totalAdBlueSales],
    ['Monthly Credit Bills Sales (INR)', report.totalCreditBillsSales],
    ['Monthly Credit Pending (INR)', report.totalCreditPending],
    ['MONTHLY TOTAL SALES (INR)', report.totalSales],
    ['Monthly Total Expenses (INR)', report.totalExpenses],
    ['Monthly Cash Collection (INR)', report.totalCashCollection],
    ['Monthly UPI Collection (INR)', report.totalUpiCollection],
    ['Monthly Card Collection (INR)', report.totalCardCollection],
    ['Monthly UFill (INR)', report.totalUfill],
    ['MONTHLY ACTUAL COLLECTION (INR)', report.totalCollection],
    ['Latest Pending Digital Settlement', report.latestTotalPending],
    ['Net Shortage / Excess (INR)', report.netDifference],
    [],
    ['EXPENSE CATEGORY BREAKDOWN', 'AMOUNT (INR)'],
    ...EXPENSE_CATEGORIES.map((cat) => [cat, report.expensesByCategory[cat] || 0]),
  ];
  const wsOverview = XLSX.utils.aoa_to_sheet(overview);
  XLSX.utils.book_append_sheet(wb, wsOverview, 'Monthly Summary');

  const ledgerRows = [
    [
      'Date',
      'MS Sales',
      'HSD Sales',
      '2T & Lubes',
      'ALP Sales',
      'AdBlue Sales',
      'Credit Bills',
      'Total Sales',
      'Expenses',
      'Cash',
      'UPI',
      'Card',
      'UFill',
      'Actual Coll.',
      'Pending Credit',
      'Difference',
      'Status',
    ],
    ...report.dailyRows.map((d) => [
      d.date,
      d.totalMsSales,
      d.totalHsdSales,
      d.totalOtherSales,
      d.totalAlpSales,
      d.totalAdBlueSales,
      d.totalCreditBillsSales,
      d.totalSales,
      d.totalExpenses,
      d.totalCashCollection,
      d.todayUpiSales,
      d.todayCardSales,
      d.totalUfill,
      d.totalCollection,
      d.totalPendingCreditToday,
      d.dailyDifference,
      d.differenceStatus,
    ]),
  ];
  const wsLedger = XLSX.utils.aoa_to_sheet(ledgerRows);
  XLSX.utils.book_append_sheet(wb, wsLedger, 'Daily Ledger');

  XLSX.writeFile(wb, `Shridevi-Agency-Monthly-Report-${report.fromDate}_to_${report.toDate}.xlsx`);
}

export function exportMonthlyReportPDF(
  report: MonthlyReportSummary,
  settings: BunkSettings
): void {
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });

  doc.setFillColor(11, 25, 44);
  doc.rect(0, 0, 297, 24, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFontSize(15);
  doc.setFont('helvetica', 'bold');
  doc.text(`${settings.bunkName.toUpperCase()} – MONTHLY ACCOUNTS REPORT`, 14, 11);
  doc.setFontSize(9);
  doc.setFont('helvetica', 'normal');
  doc.text(`Period: ${report.fromDate} to ${report.toDate}  |  Days: ${report.daysRecorded}`, 14, 18);

  autoTable(doc, {
    startY: 29,
    head: [['MS', 'HSD', '2T+Lubes', 'ALP', 'AdBlue', 'Credit Bills', 'Total Sales', 'Expenses', 'Actual Coll.', 'Pending Cr', 'Diff']],
    body: [[
      rs(report.totalMsSales),
      rs(report.totalHsdSales),
      rs(report.totalTwoTSales + report.totalLubricantsSales),
      rs(report.totalAlpSales),
      rs(report.totalAdBlueSales),
      rs(report.totalCreditBillsSales),
      rs(report.totalSales),
      rs(report.totalExpenses),
      rs(report.totalCollection),
      rs(report.totalCreditPending),
      `${rs(report.netDifference)} (${report.differenceStatus})`,
    ]],
    theme: 'grid',
    headStyles: { fillColor: [5, 150, 105], fontSize: 7.5 },
    bodyStyles: { fontSize: 7.2, fontStyle: 'bold' },
  });

  const y2 = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 6;
  autoTable(doc, {
    startY: y2,
    head: [['Date', 'MS', 'HSD', 'ALP', 'AdBlue', 'Credit', 'Total Sales', 'Expenses', 'Cash', 'UPI', 'Card', 'Actual Coll.', 'Diff']],
    body: report.dailyRows.map((d) => [
      d.date,
      formatNum(d.totalMsSales),
      formatNum(d.totalHsdSales),
      formatNum(d.totalAlpSales),
      formatNum(d.totalAdBlueSales),
      formatNum(d.totalCreditBillsSales),
      formatNum(d.totalSales),
      formatNum(d.totalExpenses),
      formatNum(d.totalCashCollection),
      formatNum(d.todayUpiSales),
      formatNum(d.todayCardSales),
      formatNum(d.totalCollection),
      `${formatNum(d.dailyDifference)} (${d.differenceStatus[0]})`,
    ]),
    theme: 'striped',
    headStyles: { fillColor: [15, 33, 56], fontSize: 7.2 },
    bodyStyles: { fontSize: 7 },
  });

  doc.save(`Shridevi-Agency-Monthly-Report-${report.fromDate}_to_${report.toDate}.pdf`);
}

// ---------- NEW: Credit Bill & Customer Outstanding Exports ----------
export function exportCreditBillsExcel(
  bills: CalculatedCreditBillEntry[],
  customers: CustomerOutstandingSummary[],
  periodLabel: string,
  settings: BunkSettings
): void {
  const wb = XLSX.utils.book_new();
  const billRows = [
    [settings.bunkName.toUpperCase(), `CREDIT BILL REPORT (${periodLabel})`],
    [],
    ['Date', 'Bill No', 'Customer / Company', 'Vehicle No', 'Fuel Type', 'Qty', 'Rate', 'Total Bill', 'Received', 'Balance Pending', 'Status', 'Remarks'],
    ...bills.map((b) => [
      b.date,
      b.billNumber,
      b.customerName,
      b.vehicleNumber,
      b.fuelType,
      b.quantity,
      b.ratePerLitre,
      b.totalBillAmount,
      b.amountReceived,
      b.balancePending,
      b.status,
      b.remarks,
    ]),
  ];
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(billRows), 'Credit Bills');

  const custRows = [
    [settings.bunkName.toUpperCase(), `CUSTOMER-WISE OUTSTANDING (${periodLabel})`],
    [],
    ['Customer / Company', 'Total Bills', 'Total Billed', 'Total Received', 'Balance Pending', 'Unpaid', 'Partial', 'Paid', 'Last Bill Date'],
    ...customers.map((c) => [
      c.customerName,
      c.billCount,
      c.totalBilled,
      c.totalReceived,
      c.balancePending,
      c.unpaidCount,
      c.partialCount,
      c.paidCount,
      c.lastBillDate,
    ]),
  ];
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(custRows), 'Customer Outstanding');

  XLSX.writeFile(wb, `Shridevi-Agency-Credit-Report-${periodLabel.replace(/\s+/g, '_')}.xlsx`);
}

export function exportCreditBillsPDF(
  bills: CalculatedCreditBillEntry[],
  customers: CustomerOutstandingSummary[],
  mode: 'bills' | 'customers',
  periodLabel: string,
  settings: BunkSettings
): void {
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  doc.setFillColor(11, 25, 44);
  doc.rect(0, 0, 297, 22, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFontSize(14);
  doc.setFont('helvetica', 'bold');
  doc.text(
    `${settings.bunkName.toUpperCase()} – ${mode === 'bills' ? 'CREDIT BILL REPORT' : 'CUSTOMER-WISE OUTSTANDING REPORT'}`,
    14,
    10
  );
  doc.setFontSize(9);
  doc.setFont('helvetica', 'normal');
  doc.text(`Period: ${periodLabel}`, 14, 17);

  if (mode === 'bills') {
    autoTable(doc, {
      startY: 27,
      head: [['Date', 'Bill No', 'Customer', 'Vehicle', 'Fuel', 'Qty', 'Rate', 'Total Bill', 'Received', 'Pending', 'Status']],
      body: bills.map((b) => [
        b.date,
        b.billNumber || '-',
        b.customerName,
        b.vehicleNumber || '-',
        b.fuelType,
        formatNum(b.quantity),
        formatNum(b.ratePerLitre),
        rs(b.totalBillAmount),
        rs(b.amountReceived),
        rs(b.balancePending),
        b.status,
      ]),
      theme: 'striped',
      headStyles: { fillColor: [15, 33, 56], fontSize: 7.5 },
      bodyStyles: { fontSize: 7.3 },
    });
  } else {
    autoTable(doc, {
      startY: 27,
      head: [['Customer / Company', 'Bills', 'Total Billed', 'Total Received', 'Balance Pending', 'Unpaid', 'Partial', 'Paid', 'Last Bill']],
      body: customers.map((c) => [
        c.customerName,
        String(c.billCount),
        rs(c.totalBilled),
        rs(c.totalReceived),
        rs(c.balancePending),
        String(c.unpaidCount),
        String(c.partialCount),
        String(c.paidCount),
        c.lastBillDate,
      ]),
      theme: 'striped',
      headStyles: { fillColor: [5, 150, 105], fontSize: 8 },
      bodyStyles: { fontSize: 8 },
    });
  }

  doc.save(`Shridevi-Agency-Credit-${mode}-${periodLabel.replace(/\s+/g, '_')}.pdf`);
}

// ---------- NEW: ALP & AdBlue Exports ----------
export function exportAlpReportExcel(report: AlpReportResponse, settings: BunkSettings): void {
  const wb = XLSX.utils.book_new();
  const entryRows = [
    [settings.bunkName.toUpperCase(), `ALP REPORT (${report.fromDate} to ${report.toDate})`],
    [],
    ['Date', 'Bill No', 'Customer / Company', 'Vehicle', 'Fuel', 'Qty (L)', 'Rate', 'Total ALP', 'Received', 'Pending', 'Payment Mode', 'Remarks'],
    ...report.entries.map((e) => [
      e.date,
      e.billNumber,
      e.customerName,
      e.vehicleNumber,
      e.fuelType,
      e.quantity,
      e.ratePerLitre,
      e.totalBillAmount,
      e.amountReceived,
      e.balancePending,
      e.paymentMode,
      e.remarks,
    ]),
  ];
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(entryRows), 'ALP Entries');

  const dailyRows = [
    ['Date', 'Entries', 'Total Quantity (L)', 'Total ALP Sales', 'Received', 'Pending'],
    ...report.dailyTotals.map((d) => [d.date, d.count, d.quantity, d.sales, d.received, d.pending]),
  ];
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(dailyRows), 'ALP Daily Totals');

  XLSX.writeFile(wb, `Shridevi-Agency-ALP-Report-${report.fromDate}_to_${report.toDate}.xlsx`);
}

export function exportAlpReportPDF(report: AlpReportResponse, settings: BunkSettings): void {
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  doc.setFillColor(11, 25, 44);
  doc.rect(0, 0, 297, 22, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFontSize(14);
  doc.setFont('helvetica', 'bold');
  doc.text(`${settings.bunkName.toUpperCase()} – ALP SALES REPORT`, 14, 10);
  doc.setFontSize(9);
  doc.setFont('helvetica', 'normal');
  doc.text(
    `Period: ${report.fromDate} to ${report.toDate}  |  Qty: ${formatNum(report.totalQuantity)} L  |  Total: ${rs(report.totalSales)}`,
    14,
    17
  );

  autoTable(doc, {
    startY: 27,
    head: [['Date', 'Bill No', 'Customer', 'Vehicle', 'Fuel', 'Qty (L)', 'Rate', 'Total ALP', 'Received', 'Pending', 'Mode']],
    body: report.entries.map((e) => [
      e.date,
      e.billNumber || '-',
      e.customerName,
      e.vehicleNumber || '-',
      e.fuelType,
      formatNum(e.quantity),
      formatNum(e.ratePerLitre),
      rs(e.totalBillAmount),
      rs(e.amountReceived),
      rs(e.balancePending),
      e.paymentMode,
    ]),
    theme: 'striped',
    headStyles: { fillColor: [15, 33, 56], fontSize: 7.5 },
    bodyStyles: { fontSize: 7.5 },
  });

  doc.save(`Shridevi-Agency-ALP-Report-${report.fromDate}_to_${report.toDate}.pdf`);
}

export function exportAdBlueReportExcel(
  report: AdBlueReportResponse,
  settings: BunkSettings
): void {
  const wb = XLSX.utils.book_new();
  const rows = [
    [settings.bunkName.toUpperCase(), `ADBLUE SALES & STOCK REPORT (${report.fromDate} to ${report.toDate})`],
    [],
    ['Date', 'Opening Stock (L)', 'Stock Received (L)', 'Available Stock (L)', 'Closing Stock (L)', 'Qty Sold (L)', 'Rate (INR)', 'Total Sales (INR)', 'Payment Mode', 'Low Stock', 'Remarks'],
    ...report.rows.map((r) => [
      r.date,
      r.openingStock,
      r.stockReceived,
      r.availableStock,
      r.closingStock,
      r.quantitySold,
      r.rate,
      r.totalSalesAmount,
      r.paymentMode,
      r.isLowStock ? 'LOW' : 'OK',
      r.remarks,
    ]),
  ];
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(rows), 'AdBlue Report');
  XLSX.writeFile(wb, `Shridevi-Agency-AdBlue-Report-${report.fromDate}_to_${report.toDate}.xlsx`);
}

export function exportAdBlueReportPDF(
  report: AdBlueReportResponse,
  settings: BunkSettings
): void {
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  doc.setFillColor(11, 25, 44);
  doc.rect(0, 0, 297, 22, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFontSize(14);
  doc.setFont('helvetica', 'bold');
  doc.text(`${settings.bunkName.toUpperCase()} – ADBLUE SALES & STOCK REPORT`, 14, 10);
  doc.setFontSize(9);
  doc.setFont('helvetica', 'normal');
  doc.text(
    `Period: ${report.fromDate} to ${report.toDate}  |  Qty Sold: ${formatNum(report.totalQuantitySold)} L  |  Sales: ${rs(report.totalSales)}`,
    14,
    17
  );

  autoTable(doc, {
    startY: 27,
    head: [['Date', 'Opening (L)', 'Received (L)', 'Available (L)', 'Closing (L)', 'Qty Sold (L)', 'Rate', 'Total Sales', 'Mode', 'Status']],
    body: report.rows.map((r) => [
      r.date,
      formatNum(r.openingStock),
      formatNum(r.stockReceived),
      formatNum(r.availableStock),
      formatNum(r.closingStock),
      formatNum(r.quantitySold),
      rs(r.rate),
      rs(r.totalSalesAmount),
      r.paymentMode,
      r.isLowStock ? 'LOW STOCK' : 'OK',
    ]),
    theme: 'striped',
    headStyles: { fillColor: [12, 74, 110], fontSize: 7.8 },
    bodyStyles: { fontSize: 7.8 },
  });

  doc.save(`Shridevi-Agency-AdBlue-Report-${report.fromDate}_to_${report.toDate}.pdf`);
}

// ---------- NEW: PhonePe Settlement Calculator Export ----------
export function exportPhonePeCalcExcel(
  current: CalculatedPhonePeSettlementCalc,
  history: CalculatedPhonePeSettlementCalc[],
  settings: BunkSettings
): void {
  const wb = XLSX.utils.book_new();

  const currentSheet = [
    [settings.bunkName.toUpperCase(), 'PHONEPE SETTLEMENT CALCULATOR'],
    ['Date', current.date],
    [],
    ['ITEM', 'AMOUNT (INR)'],
    ['PHONEPE SETTLEMENT', current.phonePeSettlement],
    ['PUMP 1 (YESTERDAY)', current.upiYesterday],
    ['PUMP 2 (YESTERDAY)', current.cardYesterday],
    ['BALANCE (Settlement - Pump 1 - Pump 2)', current.balance],
    ['PUMP 1 (TODAY)', current.upiToday],
    ['PUMP 2 (TODAY)', current.cardToday],
    ['TOTAL BALANCE (Balance + Pump 1 + Pump 2)', current.totalBalance],
    [],
    ['Remarks', current.remarks || '-'],
  ];
  const wsCurrent = XLSX.utils.aoa_to_sheet(currentSheet);
  wsCurrent['!cols'] = [{ wch: 48 }, { wch: 22 }];
  XLSX.utils.book_append_sheet(wb, wsCurrent, 'Settlement Statement');

  if (history.length > 0) {
    const historySheet = [
      [
        'Date',
        'PhonePe Settlement',
        'Pump 1 (Yesterday)',
        'Pump 2 (Yesterday)',
        'Balance',
        'Pump 1 (Today)',
        'Pump 2 (Today)',
        'Total Balance',
        'Remarks',
      ],
      ...history.map((r) => [
        r.date,
        r.phonePeSettlement,
        r.upiYesterday,
        r.cardYesterday,
        r.balance,
        r.upiToday,
        r.cardToday,
        r.totalBalance,
        r.remarks,
      ]),
    ];
    const wsHist = XLSX.utils.aoa_to_sheet(historySheet);
    wsHist['!cols'] = [
      { wch: 13 },
      { wch: 18 },
      { wch: 15 },
      { wch: 15 },
      { wch: 15 },
      { wch: 15 },
      { wch: 15 },
      { wch: 16 },
      { wch: 28 },
    ];
    XLSX.utils.book_append_sheet(wb, wsHist, 'Date-wise History');
  }

  XLSX.writeFile(wb, `Shridevi-Agency-PhonePe-Settlement-${current.date}.xlsx`);
}

// ---------- NEW: Bank Entry Excel & PDF Exports ----------
export function exportBankEntriesExcel(
  entries: BankEntry[],
  summary: BankSummary,
  periodLabel: string,
  settings: BunkSettings
): void {
  const wb = XLSX.utils.book_new();
  const rows = [
    [settings.bunkName.toUpperCase(), `BANK ENTRY REGISTER (${periodLabel})`],
    [],
    ['SUMMARY', 'AMOUNT (INR)'],
    ['Total Bank Deposits', summary.totalDeposit],
    ['Total Bank Withdrawals', summary.totalWithdrawal],
    ['Total Bank Transfers', summary.totalTransfer],
    ['Net Bank Movement (Deposit - Withdrawal)', summary.netMovement],
    [],
    ['Date', 'Bank Name', 'Entry Type', 'Amount (INR)', 'Reference / UTR No.', 'Remarks'],
    ...entries.map((e) => [
      e.date,
      e.bankName,
      e.entryType,
      e.amount,
      e.referenceNumber,
      e.remarks,
    ]),
  ];
  const ws = XLSX.utils.aoa_to_sheet(rows);
  ws['!cols'] = [{ wch: 13 }, { wch: 24 }, { wch: 14 }, { wch: 16 }, { wch: 24 }, { wch: 30 }];
  XLSX.utils.book_append_sheet(wb, ws, 'Bank Entries');
  XLSX.writeFile(wb, `Shridevi-Agency-Bank-Entries-${periodLabel.replace(/\s+/g, '_')}.xlsx`);
}

export function exportBankEntriesPDF(
  entries: BankEntry[],
  summary: BankSummary,
  periodLabel: string,
  settings: BunkSettings
): void {
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  doc.setFillColor(11, 25, 44);
  doc.rect(0, 0, 297, 22, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFontSize(14);
  doc.setFont('helvetica', 'bold');
  doc.text(`${settings.bunkName.toUpperCase()} – BANK ENTRY STATEMENT`, 14, 10);
  doc.setFontSize(9);
  doc.setFont('helvetica', 'normal');
  doc.text(
    `Period: ${periodLabel}  |  Deposits: ${rs(summary.totalDeposit)}  |  Withdrawals: ${rs(summary.totalWithdrawal)}  |  Net Movement: ${rs(summary.netMovement)}`,
    14,
    17
  );

  autoTable(doc, {
    startY: 27,
    head: [['Date', 'Bank Name', 'Entry Type', 'Amount (INR)', 'Reference / UTR No.', 'Remarks']],
    body: entries.map((e) => [
      e.date,
      e.bankName,
      e.entryType,
      rs(e.amount),
      e.referenceNumber || '-',
      e.remarks || '-',
    ]),
    theme: 'striped',
    headStyles: { fillColor: [15, 33, 56], fontSize: 8.5 },
    bodyStyles: { fontSize: 8 },
    columnStyles: { 3: { halign: 'right', fontStyle: 'bold' } },
  });

  doc.save(`Shridevi-Agency-Bank-Entries-${periodLabel.replace(/\s+/g, '_')}.pdf`);
}

// ---------- NEW: Digital UFill Excel & PDF Exports ----------
export function exportDigitalUFillExcel(
  entries: DigitalUFillEntry[],
  totalAmount: number,
  monthlySummary: MonthlyUFillSummaryRow[],
  periodLabel: string,
  settings: BunkSettings
): void {
  const wb = XLSX.utils.book_new();
  const rows = [
    [settings.bunkName.toUpperCase(), `UFILL ENTRY REGISTER (${periodLabel})`],
    ['Total UFill Amount (INR)', totalAmount, 'Entries', entries.length],
    [],
    ['Date', 'UFill Amount (INR)', 'Payment Type / Mode', 'Reference Number', 'Remarks'],
    ...entries.map((e) => [e.date, e.amount, e.paymentMode, e.referenceNumber, e.remarks]),
  ];
  const ws = XLSX.utils.aoa_to_sheet(rows);
  ws['!cols'] = [{ wch: 14 }, { wch: 18 }, { wch: 20 }, { wch: 24 }, { wch: 32 }];
  XLSX.utils.book_append_sheet(wb, ws, 'UFill Entries');

  const monthRows = [
    ['Month', 'Entry Count', 'Total UFill Amount (INR)'],
    ...monthlySummary.map((m) => [m.month, m.count, m.totalAmount]),
  ];
  const wsMonth = XLSX.utils.aoa_to_sheet(monthRows);
  wsMonth['!cols'] = [{ wch: 14 }, { wch: 14 }, { wch: 22 }];
  XLSX.utils.book_append_sheet(wb, wsMonth, 'Monthly UFill Summary');

  XLSX.writeFile(wb, `Shridevi-Agency-UFill-Entries-${periodLabel.replace(/\s+/g, '_')}.xlsx`);
}

export function exportDigitalUFillPDF(
  entries: DigitalUFillEntry[],
  totalAmount: number,
  periodLabel: string,
  settings: BunkSettings
): void {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  doc.setFillColor(11, 25, 44);
  doc.rect(0, 0, 210, 22, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFontSize(14);
  doc.setFont('helvetica', 'bold');
  doc.text(`${settings.bunkName.toUpperCase()} – UFILL ENTRY REPORT`, 14, 10);
  doc.setFontSize(9);
  doc.setFont('helvetica', 'normal');
  doc.text(`Period: ${periodLabel}  |  Total UFill Amount: ${rs(totalAmount)}`, 14, 17);

  autoTable(doc, {
    startY: 27,
    head: [['Date', 'Amount (INR)', 'Payment Mode', 'Reference No.', 'Remarks']],
    body: entries.map((e) => [
      e.date,
      rs(e.amount),
      e.paymentMode,
      e.referenceNumber || '-',
      e.remarks || '-',
    ]),
    theme: 'striped',
    headStyles: { fillColor: [5, 150, 105], fontSize: 8.5 },
    bodyStyles: { fontSize: 8 },
    columnStyles: { 1: { halign: 'right', fontStyle: 'bold' } },
  });

  doc.save(`Shridevi-Agency-UFill-Entries-${periodLabel.replace(/\s+/g, '_')}.pdf`);
}

// ---------- NEW: Independent Pine Labs POS Entry Excel & PDF Reports ----------
export function exportPineLabsPosExcel(
  entries: PineLabsPosEntry[],
  totalAmount: number,
  monthlySummary: MonthlyPineLabsPosSummaryRow[],
  periodLabel: string,
  settings: BunkSettings,
  reportTitle = 'PINE LABS POS ENTRY REPORT'
): void {
  const wb = XLSX.utils.book_new();
  const rows = [
    [settings.bunkName.toUpperCase(), `${reportTitle} (${periodLabel})`],
    ['Total POS Amount (INR)', totalAmount, 'Total Transactions', entries.length],
    [],
    [
      'Date',
      'POS Amount (INR)',
      'Payment Mode',
      'Transaction ID (RRN)',
      'Settlement Reference',
      'Remarks',
    ],
    ...entries.map((e) => [
      e.date,
      e.amount,
      e.paymentMode,
      e.transactionRef,
      e.settlementRef,
      e.remarks,
    ]),
    [],
    ['TOTAL', totalAmount, '', `${entries.length} transaction(s)`, '', ''],
  ];
  const ws = XLSX.utils.aoa_to_sheet(rows);
  ws['!cols'] = [{ wch: 13 }, { wch: 18 }, { wch: 15 }, { wch: 24 }, { wch: 24 }, { wch: 30 }];
  XLSX.utils.book_append_sheet(wb, ws, 'Pine Labs POS');

  const monthRows = [
    ['Month', 'Transactions', 'Total POS Amount (INR)'],
    ...monthlySummary.map((m) => [m.month, m.count, m.totalAmount]),
  ];
  const wsMonth = XLSX.utils.aoa_to_sheet(monthRows);
  wsMonth['!cols'] = [{ wch: 14 }, { wch: 15 }, { wch: 22 }];
  XLSX.utils.book_append_sheet(wb, wsMonth, 'Monthly POS Summary');

  XLSX.writeFile(wb, `Shridevi-Agency-Pine-Labs-POS-${periodLabel.replace(/\s+/g, '_')}.xlsx`);
}

export function exportPineLabsPosPDF(
  entries: PineLabsPosEntry[],
  totalAmount: number,
  periodLabel: string,
  settings: BunkSettings,
  reportTitle = 'PINE LABS POS REPORT'
): void {
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  doc.setFillColor(11, 25, 44);
  doc.rect(0, 0, 297, 23, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFontSize(14);
  doc.setFont('helvetica', 'bold');
  doc.text(`${settings.bunkName.toUpperCase()} – ${reportTitle}`, 14, 10);
  doc.setFontSize(9);
  doc.setFont('helvetica', 'normal');
  doc.text(
    `Period: ${periodLabel}  |  Total POS Amount: ${rs(totalAmount)}  |  Transactions: ${entries.length}`,
    14,
    18
  );

  autoTable(doc, {
    startY: 28,
    head: [
      ['Date', 'POS Amount (INR)', 'Payment Mode', 'Transaction ID (RRN)', 'Settlement Ref', 'Remarks'],
    ],
    body: [
      ...entries.map((e) => [
        formatDateDisplay(e.date),
        rs(e.amount),
        e.paymentMode,
        e.transactionRef || '-',
        e.settlementRef || '-',
        e.remarks || '-',
      ]),
      ['TOTAL', rs(totalAmount), '', `${entries.length} transaction(s)`, '', ''],
    ],
    theme: 'striped',
    headStyles: { fillColor: [5, 150, 105], fontSize: 8.5 },
    bodyStyles: { fontSize: 8 },
    columnStyles: { 1: { halign: 'right', fontStyle: 'bold' } },
  });

  doc.save(`Shridevi-Agency-Pine-Labs-POS-${periodLabel.replace(/\s+/g, '_')}.pdf`);
}

// ---------- NEW: Bunk Expenses, Staff Salary & EB Bill Excel/PDF Exports ----------
export function exportBunkExpensesExcel(
  entries: BunkExpenseEntry[],
  periodLabel: string,
  settings: BunkSettings
): void {
  const total = entries.reduce((s, e) => s + e.amount, 0);
  const wb = XLSX.utils.book_new();
  const rows = [
    [settings.bunkName.toUpperCase(), `BUNK EXPENSES REPORT (${periodLabel})`],
    ['Total Bunk Expenses (INR)', total, 'Entries', entries.length],
    [],
    ['Date', 'Category', 'Description', 'Vendor / Person', 'Amount (INR)', 'Payment Mode', 'Reference No.', 'Remarks'],
    ...entries.map((e) => [
      e.date,
      e.category,
      e.description,
      e.vendorName,
      e.amount,
      e.paymentMode,
      e.referenceNumber,
      e.remarks,
    ]),
  ];
  const ws = XLSX.utils.aoa_to_sheet(rows);
  ws['!cols'] = [{ wch: 13 }, { wch: 20 }, { wch: 28 }, { wch: 20 }, { wch: 16 }, { wch: 14 }, { wch: 18 }, { wch: 26 }];
  XLSX.utils.book_append_sheet(wb, ws, 'Bunk Expenses');
  XLSX.writeFile(wb, `Shridevi-Agency-Bunk-Expenses-${periodLabel.replace(/\s+/g, '_')}.xlsx`);
}

export function exportBunkExpensesPDF(
  entries: BunkExpenseEntry[],
  periodLabel: string,
  settings: BunkSettings
): void {
  const total = entries.reduce((s, e) => s + e.amount, 0);
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  doc.setFillColor(11, 25, 44);
  doc.rect(0, 0, 297, 22, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFontSize(14);
  doc.setFont('helvetica', 'bold');
  doc.text(`${settings.bunkName.toUpperCase()} – BUNK EXPENSES REPORT`, 14, 10);
  doc.setFontSize(9);
  doc.setFont('helvetica', 'normal');
  doc.text(`Period: ${periodLabel}  |  Total: ${rs(total)}  |  Entries: ${entries.length}`, 14, 17);

  autoTable(doc, {
    startY: 27,
    head: [['Date', 'Category', 'Description', 'Vendor / Person', 'Mode', 'Ref No.', 'Amount (INR)']],
    body: entries.map((e) => [
      e.date,
      e.category,
      e.description,
      e.vendorName || '-',
      e.paymentMode,
      e.referenceNumber || '-',
      rs(e.amount),
    ]),
    theme: 'striped',
    headStyles: { fillColor: [15, 33, 56], fontSize: 8.5 },
    bodyStyles: { fontSize: 8 },
    columnStyles: { 6: { halign: 'right', fontStyle: 'bold' } },
  });
  doc.save(`Shridevi-Agency-Bunk-Expenses-${periodLabel.replace(/\s+/g, '_')}.pdf`);
}

export function exportStaffSalaryExcel(
  entries: CalculatedStaffSalaryEntry[],
  periodLabel: string,
  settings: BunkSettings
): void {
  const wb = XLSX.utils.book_new();
  const rows = [
    [settings.bunkName.toUpperCase(), `STAFF SALARY REGISTER (${periodLabel})`],
    [],
    ['Date', 'Staff Name', 'Salary Month', 'Total Salary', 'Advance Paid', 'Paid Today', 'Balance Salary', 'Mode', 'Remarks'],
    ...entries.map((e) => [
      e.date,
      e.staffName,
      e.salaryMonth,
      e.totalSalary,
      e.advancePaid,
      e.amountPaidToday,
      e.balanceSalary,
      e.paymentMode,
      e.remarks,
    ]),
  ];
  const ws = XLSX.utils.aoa_to_sheet(rows);
  ws['!cols'] = [{ wch: 13 }, { wch: 22 }, { wch: 13 }, { wch: 15 }, { wch: 15 }, { wch: 15 }, { wch: 16 }, { wch: 12 }, { wch: 24 }];
  XLSX.utils.book_append_sheet(wb, ws, 'Staff Salary');
  XLSX.writeFile(wb, `Shridevi-Agency-Staff-Salary-${periodLabel.replace(/\s+/g, '_')}.xlsx`);
}

export function exportStaffSalaryPDF(
  entries: CalculatedStaffSalaryEntry[],
  periodLabel: string,
  settings: BunkSettings
): void {
  const totalPaid = entries.reduce((s, e) => s + e.amountPaidToday, 0);
  const totalBal = entries.reduce((s, e) => s + e.balanceSalary, 0);
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  doc.setFillColor(11, 25, 44);
  doc.rect(0, 0, 297, 22, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFontSize(14);
  doc.setFont('helvetica', 'bold');
  doc.text(`${settings.bunkName.toUpperCase()} – STAFF SALARY REPORT`, 14, 10);
  doc.setFontSize(9);
  doc.setFont('helvetica', 'normal');
  doc.text(`Period: ${periodLabel}  |  Paid: ${rs(totalPaid)}  |  Pending Balance: ${rs(totalBal)}`, 14, 17);

  autoTable(doc, {
    startY: 27,
    head: [['Date', 'Staff Name', 'Month', 'Total Salary', 'Advance', 'Paid Today', 'Balance', 'Mode', 'Remarks']],
    body: entries.map((e) => [
      e.date,
      e.staffName,
      e.salaryMonth,
      rs(e.totalSalary),
      rs(e.advancePaid),
      rs(e.amountPaidToday),
      rs(e.balanceSalary),
      e.paymentMode,
      e.remarks || '-',
    ]),
    theme: 'striped',
    headStyles: { fillColor: [5, 150, 105], fontSize: 8 },
    bodyStyles: { fontSize: 7.8 },
  });
  doc.save(`Shridevi-Agency-Staff-Salary-${periodLabel.replace(/\s+/g, '_')}.pdf`);
}

export function exportEbBillsExcel(
  entries: EbBillEntry[],
  periodLabel: string,
  settings: BunkSettings
): void {
  const wb = XLSX.utils.book_new();
  const rows = [
    [settings.bunkName.toUpperCase(), `EB BILL REPORT (${periodLabel})`],
    [],
    ['Entry Date', 'Billing Month', 'Consumer No.', 'Bill Amount (INR)', 'Due Date', 'Paid Date', 'Mode', 'Transaction Ref', 'Status', 'Remarks'],
    ...entries.map((e) => [
      e.date,
      e.billingMonth,
      e.consumerNumber,
      e.billAmount,
      e.dueDate,
      e.paidDate,
      e.paymentMode,
      e.transactionRef,
      e.status,
      e.remarks,
    ]),
  ];
  const ws = XLSX.utils.aoa_to_sheet(rows);
  ws['!cols'] = [{ wch: 13 }, { wch: 14 }, { wch: 18 }, { wch: 16 }, { wch: 13 }, { wch: 13 }, { wch: 12 }, { wch: 20 }, { wch: 12 }, { wch: 24 }];
  XLSX.utils.book_append_sheet(wb, ws, 'EB Bills');
  XLSX.writeFile(wb, `Shridevi-Agency-EB-Bills-${periodLabel.replace(/\s+/g, '_')}.xlsx`);
}

export function exportEbBillsPDF(
  entries: EbBillEntry[],
  periodLabel: string,
  settings: BunkSettings
): void {
  const total = entries.reduce((s, e) => s + e.billAmount, 0);
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  doc.setFillColor(11, 25, 44);
  doc.rect(0, 0, 297, 22, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFontSize(14);
  doc.setFont('helvetica', 'bold');
  doc.text(`${settings.bunkName.toUpperCase()} – ELECTRICITY (EB BILL) REPORT`, 14, 10);
  doc.setFontSize(9);
  doc.setFont('helvetica', 'normal');
  doc.text(`Period: ${periodLabel}  |  Total Billed: ${rs(total)}  |  Records: ${entries.length}`, 14, 17);

  autoTable(doc, {
    startY: 27,
    head: [['Date', 'Month', 'Consumer No.', 'Bill Amount', 'Due Date', 'Paid Date', 'Mode', 'Ref', 'Status']],
    body: entries.map((e) => [
      e.date,
      e.billingMonth,
      e.consumerNumber || '-',
      rs(e.billAmount),
      e.dueDate || '-',
      e.paidDate || '-',
      e.paymentMode,
      e.transactionRef || '-',
      e.status,
    ]),
    theme: 'striped',
    headStyles: { fillColor: [15, 33, 56], fontSize: 8 },
    bodyStyles: { fontSize: 8 },
  });
  doc.save(`Shridevi-Agency-EB-Bills-${periodLabel.replace(/\s+/g, '_')}.pdf`);
}

// ---------- NEW: Load Invoices Excel & PDF Exports ----------
export function exportLoadInvoicesExcel(
  entries: LoadInvoiceEntry[],
  periodLabel: string,
  settings: BunkSettings
): void {
  const totalAmt = entries.reduce((s, e) => s + e.invoiceAmount, 0);
  const totalQty = entries.reduce((s, e) => s + e.quantityLitres, 0);
  const wb = XLSX.utils.book_new();
  const rows = [
    [settings.bunkName.toUpperCase(), `FUEL LOAD INVOICES REGISTER (${periodLabel})`],
    ['Total Invoices', entries.length, 'Total Litres', totalQty, 'Total Amount (INR)', totalAmt],
    [],
    ['Invoice Date', 'Invoice No.', 'Supplier / Company', 'Fuel Type', 'Quantity (L)', 'Amount (INR)', 'Vehicle / Tanker No.', 'File Name', 'Remarks'],
    ...entries.map((e) => [
      e.invoiceDate,
      e.invoiceNumber,
      e.supplierName,
      e.fuelType,
      e.quantityLitres,
      e.invoiceAmount,
      e.vehicleNumber,
      e.fileName || 'No File',
      e.remarks,
    ]),
  ];
  const ws = XLSX.utils.aoa_to_sheet(rows);
  ws['!cols'] = [{ wch: 13 }, { wch: 18 }, { wch: 24 }, { wch: 11 }, { wch: 14 }, { wch: 16 }, { wch: 18 }, { wch: 24 }, { wch: 24 }];
  XLSX.utils.book_append_sheet(wb, ws, 'Load Invoices');
  XLSX.writeFile(wb, `Shridevi-Agency-Load-Invoices-${periodLabel.replace(/\s+/g, '_')}.xlsx`);
}

export function exportLoadInvoicesPDF(
  entries: LoadInvoiceEntry[],
  periodLabel: string,
  settings: BunkSettings
): void {
  const totalAmt = entries.reduce((s, e) => s + e.invoiceAmount, 0);
  const totalQty = entries.reduce((s, e) => s + e.quantityLitres, 0);
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  doc.setFillColor(11, 25, 44);
  doc.rect(0, 0, 297, 22, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFontSize(14);
  doc.setFont('helvetica', 'bold');
  doc.text(`${settings.bunkName.toUpperCase()} – FUEL LOAD INVOICES REPORT`, 14, 10);
  doc.setFontSize(9);
  doc.setFont('helvetica', 'normal');
  doc.text(
    `Period: ${periodLabel}  |  Invoices: ${entries.length}  |  Total Qty: ${formatNum(totalQty)} L  |  Total Amount: ${rs(totalAmt)}`,
    14,
    17
  );

  autoTable(doc, {
    startY: 27,
    head: [['Date', 'Invoice No.', 'Supplier / Company', 'Fuel', 'Quantity (L)', 'Amount (INR)', 'Vehicle No.', 'File', 'Remarks']],
    body: entries.map((e) => [
      e.invoiceDate,
      e.invoiceNumber,
      e.supplierName,
      e.fuelType,
      formatNum(e.quantityLitres),
      rs(e.invoiceAmount),
      e.vehicleNumber || '-',
      e.fileName || 'None',
      e.remarks || '-',
    ]),
    theme: 'striped',
    headStyles: { fillColor: [15, 33, 56], fontSize: 8 },
    bodyStyles: { fontSize: 7.8 },
    columnStyles: { 4: { halign: 'right' }, 5: { halign: 'right', fontStyle: 'bold' } },
  });
  doc.save(`Shridevi-Agency-Load-Invoices-${periodLabel.replace(/\s+/g, '_')}.pdf`);
}

// ---------- NEW: 5-Step Daily Accounts Wizard Closing Excel & PDF ----------
export function exportDailyWizardExcel(
  record: DailyWizardRecord,
  calc: CalculatedDailyWizard,
  settings: BunkSettings
): void {
  const wb = XLSX.utils.book_new();
  const rows = [
    [settings.bunkName.toUpperCase(), 'DAILY ACCOUNTS CLOSING SUMMARY'],
    ['Date', record.date, 'Status', record.isFinalized ? 'FINALIZED' : 'DRAFT'],
    [],
    ['SALES ITEM', 'LITRES / QTY', 'RATE (INR)', 'AMOUNT (INR)'],
    ...calc.msMeters.map((m) => [m.label, m.litres, m.rate, m.amount]),
    ['TOTAL MS', calc.totalMsLitres, '', calc.totalMsAmount],
    [],
    ...calc.hsdMeters.map((m) => [m.label, m.litres, m.rate, m.amount]),
    ['TOTAL HSD', calc.totalHsdLitres, '', calc.totalHsdAmount],
    [],
    ['2T Oil', record.twoTLitres, record.twoTRate, calc.twoTAmount],
    ['Lubricants', record.lubricantsQty, record.lubricantsRate, calc.lubricantsAmount],
    ['AdBlue', record.adBlueLitres, record.adBlueRate, calc.adBlueAmount],
    [],
    ['TOTAL SALES', '', '', calc.totalSales],
    [],
    ['DEDUCTIONS / ACCOUNT ADJUSTMENTS', '', '', 'AMOUNT (INR)'],
    ['Credit Bill', '', '', calc.creditBill],
    ['ALP', '', '', calc.alp],
    ['PhonePe', '', '', calc.phonePe],
    ['UFill', '', '', calc.ufill],
    ['Bank Entry', '', '', calc.bankEntry],
    ['Expenses', '', '', calc.expenses],
    ['TOTAL DEDUCTIONS', '', '', calc.totalDeductions],
    [],
    ['BALANCE (Total Sales - Deductions)', '', '', calc.balance],
    ['RECEIVED CASH', '', '', calc.receivedCash],
    [`${calc.status.toUpperCase()} (Balance - Received Cash)`, '', '', calc.shortage],
    [],
    ['Remarks', record.remarks || '-'],
  ];
  const ws = XLSX.utils.aoa_to_sheet(rows);
  ws['!cols'] = [{ wch: 38 }, { wch: 15 }, { wch: 14 }, { wch: 18 }];
  XLSX.utils.book_append_sheet(wb, ws, 'Daily Accounts');
  XLSX.writeFile(wb, `Shridevi-Agency-Daily-Accounts-${record.date}.xlsx`);
}

export function exportDailyWizardPDF(
  record: DailyWizardRecord,
  calc: CalculatedDailyWizard,
  settings: BunkSettings
): void {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  doc.setFillColor(11, 25, 44);
  doc.rect(0, 0, 210, 25, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFontSize(15);
  doc.setFont('helvetica', 'bold');
  doc.text(`${settings.bunkName.toUpperCase()} – DAILY ACCOUNTS CLOSING`, 14, 11);
  doc.setFontSize(9);
  doc.setFont('helvetica', 'normal');
  doc.text(`Date: ${formatDateDisplay(record.date)}  |  Status: ${record.isFinalized ? 'FINALIZED' : 'DRAFT'}`, 14, 18);

  autoTable(doc, {
    startY: 30,
    head: [['Sales Item', 'Litres / Qty', 'Rate (INR)', 'Amount (INR)']],
    body: [
      ...calc.msMeters.map((m) => [m.label, formatNum(m.litres), rs(m.rate), rs(m.amount)]),
      ['TOTAL MS', `${formatNum(calc.totalMsLitres)} L`, '', rs(calc.totalMsAmount)],
      ...calc.hsdMeters.map((m) => [m.label, formatNum(m.litres), rs(m.rate), rs(m.amount)]),
      ['TOTAL HSD', `${formatNum(calc.totalHsdLitres)} L`, '', rs(calc.totalHsdAmount)],
      ['2T Oil', formatNum(record.twoTLitres), rs(record.twoTRate), rs(calc.twoTAmount)],
      ['Lubricants', formatNum(record.lubricantsQty), rs(record.lubricantsRate), rs(calc.lubricantsAmount)],
      ['AdBlue', formatNum(record.adBlueLitres), rs(record.adBlueRate), rs(calc.adBlueAmount)],
      ['TOTAL SALES', '', '', rs(calc.totalSales)],
    ],
    theme: 'grid',
    headStyles: { fillColor: [15, 33, 56], fontSize: 8.5 },
    bodyStyles: { fontSize: 8 },
    columnStyles: { 1: { halign: 'right' }, 2: { halign: 'right' }, 3: { halign: 'right', fontStyle: 'bold' } },
  });

  const y2 = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 5;
  autoTable(doc, {
    startY: y2,
    head: [['Deductions, Balance & Cash Reconciliation', 'Amount (INR)']],
    body: [
      ['TOTAL SALES', rs(calc.totalSales)],
      ['(−) Credit Bill', rs(calc.creditBill)],
      ['(−) ALP', rs(calc.alp)],
      ['(−) PhonePe', rs(calc.phonePe)],
      ['(−) UFill', rs(calc.ufill)],
      ['(−) Bank Entry', rs(calc.bankEntry)],
      ['(−) Expenses', rs(calc.expenses)],
      ['BALANCE (Total Sales − Deductions)', rs(calc.balance)],
      ['RECEIVED CASH', rs(calc.receivedCash)],
      [`RESULT: ${calc.status.toUpperCase()} (Balance − Received Cash)`, rs(calc.shortage)],
    ],
    theme: 'striped',
    headStyles: { fillColor: [5, 150, 105], fontSize: 8.5 },
    bodyStyles: { fontSize: 8.5 },
    columnStyles: { 1: { halign: 'right', fontStyle: 'bold' } },
  });

  doc.save(`Shridevi-Agency-Daily-Accounts-${record.date}.pdf`);
}

// ---------- NEW: Transport-wise Credit Bill Ledger & Payments Excel/PDF Exports ----------
export function exportTransportsSummaryExcel(
  transports: TransportSummaryRow[],
  totals: { totalCredit: number; totalReceived: number; totalOutstanding: number },
  periodLabel: string,
  settings: BunkSettings
): void {
  const wb = XLSX.utils.book_new();
  const rows = [
    [settings.bunkName.toUpperCase(), `TRANSPORT CREDIT BILL OUTSTANDING SUMMARY (${periodLabel})`],
    [],
    ['OVERALL SUMMARY', 'AMOUNT (INR)'],
    ['Total Credit (Opening + Bills)', totals.totalCredit],
    ['Total Received Payments', totals.totalReceived],
    ['Total Outstanding Balance', totals.totalOutstanding],
    [],
    [
      'Transport Name',
      'Contact Person',
      'Phone',
      'Vehicles',
      'Bills Count',
      'Payments Count',
      'Opening Bal (INR)',
      'Total Credit (INR)',
      'Total Received (INR)',
      'Outstanding Balance (INR)',
      'Last Activity Date',
    ],
    ...transports.map((t) => [
      t.name,
      t.contactPerson,
      t.phone,
      t.vehicleNumbers,
      t.billCount,
      t.paymentCount,
      t.openingBalance,
      t.totalCredit,
      t.totalReceived,
      t.outstandingBalance,
      t.lastTransactionDate || '-',
    ]),
  ];
  const ws = XLSX.utils.aoa_to_sheet(rows);
  ws['!cols'] = [
    { wch: 28 },
    { wch: 18 },
    { wch: 15 },
    { wch: 22 },
    { wch: 11 },
    { wch: 14 },
    { wch: 16 },
    { wch: 18 },
    { wch: 18 },
    { wch: 20 },
    { wch: 16 },
  ];
  XLSX.utils.book_append_sheet(wb, ws, 'Transport Outstanding');
  XLSX.writeFile(wb, `Shridevi-Agency-Transport-Credit-Summary-${periodLabel.replace(/\s+/g, '_')}.xlsx`);
}

export function exportTransportsSummaryPDF(
  transports: TransportSummaryRow[],
  totals: { totalCredit: number; totalReceived: number; totalOutstanding: number },
  periodLabel: string,
  settings: BunkSettings
): void {
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  doc.setFillColor(11, 25, 44);
  doc.rect(0, 0, 297, 24, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFontSize(14);
  doc.setFont('helvetica', 'bold');
  doc.text(`${settings.bunkName.toUpperCase()} – TRANSPORT CREDIT BILL OUTSTANDING`, 14, 10);
  doc.setFontSize(9);
  doc.setFont('helvetica', 'normal');
  doc.text(
    `Period: ${periodLabel}  |  Total Credit: ${rs(totals.totalCredit)}  |  Total Received: ${rs(totals.totalReceived)}  |  Outstanding: ${rs(totals.totalOutstanding)}`,
    14,
    18
  );

  autoTable(doc, {
    startY: 29,
    head: [['Transport Name', 'Phone', 'Vehicles', 'Bills', 'Opening', 'Total Credit', 'Received', 'Outstanding']],
    body: [
      ...transports.map((t) => [
        t.name,
        t.phone || '-',
        t.vehicleNumbers || '-',
        String(t.billCount),
        rs(t.openingBalance),
        rs(t.totalCredit),
        rs(t.totalReceived),
        rs(t.outstandingBalance),
      ]),
      [
        'TOTAL',
        '',
        '',
        String(transports.reduce((s, t) => s + t.billCount, 0)),
        rs(transports.reduce((s, t) => s + t.openingBalance, 0)),
        rs(totals.totalCredit),
        rs(totals.totalReceived),
        rs(totals.totalOutstanding),
      ],
    ],
    theme: 'striped',
    headStyles: { fillColor: [15, 33, 56], fontSize: 8.5 },
    bodyStyles: { fontSize: 8 },
    columnStyles: {
      3: { halign: 'center' },
      4: { halign: 'right' },
      5: { halign: 'right' },
      6: { halign: 'right' },
      7: { halign: 'right', fontStyle: 'bold' },
    },
  });

  doc.save(`Shridevi-Agency-Transport-Credit-Summary-${periodLabel.replace(/\s+/g, '_')}.pdf`);
}

export function buildTransportExcelWorkbook(
  ledger: TransportLedgerResponse,
  sheetTitle?: string
): XLSX.WorkBook {
  const wb = XLSX.utils.book_new();
  const ws: XLSX.WorkSheet = {};

  const setCell = (colIdx: number, rowIdx1: number, cell: XLSX.CellObject) => {
    const addr = XLSX.utils.encode_cell({ c: colIdx, r: rowIdx1 - 1 });
    ws[addr] = cell;
  };

  // Row 1: Exact Columns A–H matching reference screenshot
  const headers = [
    'Date',
    'Bill Number',
    'Vehicle Number',
    'Litres',
    'Rate',
    'Amount',
    'Received / Adjustment',
    'Running Balance',
  ];
  headers.forEach((h, c) => setCell(c, 1, { t: 's', v: h }));

  // Row 2: PREVIOUS BILL row (A2:B2 merged, H2 = broughtForwardBalance)
  setCell(0, 2, { t: 's', v: 'PREVIOUS BILL' });
  setCell(7, 2, { t: 'n', v: ledger.broughtForwardBalance, z: '0.00' });

  // Rows 3..N: All credit bills and payments (excluding synthetic opening row)
  const txRows = ledger.entries.filter((e) => e.type !== 'opening');
  let currentRow = 3;
  let billCount = 0;
  let paymentCount = 0;

  for (const row of txRows) {
    if (row.type === 'payment') paymentCount++;
    else billCount++;

    // Col A: Date (d.m.yy e.g. 2.11.26)
    setCell(0, currentRow, { t: 's', v: formatYolaShortDate(row.date) });

    // Col B: Bill Number
    if (row.billNumber) {
      if (/^\d+$/.test(row.billNumber.trim())) {
        setCell(1, currentRow, { t: 'n', v: Number(row.billNumber.trim()), z: '0' });
      } else {
        setCell(1, currentRow, { t: 's', v: row.billNumber.trim() });
      }
    }

    // Col C: Vehicle Number (or Bank/Mode e.g. HDFC on payment rows)
    const colC =
      row.type === 'payment'
        ? row.paymentMode || row.vehicleNumber || 'PAYMENT'
        : row.vehicleNumber || row.remarks || row.reference || '';
    if (colC) {
      setCell(2, currentRow, { t: 's', v: colC });
    }

    // Col D: Litres
    if (row.litres > 0) {
      setCell(3, currentRow, { t: 'n', v: row.litres, z: '0.00' });
    }

    // Col E: Rate
    if (row.rate > 0) {
      setCell(4, currentRow, { t: 'n', v: row.rate, z: '0.##' });
    }

    // Col F: Amount (=ROUND(D*E,2) if litres & rate present, else direct billAmount)
    if (row.billAmount > 0) {
      if (row.litres > 0 && row.rate > 0) {
        setCell(5, currentRow, {
          t: 'n',
          v: row.billAmount,
          f: `ROUND(D${currentRow}*E${currentRow},2)`,
          z: '0.00',
        });
      } else {
        setCell(5, currentRow, { t: 'n', v: row.billAmount, z: '0.00' });
      }
    }

    // Col G: Received / Adjustment
    if (row.receivedAmount > 0) {
      const isWhole = Math.abs(row.receivedAmount - Math.round(row.receivedAmount)) < 0.001;
      setCell(6, currentRow, {
        t: 'n',
        v: row.receivedAmount,
        z: isWhole ? '0' : '0.00',
      });
    }

    // Col H: Running Balance (=ROUND(prevH + F - G, 2))
    setCell(7, currentRow, {
      t: 'n',
      v: row.runningBalance,
      f: `ROUND(H${currentRow - 1}+F${currentRow}-G${currentRow},2)`,
      z: '0.00',
    });

    currentRow++;
  }

  // Totals row
  const lastDataRow = currentRow - 1;
  const totalRow = currentRow;
  const closingBal =
    txRows.length > 0
      ? txRows[txRows.length - 1].runningBalance
      : ledger.broughtForwardBalance;

  setCell(0, totalRow, { t: 's', v: 'TOTAL' });
  setCell(2, totalRow, {
    t: 's',
    v: `${billCount} Bill(s)${paymentCount > 0 ? ` · ${paymentCount} Payment(s)` : ''}`,
  });

  if (lastDataRow >= 3) {
    setCell(3, totalRow, {
      t: 'n',
      v: ledger.periodLitres,
      f: `ROUND(SUM(D3:D${lastDataRow}),2)`,
      z: '0.00',
    });
    setCell(5, totalRow, {
      t: 'n',
      v: ledger.periodCredit,
      f: `ROUND(SUM(F3:F${lastDataRow}),2)`,
      z: '0.00',
    });
    setCell(6, totalRow, {
      t: 'n',
      v: ledger.periodReceived,
      f: `ROUND(SUM(G3:G${lastDataRow}),2)`,
      z: '0.00',
    });
    setCell(7, totalRow, {
      t: 'n',
      v: closingBal,
      f: `H${lastDataRow}`,
      z: '0.00',
    });
  } else {
    setCell(3, totalRow, { t: 'n', v: 0, z: '0.00' });
    setCell(5, totalRow, { t: 'n', v: 0, z: '0.00' });
    setCell(6, totalRow, { t: 'n', v: 0, z: '0.00' });
    setCell(7, totalRow, { t: 'n', v: closingBal, f: 'H2', z: '0.00' });
  }

  ws['!ref'] = XLSX.utils.encode_range({
    s: { c: 0, r: 0 },
    e: { c: 7, r: totalRow - 1 },
  });
  ws['!merges'] = [{ s: { c: 0, r: 1 }, e: { c: 1, r: 1 } }];
  ws['!cols'] = [
    { wch: 13 }, // A: Date
    { wch: 13 }, // B: Bill Number
    { wch: 22 }, // C: Vehicle Number / Mode
    { wch: 12 }, // D: Litres
    { wch: 10 }, // E: Rate
    { wch: 15 }, // F: Amount
    { wch: 20 }, // G: Received / Adjustment
    { wch: 17 }, // H: Running Balance
  ];

  const cleanTab = (sheetTitle || ledger.transport.name || 'Ledger').replace(/[\\/?*[\]:]/g, '').slice(0, 31);
  XLSX.utils.book_append_sheet(wb, ws, cleanTab || 'Ledger');
  return wb;
}

export function exportTransportLedgerExcel(
  ledger: TransportLedgerResponse,
  periodLabel: string,
  _settings: BunkSettings
): string {
  const safeName = ledger.transport.name.replace(/[^a-zA-Z0-9_-]+/g, '-').slice(0, 32);
  const fileName = `${safeName}-Ledger-${periodLabel.replace(/\s+/g, '_')}.xlsx`;
  const wb = buildTransportExcelWorkbook(ledger, `${ledger.transport.name.slice(0, 18)} ${periodLabel}`);
  XLSX.writeFile(wb, fileName);
  return fileName;
}

export function exportTransportDailyExcel(
  ledger: TransportLedgerResponse,
  date: string
): string {
  const safeName = ledger.transport.name.replace(/[^a-zA-Z0-9_-]+/g, '-').slice(0, 32);
  const fileName = `${safeName}-Daily-Statement-${date}.xlsx`;
  const wb = buildTransportExcelWorkbook(ledger, `${ledger.transport.name.slice(0, 18)} ${formatYolaShortDate(date)}`);
  XLSX.writeFile(wb, fileName);
  return fileName;
}

export async function shareTransportDailyExcelViaWhatsApp(
  ledger: TransportLedgerResponse,
  date: string
): Promise<{
  status: 'shared' | 'cancelled' | 'downloaded_and_opened_whatsapp';
  fileName: string;
  whatsappUrl?: string;
  message: string;
}> {
  const safeName = ledger.transport.name.replace(/[^a-zA-Z0-9_-]+/g, '-').slice(0, 32);
  const fileName = `${safeName}-Daily-Statement-${date}.xlsx`;
  const wb = buildTransportExcelWorkbook(ledger, `${ledger.transport.name.slice(0, 18)} ${formatYolaShortDate(date)}`);
  const buffer = XLSX.write(wb, { bookType: 'xlsx', type: 'array' }) as ArrayBuffer;
  const blob = new Blob([buffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  const file = new File([blob], fileName, {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });

  const txRows = ledger.entries.filter((e) => e.type !== 'opening');
  const billRows = txRows.filter((e) => e.type === 'credit');
  const closingBal =
    txRows.length > 0
      ? txRows[txRows.length - 1].runningBalance
      : ledger.broughtForwardBalance;

  const lines = [
    `*SHRIDEVI AGENCY – ${ledger.transport.name.toUpperCase()} DAILY STATEMENT*`,
    `Date: ${formatDateDisplay(date)} (${formatYolaShortDate(date)})`,
    ``,
    `Previous Bill: Rs. ${formatNum(ledger.broughtForwardBalance, 2)}`,
    `Today's Credit Bills (${billRows.length}): ${ledger.periodLitres > 0 ? `${formatNum(ledger.periodLitres, 2)} L | ` : ''}Rs. ${formatNum(ledger.periodCredit, 2)}`,
  ];
  if (ledger.periodReceived > 0) {
    lines.push(`Received / Adjustment: Rs. ${formatNum(ledger.periodReceived, 2)}`);
  }
  lines.push(`*Closing Outstanding Balance: Rs. ${formatNum(closingBal, 2)}*`);
  lines.push(``);
  lines.push(`Attached Excel: ${fileName}`);
  const message = lines.join('\n');

  // 1. Native Web Share API with file attachment when supported
  try {
    const nav = navigator as Navigator & { canShare?: (data?: ShareData) => boolean };
    if (typeof nav.share === 'function' && typeof nav.canShare === 'function' && nav.canShare({ files: [file] })) {
      await nav.share({
        title: `${ledger.transport.name} Daily Statement (${date})`,
        text: message,
        files: [file],
      });
      return { status: 'shared', fileName, message };
    }
  } catch (err) {
    if (err instanceof Error && err.name === 'AbortError') {
      return { status: 'cancelled', fileName, message };
    }
  }

  // 2. Fallback: Download Excel file AND open WhatsApp Web with transport contact & summary
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 5000);

  const rawPhone = (ledger.transport.whatsappPhone || ledger.transport.phone || '').replace(/\D+/g, '');
  const normalizedPhone = rawPhone.length === 10 ? `91${rawPhone}` : rawPhone;
  const whatsappUrl = normalizedPhone
    ? `https://wa.me/${normalizedPhone}?text=${encodeURIComponent(message)}`
    : `https://api.whatsapp.com/send?text=${encodeURIComponent(message)}`;

  window.open(whatsappUrl, '_blank', 'noopener,noreferrer');

  return {
    status: 'downloaded_and_opened_whatsapp',
    fileName,
    whatsappUrl,
    message,
  };
}

export function exportTransportLedgerPDF(
  ledger: TransportLedgerResponse,
  periodLabel: string,
  settings: BunkSettings
): void {
  const safeName = ledger.transport.name.replace(/[^a-zA-Z0-9_-]+/g, '_').slice(0, 32);
  const txRows = ledger.entries.filter((e) => e.type !== 'opening');
  const periodClosing =
    txRows.length > 0
      ? txRows[txRows.length - 1].runningBalance
      : ledger.broughtForwardBalance;
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  doc.setFillColor(11, 25, 44);
  doc.rect(0, 0, 297, 28, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFontSize(14);
  doc.setFont('helvetica', 'bold');
  doc.text(`${settings.bunkName.toUpperCase()} – ${ledger.transport.name.toUpperCase()} LEDGER`, 14, 10);
  doc.setFontSize(10);
  doc.setFont('helvetica', 'normal');
  doc.text(
    `Transport: ${ledger.transport.name}${ledger.transport.phone ? `  |  Ph: ${ledger.transport.phone}` : ''}`,
    14,
    17
  );
  doc.setFontSize(9);
  doc.text(
    `Period: ${periodLabel}  |  Previous Bill: ${rs(ledger.broughtForwardBalance)}  |  Credit: ${rs(ledger.periodCredit)}  |  Received: ${rs(ledger.periodReceived)}  |  Closing: ${rs(periodClosing)}`,
    14,
    24
  );

  autoTable(doc, {
    startY: 33,
    head: [['Date', 'Bill No.', 'Vehicle No. / Mode', 'Litres', 'Rate', 'Amount', 'Received / Adj.', 'Running Balance']],
    body: [
      ['PREVIOUS BILL', '', '', '', '', '', '', formatNum(ledger.broughtForwardBalance, 2)],
      ...txRows.map((e) => [
        e.date ? formatYolaShortDate(e.date) : '-',
        e.billNumber || '',
        e.type === 'payment' ? e.paymentMode || e.vehicleNumber || 'PAYMENT' : e.vehicleNumber || e.remarks || '-',
        e.litres > 0 ? formatNum(e.litres, 2) : '',
        e.rate > 0 ? String(e.rate) : '',
        e.billAmount > 0 ? formatNum(e.billAmount, 2) : '',
        e.receivedAmount > 0 ? formatNum(e.receivedAmount, 2) : '',
        formatNum(e.runningBalance, 2),
      ]),
      [
        'TOTAL',
        '',
        `${txRows.length} entries`,
        formatNum(ledger.periodLitres, 2),
        '',
        formatNum(ledger.periodCredit, 2),
        formatNum(ledger.periodReceived, 2),
        formatNum(periodClosing, 2),
      ],
    ],
    theme: 'striped',
    headStyles: { fillColor: [5, 150, 105], fontSize: 8.5 },
    bodyStyles: { fontSize: 8 },
    columnStyles: {
      1: { halign: 'right' },
      3: { halign: 'right' },
      4: { halign: 'right' },
      5: { halign: 'right' },
      6: { halign: 'right' },
      7: { halign: 'right', fontStyle: 'bold' },
    },
  });

  doc.save(`Shridevi-Agency-Ledger-${safeName}-${periodLabel.replace(/\s+/g, '_')}.pdf`);
}

export function exportTransportPaymentsExcel(
  payments: TransportPaymentRecord[],
  periodLabel: string,
  settings: BunkSettings
): void {
  const total = payments.reduce((s, p) => s + p.amount, 0);
  const wb = XLSX.utils.book_new();
  const rows = [
    [settings.bunkName.toUpperCase(), `TRANSPORT PAYMENT RECEIVED HISTORY (${periodLabel})`],
    ['Total Payments Received (INR)', total, 'Entries', payments.length],
    [],
    ['Date', 'Transport Name', 'Received Amount (INR)', 'Payment Mode', 'Reference Number', 'Remarks'],
    ...payments.map((p) => [
      p.date,
      p.transportName,
      p.amount,
      p.paymentMode,
      p.referenceNumber,
      p.remarks,
    ]),
  ];
  const ws = XLSX.utils.aoa_to_sheet(rows);
  ws['!cols'] = [{ wch: 13 }, { wch: 28 }, { wch: 20 }, { wch: 14 }, { wch: 22 }, { wch: 30 }];
  XLSX.utils.book_append_sheet(wb, ws, 'Payment History');
  XLSX.writeFile(wb, `Shridevi-Agency-Transport-Payments-${periodLabel.replace(/\s+/g, '_')}.xlsx`);
}

export function exportTransportPaymentsPDF(
  payments: TransportPaymentRecord[],
  periodLabel: string,
  settings: BunkSettings
): void {
  const total = payments.reduce((s, p) => s + p.amount, 0);
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  doc.setFillColor(11, 25, 44);
  doc.rect(0, 0, 297, 22, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFontSize(14);
  doc.setFont('helvetica', 'bold');
  doc.text(`${settings.bunkName.toUpperCase()} – TRANSPORT PAYMENT RECEIVED HISTORY`, 14, 10);
  doc.setFontSize(9);
  doc.setFont('helvetica', 'normal');
  doc.text(`Period: ${periodLabel}  |  Total Received: ${rs(total)}  |  Payments: ${payments.length}`, 14, 17);

  autoTable(doc, {
    startY: 27,
    head: [['Date', 'Transport Name', 'Payment Mode', 'Reference No.', 'Remarks', 'Received Amount (INR)']],
    body: [
      ...payments.map((p) => [
        formatDateDisplay(p.date),
        p.transportName,
        p.paymentMode,
        p.referenceNumber || '-',
        p.remarks || '-',
        rs(p.amount),
      ]),
      ['TOTAL', '', '', '', `${payments.length} payment(s)`, rs(total)],
    ],
    theme: 'striped',
    headStyles: { fillColor: [15, 33, 56], fontSize: 8.5 },
    bodyStyles: { fontSize: 8 },
    columnStyles: { 5: { halign: 'right', fontStyle: 'bold' } },
  });

  doc.save(`Shridevi-Agency-Transport-Payments-${periodLabel.replace(/\s+/g, '_')}.pdf`);
}

// ---------- NEW: Dedicated Yola Logistics Excel Statement (Exact Screenshot A–H Layout) & WhatsApp Share ----------
export function formatYolaShortDate(isoDate: string): string {
  const parts = isoDate.split('-');
  if (parts.length !== 3) return isoDate;
  const year2 = parts[0].slice(-2);
  const month = String(Number(parts[1]));
  const day = String(Number(parts[2]));
  return `${day}.${month}.${year2}`;
}

export function buildYolaExcelWorkbook(
  ledger: YolaLedgerResponse,
  sheetTitle = 'Yola Logistics'
): XLSX.WorkBook {
  const wb = XLSX.utils.book_new();
  const ws: XLSX.WorkSheet = {};

  const setCell = (
    colIdx: number,
    rowIdx1: number,
    cell: XLSX.CellObject
  ) => {
    const addr = XLSX.utils.encode_cell({ c: colIdx, r: rowIdx1 - 1 });
    ws[addr] = cell;
  };

  // Row 1: Column Headers A–H matching screenshot layout
  const headers = [
    'Date',
    'Bill Number',
    'Vehicle Number',
    'Litres',
    'Rate',
    'Amount',
    'Received / Adjustment',
    'Running Balance',
  ];
  headers.forEach((h, c) => setCell(c, 1, { t: 's', v: h }));

  // Row 2: PREVIOUS BILL row (matching Row 2 of screenshot: A2="PREVIOUS BILL", H2=opening/BF balance)
  setCell(0, 2, { t: 's', v: ledger.settings.previousBillLabel || 'PREVIOUS BILL' });
  setCell(7, 2, { t: 'n', v: ledger.previousBillBalance, z: '0.00' });

  // Rows 3..N: Chronological transactions
  let currentRow = 3;
  let billCount = 0;
  let paymentCount = 0;

  for (const row of ledger.entries) {
    if (row.entryType === 'payment') paymentCount++;
    else billCount++;

    // Col A: Date (e.g. 2.11.26)
    setCell(0, currentRow, { t: 's', v: formatYolaShortDate(row.date) });

    // Col B: Bill Number (numeric if pure digits)
    if (row.billNumber) {
      if (/^\d+$/.test(row.billNumber.trim())) {
        setCell(1, currentRow, { t: 'n', v: Number(row.billNumber.trim()), z: '0' });
      } else {
        setCell(1, currentRow, { t: 's', v: row.billNumber.trim() });
      }
    }

    // Col C: Vehicle Number (or Bank/Payment label like HDFC)
    if (row.vehicleNumber) {
      setCell(2, currentRow, { t: 's', v: row.vehicleNumber });
    }

    // Col D: Litres
    if (row.litres > 0) {
      setCell(3, currentRow, { t: 'n', v: row.litres, z: '0.00' });
    }

    // Col E: Rate
    if (row.rate > 0) {
      setCell(4, currentRow, { t: 'n', v: row.rate, z: '0.##' });
    }

    // Col F: Amount (=ROUND(D*E,2) when litres & rate present, else direct credit amount)
    if (row.amount > 0) {
      if (row.litres > 0 && row.rate > 0) {
        setCell(5, currentRow, {
          t: 'n',
          v: row.amount,
          f: `ROUND(D${currentRow}*E${currentRow},2)`,
          z: '0.00',
        });
      } else {
        setCell(5, currentRow, { t: 'n', v: row.amount, z: '0.00' });
      }
    }

    // Col G: Received / Adjustment
    if (row.receivedAmount > 0) {
      const isWhole = Math.abs(row.receivedAmount - Math.round(row.receivedAmount)) < 0.001;
      setCell(6, currentRow, {
        t: 'n',
        v: row.receivedAmount,
        z: isWhole ? '0' : '0.00',
      });
    }

    // Col H: Running Balance (=ROUND(H_prev + F_cur - G_cur, 2))
    setCell(7, currentRow, {
      t: 'n',
      v: row.runningBalance,
      f: `ROUND(H${currentRow - 1}+F${currentRow}-G${currentRow},2)`,
      z: '0.00',
    });

    currentRow++;
  }

  // Final Totals Row
  const lastDataRow = currentRow - 1;
  const totalRow = currentRow;
  setCell(0, totalRow, { t: 's', v: 'TOTAL' });
  setCell(2, totalRow, {
    t: 's',
    v: `${billCount} Bill(s)${paymentCount > 0 ? ` · ${paymentCount} Payment(s)` : ''}`,
  });

  if (lastDataRow >= 3) {
    setCell(3, totalRow, {
      t: 'n',
      v: ledger.periodLitres,
      f: `ROUND(SUM(D3:D${lastDataRow}),2)`,
      z: '0.00',
    });
    setCell(5, totalRow, {
      t: 'n',
      v: ledger.periodAmount,
      f: `ROUND(SUM(F3:F${lastDataRow}),2)`,
      z: '0.00',
    });
    setCell(6, totalRow, {
      t: 'n',
      v: ledger.periodReceived,
      f: `ROUND(SUM(G3:G${lastDataRow}),2)`,
      z: '0.00',
    });
    setCell(7, totalRow, {
      t: 'n',
      v: ledger.closingBalance,
      f: `H${lastDataRow}`,
      z: '0.00',
    });
  } else {
    setCell(3, totalRow, { t: 'n', v: 0, z: '0.00' });
    setCell(5, totalRow, { t: 'n', v: 0, z: '0.00' });
    setCell(6, totalRow, { t: 'n', v: 0, z: '0.00' });
    setCell(7, totalRow, {
      t: 'n',
      v: ledger.closingBalance,
      f: 'H2',
      z: '0.00',
    });
  }

  ws['!ref'] = XLSX.utils.encode_range({
    s: { c: 0, r: 0 },
    e: { c: 7, r: totalRow - 1 },
  });
  ws['!merges'] = [{ s: { c: 0, r: 1 }, e: { c: 1, r: 1 } }];
  ws['!cols'] = [
    { wch: 13 }, // A: Date
    { wch: 13 }, // B: Bill Number
    { wch: 22 }, // C: Vehicle Number / Particulars
    { wch: 12 }, // D: Litres
    { wch: 10 }, // E: Rate
    { wch: 15 }, // F: Amount
    { wch: 20 }, // G: Received / Adjustment
    { wch: 17 }, // H: Running Balance
  ];

  XLSX.utils.book_append_sheet(wb, ws, sheetTitle.slice(0, 31));
  return wb;
}

export function exportYolaDailyExcel(ledger: YolaLedgerResponse, date: string): string {
  const fileName = `Yola-Logistics-Daily-Statement-${date}.xlsx`;
  const wb = buildYolaExcelWorkbook(ledger, `Yola ${formatYolaShortDate(date)}`);
  XLSX.writeFile(wb, fileName);
  return fileName;
}

export function exportYolaMonthlyExcel(ledger: YolaLedgerResponse, periodLabel: string): string {
  const safePeriod = periodLabel.replace(/\s+/g, '_');
  const fileName = `Yola-Logistics-Ledger-${safePeriod}.xlsx`;
  const wb = buildYolaExcelWorkbook(ledger, `Yola ${safePeriod}`);
  XLSX.writeFile(wb, fileName);
  return fileName;
}

export function buildYolaWhatsAppSummaryText(
  ledger: YolaLedgerResponse,
  date: string,
  fileName: string
): string {
  const billRows = ledger.entries.filter((e) => e.entryType === 'bill');
  const payRows = ledger.entries.filter((e) => e.entryType === 'payment');
  const lines = [
    `*SHRIDEVI AGENCY – YOLA LOGISTICS DAILY STATEMENT*`,
    `Date: ${formatDateDisplay(date)} (${formatYolaShortDate(date)})`,
    ``,
    `Previous Bill: Rs. ${formatNum(ledger.previousBillBalance, 2)}`,
    `Today's Fuel Bills (${billRows.length}): ${formatNum(ledger.periodLitres, 2)} L | Rs. ${formatNum(ledger.periodAmount, 2)}`,
  ];
  if (payRows.length > 0 || ledger.periodReceived > 0) {
    lines.push(`Received / Adjustment: Rs. ${formatNum(ledger.periodReceived, 2)}`);
  }
  lines.push(`*Closing Outstanding Balance: Rs. ${formatNum(ledger.closingBalance, 2)}*`);
  lines.push(``);
  lines.push(`Attached Excel: ${fileName}`);
  return lines.join('\n');
}

export async function shareYolaDailyExcelViaWhatsApp(
  ledger: YolaLedgerResponse,
  date: string
): Promise<{
  status: 'shared' | 'cancelled' | 'downloaded_and_opened_whatsapp';
  fileName: string;
  whatsappUrl?: string;
  message: string;
}> {
  const fileName = `Yola-Logistics-Daily-Statement-${date}.xlsx`;
  const wb = buildYolaExcelWorkbook(ledger, `Yola ${formatYolaShortDate(date)}`);
  const buffer = XLSX.write(wb, { bookType: 'xlsx', type: 'array' }) as ArrayBuffer;
  const blob = new Blob([buffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  const file = new File([blob], fileName, {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  const message = buildYolaWhatsAppSummaryText(ledger, date, fileName);

  // 1. Try native Web Share API with file attachment if the browser supports file sharing
  try {
    const nav = navigator as Navigator & {
      canShare?: (data?: ShareData) => boolean;
    };
    if (typeof nav.share === 'function' && typeof nav.canShare === 'function' && nav.canShare({ files: [file] })) {
      await nav.share({
        title: `Yola Logistics Daily Statement (${date})`,
        text: message,
        files: [file],
      });
      return { status: 'shared', fileName, message };
    }
  } catch (err) {
    if (err instanceof Error && err.name === 'AbortError') {
      return { status: 'cancelled', fileName, message };
    }
    // Fall through to honest download + WhatsApp Web workflow
  }

  // 2. Fallback: Download the Excel file AND open WhatsApp Web with Yola contact & summary
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 5000);

  const rawPhone = (ledger.settings.whatsappPhone || '').replace(/\D+/g, '');
  const normalizedPhone =
    rawPhone.length === 10 ? `91${rawPhone}` : rawPhone;
  const whatsappUrl = normalizedPhone
    ? `https://wa.me/${normalizedPhone}?text=${encodeURIComponent(message)}`
    : `https://api.whatsapp.com/send?text=${encodeURIComponent(message)}`;

  window.open(whatsappUrl, '_blank', 'noopener,noreferrer');

  return {
    status: 'downloaded_and_opened_whatsapp',
    fileName,
    whatsappUrl,
    message,
  };
}

// ---------- Independent BPCL Daily Stock Register (DSR ENTRY) Exports ----------
function computeBpclDsrTotals(rows: BpclDsrRow[]) {
  const sum = (fn: (r: BpclDsrRow) => number) =>
    Number(rows.reduce((acc, r) => acc + (Number(fn(r)) || 0), 0).toFixed(2));
  return {
    receipts: sum((r) => r.receipts),
    actualSales: sum((r) => r.actualSales),
    variation: sum((r) => r.variation),
    pump1Sales: sum((r) => r.pump1Sales),
    pump2Sales: sum((r) => r.pump2Sales),
    pump3Sales: sum((r) => r.pump3Sales),
    pump4Sales: sum((r) => r.pump4Sales),
    pump5Sales: sum((r) => r.pump5Sales),
    totalMeterSales: sum((r) => r.totalMeterSales),
    pumpTesting: sum((r) => r.pumpTesting),
  };
}

function toDsrWhole(val: number): number {
  if (!Number.isFinite(val)) return 0;
  const rounded = Math.round(val);
  return Object.is(rounded, -0) ? 0 : rounded;
}

function fmtDsrCell(val: number, showZero = false): string {
  if (!Number.isFinite(val)) return '';
  const whole = toDsrWhole(val);
  if (!showZero && whole === 0) return '';
  return whole.toLocaleString('en-IN', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  });
}

export function exportBpclDsrPDF(
  rows: BpclDsrRow[],
  settings: BunkSettings,
  opts: {
    title: string;
    periodLabel: string;
    product?: string;
    fileName: string;
    includeTotals?: boolean;
  }
): void {
  const product = opts.product || 'EBMS';
  const doc = new jsPDF({ orientation: 'landscape', unit: 'pt', format: 'a3' });
  const pageWidth = doc.internal.pageSize.getWidth();

  doc.setFillColor(11, 25, 44);
  doc.rect(0, 0, pageWidth, 58, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFontSize(14);
  doc.setFont('helvetica', 'bold');
  doc.text(`BHARAT PETROLEUM (BPCL) — DAILY STOCK REGISTER (DSR)`, 24, 24);
  doc.setFontSize(10);
  doc.setFont('helvetica', 'normal');
  doc.text(
    `${settings.bunkName} · ${opts.title} · Product: ${product} · Period: ${opts.periodLabel}`,
    24,
    42
  );
  doc.text(`Printed: ${new Date().toLocaleDateString('en-IN')}`, pageWidth - 140, 42);

  const head = [
    [
      { content: 'STOCK DETAILS', colSpan: 7, styles: { halign: 'center' as const, fillColor: [11, 25, 44] as [number, number, number] } },
      { content: 'TANK I', colSpan: 2, styles: { halign: 'center' as const, fillColor: [20, 48, 78] as [number, number, number] } },
      { content: 'TANK II', colSpan: 2, styles: { halign: 'center' as const, fillColor: [11, 25, 44] as [number, number, number] } },
      { content: 'TANK III', colSpan: 2, styles: { halign: 'center' as const, fillColor: [20, 48, 78] as [number, number, number] } },
      { content: 'TOTAL', colSpan: 1, styles: { halign: 'center' as const, fillColor: [11, 25, 44] as [number, number, number] } },
      { content: 'PUMP I', colSpan: 2, styles: { halign: 'center' as const, fillColor: [20, 48, 78] as [number, number, number] } },
      { content: 'PUMP II', colSpan: 2, styles: { halign: 'center' as const, fillColor: [11, 25, 44] as [number, number, number] } },
      { content: 'PUMP III', colSpan: 2, styles: { halign: 'center' as const, fillColor: [20, 48, 78] as [number, number, number] } },
      { content: 'PUMP IV', colSpan: 2, styles: { halign: 'center' as const, fillColor: [11, 25, 44] as [number, number, number] } },
      { content: 'PUMP V', colSpan: 2, styles: { halign: 'center' as const, fillColor: [20, 48, 78] as [number, number, number] } },
      { content: 'FINAL DETAILS', colSpan: 4, styles: { halign: 'center' as const, fillColor: [11, 25, 44] as [number, number, number] } },
    ],
    [
      '1. Date',
      '2. Open Stk',
      '3. Rcpt',
      '4. Total',
      '5. Act Sales',
      '6. Close Stk',
      '7. Var (+/-)',
      '8. Dip',
      '9. Stk',
      '10. Dip',
      '11. Stk',
      '12. Dip',
      '13. Stk',
      '14. Tot Dip',
      '15. Open',
      '16. Sales',
      '17. Open',
      '18. Sales',
      '19. Open',
      '20. Sales',
      '21. Open',
      '22. Sales',
      '23. Open',
      '24. Sales',
      '25. Tot Mtr',
      '26. Test',
      '27. Water',
      '28. Remarks',
    ],
  ];

  const body = rows.map((r) => [
    formatDateDDMMYYYY(r.date),
    fmtDsrCell(r.openingStock, Boolean(r.exists)),
    fmtDsrCell(r.receipts),
    fmtDsrCell(r.totalStock, Boolean(r.exists)),
    fmtDsrCell(r.actualSales),
    fmtDsrCell(r.closingStock, Boolean(r.exists)),
    r.exists || toDsrWhole(r.variation) !== 0
      ? `${toDsrWhole(r.variation) > 0 ? '+' : ''}${fmtDsrCell(r.variation, true)}`
      : '',
    fmtDsrCell(r.tank1Dip),
    fmtDsrCell(r.tank1Stock),
    fmtDsrCell(r.tank2Dip),
    fmtDsrCell(r.tank2Stock),
    fmtDsrCell(r.tank3Dip),
    fmtDsrCell(r.tank3Stock),
    fmtDsrCell(r.totalDipStock, Boolean(r.exists)),
    fmtDsrCell(r.pump1Opening),
    fmtDsrCell(r.pump1Sales),
    fmtDsrCell(r.pump2Opening),
    fmtDsrCell(r.pump2Sales),
    fmtDsrCell(r.pump3Opening),
    fmtDsrCell(r.pump3Sales),
    fmtDsrCell(r.pump4Opening),
    fmtDsrCell(r.pump4Sales),
    fmtDsrCell(r.pump5Opening),
    fmtDsrCell(r.pump5Sales),
    fmtDsrCell(r.totalMeterSales),
    fmtDsrCell(r.pumpTesting),
    fmtDsrCell(r.waterDip),
    r.remarks || '',
  ]);

  const totals = computeBpclDsrTotals(rows);
  const foot =
    opts.includeTotals === false
      ? undefined
      : [
          [
            'TOTAL',
            '—',
            fmtDsrCell(totals.receipts, true),
            '—',
            fmtDsrCell(totals.actualSales, true),
            '—',
            `${toDsrWhole(totals.variation) > 0 ? '+' : ''}${fmtDsrCell(totals.variation, true)}`,
            '—',
            '—',
            '—',
            '—',
            '—',
            '—',
            '—',
            '—',
            fmtDsrCell(totals.pump1Sales, true),
            '—',
            fmtDsrCell(totals.pump2Sales, true),
            '—',
            fmtDsrCell(totals.pump3Sales, true),
            '—',
            fmtDsrCell(totals.pump4Sales, true),
            '—',
            fmtDsrCell(totals.pump5Sales, true),
            fmtDsrCell(totals.totalMeterSales, true),
            fmtDsrCell(totals.pumpTesting, true),
            '—',
            '',
          ],
        ];

  autoTable(doc, {
    startY: 68,
    margin: { left: 16, right: 16, bottom: 20 },
    head,
    body,
    foot,
    theme: 'grid',
    styles: {
      fontSize: 6.2,
      cellPadding: 2.2,
      halign: 'right',
      valign: 'middle',
      lineColor: [203, 213, 225],
      lineWidth: 0.4,
    },
    headStyles: {
      fillColor: [11, 25, 44],
      textColor: [255, 255, 255],
      fontStyle: 'bold',
      fontSize: 6.2,
      halign: 'center',
    },
    footStyles: {
      fillColor: [15, 39, 68],
      textColor: [255, 255, 255],
      fontStyle: 'bold',
      fontSize: 6.4,
    },
    columnStyles: {
      0: { halign: 'left', cellWidth: 44 },
      27: { halign: 'left', cellWidth: 56 },
    },
  });

  doc.save(opts.fileName);
}

export function exportBpclDsrExcel(
  rows: BpclDsrRow[],
  settings: BunkSettings,
  opts: {
    title: string;
    periodLabel: string;
    product?: string;
    fileName: string;
    monthsHistory?: BpclDsrMonthHistoryRow[];
  }
): void {
  const product = opts.product || 'EBMS';
  const totals = computeBpclDsrTotals(rows);

  const sheetData: (string | number)[][] = [
    [`BHARAT PETROLEUM (BPCL) — DAILY STOCK REGISTER (${product})`],
    [`${settings.bunkName} | ${opts.title} | Period: ${opts.periodLabel}`],
    [],
    [
      '1. Date',
      '2. Opening Stock',
      '3. Receipts',
      '4. Total Stock',
      '5. Actual Sales',
      '6. Closing Stock',
      '7. Variation (+/-)',
      '8. Tank I Dip',
      '9. Tank I Stock',
      '10. Tank II Dip',
      '11. Tank II Stock',
      '12. Tank III Dip',
      '13. Tank III Stock',
      '14. Total Dip Stock',
      '15. Pump I Opening',
      '16. Pump I Sales',
      '17. Pump II Opening',
      '18. Pump II Sales',
      '19. Pump III Opening',
      '20. Pump III Sales',
      '21. Pump IV Opening',
      '22. Pump IV Sales',
      '23. Pump V Opening',
      '24. Pump V Sales',
      '25. Total Meter Sales',
      '26. Pump Testing',
      '27. Water Dip',
      '28. Remarks',
    ],
    ...rows.map((r) => [
      formatDateDDMMYYYY(r.date),
      toDsrWhole(r.openingStock),
      toDsrWhole(r.receipts),
      toDsrWhole(r.totalStock),
      toDsrWhole(r.actualSales),
      toDsrWhole(r.closingStock),
      toDsrWhole(r.variation),
      toDsrWhole(r.tank1Dip),
      toDsrWhole(r.tank1Stock),
      toDsrWhole(r.tank2Dip),
      toDsrWhole(r.tank2Stock),
      toDsrWhole(r.tank3Dip),
      toDsrWhole(r.tank3Stock),
      toDsrWhole(r.totalDipStock),
      toDsrWhole(r.pump1Opening),
      toDsrWhole(r.pump1Sales),
      toDsrWhole(r.pump2Opening),
      toDsrWhole(r.pump2Sales),
      toDsrWhole(r.pump3Opening),
      toDsrWhole(r.pump3Sales),
      toDsrWhole(r.pump4Opening),
      toDsrWhole(r.pump4Sales),
      toDsrWhole(r.pump5Opening),
      toDsrWhole(r.pump5Sales),
      toDsrWhole(r.totalMeterSales),
      toDsrWhole(r.pumpTesting),
      toDsrWhole(r.waterDip),
      r.remarks,
    ]),
    [
      'MONTHLY TOTAL',
      '—',
      toDsrWhole(totals.receipts),
      '—',
      toDsrWhole(totals.actualSales),
      '—',
      toDsrWhole(totals.variation),
      '—',
      '—',
      '—',
      '—',
      '—',
      '—',
      '—',
      '—',
      toDsrWhole(totals.pump1Sales),
      '—',
      toDsrWhole(totals.pump2Sales),
      '—',
      toDsrWhole(totals.pump3Sales),
      '—',
      toDsrWhole(totals.pump4Sales),
      '—',
      toDsrWhole(totals.pump5Sales),
      toDsrWhole(totals.totalMeterSales),
      toDsrWhole(totals.pumpTesting),
      '—',
      '',
    ],
  ];

  const wb = XLSX.utils.book_new();
  const ws = XLSX.utils.aoa_to_sheet(sheetData);
  // Enforce whole-number display format (#,##0) on all numeric cells
  Object.keys(ws).forEach((addr) => {
    if (addr.startsWith('!')) return;
    const cell = ws[addr] as XLSX.CellObject | undefined;
    if (cell && cell.t === 'n') {
      cell.z = '#,##0';
    }
  });
  ws['!cols'] = [
    { wch: 12 },
    ...Array.from({ length: 26 }, () => ({ wch: 12 })),
    { wch: 24 },
  ];
  XLSX.utils.book_append_sheet(wb, ws, 'BPCL DSR Register');

  if (opts.monthsHistory && opts.monthsHistory.length > 0) {
    const sumSheet = XLSX.utils.aoa_to_sheet([
      [`${settings.bunkName} — BPCL DSR Monthly Summary (${product})`],
      [],
      [
        'Month',
        'Days Recorded',
        'Total Receipts',
        'Total Actual Sales',
        'Total Meter Sales',
        'Total Pump Testing',
        'Total Variation',
        'Last Closing Stock',
      ],
      ...opts.monthsHistory.map((m) => [
        m.month,
        toDsrWhole(m.daysRecorded),
        toDsrWhole(m.totalReceipts),
        toDsrWhole(m.totalActualSales),
        toDsrWhole(m.totalMeterSales),
        toDsrWhole(m.totalPumpTesting),
        toDsrWhole(m.totalVariation),
        toDsrWhole(m.lastClosingStock),
      ]),
    ]);
    Object.keys(sumSheet).forEach((addr) => {
      if (addr.startsWith('!')) return;
      const cell = sumSheet[addr] as XLSX.CellObject | undefined;
      if (cell && cell.t === 'n') {
        cell.z = '#,##0';
      }
    });
    XLSX.utils.book_append_sheet(wb, sumSheet, 'Monthly Summary');
  }

  XLSX.writeFile(wb, opts.fileName);
}

// ---------- Independent BPCL 14-Column Density Register Exports ----------
function fmtDensCell(val: number | null): string {
  if (val === null || val === undefined || !Number.isFinite(val)) return '';
  return Number(val.toFixed(2)).toLocaleString('en-IN', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  });
}

export function exportBpclDensityPDF(
  rows: BpclDensityRow[],
  settings: BunkSettings,
  opts: {
    title: string;
    periodLabel: string;
    product: string;
    tankNo: string;
    fileName: string;
  }
): void {
  const doc = new jsPDF({ orientation: 'landscape', unit: 'pt', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();

  doc.setFillColor(11, 25, 44);
  doc.rect(0, 0, pageWidth, 62, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFontSize(13);
  doc.setFont('helvetica', 'bold');
  doc.text('BHARAT PETROLEUM (BPCL) — DENSITY REGISTER', 24, 24);
  doc.setFontSize(9.5);
  doc.setFont('helvetica', 'normal');
  doc.text(
    `Dealer Name & Location: ${settings.bunkName || 'Shridevi Agency'}, Velliyanai   |   Product: ${opts.product}   |   Tank No.: ${opts.tankNo}`,
    24,
    40
  );
  doc.text(`${opts.title}   |   Period: ${opts.periodLabel}`, 24, 53);
  doc.text(`Printed: ${new Date().toLocaleDateString('en-IN')}`, pageWidth - 135, 53);

  const head = [
    [
      {
        content: 'A. MORNING DENSITY OBSERVED',
        colSpan: 4,
        styles: { halign: 'center' as const, fillColor: [11, 25, 44] as [number, number, number] },
      },
      {
        content: 'B. RECEIPTS',
        colSpan: 4,
        styles: { halign: 'center' as const, fillColor: [20, 48, 78] as [number, number, number] },
      },
      {
        content: 'C. AS PER CASH MEMO',
        colSpan: 3,
        styles: { halign: 'center' as const, fillColor: [11, 25, 44] as [number, number, number] },
      },
      {
        content: 'D. AFTER DECANTATION DENSITY',
        colSpan: 3,
        styles: { halign: 'center' as const, fillColor: [20, 48, 78] as [number, number, number] },
      },
    ],
    [
      '1. Date',
      '2. Density',
      '3. Temp',
      '4. Density @ 15°C',
      '5. Invoice No.',
      '6. Qty (L)',
      '7. Obs. Density',
      '8. Temp',
      '9. Density @ 15°C',
      '10. Density at 15°C',
      '11. Diff (9−10)',
      '12. Obs. Density',
      '13. Temp',
      '14. Density @ 15°C',
    ],
  ];

  const body = rows.map((r) => [
    r.entrySeq > 1 ? `${r.date} (#${r.entrySeq})` : r.date,
    fmtDensCell(r.morningDensity),
    fmtDensCell(r.morningTemp),
    fmtDensCell(r.morningDensity15C),
    r.invoiceNumber || '',
    fmtDensCell(r.receiptQty),
    fmtDensCell(r.receiptObservedDensity),
    fmtDensCell(r.receiptTemp),
    fmtDensCell(r.receiptDensity15C),
    fmtDensCell(r.cashMemoDensity15C),
    r.densityDifference !== null
      ? `${r.densityDifference > 0 ? '+' : ''}${fmtDensCell(r.densityDifference)}`
      : '',
    fmtDensCell(r.afterDecantDensity),
    fmtDensCell(r.afterDecantTemp),
    fmtDensCell(r.afterDecantDensity15C),
  ]);

  autoTable(doc, {
    startY: 72,
    margin: { left: 18, right: 18, bottom: 28 },
    head,
    body,
    theme: 'grid',
    styles: {
      fontSize: 7.2,
      cellPadding: 3,
      halign: 'right',
      valign: 'middle',
      lineColor: [203, 213, 225],
      lineWidth: 0.45,
    },
    headStyles: {
      fillColor: [11, 25, 44],
      textColor: [255, 255, 255],
      fontStyle: 'bold',
      fontSize: 7.2,
      halign: 'center',
    },
    columnStyles: {
      0: { halign: 'left', cellWidth: 62 },
      4: { halign: 'left', cellWidth: 64 },
    },
    didDrawPage: (data) => {
      const pageH = doc.internal.pageSize.getHeight();
      doc.setFontSize(7.5);
      doc.setTextColor(71, 85, 105);
      doc.text(
        'Note (After Decantation Density): To be recorded after selling 50 litres.',
        18,
        pageH - 12
      );
      doc.text(`Page ${data.pageNumber}`, pageWidth - 55, pageH - 12);
    },
  });

  doc.save(opts.fileName);
}

export function exportBpclDensityExcel(
  rows: BpclDensityRow[],
  settings: BunkSettings,
  opts: {
    title: string;
    periodLabel: string;
    product: string;
    tankNo: string;
    fileName: string;
  }
): void {
  const sheetData: (string | number)[][] = [
    [`BHARAT PETROLEUM (BPCL) — DENSITY REGISTER`],
    [
      `Dealer Name & Location: ${settings.bunkName || 'Shridevi Agency'}, Velliyanai | Product: ${opts.product} | Tank No.: ${opts.tankNo} | Period: ${opts.periodLabel}`,
    ],
    [],
    [
      '1. Date',
      '2. Morning Density',
      '3. Morning Temp',
      '4. Morning Density @ 15°C',
      '5. Invoice Number',
      '6. Quantity (Litres)',
      '7. Receipt Observed Density',
      '8. Receipt Temp',
      '9. Receipt Density @ 15°C',
      '10. Cash Memo Density at 15°C',
      '11. Difference (Col 9 - Col 10)',
      '12. After Decant Observed Density',
      '13. After Decant Temp',
      '14. After Decant Density @ 15°C',
      '50L Sale Condition Met',
      'Remarks',
    ],
    ...rows.map((r) => [
      r.entrySeq > 1 ? `${r.date} (#${r.entrySeq})` : r.date,
      r.morningDensity ?? '',
      r.morningTemp ?? '',
      r.morningDensity15C ?? '',
      r.invoiceNumber || '',
      r.receiptQty ?? '',
      r.receiptObservedDensity ?? '',
      r.receiptTemp ?? '',
      r.receiptDensity15C ?? '',
      r.cashMemoDensity15C ?? '',
      r.densityDifference ?? '',
      r.afterDecantDensity ?? '',
      r.afterDecantTemp ?? '',
      r.afterDecantDensity15C ?? '',
      r.after50LitresSold ? 'Yes' : 'No',
      r.remarks || '',
    ]),
    [],
    ['Note (After Decantation Density): To be recorded after selling 50 litres.'],
  ];

  const wb = XLSX.utils.book_new();
  const ws = XLSX.utils.aoa_to_sheet(sheetData);
  ws['!cols'] = [
    { wch: 14 },
    { wch: 13 },
    { wch: 11 },
    { wch: 15 },
    { wch: 16 },
    { wch: 13 },
    { wch: 14 },
    { wch: 11 },
    { wch: 15 },
    { wch: 16 },
    { wch: 14 },
    { wch: 15 },
    { wch: 12 },
    { wch: 16 },
    { wch: 15 },
    { wch: 22 },
  ];
  XLSX.utils.book_append_sheet(wb, ws, 'BPCL Density Register');
  XLSX.writeFile(wb, opts.fileName);
}

export type { MaintenanceExpenseSummary };
