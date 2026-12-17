/**
 * Chains TrackDrop reads. Each chain lists the explorer APIs it can use, in order of preference.
 * Every source speaks the Etherscan-style `?module=account&action=txlist` dialect.
 *
 * - blockscout / custom: free, no key, CORS-enabled
 * - routescan: free, no key
 * - etherscan: Etherscan API v2, only used when the visitor adds their own key
 */

export type SourceKind = 'blockscout' | 'routescan' | 'etherscan' | 'custom';

export interface Source {
  kind: SourceKind;
  /** Base URL of the Etherscan-compatible endpoint, without the query string. */
  api?: string;
  /** Blockscout v2 REST base, used to look up contract names. */
  v2?: string;
}

export interface Chain {
  id: number;
  name: string;
  short: string;
  /** Native gas token. Most chains here pay gas in ETH. */
  gas: 'ETH' | 'POL' | 'MNT' | 'BERA' | 'MON';
  explorer: string;
  sources: Source[];
  /** True when the chain can only be read with an Etherscan key. */
  keyOnly?: boolean;
}

const bs = (host: string): Source => ({
  kind: 'blockscout',
  api: `https://${host}/api`,
  v2: `https://${host}/api/v2`,
});
const es: Source = { kind: 'etherscan' };
const rs = (chainId: number): Source => ({
  kind: 'routescan',
  api: `https://api.routescan.io/v2/network/mainnet/evm/${chainId}/etherscan/api`,
});

export const CHAINS: Chain[] = [
  { id: 1, name: 'Ethereum', short: 'ETH', gas: 'ETH', explorer: 'https://etherscan.io', sources: [bs('eth.blockscout.com'), es] },
  { id: 42161, name: 'Arbitrum', short: 'ARB', gas: 'ETH', explorer: 'https://arbiscan.io', sources: [bs('arbitrum.blockscout.com'), es] },
  { id: 10, name: 'Optimism', short: 'OP', gas: 'ETH', explorer: 'https://optimistic.etherscan.io', sources: [bs('explorer.optimism.io'), es] },
  { id: 8453, name: 'Base', short: 'BASE', gas: 'ETH', explorer: 'https://basescan.org', sources: [bs('base.blockscout.com'), es] },
  {
    id: 324,
    name: 'zkSync Era',
    short: 'ZKS',
    gas: 'ETH',
    explorer: 'https://explorer.zksync.io',
    sources: [
      { kind: 'custom', api: 'https://block-explorer-api.mainnet.zksync.io/api', v2: 'https://zksync.blockscout.com/api/v2' },
      bs('zksync.blockscout.com'),
      es,
    ],
  },
  { id: 59144, name: 'Linea', short: 'LIN', gas: 'ETH', explorer: 'https://lineascan.build', sources: [es], keyOnly: true },
  {
    id: 534352,
    name: 'Scroll',
    short: 'SCR',
    gas: 'ETH',
    explorer: 'https://scrollscan.com',
    sources: [{ kind: 'custom', api: 'https://scrollscan.com/api' }, es],
  },
  { id: 81457, name: 'Blast', short: 'BLST', gas: 'ETH', explorer: 'https://blastscan.io', sources: [es], keyOnly: true },
  { id: 42170, name: 'Arbitrum Nova', short: 'NOVA', gas: 'ETH', explorer: 'https://nova.arbiscan.io', sources: [bs('arbitrum-nova.blockscout.com'), es] },
  { id: 137, name: 'Polygon', short: 'POL', gas: 'POL', explorer: 'https://polygonscan.com', sources: [bs('polygon.blockscout.com'), es] },
  { id: 5000, name: 'Mantle', short: 'MNT', gas: 'MNT', explorer: 'https://mantlescan.xyz', sources: [rs(5000), es] },
  { id: 57073, name: 'Ink', short: 'INK', gas: 'ETH', explorer: 'https://explorer.inkonchain.com', sources: [bs('explorer.inkonchain.com')] },
  { id: 130, name: 'Unichain', short: 'UNI', gas: 'ETH', explorer: 'https://uniscan.xyz', sources: [bs('unichain.blockscout.com'), es] },
  { id: 1868, name: 'Soneium', short: 'SONE', gas: 'ETH', explorer: 'https://soneium.blockscout.com', sources: [bs('soneium.blockscout.com')] },
  {
    id: 4663,
    name: 'Robinhood Chain',
    short: 'HOOD',
    gas: 'ETH',
    explorer: 'https://robinhoodchain.blockscout.com',
    sources: [bs('robinhoodchain.blockscout.com')],
  },
  { id: 4326, name: 'MegaETH', short: 'MEGA', gas: 'ETH', explorer: 'https://megaeth.blockscout.com', sources: [bs('megaeth.blockscout.com')] },
  { id: 167000, name: 'Taiko', short: 'TKO', gas: 'ETH', explorer: 'https://taikoscan.io', sources: [es], keyOnly: true },
  { id: 80094, name: 'Berachain', short: 'BERA', gas: 'BERA', explorer: 'https://berascan.com', sources: [es], keyOnly: true },
  { id: 143, name: 'Monad', short: 'MON', gas: 'MON', explorer: 'https://monadscan.com', sources: [es], keyOnly: true },
];

export const CHAIN_BY_ID = new Map(CHAINS.map((c) => [c.id, c]));

export function chainById(id: number): Chain {
  const chain = CHAIN_BY_ID.get(id);
  if (!chain) throw new Error(`Unknown chain ${id}`);
  return chain;
}

export function txUrl(chainId: number, hash: string): string {
  return `${chainById(chainId).explorer}/tx/${hash}`;
}

export function addressUrl(chainId: number, address: string): string {
  return `${chainById(chainId).explorer}/address/${address}`;
}
