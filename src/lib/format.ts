const nf0 = new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 });
const nf1 = new Intl.NumberFormat('en-US', { maximumFractionDigits: 1 });
const compact = new Intl.NumberFormat('en-US', { notation: 'compact', maximumFractionDigits: 1 });

export const int = (n: number) => nf0.format(Math.round(n));
export const num1 = (n: number) => nf1.format(n);
export const compactNum = (n: number) => (Math.abs(n) < 10_000 ? int(n) : compact.format(n));

export function usd(n: number, opts: { cents?: boolean; compact?: boolean } = {}): string {
  if (!Number.isFinite(n)) return '—';
  const abs = Math.abs(n);
  const sign = n < 0 ? '−' : '';
  if (opts.compact && abs >= 100_000) return `${sign}$${compact.format(abs)}`;
  if (abs > 0 && abs < 1) return `${sign}$${abs.toFixed(2)}`;
  if (opts.cents && abs < 100) return `${sign}$${abs.toFixed(2)}`;
  return `${sign}$${nf0.format(abs)}`;
}

export function tokenAmount(n: number): string {
  if (n >= 1000) return nf0.format(n);
  if (n >= 1) return nf1.format(n);
  return n.toPrecision(2);
}

export const shortAddr = (a: string) => (a.length > 12 ? `${a.slice(0, 6)}…${a.slice(-4)}` : a);

const dateFmt = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
const dateShort = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
const monthFmt = new Intl.DateTimeFormat('en-GB', { month: 'long', year: 'numeric' });
const monthShort = new Intl.DateTimeFormat('en-GB', { month: 'short' });

export const date = (ts: number) => dateFmt.format(new Date(ts * 1000));
export const dateS = (ts: number) => dateShort.format(new Date(ts * 1000));
export const month = (ts: number) => monthFmt.format(new Date(ts * 1000));

/** "2023-10-04" (local calendar date) -> "4 October 2023" */
export function dayKey(key: string, short = false): string {
  const [y, m, d] = key.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  return (short ? dateShort : dateFmt).format(dt);
}

/** "2023-10" -> "October 2023" */
export function monthKeyLabel(key: string, short = false): string {
  const [y, m] = key.split('-').map(Number);
  const dt = new Date(y, m - 1, 1);
  return short ? `${monthShort.format(dt)} ${y}` : monthFmt.format(dt);
}

export function duration(days: number): string {
  if (days < 1) return 'less than a day';
  if (days < 45) return `${Math.round(days)} day${Math.round(days) === 1 ? '' : 's'}`;
  if (days < 365 * 1.5) return `${Math.round(days / 30.4)} months`;
  const y = days / 365.25;
  return `${nf1.format(y)} years`;
}

export const hourLabel = (h: number) => `${String(h).padStart(2, '0')}:00`;

export const plural = (n: number, word: string, pluralWord = `${word}s`) => `${int(n)} ${n === 1 ? word : pluralWord}`;
