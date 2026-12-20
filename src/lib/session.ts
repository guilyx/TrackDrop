import { useSyncExternalStore, useEffect } from 'react';
import { compareWallet, summarize, type StatsResponse } from './stats.ts';
import { getChain, CHAINS } from './chains.ts';
import { cachedWallet, crawlWallet, eventKey, type CrawlEvent } from './crawl.ts';
import { resolveName, reverseName } from './ens.ts';
import { classify, splitInput } from './addresses.ts';
import { fetchClaimsFor } from './claims.ts';
import { hlDayPrice } from './hyperliquid.ts';
import { currentPrices, loadGasPrices, priceOnDay, type GasPriceBook } from './prices.ts';
import { fetchContractName } from './sources.ts';
import { getEtherscanKey } from './storage.ts';
import { getJson, withTimeout } from './http.ts';
import { buildJourney, type Journey } from '../analysis/journey.ts';
import { AIRDROPS, addressesFor, evaluateAll, type AirdropResult } from '../analysis/airdrops.ts';
import { KNOWN_METHODS, shortSignature } from '../analysis/methods.ts';
import type { TokenTransfer, WalletAddress, WalletData } from '../analysis/types.ts';
import { sampleWallet, sampleClaims } from '../data/sample.ts';

export type Phase = 'resolving' | 'crawling' | 'pricing' | 'airdrops' | 'ready' | 'error';

export interface Session {
  input: string;
  phase: Phase;
  address?: string;
  addresses?: WalletAddress[];
  ens?: string;
  /** Keyed by eventKey(chainId, address). */
  events: Record<string, CrawlEvent>;
  data?: WalletData;
  journey?: Journey | null;
  airdrops?: AirdropResult[];
  gas?: GasPriceBook;
  methodNames: Record<string, string>;
  contractNames: Record<string, string>;
  error?: string;
  sample?: boolean;
  fromCache?: boolean;
  /** How this wallet compares with the others read here (needs the stats database). */
  stats?: StatsResponse;
  /** Airdrop lookups finished so far, for the progress line. */
  airdropProgress?: { done: number; total: number };
}

type Listener = () => void;

class SessionStore {
  state: Session;
  listeners = new Set<Listener>();
  started = false;
  ctrl = new AbortController();
  claimsCtrl?: AbortController;
  lookedUp = new Set<string>();

  /** Stop waiting for airdrop lookups; whatever hasn't answered reads "couldn't check". */
  skipAirdrops() {
    this.claimsCtrl?.abort();
  }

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

    // 1. Resolve every address in the input (names via ENS).
    let addresses: WalletAddress[];
    if (sample) addresses = [{ family: 'evm', address: sampleWallet().address }];
    else {
      const parts = splitInput(input);
      if (!parts.length) throw new Error('Enter an address.');
      addresses = [];
      for (const part of parts) {
        const c = classify(part);
        if (!c) throw new Error(`“${part}” isn't an address TrackDrop can read.`);
        if ('name' in c) {
          const resolved = await resolveName(c.name);
          if (!resolved) throw new Error(`Couldn't resolve “${c.name}” to an address.`);
          addresses.push({ family: 'evm', address: resolved.toLowerCase(), label: c.name });
        } else addresses.push(c);
      }
      addresses = addresses.filter((a, i) => addresses.findIndex((b) => b.address === a.address) === i);
    }
    const primary = addresses[0];
    this.set({ address: primary.address, addresses, ens: primary.label, phase: 'crawling', sample });
    const firstEvm = addresses.find((a) => a.family === 'evm');
    if (!sample && firstEvm && !firstEvm.label) reverseName(firstEvm.address).then((ens) => ens && this.set({ ens }));

    // 2. Crawl every chain for every address (or reuse a recent crawl).
    const apiKey = getEtherscanKey() || undefined;
    let data: WalletData;
    if (sample) data = sampleWallet();
    else {
      const cacheId = addresses.map((a) => a.address).join(',');
      const cached = force ? null : cachedWallet(cacheId);
      if (cached) {
        data = cached;
        const events: Record<string, CrawlEvent> = {};
        for (const c of cached.chains) {
          const addr = c.address ?? cached.address;
          events[eventKey(c.chainId, addr)] = { chainId: c.chainId, address: addr, status: c.status, count: c.txs.length || c.aggregate?.total || 0, source: c.source, error: c.error };
        }
        this.set({ events, fromCache: true });
      } else {
        data = await crawlWallet(addresses, cacheId, {
          apiKey,
          signal: this.ctrl.signal,
          onEvent: (e) => this.set({ events: { ...this.state.events, [eventKey(e.chainId, e.address)]: e } }),
        });
      }
    }
    this.set({ data, phase: 'pricing' });

    // 3. Prices and the journey itself.
    const gasTokens = [...new Set(data.chains.filter((c) => c.txs.length).map((c) => getChain(c.chainId)!.gas))];
    const gas = await loadGasPrices(gasTokens.length ? gasTokens : ['ETH']);
    const journey = buildJourney({ ...data, ens: this.state.ens }, gas);
    this.set({ gas, journey, phase: 'airdrops' });

    // 4. Airdrops: look for claims on every address that could have received each drop.
    const claims = sample ? sampleClaimsFor(data) : await this.fetchClaims(data, apiKey);
    const results = evaluateAll(data, claims);
    await priceAirdrops(results);
    this.set({ airdrops: results, phase: 'ready' });

    // 5. Nice-to-haves; the page is already usable.
    if (journey && !sample) {
      this.loadNames(journey);
      compareWallet(summarize(addresses.map((a) => a.address), journey, results)).then((stats) => stats && this.set({ stats }));
    }
  }

  async fetchClaims(data: WalletData, apiKey?: string) {
    const out: Record<string, TokenTransfer[] | undefined> = {};
    const jobs: { def: (typeof AIRDROPS)[number]; address: string }[] = [];
    for (const def of AIRDROPS)
      for (const address of addressesFor(def, data)) {
        // Nothing to look up: the wallet wasn't around on any chain this drop involves.
        if (mightHaveClaimed(def, address, data)) jobs.push({ def, address });
        else out[`${def.id}|${address}`] = [];
      }
    // A few at a time: Solana and Starknet lookups each take several RPC calls. Each lookup gets
    // 30 seconds and the whole phase 90: slow or rate-limited explorers must not hold the page.
    const claimsCtrl = new AbortController();
    this.claimsCtrl = claimsCtrl;
    const onAbort = () => claimsCtrl.abort();
    this.ctrl.signal.addEventListener('abort', onAbort, { once: true });
    const deadline = setTimeout(() => claimsCtrl.abort(), 90_000);
    const queue = [...jobs];
    let done = 0;
    let lastPush = 0;
    const progress = (force = false) => {
      if (!force && Date.now() - lastPush < 250) return;
      lastPush = Date.now();
      this.set({ airdropProgress: { done, total: jobs.length } });
    };
    progress(true);
    const worker = async () => {
      for (let job = queue.shift(); job; job = queue.shift()) {
        const key = `${job.def.id}|${job.address}`;
        if (claimsCtrl.signal.aborted) {
          out[key] = undefined;
          continue;
        }
        try {
          out[key] = await fetchClaimsFor(job.def, job.address, { apiKey, signal: withTimeout(claimsCtrl.signal, 30_000) });
        } catch {
          out[key] = undefined;
        }
        done++;
        progress();
      }
    };
    await Promise.all(Array.from({ length: 6 }, worker));
    clearTimeout(deadline);
    this.ctrl.signal.removeEventListener('abort', onAbort);
    this.claimsCtrl = undefined;
    progress(true);
    return out;
  }

  /** Name unknown 4-byte selectors (up to 60 per call) through the Sourcify signature database. */
  async lookupMethods(selectors: string[]) {
    const unknown = [...new Set(selectors)]
      .filter((m) => /^0x[0-9a-f]{8}$/.test(m) && !KNOWN_METHODS[m] && !(m in this.state.methodNames) && !this.lookedUp.has(m))
      .slice(0, 60);
    if (!unknown.length) return;
    for (const m of unknown) this.lookedUp.add(m);
    try {
      const res = await getJson<{ result?: { function?: Record<string, { name: string }[] | null> } }>(
        `https://api.4byte.sourcify.dev/signature-database/v1/lookup?function=${unknown.join(',')}&filter=true`,
        { retries: 1 },
      );
      const names: Record<string, string> = {};
      for (const [sel, hits] of Object.entries(res.result?.function ?? {})) if (hits?.[0]) names[sel] = shortSignature(hits[0].name);
      if (Object.keys(names).length) this.set({ methodNames: { ...this.state.methodNames, ...names } });
    } catch {
      /* selectors stay as hex */
    }
  }

  async loadNames(journey: Journey) {
    await this.lookupMethods(journey.topMethods.map((m) => m.method));
    const names: Record<string, string> = {};
    await Promise.all(
      journey.topContracts.map(async (c) => {
        const chain = getChain(c.chainId);
        const source = chain?.sources.find((s) => s.v2);
        if (!source) return;
        const name = await fetchContractName(source, c.address, this.ctrl.signal);
        if (name) names[`${c.chainId}:${c.address}`] = name;
      }),
    );
    this.set({ contractNames: { ...this.state.contractNames, ...names } });
  }
}

/**
 * EVM drops only: skip the lookup when the wallet had no activity at all, sent or received, on any
 * chain the drop involves before its claim window closed. Saves most requests for younger wallets.
 */
function mightHaveClaimed(def: (typeof AIRDROPS)[number], address: string, data: WalletData): boolean {
  if ((def.family ?? 'evm') !== 'evm') return true;
  const end = def.claimEnd ? Date.parse(def.claimEnd) / 1000 : Date.parse(def.claimStart) / 1000 + 400 * 86400;
  const chains = [def.chainId, def.claimChainId, ...(def.extraClaims ?? []).map((x) => x.chainId)].map(String);
  let unknown = false;
  for (const id of chains) {
    const h = data.chains.find((c) => String(c.chainId) === id && c.address === address.toLowerCase());
    if (!h || h.status !== 'done') {
      unknown = true;
      continue;
    }
    if ((h.txs[0]?.ts ?? Infinity) <= end || (h.firstReceivedTs ?? Infinity) <= end) return true;
  }
  // If a chain couldn't be read, look anyway.
  return unknown;
}

/** Sample mode: the made-up claims, and "nothing found" for every other drop. */
function sampleClaimsFor(data: WalletData): Record<string, TokenTransfer[] | undefined> {
  const out: Record<string, TokenTransfer[] | undefined> = {};
  for (const def of AIRDROPS) for (const a of addressesFor(def, data)) out[`${def.id}|${a}`] = [];
  return { ...out, ...sampleClaims() };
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
      if (r.def.binance || r.def.hlSpot) {
        // Price each tranche on its own day: Binance first, Hyperliquid spot candles as a fallback.
        const parts = r.claimParts ?? (r.claim ? [r.claim] : [{ amount, ts: Date.parse(r.def.claimStart) / 1000 }]);
        const dayPrice = async (ts: number) =>
          (r.def.binance ? await priceOnDay(r.def.binance, ts) : undefined) ?? (r.def.hlSpot ? await hlDayPrice(r.def.hlSpot, ts) : undefined);
        const priced = await Promise.all(parts.map(async (p) => ((await dayPrice(p.ts)) ?? NaN) * p.amount));
        const total = priced.reduce((s, v) => s + v, 0);
        if (Number.isFinite(total)) r.claimUsd = total;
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

/** Solana addresses are case-sensitive, so the key keeps case; EVM hex is lowercased. */
const keyOf = (input: string) =>
  splitInput(input)
    .map((p) => (/^0x[0-9a-fA-F]+$/.test(p) || p.includes('.') ? p.toLowerCase() : p))
    .join(',');

function storeFor(input: string): SessionStore {
  const key = keyOf(input);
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

export function lookupMethods(input: string, selectors: string[]) {
  return stores.get(keyOf(input))?.lookupMethods(selectors);
}

export function skipAirdrops(input: string) {
  stores.get(keyOf(input))?.skipAirdrops();
}

export function refreshSession(input: string) {
  const key = keyOf(input);
  stores.get(key)?.ctrl.abort();
  stores.delete(key);
  const s = storeFor(key);
  s.start(true);
}

export const TRACKED_CHAINS = CHAINS;
