import { describe, expect, it } from 'vitest';
import { validate, walletId } from '../../api/stats.ts';

const summary = {
  addresses: ['0x00000000000000000000000000000000000000Aa'],
  families: ['evm'],
  chains: 3,
  txs: 120,
  activeDays: 40,
  firstMonth: 2021 * 12 + 4,
  gasUsd: 812.5,
  gasTier: "Validator's Favorite Customer",
  archetype: 'The Regular',
  dropsClaimed: 2,
  claimedUsd: 1400,
  drops: { arb: 'claimed', op: 'close' },
};

describe('stats api validate', () => {
  it('accepts a normal summary and keeps it by default', () => {
    const v = validate({ summary });
    expect(typeof v).toBe('object');
    if (typeof v === 'string') return;
    expect(v.store).toBe(true);
    expect(v.summary).toMatchObject({ chains: 3, txs: 120, gasTier: "Validator's Favorite Customer", drops: { arb: 'claimed', op: 'close' } });
  });

  it('honours compare-only', () => {
    const v = validate({ summary, store: false });
    expect(typeof v !== 'string' && v.store).toBe(false);
  });

  it('rejects or trims junk', () => {
    expect(validate(null)).toBe('body must be an object');
    expect(validate({ summary: { ...summary, addresses: [] } })).toBe('addresses');
    expect(validate({ summary: { ...summary, families: ['nope'] } })).toBe('families');
    expect(validate({ summary: { ...summary, txs: 'lots' } })).toBe('numbers');
    expect(validate({ summary: { ...summary, gasTier: '<script>' } })).toBe('labels');
    const v = validate({ summary: { ...summary, txs: -5, chains: 1e6, firstMonth: 5, drops: { arb: 'pwned', 'Bad Id': 'claimed', op: 'late' } } });
    if (typeof v === 'string') throw new Error(v);
    expect(v.summary.txs).toBe(0);
    expect(v.summary.chains).toBe(100);
    expect(v.summary.firstMonth).toBeUndefined();
    expect(v.summary.drops).toEqual({ op: 'late' });
  });
});

describe('walletId', () => {
  it('is stable across EVM case and order, and depends on the key', () => {
    const a = walletId(['0xAbC0000000000000000000000000000000000001', 'So1anaAddre55111111111111111111111111111111'], 'k');
    const b = walletId(['So1anaAddre55111111111111111111111111111111', '0xabc0000000000000000000000000000000000001'], 'k');
    expect(a).toBe(b);
    expect(a).toMatch(/^[0-9a-f]{64}$/);
    expect(walletId(['So1anaAddre55111111111111111111111111111111'], 'k')).not.toBe(walletId(['so1anaaddre55111111111111111111111111111111'], 'k'));
    expect(walletId(['0xabc0000000000000000000000000000000000001'], 'k')).not.toBe(walletId(['0xabc0000000000000000000000000000000000001'], 'other'));
  });
});
