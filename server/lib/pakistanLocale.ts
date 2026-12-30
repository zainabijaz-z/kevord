export const PAKISTAN_TIMEZONE = 'Asia/Karachi';
export const PAKISTAN_LOCALE = 'en-PK';
export const PAKISTAN_CURRENCY = 'PKR';
export const PAKISTAN_COUNTRY = 'Pakistan';
export const DEFAULT_JOB_RATE_LABEL = 'PKR 50,000';

export function formatPkr(amount: number): string {
  const safe = Number.isFinite(amount) ? Math.round(amount) : 0;
  return `${PAKISTAN_CURRENCY} ${safe.toLocaleString(PAKISTAN_LOCALE)}`;
}

export function formatPkDate(
  value: Date | string | number,
  options: Intl.DateTimeFormatOptions = {day: '2-digit', month: 'short'}
): string {
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return String(value ?? '');
  return date.toLocaleDateString(PAKISTAN_LOCALE, {
    ...options,
    timeZone: PAKISTAN_TIMEZONE,
  });
}

export function formatPkDateTime(
  value: Date | string | number,
  options: Intl.DateTimeFormatOptions = {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  }
): string {
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return String(value ?? '');
  return `${date.toLocaleString(PAKISTAN_LOCALE, {
    ...options,
    timeZone: PAKISTAN_TIMEZONE,
  })} PKT`;
}

export function formatRelativeTimePk(isoDate?: string): string {
  if (!isoDate) return 'Just now';
  const ts = Date.parse(isoDate);
  if (!Number.isFinite(ts)) return 'Just now';
  const diffSec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (diffSec < 60) return 'Just now';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHours = Math.floor(diffMin / 60);
  if (diffHours < 24) return `${diffHours}h ago`;
  const diffDays = Math.floor(diffHours / 24);
  if (diffDays === 1) return 'Yesterday';
  if (diffDays < 7) return `${diffDays}d ago`;
  return formatPkDate(ts, {day: '2-digit', month: 'short'});
}
