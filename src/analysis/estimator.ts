/**
 * Back-of-the-envelope maths for farming a possible airdrop.
 * Everything is in USD. Nothing here predicts a token; it only makes the trade-off visible.
 */

export interface EstimatorInput {
  /** Capital parked in the protocol or on the chain. */
  capital: number;
  months: number;
  txPerWeek: number;
  /** Average all-in cost of one transaction (gas + any protocol fee). */
  costPerTx: number;
  /** One-off cost to get in and out: bridges, swaps, withdrawal fees. */
  entryExit: number;
  /** Yield you'd have earned elsewhere on the same capital, % per year. */
  forgoneApy: number;
  /** Share of capital you expect to lose to exploits, depegs, slippage, %. */
  drawdownPct: number;
  /** Chance the token happens AND your wallet qualifies, %. */
  oddsPct: number;
  /** What the allocation would be worth if it lands. */
  payout: number;
}

export interface EstimatorResult {
  txCount: number;
  gas: number;
  carry: number;
  drawdown: number;
  entryExit: number;
  totalCost: number;
  expectedValue: number;
  net: number;
  /** Payout needed to break even at the chosen odds. Infinity when odds are 0. */
  breakEvenPayout: number;
  /** Odds needed to break even at the chosen payout, %. Infinity when payout is 0. */
  breakEvenOddsPct: number;
  /** Net / total cost. */
  roi: number;
}

const clampNum = (n: number, min = 0) => (Number.isFinite(n) ? Math.max(min, n) : min);

export function estimate(raw: EstimatorInput): EstimatorResult {
  const i = {
    capital: clampNum(raw.capital),
    months: clampNum(raw.months),
    txPerWeek: clampNum(raw.txPerWeek),
    costPerTx: clampNum(raw.costPerTx),
    entryExit: clampNum(raw.entryExit),
    forgoneApy: clampNum(raw.forgoneApy),
    drawdownPct: Math.min(100, clampNum(raw.drawdownPct)),
    oddsPct: Math.min(100, clampNum(raw.oddsPct)),
    payout: clampNum(raw.payout),
  };
  const weeks = (i.months * 52) / 12;
  const txCount = Math.round(weeks * i.txPerWeek);
  const gas = txCount * i.costPerTx;
  const carry = i.capital * (i.forgoneApy / 100) * (i.months / 12);
  const drawdown = i.capital * (i.drawdownPct / 100);
  const totalCost = gas + carry + drawdown + i.entryExit;
  const odds = i.oddsPct / 100;
  const expectedValue = odds * i.payout;
  const net = expectedValue - totalCost;
  return {
    txCount,
    gas,
    carry,
    drawdown,
    entryExit: i.entryExit,
    totalCost,
    expectedValue,
    net,
    breakEvenPayout: odds > 0 ? totalCost / odds : Infinity,
    breakEvenOddsPct: i.payout > 0 ? (totalCost / i.payout) * 100 : Infinity,
    roi: totalCost > 0 ? net / totalCost : 0,
  };
}

export const DEFAULT_INPUT: EstimatorInput = {
  capital: 1000,
  months: 6,
  txPerWeek: 3,
  costPerTx: 0.05,
  entryExit: 10,
  forgoneApy: 4,
  drawdownPct: 2,
  oddsPct: 25,
  payout: 500,
};
