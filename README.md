# TrackDrop

[![build](https://github.com/guilyx/TrackDrop/actions/workflows/build.yml/badge.svg)](https://github.com/guilyx/TrackDrop/actions/workflows/build.yml)
[![License: GPL v3](https://img.shields.io/badge/License-GPLv3-blue.svg)](https://www.gnu.org/licenses/gpl-3.0)

Your airdrop years, played back.

Paste a wallet address or ENS name. TrackDrop reads the wallet's history across 19 EVM chains and gives you three things:

- **The replay.** Full-screen cards in the style of Spotify Wrapped: first transaction, top chains, how early you were, gas spent, busiest day, habits, airdrops caught and missed. It ends with an image you can save and share.
- **The ledger.** The numbers behind the cards: a monthly heatmap, a year-by-year split by chain, a per-chain table and a few records.
- **Airdrops.** Past drops checked against the wallet, open deadlines, a researched list of what still looks farmable, and an estimator for whether farming something is worth the cost.

It's a static site with no backend and no wallet connection. Everything runs in the browser.

Try it without a wallet: open `#/w/sample/play` for a made-up sample.

## How it works

**Transactions.** The browser calls the Etherscan-style `txlist` endpoint on public explorers: Blockscout instances, zkSync's explorer API, Scrollscan and Routescan. None of them need a key. Linea, Blast, Taiko, Berachain and Monad are only reachable through Etherscan's API. To include them, paste a free Etherscan key in settings. The key stays in local storage and is only sent to `api.etherscan.io`.

Only transactions the wallet sent count toward the stats. Very large wallets are capped at 20,000 transactions per chain.

**Gas in USD.** Each fee is priced at the gas token's average price for the month it was paid, using Binance's public market data. It is not priced at today's rate.

**How early.** "Arrived at" is your first block on a chain divided by the chain's latest block. It shows how much of the chain's history existed before you showed up, without relying on launch dates.

**Airdrop checks.** For each past drop, TrackDrop looks for the token arriving in the wallet during the claim window (`tokentx` on the claim chain). If it finds the token, the drop is marked claimed and valued on the claim day and today. If not, a simplified version of the published criteria is applied to activity before the snapshot. That gives one of four results: qualified but unclaimed, under the bar, arrived late, or not there.

These are approximations. Projects rarely publish every rule, and many filtered sybils after the fact.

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

## Layout

```
src/
  lib/          chains, explorer fetching, prices, ENS, routing, session store
  analysis/     pure functions: journey stats, archetype, airdrop checks, estimator (+ tests)
  data/         past airdrops, farmable list, era captions, sample wallet
  story/        the replay: player, slides, share actions
  components/   charts, tables, layout
  pages/        home, wallet, airdrops, about
```

## Keeping the data current

- **Past airdrops:** `src/data/airdrops.ts`. Each entry has the snapshot date, claim window, token address, claim contract, eligibility rule and a source.
- **Farmable list:** `src/data/farm.ts`. Bump `REVIEWED` when you update it, and give every entry a source. The list goes stale quickly, so pull requests are welcome.
- **Chains:** `src/lib/chains.ts`. Add a chain with its explorer API; any Etherscan-compatible endpoint works.

## Design notes

The palette is oxidised copper: fresh copper and its verdigris patina on a blue-black ink. It's the same metal at two ages, which suits a site about looking back. Brass, slate and plum fill out the chart colours. The chart colours were checked for colour-blind separation and for contrast against the dark surface.

Type is Instrument Serif for headlines, Geist for text and numbers, and Geist Mono for labels and addresses. All fonts are self-hosted.

## Disclaimer

Estimates only, not financial advice. Eligibility checks are approximations of published criteria, and the farmable list is a snapshot of public information on the date shown.

## License

[GPL-3.0](LICENSE).
