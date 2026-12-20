import type { Tx, WalletData } from './types.ts';
import type { AirdropResult } from './airdrops.ts';
import type { GasPriceBook } from '../lib/prices.ts';
import { getChain, type ChainId, type GasToken } from '../lib/chains.ts';
import { mergedHistories, localDayKey, localMonthKey, monthRange } from './journey.ts';
import { methodName } from './methods.ts';
import { dateS, dayKey } from '../lib/format.ts';

export type GasKind =
  | 'swap'
  | 'approval'
  | 'transfer'
  | 'bridge'
  | 'claim'
  | 'mint'
  | 'defi'
  | 'wallet'
  | 'governance'
  | 'deploy'
  | 'other';

export const KIND_LABEL: Record<GasKind, string> = {
  swap: 'Swaps',
  approval: 'Approvals',
  transfer: 'Transfers',
  bridge: 'Bridging',
  claim: 'Claims',
  mint: 'Mints',
  defi: 'Staking, lending, LP',
  wallet: 'Smart-wallet calls',
  governance: 'Governance',
  deploy: 'Contract deploys',
  other: 'Other',
};

export interface GasTx {
  chainId: ChainId;
  tx: Tx;
  usd: number;
  kind: GasKind;
}

export interface Tier {
  id: string;
  name: string;
  line: string;
  /** Lower bound in USD. */
  min: number;
  /** Next tier's bound, if there is one. */
  next?: number;
}

export interface Badge {
  id: string;
  title: string;
  line: string;
}

export interface GasReport {
  totalUsd: number;
  /** The same fees, priced at today's gas-token prices. */
  todayUsd: number;
  txs: number;
  avgUsd: number;
  medianUsd: number;
  failed: { count: number; usd: number; share: number };
  byChain: { chainId: ChainId; gas: GasToken; usd: number; native: number; txs: number; avgUsd: number; share: number }[];
  byKind: { kind: GasKind; usd: number; txs: number }[];
  months: { key: string; usd: number }[];
  years: { year: number; usd: number; txs: number }[];
  top: GasTx[];
  worstDay?: { key: string; usd: number; txs: number };
  worstMonth?: { key: string; usd: number };
  /** Gas price paid on Ethereum mainnet, in gwei. */
  eth?: { txs: number; medianGwei: number; maxGwei: number; maxTx: Tx; above100: number; buckets: { label: string; txs: number }[] };
  /** Share of gas USD spent on Ethereum mainnet. */
  l1Share: number;
  /** Share of EVM transactions sent on other chains. */
  l2TxShare: number;
  /** Total gas over the 32 ETH a validator stakes, at today's ETH price. */
  validators: number;
  claimedUsd: number;
  tier: Tier;
  badges: Badge[];
  /** Selectors with no name yet, most gas first: worth looking up. */
  unnamed: string[];
}

const TIERS: Omit<Tier, 'next'>[] = [
  { id: 'window', min: 0, name: 'Window Shopper', line: 'Looked at everything, paid for almost nothing.' },
  { id: 'pocket', min: 25, name: 'Pocket Change', line: 'Gas never once showed up on your radar.' },
  { id: 'regular', min: 150, name: 'Regular at the Pump', line: 'Enough to notice. Not enough to complain about.' },
  { id: 'favorite', min: 600, name: "Validator's Favorite Customer", line: 'Somewhere, a validator knows your address by heart.' },
  { id: 'patron', min: 2_500, name: "Block Builder's Patron", line: "You didn't use the chain so much as sponsor it." },
  { id: 'whale', min: 10_000, name: 'Gas Whale', line: 'Searchers had alerts set on your address.' },
  { id: 'load-bearing', min: 40_000, name: 'Load-Bearing Wallet', line: "Ethereum's security budget thanks you personally." },
];

export function tierFor(usd: number): Tier {
  let i = 0;
  while (i + 1 < TIERS.length && usd >= TIERS[i + 1].min) i++;
  return { ...TIERS[i], next: TIERS[i + 1]?.min };
}

export const ALL_TIERS = TIERS;

/** Rough category from the function name; unnamed selectors land in "other". */
export function kindOf(tx: Tx, family: string, names?: Record<string, string>): GasKind {
  if (family !== 'evm') return 'other';
  if (!tx.to) return 'deploy';
  if (tx.method === '0x') return 'transfer';
  const n = (methodName(tx.method, names) ?? '').toLowerCase();
  if (!n) return 'other';
  if (/approv|permit/.test(n)) return 'approval';
  if (/bridge|outbound|sendmessage|deposittransaction|depositeth|depositerc20|sendtol|relay|xcall|sendfrom|send$/.test(n)) return 'bridge';
  if (/swap|exactinput|exactoutput|execute$|multicall|fillorder|trade|^fill/.test(n)) return 'swap';
  if (/claim|harvest|getreward/.test(n)) return 'claim';
  if (/mint|purchase|buy/.test(n)) return 'mint';
  if (/stake|delegate|lock|deposit|withdraw|supply|borrow|repay|liquidity|redeem|wrap/.test(n)) return 'defi';
  if (/exectransaction|handleops|executebatch/.test(n)) return 'wallet';
  if (/vote|propose|queue/.test(n)) return 'governance';
  if (/transfer/.test(n)) return 'transfer';
  return 'other';
}

const median = (xs: number[]) => {
  if (!xs.length) return 0;
  const s = [...xs].sort((a, b) => a - b);
  const m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};

const GWEI_BUCKETS: [string, number][] = [
  ['under 10', 10],
  ['10–30', 30],
  ['30–60', 60],
  ['60–100', 100],
  ['100–200', 200],
  ['200+', Infinity],
];

const pct = (x: number) => `${Math.round(x * 100)}%`;
const money = (n: number) => (n >= 1000 ? `$${Math.round(n).toLocaleString('en-US')}` : `$${n.toFixed(n < 10 ? 2 : 0)}`);

export function buildGasReport(
  data: WalletData,
  prices: GasPriceBook,
  opts: { airdrops?: AirdropResult[]; names?: Record<string, string> } = {},
): GasReport | null {
  const all: GasTx[] = [];
  const byChain = new Map<string, GasReport['byChain'][number]>();
  let todayUsd = 0;
  for (const h of mergedHistories(data)) {
    const chain = getChain(h.chainId);
    if (!chain || !h.txs.length) continue;
    const row = { chainId: chain.id, gas: chain.gas, usd: 0, native: 0, txs: 0, avgUsd: 0, share: 0 };
    for (const tx of h.txs) {
      const usd = tx.fee * prices.at(chain.gas, tx.ts);
      row.usd += usd;
      row.native += tx.fee;
      row.txs++;
      todayUsd += tx.fee * prices.current(chain.gas);
      all.push({ chainId: chain.id, tx, usd, kind: kindOf(tx, chain.family, opts.names) });
    }
    if (row.txs) byChain.set(String(chain.id), row);
  }
  if (!all.length) return null;

  const totalUsd = all.reduce((s, e) => s + e.usd, 0);
  const chains = [...byChain.values()]
    .map((c) => ({ ...c, avgUsd: c.usd / c.txs, share: totalUsd ? c.usd / totalUsd : 0 }))
    .sort((a, b) => b.usd - a.usd || b.txs - a.txs);

  const kinds = new Map<GasKind, { kind: GasKind; usd: number; txs: number }>();
  for (const e of all) {
    const k = kinds.get(e.kind) ?? { kind: e.kind, usd: 0, txs: 0 };
    k.usd += e.usd;
    k.txs++;
    kinds.set(e.kind, k);
  }

  const monthUsd = new Map<string, number>();
  const dayUsd = new Map<string, { usd: number; txs: number }>();
  const yearMap = new Map<number, { year: number; usd: number; txs: number }>();
  for (const e of all) {
    const mk = localMonthKey(e.tx.ts);
    monthUsd.set(mk, (monthUsd.get(mk) ?? 0) + e.usd);
    const dk = localDayKey(e.tx.ts);
    const d = dayUsd.get(dk) ?? { usd: 0, txs: 0 };
    d.usd += e.usd;
    d.txs++;
    dayUsd.set(dk, d);
    const y = new Date(e.tx.ts * 1000).getFullYear();
    const ys = yearMap.get(y) ?? { year: y, usd: 0, txs: 0 };
    ys.usd += e.usd;
    ys.txs++;
    yearMap.set(y, ys);
  }
  const firstTs = Math.min(...all.map((e) => e.tx.ts));
  const lastTs = Math.max(...all.map((e) => e.tx.ts));
  const months = monthRange(firstTs, lastTs).map((key) => ({ key, usd: monthUsd.get(key) ?? 0 }));
  const worstMonth = [...monthUsd].reduce<{ key: string; usd: number } | undefined>(
    (best, [key, usd]) => (!best || usd > best.usd ? { key, usd } : best),
    undefined,
  );
  const worstDay = [...dayUsd].reduce<{ key: string; usd: number; txs: number } | undefined>(
    (best, [key, d]) => (!best || d.usd > best.usd ? { key, ...d } : best),
    undefined,
  );

  const failed = all.filter((e) => e.tx.failed);
  const failedUsd = failed.reduce((s, e) => s + e.usd, 0);

  const ethTxs = all.filter((e) => e.chainId === 1 && e.tx.gasPrice !== undefined && e.tx.gasPrice > 0);
  let eth: GasReport['eth'];
  if (ethTxs.length) {
    const gweis = ethTxs.map((e) => e.tx.gasPrice!);
    const maxEntry = ethTxs.reduce((a, b) => (b.tx.gasPrice! > a.tx.gasPrice! ? b : a));
    const buckets = GWEI_BUCKETS.map(([label]) => ({ label, txs: 0 }));
    for (const g of gweis) buckets[GWEI_BUCKETS.findIndex(([, hi]) => g < hi)].txs++;
    eth = {
      txs: ethTxs.length,
      medianGwei: median(gweis),
      maxGwei: maxEntry.tx.gasPrice!,
      maxTx: maxEntry.tx,
      above100: gweis.filter((g) => g >= 100).length,
      buckets,
    };
  }

  const evm = all.filter((e) => getChain(e.chainId)?.family === 'evm');
  const l1Usd = all.filter((e) => e.chainId === 1).reduce((s, e) => s + e.usd, 0);
  const ethNow = prices.current('ETH');
  const claimedUsd = (opts.airdrops ?? []).filter((r) => r.status === 'claimed').reduce((s, r) => s + (r.claimUsd ?? 0), 0);

  const report: Omit<GasReport, 'badges'> = {
    totalUsd,
    todayUsd,
    txs: all.length,
    avgUsd: totalUsd / all.length,
    medianUsd: median(all.map((e) => e.usd)),
    failed: { count: failed.length, usd: failedUsd, share: totalUsd ? failedUsd / totalUsd : 0 },
    byChain: chains,
    byKind: [...kinds.values()].sort((a, b) => b.usd - a.usd || b.txs - a.txs),
    months,
    years: [...yearMap.values()].sort((a, b) => a.year - b.year),
    top: [...all].sort((a, b) => b.usd - a.usd).slice(0, 5),
    worstDay,
    worstMonth,
    eth,
    l1Share: totalUsd ? l1Usd / totalUsd : 0,
    l2TxShare: evm.length ? evm.filter((e) => e.chainId !== 1).length / evm.length : 0,
    validators: ethNow ? totalUsd / (32 * ethNow) : 0,
    claimedUsd,
    tier: tierFor(totalUsd),
    unnamed: unnamedSelectors(all, opts.names),
  };
  return { ...report, badges: badgesFor(report) };
}

function unnamedSelectors(all: GasTx[], names?: Record<string, string>): string[] {
  const usd = new Map<string, number>();
  for (const e of all) {
    if (!/^0x[0-9a-f]{8}$/.test(e.tx.method) || methodName(e.tx.method, names)) continue;
    usd.set(e.tx.method, (usd.get(e.tx.method) ?? 0) + e.usd + 1e-9);
  }
  return [...usd].sort((a, b) => b[1] - a[1]).slice(0, 60).map(([m]) => m);
}

function badgesFor(r: Omit<GasReport, 'badges'>): Badge[] {
  const out: Badge[] = [];
  const kind = (k: GasKind) => r.byKind.find((x) => x.kind === k);
  if (r.failed.count >= 20 || (r.failed.share >= 0.08 && r.failed.usd >= 5))
    out.push({ id: 'revert', title: 'Revert Royalty', line: `${money(r.failed.usd)} on ${r.failed.count} transactions that did nothing.` });
  const approvals = kind('approval');
  if (approvals && approvals.txs >= 10 && approvals.txs / r.txs >= 0.15)
    out.push({ id: 'approvals', title: 'Approval Addict', line: `${approvals.txs} approvals. Some are probably still live.` });
  if (r.eth && r.eth.maxGwei >= 200)
    out.push({
      id: 'panic',
      title: 'Paid in a Panic',
      line: `${Math.round(r.eth.maxGwei)} gwei on ${dateS(r.eth.maxTx.ts)}.${r.eth.maxTx.failed ? ' It reverted.' : ''}`,
    });
  if (r.l1Share >= 0.8 && r.totalUsd >= 50) out.push({ id: 'l1', title: 'L1 Loyalist', line: `${pct(r.l1Share)} of your gas went to Ethereum mainnet.` });
  else if (r.l2TxShare >= 0.8 && r.txs >= 20) {
    const l2 = r.byChain.filter((c) => c.chainId !== 1);
    const avg = l2.reduce((s, c) => s + c.usd, 0) / Math.max(1, l2.reduce((s, c) => s + c.txs, 0));
    out.push({ id: 'rollup', title: 'Rollup Native', line: `${pct(r.l2TxShare)} of your transactions off mainnet, at ${money(avg)} each.` });
  }
  const bridges = kind('bridge');
  if (bridges && bridges.txs >= 15) out.push({ id: 'bridge', title: 'Bridge Regular', line: `${bridges.txs} bridge transactions, ${money(bridges.usd)} in gas.` });
  if (r.worstDay && r.totalUsd >= 100 && r.worstDay.usd / r.totalUsd >= 0.2)
    out.push({ id: 'oneday', title: 'One Bad Day', line: `${pct(r.worstDay.usd / r.totalUsd)} of all your gas went out on ${dayKey(r.worstDay.key, true)}.` });
  const y2021 = r.years.find((y) => y.year === 2021);
  if (y2021 && r.totalUsd >= 100 && y2021.usd / r.totalUsd >= 0.5)
    out.push({ id: '2021', title: 'Class of 2021', line: `${pct(y2021.usd / r.totalUsd)} of your gas was paid in 2021.` });
  if (r.txs >= 100 && r.avgUsd < 0.05) out.push({ id: 'penny', title: 'Penny Pincher', line: `${money(r.avgUsd)} per transaction on average.` });
  if (r.claimedUsd > 0 && r.totalUsd > 0) {
    const x = r.claimedUsd / r.totalUsd;
    out.push(
      x >= 1
        ? { id: 'paid-off', title: 'Gas Paid Off', line: `Airdrops returned ${x >= 10 ? Math.round(x) : x.toFixed(1)}× what you spent on gas.` }
        : { id: 'underwater', title: 'Still Underwater', line: `Airdrops covered ${pct(x)} of your gas so far.` },
    );
  }
  return out;
}
