import { describe, expect, it } from 'vitest';
import { buildGasReport, kindOf, tierFor } from './gas.ts';
import type { Tx, WalletData } from './types.ts';
import type { GasPriceBook } from '../lib/prices.ts';

const ME = '0x00000000000000000000000000000000000000aa';
let n = 0;
const tx = (iso: string, extra: Partial<Tx> = {}): Tx => ({
  hash: `0x${(n++).toString(16)}`,
  ts: Date.parse(iso) / 1000,
  block: n * 10,
  from: ME,
  to: '0x00000000000000000000000000000000000000bb',
  value: 0,
  fee: 0.01,
  method: '0x095ea7b3',
  failed: false,
  ...extra,
});
const wallet = (chains: Record<number, Tx[]>): WalletData => ({
  address: ME,
  fetchedAt: Date.parse('2026-12-01'),
  chains: Object.entries(chains).map(([id, txs]) => ({ chainId: Number(id), status: 'done', txs, received: 0 })),
});
// $1,000 per ETH when paid, $3,200 today.
const prices: GasPriceBook = { at: () => 1000, current: (g) => (g === 'ETH' ? 3200 : 0) };

describe('tierFor', () => {
  it('picks the highest tier whose floor is met', () => {
    expect(tierFor(0).id).toBe('window');
    expect(tierFor(24.99).id).toBe('window');
    expect(tierFor(25).id).toBe('pocket');
    expect(tierFor(9_999).id).toBe('patron');
    expect(tierFor(10_000).id).toBe('whale');
    expect(tierFor(1e7).id).toBe('load-bearing');
    expect(tierFor(1e7).next).toBeUndefined();
    expect(tierFor(100).next).toBe(150);
  });
});

describe('kindOf', () => {
  it('sorts calls by name', () => {
    expect(kindOf(tx('2024-01-01', { to: '' }), 'evm')).toBe('deploy');
    expect(kindOf(tx('2024-01-01', { method: '0x' }), 'evm')).toBe('transfer');
    expect(kindOf(tx('2024-01-01'), 'evm')).toBe('approval');
    expect(kindOf(tx('2024-01-01', { method: '0x38ed1739' }), 'evm')).toBe('swap');
    expect(kindOf(tx('2024-01-01', { method: '0x12345678' }), 'evm', { '0x12345678': 'depositETHTo' })).toBe('bridge');
    expect(kindOf(tx('2024-01-01', { method: '0x12345678' }), 'evm')).toBe('other');
    expect(kindOf(tx('2024-01-01', { method: 'MsgDelegate' }), 'cosmos')).toBe('other');
  });
});

describe('buildGasReport', () => {
  it('returns null when nothing was paid for', () => {
    expect(buildGasReport(wallet({ 1: [] }), prices)).toBeNull();
  });

  it('totals fees by chain, kind, month and gas price', () => {
    const data = wallet({
      1: [
        tx('2021-05-12T10:00:00Z', { gasPrice: 250 }),
        tx('2021-05-12T12:00:00Z', { gasPrice: 40, failed: true, method: '0x' }),
        tx('2022-01-03T12:00:00Z', { gasPrice: 20, method: '0x38ed1739' }),
      ],
      42161: [tx('2023-03-01T12:00:00Z', { fee: 0.001, method: '0x' })],
    });
    const r = buildGasReport(data, prices)!;
    expect(r.totalUsd).toBeCloseTo(31);
    expect(r.todayUsd).toBeCloseTo(31 * 3.2);
    expect(r.byChain.map((c) => c.chainId)).toEqual([1, 42161]);
    expect(r.byChain[0].share).toBeCloseTo(30 / 31);
    expect(r.failed).toMatchObject({ count: 1 });
    expect(r.failed.usd).toBeCloseTo(10);
    expect(r.byKind.find((k) => k.kind === 'transfer')?.txs).toBe(2);
    expect(r.months[0].key).toBe('2021-05');
    expect(r.months.at(-1)?.key).toBe('2023-03');
    expect(r.worstDay?.usd).toBeCloseTo(20);
    expect(r.eth).toMatchObject({ txs: 3, maxGwei: 250, above100: 1 });
    expect(r.eth?.medianGwei).toBe(40);
    expect(r.tier.id).toBe('pocket');
    expect(r.badges.map((b) => b.id)).toContain('panic');
    expect(r.validators).toBeCloseTo(31 / (32 * 3200));
  });

  it('compares gas with claimed airdrops', () => {
    const data = wallet({ 1: [tx('2022-01-03T12:00:00Z')] });
    const airdrops = [{ status: 'claimed', claimUsd: 25 }] as NonNullable<Parameters<typeof buildGasReport>[2]>['airdrops'];
    const r = buildGasReport(data, prices, { airdrops })!;
    expect(r.claimedUsd).toBe(25);
    expect(r.badges.find((b) => b.id === 'paid-off')?.line).toContain('2.5×');
  });
});
