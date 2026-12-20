# Stats database

TrackDrop keeps one anonymous row per wallet (or set of wallets read together) so it can show how a wallet compares with the others. The table is written by `api/stats.ts`, a Vercel Function, into a Neon Postgres database connected to the Vercel project. The function creates the tables itself on first use; `schema.sql` is the same thing for reference and for the admin panel ([guilyx/trackdrop-analytics](https://github.com/guilyx/trackdrop-analytics)).

## Setup

1. In the Vercel project: Storage → Create Database → Neon (free plan) → connect it to the TrackDrop project for all environments.
2. Vercel adds `DATABASE_URL` to the project. Redeploy.

Without `DATABASE_URL` the function answers 503 and the site works as before, minus the rankings.

## What is stored

| Column | Meaning |
|---|---|
| `id` | HMAC-SHA256 of the sorted addresses (EVM lower-cased), keyed with `settings.hash_key`. The addresses themselves are never stored. |
| `wallets` | How many addresses were read together |
| `families` | Address families: evm, solana, starknet, cosmos, hyperliquid |
| `chains`, `txs`, `active_days` | Counts from the replay |
| `first_month` | First transaction as `year * 12 + month` (month 0-based, UTC) |
| `gas_usd`, `gas_tier` | Gas priced when paid, and the tier name |
| `archetype` | Replay archetype title |
| `drops_claimed`, `claimed_usd` | Airdrops claimed and their value on claim day |
| `drops` | JSON: airdrop id → claimed / eligible / close / late / unknown / absent |
| `first_seen`, `last_seen`, `loads` | When the wallet was first and last read, and how many times |

`settings.hash_key` is generated inside the database on first run. Keep it there: changing it splits every wallet into a new row.

Browsers that turn off "Add wallets I read to the stats" in Settings are compared without being written.

## API

- `POST /api/stats` with `{ summary, store }` (see `src/lib/statsTypes.ts`). Returns `{ n }`, plus `ranks` and `drops` once `n` (other wallets) reaches 100. A rank is the share of other wallets below this one; for `earlier`, the share that started later.
- `GET /api/stats` returns `{ n }`, cached for 10 minutes.

## Useful queries

```sql
-- Wallets per gas tier
select gas_tier, count(*) from wallets group by 1 order by 2 desc;

-- Claim rate per airdrop, among wallets that could be checked
select d.key as drop, count(*) filter (where d.value #>> '{}' = 'claimed') as claimed, count(*) as checked
from wallets w, jsonb_each(w.drops) d
where d.value #>> '{}' <> 'unknown'
group by 1 order by claimed desc;

-- New wallets per day
select date_trunc('day', first_seen) as day, count(*) from wallets group by 1 order by 1;
```
