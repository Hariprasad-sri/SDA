import {
  formatDateDDMMYYYY,
  getTodayIstDate,
  shiftCalendarDate,
} from '@shared/dates';

export { formatDateDDMMYYYY };

const inrFormatter = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

const inrCompactFormatter = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  minimumFractionDigits: 0,
  maximumFractionDigits: 0,
});

const numFormatter = new Intl.NumberFormat('en-IN', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

export function formatINR(amount: number, compact = false): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  return compact ? inrCompactFormatter.format(safe) : inrFormatter.format(safe);
}

export function formatLitres(litres: number): string {
  const safe = Number.isFinite(litres) ? litres : 0;
  return `${numFormatter.format(safe)} L`;
}

export function formatNum(val: number, decimals = 2): string {
  const safe = Number.isFinite(val) ? val : 0;
  return safe.toLocaleString('en-IN', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
}

export function getTodayDate(): string {
  return getTodayIstDate();
}

export function shiftDate(dateStr: string, deltaDays: number): string {
  return shiftCalendarDate(dateStr, deltaDays);
}

export function formatDateDisplay(dateStr: string): string {
  if (!dateStr) return '';
  const [y, m, d] = dateStr.split('-').map(Number);
  if (!y || !m || !d) return dateStr;
  const dt = new Date(Date.UTC(y, m - 1, d));
  if (Number.isNaN(dt.getTime())) return dateStr;
  const weekday = dt.toLocaleDateString('en-IN', {
    weekday: 'short',
    timeZone: 'UTC',
  });
  return `${weekday}, ${formatDateDDMMYYYY(dateStr)}`;
}

export function formatShortDate(dateStr: string): string {
  if (!dateStr) return '';
  const [y, m, d] = dateStr.split('-').map(Number);
  if (!y || !m || !d) return dateStr;
  const dt = new Date(Date.UTC(y, m - 1, d));
  if (Number.isNaN(dt.getTime())) return dateStr;
  return dt.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    timeZone: 'UTC',
  });
}

export function uid(prefix: string): string {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}
