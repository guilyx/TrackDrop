import { CHAIN_BY_ID, type Chain } from '../lib/chains.ts';
import type { GasPriceBook } from '../lib/prices.ts';
import type { ChainHistory, Tx, WalletData } from './types.ts';
import { pickArchetype, type Archetype } from './archetype.ts';

export interface ChainStats {
  chainId: number;
  txs: number;
  failed: number;
  first: Tx;
  last: Tx;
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
}

export interface Located {
  chainId: number;
  tx: Tx;
}

export interface YearStats {
  year: number;
  txs: number;
  gasUsd: number;
  byChain: Record<number, number>;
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
  totalTxs: number;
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
  priciest: Located & { usd: number };
  busiestDay: { date: string; count: number; chainId: number };
  years: YearStats[];
  /** Transactions per local calendar month, keyed YYYY-MM. */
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
  topContracts: { chainId: number; address: string; count: number }[];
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

export function activeHistories(data: WalletData): ChainHistory[] {
  return data.chains.filter((c) => c.status === 'done' && c.txs.length > 0);
}

/** Returns null when the wallet never sent a transaction on any chain we could read. */
export function buildJourney(data: WalletData, prices: GasPriceBook): Journey | null {
  const histories = activeHistories(data);
  if (!histories.length) return null;

  const all: { chainId: number; tx: Tx; gas: Chain['gas']; usd: number }[] = [];
  const chains: ChainStats[] = [];

  for (const h of histories) {
    const chain = CHAIN_BY_ID.get(h.chainId);
    if (!chain) continue;
    let gasNative = 0;
    let gasUsd = 0;
    let failed = 0;
    for (const tx of h.txs) {
      const usd = tx.fee * prices.at(chain.gas, tx.ts);
      gasNative += tx.fee;
      gasUsd += usd;
      if (tx.failed) failed++;
      all.push({ chainId: h.chainId, tx, gas: chain.gas, usd });
    }
    const first = h.txs[0];
    chains.push({
      chainId: h.chainId,
      txs: h.txs.length,
      failed,
      first,
      last: h.txs[h.txs.length - 1],
      activeDays: new Set(h.txs.map((t) => localDayKey(t.ts))).size,
      activeMonths: new Set(h.txs.map((t) => localMonthKey(t.ts))).size,
      gasNative,
      gasUsd,
      contracts: new Set(h.txs.map((t) => t.to).filter(Boolean)).size,
      ...earliness(first.ts, h.genesisTs, data.fetchedAt / 1000),
      capped: h.capped,
    });
  }

  chains.sort((a, b) => b.txs - a.txs || a.first.ts - b.first.ts);
  all.sort((a, b) => a.tx.ts - b.tx.ts);

  const firstAll = all[0];
  const lastAll = all[all.length - 1];

  const dayCounts = countBy(all, (e) => localDayKey(e.tx.ts));
  const [busiestDate, busiestCount] = topN(dayCounts, 1)[0];
  const busiestChain = topN(
    countBy(
      all.filter((e) => localDayKey(e.tx.ts) === busiestDate),
      (e) => String(e.chainId),
    ),
    1,
  )[0][0];

  const months: Record<string, number> = {};
  for (const e of all) {
    const k = localMonthKey(e.tx.ts);
    months[k] = (months[k] ?? 0) + 1;
  }

  const yearsMap = new Map<number, YearStats>();
  for (const e of all) {
    const y = new Date(e.tx.ts * 1000).getFullYear();
    const ys = yearsMap.get(y) ?? { year: y, txs: 0, gasUsd: 0, byChain: {} };
    ys.txs++;
    ys.gasUsd += e.usd;
    ys.byChain[e.chainId] = (ys.byChain[e.chainId] ?? 0) + 1;
    yearsMap.set(y, ys);
  }
  const years: YearStats[] = [];
  const firstYear = new Date(firstAll.tx.ts * 1000).getFullYear();
  const lastYear = new Date(lastAll.tx.ts * 1000).getFullYear();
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

  // Streaks and gaps over distinct local days.
  const dayIdx = [...new Set(all.map((e) => localDayIndex(e.tx.ts)))].sort((a, b) => a - b);
  let streak = { days: 1, start: dayIdx[0], end: dayIdx[0] };
  let gap = { days: 0, start: dayIdx[0], end: dayIdx[0] };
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
  const dayKey = (idx: number) => new Date(idx * DAY * 1000).toISOString().slice(0, 10);
  const toSpan = (s: { days: number; start: number; end: number }): Span => ({
    days: s.days,
    start: dayKey(s.start),
    end: dayKey(s.end),
  });

  const priciest = all.reduce((best, e) => (e.usd > best.usd ? e : best), all[0]);
  const failedEntries = all.filter((e) => e.tx.failed);

  const contractCounts = countBy(
    all.filter((e) => e.tx.to),
    (e) => `${e.chainId}:${e.tx.to}`,
  );
  const methodCounts = countBy(
    all.filter((e) => e.tx.to),
    (e) => e.tx.method,
  );

  const journey: Omit<Journey, 'archetype'> = {
    address: data.address,
    ens: data.ens,
    totalTxs: all.length,
    failedTxs: failedEntries.length,
    failedGasUsd: failedEntries.reduce((s, e) => s + e.usd, 0),
    chains,
    first: { chainId: firstAll.chainId, tx: firstAll.tx },
    last: { chainId: lastAll.chainId, tx: lastAll.tx },
    spanDays: Math.max(1, Math.round((lastAll.tx.ts - firstAll.tx.ts) / DAY)),
    activeDays: dayCounts.size,
    activeWeeks: new Set(all.map((e) => localWeekKey(e.tx.ts))).size,
    activeMonths: Object.keys(months).length,
    gasUsd: all.reduce((s, e) => s + e.usd, 0),
    priciest: { chainId: priciest.chainId, tx: priciest.tx, usd: priciest.usd },
    busiestDay: { date: busiestDate, count: busiestCount, chainId: Number(busiestChain) },
    years,
    months,
    hours,
    weekdays,
    peakHour,
    nightShare: night / all.length,
    longestStreak: toSpan(streak),
    longestGap: toSpan(gap),
    uniqueContracts: new Set(all.map((e) => `${e.chainId}:${e.tx.to}`).filter((k) => !k.endsWith(':'))).size,
    deployments: all.filter((e) => !e.tx.to).length,
    topMethods: topN(methodCounts, 6).map(([method, count]) => ({ method, count })),
    topContracts: topN(contractCounts, 5).map(([k, count]) => {
      const [chainId, address] = k.split(':');
      return { chainId: Number(chainId), address, count };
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
