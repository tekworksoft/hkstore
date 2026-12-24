let currency = 'USD';
let locale = 'en-US';
const moneyCache = new Map<string, Intl.NumberFormat>();

export function configureLocale(next: { currency?: string; locale?: string }) {
  if (next.currency) currency = next.currency;
  if (next.locale) locale = next.locale;
}

export function money(amount: number | null | undefined, code = currency) {
  const key = `${locale}:${code}`;
  let formatter = moneyCache.get(key);
  if (!formatter) {
    formatter = new Intl.NumberFormat(locale, { style: 'currency', currency: code });
    moneyCache.set(key, formatter);
  }
  return formatter.format(amount ?? 0);
}

export function date(value: string | Date | null | undefined, options: Intl.DateTimeFormatOptions = { dateStyle: 'medium' }) {
  if (!value) return '—';
  return new Intl.DateTimeFormat(locale, options).format(new Date(value));
}

export function dateTime(value: string | Date | null | undefined) {
  return date(value, { dateStyle: 'medium', timeStyle: 'short' });
}

export function number(value: number | null | undefined, options?: Intl.NumberFormatOptions) {
  return new Intl.NumberFormat(locale, options).format(value ?? 0);
}

export function percentOff(price: number, compareAt?: number | null) {
  if (!compareAt || compareAt <= price) return 0;
  return Math.round(((compareAt - price) / compareAt) * 100);
}

export function humanize(value: string | null | undefined) {
  if (!value) return '';
  const text = value.replace(/_/g, ' ');
  return text.charAt(0).toUpperCase() + text.slice(1);
}

export function toCamel<T extends Record<string, unknown>>(row: T): Record<string, unknown> {
  return Object.fromEntries(Object.entries(row).map(([k, v]) => [k.replace(/_([a-z])/g, (_, c: string) => c.toUpperCase()), v]));
}

export function hashHue(input: string) {
  let hash = 0;
  for (let i = 0; i < input.length; i++) hash = (hash * 31 + input.charCodeAt(i)) | 0;
  return Math.abs(hash) % 360;
}

export function period(days: number) {
  if (days >= 28 && days <= 31) return 'month';
  if (days >= 89 && days <= 92) return '3 months';
  if (days >= 180 && days <= 184) return '6 months';
  if (days >= 365 && days <= 366) return 'year';
  if (days % 7 === 0 && days < 28) return days === 7 ? 'week' : `${days / 7} weeks`;
  return `${days} days`;
}

export function isYearly(plan: { duration_days: number }) {
  return plan.duration_days >= 360;
}

export function planBaseName(name: string) {
  return name.replace(/\s+(yearly|annual|annually)$/i, '');
}

export function yearlySaving<T extends { name: string; price: number; duration_days: number; is_trial?: boolean }>(plan: T, plans: T[]) {
  if (!isYearly(plan)) return null;
  const monthly = plans.find((p) => !isYearly(p) && !p.is_trial && planBaseName(p.name) === planBaseName(plan.name) && p.duration_days >= 28 && p.duration_days <= 31);
  if (!monthly) return null;
  const saving = Number(monthly.price) * 12 - Number(plan.price);
  return saving > 0 ? { saving, perMonth: Math.round(Number(plan.price) / 12) } : null;
}
