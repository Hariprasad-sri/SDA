import { db, getSettings, saveDailyRecord } from './db.js';
import { calculateDailySummary, round2 } from '../shared/calculations.js';
import type { DailyAccountRecord } from '../shared/types.js';

function formatDateOffset(daysAgo: number): string {
  const d = new Date();
  d.setDate(d.getDate() - daysAgo);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function seedDemoDataIfEmpty(force = false): number {
  const countRow = db.prepare('SELECT COUNT(*) as cnt FROM daily_accounts').get() as { cnt: number };
  if (!force && countRow.cnt > 0) return 0;

  const settings = getSettings();
  const msPrice = settings.defaultMsPrice;
  const hsdPrice = settings.defaultHsdPrice;
  const twoTRate = settings.defaultTwoTRate;
  const adBlueRate = settings.defaultAdBlueRate || 62;

  let msMeters = [142510.5, 118420.0, 96315.2, 84210.8];
  let hsdMeters = [265120.0, 241890.4, 198430.6, 172310.2];
  let twoTStock = 480;
  let adBlueStock = 420;

  let prevUpiPending = 112450;
  let prevCardPending = 46800;

  const dayProfiles = [
    { msL: [610, 540, 495, 430], hsdL: [840, 790, 680, 620], twoT: 36, adBlueSold: 45, adBlueRec: 0, ufill: 14500, diff: 0, note: 'All pumps balanced. Routine morning dip checked.' },
    { msL: [645, 580, 510, 455], hsdL: [910, 825, 710, 650], twoT: 42, adBlueSold: 55, adBlueRec: 0, ufill: 16200, diff: 180, note: 'Minor ₹180 cash shortage on shift 2.' },
    { msL: [590, 520, 480, 415], hsdL: [870, 810, 695, 600], twoT: 34, adBlueSold: 40, adBlueRec: 0, ufill: 12800, diff: -120, note: '₹120 excess cash reconciled in closing drawer.' },
    { msL: [680, 610, 550, 490], hsdL: [960, 880, 745, 690], twoT: 48, adBlueSold: 65, adBlueRec: 200, ufill: 19400, diff: 0, note: 'Weekend high highway traffic. AdBlue 200L replenished.' },
    { msL: [715, 635, 575, 505], hsdL: [920, 845, 730, 670], twoT: 51, adBlueSold: 60, adBlueRec: 0, ufill: 17500, diff: 240, note: 'Shortage noted; attendant notified.' },
    { msL: [605, 550, 490, 440], hsdL: [860, 785, 690, 615], twoT: 38, adBlueSold: 50, adBlueRec: 0, ufill: 15100, diff: 0, note: 'Electricity bill paid via Bank. Accounts matched.' },
    { msL: [630, 565, 525, 460], hsdL: [895, 830, 715, 645], twoT: 40, adBlueSold: 55, adBlueRec: 0, ufill: 16800, diff: -95, note: 'Small excess ₹95. Pine Labs batch settled on time.' },
    { msL: [665, 590, 535, 475], hsdL: [940, 865, 760, 685], twoT: 45, adBlueSold: 70, adBlueRec: 0, ufill: 18200, diff: 0, note: 'Tanker decanting verified. All collections matched.' },
    { msL: [640, 575, 515, 450], hsdL: [905, 820, 725, 660], twoT: 39, adBlueSold: 65, adBlueRec: 0, ufill: 15600, diff: 150, note: 'PhonePe settlement credited. ₹150 cash shortage.' },
    { msL: [655, 585, 530, 470], hsdL: [915, 840, 735, 675], twoT: 44, adBlueSold: 55, adBlueRec: 0, ufill: 17200, diff: 0, note: 'Current business day active accounts.' },
  ];

  const creditCustomers = [
    { name: 'Sri Balaji Logistics', vehicle: 'KA-01-AG-4421' },
    { name: 'VRL Highway Carriers', vehicle: 'KA-25-C-8812' },
    { name: 'Nandi Infra Projects', vehicle: 'KA-04-MN-2290' },
    { name: 'Kaveri Earthmovers', vehicle: 'KA-51-B-7740' },
  ];

  let count = 0;

  dayProfiles.forEach((p, idx) => {
    const daysAgo = dayProfiles.length - 1 - idx;
    const date = formatDateOffset(daysAgo);

    const msNozzles = msMeters.map((open, nIdx) => {
      const close = round2(open + p.msL[nIdx]);
      msMeters[nIdx] = close;
      return {
        nozzleCode: `MS ${nIdx + 1}`,
        fuelType: 'MS' as const,
        openingMeter: open,
        closingMeter: close,
        pricePerLitre: msPrice,
      };
    });

    const hsdNozzles = hsdMeters.map((open, nIdx) => {
      const close = round2(open + p.hsdL[nIdx]);
      hsdMeters[nIdx] = close;
      return {
        nozzleCode: `HSD ${nIdx + 1}`,
        fuelType: 'HSD' as const,
        openingMeter: open,
        closingMeter: close,
        pricePerLitre: hsdPrice,
      };
    });

    const twoTOpening = twoTStock;
    const twoTClosing = Math.max(20, twoTStock - p.twoT);
    twoTStock = twoTClosing < 80 ? twoTClosing + 350 : twoTClosing;

    const adBlueOpening = adBlueStock;
    const adBlueAvail = adBlueOpening + p.adBlueRec;
    const adBlueClosing = Math.max(40, adBlueAvail - p.adBlueSold);
    adBlueStock = adBlueClosing;

    const cust1 = creditCustomers[idx % creditCustomers.length];
    const cust2 = creditCustomers[(idx + 1) % creditCustomers.length];

    const creditBills = [
      {
        id: `${date}-cb-1`,
        date,
        customerName: cust1.name,
        vehicleNumber: cust1.vehicle,
        billNumber: `CB-${202600 + idx * 2 + 1}`,
        fuelType: 'HSD' as const,
        quantity: 120 + (idx % 3) * 30,
        ratePerLitre: hsdPrice,
        amountReceived: idx < 4 ? round2((120 + (idx % 3) * 30) * hsdPrice) : idx % 2 === 0 ? 5000 : 0,
        remarks: idx < 4 ? 'Settled via NEFT' : 'Monthly credit cycle',
      },
      ...(idx % 2 === 1
        ? [
            {
              id: `${date}-cb-2`,
              date,
              customerName: cust2.name,
              vehicleNumber: cust2.vehicle,
              billNumber: `CB-${202600 + idx * 2 + 2}`,
              fuelType: 'MS' as const,
              quantity: 45,
              ratePerLitre: msPrice,
              amountReceived: idx < 3 ? round2(45 * msPrice) : 0,
              remarks: 'Signed credit slip on counter',
            },
          ]
        : []),
    ];

    const alpEntries = [
      {
        id: `${date}-alp-1`,
        date,
        customerName: idx % 2 === 0 ? 'Deccan Fleet ALP' : 'SRS Travels ALP',
        vehicleNumber: idx % 2 === 0 ? 'KA-01-F-9012' : 'KA-02-AB-5510',
        billNumber: `ALP-${501 + idx}`,
        fuelType: 'HSD' as const,
        quantity: 80 + (idx % 4) * 15,
        ratePerLitre: hsdPrice,
        amountReceived: round2((80 + (idx % 4) * 15) * hsdPrice),
        paymentMode: (idx % 3 === 0 ? 'UPI' : idx % 3 === 1 ? 'Cash' : 'Card') as 'UPI' | 'Cash' | 'Card',
        remarks: 'ALP direct fleet billing',
      },
    ];

    const lubricants = [
      {
        id: `${date}-lub-1`,
        productName: 'MAK 4T Plus 20W-40 (900ml)',
        openingStock: 24,
        closingStock: 24 - (3 + (idx % 3)),
        quantitySold: 3 + (idx % 3),
        rate: 385,
      },
      {
        id: `${date}-lub-2`,
        productName: 'Diesel Engine Oil 15W-40 (1L)',
        openingStock: 18,
        closingStock: 18 - (2 + (idx % 2)),
        quantitySold: 2 + (idx % 2),
        rate: 440,
      },
      {
        id: `${date}-lub-3`,
        productName: 'Distilled Battery Water (1L)',
        openingStock: 30,
        closingStock: 30 - (4 + (idx % 4)),
        quantitySold: 4 + (idx % 4),
        rate: 45,
      },
    ];

    const expenses = [
      {
        id: `${date}-exp-1`,
        date,
        category: 'Tea / Food' as const,
        description: 'Morning & evening shift staff tea and snacks',
        amount: 420 + (idx % 3) * 40,
        paymentMode: 'Cash' as const,
        remarks: 'Paid from counter cash',
      },
      {
        id: `${date}-exp-2`,
        date,
        category: 'Bunk Expenses' as const,
        description: 'Cleaning supplies, thermal paper rolls & stationery',
        amount: 350 + (idx % 2) * 150,
        paymentMode: 'Cash' as const,
        remarks: 'POS rolls & housekeeping',
      },
      ...(idx % 3 === 0
        ? [
            {
              id: `${date}-exp-3`,
              date,
              category: 'Maintenance' as const,
              description: 'Nozzle hose calibration & air compressor service',
              amount: 1450,
              paymentMode: 'UPI' as const,
              remarks: 'Technician paid via PhonePe',
            },
          ]
        : []),
      ...(idx === 5
        ? [
            {
              id: `${date}-exp-4`,
              date,
              category: 'Electricity' as const,
              description: 'BESCOM monthly bunk power bill',
              amount: 14800,
              paymentMode: 'Bank' as const,
              remarks: 'NEFT bank debit',
            },
          ]
        : []),
      ...(idx === 2 || idx === 8
        ? [
            {
              id: `${date}-exp-5`,
              date,
              category: 'Staff Salary' as const,
              description: 'Pump attendants weekly advance',
              amount: 4500,
              paymentMode: 'Cash' as const,
              remarks: 'Signed voucher on file',
            },
          ]
        : []),
    ];

    const draft: DailyAccountRecord = {
      date,
      msNozzles,
      hsdNozzles,
      twoTOil: {
        openingStock: twoTOpening,
        closingStock: twoTClosing,
        soldQuantity: twoTOpening - twoTClosing,
        entryMode: 'stock',
        rate: twoTRate,
      },
      lubricants,
      creditBills,
      alpEntries,
      adBlue: {
        date,
        openingStock: adBlueOpening,
        stockReceived: p.adBlueRec,
        closingStock: adBlueClosing,
        rate: adBlueRate,
        paymentMode: idx % 4 === 0 ? 'UPI' : 'Cash',
        remarks: p.adBlueRec > 0 ? 'Replenished 200L drum' : 'Regular highway truck sales',
      },
      expenses,
      ufillEntries: [
        {
          id: `${date}-ufill-1`,
          date,
          amount: p.ufill,
          referenceNumber: `UF${date.replace(/-/g, '')}01`,
          remarks: 'BPCL UFill automated digital voucher batch',
        },
      ],
      otherReceipts:
        idx % 4 === 0
          ? [
              {
                id: `${date}-oth-1`,
                description: 'Old Credit Recovery – Lakshmi Transports',
                amount: 6500,
                referenceNumber: `FLT-${1020 + idx}`,
                remarks: 'Prior month recovery',
              },
            ]
          : [],
      cashSales: 0,
      pineLabs: {
        yesterdayCardSales: prevCardPending,
        yesterdayCardReceived: round2(prevCardPending - (idx === 7 ? 1200 : 0)),
        todayCardSales: 0,
        todayCardReceived: 0,
        charges: 0,
        remarks: 'T+1 Pine Labs POS auto settlement',
      },
      phonePe: {
        yesterdayUpiSales: prevUpiPending,
        yesterdayUpiReceived: round2(prevUpiPending - (idx === 8 ? 2450 : 0)),
        todayUpiSales: 0,
        todayUpiReceived: 0,
        charges: 0,
        remarks: 'PhonePe Business QR settlement',
      },
      closingRemarks: p.note,
      isClosed: daysAgo > 0,
    };

    const preCalc = calculateDailySummary(draft, settings.adBlueLowStockThreshold);
    const totalSales = preCalc.totalSales;

    const todayUpiSales = round2(Math.round((totalSales * 0.26) / 10) * 10);
    const todayCardSales = round2(Math.round((totalSales * 0.13) / 10) * 10);
    const alreadyAccounted =
      preCalc.totalOtherCollection +
      preCalc.creditCollectionReceivedToday +
      preCalc.totalAlpReceived +
      preCalc.totalPendingCreditToday;
    const cashSales = round2(
      totalSales - todayUpiSales - todayCardSales - alreadyAccounted - p.diff
    );

    draft.phonePe.todayUpiSales = todayUpiSales;
    draft.pineLabs.todayCardSales = todayCardSales;
    draft.cashSales = Math.max(0, cashSales);

    const saved = saveDailyRecord(draft);
    const finalSummary = calculateDailySummary(saved, settings.adBlueLowStockThreshold);
    prevUpiPending = Math.max(0, finalSummary.totalUpiPending);
    prevCardPending = Math.max(0, finalSummary.totalCardPending);
    count++;
  });

  return count;
}
