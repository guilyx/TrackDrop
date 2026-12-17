import { getJson } from './http.ts';
import type { Chain } from './chains.ts';

/**
 * Prices come from Binance's public market-data mirror (no key, CORS-enabled) and
 * CoinGecko's free tier for anything Binance doesn't list.
 */

const BINANCE = 'https://data-api.binance.vision/api/v3/klines';
const COINGECKO = 'https://api.coingecko.com/api/v3/simple/price';

type Kline = [number, string, string, string, string, string, number, string, ...unknown[]];

export type MonthlyPrices = Map<string, number>;

export const monthKey = (ts: number) => {
  const d = new Date(ts * 1000);
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
};

/** Volume-weighted average price per calendar month. */
async function monthly(symbol: string): Promise<MonthlyPrices> {
  const rows = await getJson<Kline[]>(`${BINANCE}?symbol=${symbol}&interval=1M&limit=1000`, { retries: 2 });
  const out: MonthlyPrices = new Map();
  for (const k of rows) {
    const base = Number(k[5]);
    const quote = Number(k[7]);
    const vwap = base > 0 ? quote / base : Number(k[4]);
    out.set(monthKey(k[0] / 1000), vwap);
  }
  return out;
}

const GAS_SYMBOLS: Record<Chain['gas'], string[]> = {
  ETH: ['ETHUSDT'],
  POL: ['MATICUSDT', 'POLUSDT'],
  BERA: ['BERAUSDT'],
  MON: ['MONUSDT'],
  MNT: [],
  SOL: ['SOLUSDT'],
  STRK: ['STRKUSDT'],
  TIA: ['TIAUSDT'],
  USD: [],
  NONE: [],
};

const GAS_COINGECKO: Record<Chain['gas'], string> = {
  ETH: 'ethereum',
  POL: 'polygon-ecosystem-token',
  BERA: 'berachain-bera',
  MON: 'monad',
  MNT: 'mantle',
  SOL: 'solana',
  STRK: 'starknet',
  TIA: 'celestia',
  USD: '',
  NONE: '',
};

/** Gas tokens with a fixed price. */
const FIXED: Partial<Record<Chain['gas'], number>> = { USD: 1, NONE: 0 };

export interface GasPriceBook {
  /** USD price of one unit of the gas token at a given time. */
  at(gas: Chain['gas'], ts: number): number;
  current(gas: Chain['gas']): number;
}

function lookup(series: MonthlyPrices | undefined, ts: number): number | undefined {
  if (!series || series.size === 0) return undefined;
  const key = monthKey(ts);
  const hit = series.get(key);
  if (hit !== undefined) return hit;
  const keys = [...series.keys()].sort();
  // Before the series starts (ETH before Aug 2017): use the first month. After: the last.
  return key < keys[0] ? series.get(keys[0]) : series.get(keys[keys.length - 1]);
}

export async function loadGasPrices(gasTokens: Chain['gas'][]): Promise<GasPriceBook> {
  const wanted = [...new Set(gasTokens)].filter((g) => FIXED[g] === undefined);
  const series = new Map<Chain['gas'], MonthlyPrices>();
  await Promise.all(
    wanted.map(async (g) => {
      const merged: MonthlyPrices = new Map();
      for (const sym of GAS_SYMBOLS[g]) {
        try {
          for (const [k, v] of await monthly(sym)) merged.set(k, v);
        } catch {
          /* symbol missing or Binance unreachable: fall back to spot below */
        }
      }
      series.set(g, merged);
    }),
  );
  let spot: Record<string, number> = {};
  try {
    spot = await currentPrices(wanted.map((g) => GAS_COINGECKO[g]));
  } catch {
    /* spot prices are a fallback only */
  }
  const current = (g: Chain['gas']) => {
    if (FIXED[g] !== undefined) return FIXED[g]!;
    const s = series.get(g);
    const last = s && s.size ? s.get([...s.keys()].sort().at(-1)!) : undefined;
    return spot[GAS_COINGECKO[g]] ?? last ?? 0;
  };
  return {
    at: (g, ts) => (FIXED[g] !== undefined ? FIXED[g]! : lookup(series.get(g), ts) ?? current(g)),
    current,
  };
}

/**
 * Volume-weighted average price of a Binance pair on the UTC day of `ts`, or undefined if Binance
 * didn't list it then. VWAP rather than the close, because claim days are usually the most volatile
 * day of a token's life.
 */
export async function priceOnDay(symbol: string, ts: number): Promise<number | undefined> {
  try {
    const start = Math.floor(ts / 86400) * 86400 * 1000;
    const rows = await getJson<Kline[]>(`${BINANCE}?symbol=${symbol}&interval=1d&startTime=${start}&limit=1`, {
      retries: 1,
    });
    // Binance returns the first candle at or after startTime; ignore it if the pair listed much later.
    if (!rows.length || rows[0][0] - start > 10 * 86400 * 1000) return undefined;
    const base = Number(rows[0][5]);
    const quote = Number(rows[0][7]);
    return base > 0 ? quote / base : Number(rows[0][4]);
  } catch {
    return undefined;
  }
}

/** Spot USD prices keyed by CoinGecko id. */
export async function currentPrices(ids: string[]): Promise<Record<string, number>> {
  const unique = [...new Set(ids)].filter(Boolean);
  if (!unique.length) return {};
  const res = await getJson<Record<string, { usd?: number }>>(
    `${COINGECKO}?ids=${unique.join(',')}&vs_currencies=usd`,
    { retries: 2 },
  );
  const out: Record<string, number> = {};
  for (const [id, v] of Object.entries(res)) if (typeof v?.usd === 'number') out[id] = v.usd;
  return out;
}
