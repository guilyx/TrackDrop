import { ELIGIBLE_UNCLAIMED, type ChainHistory, type TokenTransfer, type Tx, type WalletData } from './types.ts';
import type { ChainId } from '../lib/chains.ts';
import { convertBech32, evmToBech32 } from '../lib/addresses.ts';
import { AIRDROPS, type AirdropDef, type Rule } from '../data/airdrops.ts';

export type AirdropStatus = 'claimed' | 'eligible' | 'close' | 'late' | 'absent' | 'unknown';

export interface AirdropResult {
  def: AirdropDef;
  status: AirdropStatus;
  /** Plain-language reason, shown under the status. */
  detail: string;
  /** The claim, with `amount` summed over every tranche. */
  claim?: TokenTransfer;
  /** Individual tranches, when there was more than one. */
  claimParts?: TokenTransfer[];
  /** Tokens the wallet probably qualified for, when the allocation was fixed or tiered. */
  estAmount?: number;
  /** Estimated Arbitrum points, for the ARB drop. */
  points?: number;
  daysLate?: number;
  /** For "close": the wallet was around but never touched the protocol. */
  notUsed?: boolean;
  /** Which of the profile's addresses this result is for. */
  address?: string;
  /** Filled in once prices load. */
  claimUsd?: number;
  todayUsd?: number;
}

const DAY = 86400;
const ZERO = '0x0000000000000000000000000000000000000000';
const tsOf = (iso: string) => Date.parse(iso) / 1000;

function history(data: WalletData, chainId: ChainId): ChainHistory | undefined {
  return data.chains.find((c) => String(c.chainId) === String(chainId));
}

const monthsOf = (txs: Tx[]) =>
  new Set(txs.map((t) => new Date(t.ts * 1000).toISOString().slice(0, 7))).size;

/** Points Arbitrum's published criteria would give, counting only what's measurable from txs. */
export function arbitrumPoints(arbTxs: Tx[], novaTxs: Tx[]): number {
  let pts = 0;
  if (arbTxs.length > 0) pts += 1; // funds had to arrive somehow; most came over the bridge
  const months = monthsOf(arbTxs);
  if (months >= 2) pts++;
  if (months >= 6) pts++;
  if (months >= 9) pts++;
  const n = Math.max(arbTxs.length, new Set(arbTxs.map((t) => t.to).filter(Boolean)).size);
  if (n > 4) pts++;
  if (n > 10) pts++;
  if (n > 25) pts++;
  if (n > 100) pts++;
  if (novaTxs.length >= 3) pts++;
  if (novaTxs.length >= 5) pts++;
  if (novaTxs.length >= 10) pts++;
  return pts;
}

const weeksOf = (txs: Tx[]) => new Set(txs.map((t) => Math.floor((t.ts + 3 * DAY) / (7 * DAY)))).size;
const daysOf = (txs: Tx[]) => new Set(txs.map((t) => Math.floor(t.ts / DAY))).size;

/** OP airdrop #1: 776.86 OP for using Optimism on more than one day, +1,692.49 for 4+ active weeks. */
export function optimismAmount(before: Tx[]): number {
  if (daysOf(before) < 2) return 0;
  return 776.86 + (weeksOf(before) >= 4 ? 1692.49 : 0);
}

function ruleMet(rule: Rule, before: Tx[], data: WalletData, snapshot: number): { met: boolean; points?: number; amount?: number } {
  switch (rule.kind) {
    case 'activity': {
      const span = before.length ? (before[before.length - 1].ts - before[0].ts) / DAY : 0;
      const contracts = new Set(before.map((t) => t.to).filter(Boolean)).size;
      const met =
        before.length >= Math.max(1, rule.minTxs ?? 1) &&
        monthsOf(before) >= (rule.minMonths ?? 0) &&
        daysOf(before) >= (rule.minDays ?? 0) &&
        weeksOf(before) >= (rule.minWeeks ?? 0) &&
        contracts >= (rule.minContracts ?? 0) &&
        span >= (rule.minSpanDays ?? 0);
      return { met };
    }
    case 'contracts': {
      const set = new Set(rule.contracts.map((c) => c.toLowerCase()));
      return { met: before.filter((t) => set.has(t.to)).length >= (rule.minTxs ?? 1) };
    }
    case 'arbitrum-points': {
      const nova = (history(data, 42170)?.txs ?? []).filter((t) => t.ts < snapshot);
      const points = arbitrumPoints(before, nova);
      return { met: points >= 3, points };
    }
    case 'optimism-1': {
      const amount = optimismAmount(before);
      return { met: amount > 0, amount: amount || undefined };
    }
    case 'claim-only':
      return { met: false };
  }
}

function tierAmount(def: AirdropDef, points?: number): number | undefined {
  const a = def.allocation;
  if (a.kind === 'fixed') return a.amount;
  if (a.kind === 'tiers' && points !== undefined) {
    let amount: number | undefined;
    for (const t of a.tiers) if (points >= t.min) amount = t.amount;
    return amount;
  }
  return undefined;
}

/**
 * Decide what happened with one airdrop. `claims` holds the token transfers into the wallet
 * for that airdrop's token on its claim chain (undefined when the claim chain couldn't be read).
 */
export function evaluateAirdrop(def: AirdropDef, data: WalletData, claims?: TokenTransfer[]): AirdropResult {
  const snapshot = tsOf(def.snapshot);
  const claimStart = tsOf(def.claimStart);
  const claimEnd = def.claimEnd ? tsOf(def.claimEnd) : claimStart + 365 * DAY;
  const h = history(data, def.chainId);
  // Solana addresses are case-sensitive; EVM and Starknet are compared lowercase.
  const me = (def.family ?? 'evm') === 'solana' ? data.address : data.address.toLowerCase();

  const norm = (a: string) => ((def.family ?? 'evm') === 'solana' ? a : a.toLowerCase());
  // Claim contracts per chain: the same address can be a different contract on another chain.
  const targets = [
    { chainId: def.claimChainId, distributors: def.distributors, mintOnClaim: def.mintOnClaim, mintRequiresCall: def.mintRequiresCall },
    ...(def.extraClaims ?? []),
  ].map((t) => ({ ...t, set: new Set((t.distributors ?? []).map(norm)) }));
  const targetFor = (c: TokenTransfer) => targets.find((t) => String(t.chainId) === String(c.chainId ?? def.claimChainId)) ?? targets[0];
  const ownTx = (chainId: ChainId, hash: string) => history(data, chainId)?.txs.find((t) => t.hash === hash);
  const calledBefore = (chainId: ChainId, set: Set<string>, ts: number) =>
    (history(data, chainId)?.txs ?? []).some((t) => set.has(t.to) && t.ts <= ts + 600 && t.ts >= ts - 3 * DAY);
  const anyDistributors = targets.some((t) => t.set.size);
  // A detector can report "eligible, never claimed" (e.g. Jupiter's proof API with no ClaimStatus).
  const unclaimed = claims?.find((c) => c.from === ELIGIBLE_UNCLAIMED);
  const matches = (claims ?? [])
    .filter((c) => c.from !== ELIGIBLE_UNCLAIMED)
    .filter((c) => c.to === me && c.ts >= claimStart - DAY && c.ts <= claimEnd)
    .filter((c) => {
      const t = targetFor(c);
      // Tokens sent by a known claim contract or treasury count, whoever sent the transaction:
      // many claims went through relayers, smart wallets or claim bots.
      if (t.set.has(c.from)) return true;
      if (t.mintOnClaim && c.from === ZERO) {
        // Some tokens are also minted by bridging (ZRO is an OFT): then the wallet must have called the claim contract just before.
        return t.mintRequiresCall ? calledBefore(t.chainId, t.set, c.ts) : true;
      }
      const own = ownTx(t.chainId, c.hash);
      if (own && t.set.has(own.to)) return true;
      // Without a known distributor, accept an arrival early in the window: one the wallet triggered
      // itself, or on Solana (where the token account history is all we have).
      return (Boolean(own) || (def.family ?? 'evm') === 'solana') && c.ts <= claimStart + 60 * DAY && !anyDistributors;
    })
    .sort((a, b) => a.ts - b.ts);
  // Claim-and-stake or holding-contract claims: the wallet's own call is the only trace.
  let callClaim: TokenTransfer | undefined;
  if (!matches.length && def.callClaims?.length) {
    const set = new Set(def.callClaims.map(norm));
    const t = (history(data, def.claimChainId)?.txs ?? []).find((x) => set.has(x.to) && !x.failed && x.ts >= claimStart - DAY && x.ts <= claimEnd);
    if (t) callClaim = { hash: t.hash, ts: t.ts, from: 'call', to: me, token: def.token, symbol: def.ticker, amount: 0 };
  }
  // Some drops paid out in several tranches (phases, waves): add them up.
  const claim: TokenTransfer | undefined = matches.length
    ? { ...matches[0], amount: matches.reduce((sum, c) => sum + c.amount, 0) }
    : callClaim;
  const claimParts = matches.length > 1 ? matches : undefined;

  if (!claim && unclaimed) {
    return {
      def,
      status: 'eligible',
      detail: `Eligible for ${unclaimed.amount.toLocaleString('en-US', { maximumFractionDigits: 2 })} ${def.ticker}, never claimed.`,
      estAmount: unclaimed.amount,
    };
  }

  if (def.rule.kind === 'claim-only') {
    if (claim)
      return {
        def,
        status: 'claimed',
        detail: !claim.amount
          ? claim.from === 'call'
            ? `Claimed ${def.ticker} (sent to a staking or holding contract, so the amount isn't visible here).`
            : `Received ${def.ticker} at genesis; the amount isn't public onchain.`
          : def.detector === 'hl-ledger'
            ? `Received ${def.ticker} at genesis on ${new Date(claim.ts * 1000).toISOString().slice(0, 10)}.`
            : `Claimed ${def.ticker}.`,
        claim,
        claimParts,
      };
    if (claims === undefined)
      return {
        def,
        status: 'unknown',
        detail:
          (def.family ?? 'evm') === 'solana' && !def.detector
            ? 'Needs a Solana RPC with full history. Add one in settings (top right).'
            : 'Could not check this one right now.',
      };
    return { def, status: 'absent', detail: `No claim found. ${def.criteria}` };
  }

  if (!h || h.status !== 'done') {
    if (claim) return { def, status: 'claimed', detail: 'Claim found.', claim, claimParts };
    return { def, status: 'unknown', detail: h?.status === 'skipped' ? 'Needs an Etherscan key to check.' : 'Could not read this chain.' };
  }

  const before = h.txs.filter((t) => t.ts < snapshot);
  const { met, points, amount } = ruleMet(def.rule, before, data, snapshot);
  const estAmount = met ? amount ?? tierAmount(def, points) : undefined;

  if (claim) {
    return {
      def,
      status: 'claimed',
      detail: `${def.detector === 'hl-ledger' ? 'Received' : 'Claimed'} ${def.ticker} on ${new Date(claim.ts * 1000).toISOString().slice(0, 10)}${claimParts ? ` in ${claimParts.length} parts` : ''}.`,
      claim,
      claimParts,
      points,
      estAmount,
    };
  }
  if (met) {
    return {
      def,
      status: 'eligible',
      detail:
        def.strength === 'strong'
          ? 'Your activity before the snapshot fits the criteria, but no claim from this wallet turned up.'
          : `Active before the snapshot, which may have been enough: ${def.criteria} No claim turned up.`,
      points,
      estAmount,
    };
  }
  if (before.length > 0 && def.rule.kind === 'contracts') {
    const chainName = def.chainId === 1 ? 'Ethereum' : 'the chain';
    return {
      def,
      status: 'close',
      notUsed: true,
      detail: `Active on ${chainName} before the snapshot (${before.length} tx), but never used ${def.project}.`,
    };
  }
  if (before.length > 0) {
    return {
      def,
      status: 'close',
      detail:
        def.rule.kind === 'arbitrum-points'
          ? `About ${points} of the 3 points needed.`
          : `Active before the snapshot (${before.length} tx), but under the bar: ${def.criteria}`,
      points,
    };
  }
  if (h.txs.length > 0) {
    const first = h.txs[0].ts;
    const daysLate = Math.round((first - snapshot) / DAY);
    return { def, status: 'late', detail: `First transaction came ${daysLate} days after the snapshot.`, daysLate };
  }
  return { def, status: 'absent', detail: 'No activity on this chain.' };
}

const RANK: AirdropStatus[] = ['claimed', 'eligible', 'close', 'late', 'unknown', 'absent'];

/** Addresses in the profile that a drop could have gone to. */
export function addressesFor(def: AirdropDef, data: WalletData): string[] {
  const inputs = data.addresses ?? [{ family: 'evm' as const, address: data.address }];
  const families = def.families ?? [def.family ?? 'evm'];
  const out: string[] = [];
  for (const family of families) {
    if (family === 'cosmos') {
      if (def.cosmos) {
        const { prefix, coinTypes } = def.cosmos;
        if (coinTypes.includes(118))
          for (const a of inputs.filter((x) => x.family === 'cosmos')) {
            const c = convertBech32(a.address, prefix);
            if (c) out.push(c);
          }
        if (coinTypes.includes(60)) for (const a of inputs.filter((x) => x.family === 'evm')) out.push(evmToBech32(prefix, a.address));
      } else {
        // Cosmos histories carry the chain-specific address.
        out.push(...data.chains.filter((c) => String(c.chainId) === String(def.claimChainId) && c.address).map((c) => c.address!));
      }
      continue;
    }
    const want = family === 'hyperliquid' ? 'evm' : family;
    out.push(...inputs.filter((a) => a.family === want).map((a) => a.address));
  }
  return [...new Set(out)];
}

/** The profile as seen by one address: only that address's histories. */
export function viewFor(data: WalletData, address: string): WalletData {
  return { ...data, address, chains: data.chains.filter((c) => !c.address || c.address === address) };
}

/**
 * Evaluate every drop for every address that could have received it, keeping the best outcome.
 * `claims` is keyed by `${airdropId}|${address}`.
 */
export function evaluateAll(data: WalletData, claims: Record<string, TokenTransfer[] | undefined>, defs: AirdropDef[] = AIRDROPS): AirdropResult[] {
  const out: AirdropResult[] = [];
  for (const def of defs) {
    const addrs = addressesFor(def, data);
    if (!addrs.length) continue;
    const results = addrs.map((a) => ({ ...evaluateAirdrop(def, viewFor(data, a), claims[`${def.id}|${a}`]), address: a }));
    results.sort((a, b) => RANK.indexOf(a.status) - RANK.indexOf(b.status));
    const best = results[0];
    // Two wallets that both claimed: add them up.
    const claimed = results.filter((r) => r.status === 'claimed' && r.claim);
    if (claimed.length > 1) {
      // Collect the parts before overwriting best.claim (best is one of `claimed`).
      const parts = claimed.flatMap((r) => r.claimParts ?? [r.claim!]);
      best.claim = { ...claimed[0].claim!, amount: parts.reduce((s, c) => s + c.amount, 0) };
      best.claimParts = parts;
      best.detail = `Claimed by ${claimed.length} of your wallets.`;
    }
    out.push(best);
  }
  return out;
}

export { AIRDROPS };
export type { AirdropDef };
