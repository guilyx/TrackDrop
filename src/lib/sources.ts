import type { Chain, Source } from './chains.ts';
import { getJson, HttpError } from './http.ts';
import type { TokenTransfer, Tx } from '../analysis/types.ts';

/** Raw row from an Etherscan-style txlist. Fields vary a little between explorers. */
interface RawTx {
  hash: string;
  timeStamp: string;
  blockNumber: string;
  confirmations?: string;
  from: string;
  to: string | null;
  value: string;
  gasPrice?: string;
  gasUsed?: string;
  fee?: string;
  L1FeesPaid?: string;
  input?: string;
  methodId?: string;
  isError?: string;
  txreceipt_status?: string;
}

interface RawTokenTx {
  hash: string;
  timeStamp: string;
  from: string;
  to: string;
  contractAddress: string;
  tokenSymbol: string;
  tokenDecimal: string;
  value: string;
}

interface EsResponse<T> {
  status?: string;
  message?: string;
  result: T[] | string | null;
}

export const PAGE_SIZE = 1000;
export const MAX_TXS_PER_CHAIN = 20_000;

export class SourceError extends Error {}

function wei(v: string | undefined, decimals = 18): number {
  if (!v) return 0;
  // Values can exceed 2^53; a float is fine for display-level stats.
  const n = Number(v);
  return Number.isFinite(n) ? n / 10 ** decimals : 0;
}

export function sourceLabel(source: Source): string {
  if (source.kind === 'etherscan') return 'Etherscan';
  if (source.kind === 'routescan') return 'Routescan';
  return new URL(source.api!).host;
}

function endpoint(chain: Chain, source: Source, params: Record<string, string>, apiKey?: string): string {
  const qs = new URLSearchParams(params);
  if (source.kind === 'etherscan') {
    qs.set('chainid', String(chain.id));
    qs.set('apikey', apiKey ?? '');
    return `https://api.etherscan.io/v2/api?${qs}`;
  }
  return `${source.api}?${qs}`;
}

async function esCall<T>(url: string, signal?: AbortSignal, quick = false): Promise<T[]> {
  for (let attempt = 0; attempt < (quick ? 2 : 4); attempt++) {
    const res = await getJson<EsResponse<T>>(url, quick ? { signal, retries: 1, timeoutMs: 15_000 } : { signal });
    if (Array.isArray(res.result)) return res.result;
    const msg = `${res.message ?? ''} ${typeof res.result === 'string' ? res.result : ''}`.trim();
    if (/no (transactions|token transfers|records) found/i.test(msg)) return [];
    if (/rate limit|too many|max calls/i.test(msg)) {
      await new Promise((r) => setTimeout(r, 1500 * (attempt + 1)));
      continue;
    }
    throw new SourceError(msg || 'Unexpected explorer response');
  }
  throw new SourceError('Explorer kept rate-limiting');
}

export function normalizeTx(raw: RawTx): Tx {
  const fee =
    raw.fee !== undefined && raw.fee !== null && raw.fee !== ''
      ? wei(raw.fee)
      : wei(raw.gasUsed && raw.gasPrice ? String(Number(raw.gasUsed) * Number(raw.gasPrice)) : '0') +
        wei(raw.L1FeesPaid);
  const input = raw.input ?? '';
  const method = raw.methodId && raw.methodId !== '' ? raw.methodId : input.length >= 10 ? input.slice(0, 10) : '0x';
  return {
    hash: raw.hash,
    ts: Number(raw.timeStamp),
    block: Number(raw.blockNumber),
    from: (raw.from ?? '').toLowerCase(),
    to: (raw.to ?? '').toLowerCase(),
    value: wei(raw.value),
    fee,
    gasPrice: raw.gasPrice ? Number(raw.gasPrice) / 1e9 : undefined,
    method: method.toLowerCase(),
    failed: raw.isError === '1' || raw.txreceipt_status === '0',
  };
}

export interface TxPage {
  txs: Tx[];
  received: number;
  firstReceivedTs?: number;
  headBlock?: number;
  capped: boolean;
}

/**
 * Walk the whole history oldest-first using `startblock` windows, which sidesteps the
 * page * offset <= 10,000 limit most explorers enforce.
 */
export async function fetchTxs(
  chain: Chain,
  source: Source,
  address: string,
  opts: { apiKey?: string; signal?: AbortSignal; onPage?: (count: number) => void } = {},
): Promise<TxPage> {
  const me = address.toLowerCase();
  const seen = new Set<string>();
  const out: Tx[] = [];
  let received = 0;
  let firstReceivedTs: number | undefined;
  let headBlock: number | undefined;
  let startBlock = 0;
  let capped = false;

  for (;;) {
    const url = endpoint(
      chain,
      source,
      {
        module: 'account',
        action: 'txlist',
        address,
        startblock: String(startBlock),
        endblock: '999999999999',
        page: '1',
        offset: String(PAGE_SIZE),
        sort: 'asc',
      },
      opts.apiKey,
    );
    const rows = await esCall<RawTx>(url, opts.signal);
    let fresh = 0;
    for (const row of rows) {
      if (!row?.hash || seen.has(row.hash)) continue;
      seen.add(row.hash);
      fresh++;
      const tx = normalizeTx(row);
      if (row.confirmations) {
        const head = tx.block + Number(row.confirmations);
        if (Number.isFinite(head)) headBlock = Math.max(headBlock ?? 0, head);
      }
      if (tx.from === me) out.push(tx);
      else {
        received++;
        if (firstReceivedTs === undefined) firstReceivedTs = tx.ts;
      }
    }
    opts.onPage?.(out.length);
    if (rows.length < PAGE_SIZE || fresh === 0) break;
    if (seen.size >= MAX_TXS_PER_CHAIN) {
      capped = true;
      break;
    }
    // Restart at the last block; duplicates from that block are skipped above.
    startBlock = Number(rows[rows.length - 1].blockNumber);
  }
  out.sort((a, b) => a.ts - b.ts || a.block - b.block);
  return { txs: out, received, firstReceivedTs, headBlock, capped };
}

export async function fetchTokenTransfers(
  chain: Chain,
  source: Source,
  address: string,
  token: string,
  opts: { apiKey?: string; signal?: AbortSignal } = {},
): Promise<TokenTransfer[]> {
  const url = endpoint(
    chain,
    source,
    {
      module: 'account',
      action: 'tokentx',
      address,
      contractaddress: token,
      page: '1',
      offset: '200',
      sort: 'asc',
    },
    opts.apiKey,
  );
  const rows = await esCall<RawTokenTx>(url, opts.signal, true);
  return rows.map((r) => ({
    hash: r.hash,
    ts: Number(r.timeStamp),
    from: r.from.toLowerCase(),
    to: r.to.toLowerCase(),
    token: r.contractAddress.toLowerCase(),
    symbol: r.tokenSymbol,
    amount: wei(r.value, Number(r.tokenDecimal) || 18),
  }));
}

/** Every ERC-20 transfer in or out of `address`, oldest first, capped at `cap` rows. */
export async function fetchAllTokenTransfers(
  chain: Chain,
  source: Source,
  address: string,
  opts: { apiKey?: string; signal?: AbortSignal; cap?: number } = {},
): Promise<{ rows: TokenTransfer[]; capped: boolean }> {
  const cap = opts.cap ?? 10_000;
  const out: TokenTransfer[] = [];
  for (let page = 1; page * 1000 <= cap; page++) {
    const url = endpoint(chain, source, { module: 'account', action: 'tokentx', address, page: String(page), offset: '1000', sort: 'asc' }, opts.apiKey);
    const rows = await esCall<RawTokenTx>(url, opts.signal, true);
    out.push(
      ...rows.map((r) => ({
        hash: r.hash,
        ts: Number(r.timeStamp),
        from: r.from.toLowerCase(),
        to: r.to.toLowerCase(),
        token: r.contractAddress.toLowerCase(),
        symbol: r.tokenSymbol,
        amount: wei(r.value, Number(r.tokenDecimal) || 18),
      })),
    );
    if (rows.length < 1000) return { rows: out, capped: false };
  }
  return { rows: out, capped: true };
}

/** Contract name from Blockscout, e.g. "UniversalRouter". Null when unknown or unverified. */
export async function fetchContractName(source: Source, address: string, signal?: AbortSignal): Promise<string | null> {
  if (!source.v2) return null;
  try {
    const res = await getJson<{ name?: string | null; is_contract?: boolean }>(`${source.v2}/addresses/${address}`, {
      retries: 1,
      signal,
    });
    return res.is_contract && res.name ? res.name : null;
  } catch (err) {
    if (err instanceof HttpError) return null;
    return null;
  }
}

/** Sources usable right now, given whether the visitor supplied an Etherscan key. */
export function usableSources(chain: Chain, hasKey: boolean): Source[] {
  return chain.sources.filter((s) => s.kind !== 'etherscan' || hasKey);
}

/** Timestamp of block 1, used to say how old a chain was when the wallet showed up. */
export async function fetchGenesisTs(chain: Chain, source: Source, opts: { apiKey?: string; signal?: AbortSignal } = {}): Promise<number | undefined> {
  try {
    const url = endpoint(chain, source, { module: 'block', action: 'getblockreward', blockno: '1' }, opts.apiKey);
    const res = await getJson<{ result?: { timeStamp?: string | number } }>(url, { retries: 1, signal: opts.signal });
    const ts = Number(res.result?.timeStamp);
    return Number.isFinite(ts) && ts > 1_400_000_000 ? ts : undefined;
  } catch {
    return undefined;
  }
}
