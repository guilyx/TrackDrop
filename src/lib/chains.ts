/**
 * Chains TrackDrop reads. Each chain lists the explorer APIs it can use, in order of preference.
 * Every source speaks the Etherscan-style `?module=account&action=txlist` dialect.
 *
 * - blockscout / custom: free, no key, CORS-enabled
 * - routescan: free, no key
 * - etherscan: Etherscan API v2, only used when the visitor adds their own key
 */

export type SourceKind = 'blockscout' | 'routescan' | 'etherscan' | 'custom';

/** Address families TrackDrop can read. One wallet profile can hold addresses from several. */
export type Family = 'evm' | 'solana' | 'starknet' | 'cosmos' | 'hyperliquid';

/** EVM chains use their numeric chain id; everything else a short string key. */
export type ChainId = number | string;

export type GasToken = 'ETH' | 'POL' | 'MNT' | 'BERA' | 'MON' | 'SOL' | 'STRK' | 'TIA' | 'USD' | 'NONE';

export interface Source {
  kind: SourceKind;
  /** Base URL of the Etherscan-compatible endpoint, without the query string. */
  api?: string;
  /** Blockscout v2 REST base, used to look up contract names. */
  v2?: string;
}

export interface Chain {
  id: ChainId;
  family: Family;
  name: string;
  short: string;
  /** Native gas token. Most chains here pay gas in ETH. */
  gas: GasToken;
  explorer: string;
  sources: Source[];
  /** True when the chain can only be read with an Etherscan key. */
  keyOnly?: boolean;
  /** Cosmos chains: bech32 prefix, REST chain name on cosmos.directory. */
  bech32?: string;
  rest?: string;
  /** Only a transaction count is available, not individual transactions. */
  countsOnly?: boolean;
  /** Path for an explorer link to an address, when it isn't `/address/<addr>`. */
  addressPath?: string;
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
  { id: 1, family: 'evm', name: 'Ethereum', short: 'ETH', gas: 'ETH', explorer: 'https://etherscan.io', sources: [bs('eth.blockscout.com'), rs(1), es] },
  { id: 42161, family: 'evm', name: 'Arbitrum', short: 'ARB', gas: 'ETH', explorer: 'https://arbiscan.io', sources: [bs('arbitrum.blockscout.com'), es] },
  { id: 10, family: 'evm', name: 'Optimism', short: 'OP', gas: 'ETH', explorer: 'https://optimistic.etherscan.io', sources: [bs('explorer.optimism.io'), es] },
  { id: 8453, family: 'evm', name: 'Base', short: 'BASE', gas: 'ETH', explorer: 'https://basescan.org', sources: [bs('base.blockscout.com'), es] },
  {
    id: 324,
    family: 'evm',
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
  { id: 59144, family: 'evm', name: 'Linea', short: 'LIN', gas: 'ETH', explorer: 'https://lineascan.build', sources: [es], keyOnly: true },
  {
    id: 534352,
    family: 'evm',
    name: 'Scroll',
    short: 'SCR',
    gas: 'ETH',
    explorer: 'https://scrollscan.com',
    sources: [{ kind: 'custom', api: 'https://scrollscan.com/api' }, es],
  },
  { id: 81457, family: 'evm', name: 'Blast', short: 'BLST', gas: 'ETH', explorer: 'https://blastscan.io', sources: [es], keyOnly: true },
  { id: 42170, family: 'evm', name: 'Arbitrum Nova', short: 'NOVA', gas: 'ETH', explorer: 'https://nova.arbiscan.io', sources: [bs('arbitrum-nova.blockscout.com'), es] },
  { id: 137, family: 'evm', name: 'Polygon', short: 'POL', gas: 'POL', explorer: 'https://polygonscan.com', sources: [bs('polygon.blockscout.com'), es] },
  { id: 5000, family: 'evm', name: 'Mantle', short: 'MNT', gas: 'MNT', explorer: 'https://mantlescan.xyz', sources: [rs(5000), es] },
  { id: 57073, family: 'evm', name: 'Ink', short: 'INK', gas: 'ETH', explorer: 'https://explorer.inkonchain.com', sources: [bs('explorer.inkonchain.com')] },
  { id: 130, family: 'evm', name: 'Unichain', short: 'UNI', gas: 'ETH', explorer: 'https://uniscan.xyz', sources: [bs('unichain.blockscout.com'), es] },
  { id: 1868, family: 'evm', name: 'Soneium', short: 'SONE', gas: 'ETH', explorer: 'https://soneium.blockscout.com', sources: [bs('soneium.blockscout.com')] },
  {
    id: 4663,
    family: 'evm',
    name: 'Robinhood Chain',
    short: 'HOOD',
    gas: 'ETH',
    explorer: 'https://robinhoodchain.blockscout.com',
    sources: [bs('robinhoodchain.blockscout.com')],
  },
  { id: 4326, family: 'evm', name: 'MegaETH', short: 'MEGA', gas: 'ETH', explorer: 'https://megaeth.blockscout.com', sources: [bs('megaeth.blockscout.com')] },
  { id: 167000, family: 'evm', name: 'Taiko', short: 'TKO', gas: 'ETH', explorer: 'https://taikoscan.io', sources: [es], keyOnly: true },
  { id: 80094, family: 'evm', name: 'Berachain', short: 'BERA', gas: 'BERA', explorer: 'https://berascan.com', sources: [es], keyOnly: true },
  { id: 143, family: 'evm', name: 'Monad', short: 'MON', gas: 'MON', explorer: 'https://monadscan.com', sources: [es], keyOnly: true },
  {
    id: 'hyperliquid',
    family: 'hyperliquid',
    name: 'Hyperliquid',
    short: 'HL',
    gas: 'USD',
    explorer: 'https://app.hyperliquid.xyz/explorer',
    addressPath: '/address/',
    sources: [{ kind: 'custom', api: 'https://api.hyperliquid.xyz/info' }],
  },
  {
    id: 'solana',
    family: 'solana',
    name: 'Solana',
    short: 'SOL',
    gas: 'SOL',
    explorer: 'https://solscan.io',
    addressPath: '/account/',
    sources: [{ kind: 'custom', api: 'https://solana-rpc.publicnode.com' }],
  },
  {
    id: 'starknet',
    family: 'starknet',
    name: 'Starknet',
    short: 'STRK',
    gas: 'STRK',
    explorer: 'https://voyager.online',
    addressPath: '/contract/',
    sources: [{ kind: 'custom', api: 'https://starknet-rpc.publicnode.com' }],
  },
  {
    id: 'celestia',
    family: 'cosmos',
    name: 'Celestia',
    short: 'TIA',
    gas: 'TIA',
    bech32: 'celestia',
    rest: 'celestia',
    explorer: 'https://celenium.io',
    sources: [{ kind: 'custom', api: 'https://api-mainnet.celenium.io/v1' }],
  },
  ...(
    [
      ['cosmoshub', 'Cosmos Hub', 'ATOM', 'cosmos', 'https://www.mintscan.io/cosmos'],
      ['osmosis', 'Osmosis', 'OSMO', 'osmo', 'https://www.mintscan.io/osmosis'],
      ['stride', 'Stride', 'STRD', 'stride', 'https://www.mintscan.io/stride'],
      ['neutron', 'Neutron', 'NTRN', 'neutron', 'https://www.mintscan.io/neutron'],
      ['stargaze', 'Stargaze', 'STARS', 'stars', 'https://www.mintscan.io/stargaze'],
      ['juno', 'Juno', 'JUNO', 'juno', 'https://www.mintscan.io/juno'],
      ['akash', 'Akash', 'AKT', 'akash', 'https://www.mintscan.io/akash'],
    ] as const
  ).map(
    ([id, name, short, bech32, explorer]): Chain => ({
      id,
      family: 'cosmos',
      name,
      short,
      gas: 'NONE',
      bech32,
      rest: id,
      explorer,
      addressPath: '/address/',
      countsOnly: true,
      sources: [{ kind: 'custom', api: `https://rest.cosmos.directory/${id}` }],
    }),
  ),
];

/** Keyed by String(id), so lookups work with ids that came back from object keys. */
const CHAIN_MAP = new Map(CHAINS.map((c) => [String(c.id), c]));

export function getChain(id: ChainId): Chain | undefined {
  return CHAIN_MAP.get(String(id));
}

export function chainById(id: ChainId): Chain {
  const chain = getChain(id);
  if (!chain) throw new Error(`Unknown chain ${id}`);
  return chain;
}

export const chainName = (id: ChainId) => getChain(id)?.name ?? String(id);

export const chainsOf = (family: Family) => CHAINS.filter((c) => c.family === family);

export function txUrl(chainId: ChainId, hash: string): string {
  const c = chainById(chainId);
  if (c.family === 'cosmos') return `${c.explorer}/tx/${hash}`;
  return `${c.explorer}/tx/${hash}`;
}

export function addressUrl(chainId: ChainId, address: string): string {
  const c = chainById(chainId);
  return `${c.explorer}${c.addressPath ?? '/address/'}${address}`;
}
