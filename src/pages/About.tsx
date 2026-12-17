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
            Your browser asks public block explorers for the wallet's transaction list on each chain, using the Etherscan-style API most explorers share. No
            key needed for {free.join(', ')}.
          </p>
          <p>{keyed.join(', ')} are only reachable through Etherscan's API. Add a free key in settings to include them; it stays in your browser.</p>
          <p>Gas is priced in USD at the monthly average price of the gas token when you paid it (Binance market data), not at today's price.</p>
        </Q>
        <Q q="What counts as your activity">
          <p>
            Transactions the wallet sent. Incoming transfers, airdropped spam and internal calls don't count toward totals. Very large wallets are capped at
            20,000 transactions per chain.
          </p>
          <p>Hours and days use your local time zone.</p>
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
            Nothing is stored on a server. Results are cached in your browser's local storage for an hour so a refresh doesn't hit the explorers again.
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
