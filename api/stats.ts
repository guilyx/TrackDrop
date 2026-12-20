/**
 * Anonymous wallet stats. POST a summary, get back how it compares with every other wallet
 * read on TrackDrop. Each wallet is stored once, keyed by an HMAC of its addresses; addresses
 * themselves are never written anywhere. Needs DATABASE_URL (Neon, from the Vercel Marketplace).
 */
import { neon } from '@neondatabase/serverless';
import { createHmac } from 'node:crypto';
import type { StatsRequest, StatsResponse, WalletSummary } from '../src/lib/statsTypes.ts';

/** Ranks appear once this many other wallets are in the table. */
export const MIN_WALLETS = 100;

export interface Db {
  query(text: string, params?: unknown[]): Promise<Record<string, unknown>[]>;
}

export const SCHEMA = [
  `create table if not exists wallets (
    id text primary key,
    wallets smallint not null,
    families text[] not null,
    chains smallint not null,
    txs integer not null,
    active_days integer not null,
    first_month integer,
    gas_usd double precision not null,
    gas_tier text not null,
    archetype text not null,
    drops_claimed smallint not null,
    claimed_usd double precision not null,
    drops jsonb not null default '{}'::jsonb,
    first_seen timestamptz not null default now(),
    last_seen timestamptz not null default now(),
    loads integer not null default 1
  )`,
  `create table if not exists settings (key text primary key, value text not null)`,
  // 244 random bits, made inside the database so the key never passes through code or config.
  `insert into settings (key, value)
     values ('hash_key', replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''))
     on conflict (key) do nothing`,
];

const FAMILIES = new Set(['evm', 'solana', 'starknet', 'cosmos', 'hyperliquid']);
const STATUSES = new Set(['claimed', 'eligible', 'close', 'late', 'unknown', 'absent']);
const LABEL = /^[A-Za-z0-9' .,-]{1,60}$/;

const clamp = (v: unknown, max: number): number | undefined =>
  typeof v === 'number' && Number.isFinite(v) ? Math.min(Math.max(v, 0), max) : undefined;

/** Checks and trims a summary from the browser. Returns an error message when it can't be used. */
export function validate(body: unknown): { summary: WalletSummary; store: boolean } | string {
  if (!body || typeof body !== 'object') return 'body must be an object';
  const { summary: s, store } = body as Partial<StatsRequest>;
  if (!s || typeof s !== 'object') return 'missing summary';
  const addresses = Array.isArray(s.addresses) ? s.addresses.filter((a): a is string => typeof a === 'string' && a.length >= 20 && a.length <= 100) : [];
  if (!addresses.length || addresses.length > 10) return 'addresses';
  const families = Array.isArray(s.families) ? [...new Set(s.families.filter((f) => FAMILIES.has(f)))] : [];
  if (!families.length) return 'families';
  const chains = clamp(s.chains, 100);
  const txs = clamp(s.txs, 10_000_000);
  const activeDays = clamp(s.activeDays, 20_000);
  const gasUsd = clamp(s.gasUsd, 1e9);
  const dropsClaimed = clamp(s.dropsClaimed, 500);
  const claimedUsd = clamp(s.claimedUsd, 1e10);
  if ([chains, txs, activeDays, gasUsd, dropsClaimed, claimedUsd].some((v) => v === undefined)) return 'numbers';
  const firstMonth = clamp(s.firstMonth, 2100 * 12);
  if (typeof s.gasTier !== 'string' || !LABEL.test(s.gasTier) || typeof s.archetype !== 'string' || !LABEL.test(s.archetype)) return 'labels';
  const drops: Record<string, string> = {};
  if (s.drops && typeof s.drops === 'object')
    for (const [id, status] of Object.entries(s.drops).slice(0, 300))
      if (/^[a-z0-9-]{1,40}$/.test(id) && typeof status === 'string' && STATUSES.has(status)) drops[id] = status;
  return {
    store: store !== false,
    summary: {
      addresses,
      families,
      chains: Math.round(chains!),
      txs: Math.round(txs!),
      activeDays: Math.round(activeDays!),
      firstMonth: firstMonth === undefined || firstMonth < 2009 * 12 ? undefined : Math.round(firstMonth),
      gasUsd: gasUsd!,
      gasTier: s.gasTier,
      archetype: s.archetype,
      dropsClaimed: Math.round(dropsClaimed!),
      claimedUsd: claimedUsd!,
      drops,
    },
  };
}

/** Same wallet set, same id: EVM addresses are case-insensitive, others (Solana) are not. */
export function walletId(addresses: string[], key: string): string {
  const norm = [...new Set(addresses.map((a) => (/^0x/i.test(a) ? a.toLowerCase() : a)))].sort();
  return createHmac('sha256', key).update(norm.join(',')).digest('hex');
}

let setup: Promise<string> | undefined;
function ensureSchema(db: Db): Promise<string> {
  setup ??= (async () => {
    for (const stmt of SCHEMA) await db.query(stmt);
    const [row] = await db.query(`select value from settings where key = 'hash_key'`);
    return String(row.value);
  })();
  setup.catch(() => (setup = undefined));
  return setup;
}

export async function handle(db: Db, req: { summary: WalletSummary; store: boolean }): Promise<StatsResponse> {
  const key = await ensureSchema(db);
  const s = req.summary;
  const id = walletId(s.addresses, key);
  if (req.store)
    await db.query(
      `insert into wallets (id, wallets, families, chains, txs, active_days, first_month, gas_usd, gas_tier, archetype, drops_claimed, claimed_usd, drops)
       values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13::jsonb)
       on conflict (id) do update set
         wallets = excluded.wallets, families = excluded.families, chains = excluded.chains, txs = excluded.txs,
         active_days = excluded.active_days, first_month = excluded.first_month, gas_usd = excluded.gas_usd,
         gas_tier = excluded.gas_tier, archetype = excluded.archetype, drops_claimed = excluded.drops_claimed,
         claimed_usd = excluded.claimed_usd, drops = excluded.drops, last_seen = now(), loads = wallets.loads + 1`,
      [id, new Set(s.addresses).size, s.families, s.chains, s.txs, s.activeDays, s.firstMonth ?? null, s.gasUsd, s.gasTier, s.archetype, s.dropsClaimed, s.claimedUsd, JSON.stringify(s.drops)],
    );

  const [r] = await db.query(
    `select count(*)::int as n,
       avg((txs < $2)::int)::float8 as txs,
       avg((chains < $3)::int)::float8 as chains,
       avg((active_days < $4)::int)::float8 as active_days,
       avg((gas_usd < $5)::int)::float8 as gas_usd,
       avg((drops_claimed < $6)::int)::float8 as drops_claimed,
       avg((claimed_usd < $7)::int)::float8 as claimed_usd,
       avg((first_month > $8)::int)::float8 as earlier
     from wallets where id <> $1`,
    [id, s.txs, s.chains, s.activeDays, s.gasUsd, s.dropsClaimed, s.claimedUsd, s.firstMonth ?? null],
  );
  const n = Number(r.n);
  if (n < MIN_WALLETS) return { n };

  const num = (v: unknown) => (v === null || v === undefined ? undefined : Number(v));
  const out: StatsResponse = {
    n,
    ranks: {
      txs: num(r.txs),
      chains: num(r.chains),
      activeDays: num(r.active_days),
      gasUsd: num(r.gas_usd),
      dropsClaimed: num(r.drops_claimed),
      claimedUsd: num(r.claimed_usd),
      earlier: num(r.earlier),
    },
  };
  const claimed = Object.entries(s.drops).filter(([, st]) => st === 'claimed').map(([d]) => d);
  if (claimed.length) {
    const rows = await db.query(
      `select d.key as drop, avg(((d.value #>> '{}') = 'claimed')::int)::float8 as rate, count(*)::int as seen
       from wallets w, jsonb_each(w.drops) d
       where w.id <> $1 and d.key = any($2::text[]) and (d.value #>> '{}') <> 'unknown'
       group by d.key`,
      [id, claimed],
    );
    out.drops = Object.fromEntries(rows.filter((x) => Number(x.seen) >= MIN_WALLETS).map((x) => [String(x.drop), Number(x.rate)]));
  }
  return out;
}

const DB_URL = process.env.DATABASE_URL ?? process.env.POSTGRES_URL;
const json = (body: unknown, status = 200, headers: Record<string, string> = {}) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json', ...headers } });

function db(): Db | undefined {
  if (!DB_URL) return undefined;
  const sql = neon(DB_URL);
  return { query: (text, params) => sql.query(text, params) as Promise<Record<string, unknown>[]> };
}

export async function POST(request: Request): Promise<Response> {
  const conn = db();
  if (!conn) return json({ error: 'stats are not set up' }, 503);
  if (Number(request.headers.get('content-length') ?? 0) > 32_000) return json({ error: 'too large' }, 413);
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return json({ error: 'invalid json' }, 400);
  }
  const checked = validate(body);
  if (typeof checked === 'string') return json({ error: checked }, 400);
  try {
    return json(await handle(conn, checked), 200, { 'cache-control': 'no-store' });
  } catch (e) {
    console.error('stats failed', e instanceof Error ? e.message : e);
    return json({ error: 'database error' }, 500);
  }
}

/** Public count, for the home page. */
export async function GET(): Promise<Response> {
  const conn = db();
  if (!conn) return json({ n: 0 }, 200, { 'cache-control': 'public, s-maxage=600' });
  try {
    await ensureSchema(conn);
    const [r] = await conn.query(`select count(*)::int as n from wallets`);
    return json({ n: Number(r.n) }, 200, { 'cache-control': 'public, s-maxage=600, stale-while-revalidate=3600' });
  } catch {
    return json({ n: 0 }, 200);
  }
}
