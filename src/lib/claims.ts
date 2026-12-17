/**
 * Fetch the token arrivals that could be an airdrop claim, per address family.
 * Each returns TokenTransfer records into `address`; the evaluator decides which count.
 */
import { getChain, type Chain } from './chains.ts';
import { fetchTokenTransfers, usableSources } from './sources.ts';
import { firstReceipt, TOKEN_2022_PROGRAM, TOKEN_PROGRAM } from './solana.ts';
import { getEvents, blockTimestamp } from './starknet.ts';
import { fetchHyperliquidLedger } from './hyperliquid.ts';
import type { AirdropDef } from '../data/airdrops.ts';
import type { TokenTransfer } from '../analysis/types.ts';

const DAY = 86400;
const window = (def: AirdropDef) => {
  const from = Date.parse(def.claimStart) / 1000 - DAY;
  const to = def.claimEnd ? Date.parse(def.claimEnd) / 1000 : from + 400 * DAY;
  return { from, to };
};

async function evmTransfers(chain: Chain, address: string, token: string, apiKey?: string, signal?: AbortSignal): Promise<TokenTransfer[] | undefined> {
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

  if (family === 'evm') {
    const targets = [{ chainId: def.claimChainId, token: def.token }, ...(def.extraClaims ?? [])];
    const results = await Promise.all(
      targets.map(async (t) => {
        const chain = getChain(t.chainId);
        return chain ? evmTransfers(chain, address, t.token, opts.apiKey, opts.signal) : undefined;
      }),
    );
    if (results.every((r) => r === undefined)) return undefined;
    return results.flatMap((r) => r ?? []);
  }

  if (family === 'solana') {
    const program = def.tokenProgram === 'token2022' ? TOKEN_2022_PROGRAM : TOKEN_PROGRAM;
    const receipt = await firstReceipt(address, def.token, { from, to }, { tokenProgram: program, signal: opts.signal });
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

  if (family === 'hyperliquid') {
    const ledger = await fetchHyperliquidLedger(address, opts.signal);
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
