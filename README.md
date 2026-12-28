# TrackDrop

[![build](https://github.com/guilyx/TrackDrop/actions/workflows/build.yml/badge.svg)](https://github.com/guilyx/TrackDrop/actions/workflows/build.yml)
[![License: GPL v3](https://img.shields.io/badge/License-GPLv3-blue.svg)](https://www.gnu.org/licenses/gpl-3.0)

Your airdrop years, played back.

Paste a wallet address or ENS name, or several at once. TrackDrop reads EVM (19 chains plus Hyperliquid), Solana, Starknet and Cosmos wallets and plays them back as one history. It gives you three things:

- **The replay.** Full-screen cards in the style of Spotify Wrapped: first transaction, top chains, how early you were, gas spent, busiest day, habits, airdrops caught and missed. It ends with an image you can save and share.
- **The ledger.** The numbers behind the cards: a monthly heatmap, a year-by-year split by chain, a per-chain table and a few records.
- **Airdrops.** Around 60 past drops checked against every wallet in the profile (from UNI in 2020 to Rainbow in 2026: ARB, OP, ZK, ZRO on every claim chain, ENA, EIGEN, JUP, JTO, GRASS, STRK, HYPE, TIA and more), open deadlines, a researched list of what still looks farmable, and an estimator for whether farming something is worth the cost.

It's a static site with no backend and no wallet connection. Everything runs in the browser.

Try it without a wallet: open `#/w/sample/play` for a made-up sample.

## How it works

**Transactions.** Everything is read from free, public, CORS-enabled APIs:

| Family | Source | What you get |
|---|---|---|
| EVM | Blockscout, zkSync's explorer, Scrollscan, Routescan (Etherscan-style `txlist`) | Full history of sent transactions |
| EVM, key-only chains | Etherscan API v2 with your own free key | Linea, Blast, Taiko, Berachain, Monad |
| Hyperliquid | `api.hyperliquid.xyz` | Fills (latest 10,000) and ledger (deposits, transfers, drops) |
| Solana | Public mainnet RPC, or your own RPC URL | Full history; fees estimated from a sample |
| Starknet | Public RPC (`starknet-rpc.publicnode.com`) | Transaction count per month, rebuilt by sampling the account nonce through time |
| Celestia | Celenium | Full history |
| Other Cosmos chains | `rest.cosmos.directory` | Transaction count only (public nodes are pruned) |

Several wallets can be pasted together, comma-separated. A Cosmos address is re-encoded for every chain that shares its key type; an EVM address is also checked on Hyperliquid and on ethsecp256k1 Cosmos chains (e.g. DYM).

Keys and RPC URLs you add in settings stay in local storage and are only sent to the service they belong to.

**Gas in USD.** Each fee is priced at the gas token's average price for the month it was paid, using Binance's public market data. It is not priced at today's rate.

**How early.** "Arrived" counts the days between a chain's first block and the wallet's first transaction on it. The first-block date comes from the explorer, so no launch dates are hard-coded.

**Airdrop checks.** A claim is found in one of these ways, depending on how the drop was distributed:

- EVM: the token arriving from the drop's claim contract during the claim window (`tokentx`), whoever sent the claim transaction. Drops that mint on claim (ZK) count mints; ZRO's mints off Arbitrum also need the wallet's own call to that chain's claim contract, since bridging mints too.
- Solana merkle distributors (JUP, JTO, TNSR, ZEUS, CLOUD, DRIFT, WEN): the wallet's ClaimStatus account, which is current state, so no archive history is needed. Jupiter's proof API also tells "eligible, never claimed" apart from "not eligible".
- Other Solana drops (GRASS, PYTH, W and more): the token's first arrival in the wallet's token account, which needs a full-history RPC.
- STRK: a bundled index of every provisions claim (`public/data/strk`, 606k claims, about 4.4 MB in 7-byte records), searchable by Starknet recipient or by the Ethereum address that qualified. Claims were relayed and not indexed by address onchain, so no live query can find them.
- HYPE and PURR: the Hyperliquid ledger's genesis entries.
- Cosmos genesis drops (OSMO, JUNO, TIA, DYM, SAGA): whether the account already existed at genesis. NTRN: Neutron's airdrop contract.

If no claim is found, a simplified version of the published criteria is applied to activity before the snapshot: qualified but unclaimed, under the bar, arrived late, or not there. Each drop is marked strong or weak depending on how closely the check follows the real criteria.

These are approximations. Projects rarely publish every rule, and many filtered sybils after the fact.

**Gas report.** `#/gas/<wallet>` breaks the same fees down by month, chain and kind of call (from function names), shows the gas prices paid on Ethereum, the five most expensive transactions and the same fees at today's prices. Total gas sets a tier, from "Window Shopper" (under $25) to "Load-Bearing Wallet" ($40k+), and badges pick out patterns in the receipts.

**Rankings.** After a wallet is read, an anonymous summary (counts, gas, airdrop statuses) goes to `/api/stats`, a Vercel Function that stores one row per wallet in Neon Postgres, keyed by a keyed hash of the addresses. It answers with how the wallet compares with the others, once there are 100. Browsers can opt out of being stored in settings. Schema, setup and example queries: [`db/README.md`](db/README.md).

**Share links.** On trackdrop.xyz, Share on X and Copy link give `/r/<wallet>?…` links that carry the card's numbers. `api/r.ts` answers link crawlers with a page whose preview image is that wallet's card (1200×630, drawn with `@vercel/og`), and sends people on to the replay. The site itself routes on the URL hash, which crawlers never see, so plain replay links all preview the same.

**Caching.** Results are kept in local storage for an hour.

## Development

Needs Node 22.12 or newer.

```bash
npm install
```

```bash
npm run dev
```

Other scripts: `npm run lint`, `npm test`, `npm run build`, `npm run preview`.

See [CONTRIBUTING.md](CONTRIBUTING.md) and the [Code of Conduct](CODE_OF_CONDUCT.md) before opening a pull request. Changes are listed in [CHANGELOG.md](CHANGELOG.md).

## Layout

```
api/            stats.ts (anonymous rankings) and r.ts (share links with preview cards)
db/             stats schema and admin notes
src/
  lib/          chains, explorer fetching, prices, ENS, routing, session store
  analysis/     pure functions: journey stats, archetype, airdrop checks, gas report, estimator (+ tests)
  data/         past airdrops, farmable list, era captions, sample wallet
  story/        the replay: player, slides, share actions
  components/   charts, tables, layout
  pages/        home, wallet, gas, airdrops, about
```

## Keeping the data current

- **Past airdrops:** `src/data/airdrops.ts`. Each entry has the snapshot date, claim window, token address, claim contracts, how to detect the claim, an eligibility rule and a source. Addresses were checked onchain when added.
- **STRK index:** rebuilt from Starknet's `ClaimServed` events; see the comment in `src/lib/claims.ts` for the format.
- **Farmable list:** `src/data/farm.ts`. Bump `REVIEWED` when you update it, and give every entry a source. The list goes stale quickly, so pull requests are welcome.
- **Chains:** `src/lib/chains.ts`. Add a chain with its explorer API; any Etherscan-compatible endpoint works.

## Design notes

The palette is oxidised copper: fresh copper and its verdigris patina on a blue-black ink. It's the same metal at two ages, which suits a site about looking back. Brass, slate and plum fill out the chart colours. The chart colours were checked for colour-blind separation and for contrast against the dark surface.

Type is Instrument Serif for headlines, Geist for text and numbers, and Geist Mono for labels and addresses. All fonts are self-hosted.

## Disclaimer

Estimates only, not financial advice. Eligibility checks are approximations of published criteria, and the farmable list is a snapshot of public information on the date shown.

## License

[GPL-3.0](LICENSE).
