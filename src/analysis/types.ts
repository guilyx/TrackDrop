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
  /** 4-byte selector, or '0x' for plain transfers. */
  method: string;
  failed: boolean;
}

export interface TokenTransfer {
  hash: string;
  ts: number;
  from: string;
  to: string;
  token: string;
  symbol: string;
  amount: number;
}

export type ChainStatus = 'queued' | 'loading' | 'done' | 'error' | 'skipped';

export interface ChainHistory {
  chainId: number;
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
}

export interface WalletData {
  address: string;
  ens?: string;
  fetchedAt: number;
  chains: ChainHistory[];
  sample?: boolean;
}
