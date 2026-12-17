import { CHAINS, chainsOf, type Chain, type ChainId, type Source } from './chains.ts';
import { fetchGenesisTs, fetchTxs, sourceLabel, usableSources } from './sources.ts';
import { readJson, writeJson } from './storage.ts';
import { convertBech32 } from './addresses.ts';
import { fetchSolanaHistory, SOLANA_GENESIS_TS } from './solana.ts';
import { fetchStarknetActivity, STARKNET_GENESIS_TS } from './starknet.ts';
import { CELESTIA_GENESIS_TS, fetchCelestiaTxs, fetchCosmosCount } from './cosmos.ts';
import { fetchHyperliquidFills, fetchHyperliquidLedger, HYPERLIQUID_GENESIS_TS, ledgerAsTxs } from './hyperliquid.ts';
import type { ChainHistory, WalletAddress, WalletData } from '../analysis/types.ts';

export interface CrawlEvent {
  chainId: ChainId;
  address: string;
  status: ChainHistory['status'];
  count: number;
  source?: string;
  error?: string;
}

export const eventKey = (chainId: ChainId, address: string) => `${chainId}|${address}`;

const CACHE_TTL_MS = 60 * 60 * 1000;
const cacheKey = (key: string) => `trackdrop:v2:wallet:${key.toLowerCase()}`;

export function cachedWallet(key: string): WalletData | null {
  const hit = readJson<WalletData>(cacheKey(key));
  if (!hit || Date.now() - hit.fetchedAt > CACHE_TTL_MS) return null;
  return hit;
}

async function genesisFor(chain: Chain, source: Source, opts: { apiKey?: string; signal?: AbortSignal }): Promise<number | undefined> {
  const key = `trackdrop:genesis:${chain.id}`;
  const hit = readJson<number>(key);
  if (hit) return hit;
  const ts = await fetchGenesisTs(chain, source, opts);
  if (ts) writeJson(key, ts);
  return ts;
}

interface Opts {
  apiKey?: string;
  signal?: AbortSignal;
  onEvent?: (e: CrawlEvent) => void;
}

/** One chain for one address. Never throws: failures come back as status "error". */
export async function crawlChain(chain: Chain, address: string, opts: Opts): Promise<ChainHistory> {
  const emit = (status: ChainHistory['status'], count = 0, extra: Partial<CrawlEvent> = {}) =>
    opts.onEvent?.({ chainId: chain.id, address, status, count, ...extra });
  const base = { chainId: chain.id, address };
  try {
    switch (chain.family) {
      case 'evm':
        return await crawlEvm(chain, address, opts);
      case 'hyperliquid': {
        emit('loading', 0, { source: 'api.hyperliquid.xyz' });
        const [{ txs: fills, capped }, ledger] = await Promise.all([
          fetchHyperliquidFills(address, { signal: opts.signal, onPage: (n) => emit('loading', n) }),
          // The ledger goes back further than fills (only the latest 10,000 fills are kept).
          fetchHyperliquidLedger(address, { signal: opts.signal }).catch(() => []),
        ]);
        const txs = [...fills, ...ledgerAsTxs(address, ledger)].sort((a, b) => a.ts - b.ts);
        emit('done', txs.length, { source: 'api.hyperliquid.xyz' });
        return { ...base, status: 'done', txs, received: 0, capped, genesisTs: HYPERLIQUID_GENESIS_TS, source: 'api.hyperliquid.xyz' };
      }
      case 'solana': {
        emit('loading', 0, { source: 'publicnode' });
        const { txs, capped } = await fetchSolanaHistory(address, { signal: opts.signal, onPage: (n) => emit('loading', n) });
        emit('done', txs.length, { source: 'publicnode' });
        return { ...base, status: 'done', txs, received: 0, capped, estimatedFees: true, genesisTs: SOLANA_GENESIS_TS, source: 'publicnode' };
      }
      case 'starknet': {
        emit('loading', 0, { source: 'publicnode' });
        const agg = await fetchStarknetActivity(address, { signal: opts.signal });
        emit('done', agg?.total ?? 0, { source: 'publicnode' });
        return { ...base, status: 'done', txs: [], received: 0, aggregate: agg ?? undefined, genesisTs: STARKNET_GENESIS_TS, source: 'publicnode' };
      }
      case 'cosmos': {
        if (chain.id === 'celestia') {
          emit('loading', 0, { source: 'celenium' });
          const res = await fetchCelestiaTxs(address, { signal: opts.signal, onPage: (n) => emit('loading', n) });
          emit('done', res?.txs.length ?? 0, { source: 'celenium' });
          return { ...base, status: 'done', txs: res?.txs ?? [], received: 0, capped: res?.capped, genesisTs: CELESTIA_GENESIS_TS, source: 'celenium' };
        }
        emit('loading', 0, { source: 'cosmos.directory' });
        const agg = await fetchCosmosCount(chain.rest!, address, opts.signal);
        emit('done', agg?.total ?? 0, { source: 'cosmos.directory' });
        return { ...base, status: 'done', txs: [], received: 0, aggregate: agg && agg.total > 0 ? agg : undefined, source: 'cosmos.directory' };
      }
    }
  } catch (err) {
    if (opts.signal?.aborted) throw err;
    const error = err instanceof Error ? err.message : String(err);
    emit('error', 0, { error });
    return { ...base, status: 'error', txs: [], received: 0, error };
  }
}

async function crawlEvm(chain: Chain, address: string, opts: Opts): Promise<ChainHistory> {
  const emit = (e: Omit<CrawlEvent, 'chainId' | 'address'>) => opts.onEvent?.({ chainId: chain.id, address, ...e });
  const sources = usableSources(chain, Boolean(opts.apiKey));
  if (!sources.length) {
    emit({ status: 'skipped', count: 0, error: 'Needs an Etherscan key' });
    return { chainId: chain.id, address, status: 'skipped', txs: [], received: 0, error: 'Needs an Etherscan key' };
  }
  let lastError = '';
  for (const source of sources) {
    const label = sourceLabel(source);
    emit({ status: 'loading', count: 0, source: label });
    try {
      const page = await fetchTxs(chain, source, address, {
        apiKey: opts.apiKey,
        signal: opts.signal,
        onPage: (count) => emit({ status: 'loading', count, source: label }),
      });
      const genesisTs = page.txs.length ? await genesisFor(chain, source, opts) : undefined;
      emit({ status: 'done', count: page.txs.length, source: label });
      return { chainId: chain.id, address, status: 'done', source: label, genesisTs, ...page };
    } catch (err) {
      if (opts.signal?.aborted) throw err;
      lastError = err instanceof Error ? err.message : String(err);
    }
  }
  const error = lastError || 'Explorer unavailable';
  emit({ status: 'error', count: 0, error });
  return { chainId: chain.id, address, status: 'error', txs: [], received: 0, error };
}

/** Every (chain, address) pair to read for a set of addresses. */
export function plan(addresses: WalletAddress[]): { chain: Chain; address: string }[] {
  const out: { chain: Chain; address: string }[] = [];
  for (const a of addresses) {
    if (a.family === 'evm') {
      for (const c of [...chainsOf('evm'), ...chainsOf('hyperliquid')]) out.push({ chain: c, address: a.address });
    } else if (a.family === 'cosmos') {
      for (const c of chainsOf('cosmos')) {
        const converted = convertBech32(a.address, c.bech32!);
        if (converted) out.push({ chain: c, address: converted });
      }
    } else {
      for (const c of chainsOf(a.family)) out.push({ chain: c, address: a.address });
    }
  }
  return out;
}

export async function crawlWallet(addresses: WalletAddress[], key: string, opts: Opts = {}): Promise<WalletData> {
  const histories = await Promise.all(plan(addresses).map(({ chain, address }) => crawlChain(chain, address, opts)));
  const data: WalletData = { address: addresses[0].address, addresses, fetchedAt: Date.now(), chains: histories };
  writeJson(cacheKey(key), data);
  return data;
}

export const ALL_CHAINS = CHAINS;
