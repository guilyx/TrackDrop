import { CHAINS } from '../lib/chains.ts';

const Q = ({ q, children }: { q: string; children: React.ReactNode }) => (
  <div className="grid gap-3 border-t border-ink-700 py-8 md:grid-cols-[280px_1fr] md:gap-10">
    <h2 className="font-display text-[28px] leading-tight">{q}</h2>
    <div className="space-y-3 text-[16px] leading-relaxed text-mist">{children}</div>
  </div>
);

export default function About() {
  const free = CHAINS.filter((c) => !c.keyOnly).map((c) => c.name);
  const keyed = CHAINS.filter((c) => c.keyOnly).map((c) => c.name);
  return (
    <div className="mx-auto max-w-5xl px-5 sm:px-8">
      <p className="eyebrow pt-8">How it works</p>
      <h1 className="mt-4 max-w-3xl font-display text-[52px] leading-[0.98] sm:text-[72px]">
        No backend, <em className="text-verdigris">no wallet connect.</em>
      </h1>
      <div className="mt-14">
        <Q q="Where the data comes from">
          <p>
            Your browser asks public block explorers and RPC nodes directly. EVM chains use the Etherscan-style API most explorers share; no key needed for{' '}
            {free.join(', ')}. {keyed.join(', ')} are only reachable through Etherscan's API: add a free key in settings to include them. It stays in your
            browser.
          </p>
          <p>
            Solana comes from a public RPC node; fees there are estimated from a sample of your transactions. Celestia has a free indexer (Celenium) with
            full history. Other Cosmos chains only expose an account's transaction count, so they appear as counts. Starknet has no free indexer either:
            TrackDrop samples your account's nonce through time to rebuild roughly when you were active. Hyperliquid trades come from its public API and
            use your EVM address.
          </p>
          <p>Fees are priced in USD at the monthly average price of the gas token when you paid them (Binance market data), not at today's price.</p>
        </Q>
        <Q q="What counts as your activity">
          <p>
            On EVM chains, transactions the wallet sent; incoming transfers, airdropped spam and internal calls don't count. On Solana, every transaction the
            wallet signed or appeared in. On Hyperliquid, every fill. Very large wallets are capped at 20,000 transactions per chain.
          </p>
          <p>Hours and days use your local time zone.</p>
        </Q>
        <Q q="Several wallets">
          <p>
            Paste addresses separated by commas and they're read as one profile. Cosmos addresses are converted to every Cosmos chain that shares the same
            key type. Each airdrop is checked on every wallet that could have received it, and the best result is shown.
          </p>
        </Q>
        <Q q="How airdrop checks work">
          <p>
            For each past drop, TrackDrop looks for the token arriving in your wallet during the claim window. If it finds one, it's marked claimed, with its
            value that day and today.
          </p>
          <p>
            If not, it compares your activity before the snapshot with a simplified version of the published criteria. Projects rarely publish everything,
            and many filtered sybils after the fact, so treat “qualified” as “plausibly qualified”.
          </p>
        </Q>
        <Q q="How “early” is measured">
          <p>
            Days between a chain's first block and your first transaction on it, read from the explorer. Some chains ran privately for a few weeks
            before opening to the public, so day 30 can still mean day one for everyone else.
          </p>
        </Q>
        <Q q="The farmable list">
          <p>
            Hand-researched from project announcements and trackers, with sources on every card and a review date. It goes stale. If something is wrong,
            open an issue or a pull request on GitHub.
          </p>
        </Q>
        <Q q="Privacy">
          <p>
            The crawl runs in your browser and results are cached in its local storage for an hour, so a refresh doesn't hit the explorers again.
          </p>
          <p>
            Once a wallet is read, a summary goes to TrackDrop's own server to compare it with the others: transaction, chain and active-day
            counts, first month, gas spent, gas tier, archetype, and each airdrop's status and claimed value. The address is sent only to be turned
            into a keyed one-way hash, which becomes the row's id; the address itself is never stored. You can stop your wallets being kept in
            Settings (they are then compared without being saved). Rankings appear once 100 wallets are in.
          </p>
          <p>
            The site shows ads through Google AdSense and counts page views with Google Analytics and Vercel Analytics. Analytics page views are sent
            with the page type only, not the wallet in the URL. AdSense ad requests do include the full page address, wallet included.
          </p>
        </Q>
      </div>
    </div>
  );
}
