import { CHAINS, type Chain, type Source } from './chains.ts';
import { fetchGenesisTs, fetchTxs, sourceLabel, usableSources } from './sources.ts';
import { readJson, writeJson } from './storage.ts';
import type { ChainHistory, WalletData } from '../analysis/types.ts';

export interface CrawlEvent {
  chainId: number;
  status: ChainHistory['status'];
  count: number;
  source?: string;
  error?: string;
}

const CACHE_TTL_MS = 60 * 60 * 1000;
const cacheKey = (address: string) => `trackdrop:v1:wallet:${address.toLowerCase()}`;

export function cachedWallet(address: string): WalletData | null {
  const hit = readJson<WalletData>(cacheKey(address));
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

export async function crawlChain(
  chain: Chain,
  address: string,
  opts: { apiKey?: string; signal?: AbortSignal; onEvent?: (e: CrawlEvent) => void },
): Promise<ChainHistory> {
  const sources = usableSources(chain, Boolean(opts.apiKey));
  if (!sources.length) {
    opts.onEvent?.({ chainId: chain.id, status: 'skipped', count: 0, error: 'Needs an Etherscan key' });
    return { chainId: chain.id, status: 'skipped', txs: [], received: 0, error: 'Needs an Etherscan key' };
  }
  let lastError = '';
  for (const source of sources) {
    const label = sourceLabel(source);
    opts.onEvent?.({ chainId: chain.id, status: 'loading', count: 0, source: label });
    try {
      const page = await fetchTxs(chain, source, address, {
        apiKey: opts.apiKey,
        signal: opts.signal,
        onPage: (count) => opts.onEvent?.({ chainId: chain.id, status: 'loading', count, source: label }),
      });
      const genesisTs = page.txs.length ? await genesisFor(chain, source, opts) : undefined;
      opts.onEvent?.({ chainId: chain.id, status: 'done', count: page.txs.length, source: label });
      return { chainId: chain.id, status: 'done', source: label, genesisTs, ...page };
    } catch (err) {
      if (opts.signal?.aborted) throw err;
      lastError = err instanceof Error ? err.message : String(err);
    }
  }
  const error = lastError || 'Explorer unavailable';
  opts.onEvent?.({ chainId: chain.id, status: 'error', count: 0, error });
  return { chainId: chain.id, status: 'error', txs: [], received: 0, error };
}

export async function crawlWallet(
  address: string,
  opts: { apiKey?: string; signal?: AbortSignal; onEvent?: (e: CrawlEvent) => void; chains?: Chain[] } = {},
): Promise<WalletData> {
  const chains = opts.chains ?? CHAINS;
  const histories = await Promise.all(chains.map((c) => crawlChain(c, address, opts)));
  const data: WalletData = { address: address.toLowerCase(), fetchedAt: Date.now(), chains: histories };
  writeJson(cacheKey(address), data);
  return data;
}
