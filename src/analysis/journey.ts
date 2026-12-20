import { getChain, type ChainId, type Family } from '../lib/chains.ts';
import type { GasPriceBook } from '../lib/prices.ts';
import type { ChainHistory, Tx, WalletData } from './types.ts';
import { pickArchetype, type Archetype } from './archetype.ts';

export interface ChainStats {
  chainId: ChainId;
  txs: number;
  failed: number;
  firstTs?: number;
  lastTs?: number;
  firstTx?: Tx;
  activeDays: number;
  activeMonths: number;
  gasNative: number;
  gasUsd: number;
  contracts: number;
  /** How far into the chain's life so far the wallet first showed up, 0–100. */
  earlyPct?: number;
  /** Days between the chain's first block and the wallet's first transaction on it. */
  chainAgeDays?: number;
  capped?: boolean;
  /** Only a count is known for this chain (no individual transactions). */
  countsOnly?: boolean;
  estimatedFees?: boolean;
}

export interface Located {
  chainId: ChainId;
  ts: number;
  tx?: Tx;
}

export interface YearStats {
  year: number;
  txs: number;
  gasUsd: number;
  byChain: Record<string, number>;
}

export interface Span {
  days: number;
  /** Local calendar dates, YYYY-MM-DD. */
  start: string;
  end: string;
}

export interface Journey {
  address: string;
  ens?: string;
  families: Family[];
  /** Every transaction counted, including chains where only a count is known. */
  totalTxs: number;
  /** Transactions with a timestamp, which the time-based stats use. */
  detailedTxs: number;
  failedTxs: number;
  failedGasUsd: number;
  chains: ChainStats[];
  first: Located;
  last: Located;
  spanDays: number;
  activeDays: number;
  activeWeeks: number;
  activeMonths: number;
  gasUsd: number;
  priciest?: Located & { usd: number };
  busiestDay?: { date: string; count: number; chainId: ChainId };
  years: YearStats[];
  /** Transactions per calendar month, keyed YYYY-MM. */
  months: Record<string, number>;
  /** Local hour of day, 0–23. */
  hours: number[];
  /** Monday = 0. */
  weekdays: number[];
  peakHour: number;
  nightShare: number;
  longestStreak: Span;
  longestGap: Span;
  uniqueContracts: number;
  deployments: number;
  topMethods: { method: string; count: number }[];
  topContracts: { chainId: ChainId; address: string; count: number }[];
  archetype: Archetype;
}

const DAY = 86400;
const pad = (n: number) => String(n).padStart(2, '0');

export function localDayKey(ts: number): string {
  const d = new Date(ts * 1000);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function localMonthKey(ts: number): string {
  const d = new Date(ts * 1000);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}`;
}

function localWeekKey(ts: number): string {
  const d = new Date(ts * 1000);
  const monday = new Date(d.getFullYear(), d.getMonth(), d.getDate() - ((d.getDay() + 6) % 7));
  return `${monday.getFullYear()}-${pad(monday.getMonth() + 1)}-${pad(monday.getDate())}`;
}

/** Day number in local time, so streaks follow the visitor's calendar. */
function localDayIndex(ts: number): number {
  const d = new Date(ts * 1000);
  return Math.round(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / (DAY * 1000));
}

function countBy<T>(items: T[], key: (t: T) => string): Map<string, number> {
  const m = new Map<string, number>();
  for (const it of items) {
    const k = key(it);
    m.set(k, (m.get(k) ?? 0) + 1);
  }
  return m;
}

function topN<K>(m: Map<K, number>, n: number): [K, number][] {
  return [...m.entries()].sort((a, b) => b[1] - a[1]).slice(0, n);
}

function earliness(firstTs: number, genesisTs: number | undefined, now: number): Pick<ChainStats, 'earlyPct' | 'chainAgeDays'> {
  if (!genesisTs || now <= genesisTs) return {};
  return {
    earlyPct: Math.max(0, Math.min(100, ((firstTs - genesisTs) / (now - genesisTs)) * 100)),
    chainAgeDays: Math.max(0, Math.floor((firstTs - genesisTs) / DAY)),
  };
}

/** Histories that hold any activity, merged per chain when several addresses share one. */
export function mergedHistories(data: WalletData): ChainHistory[] {
  const by = new Map<string, ChainHistory>();
  for (const h of data.chains) {
    if (h.status !== 'done' || (!h.txs.length && !h.aggregate?.total)) continue;
    const key = String(h.chainId);
    const prev = by.get(key);
    if (!prev) {
      by.set(key, { ...h, txs: [...h.txs] });
      continue;
    }
    prev.txs.push(...h.txs);
    prev.received += h.received;
    prev.capped = prev.capped || h.capped;
    if (h.aggregate) {
      const a = prev.aggregate ?? { total: 0 };
      const monthly = { ...(a.monthly ?? {}) };
      for (const [k, v] of Object.entries(h.aggregate.monthly ?? {})) monthly[k] = (monthly[k] ?? 0) + v;
      prev.aggregate = {
        total: a.total + h.aggregate.total,
        monthly,
        firstTs: Math.min(a.firstTs ?? Infinity, h.aggregate.firstTs ?? Infinity) || undefined,
        lastTs: Math.max(a.lastTs ?? 0, h.aggregate.lastTs ?? 0) || undefined,
      };
    }
  }
  for (const h of by.values()) h.txs.sort((a, b) => a.ts - b.ts);
  return [...by.values()];
}

/** Returns null when nothing was found on any chain we could read. */
export function buildJourney(data: WalletData, prices: GasPriceBook): Journey | null {
  const histories = mergedHistories(data);
  if (!histories.length) return null;
  const now = data.fetchedAt / 1000;

  const all: { chainId: ChainId; tx: Tx; usd: number }[] = [];
  const chains: ChainStats[] = [];
  const months: Record<string, number> = {};
  const yearsMap = new Map<number, YearStats>();
  const addToYear = (y: number, chainId: ChainId, n: number, usd = 0) => {
    const ys = yearsMap.get(y) ?? { year: y, txs: 0, gasUsd: 0, byChain: {} };
    ys.txs += n;
    ys.gasUsd += usd;
    ys.byChain[String(chainId)] = (ys.byChain[String(chainId)] ?? 0) + n;
    yearsMap.set(y, ys);
  };

  for (const h of histories) {
    const chain = getChain(h.chainId);
    if (!chain) continue;
    if (h.txs.length) {
      let gasNative = 0;
      let gasUsd = 0;
      let failed = 0;
      for (const tx of h.txs) {
        const usd = tx.fee * prices.at(chain.gas, tx.ts);
        gasNative += tx.fee;
        gasUsd += usd;
        if (tx.failed) failed++;
        all.push({ chainId: chain.id, tx, usd });
        const mk = localMonthKey(tx.ts);
        months[mk] = (months[mk] ?? 0) + 1;
        addToYear(new Date(tx.ts * 1000).getFullYear(), chain.id, 1, usd);
      }
      const first = h.txs[0];
      chains.push({
        chainId: chain.id,
        txs: h.txs.length,
        failed,
        firstTs: first.ts,
        lastTs: h.txs[h.txs.length - 1].ts,
        firstTx: first,
        activeDays: new Set(h.txs.map((t) => localDayKey(t.ts))).size,
        activeMonths: new Set(h.txs.map((t) => localMonthKey(t.ts))).size,
        gasNative,
        gasUsd,
        contracts: new Set(h.txs.map((t) => t.to).filter(Boolean)).size,
        ...earliness(first.ts, h.genesisTs, now),
        capped: h.capped,
        estimatedFees: h.estimatedFees,
      });
    } else if (h.aggregate) {
      const a = h.aggregate;
      for (const [k, v] of Object.entries(a.monthly ?? {})) {
        if (!v) continue;
        months[k] = (months[k] ?? 0) + v;
        addToYear(Number(k.slice(0, 4)), chain.id, v);
      }
      // Counts without dates still belong in the totals; park them in the latest year.
      const dated = Object.values(a.monthly ?? {}).reduce((s, v) => s + v, 0);
      if (a.total > dated) addToYear(new Date((a.lastTs ?? now) * 1000).getFullYear(), chain.id, a.total - dated);
      chains.push({
        chainId: chain.id,
        txs: a.total,
        failed: 0,
        firstTs: a.firstTs,
        lastTs: a.lastTs,
        activeDays: 0,
        activeMonths: Object.values(a.monthly ?? {}).filter((v) => v > 0).length,
        gasNative: 0,
        gasUsd: 0,
        contracts: 0,
        ...(a.firstTs ? earliness(a.firstTs, h.genesisTs, now) : {}),
        countsOnly: true,
      });
    }
  }
  if (!chains.length) return null;

  chains.sort((a, b) => b.txs - a.txs || (a.firstTs ?? Infinity) - (b.firstTs ?? Infinity));
  all.sort((a, b) => a.tx.ts - b.tx.ts);

  // First and last activity, from transactions where we have them, else from aggregates.
  const dated: Located[] = [
    ...(all.length ? [{ chainId: all[0].chainId, ts: all[0].tx.ts, tx: all[0].tx }] : []),
    ...chains.filter((c) => c.countsOnly && c.firstTs).map((c) => ({ chainId: c.chainId, ts: c.firstTs! })),
  ];
  const lastDated: Located[] = [
    ...(all.length ? [{ chainId: all[all.length - 1].chainId, ts: all[all.length - 1].tx.ts, tx: all[all.length - 1].tx }] : []),
    ...chains.filter((c) => c.countsOnly && c.lastTs).map((c) => ({ chainId: c.chainId, ts: c.lastTs! })),
  ];
  const first = dated.sort((a, b) => a.ts - b.ts)[0] ?? { chainId: chains[0].chainId, ts: now };
  const last = lastDated.sort((a, b) => b.ts - a.ts)[0] ?? first;

  const years: YearStats[] = [];
  const ys = [...yearsMap.keys()];
  const firstYear = Math.min(new Date(first.ts * 1000).getFullYear(), ...ys);
  const lastYear = Math.max(new Date(last.ts * 1000).getFullYear(), ...ys);
  for (let y = firstYear; y <= lastYear; y++) years.push(yearsMap.get(y) ?? { year: y, txs: 0, gasUsd: 0, byChain: {} });

  const hours = Array(24).fill(0) as number[];
  const weekdays = Array(7).fill(0) as number[];
  for (const e of all) {
    const d = new Date(e.tx.ts * 1000);
    hours[d.getHours()]++;
    weekdays[(d.getDay() + 6) % 7]++;
  }
  const peakHour = hours.indexOf(Math.max(...hours));
  const night = hours.slice(0, 6).reduce((s, n) => s + n, 0);

  const dayCounts = countBy(all, (e) => localDayKey(e.tx.ts));
  let busiestDay: Journey['busiestDay'];
  if (all.length) {
    const [date, count] = topN(dayCounts, 1)[0];
    const [chainKey] = topN(
      countBy(
        all.filter((e) => localDayKey(e.tx.ts) === date),
        (e) => String(e.chainId),
      ),
      1,
    )[0];
    busiestDay = { date, count, chainId: getChain(chainKey)?.id ?? chainKey };
  }

  // Streaks and gaps over distinct local days.
  const dayIdx = [...new Set(all.map((e) => localDayIndex(e.tx.ts)))].sort((a, b) => a - b);
  const dayKey = (idx: number) => new Date(idx * DAY * 1000).toISOString().slice(0, 10);
  let streak = { days: dayIdx.length ? 1 : 0, start: dayIdx[0] ?? 0, end: dayIdx[0] ?? 0 };
  let gap = { days: 0, start: dayIdx[0] ?? 0, end: dayIdx[0] ?? 0 };
  let runStart = dayIdx[0];
  for (let i = 1; i < dayIdx.length; i++) {
    const diff = dayIdx[i] - dayIdx[i - 1];
    if (diff === 1) {
      const len = dayIdx[i] - runStart + 1;
      if (len > streak.days) streak = { days: len, start: runStart, end: dayIdx[i] };
    } else {
      runStart = dayIdx[i];
      if (diff - 1 > gap.days) gap = { days: diff - 1, start: dayIdx[i - 1], end: dayIdx[i] };
    }
  }
  const toSpan = (s: { days: number; start: number; end: number }): Span => ({ days: s.days, start: dayKey(s.start), end: dayKey(s.end) });

  const priciestEntry = all.reduce<(typeof all)[number] | undefined>((best, e) => (!best || e.usd > best.usd ? e : best), undefined);
  const failedEntries = all.filter((e) => e.tx.failed);
  const withTarget = all.filter((e) => e.tx.to && getChain(e.chainId)?.family === 'evm');
  const contractCounts = countBy(withTarget, (e) => `${e.chainId}|${e.tx.to}`);
  const methodCounts = countBy(
    all.filter((e) => e.tx.method && (e.tx.to || !e.tx.method.startsWith('0x'))),
    (e) => e.tx.method,
  );
  const totalTxs = chains.reduce((s, c) => s + c.txs, 0);

  const journey: Omit<Journey, 'archetype'> = {
    address: data.address,
    ens: data.ens,
    families: [...new Set(chains.map((c) => getChain(c.chainId)!.family))],
    totalTxs,
    detailedTxs: all.length,
    failedTxs: failedEntries.length,
    failedGasUsd: failedEntries.reduce((s, e) => s + e.usd, 0),
    chains,
    first,
    last,
    spanDays: Math.max(1, Math.round((last.ts - first.ts) / DAY)),
    activeDays: dayCounts.size,
    activeWeeks: new Set(all.map((e) => localWeekKey(e.tx.ts))).size,
    activeMonths: Object.keys(months).length,
    gasUsd: all.reduce((s, e) => s + e.usd, 0),
    priciest: priciestEntry ? { chainId: priciestEntry.chainId, ts: priciestEntry.tx.ts, tx: priciestEntry.tx, usd: priciestEntry.usd } : undefined,
    busiestDay,
    years,
    months,
    hours,
    weekdays,
    peakHour,
    nightShare: all.length ? night / all.length : 0,
    longestStreak: toSpan(streak),
    longestGap: toSpan(gap),
    uniqueContracts: new Set(withTarget.map((e) => `${e.chainId}|${e.tx.to}`)).size,
    deployments: all.filter((e) => !e.tx.to && getChain(e.chainId)?.family === 'evm').length,
    topMethods: topN(methodCounts, 6).map(([method, count]) => ({ method, count })),
    topContracts: topN(contractCounts, 5).map(([k, count]) => {
      const [chainKey, address] = k.split('|');
      return { chainId: getChain(chainKey)?.id ?? chainKey, address, count };
    }),
  };

  return { ...journey, archetype: pickArchetype(journey) };
}

/** Months between the first and last activity, inclusive, keyed YYYY-MM. */
export function monthRange(from: number, to: number): string[] {
  const out: string[] = [];
  const a = new Date(from * 1000);
  const b = new Date(to * 1000);
  const d = new Date(a.getFullYear(), a.getMonth(), 1);
  while (d <= b) {
    out.push(`${d.getFullYear()}-${pad(d.getMonth() + 1)}`);
    d.setMonth(d.getMonth() + 1);
  }
  return out;
}
