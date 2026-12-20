/**
 * Fetch the token arrivals that could be an airdrop claim, per address family.
 * Each returns TokenTransfer records into `address`; the evaluator decides which count.
 */
import { getChain, type Chain } from './chains.ts';
import { fetchAllTokenTransfers, fetchTokenTransfers, usableSources } from './sources.ts';
import { withTimeout } from './http.ts';
import { claimStatusAddress, claimStatusAmount, distributorAddress, firstReceipt, getAccounts, TOKEN_2022_PROGRAM, TOKEN_PROGRAM } from './solana.ts';
import { getEvents, blockTimestamp } from './starknet.ts';
import { fetchHyperliquidLedger } from './hyperliquid.ts';
import type { AirdropDef } from '../data/airdrops.ts';
import { ELIGIBLE_UNCLAIMED, type TokenTransfer } from '../analysis/types.ts';

const DAY = 86400;
const window = (def: AirdropDef) => {
  const from = Date.parse(def.claimStart) / 1000 - DAY;
  const to = def.claimEnd ? Date.parse(def.claimEnd) / 1000 : from + 400 * DAY;
  return { from, to };
};

/** One full token-transfer list per (chain, address), shared by every drop on that chain. */
const allTransfers = new Map<string, Promise<{ rows: TokenTransfer[]; capped: boolean } | undefined>>();

function transfersFor(chain: Chain, address: string, apiKey?: string, signal?: AbortSignal) {
  const key = `${chain.id}|${address.toLowerCase()}`;
  let p = allTransfers.get(key);
  if (!p) {
    p = (async () => {
      for (const source of usableSources(chain, Boolean(apiKey))) {
        try {
          return await fetchAllTokenTransfers(chain, source, address, { apiKey, signal });
        } catch {
          /* next source */
        }
      }
      return undefined;
    })();
    allTransfers.set(key, p);
  }
  return p;
}

async function evmTransfers(chain: Chain, address: string, token: string, apiKey?: string, signal?: AbortSignal): Promise<TokenTransfer[] | undefined> {
  const all = await transfersFor(chain, address, apiKey, signal);
  // The explorer failed (often rate limiting): don't multiply requests with per-token retries.
  if (!all) return undefined;
  if (!all.capped) return all.rows.filter((r) => r.token === token.toLowerCase());
  // Spam-heavy wallets exceed the cap; then ask for this token specifically.
  for (const source of usableSources(chain, Boolean(apiKey))) {
    try {
      return await fetchTokenTransfers(chain, source, address, token, { apiKey, signal });
    } catch {
      /* next source */
    }
  }
  return undefined;
}

/** Starknet Transfer selector: starknet_keccak("Transfer"). */
const TRANSFER_KEY = '0x99cd8bde557814842a3121e8ddfd433a539b8c9f14bf31ebf108d12e6196e9';
const felt = (h: string) => `0x${BigInt(h).toString(16)}`;

export async function fetchClaimsFor(def: AirdropDef, address: string, opts: { apiKey?: string; signal?: AbortSignal } = {}): Promise<TokenTransfer[] | undefined> {
  const family = def.family ?? 'evm';
  const { from, to } = window(def);

  if (def.detector === 'starknet-index') return strkIndexLookup(def, address);
  if (def.detector === 'cosmos-genesis') return cosmosGenesis(def, address, opts.signal);
  if (def.detector === 'neutron') return neutronClaim(def, address, opts.signal);
  if (def.detector === 'solana-claimstatus') return solanaClaimStatus(def, address, opts.signal);

  if (family === 'evm') {
    const targets = [{ chainId: def.claimChainId, token: def.token }, ...(def.extraClaims ?? [])];
    const results = await Promise.all(
      targets.map(async (t) => {
        const chain = getChain(t.chainId);
        if (!chain) return undefined;
        const rows = await evmTransfers(chain, address, t.token, opts.apiKey, opts.signal);
        return rows?.map((r) => ({ ...r, chainId: chain.id }));
      }),
    );
    if (results.every((r) => r === undefined)) return undefined;
    return results.flatMap((r) => r ?? []);
  }

  if (family === 'solana') {
    const program = def.tokenProgram === 'token2022' ? TOKEN_2022_PROGRAM : TOKEN_PROGRAM;
    // Needs a node with full history; without one this throws and the drop reads "can't check".
    const receipt = await firstReceipt(address, def.token, { from, to }, { tokenProgram: program, signal: opts.signal }).catch(() => undefined);
    if (receipt === undefined) return undefined;
    if (!receipt) return [];
    const known = new Set(def.distributors ?? []);
    const via = receipt.accounts.find((a) => known.has(a));
    return [{ hash: receipt.signature, ts: receipt.ts, from: via ?? '', to: address, token: def.token, symbol: def.ticker, amount: receipt.amount }];
  }

  if (family === 'starknet') {
    if (!def.claimBlocks) return undefined;
    const me = felt(address);
    const keys = def.starknetLayout === 'data' ? [[TRANSFER_KEY]] : [[TRANSFER_KEY], [], [me]];
    const events = await getEvents({ address: def.token, keys, from: def.claimBlocks[0], to: def.claimBlocks[1] }, opts.signal);
    const mine = events.filter((e) => {
      const toAddr = def.starknetLayout === 'data' ? e.data[1] : e.keys[2];
      return toAddr && felt(toAddr) === me;
    });
    const out: TokenTransfer[] = [];
    for (const e of mine.slice(0, 5)) {
      const fromAddr = def.starknetLayout === 'data' ? e.data[0] : e.keys[1];
      const low = def.starknetLayout === 'data' ? e.data[2] : e.data[0];
      const ts = (await blockTimestamp(e.block_number, opts.signal)) ?? from;
      out.push({ hash: e.transaction_hash, ts, from: felt(fromAddr), to: me, token: def.token, symbol: def.ticker, amount: Number(BigInt(low)) / 1e18 });
    }
    return out;
  }

  if (family === 'hyperliquid' || def.detector === 'hl-ledger') {
    const ledger = await fetchHyperliquidLedger(address, { from: from * 1000, to: to * 1000, signal: opts.signal });
    return ledger
      .filter((u) => u.delta.type === def.ledgerType && (!u.delta.token || u.delta.token === def.ticker))
      .map((u) => ({
        hash: u.hash,
        ts: Math.floor(u.time / 1000),
        from: def.distributors?.[0] ?? 'genesis',
        to: address.toLowerCase(),
        token: def.ticker,
        symbol: def.ticker,
        amount: Number(u.delta.amount ?? u.delta.usdc ?? 0),
      }));
  }

  return undefined;
}

/* ---------- bundled STRK provisions index ---------- */

/*
 * public/data/strk holds every STRK provisions claim, read once from Starknet's ClaimServed events.
 * Records are 7 bytes: a 5-byte key and a 2-byte index into amounts.json. Files are sharded by the
 * address's last byte; the key is the 5 bytes before it. r/ = Starknet recipients, e/ = Ethereum identities.
 */

const STRK_BASE = `${import.meta.env.BASE_URL}data/strk`;
const binCache = new Map<string, Promise<Uint8Array | null>>();
let amountsPromise: Promise<number[] | null> | undefined;

function loadBin(path: string): Promise<Uint8Array | null> {
  let p = binCache.get(path);
  if (!p) {
    p = fetch(`${STRK_BASE}/${path}`, { signal: AbortSignal.timeout?.(20_000) })
      .then(async (r) => (r.ok ? new Uint8Array(await r.arrayBuffer()) : null))
      .catch(() => null);
    binCache.set(path, p);
  }
  return p;
}

const loadAmounts = () =>
  (amountsPromise ??= fetch(`${STRK_BASE}/amounts.json`, { signal: AbortSignal.timeout?.(20_000) })
    .then((r) => (r.ok ? (r.json() as Promise<number[]>) : null))
    .catch(() => null));

/** Binary search a shard of 7-byte records for a 5-byte key; returns the amount index or -1. */
export function searchShard(data: Uint8Array, key: Uint8Array): number {
  let lo = 0;
  let hi = data.length / 7 - 1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    const o = mid * 7;
    let cmp = 0;
    for (let i = 0; i < 5 && !cmp; i++) cmp = data[o + i] - key[i];
    if (cmp === 0) return (data[o + 5] << 8) | data[o + 6];
    if (cmp < 0) lo = mid + 1;
    else hi = mid - 1;
  }
  return -1;
}

const hexBytes = (hex: string, size: number) => {
  const h = hex.padStart(size * 2, '0');
  return Uint8Array.from({ length: size }, (_, i) => parseInt(h.slice(i * 2, i * 2 + 2), 16));
};

async function strkIndexLookup(def: AirdropDef, address: string): Promise<TokenTransfer[] | undefined> {
  const ts = Date.parse(def.claimStart) / 1000;
  const isEth = /^0x[0-9a-f]{40}$/i.test(address);
  const bytes = isEth ? hexBytes(address.slice(2).toLowerCase(), 20) : hexBytes(BigInt(address).toString(16), 32);
  const shardByte = bytes[bytes.length - 1].toString(16).padStart(2, '0');
  const [data, amounts] = await Promise.all([loadBin(`${isEth ? 'e' : 'r'}/${shardByte}.bin`), loadAmounts()]);
  if (!data || !amounts) return undefined;
  const i = searchShard(data, bytes.slice(-6, -1));
  if (i < 0) return [];
  return [{ hash: '', ts, from: 'provisions', to: address.toLowerCase(), token: def.token, symbol: def.ticker, amount: amounts[i] }];
}

/* ---------- Cosmos ---------- */

async function cosmosAccountNumber(rest: string, address: string, signal?: AbortSignal): Promise<number | null> {
  const res = await fetch(`https://rest.cosmos.directory/${rest}/cosmos/auth/v1beta1/accounts/${address}`, { signal: withTimeout(signal, 12_000) });
  if (res.status === 404 || res.status === 400) return null;
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const body = (await res.json()) as { account?: { account_number?: string; base_account?: { account_number?: string } } };
  const n = body.account?.base_account?.account_number ?? body.account?.account_number;
  return n === undefined ? null : Number(n);
}

async function cosmosGenesis(def: AirdropDef, address: string, signal?: AbortSignal): Promise<TokenTransfer[] | undefined> {
  const c = def.cosmos;
  if (!c?.genesisBoundary) return undefined;
  try {
    const n = await cosmosAccountNumber(c.rest, address, signal);
    if (n === null || n >= c.genesisBoundary) return [];
    return [{ hash: '', ts: Date.parse(def.claimStart) / 1000, from: 'genesis', to: address, token: def.token, symbol: def.ticker, amount: 0 }];
  } catch {
    return undefined;
  }
}

const b64 = (o: unknown) => btoa(JSON.stringify(o));

async function neutronClaim(def: AirdropDef, address: string, signal?: AbortSignal): Promise<TokenTransfer[] | undefined> {
  const c = def.cosmos;
  if (!c?.airdropContract) return undefined;
  const base = `https://rest.cosmos.directory/${c.rest}/cosmwasm/wasm/v1/contract`;
  try {
    const res = await fetch(`${base}/${c.airdropContract}/smart/${b64({ is_claimed: { address } })}`, { signal: withTimeout(signal, 12_000) });
    if (!res.ok) return undefined;
    const claimed = ((await res.json()) as { data?: { is_claimed?: boolean } }).data?.is_claimed;
    if (!claimed) return [];
    let amount = 0;
    if (c.creditsContract) {
      const a = await fetch(`${base}/${c.creditsContract}/smart/${b64({ allocation: { address } })}`, { signal: withTimeout(signal, 12_000) });
      if (a.ok) amount = Number(((await a.json()) as { data?: { allocated_amount?: string } }).data?.allocated_amount ?? 0) / 1e6;
    }
    return [{ hash: '', ts: Date.parse(def.claimStart) / 1000, from: 'airdrop', to: address, token: def.token, symbol: def.ticker, amount }];
  } catch {
    return undefined;
  }
}

/* ---------- Solana merkle distributors ---------- */


async function solanaClaimStatus(def: AirdropDef, wallet: string, signal?: AbortSignal): Promise<TokenTransfer[] | undefined> {
  const cfg = def.solana;
  if (!cfg) return undefined;
  const ts = Date.parse(def.claimStart) / 1000;
  const transfer = (amount: number, from = 'distributor'): TokenTransfer => ({ hash: '', ts, from, to: wallet, token: def.token, symbol: def.ticker, amount });
  try {
    // With Jupiter's proof API we learn the exact tree and the eligible amount.
    if (cfg.proofApi) {
      const res = await fetch(`https://worker.jup.ag/jup-claim-proof/${def.token}/${wallet}`, { signal: withTimeout(signal, 12_000) });
      if (res.ok) {
        const text = await res.text();
        if (!text.trim()) return [];
        const user = JSON.parse(text) as { merkle_tree?: string; amount?: number };
        if (user.merkle_tree) {
          const [status] = await getAccounts([await claimStatusAddress(cfg.program, wallet, user.merkle_tree)], signal);
          const eligible = (user.amount ?? 0) / 10 ** cfg.decimals;
          if (status) return [transfer(claimStatusAmount(status, cfg.decimals) || eligible)];
          return [transfer(eligible, ELIGIBLE_UNCLAIMED)];
        }
      }
    }
    // Otherwise check the wallet's ClaimStatus under every known distributor.
    const distributors = [...(cfg.distributors ?? [])];
    if (cfg.versions) {
      for (let v = cfg.versions[0]; v <= cfg.versions[1]; v++) distributors.push(await distributorAddress(cfg.program, def.token, v, cfg.base));
    }
    const statusKeys = await Promise.all(distributors.map((d) => claimStatusAddress(cfg.program, wallet, d)));
    const accounts = await getAccounts(statusKeys, signal);
    const total = accounts.reduce((sum, a) => sum + (a ? claimStatusAmount(a, cfg.decimals) : 0), 0);
    return accounts.some(Boolean) ? [transfer(total)] : [];
  } catch {
    return undefined;
  }
}
