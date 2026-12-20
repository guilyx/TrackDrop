/** Hyperliquid's public info API: trade history for an EVM address, plus ledger events. */
import { sleep, withTimeout } from './http.ts';
import type { Tx } from '../analysis/types.ts';

const API = 'https://api.hyperliquid.xyz/info';
/** HyperCore went live in mid 2023 (closed alpha earlier); used only to say how early a wallet was. */
export const HYPERLIQUID_GENESIS_TS = Date.parse('2023-06-01T00:00:00Z') / 1000;

async function info<T>(body: Record<string, unknown>, signal?: AbortSignal): Promise<T> {
  for (let attempt = 0; ; attempt++) {
    const res = await fetch(API, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body), signal: withTimeout(signal, 15_000) });
    if (res.ok) return (await res.json()) as T;
    if (attempt >= 2 || (res.status !== 429 && res.status < 500)) throw new Error(`HTTP ${res.status}`);
    await sleep(800 * 2 ** attempt);
  }
}

interface Fill {
  coin: string;
  time: number;
  dir: string;
  hash: string;
  fee: string;
  tid: number;
  px: string;
  sz: string;
}

/** Fills as Tx records: one fill = one onchain action. Fees are in USDC. */
export async function fetchHyperliquidFills(
  address: string,
  opts: { signal?: AbortSignal; onPage?: (n: number) => void; cap?: number } = {},
): Promise<{ txs: Tx[]; capped: boolean }> {
  const cap = opts.cap ?? 20_000;
  const out: Tx[] = [];
  const seen = new Set<number>();
  let start = 0;
  for (;;) {
    const page = await info<Fill[]>({ type: 'userFillsByTime', user: address, startTime: start, aggregateByTime: true }, opts.signal);
    let fresh = 0;
    for (const f of page) {
      if (seen.has(f.tid)) continue;
      seen.add(f.tid);
      fresh++;
      out.push({
        hash: f.hash,
        ts: Math.floor(f.time / 1000),
        block: 0,
        from: address,
        to: f.coin,
        value: Number(f.px) * Number(f.sz),
        fee: Number(f.fee) || 0,
        method: f.dir,
        failed: false,
      });
    }
    opts.onPage?.(out.length);
    if (page.length < 2000 || !fresh) break;
    if (out.length >= cap) return { txs: out, capped: true };
    start = page[page.length - 1].time + 1;
  }
  out.sort((a, b) => a.ts - b.ts);
  return { txs: out, capped: false };
}

interface LedgerUpdate {
  time: number;
  hash: string;
  delta: { type: string; [k: string]: unknown };
}

/** Ledger updates (deposits, withdrawals, transfers, token airdrops) in a time window, ms. Paginated by time. */
export async function fetchHyperliquidLedger(address: string, opts: { from?: number; to?: number; signal?: AbortSignal } = {}): Promise<LedgerUpdate[]> {
  const out: LedgerUpdate[] = [];
  let start = opts.from ?? 0;
  for (let page = 0; page < 40; page++) {
    const rows = await info<LedgerUpdate[]>(
      { type: 'userNonFundingLedgerUpdates', user: address, startTime: start, ...(opts.to ? { endTime: opts.to } : {}) },
      opts.signal,
    );
    out.push(...rows);
    if (rows.length < 500) break;
    start = rows[rows.length - 1].time + 1;
  }
  return out;
}

/** Ledger entries as Tx records, so deposits and transfers count as activity alongside fills. */
export function ledgerAsTxs(address: string, rows: LedgerUpdate[]): Tx[] {
  return rows.map((u) => ({
    hash: u.hash,
    ts: Math.floor(u.time / 1000),
    block: 0,
    from: address,
    to: '',
    value: Number(u.delta.usdc ?? 0) || 0,
    fee: Number(u.delta.fee ?? 0) || 0,
    method: String(u.delta.type),
    failed: false,
  }));
}

/** Typical price ((high + low + close) / 3) of a Hyperliquid spot pair on the UTC day of `ts`. */
export async function hlDayPrice(coin: string, ts: number): Promise<number | undefined> {
  try {
    const start = Math.floor(ts / 86400) * 86400 * 1000;
    const rows = await info<{ t: number; h: string; l: string; c: string }[]>({
      type: 'candleSnapshot',
      req: { coin, interval: '1d', startTime: start, endTime: start + 86400 * 1000 - 1 },
    });
    const k = rows.find((r) => r.t === start);
    return k ? (Number(k.h) + Number(k.l) + Number(k.c)) / 3 : undefined;
  } catch {
    return undefined;
  }
}
