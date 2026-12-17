/**
 * Recognising and converting addresses from the families TrackDrop reads.
 * Small self-contained implementations of base58 and bech32, so no crypto libraries are needed.
 */
import type { Family } from './chains.ts';

/* ---------- base58 (Bitcoin alphabet, as used by Solana) ---------- */

const B58 = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';
const B58_MAP = new Map([...B58].map((c, i) => [c, i]));

export function base58Decode(s: string): Uint8Array | null {
  let n = 0n;
  for (const ch of s) {
    const v = B58_MAP.get(ch);
    if (v === undefined) return null;
    n = n * 58n + BigInt(v);
  }
  const bytes: number[] = [];
  while (n > 0n) {
    bytes.unshift(Number(n & 0xffn));
    n >>= 8n;
  }
  for (const ch of s) {
    if (ch !== '1') break;
    bytes.unshift(0);
  }
  return new Uint8Array(bytes);
}

export function base58Encode(bytes: Uint8Array): string {
  let n = 0n;
  for (const b of bytes) n = (n << 8n) | BigInt(b);
  let out = '';
  while (n > 0n) {
    out = B58[Number(n % 58n)] + out;
    n /= 58n;
  }
  for (const b of bytes) {
    if (b !== 0) break;
    out = '1' + out;
  }
  return out;
}

/* ---------- bech32 (BIP-173), for Cosmos addresses ---------- */

const CHARSET = 'qpzry9x8gf2tvdw0s3jn54khce6mua7l';
const GEN = [0x3b6a57b2, 0x26508e6d, 0x1ea119fa, 0x3d4233dd, 0x2a1462b3];

function polymod(values: number[]): number {
  let chk = 1;
  for (const v of values) {
    const top = chk >> 25;
    chk = ((chk & 0x1ffffff) << 5) ^ v;
    for (let i = 0; i < 5; i++) if ((top >> i) & 1) chk ^= GEN[i];
  }
  return chk;
}

const hrpExpand = (hrp: string) => [...[...hrp].map((c) => c.charCodeAt(0) >> 5), 0, ...[...hrp].map((c) => c.charCodeAt(0) & 31)];

export function bech32Decode(s: string): { prefix: string; words: number[] } | null {
  const str = s.toLowerCase();
  if (str !== s && s.toUpperCase() !== s) return null;
  const pos = str.lastIndexOf('1');
  if (pos < 1 || pos + 7 > str.length || str.length > 90) return null;
  const prefix = str.slice(0, pos);
  const words: number[] = [];
  for (const ch of str.slice(pos + 1)) {
    const v = CHARSET.indexOf(ch);
    if (v === -1) return null;
    words.push(v);
  }
  if (polymod([...hrpExpand(prefix), ...words]) !== 1) return null;
  return { prefix, words: words.slice(0, -6) };
}

export function bech32Encode(prefix: string, words: number[]): string {
  const values = [...hrpExpand(prefix), ...words, 0, 0, 0, 0, 0, 0];
  const mod = polymod(values) ^ 1;
  const checksum = Array.from({ length: 6 }, (_, i) => (mod >> (5 * (5 - i))) & 31);
  return `${prefix}1${[...words, ...checksum].map((w) => CHARSET[w]).join('')}`;
}

function convertBits(data: number[], from: number, to: number, pad: boolean): number[] | null {
  let acc = 0;
  let bits = 0;
  const out: number[] = [];
  const maxv = (1 << to) - 1;
  for (const v of data) {
    acc = (acc << from) | v;
    bits += from;
    while (bits >= to) {
      bits -= to;
      out.push((acc >> bits) & maxv);
    }
  }
  if (pad && bits > 0) out.push((acc << (to - bits)) & maxv);
  else if (!pad && (bits >= from || ((acc << (to - bits)) & maxv))) return null;
  return out;
}

/** bech32 address from raw bytes, e.g. an EVM address on an ethsecp256k1 Cosmos chain (dym1…, init1…). */
export function bytesToBech32(prefix: string, bytes: Uint8Array): string {
  return bech32Encode(prefix, convertBits([...bytes], 8, 5, true)!);
}

export function evmToBech32(prefix: string, evm: string): string {
  const hex = evm.slice(2);
  const bytes = new Uint8Array(hex.length / 2);
  for (let i = 0; i < bytes.length; i++) bytes[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  return bytesToBech32(prefix, bytes);
}

/** Same key, different chain: cosmos1… -> osmo1…. Only valid between chains sharing a coin type. */
export function convertBech32(address: string, prefix: string): string | null {
  const d = bech32Decode(address);
  return d ? bech32Encode(prefix, d.words) : null;
}

/* ---------- classification ---------- */

export const isEvmAddress = (s: string) => /^0x[0-9a-fA-F]{40}$/.test(s);
/** Starknet addresses are field elements: 0x followed by up to 64 hex digits, longer than an EVM address. */
export const isStarknetAddress = (s: string) => /^0x[0-9a-fA-F]{41,64}$/.test(s);
export const isSolanaAddress = (s: string) => /^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(s) && base58Decode(s)?.length === 32;
export const isCosmosAddress = (s: string) => {
  const d = bech32Decode(s);
  return Boolean(d && d.words.length >= 32);
};
export const looksLikeName = (s: string) => /^[^\s/,]+\.[a-z]{2,}$/i.test(s) && !isEvmAddress(s);

export function classify(raw: string): { family: Family; address: string } | { name: string } | null {
  const s = raw.trim();
  if (!s) return null;
  if (isEvmAddress(s)) return { family: 'evm', address: s.toLowerCase() };
  if (isStarknetAddress(s)) return { family: 'starknet', address: normalizeStarknet(s) };
  if (isCosmosAddress(s)) return { family: 'cosmos', address: s.toLowerCase() };
  if (isSolanaAddress(s)) return { family: 'solana', address: s };
  if (looksLikeName(s)) return { name: s.toLowerCase() };
  return null;
}

export const normalizeStarknet = (s: string) => `0x${s.slice(2).toLowerCase().padStart(64, '0')}`;

/** Split a multi-wallet input ("0xabc, name.eth, 7xKX…") into parts. */
export const splitInput = (s: string) =>
  s
    .split(/[\s,+]+/)
    .map((x) => x.trim())
    .filter(Boolean);

export const FAMILY_LABEL: Record<Family, string> = {
  evm: 'EVM',
  solana: 'Solana',
  starknet: 'Starknet',
  cosmos: 'Cosmos',
  hyperliquid: 'Hyperliquid',
};
