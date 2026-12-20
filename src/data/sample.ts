import type { TokenTransfer, Tx, WalletData } from '../analysis/types.ts';
import { AIRDROPS } from './airdrops.ts';

/**
 * A made-up wallet so people can see what TrackDrop does before pasting their own,
 * and so the UI can be developed offline. Deterministic: same output every time.
 */

export const SAMPLE_ADDRESS = '0x5a3e000000000000000000000000000000c0ffee';

function rng(seed: number) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const CONTRACTS = Array.from({ length: 40 }, (_, i) => `0x${(0xa11ce + i * 7919).toString(16).padStart(40, '0')}`);
const METHODS = ['0x095ea7b3', '0x3593564c', '0x', '0xa9059cbb', '0x5ae401dc', '0xd0e30db0', '0x7ff36ab5', '0x1249c58b', '0x4e71d92d'];

interface Plan {
  chainId: number;
  from: string;
  to: string;
  count: number;
  fee: [number, number];
  head: number;
  blocksPerDay: number;
  genesis: string;
}

const PLANS: Plan[] = [
  { chainId: 1, from: '2020-08-14', to: '2024-03-01', count: 168, fee: [0.002, 0.03], head: 26_600_000, blocksPerDay: 7150, genesis: '2015-07-30' },
  { chainId: 42161, from: '2021-09-03', to: '2024-11-20', count: 286, fee: [0.0002, 0.002], head: 430_000_000, blocksPerDay: 345_000, genesis: '2021-05-28' },
  { chainId: 10, from: '2022-01-12', to: '2024-02-10', count: 94, fee: [0.0001, 0.0012], head: 145_000_000, blocksPerDay: 43_200, genesis: '2021-11-11' },
  { chainId: 42170, from: '2022-08-20', to: '2022-12-01', count: 7, fee: [0.00001, 0.0001], head: 90_000_000, blocksPerDay: 60_000, genesis: '2022-07-01' },
  { chainId: 324, from: '2023-03-29', to: '2024-07-10', count: 152, fee: [0.0002, 0.0015], head: 66_000_000, blocksPerDay: 50_000, genesis: '2023-02-15' },
  { chainId: 59144, from: '2023-07-20', to: '2025-09-30', count: 73, fee: [0.0001, 0.0008], head: 26_000_000, blocksPerDay: 21_600, genesis: '2023-07-06' },
  { chainId: 534352, from: '2023-10-19', to: '2025-01-15', count: 58, fee: [0.0001, 0.0006], head: 22_000_000, blocksPerDay: 28_800, genesis: '2023-10-07' },
  { chainId: 8453, from: '2023-08-10', to: '2026-12-02', count: 431, fee: [0.000005, 0.0003], head: 39_500_000, blocksPerDay: 43_200, genesis: '2023-06-15' },
  { chainId: 57073, from: '2024-12-20', to: '2025-10-01', count: 31, fee: [0.000002, 0.00004], head: 34_000_000, blocksPerDay: 86_400, genesis: '2024-12-06' },
  { chainId: 130, from: '2025-02-14', to: '2025-12-10', count: 26, fee: [0.000002, 0.00004], head: 33_000_000, blocksPerDay: 86_400, genesis: '2024-11-04' },
  { chainId: 4326, from: '2026-02-20', to: '2026-11-30', count: 19, fee: [0.000001, 0.00002], head: 25_000_000, blocksPerDay: 86_400, genesis: '2026-01-01' },
];

const dayTs = (iso: string) => Date.parse(`${iso}T00:00:00Z`) / 1000;

let cache: WalletData | null = null;

export function sampleWallet(): WalletData {
  if (cache) return cache;
  const r = rng(20240317);
  const me = SAMPLE_ADDRESS;
  const chains = PLANS.map((p) => {
    const start = dayTs(p.from);
    const end = dayTs(p.to);
    const txs: Tx[] = [];
    for (let i = 0; i < p.count; i++) {
      // Bursty: cluster activity into "seasons" instead of spreading it evenly.
      const season = Math.floor(r() * 6);
      const centre = start + ((season + 0.5) / 6) * (end - start);
      const spread = (end - start) / 10;
      let ts = Math.round(centre + (r() - 0.5) * 2 * spread);
      ts = Math.min(end, Math.max(start, ts));
      // Evenings and late nights, UTC.
      const hour = [19, 20, 21, 21, 22, 22, 23, 0, 1, 13, 14, 9][Math.floor(r() * 12)];
      ts = Math.floor(ts / 86400) * 86400 + hour * 3600 + Math.floor(r() * 3600);
      txs.push({
        hash: `0x${p.chainId.toString(16)}${i.toString(16).padStart(6, '0')}${Math.floor(r() * 1e12).toString(16)}`.padEnd(66, '0'),
        ts,
        block: 0,
        from: me,
        to: i === 0 ? CONTRACTS[0] : CONTRACTS[Math.floor(r() ** 2 * CONTRACTS.length)],
        value: r() < 0.3 ? Math.round(r() * 2000) / 1000 : 0,
        fee: p.fee[0] + r() ** 3 * (p.fee[1] - p.fee[0]),
        // Gas price from the index, so the random sequence (and the rest of the sample) stays put.
        ...(p.chainId === 1 ? { gasPrice: 8 + Math.round(((i * 7919) % 101) ** 2.4 / 270) } : {}),
        method: METHODS[Math.floor(r() ** 1.6 * METHODS.length)],
        failed: r() < 0.035,
      });
    }
    // The first day on a new chain is usually a busy one.
    const burst = Math.min(txs.length, p.chainId === 324 ? 23 : 4);
    for (let i = 0; i < burst; i++) txs[i].ts = start + 18 * 3600 + i * 600;
    txs.sort((a, b) => a.ts - b.ts);
    for (const t of txs) t.block = Math.round(((t.ts - dayTs(p.genesis)) / 86400) * p.blocksPerDay);
    return { chainId: p.chainId, status: 'done' as const, txs, received: Math.floor(p.count / 6), headBlock: p.head, genesisTs: dayTs(p.genesis), source: 'sample' };
  });

  // Claim transactions for the drops this wallet "caught".
  for (const [id, chainId, iso] of CLAIMS) {
    const def = AIRDROPS.find((a) => a.id === id);
    const chain = chains.find((c) => c.chainId === chainId);
    if (!def || !chain) continue;
    const ts = dayTs(iso) + 15 * 3600;
    chain.txs.push({
      hash: `0xc1a1${id}`.padEnd(66, '0'),
      ts,
      block: chain.txs.at(-1)?.block ?? 0,
      from: me,
      to: def.distributors?.[0]?.toLowerCase() ?? CONTRACTS[1],
      value: 0,
      fee: 0.0004,
      method: '0x4e71d92d',
      failed: false,
    });
    chain.txs.sort((a, b) => a.ts - b.ts);
  }

  cache = { address: me, addresses: [{ family: 'evm', address: me }], fetchedAt: Date.now(), chains: chains.map((c) => ({ ...c, address: me })), sample: true };
  return cache;
}

const CLAIMS: [string, number, string][] = [
  ['op', 10, '2022-06-01'],
  ['arb', 42161, '2023-03-23'],
  ['zk', 324, '2024-06-17'],
  ['scr', 534352, '2024-10-22'],
];

const AMOUNTS: Record<string, number> = { op: 776.86, arb: 3250, zk: 1874, scr: 212.4 };

export function sampleClaims(): Record<string, TokenTransfer[]> {
  const out: Record<string, TokenTransfer[]> = {};
  for (const [id, chainId, iso] of CLAIMS) {
    const def = AIRDROPS.find((a) => a.id === id);
    if (!def || def.claimChainId !== chainId) continue;
    out[`${id}|${SAMPLE_ADDRESS}`] = [
      {
        hash: `0xc1a1${id}`.padEnd(66, '0'),
        ts: dayTs(iso) + 15 * 3600,
        from: def.distributors?.[0]?.toLowerCase() ?? '0x0',
        to: SAMPLE_ADDRESS,
        token: def.token,
        symbol: def.ticker,
        amount: AMOUNTS[id],
      },
    ];
  }
  return out;
}
