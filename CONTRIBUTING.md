# Contributing to TrackDrop

Thanks for helping. Small, focused pull requests are easiest to review.

## Setup

```bash
npm install
npm run dev
```

Before you open a pull request, run what CI runs:

```bash
npm run lint
npm test
npm run build
```

`npm run format` applies Prettier to `src/`.

## What helps most

- **Airdrop data** (`src/data/airdrops.ts`): give every entry a source, and check addresses onchain before adding them.
- **Farmable list** (`src/data/farm.ts`): bump `REVIEWED` when you update it, and give every entry a source.
- **Chains** (`src/lib/chains.ts`): any Etherscan-compatible endpoint works. To request one instead, open an issue titled `[Feature] New Chain: <name>`.
- **Bugs:** include the wallet type (EVM, Solana, Starknet, Cosmos), the chain and what you expected to see. Don't post seed phrases or private keys anywhere; TrackDrop never needs them.

## Pull requests

- Branch from `master` and keep one change per pull request.
- Add or update tests in the same pull request when behaviour changes.
- Add a line under "Unreleased" in [CHANGELOG.md](CHANGELOG.md) for anything a user would notice.

By contributing you agree that your work is licensed under the project's [GPL-3.0](LICENSE) license, and to follow the [Code of Conduct](CODE_OF_CONDUCT.md).
