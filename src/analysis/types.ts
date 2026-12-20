import type { ChainId, Family } from '../lib/chains.ts';

/** A transaction trimmed down to what the analysis needs. Addresses are lowercase. */
export interface Tx {
  hash: string;
  /** Unix seconds */
  ts: number;
  block: number;
  from: string;
  /** Empty string for contract creations. */
  to: string;
  /** Native value sent, in whole units (ETH, POL...). */
  value: number;
  /** Fee paid in native units, L1 data fee included when the explorer reports it. */
  fee: number;
  /** Gas price paid, in gwei (EVM only). */
  gasPrice?: number;
  /** 4-byte selector, or '0x' for plain transfers. */
  method: string;
  failed: boolean;
}

export interface TokenTransfer {
  /** Chain the transfer happened on, when a drop could be claimed on several. */
  chainId?: ChainId;
  hash: string;
  ts: number;
  from: string;
  to: string;
  token: string;
  symbol: string;
  amount: number;
}


export type ChainStatus = 'queued' | 'loading' | 'done' | 'error' | 'skipped';

/** For chains where only counts are available (Cosmos state, Starknet nonce sampling). */
export interface Aggregate {
  total: number;
  /** Transactions per calendar month (UTC), keyed YYYY-MM, when known. */
  monthly?: Record<string, number>;
  firstTs?: number;
  lastTs?: number;
}

export interface ChainHistory {
  chainId: ChainId;
  /** The address used on this chain (Cosmos addresses differ per chain). */
  address?: string;
  status: ChainStatus;
  /** Transactions sent by the wallet, oldest first. */
  txs: Tx[];
  /** Plain transactions received (not counting token transfers). */
  received: number;
  /** Timestamp of the first transaction received, if any. */
  firstReceivedTs?: number;
  /** Latest block seen by the explorer. */
  headBlock?: number;
  /** Timestamp of the chain's block 1, used to say how early the wallet was. */
  genesisTs?: number;
  capped?: boolean;
  source?: string;
  error?: string;
  aggregate?: Aggregate;
  /** Fees were estimated from a sample of transactions (Solana). */
  estimatedFees?: boolean;
}

export interface WalletAddress {
  family: Family;
  address: string;
  /** The name the visitor typed, for ENS inputs. */
  label?: string;
}

export interface WalletData {
  /** Primary address (the first one given), lowercase for EVM. */
  address: string;
  addresses?: WalletAddress[];
  ens?: string;
  fetchedAt: number;
  chains: ChainHistory[];
  sample?: boolean;
}

/** A pseudo-transfer `from` meaning "eligible for this amount but never claimed". */
export const ELIGIBLE_UNCLAIMED = 'eligible:unclaimed';
