import { describe, expect, it } from 'vitest';
import { buildJourney } from './journey.ts';
import type { Tx, WalletData } from './types.ts';
import type { GasPriceBook } from '../lib/prices.ts';

const ME = '0x00000000000000000000000000000000000000aa';
const flatPrices: GasPriceBook = { at: () => 2000, current: () => 2000 };

let n = 0;
const tx = (iso: string, extra: Partial<Tx> = {}): Tx => ({
  hash: `0x${(n++).toString(16)}`,
  ts: Date.parse(iso) / 1000,
  block: n * 10,
  from: ME,
  to: '0x00000000000000000000000000000000000000bb',
  value: 0,
  fee: 0.001,
  method: '0x095ea7b3',
  failed: false,
  ...extra,
});

function wallet(chains: Record<number, Tx[]>, genesis: Record<number, number> = {}, fetchedAt = 0): WalletData {
  return {
    address: ME,
    fetchedAt,
    chains: Object.entries(chains).map(([id, txs]) => ({
      chainId: Number(id),
      status: 'done',
      txs,
      received: 0,
      genesisTs: genesis[Number(id)],
    })),
  };
}

describe('buildJourney', () => {
  it('returns null for an empty wallet', () => {
    expect(buildJourney(wallet({ 1: [] }), flatPrices)).toBeNull();
  });

  it('computes totals, first/last, gas and the priciest tx', () => {
    const j = buildJourney(
      wallet({
        1: [tx('2021-03-14T10:00:00Z', { fee: 0.02 }), tx('2021-03-15T10:00:00Z')],
        42161: [tx('2023-01-02T23:30:00Z'), tx('2023-01-03T01:00:00Z', { failed: true })],
      }),
      flatPrices,
    )!;
    expect(j.totalTxs).toBe(4);
    expect(j.chains.map((c) => c.chainId).sort()).toEqual([1, 42161]);
    expect(j.first.chainId).toBe(1);
    expect(j.last.chainId).toBe(42161);
    expect(j.gasUsd).toBeCloseTo((0.02 + 0.001 * 3) * 2000);
    expect(j.priciest.usd).toBeCloseTo(40);
    expect(j.failedTxs).toBe(1);
    expect(j.failedGasUsd).toBeCloseTo(2);
    expect(j.years.map((y) => y.year)).toEqual([2021, 2022, 2023]);
    expect(j.years[1].txs).toBe(0);
  });

  it('finds the longest streak and the longest silence', () => {
    const j = buildJourney(
      wallet({
        1: [
          tx('2022-01-01T12:00:00Z'),
          tx('2022-01-02T12:00:00Z'),
          tx('2022-01-03T12:00:00Z'),
          tx('2022-03-01T12:00:00Z'),
        ],
      }),
      flatPrices,
    )!;
    expect(j.longestStreak.days).toBe(3);
    expect(j.longestStreak.start).toBe('2022-01-01');
    expect(j.longestGap.days).toBe(56);
    expect(j.activeDays).toBe(4);
    expect(j.activeMonths).toBe(2);
  });

  it('measures how old the chain was when the wallet arrived', () => {
    const genesis = Date.parse('2023-03-01T00:00:00Z') / 1000;
    const now = Date.parse('2024-03-01T00:00:00Z');
    const j = buildJourney(wallet({ 324: [tx('2023-03-31T00:00:00Z')] }, { 324: genesis }, now), flatPrices)!;
    expect(j.chains[0].chainAgeDays).toBe(30);
    expect(j.chains[0].earlyPct).toBeCloseTo((30 / 366) * 100, 1);
  });

  it('labels a one-chain wallet as a resident', () => {
    const many = Array.from({ length: 40 }, (_, i) => tx(`2024-0${1 + (i % 9)}-1${i % 9}T12:00:00Z`));
    const j = buildJourney(wallet({ 8453: many, 1: [tx('2024-01-01T12:00:00Z')] }), flatPrices)!;
    expect(j.archetype.id).toBe('resident');
    expect(j.archetype.line).toContain('Base');
  });

  it('labels a night owl', () => {
    const late = Array.from({ length: 80 }, (_, i) => tx(`2024-02-${String(1 + (i % 28)).padStart(2, '0')}T02:00:00Z`));
    const j = buildJourney(wallet({ 10: late }), flatPrices)!;
    expect(j.archetype.id).toBe('night-shift');
  });
});
