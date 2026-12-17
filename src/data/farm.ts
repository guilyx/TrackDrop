/**
 * What still looks farmable. Researched on 2026-12-17 from project announcements and
 * trackers; this goes stale fast, so every entry carries its sources and a confidence.
 * Update REVIEWED when you refresh it.
 */

export const REVIEWED = '2026-12-17';

export type TokenStatus = 'confirmed' | 'points' | 'speculative';

export interface FarmTarget {
  id: string;
  name: string;
  category: string;
  status: TokenStatus;
  /** Chains where the activity happens. Ones TrackDrop reads get a "your standing" line. */
  chainIds: number[];
  chainLabel: string;
  what: string;
  capital: 'low' | 'mid' | 'high';
  risk: string;
  url: string;
  sources: { url: string; date: string }[];
  confidence: 'high' | 'medium' | 'low';
  deadline?: { date: string; what: string };
}

export const FARM: FarmTarget[] = [
  {
    id: 'base',
    name: 'Base',
    category: 'Ethereum L2',
    status: 'speculative',
    chainIds: [8453],
    chainLabel: 'Base',
    what: 'Steady, ordinary use over many months: bridging, swaps, lending, the Base App. Breadth and time are likely to matter more than volume.',
    capital: 'low',
    risk: 'May never happen. The team has said it is “exploring” a token since Sep 2025 and is in no hurry.',
    url: 'https://base.org',
    sources: [
      { url: 'https://www.kucoin.com/news/flash/base-chief-still-exploring-token-possibility-but-not-rushing', date: '2026-11' },
      { url: 'https://peoplelikecrypto.com/airdrops/base-token/', date: '2026-10-13' },
    ],
    confidence: 'high',
  },
  {
    id: 'polymarket',
    name: 'Polymarket',
    category: 'Prediction market',
    status: 'confirmed',
    chainIds: [137],
    chainLabel: 'Polygon (migration planned)',
    what: 'Likely trading volume and number of distinct markets over months, plus liquidity rewards. No official criteria.',
    capital: 'mid',
    risk: 'Token confirmed in Oct 2025 but still undated. Plans to leave Polygon for an unnamed chain.',
    url: 'https://polymarket.com',
    sources: [{ url: 'https://www.theblock.co/news/business/2025-10-24-polymarket-cmo-confirms-poly-token-airdrop-plans-376048', date: '2025-10-24' }],
    confidence: 'medium',
  },
  {
    id: 'ink',
    name: 'Ink',
    category: 'Ethereum L2 (Kraken)',
    status: 'confirmed',
    chainIds: [57073],
    chainLabel: 'Ink',
    what: 'Lend on Tydro, Ink’s Aave v3 market; Tydro points were described as counting toward the first INK airdrop.',
    capital: 'mid',
    risk: 'INK confirmed in Jun 2025 with no date; the expected 2026 window passed. No points-to-token rate.',
    url: 'https://inkonchain.com',
    sources: [
      { url: 'https://peoplelikecrypto.com/airdrops/ink/', date: '2026-10-12' },
      { url: 'https://news.todayindefi.com/p/extended-checker-live-predictfun', date: '2026-11-18' },
    ],
    confidence: 'medium',
  },
  {
    id: 'soneium',
    name: 'Soneium',
    category: 'Ethereum L2 (Sony)',
    status: 'confirmed',
    chainIds: [1868],
    chainLabel: 'Soneium',
    what: 'Startale App STAR points: hold at least 100 ipUSD in IP Vault round 2 (deposit by 27 Dec 2026) for 30 days.',
    capital: 'mid',
    risk: 'Token announced Oct 2026 with no airdrop terms. Some regions excluded.',
    url: 'https://soneium.org',
    sources: [
      { url: 'https://www.cryptotimes.io/2026/10/26/sony-backed-soneium-plans-soneium-token-to-power-tokenized-ip-and-k-pop-royalties/', date: '2026-10-26' },
      { url: 'https://www.airdropsea.app/soneium', date: '2026-12-13' },
    ],
    confidence: 'medium',
    deadline: { date: '2026-12-27', what: 'Last day to deposit into IP Vault round 2' },
  },
  {
    id: 'variational',
    name: 'Variational (Omni)',
    category: 'Perps DEX',
    status: 'confirmed',
    chainIds: [42161],
    chainLabel: 'Arbitrum',
    what: 'Trade on Omni for weekly points; one point qualifies. Then register and sign the airdrop terms, or the allocation is lost.',
    capital: 'mid',
    risk: 'Points end with Q4 2026. Several countries excluded. One counterparty on every trade.',
    url: 'https://omni.variational.io',
    sources: [
      { url: 'https://www.techflowpost.com/en-US/newsletter/147768/variational-var-airdrop-registration-sign-terms-by-feb-27-2027', date: '2026-12-02' },
      { url: 'https://cryptoticker.io/en/crypto-airdrops-week-51-2026-jumper-standx-deadlines/', date: '2026-12-15' },
    ],
    confidence: 'high',
    deadline: { date: '2027-02-27', what: 'Register and sign the VAR airdrop terms' },
  },
  {
    id: 'ostium',
    name: 'Ostium',
    category: 'Perps DEX (RWA)',
    status: 'points',
    chainIds: [42161],
    chainLabel: 'Arbitrum',
    what: 'Season 2 points from weekly trading and LP scores, converted every Sunday. Rotating boosted markets earn double.',
    capital: 'mid',
    risk: 'No token announced. Leverage.',
    url: 'https://ostium.com',
    sources: [{ url: 'https://www.airdropsea.app/airdrops/ostium-exchange-airdrop', date: '2026-12-13' }],
    confidence: 'medium',
  },
  {
    id: 'arcus',
    name: 'Arcus',
    category: 'DEX, stock tokens and perps',
    status: 'points',
    chainIds: [4663],
    chainLabel: 'Robinhood Chain',
    what: 'Season 1 (to H1 2027): points for trading, market making, collateral and referrals, boosted for stock tokens and off-hours trades.',
    capital: 'mid',
    risk: 'No token announced; points are discretionary. Not available in the US, UK or Canada.',
    url: 'https://arcus.xyz',
    sources: [{ url: 'https://theblock.co/news/defi/2026-07-21-arcus-rolls-out-24-7-tokenized-us-stocks-and-perpetual-markets-on-robinhood-chain-408895', date: '2026-07-21' }],
    confidence: 'medium',
  },
  {
    id: 'reya',
    name: 'Reya',
    category: 'Trading L2',
    status: 'confirmed',
    chainIds: [],
    chainLabel: 'Reya Network',
    what: 'Season 2 chain points (from Sep 2026) for maker/taker volume, open interest, srUSD/RLP staking and referrals.',
    capital: 'mid',
    risk: 'Tokenomics published, TGE keeps slipping. v2 is waitlisted. Fake REYA tokens trade on Base.',
    url: 'https://reya.network',
    sources: [{ url: 'https://airdrops.io/reya-network/', date: '2026-11-10' }],
    confidence: 'medium',
  },
  {
    id: 'risex',
    name: 'RISEx',
    category: 'Perps on RISE Chain',
    status: 'points',
    chainIds: [],
    chainLabel: 'RISE',
    what: 'Ignite season 1: 200k points a week to traders, LPs and builder codes, through Q2 2027 at the latest.',
    capital: 'mid',
    risk: 'Invite code needed. No token announced.',
    url: 'https://rise.trade',
    sources: [{ url: 'https://blog.risechain.com/rise-points-season-1-ignite-everything-you-need-to-know/', date: '2026-07-21' }],
    confidence: 'medium',
  },
  {
    id: 'perpl',
    name: 'Perpl',
    category: 'Perps DEX',
    status: 'points',
    chainIds: [143],
    chainLabel: 'Monad',
    what: 'Season 1 points for trading volume and liquidity, snapshotted weekly.',
    capital: 'low',
    risk: 'No token or conversion announced. Thin liquidity.',
    url: 'https://perpl.xyz',
    sources: [{ url: 'https://peoplelikecrypto.com/airdrops/perpl/', date: '2026-10-15' }],
    confidence: 'low',
  },
  {
    id: 'symbiotic',
    name: 'Symbiotic',
    category: 'Restaking / shared collateral',
    status: 'points',
    chainIds: [1],
    chainLabel: 'Ethereum',
    what: 'Deposit into vaults that are delegated to networks; only delegated stake earns points.',
    capital: 'high',
    risk: 'Points since 2024 with no token timeline.',
    url: 'https://symbiotic.fi',
    sources: [{ url: 'https://www.theblock.co/post/406862/symbiotic-officially-pivots-to-collateral-markets-with-core-v2-launch', date: '2026-07-01' }],
    confidence: 'medium',
  },
  {
    id: 'rabby',
    name: 'Rabby',
    category: 'Wallet',
    status: 'speculative',
    chainIds: [],
    chainLabel: 'Any EVM chain',
    what: 'Swaps, bridges and gas top-ups made inside the wallet. Two points seasons have run.',
    capital: 'low',
    risk: 'No token confirmed by Rabby or DeBank.',
    url: 'https://rabby.io',
    sources: [{ url: 'https://airdropalert.com/blogs/rabby-wallet-review/', date: '2026-08-31' }],
    confidence: 'low',
  },
];

/** Recently closed or ruled out, so nobody keeps farming them by mistake. */
export const CLOSED: { name: string; note: string; date: string }[] = [
  { name: 'MetaMask', note: 'Help Center now says there are no plans for a MASK token. Rewards season 1 is over.', date: '2026-12' },
  { name: 'Abstract', note: 'Chain shut down on 15 Dec 2026. Its terms rule out any token or XP redemption.', date: '2026-12-15' },
  { name: 'OpenSea', note: 'SEA confirmed but the TGE was postponed in Mar 2026, and the reward waves have ended.', date: '2026-03-16' },
  { name: 'Phantom', note: 'Has publicly denied plans for a token.', date: '2026' },
  { name: 'MegaETH', note: 'MEGA launched on 30 Apr 2026; points ended in May.', date: '2026-04-30' },
];

/** Snapshot taken, action still needed. */
export const DEADLINES: { name: string; what: string; date: string }[] = [
  { name: 'Jumper (JUMP)', what: 'Choose your allocation variant before 13:00 UTC', date: '2026-12-18' },
  { name: 'Soneium', what: 'Last day to deposit into IP Vault round 2', date: '2026-12-27' },
  { name: 'Extended (XTEN)', what: 'Sign the airdrop terms', date: '2026-12-31' },
  { name: 'Variational (VAR)', what: 'Register and sign the airdrop terms', date: '2027-02-27' },
];

export const STATUS_LABEL: Record<TokenStatus, string> = {
  confirmed: 'Token confirmed',
  points: 'Points live',
  speculative: 'Speculative',
};

/** Starting odds for the estimator. Assumptions, meant to be changed. */
export const DEFAULT_ODDS: Record<TokenStatus, number> = { confirmed: 60, points: 35, speculative: 12 };
export const CAPITAL_DEFAULT: Record<FarmTarget['capital'], number> = { low: 100, mid: 1000, high: 10000 };
