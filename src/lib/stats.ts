import type { Journey } from '../analysis/journey.ts';
import type { AirdropResult } from '../analysis/airdrops.ts';
import { tierFor } from '../analysis/gas.ts';
import { getStatsOptOut } from './storage.ts';
import type { RankKey, StatsResponse, WalletSummary } from './statsTypes.ts';

export type { StatsResponse, RankKey };

/** What leaves the browser: counts and statuses. Addresses go along only to be hashed into an id. */
export function summarize(addresses: string[], j: Journey, airdrops: AirdropResult[]): WalletSummary {
  const first = new Date(j.first.ts * 1000);
  const claimed = airdrops.filter((r) => r.status === 'claimed');
  return {
    addresses,
    families: j.families,
    chains: j.chains.length,
    txs: j.totalTxs,
    activeDays: j.activeDays,
    firstMonth: first.getUTCFullYear() * 12 + first.getUTCMonth(),
    gasUsd: Math.round(j.gasUsd * 100) / 100,
    gasTier: tierFor(j.gasUsd).name,
    archetype: j.archetype.title,
    dropsClaimed: claimed.length,
    claimedUsd: Math.round(claimed.reduce((s, r) => s + (r.claimUsd ?? 0), 0)),
    drops: Object.fromEntries(airdrops.map((r) => [r.def.id, r.status])),
  };
}

/** Sends the summary (kept unless this browser opted out) and returns how it ranks. Never throws. */
export async function compareWallet(summary: WalletSummary): Promise<StatsResponse | undefined> {
  try {
    const res = await fetch('/api/stats', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ summary, store: !getStatsOptOut() }),
      signal: AbortSignal.timeout(10_000),
    });
    if (!res.ok) return undefined;
    return (await res.json()) as StatsResponse;
  } catch {
    return undefined;
  }
}

export const RANK_COPY: Record<RankKey, { label: string; sub: string }> = {
  txs: { label: 'Transactions', sub: 'of wallets sent fewer' },
  gasUsd: { label: 'Gas', sub: 'of wallets paid less' },
  dropsClaimed: { label: 'Airdrops', sub: 'of wallets claimed fewer' },
  earlier: { label: 'Start date', sub: 'of wallets started later' },
  chains: { label: 'Chains', sub: 'of wallets used fewer' },
  activeDays: { label: 'Active days', sub: 'of wallets were active less' },
  claimedUsd: { label: 'Airdrop value', sub: 'of wallets claimed less' },
};
