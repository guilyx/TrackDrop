/** Shared between the browser and the /api/stats function. Types only: no runtime code. */

export interface WalletSummary {
  /** Sent so the server can hash them into an id. Never stored. */
  addresses: string[];
  families: string[];
  chains: number;
  txs: number;
  activeDays: number;
  /** Month of the first transaction as year * 12 + month (0-based). */
  firstMonth?: number;
  gasUsd: number;
  gasTier: string;
  archetype: string;
  dropsClaimed: number;
  claimedUsd: number;
  /** Airdrop id -> status. */
  drops: Record<string, string>;
}

export interface StatsRequest {
  summary: WalletSummary;
  /** false: compare only, keep nothing. */
  store: boolean;
}

export type RankKey = 'txs' | 'chains' | 'activeDays' | 'gasUsd' | 'dropsClaimed' | 'claimedUsd' | 'earlier';

export interface StatsResponse {
  /** Other wallets in the table. */
  n: number;
  /** Share of other wallets below this one (above, for "earlier"). Only once n reaches the minimum. */
  ranks?: Partial<Record<RankKey, number>>;
  /** For each drop this wallet claimed: share of checked wallets that claimed it too. */
  drops?: Record<string, number>;
}
