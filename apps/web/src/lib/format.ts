/** Euro amounts are cents, shown the Dutch way: "€ 12,50". Orders from an earlier market may carry a legacy currency code. */
export function formatMoney(amount: number, currency: string = 'EUR') {
  if (currency !== 'EUR') return `${new Intl.NumberFormat('nl-NL').format(amount)} ${currency}`;
  return new Intl.NumberFormat('nl-NL', { style: 'currency', currency: 'EUR' }).format(amount / 100);
}

export function formatCompactEur(cents: number) {
  return new Intl.NumberFormat('nl-NL', { style: 'currency', currency: 'EUR', notation: cents >= 1_000_000 ? 'compact' : 'standard', maximumFractionDigits: cents >= 1_000_000 ? 1 : 0 }).format(cents / 100);
}

export function formatDuration(sec: number) {
  const h = Math.floor(sec / 3600);
  const m = Math.round((sec % 3600) / 60);
  if (h > 0) return m > 0 ? `${h}h ${m}m` : `${h}h`;
  return `${Math.max(1, m)}m`;
}

export function formatClock(sec: number) {
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${String(s).padStart(2, '0')}`;
}

export function formatDate(iso: string, locale: 'nl' | 'en' = 'nl') {
  return new Intl.DateTimeFormat(locale === 'en' ? 'en-GB' : 'nl-NL', { day: 'numeric', month: 'short', year: 'numeric' }).format(new Date(iso));
}

export function formatNumber(n: number) {
  return new Intl.NumberFormat('en-US', { notation: n >= 10_000 ? 'compact' : 'standard', maximumFractionDigits: 1 }).format(n);
}

export function initials(name: string) {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]!.toUpperCase())
    .join('');
}
