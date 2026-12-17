import type { ChainHistory, TokenTransfer, Tx, WalletData } from './types.ts';
import { AIRDROPS, type AirdropDef, type Rule } from '../data/airdrops.ts';

export type AirdropStatus = 'claimed' | 'eligible' | 'close' | 'late' | 'absent' | 'unknown';

export interface AirdropResult {
  def: AirdropDef;
  status: AirdropStatus;
  /** Plain-language reason, shown under the status. */
  detail: string;
  claim?: TokenTransfer;
  /** Tokens the wallet probably qualified for, when the allocation was fixed or tiered. */
  estAmount?: number;
  /** Estimated Arbitrum points, for the ARB drop. */
  points?: number;
  daysLate?: number;
  /** Filled in once prices load. */
  claimUsd?: number;
  todayUsd?: number;
}

const DAY = 86400;
const tsOf = (iso: string) => Date.parse(iso) / 1000;

function history(data: WalletData, chainId: number): ChainHistory | undefined {
  return data.chains.find((c) => c.chainId === chainId);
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

function ruleMet(rule: Rule, before: Tx[], data: WalletData, snapshot: number): { met: boolean; points?: number } {
  switch (rule.kind) {
    case 'activity': {
      const months = monthsOf(before);
      return { met: before.length >= rule.minTxs && months >= (rule.minMonths ?? 1) };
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
  const me = data.address.toLowerCase();

  const claimChainTxs = new Map((history(data, def.claimChainId)?.txs ?? []).map((t) => [t.hash, t]));
  const distributors = new Set((def.distributors ?? []).map((d) => d.toLowerCase()));
  const claim = claims
    ?.filter((c) => c.to === me && c.ts >= claimStart - DAY && c.ts <= claimEnd)
    .find((c) => {
      const own = claimChainTxs.get(c.hash);
      if (own && distributors.has(own.to)) return true;
      if (distributors.has(c.from)) return true;
      // Without a known distributor, accept a transfer the wallet itself triggered early in the window.
      return Boolean(own) && c.ts <= claimStart + 45 * DAY && !distributors.size;
    });

  if (!h || h.status !== 'done') {
    if (claim) return { def, status: 'claimed', detail: 'Claim found.', claim };
    return { def, status: 'unknown', detail: h?.status === 'skipped' ? 'Needs an Etherscan key to check.' : 'Could not read this chain.' };
  }

  const before = h.txs.filter((t) => t.ts < snapshot);
  const { met, points } = ruleMet(def.rule, before, data, snapshot);
  const estAmount = met ? tierAmount(def, points) : undefined;

  if (claim) {
    return { def, status: 'claimed', detail: `Claimed ${def.ticker} on ${new Date(claim.ts * 1000).toISOString().slice(0, 10)}.`, claim, points, estAmount };
  }
  if (met) {
    return {
      def,
      status: 'eligible',
      detail: 'Your activity before the snapshot fits the criteria, but no claim from this wallet turned up.',
      points,
      estAmount,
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

export function evaluateAll(data: WalletData, claims: Record<string, TokenTransfer[] | undefined>): AirdropResult[] {
  return AIRDROPS.map((def) => evaluateAirdrop(def, data, claims[def.id]));
}

export { AIRDROPS };
export type { AirdropDef };
