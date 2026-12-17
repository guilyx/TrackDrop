import { describe, expect, it } from 'vitest';
import { DEFAULT_INPUT, estimate } from './estimator.ts';

describe('estimate', () => {
  it('adds up the four costs', () => {
    const r = estimate({ ...DEFAULT_INPUT, capital: 1200, months: 12, txPerWeek: 1, costPerTx: 1, entryExit: 20, forgoneApy: 5, drawdownPct: 10 });
    expect(r.txCount).toBe(52);
    expect(r.gas).toBe(52);
    expect(r.carry).toBeCloseTo(60);
    expect(r.drawdown).toBeCloseTo(120);
    expect(r.totalCost).toBeCloseTo(52 + 60 + 120 + 20);
  });

  it('computes expected value and break-even points', () => {
    const r = estimate({ ...DEFAULT_INPUT, capital: 0, entryExit: 0, txPerWeek: 0, oddsPct: 20, payout: 1000 });
    expect(r.totalCost).toBe(0);
    expect(r.expectedValue).toBe(200);
    expect(r.net).toBe(200);
    const r2 = estimate({ ...DEFAULT_INPUT, capital: 0, txPerWeek: 0, entryExit: 50, oddsPct: 25, payout: 400 });
    expect(r2.breakEvenPayout).toBe(200);
    expect(r2.breakEvenOddsPct).toBeCloseTo(12.5);
    expect(r2.roi).toBeCloseTo((100 - 50) / 50);
  });

  it('handles zero odds and junk input without NaN', () => {
    const r = estimate({ ...DEFAULT_INPUT, oddsPct: 0, payout: Number.NaN, capital: -5 });
    expect(r.breakEvenPayout).toBe(Infinity);
    expect(r.breakEvenOddsPct).toBe(Infinity);
    expect(Number.isNaN(r.net)).toBe(false);
  });
});
