import { CHAIN_BY_ID } from '../lib/chains.ts';
import type { Journey } from './journey.ts';

export type ArchetypeId =
  | 'night-shift'
  | 'early'
  | 'cartographer'
  | 'resident'
  | 'grinder'
  | 'long-game'
  | 'tourist'
  | 'minimalist'
  | 'regular';

export interface Archetype {
  id: ArchetypeId;
  title: string;
  /** One plain sentence backed by a number from the wallet. */
  line: string;
}

type Facts = Omit<Journey, 'archetype'>;

const pct = (x: number) => `${Math.round(x * 100)}%`;
const years = (days: number) => {
  const y = days / 365;
  return y < 1 ? `${Math.max(1, Math.round(days / 30))} months` : `${y < 1.5 ? 'one year' : `${Math.round(y)} years`}`;
};

/**
 * Picks the trait that stands out most. Rules run in order of how distinctive they are;
 * the first that matches wins, so a wallet gets one label, not a horoscope.
 */
export function pickArchetype(j: Facts): Archetype {
  const top = j.chains[0];
  const topName = CHAIN_BY_ID.get(top.chainId)?.name ?? 'one chain';
  const topShare = top.txs / j.totalTxs;
  const perDay = j.totalTxs / j.activeDays;
  const used = j.chains.length;
  const sortedCounts = j.chains.map((c) => c.txs).sort((a, b) => a - b);
  const median = sortedCounts[Math.floor(sortedCounts.length / 2)];
  const earliest = j.chains
    .filter((c) => c.chainId !== 1 && c.chainAgeDays !== undefined && c.txs >= 3)
    .sort((a, b) => a.chainAgeDays! - b.chainAgeDays!)[0];

  if (j.totalTxs >= 60 && j.nightShare >= 0.35)
    return {
      id: 'night-shift',
      title: 'The Night Shift',
      line: `${pct(j.nightShare)} of your transactions went out between midnight and 6am.`,
    };

  if (earliest && earliest.chainAgeDays! <= 30)
    return {
      id: 'early',
      title: 'Early',
      line:
        earliest.chainAgeDays === 0
          ? `You were on ${CHAIN_BY_ID.get(earliest.chainId)?.name} the day its first block was produced.`
          : `You were on ${CHAIN_BY_ID.get(earliest.chainId)?.name} ${earliest.chainAgeDays} day${earliest.chainAgeDays === 1 ? '' : 's'} after its first block.`,
    };

  if (used >= 8)
    return {
      id: 'cartographer',
      title: 'The Cartographer',
      line: `${used} chains. If there was a bridge to it, you crossed it.`,
    };

  if (used <= 4 && topShare >= 0.7 && j.totalTxs >= 30)
    return {
      id: 'resident',
      title: 'The Resident',
      line: `${pct(topShare)} of everything you did happened on ${topName}.`,
    };

  if (j.totalTxs >= 1500 || (j.totalTxs >= 300 && perDay >= 8))
    return {
      id: 'grinder',
      title: 'The Grinder',
      line: `${j.totalTxs.toLocaleString('en-US')} transactions, about ${Math.round(perDay)} on every day you showed up.`,
    };

  if (j.activeMonths >= 24 && j.spanDays >= 3 * 365)
    return {
      id: 'long-game',
      title: 'The Long Game',
      line: `Active in ${j.activeMonths} different months across ${years(j.spanDays)}.`,
    };

  if (used >= 5 && median <= 5)
    return {
      id: 'tourist',
      title: 'The Tourist',
      line: `${used} chains, a median of ${median} transactions on each.`,
    };

  if (j.totalTxs < 40)
    return {
      id: 'minimalist',
      title: 'The Minimalist',
      line: `${j.totalTxs} transactions in ${years(j.spanDays)}. No wasted moves.`,
    };

  return {
    id: 'regular',
    title: 'The Regular',
    line: `${j.totalTxs.toLocaleString('en-US')} transactions over ${years(j.spanDays)}, on ${j.activeDays} different days.`,
  };
}
