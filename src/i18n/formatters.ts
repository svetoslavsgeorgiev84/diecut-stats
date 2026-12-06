import type { Locale } from '../types/production';

function getIntlLocale(locale: Locale): string {
  return locale === 'bg' ? 'bg-BG' : 'en-GB';
}

export function formatInteger(value: number | null, locale: Locale, fallback = '—'): string {
  if (value === null || !Number.isFinite(value)) {
    return fallback;
  }
  return new Intl.NumberFormat(getIntlLocale(locale), {
    maximumFractionDigits: 0,
  }).format(Math.round(value));
}

export function formatDecimal(
  value: number | null,
  locale: Locale,
  fractionDigits = 2,
  fallback = '—'
): string {
  if (value === null || !Number.isFinite(value)) {
    return fallback;
  }
  return new Intl.NumberFormat(getIntlLocale(locale), {
    minimumFractionDigits: fractionDigits,
    maximumFractionDigits: fractionDigits,
  }).format(value);
}

export function formatDate(date: Date | null, locale: Locale, fallback = '—'): string {
  if (!date || Number.isNaN(date.getTime())) {
    return fallback;
  }
  return new Intl.DateTimeFormat(getIntlLocale(locale), {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(date);
}

export function formatMonthLabel(monthKey: string, locale: Locale): string {
  const parts = monthKey.split('-');
  const yearStr = parts[0];
  const monthStr = parts[1];
  if (!yearStr || !monthStr) {
    return monthKey;
  }
  const year = Number.parseInt(yearStr, 10);
  const month = Number.parseInt(monthStr, 10);
  if (!Number.isFinite(year) || !Number.isFinite(month) || month < 1 || month > 12) {
    return monthKey;
  }
  const date = new Date(Date.UTC(year, month - 1, 1));
  const formatted = new Intl.DateTimeFormat(getIntlLocale(locale), {
    year: 'numeric',
    month: 'short',
    timeZone: 'UTC',
  }).format(date);
  return formatted.charAt(0).toUpperCase() + formatted.slice(1);
}

export function formatHoursAsClock(hours: number | null, fallback = '—'): string {
  if (hours === null || !Number.isFinite(hours) || hours < 0) {
    return fallback;
  }
  const totalMinutes = Math.round(hours * 60);
  const h = Math.floor(totalMinutes / 60);
  const m = totalMinutes % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}
