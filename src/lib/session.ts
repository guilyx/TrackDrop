import { useSyncExternalStore, useEffect } from 'react';
import { CHAIN_BY_ID, CHAINS } from './chains.ts';
import { cachedWallet, crawlWallet, type CrawlEvent } from './crawl.ts';
import { isAddress, resolveName, reverseName } from './ens.ts';
import { currentPrices, loadGasPrices, priceOnDay, type GasPriceBook } from './prices.ts';
import { fetchContractName, fetchTokenTransfers, usableSources } from './sources.ts';
import { getEtherscanKey } from './storage.ts';
import { getJson } from './http.ts';
import { buildJourney, type Journey } from '../analysis/journey.ts';
import { AIRDROPS, evaluateAll, type AirdropResult } from '../analysis/airdrops.ts';
import { KNOWN_METHODS, shortSignature } from '../analysis/methods.ts';
import type { TokenTransfer, WalletData } from '../analysis/types.ts';
import { sampleWallet, sampleClaims } from '../data/sample.ts';

export type Phase = 'resolving' | 'crawling' | 'pricing' | 'airdrops' | 'ready' | 'error';

export interface Session {
  input: string;
  phase: Phase;
  address?: string;
  ens?: string;
  events: Record<number, CrawlEvent>;
  data?: WalletData;
  journey?: Journey | null;
  airdrops?: AirdropResult[];
  gas?: GasPriceBook;
  methodNames: Record<string, string>;
  contractNames: Record<string, string>;
  error?: string;
  sample?: boolean;
  fromCache?: boolean;
}

type Listener = () => void;

class SessionStore {
  state: Session;
  listeners = new Set<Listener>();
  started = false;
  ctrl = new AbortController();

  constructor(input: string) {
    this.state = { input, phase: 'resolving', events: {}, methodNames: {}, contractNames: {} };
  }

  set(patch: Partial<Session>) {
    this.state = { ...this.state, ...patch };
    this.listeners.forEach((l) => l());
  }

  subscribe = (l: Listener) => {
    this.listeners.add(l);
    return () => this.listeners.delete(l);
  };

  getSnapshot = () => this.state;

  start(force = false) {
    if (this.started && !force) return;
    this.started = true;
    this.run(force).catch((err: unknown) => {
      if (this.ctrl.signal.aborted) return;
      this.set({ phase: 'error', error: err instanceof Error ? err.message : String(err) });
    });
  }

  async run(force: boolean) {
    const input = this.state.input.trim();
    const sample = input === 'sample';

    // 1. Resolve the address.
    let address: string;
    if (sample) address = sampleWallet().address;
    else if (isAddress(input)) address = input.toLowerCase();
    else {
      const resolved = await resolveName(input);
      if (!resolved) throw new Error(`Couldn't resolve “${input}” to an address.`);
      address = resolved.toLowerCase();
      this.set({ ens: input.toLowerCase() });
    }
    this.set({ address, phase: 'crawling', sample });
    if (!sample && !this.state.ens) reverseName(address).then((ens) => ens && this.set({ ens }));

    // 2. Crawl every chain (or reuse a recent crawl).
    const apiKey = getEtherscanKey() || undefined;
    let data: WalletData;
    if (sample) data = sampleWallet();
    else {
      const cached = force ? null : cachedWallet(address);
      if (cached) {
        data = cached;
        const events: Record<number, CrawlEvent> = {};
        for (const c of cached.chains) events[c.chainId] = { chainId: c.chainId, status: c.status, count: c.txs.length, source: c.source, error: c.error };
        this.set({ events, fromCache: true });
      } else {
        data = await crawlWallet(address, {
          apiKey,
          signal: this.ctrl.signal,
          onEvent: (e) => this.set({ events: { ...this.state.events, [e.chainId]: e } }),
        });
      }
    }
    this.set({ data, phase: 'pricing' });

    // 3. Prices and the journey itself.
    const gasTokens = [...new Set(data.chains.filter((c) => c.txs.length).map((c) => CHAIN_BY_ID.get(c.chainId)!.gas))];
    const gas = await loadGasPrices(gasTokens.length ? gasTokens : ['ETH']);
    const journey = buildJourney({ ...data, ens: this.state.ens }, gas);
    this.set({ gas, journey, phase: 'airdrops' });

    // 4. Airdrops: look for claims, then price them.
    const claims = sample ? sampleClaims() : await this.fetchClaims(data, address, apiKey);
    const results = evaluateAll(data, claims);
    await priceAirdrops(results);
    this.set({ airdrops: results, phase: 'ready' });

    // 5. Nice-to-have names; the page is already usable.
    if (journey && !sample) this.loadNames(journey);
  }

  async fetchClaims(data: WalletData, address: string, apiKey?: string) {
    const out: Record<string, TokenTransfer[] | undefined> = {};
    await Promise.all(
      AIRDROPS.map(async (def) => {
        const chain = CHAIN_BY_ID.get(def.claimChainId);
        if (!chain) return;
        // A claim is a transaction the wallet sends. If we read the claim chain and the wallet
        // sent nothing during the claim window, there is nothing to look up.
        const claimChain = data.chains.find((c) => c.chainId === def.claimChainId);
        if (claimChain?.status === 'done') {
          const start = Date.parse(def.claimStart) / 1000 - 86400;
          const end = def.claimEnd ? Date.parse(def.claimEnd) / 1000 : start + 400 * 86400;
          if (!claimChain.txs.some((t) => t.ts >= start && t.ts <= end)) {
            out[def.id] = [];
            return;
          }
        }
        for (const source of usableSources(chain, Boolean(apiKey))) {
          try {
            out[def.id] = await fetchTokenTransfers(chain, source, address, def.token, { apiKey, signal: this.ctrl.signal });
            return;
          } catch {
            /* try the next source */
          }
        }
      }),
    );
    return out;
  }

  async loadNames(journey: Journey) {
    const unknown = journey.topMethods.map((m) => m.method).filter((m) => m !== '0x' && !KNOWN_METHODS[m]);
    if (unknown.length) {
      try {
        const res = await getJson<{ result?: { function?: Record<string, { name: string }[] | null> } }>(
          `https://api.4byte.sourcify.dev/signature-database/v1/lookup?function=${unknown.join(',')}&filter=true`,
          { retries: 1 },
        );
        const names: Record<string, string> = {};
        for (const [sel, hits] of Object.entries(res.result?.function ?? {})) if (hits?.[0]) names[sel] = shortSignature(hits[0].name);
        this.set({ methodNames: { ...this.state.methodNames, ...names } });
      } catch {
        /* selectors stay as hex */
      }
    }
    const names: Record<string, string> = {};
    await Promise.all(
      journey.topContracts.map(async (c) => {
        const chain = CHAIN_BY_ID.get(c.chainId);
        const source = chain?.sources.find((s) => s.v2);
        if (!source) return;
        const name = await fetchContractName(source, c.address, this.ctrl.signal);
        if (name) names[`${c.chainId}:${c.address}`] = name;
      }),
    );
    this.set({ contractNames: { ...this.state.contractNames, ...names } });
  }
}

async function priceAirdrops(results: AirdropResult[]) {
  const ids = results.filter((r) => r.claim || r.estAmount).map((r) => r.def.coingecko);
  let spot: Record<string, number> = {};
  try {
    spot = await currentPrices(ids);
  } catch {
    /* today's value stays empty */
  }
  await Promise.all(
    results.map(async (r) => {
      const amount = r.claim?.amount ?? r.estAmount;
      if (!amount) return;
      const at = r.claim?.ts ?? Date.parse(r.def.claimStart) / 1000;
      if (r.def.binance) {
        const p = await priceOnDay(r.def.binance, at);
        if (p !== undefined) r.claimUsd = amount * p;
      }
      const now = spot[r.def.coingecko] ?? (r.def.binance ? await binanceSpot(r.def.binance) : undefined);
      if (now !== undefined) r.todayUsd = amount * now;
    }),
  );
}

async function binanceSpot(symbol: string): Promise<number | undefined> {
  try {
    const res = await getJson<{ price?: string }>(`https://data-api.binance.vision/api/v3/ticker/price?symbol=${symbol}`, { retries: 1 });
    const p = Number(res.price);
    return Number.isFinite(p) ? p : undefined;
  } catch {
    return undefined;
  }
}

const stores = new Map<string, SessionStore>();

function storeFor(input: string): SessionStore {
  const key = input.trim().toLowerCase();
  let s = stores.get(key);
  if (!s) {
    s = new SessionStore(key);
    stores.set(key, s);
  }
  return s;
}

export function useSession(input: string): Session {
  const store = storeFor(input);
  useEffect(() => store.start(), [store]);
  return useSyncExternalStore(store.subscribe, store.getSnapshot);
}

export function refreshSession(input: string) {
  const key = input.trim().toLowerCase();
  stores.get(key)?.ctrl.abort();
  stores.delete(key);
  const s = storeFor(key);
  s.start(true);
}

export const TRACKED_CHAINS = CHAINS;
