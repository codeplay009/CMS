import { TIMEZONE } from './constants';

/**
 * Converts a rupee string or number to integer paise.
 * Avoids floating point issues by scaling strings accurately.
 */
export function rupeesToPaise(rupees: number | string): number {
  if (typeof rupees === 'number') {
    return Math.round(rupees * 100);
  }
  const cleanStr = rupees.replace(/,/g, '').trim();
  const num = parseFloat(cleanStr);
  if (isNaN(num)) return 0;
  return Math.round(num * 100);
}

/**
 * Converts integer paise to a float rupee value.
 */
export function paiseToRupees(paise: number): number {
  return (paise || 0) / 100;
}

/**
 * Formats integer paise into a standard Indian currency display string (e.g. ₹1,250.50).
 */
export function formatCurrency(paise: number, includeSymbol = true): string {
  const rupees = paiseToRupees(paise);
  const formatted = new Intl.NumberFormat('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(rupees);

  return includeSymbol ? `₹${formatted}` : formatted;
}

/**
 * Returns today's business date in Asia/Kolkata as YYYY-MM-DD (ISO standard for storage/indexing).
 */
export function getBusinessDate(date: Date = new Date()): string {
  const formatter = new Intl.DateTimeFormat('en-CA', {
    timeZone: TIMEZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  });
  return formatter.format(date); // outputs YYYY-MM-DD
}

/**
 * Formats a date string (YYYY-MM-DD or ISO string) into the standard Indian DD/MM/YYYY format for UI display.
 */
export function formatDateIndian(dateStr?: string | null): string {
  if (!dateStr) return '-';
  const clean = dateStr.trim();
  const match = clean.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (match) {
    const [, year, month, day] = match;
    return `${day}/${month}/${year}`;
  }
  try {
    const d = new Date(clean);
    if (isNaN(d.getTime())) return clean;
    const day = String(d.getDate()).padStart(2, '0');
    const month = String(d.getMonth() + 1).padStart(2, '0');
    const year = d.getFullYear();
    return `${day}/${month}/${year}`;
  } catch {
    return clean;
  }
}

/**
 * Formats an ISO date-time into Indian DD/MM/YYYY, hh:mm A format for UI display.
 */
export function formatDateTimeIndian(dateStr?: string | null): string {
  if (!dateStr) return '-';
  try {
    const d = new Date(dateStr);
    if (isNaN(d.getTime())) return formatDateIndian(dateStr);
    return new Intl.DateTimeFormat('en-IN', {
      timeZone: TIMEZONE,
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      hour12: true,
    }).format(d);
  } catch {
    return formatDateIndian(dateStr);
  }
}

/**
 * Checks if a given transaction date string falls on the current business date.
 */
export function isTodayBusinessDate(dateStr: string): boolean {
  const today = getBusinessDate();
  return dateStr.startsWith(today);
}
