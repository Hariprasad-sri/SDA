/**
 * Shared IST (Asia/Kolkata) & Pure Calendar Date Utilities.
 *
 * Rules:
 * - Never convert date-only strings (YYYY-MM-DD) through UTC `toISOString()`.
 * - All "today" lookups use the Asia/Kolkata (IST) calendar date.
 * - All date arithmetic operates on pure calendar year/month/day integers.
 * - Storage format: YYYY-MM-DD
 * - Display format: DD-MM-YYYY
 */

export const IST_TIMEZONE = 'Asia/Kolkata';

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

export function isValidIsoDate(val: string): boolean {
  return ISO_DATE_RE.test(val);
}

/**
 * Returns today's calendar date in Asia/Kolkata (IST) as YYYY-MM-DD.
 */
export function getTodayIstDate(now: Date = new Date()): string {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: IST_TIMEZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(now);

  const year = parts.find((p) => p.type === 'year')?.value ?? '2026';
  const month = parts.find((p) => p.type === 'month')?.value ?? '01';
  const day = parts.find((p) => p.type === 'day')?.value ?? '01';
  return `${year}-${month}-${day}`;
}

/**
 * Returns current year, month (1..12), and YYYY-MM in Asia/Kolkata (IST).
 */
export function getCurrentIstYearMonth(now: Date = new Date()): {
  year: number;
  month: number;
  ym: string;
} {
  const iso = getTodayIstDate(now);
  const year = Number(iso.slice(0, 4));
  const month = Number(iso.slice(5, 7));
  return { year, month, ym: iso.slice(0, 7) };
}

/**
 * Pure calendar day shift on a YYYY-MM-DD string.
 * Immune to local timezone and DST offsets.
 */
export function shiftCalendarDate(isoDate: string, deltaDays: number): string {
  if (!isValidIsoDate(isoDate)) return isoDate;
  const [y, m, d] = isoDate.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + deltaDays));
  const yy = String(dt.getUTCFullYear()).padStart(4, '0');
  const mm = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(dt.getUTCDate()).padStart(2, '0');
  return `${yy}-${mm}-${dd}`;
}

/**
 * Pure calendar days in a given (year, month 1..12).
 */
export function daysInCalendarMonth(year: number, month: number): number {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

/**
 * Pure string format: YYYY-MM-DD -> DD-MM-YYYY (zero Date parsing / timezone risk).
 */
export function formatDateDDMMYYYY(isoDate: string): string {
  if (!isoDate) return '';
  if (!isValidIsoDate(isoDate)) return isoDate;
  const [y, m, d] = isoDate.split('-');
  return `${d}-${m}-${y}`;
}
