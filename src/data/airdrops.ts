import type { ChainId, Family } from '../lib/chains.ts';

/**
 * Past airdrops TrackDrop checks a wallet against.
 *
 * Token and claim-contract addresses were checked onchain (Blockscout / Scrollscan / RPC) and
 * dates against each project's own announcement, on 2026-12-17. `rule` is a simplified,
 * transaction-only version of the published criteria; `strength` says how much to trust it.
 */

export type Rule =
  | {
      kind: 'activity';
      minTxs?: number;
      minMonths?: number;
      /** Distinct active days. */
      minDays?: number;
      /** Distinct ISO weeks. */
      minWeeks?: number;
      /** Distinct contracts called. */
      minContracts?: number;
      /** Days between first and last transaction. */
      minSpanDays?: number;
    }
  | { kind: 'contracts'; contracts: string[]; minTxs?: number }
  | { kind: 'arbitrum-points' }
  | { kind: 'optimism-1' }
  /** Eligibility can't be judged from transactions; only look for a claim. */
  | { kind: 'claim-only' };

export type Allocation =
  | { kind: 'fixed'; amount: number }
  | { kind: 'tiers'; tiers: { min: number; amount: number }[] }
  | { kind: 'variable' };


/** Another chain the same token could be claimed on (e.g. ZRO on every LayerZero chain). */
export interface ExtraClaim {
  chainId: number;
  token: string;
  distributors?: string[];
  mintOnClaim?: boolean;
}

export interface AirdropDef {
  id: string;
  ticker: string;
  project: string;
  /** Address family the drop went to. Defaults to EVM. */
  family?: Family;
  /** Chain where the qualifying activity happened. */
  chainId: ChainId;
  /** Chain where the token was claimed. */
  claimChainId: ChainId;
  /** Token contract (EVM, Starknet), mint (Solana) or denom (Cosmos) on the claim chain. */
  token: string;
  /** Solana: SPL Token or Token-2022. */
  tokenProgram?: 'spl' | 'token2022';
  /** Starknet: whether Transfer's from/to are event keys (Cairo 1 OZ) or data (Cairo 0). */
  starknetLayout?: 'keys' | 'data';
  extraClaims?: ExtraClaim[];
  /** Starknet: block range of the claim window, so event queries stay small. */
  claimBlocks?: [number, number];
  /** Hyperliquid: ledger update type that records the distribution. */
  ledgerType?: string;
  /**
   * How to look for the claim, when it isn't a plain token transfer for the family:
   * - starknet-index: lookup in the bundled STRK provisions index (by Starknet recipient or Ethereum identity)
   * - hl-ledger: Hyperliquid ledger entry (spotGenesis)
   * - cosmos-genesis: account existed at genesis (account_number below the first module account)
   * - neutron: Neutron's airdrop contract, queried directly
   */
  detector?: 'starknet-index' | 'hl-ledger' | 'cosmos-genesis' | 'neutron';
  /** Address families to check, when more than one could have received the drop. */
  families?: Family[];
  cosmos?: {
    rest: string;
    prefix: string;
    /** 118 = Cosmos key (re-encode a cosmos1 address); 60 = ethsecp256k1 (derive from an EVM address). */
    coinTypes: (118 | 60)[];
    genesisBoundary?: number;
    airdropContract?: string;
    creditsContract?: string;
  };
  /** Contracts the claim transaction went to, or that sent the tokens. */
  distributors?: string[];
  /** The claim mints the token straight to the recipient (transfer from 0x0). */
  mintOnClaim?: boolean;
  snapshot: string;
  claimStart: string;
  claimEnd?: string;
  rule: Rule;
  /** "strong" when the rule mirrors the published criteria closely, "weak" when it's a rough proxy. */
  strength: 'strong' | 'weak';
  allocation: Allocation;
  /** One line on who qualified, shown in the UI. */
  criteria: string;
  coingecko: string;
  /** Binance pair used to price the claim on the day. */
  binance?: string;
  /** Hyperliquid spot pair (e.g. "@107"), used when Binance didn't list the token yet. */
  hlSpot?: string;
  source: string;
}

export const AIRDROPS: AirdropDef[] = [
  {
    id: 'uni',
    ticker: 'UNI',
    project: 'Uniswap',
    chainId: 1,
    claimChainId: 1,
    token: '0x1f9840a85d5aF5bf1D1762F925BDADdC4201F984',
    distributors: ['0x090D4613473dEE047c3f2706764f49E0821D256e'],
    snapshot: '2020-09-01T00:00:00Z',
    claimStart: '2020-09-16T00:00:00Z',
    claimEnd: '2030-01-01T00:00:00Z',
    rule: {
      kind: 'contracts',
      contracts: ['0x7a250d5630B4cF539739dF2C5dAcb4c659F2488D', '0xf164fC0Ec4E93095b804a4795bBe1e041497b92a'],
    },
    strength: 'strong',
    allocation: { kind: 'fixed', amount: 400 },
    criteria: 'Used Uniswap before 1 Sep 2020. Checked through the v2 routers, so v1-only users may not show.',
    coingecko: 'uniswap',
    binance: 'UNIUSDT',
    source: 'https://blog.uniswap.org/uni',
  },
  {
    id: '1inch',
    ticker: '1INCH',
    project: '1inch',
    chainId: 1,
    claimChainId: 1,
    token: '0x111111111117dC0aa78b770fA6A738034120C302',
    distributors: ['0xE295aD71242373C37C5FdA7B57F26f9eA1088AFe'],
    snapshot: '2020-12-24T00:00:00Z',
    claimStart: '2020-12-25T00:00:00Z',
    claimEnd: '2030-01-01T00:00:00Z',
    rule: { kind: 'claim-only' },
    strength: 'weak',
    allocation: { kind: 'variable' },
    criteria: 'Traded on 1inch before 24 Dec 2020 (4+ trades, $20+ volume, or a trade before mid-September), or provided liquidity.',
    coingecko: '1inch',
    binance: '1INCHUSDT',
    source: 'https://decrypt.co/52676/major-defi-exchange-gifts-users-millions-in-free-crypto-on-christmas-day',
  },
  {
    id: 'dydx',
    ticker: 'DYDX',
    project: 'dYdX',
    chainId: 1,
    claimChainId: 1,
    token: '0x92D6C1e31e14520e676a687F0a93788B716BEff5',
    distributors: ['0x0fd829C3365A225FB9226e75c97c3A114bD3199e', '0x639192D54431F8c816368D3FB4107Bc168d0E871', '0x01d3348601968aB85b4bb028979006eac235a588'],
    snapshot: '2021-07-26T00:00:00Z',
    claimStart: '2021-09-08T00:00:00Z',
    // The same treasury later paid trading rewards; only count the first months of claims.
    claimEnd: '2021-12-31T00:00:00Z',
    rule: {
      kind: 'contracts',
      contracts: ['0x1E0447b19BB6EcFdAe1e4AE1694b0C3659614e4e', '0xD54f502e184B6B739d7D27a6410a67dc462D69c8'],
    },
    strength: 'strong',
    allocation: { kind: 'variable' },
    criteria: 'Used dYdX (L1 margin or L2 perps) before 26 Jul 2021. Full amount needed a trading target on L2; restricted countries excluded.',
    coingecko: 'dydx',
    binance: 'DYDXUSDT',
    source: 'https://docs.dydx.community/dydx-governance/rewards/retroactive-mining-rewards',
  },
  {
    id: 'ens',
    ticker: 'ENS',
    project: 'ENS',
    chainId: 1,
    claimChainId: 1,
    token: '0xC18360217D8F7Ab5e7c516566761Ea12Ce7F9D72',
    distributors: ['0xC18360217D8F7Ab5e7c516566761Ea12Ce7F9D72'],
    snapshot: '2021-10-31T00:00:00Z',
    claimStart: '2021-11-08T00:00:00Z',
    claimEnd: '2022-05-05T00:00:00Z',
    rule: {
      kind: 'contracts',
      contracts: ['0x283Af0B28c62C092C9727F1Ee09c02CA627EB7F5', '0x6090A6e47849629b7245Dfa1Ca21D94cd15878Ef'],
    },
    strength: 'strong',
    allocation: { kind: 'variable' },
    criteria: 'Registered a .eth name before 31 Oct 2021. Amount grew with how long you held names.',
    coingecko: 'ethereum-name-service',
    binance: 'ENSUSDT',
    source: 'https://ensdomains.substack.com/p/ens-token-allocation-claiming-opens',
  },
  {
    id: 'op',
    ticker: 'OP',
    project: 'Optimism',
    chainId: 10,
    claimChainId: 10,
    token: '0x4200000000000000000000000000000000000042',
    distributors: ['0xFeDFAF1A10335448b7FA0268F56D2B44DBD357de'],
    snapshot: '2022-03-25T00:00:00Z',
    claimStart: '2022-05-31T00:00:00Z',
    claimEnd: '2023-09-30T00:00:00Z',
    rule: { kind: 'optimism-1' },
    strength: 'strong',
    allocation: { kind: 'variable' },
    criteria: 'Used Optimism on more than one day before 25 Mar 2022 (776.86 OP), plus 1,692.49 OP for app use in 4+ separate weeks. DAO voters, multisig signers and Gitcoin donors had their own buckets.',
    coingecko: 'optimism',
    binance: 'OPUSDT',
    source: 'https://community.optimism.io/docs/governance/airdrop-1',
  },
  {
    id: 'arb',
    ticker: 'ARB',
    project: 'Arbitrum',
    chainId: 42161,
    claimChainId: 42161,
    token: '0x912CE59144191C1204E64559FE8253a0e49E6548',
    distributors: ['0x67a24CE4321aB3aF51c2D0a4801c3E111D88C9d9'],
    snapshot: '2023-02-06T00:00:00Z',
    claimStart: '2023-03-23T00:00:00Z',
    claimEnd: '2023-09-24T00:00:00Z',
    rule: { kind: 'arbitrum-points' },
    strength: 'strong',
    allocation: {
      kind: 'tiers',
      tiers: [
        { min: 3, amount: 1250 },
        { min: 4, amount: 1750 },
        { min: 5, amount: 2250 },
        { min: 6, amount: 3250 },
        { min: 7, amount: 3750 },
        { min: 8, amount: 4250 },
        { min: 9, amount: 6250 },
        { min: 10, amount: 6750 },
        { min: 11, amount: 7250 },
        { min: 12, amount: 10250 },
      ],
    },
    criteria: '3+ points from activity before 6 Feb 2023: bridging, active months, transaction counts, value, and Nova use.',
    coingecko: 'arbitrum',
    binance: 'ARBUSDT',
    source: 'https://docs.arbitrum.foundation/airdrop-eligibility-distribution',
  },
  {
    id: 'eigen',
    ticker: 'EIGEN',
    project: 'EigenLayer',
    chainId: 1,
    claimChainId: 1,
    token: '0xec53bF9167f50cDEB3Ae105f56099aaaB9061F83',
    distributors: ['0x035bdAeaB85E47710C27EdA7FD754bA80aD4ad02', '0xF532a5A35007804A9cA79E7Fa15D8f648F6D7F28'],
    snapshot: '2024-03-15T00:00:00Z',
    claimStart: '2024-05-10T00:00:00Z',
    claimEnd: '2024-09-07T00:00:00Z',
    rule: {
      kind: 'contracts',
      contracts: ['0x858646372CC42E1A627fcE94aa7A7033e7CF075A', '0x91E677b07F7AF907ec9a428aafA9fc14a0d3A338'],
    },
    strength: 'strong',
    allocation: { kind: 'variable' },
    criteria: 'Restaked ETH or LSTs directly in EigenLayer before 15 Mar 2024. Restaking through an LRT also counted but is not detected here.',
    coingecko: 'eigenlayer',
    binance: 'EIGENUSDT',
    source: 'https://docs.eigenfoundation.org/faq/overview',
  },
  {
    id: 'zk',
    ticker: 'ZK',
    project: 'zkSync',
    chainId: 324,
    claimChainId: 324,
    token: '0x5A7d6b2F92C77FAD6CCaBd7EE0624E64907Eaf3E',
    distributors: ['0x66Fd4FC8FA52c9bec2AbA368047A0b27e24ecfe4', '0xb294F411cB52c7C6B6c0B0b61DBDf398a8b0725d', '0xf29D698E74EF1904BCFDb20Ed38f9F3EF0A89E5b'],
    mintOnClaim: true,
    snapshot: '2024-03-24T00:00:00Z',
    claimStart: '2024-06-17T00:00:00Z',
    claimEnd: '2025-01-03T00:00:00Z',
    rule: { kind: 'activity', minContracts: 10, minSpanDays: 30 },
    strength: 'weak',
    allocation: { kind: 'variable' },
    criteria: 'One of seven criteria before 24 Mar 2024, e.g. 10+ contracts across 30+ days, 5+ paymaster txs, 10+ tokens traded, or providing liquidity. Heavily sybil-filtered.',
    coingecko: 'zksync',
    binance: 'ZKUSDT',
    source: 'https://docs.zknation.io/zk-token/zk-airdrop',
  },
  {
    id: 'zro',
    ticker: 'ZRO',
    project: 'LayerZero',
    chainId: 42161,
    claimChainId: 42161,
    token: '0x6985884C4392D348587B19cb9eAAf157F13271cd',
    distributors: ['0xB09F16F625B363875e39ADa56C03682088471523', '0xd6b6a6701303B5Ea36fa0eDf7389b562d8F894DB'],
    snapshot: '2024-05-01T00:00:00Z',
    claimStart: '2024-06-20T11:00:00Z',
    claimEnd: '2024-09-20T00:00:00Z',
    rule: { kind: 'claim-only' },
    strength: 'weak',
    allocation: { kind: 'variable' },
    criteria: 'Sent LayerZero messages through integrated apps before May 2024. Claims on Arbitrum only are detected here.',
    coingecko: 'layerzero',
    binance: 'ZROUSDT',
    source: 'https://www.theblock.co/post/300951/layerzero-foundation-to-begin-zro-token-airdrop-claims-today',
  },
  {
    id: 'blast',
    ticker: 'BLAST',
    project: 'Blast',
    chainId: 81457,
    claimChainId: 81457,
    token: '0xb1a5700fA2358173Fe465e6eA4Ff52E36e88E2ad',
    snapshot: '2024-06-26T00:00:00Z',
    claimStart: '2024-06-26T14:00:00Z',
    rule: { kind: 'activity', minTxs: 1 },
    strength: 'weak',
    allocation: { kind: 'variable' },
    criteria: 'Points from bridging and holding assets on Blast, plus Gold from apps, before 26 Jun 2024.',
    coingecko: 'blast',
    source: 'https://www.theblock.co/post/302053/blast-issues-17-billion-tokens-in-airdrop-35-of-allocations-claimed-just-hours-after-token-launch',
  },
  {
    id: 'taiko',
    ticker: 'TAIKO',
    project: 'Taiko',
    chainId: 167000,
    claimChainId: 167000,
    token: '0xA9d23408b9bA935c230493c40C73824Df71A0975',
    distributors: ['0x30A0EE3f0F2C76Ad9f0731a4C1c89d9e2cB10930'],
    snapshot: '2024-06-04T00:00:00Z',
    claimStart: '2024-06-05T00:00:00Z',
    claimEnd: '2024-07-06T00:00:00Z',
    rule: { kind: 'claim-only' },
    strength: 'weak',
    allocation: { kind: 'variable' },
    criteria: 'Mostly testnet users, bridgers, Galxe points and contributors. Weights were never published.',
    coingecko: 'taiko',
    source: 'https://www.theblock.co/post/296168/ethereum-layer-2-taiko-announces-genesis-airdrop-ahead-of-mainnet',
  },
  {
    id: 'scr',
    ticker: 'SCR',
    project: 'Scroll',
    chainId: 534352,
    claimChainId: 534352,
    token: '0xd29687c813D741E2F938F4aC377128810E217b1b',
    distributors: ['0xE8bE8eB940c0ca3BD19D911CD3bEBc97Bea0ED62'],
    snapshot: '2024-10-19T00:00:00Z',
    claimStart: '2024-10-22T07:00:00Z',
    claimEnd: '2025-01-21T00:00:00Z',
    rule: { kind: 'activity', minTxs: 3, minDays: 2 },
    strength: 'weak',
    allocation: { kind: 'variable' },
    criteria: '200+ Scroll Marks before 19 Oct 2024, earned by bridging and holding assets and using Scroll DeFi.',
    coingecko: 'scroll',
    binance: 'SCRUSDT',
    source: 'https://www.coinjar.com/learn/scroll-crypto-airdrop',
  },
  {
    id: 'linea',
    ticker: 'LINEA',
    project: 'Linea',
    chainId: 59144,
    claimChainId: 59144,
    token: '0x1789e0043623282D5DCc7F213d703C6D8BAfBB04',
    distributors: ['0x87bAa1694381aE3eCaE2660d97fe60404080Eb64', '0x845c8896f999079F09cbf552fE24C84187b7F053'],
    snapshot: '2025-07-30T00:00:00Z',
    claimStart: '2025-09-10T15:00:00Z',
    claimEnd: '2025-12-10T00:00:00Z',
    rule: { kind: 'activity', minTxs: 10, minMonths: 3 },
    strength: 'weak',
    allocation: { kind: 'variable' },
    criteria: '2,000+ LXP from Linea Voyage or 15,000+ LXP-L from Surge before late July 2025, not flagged as a sybil.',
    coingecko: 'linea',
    binance: 'LINEAUSDT',
    source: 'https://www.theblock.co/post/370206/consensys-ethereum-l2-linea-launches-tge-with-9-4-billion-token-airdrop-after-brief-outage',
  },

  /* ---------- Starknet ---------- */
  {
    id: 'strk',
    ticker: 'STRK',
    project: 'Starknet',
    family: 'starknet',
    families: ['starknet', 'evm'],
    chainId: 'starknet',
    claimChainId: 'starknet',
    token: '0x04718f5a0fc34cc1af16a1cdee98ffb20c31f5cd61d6ab07201858f4287c938d',
    detector: 'starknet-index',
    distributors: ['provisions'],
    snapshot: '2023-11-15T00:00:00Z',
    claimStart: '2024-02-20T12:00:00Z',
    claimEnd: '2024-06-20T12:30:00Z',
    rule: { kind: 'claim-only' },
    strength: 'strong',
    allocation: { kind: 'variable' },
    criteria:
      'Starknet and StarkEx users, Ethereum solo stakers, EIP authors and GitHub developers (snapshot Nov 2023). Every claim landed on a Starknet address, so an Ethereum identity’s claim is found too.',
    coingecko: 'starknet',
    binance: 'STRKUSDT',
    source: 'https://www.starknet.io/blog/provisions/',
  },

  /* ---------- Hyperliquid ---------- */
  {
    id: 'hype',
    ticker: 'HYPE',
    project: 'Hyperliquid',
    family: 'hyperliquid',
    chainId: 'hyperliquid',
    claimChainId: 'hyperliquid',
    token: 'HYPE',
    detector: 'hl-ledger',
    ledgerType: 'spotGenesis',
    distributors: ['genesis'],
    snapshot: '2024-11-29T00:00:00Z',
    claimStart: '2024-11-29T07:00:00Z',
    claimEnd: '2024-11-30T00:00:00Z',
    rule: { kind: 'activity', minTxs: 1 },
    strength: 'weak',
    allocation: { kind: 'variable' },
    criteria: 'Points earned trading on Hyperliquid from Nov 2023 to Nov 2024. Sent straight to accounts at genesis, no claim.',
    coingecko: 'hyperliquid',
    binance: 'HYPEUSDT',
    hlSpot: '@107',
    source: 'https://hyperfoundation.org/',
  },
  {
    id: 'purr',
    ticker: 'PURR',
    project: 'Hyperliquid (PURR)',
    family: 'hyperliquid',
    chainId: 'hyperliquid',
    claimChainId: 'hyperliquid',
    token: 'PURR',
    detector: 'hl-ledger',
    ledgerType: 'spotGenesis',
    distributors: ['genesis'],
    snapshot: '2024-04-15T00:00:00Z',
    claimStart: '2024-04-16T00:00:00Z',
    claimEnd: '2024-04-17T00:00:00Z',
    rule: { kind: 'claim-only' },
    strength: 'weak',
    allocation: { kind: 'variable' },
    criteria: 'Hyperliquid points holders at the PURR launch in April 2024. Sent straight to accounts.',
    coingecko: 'purr-2',
    hlSpot: 'PURR/USDC',
    source: 'https://hyperliquid.gitbook.io/hyperliquid-docs',
  },

  /* ---------- Cosmos (genesis balances: the account existed at genesis) ---------- */
  {
    id: 'osmo',
    ticker: 'OSMO',
    project: 'Osmosis',
    family: 'cosmos',
    chainId: 'osmosis',
    claimChainId: 'osmosis',
    token: 'uosmo',
    detector: 'cosmos-genesis',
    cosmos: { rest: 'osmosis', prefix: 'osmo', coinTypes: [118], genesisBoundary: 87476 },
    distributors: ['genesis'],
    snapshot: '2021-02-18T00:00:00Z',
    claimStart: '2021-06-19T00:00:00Z',
    rule: { kind: 'claim-only' },
    strength: 'strong',
    allocation: { kind: 'variable' },
    criteria: 'ATOM holders at the Cosmos Hub 3 snapshot (18 Feb 2021), weighted by the square root of the balance, with a bonus for staking.',
    coingecko: 'osmosis',
    binance: 'OSMOUSDT',
    source: 'https://osmosis.gitbook.io/o/osmo/airdrop-claim',
  },
  {
    id: 'juno',
    ticker: 'JUNO',
    project: 'Juno',
    family: 'cosmos',
    chainId: 'juno',
    claimChainId: 'juno',
    token: 'ujuno',
    detector: 'cosmos-genesis',
    cosmos: { rest: 'juno', prefix: 'juno', coinTypes: [118], genesisBoundary: 46160 },
    distributors: ['genesis'],
    snapshot: '2021-02-18T00:00:00Z',
    claimStart: '2021-10-01T00:00:00Z',
    rule: { kind: 'claim-only' },
    strength: 'strong',
    allocation: { kind: 'variable' },
    criteria: 'ATOM stakers at the Cosmos Hub 3 snapshot, one JUNO per ATOM, capped.',
    coingecko: 'juno-network',
    source: 'https://airdrops.io/juno/',
  },
  {
    id: 'ntrn',
    ticker: 'NTRN',
    project: 'Neutron',
    family: 'cosmos',
    chainId: 'neutron',
    claimChainId: 'neutron',
    token: 'untrn',
    detector: 'neutron',
    cosmos: {
      rest: 'neutron',
      prefix: 'neutron',
      coinTypes: [118],
      airdropContract: 'neutron198sxsrjvt2v2lln2ajn82ks76k97mj72mtgl7309jehd0vy8rezs7e6c56',
      creditsContract: 'neutron1h6828as2z5av0xqtlh4w9m75wxewapk8z9l2flvzc29zeyzhx6fqgp648z',
    },
    distributors: ['airdrop'],
    snapshot: '2022-11-19T00:00:00Z',
    claimStart: '2023-06-05T10:00:00Z',
    rule: { kind: 'claim-only' },
    strength: 'strong',
    allocation: { kind: 'variable' },
    criteria: 'ATOM stakers with more than 1 ATOM at block 12,900,000 (Nov 2022), plus voters on Prop 72.',
    coingecko: 'neutron-3',
    binance: 'NTRNUSDT',
    source: 'https://airdropalert.com/airdrops/neutron/',
  },
  {
    id: 'tia',
    ticker: 'TIA',
    project: 'Celestia',
    family: 'cosmos',
    chainId: 'celestia',
    claimChainId: 'celestia',
    token: 'utia',
    detector: 'cosmos-genesis',
    cosmos: { rest: 'celestia', prefix: 'celestia', coinTypes: [118], genesisBoundary: 192581 },
    distributors: ['genesis'],
    snapshot: '2023-01-01T00:00:00Z',
    claimStart: '2023-10-31T14:00:00Z',
    rule: { kind: 'claim-only' },
    strength: 'strong',
    allocation: { kind: 'variable' },
    criteria: 'Cosmos Hub and Osmosis stakers, early Ethereum rollup users, GitHub developers and IBC relayers. Claimed in Sep–Oct 2023, paid at genesis.',
    coingecko: 'celestia',
    binance: 'TIAUSDT',
    source: 'https://blog.celestia.org/genesis-drop/',
  },
  {
    id: 'dym',
    ticker: 'DYM',
    project: 'Dymension',
    family: 'cosmos',
    chainId: 'dymension',
    claimChainId: 'dymension',
    token: 'adym',
    detector: 'cosmos-genesis',
    cosmos: { rest: 'dymension', prefix: 'dym', coinTypes: [118, 60], genesisBoundary: 339637 },
    distributors: ['genesis'],
    snapshot: '2023-12-19T00:00:00Z',
    claimStart: '2024-02-06T00:00:00Z',
    rule: { kind: 'claim-only' },
    strength: 'strong',
    allocation: { kind: 'variable' },
    criteria: 'TIA and Cosmos stakers, Ethereum L2 users, SOL holders and some NFT holders (snapshot 19 Dec 2023). Checked for your Cosmos key and your EVM address.',
    coingecko: 'dymension',
    binance: 'DYMUSDT',
    source: 'https://coinmarketcap.com/academy/article/dymension-announces-genesis-rolldrop-ethereum-solana-cosmos-users-can-claim-dym-tokens',
  },
  {
    id: 'saga',
    ticker: 'SAGA',
    project: 'Saga',
    family: 'cosmos',
    chainId: 'saga',
    claimChainId: 'saga',
    token: 'usaga',
    detector: 'cosmos-genesis',
    cosmos: { rest: 'saga', prefix: 'saga', coinTypes: [118], genesisBoundary: 50528 },
    distributors: ['genesis'],
    snapshot: '2024-03-27T00:00:00Z',
    claimStart: '2024-04-09T00:00:00Z',
    rule: { kind: 'claim-only' },
    strength: 'weak',
    allocation: { kind: 'variable' },
    criteria: 'ATOM and TIA stakers, Polygon and Avalanche stakers, and other early users (claims closed 27 Mar 2024).',
    coingecko: 'saga-2',
    binance: 'SAGAUSDT',
    source: 'https://decrypt.co/211794/who-is-eligible-for-the-saga-airdrop',
  },
];
