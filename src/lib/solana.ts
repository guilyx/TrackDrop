/**
 * Solana reads over public JSON-RPC: wallet history, a fee estimate from a sample,
 * and associated-token-account history for airdrop claims.
 */
import { base58Decode, base58Encode } from './addresses.ts';
import { sleep, withTimeout } from './http.ts';
import { getSolanaRpc } from './storage.ts';
import type { Tx } from '../analysis/types.ts';

/** Solana mainnet-beta went live on 16 Mar 2020. */
export const SOLANA_GENESIS_TS = Date.parse('2020-03-16T00:00:00Z') / 1000;

export const TOKEN_PROGRAM = 'TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA';
export const TOKEN_2022_PROGRAM = 'TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb';
const ATA_PROGRAM = 'ATokenGPvbdGVxr1b2hvZbsiqW5xWH25efTNsLJA8knL';

/** Answers state queries reliably but keeps only a few days of transaction history. */
const STATE_RPC = 'https://solana-rpc.publicnode.com';
/** Full history, usually reachable from browsers (it blocks many datacenter IPs). */
const PUBLIC_RPC = 'https://api.mainnet-beta.solana.com';

const historyRpcs = () => [getSolanaRpc(), PUBLIC_RPC].filter(Boolean);

interface RpcResponse<T> {
  result?: T;
  error?: { code: number; message: string };
}

const lastCall = new Map<string, number>();

async function rpcAt<T>(url: string, method: string, params: unknown[], signal?: AbortSignal): Promise<T> {
  let lastErr: unknown;
  for (let attempt = 0; attempt < 3; attempt++) {
    const wait = (lastCall.get(url) ?? 0) + 120 - Date.now();
    if (wait > 0) await sleep(wait);
    lastCall.set(url, Date.now());
    try {
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }),
        signal: withTimeout(signal, 15_000),
      });
      if (res.status === 401 || res.status === 403) throw Object.assign(new Error(`HTTP ${res.status}`), { fatal: true });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const body = (await res.json()) as RpcResponse<T>;
      if (body.error) throw new Error(body.error.message);
      return body.result as T;
    } catch (err) {
      if (signal?.aborted || (err as { fatal?: boolean }).fatal) throw err;
      lastErr = err;
      await sleep(600 * (attempt + 1));
    }
  }
  throw lastErr instanceof Error ? lastErr : new Error(String(lastErr));
}

/** State reads (accounts): the reliable node first. */
async function rpc<T>(method: string, params: unknown[], signal?: AbortSignal): Promise<T> {
  let lastErr: unknown;
  for (const url of [STATE_RPC, ...historyRpcs()]) {
    try {
      return await rpcAt<T>(url, method, params, signal);
    } catch (err) {
      if (signal?.aborted) throw err;
      lastErr = err;
    }
  }
  throw lastErr instanceof Error ? lastErr : new Error(String(lastErr));
}

/** Thrown when only a node without old history answered. */
export class LimitedHistoryError extends Error {
  constructor() {
    super('Public Solana nodes reachable from here keep only recent history. Add a Solana RPC in settings.');
  }
}

/** History reads: only endpoints that keep full history. */
async function rpcHistory<T>(method: string, params: unknown[], signal?: AbortSignal): Promise<T> {
  for (const url of historyRpcs()) {
    try {
      return await rpcAt<T>(url, method, params, signal);
    } catch (err) {
      if (signal?.aborted) throw err;
    }
  }
  throw new LimitedHistoryError();
}

interface SignatureInfo {
  signature: string;
  blockTime: number | null;
  slot: number;
  err: unknown;
}

/** All signatures involving `address`, oldest first, capped. */
export async function signaturesFor(address: string, opts: { cap?: number; signal?: AbortSignal; onPage?: (n: number) => void } = {}): Promise<{ sigs: SignatureInfo[]; capped: boolean }> {
  const cap = opts.cap ?? 20_000;
  const out: SignatureInfo[] = [];
  let before: string | undefined;
  for (;;) {
    const page = await rpcHistory<SignatureInfo[]>('getSignaturesForAddress', [address, { limit: 1000, ...(before ? { before } : {}) }], opts.signal);
    out.push(...page);
    opts.onPage?.(out.length);
    if (page.length < 1000) break;
    if (out.length >= cap) return { sigs: out.reverse(), capped: true };
    before = page[page.length - 1].signature;
  }
  return { sigs: out.reverse(), capped: false };
}

interface RawTx {
  blockTime: number | null;
  meta: {
    fee: number;
    err: unknown;
    preTokenBalances?: TokenBalance[];
    postTokenBalances?: TokenBalance[];
  } | null;
  transaction: { message: { accountKeys: (string | { pubkey: string })[] } };
}

interface TokenBalance {
  accountIndex: number;
  mint: string;
  owner?: string;
  uiTokenAmount: { uiAmount: number | null; amount: string; decimals: number };
}

export async function getTransaction(signature: string, signal?: AbortSignal): Promise<RawTx | null> {
  return rpcHistory<RawTx | null>('getTransaction', [signature, { maxSupportedTransactionVersion: 0, encoding: 'jsonParsed' }], signal);
}

const keyOf = (k: string | { pubkey: string }) => (typeof k === 'string' ? k : k.pubkey);

/**
 * Wallet history as Tx records. Fees aren't in the signature list, so they're estimated from an
 * evenly spread sample of transactions the wallet paid for.
 */
export async function fetchSolanaHistory(
  address: string,
  opts: { signal?: AbortSignal; onPage?: (n: number) => void } = {},
): Promise<{ txs: Tx[]; capped: boolean; feePerTx: number; paidShare: number }> {
  const { sigs, capped } = await signaturesFor(address, opts);
  const valid = sigs.filter((s) => s.blockTime);
  let feeSum = 0;
  let paid = 0;
  let sampled = 0;
  const sampleSize = Math.min(24, valid.length);
  for (let i = 0; i < sampleSize; i++) {
    const s = valid[Math.floor((i * valid.length) / sampleSize)];
    try {
      const tx = await getTransaction(s.signature, opts.signal);
      if (!tx?.meta) continue;
      sampled++;
      if (keyOf(tx.transaction.message.accountKeys[0]) === address) {
        paid++;
        feeSum += tx.meta.fee;
      }
    } catch {
      /* skip this sample */
    }
  }
  const paidShare = sampled ? paid / sampled : 1;
  const feePerTx = paid ? feeSum / paid / 1e9 : 0.000005;
  const txs: Tx[] = valid.map((s) => ({
    hash: s.signature,
    ts: s.blockTime!,
    block: s.slot,
    from: address,
    to: '',
    value: 0,
    fee: feePerTx * paidShare,
    method: '',
    failed: Boolean(s.err),
  }));
  return { txs, capped, feePerTx, paidShare };
}

/* ---------- program-derived addresses ---------- */

const P = 2n ** 255n - 19n;
const D = (-121665n * modInv(121666n)) % P;

function mod(a: bigint) {
  const r = a % P;
  return r < 0n ? r + P : r;
}
function modPow(b: bigint, e: bigint): bigint {
  let r = 1n;
  b = mod(b);
  while (e > 0n) {
    if (e & 1n) r = (r * b) % P;
    b = (b * b) % P;
    e >>= 1n;
  }
  return r;
}
function modInv(a: bigint) {
  return modPow(a, P - 2n);
}

/** Whether 32 bytes decode to a point on the ed25519 curve. PDAs must not. */
export function isOnCurve(bytes: Uint8Array): boolean {
  let y = 0n;
  for (let i = 31; i >= 0; i--) y = (y << 8n) | BigInt(i === 31 ? bytes[i] & 0x7f : bytes[i]);
  if (y >= P) return false;
  const y2 = mod(y * y);
  const u = mod(y2 - 1n);
  const v = mod(D * y2 + 1n);
  const x2 = mod(u * modInv(v));
  if (x2 === 0n) return (bytes[31] & 0x80) === 0;
  return modPow(x2, (P - 1n) / 2n) === 1n;
}

async function sha256(data: Uint8Array): Promise<Uint8Array> {
  return new Uint8Array(await crypto.subtle.digest('SHA-256', data as BufferSource));
}

export async function findProgramAddress(seeds: Uint8Array[], programId: string): Promise<string> {
  const program = base58Decode(programId)!;
  const marker = new TextEncoder().encode('ProgramDerivedAddress');
  for (let bump = 255; bump >= 0; bump--) {
    const parts = [...seeds, new Uint8Array([bump]), program, marker];
    const buf = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
    let o = 0;
    for (const p of parts) {
      buf.set(p, o);
      o += p.length;
    }
    const hash = await sha256(buf);
    if (!isOnCurve(hash)) return base58Encode(hash);
  }
  throw new Error('No program address found');
}

export function associatedTokenAddress(owner: string, mint: string, tokenProgram = TOKEN_PROGRAM): Promise<string> {
  return findProgramAddress([base58Decode(owner)!, base58Decode(tokenProgram)!, base58Decode(mint)!], ATA_PROGRAM);
}

export interface SolanaReceipt {
  signature: string;
  ts: number;
  amount: number;
  /** Accounts in the transaction, to match against known claim programs. */
  accounts: string[];
}

/**
 * First time `mint` arrived in the wallet's associated token account inside [from, to].
 * Works even if the account was later closed, since its signature history remains.
 */
export async function firstReceipt(
  owner: string,
  mint: string,
  window: { from: number; to: number },
  opts: { tokenProgram?: string; signal?: AbortSignal } = {},
): Promise<SolanaReceipt | null> {
  const ata = await associatedTokenAddress(owner, mint, opts.tokenProgram);
  const { sigs } = await signaturesFor(ata, { cap: 3000, signal: opts.signal });
  const inWindow = sigs.filter((s) => s.blockTime && s.blockTime >= window.from && s.blockTime <= window.to && !s.err);
  for (const s of inWindow.slice(0, 4)) {
    const tx = await getTransaction(s.signature, opts.signal);
    if (!tx?.meta) continue;
    const keys = tx.transaction.message.accountKeys.map(keyOf);
    const idx = keys.indexOf(ata);
    const pre = tx.meta.preTokenBalances?.find((b) => b.accountIndex === idx && b.mint === mint);
    const post = tx.meta.postTokenBalances?.find((b) => b.accountIndex === idx && b.mint === mint);
    const delta = (post?.uiTokenAmount.uiAmount ?? 0) - (pre?.uiTokenAmount.uiAmount ?? 0);
    if (delta > 0) return { signature: s.signature, ts: s.blockTime!, amount: delta, accounts: keys };
  }
  return null;
}


/* ---------- merkle distributor claim status ---------- */

const enc = (s: string) => new TextEncoder().encode(s);
const u64le = (n: number) => {
  const b = new Uint8Array(8);
  new DataView(b.buffer).setBigUint64(0, BigInt(n), true);
  return b;
};

/** Distributor PDA: ["MerkleDistributor", (base,) mint, version]. */
export function distributorAddress(program: string, mint: string, version: number, base?: string): Promise<string> {
  const seeds = [enc('MerkleDistributor'), ...(base ? [base58Decode(base)!] : []), base58Decode(mint)!, u64le(version)];
  return findProgramAddress(seeds, program);
}

export function claimStatusAddress(program: string, claimant: string, distributor: string): Promise<string> {
  return findProgramAddress([enc('ClaimStatus'), base58Decode(claimant)!, base58Decode(distributor)!], program);
}

interface AccountInfo {
  data: [string, string];
}

/** Accounts in batches of 10 (public nodes refuse bigger batches). */
export async function getAccounts(keys: string[], signal?: AbortSignal): Promise<(AccountInfo | null)[]> {
  const out: (AccountInfo | null)[] = [];
  for (let i = 0; i < keys.length; i += 10) {
    const res = await rpc<{ value: (AccountInfo | null)[] }>('getMultipleAccounts', [keys.slice(i, i + 10), { encoding: 'base64' }], signal);
    out.push(...res.value);
  }
  return out;
}

/** ClaimStatus layout: discriminator(8) claimant(32) locked(u64) locked_withdrawn(u64) unlocked(u64). */
export function claimStatusAmount(info: AccountInfo, decimals: number): number {
  const bytes = Uint8Array.from(atob(info.data[0]), (c) => c.charCodeAt(0));
  const view = new DataView(bytes.buffer);
  const locked = view.getBigUint64(40, true);
  const unlocked = view.getBigUint64(56, true);
  return Number(locked + unlocked) / 10 ** decimals;
}
