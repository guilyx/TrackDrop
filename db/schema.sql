-- Created automatically by api/stats.ts on first use. Kept here for reference.

create table if not exists wallets (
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
  );

create table if not exists settings (key text primary key, value text not null);

insert into settings (key, value)
     values ('hash_key', replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''))
     on conflict (key) do nothing;
