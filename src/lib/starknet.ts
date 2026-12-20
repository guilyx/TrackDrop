/**
 * Starknet over public JSON-RPC. There's no free indexer, so activity is rebuilt from the
 * account nonce: sampled at evenly spaced blocks, it gives transactions per period, and a binary
 * search finds the block of the first transaction.
 */
import { sleep, withTimeout } from './http.ts';
import type { Aggregate } from '../analysis/types.ts';

const RPC = 'https://starknet-rpc.publicnode.com';
/** Starknet alpha mainnet opened in Nov 2021. */
export const STARKNET_GENESIS_TS = 1637069048;

interface RpcCall {
  method: string;
  params: unknown;
}

let last = 0;
async function batch<T>(calls: RpcCall[], signal?: AbortSignal): Promise<(T | null)[]> {
  const wait = last + 150 - Date.now();
  if (wait > 0) await sleep(wait);
  last = Date.now();
  for (let attempt = 0; ; attempt++) {
    try {
      const res = await fetch(RPC, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(calls.map((c, i) => ({ jsonrpc: '2.0', id: i, method: c.method, params: c.params }))),
        signal: withTimeout(signal, 20_000),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const body = (await res.json()) as { id: number; result?: T; error?: unknown }[];
      const out: (T | null)[] = Array(calls.length).fill(null);
      for (const r of body) out[r.id] = r.error ? null : (r.result as T);
      return out;
    } catch (err) {
      if (signal?.aborted || attempt >= 3) throw err;
      await sleep(700 * 2 ** attempt);
    }
  }
}

async function call<T>(method: string, params: unknown, signal?: AbortSignal): Promise<T | null> {
  return (await batch<T>([{ method, params }], signal))[0];
}

const nonceAt = (address: string, block: number | 'latest'): RpcCall => ({
  method: 'starknet_getNonce',
  params: [block === 'latest' ? 'latest' : { block_number: block }, address],
});
const blockAt = (block: number): RpcCall => ({ method: 'starknet_getBlockWithTxHashes', params: [{ block_number: block }] });

const hex = (h: string | null) => (h ? parseInt(h, 16) : 0);

/**
 * Transactions sent per month, the first transaction's time, and the total.
 * About 70 RPC calls in a few batches.
 */
export async function fetchStarknetActivity(address: string, opts: { signal?: AbortSignal; samples?: number } = {}): Promise<Aggregate | null> {
  const head = await call<number>('starknet_blockNumber', [], opts.signal);
  if (!head) throw new Error('Starknet RPC unavailable');
  const total = hex(await call<string>('starknet_getNonce', ['latest', address], opts.signal));
  if (!total) return null;

  // Binary search for the first block where the nonce is above zero.
  let lo = 0;
  let hi = head;
  while (hi - lo > 1) {
    const mid = Math.floor((lo + hi) / 2);
    const n = hex(await call<string>('starknet_getNonce', [{ block_number: mid }, address], opts.signal));
    if (n > 0) hi = mid;
    else lo = mid;
  }
  const firstBlock = hi;

  // Sample nonce and timestamp at evenly spaced blocks from the first transaction to now.
  const samples = opts.samples ?? 40;
  const blocks = Array.from({ length: samples + 1 }, (_, i) => Math.round(firstBlock - 1 + ((head - firstBlock + 1) * i) / samples));
  const calls: RpcCall[] = blocks.flatMap((b) => [nonceAt(address, b), blockAt(b)]);
  const results: (unknown | null)[] = [];
  for (let i = 0; i < calls.length; i += 20) results.push(...(await batch<unknown>(calls.slice(i, i + 20), opts.signal)));
  const points = blocks.map((b, i) => ({
    block: b,
    nonce: hex(results[i * 2] as string | null),
    ts: (results[i * 2 + 1] as { timestamp?: number } | null)?.timestamp ?? 0,
  })).filter((p) => p.ts > 0);

  // Spread each interval's transactions evenly over the months it covers.
  const monthly: Record<string, number> = {};
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1];
    const b = points[i];
    const n = Math.max(0, b.nonce - a.nonce);
    if (!n) continue;
    const months = monthsBetween(a.ts, b.ts);
    for (const m of months) monthly[m] = (monthly[m] ?? 0) + n / months.length;
  }
  for (const k of Object.keys(monthly)) monthly[k] = Math.round(monthly[k]);

  const first = points.find((p) => p.nonce > 0);
  const lastChange = [...points].reverse().find((p, i, arr) => i + 1 < arr.length && p.nonce > arr[i + 1].nonce);
  return { total, monthly, firstTs: first?.ts, lastTs: lastChange?.ts };
}

function monthsBetween(a: number, b: number): string[] {
  const out: string[] = [];
  const d = new Date(a * 1000);
  const end = new Date(b * 1000);
  const cur = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1));
  while (cur <= end) {
    out.push(`${cur.getUTCFullYear()}-${String(cur.getUTCMonth() + 1).padStart(2, '0')}`);
    cur.setUTCMonth(cur.getUTCMonth() + 1);
  }
  return out.length ? out : [`${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`];
}

export interface StarknetEvent {
  from_address: string;
  keys: string[];
  data: string[];
  block_number: number;
  transaction_hash: string;
}

/** Events of a contract matching `keys`, across a block range. */
export async function getEvents(
  filter: { address: string; keys: string[][]; from: number; to: number },
  signal?: AbortSignal,
): Promise<StarknetEvent[]> {
  const out: StarknetEvent[] = [];
  let token: string | undefined;
  for (let page = 0; page < 20; page++) {
    const res = await call<{ events: StarknetEvent[]; continuation_token?: string }>(
      'starknet_getEvents',
      [
        {
          from_block: { block_number: filter.from },
          to_block: { block_number: filter.to },
          address: filter.address,
          keys: filter.keys,
          chunk_size: 1000,
          ...(token ? { continuation_token: token } : {}),
        },
      ],
      signal,
    );
    if (!res) break;
    out.push(...res.events);
    token = res.continuation_token;
    if (!token) break;
  }
  return out;
}

export async function blockTimestamp(block: number, signal?: AbortSignal): Promise<number | undefined> {
  return (await call<{ timestamp: number }>('starknet_getBlockWithTxHashes', [{ block_number: block }], signal))?.timestamp;
}
