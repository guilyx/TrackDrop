export type Rule =
  | { kind: 'activity'; minTxs: number; minMonths?: number }
  | { kind: 'contracts'; contracts: string[]; minTxs?: number }
  | { kind: 'arbitrum-points' };

export type Allocation =
  | { kind: 'fixed'; amount: number }
  | { kind: 'tiers'; tiers: { min: number; amount: number }[] }
  | { kind: 'variable' };

export interface AirdropDef {
  id: string;
  ticker: string;
  project: string;
  /** Chain where the qualifying activity happened. */
  chainId: number;
  /** Chain where the token was claimed. */
  claimChainId: number;
  /** Token contract on the claim chain. */
  token: string;
  /** Claim / distributor contracts, when known. */
  distributors?: string[];
  snapshot: string;
  claimStart: string;
  claimEnd?: string;
  rule: Rule;
  allocation: Allocation;
  /** One line on who qualified, used in the UI. */
  criteria: string;
  coingecko: string;
  binance?: string;
  source: string;
}

export const AIRDROPS: AirdropDef[] = [];
