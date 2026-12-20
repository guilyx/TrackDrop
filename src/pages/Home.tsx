import AddressForm from '../components/AddressForm.tsx';
import { CHAINS } from '../lib/chains.ts';
import { AIRDROPS } from '../data/airdrops.ts';

function PreviewCard() {
  // Illustrative only: a still frame of what the replay looks like.
  const bars = [
    { name: 'Base', v: 431, c: 'var(--color-copper)' },
    { name: 'Arbitrum', v: 286, c: 'var(--color-verdigris)' },
    { name: 'Ethereum', v: 168, c: 'var(--color-plum)' },
    { name: 'zkSync Era', v: 152, c: 'var(--color-brass)' },
    { name: 'Optimism', v: 94, c: 'var(--color-slate)' },
  ];
  return (
    <div className="relative mx-auto w-full max-w-[340px] animate-rise [animation-delay:200ms]">
      <div className="absolute -inset-10 -z-10 rounded-full bg-copper/10 blur-3xl" aria-hidden="true" />
      <div className="grain relative aspect-[9/16] overflow-hidden rounded-[28px] border border-ink-600 bg-ink-900 p-6 shadow-2xl shadow-black/50">
        <div className="flex gap-1" aria-hidden="true">
          {Array.from({ length: 9 }, (_, i) => (
            <span key={i} className={`h-[3px] flex-1 rounded-full ${i < 3 ? 'bg-bone' : i === 3 ? 'bg-bone/50' : 'bg-bone/15'}`} />
          ))}
        </div>
        <p className="eyebrow mt-8">Your top chains</p>
        <p className="mt-3 font-display text-[34px] leading-[1.02]">
          Base took <em className="text-copper-bright">most</em> of your time.
        </p>
        <ol className="mt-8 space-y-4">
          {bars.map((b, i) => (
            <li key={b.name}>
              <div className="flex items-baseline justify-between text-[14px]">
                <span>
                  <span className="mr-3 font-mono text-fog">{i + 1}</span>
                  {b.name}
                </span>
                <span className="tabular font-mono text-[13px] text-mist">{b.v}</span>
              </div>
              <div className="mt-1.5 h-[6px] rounded-full bg-ink-800">
                <div
                  className="h-full origin-left animate-grow-x rounded-full"
                  style={{ width: `${(b.v / bars[0].v) * 100}%`, background: b.c, animationDelay: `${400 + i * 90}ms` }}
                />
              </div>
            </li>
          ))}
        </ol>
        <p className="absolute inset-x-6 bottom-6 font-mono text-[11px] text-fog">Sample wallet · card 4 of 14</p>
      </div>
    </div>
  );
}

const FEATURES = [
  {
    n: '01',
    title: 'The replay',
    body: 'A short run of cards, Wrapped-style. Your first transaction, the chains you lived on, what gas cost you, your busiest day, the drops you caught and the ones that got away. Ends with an image you can save.',
  },
  {
    n: '02',
    title: 'The ledger',
    body: 'Everything behind the cards in one page: every chain, every month, every year. How early you were on each network, counted in days from its first block.',
  },
  {
    n: '03',
    title: 'The airdrops',
    body: 'A check against past drops from UNI to Linea: claimed, qualified but unclaimed, close, or late. Plus what still looks farmable, and a calculator to tell you whether it is worth the gas.',
  },
];

export default function Home() {
  const chainNames = CHAINS.map((c) => c.name);
  return (
    <div className="mx-auto max-w-6xl px-5 sm:px-8">
      <section className="grid items-center gap-14 pt-10 pb-20 sm:pt-16 lg:grid-cols-[1.25fr_1fr] lg:gap-10">
        <div>
          <p className="eyebrow animate-fade">Onchain retrospective · {chainNames.length} chains · {AIRDROPS.length} airdrops</p>
          <h1 className="mt-6 animate-rise font-display text-[56px] leading-[0.95] tracking-[-0.01em] sm:text-[84px]">
            Your airdrop years,
            <br />
            <em className="text-copper-bright">played back.</em>
          </h1>
          <p className="mt-7 max-w-xl animate-rise text-[18px] leading-relaxed text-mist [animation-delay:80ms]">
            Paste a wallet, or a few. EVM, Solana, Cosmos and Starknet are all read and played back together: where it
            started, what it cost, which drops you caught and which ones you missed.
          </p>
          <div className="mt-9 max-w-xl animate-rise [animation-delay:140ms]">
            <AddressForm autoFocus />
            <p className="mt-1 pl-5 text-[14px] text-fog">
              No wallet handy?{' '}
              <a className="link text-mist" href="#/w/sample/play">
                Play a sample
              </a>
              . Nothing to connect or sign.
            </p>
          </div>
        </div>
        <PreviewCard />
      </section>

      <section className="border-t border-ink-700 pt-14">
        <div className="grid gap-10 md:grid-cols-3">
          {FEATURES.map((f) => (
            <div key={f.n}>
              <p className="font-mono text-[12px] text-copper">{f.n}</p>
              <h2 className="mt-3 font-display text-[32px] leading-tight">{f.title}</h2>
              <p className="mt-3 text-[15px] leading-relaxed text-mist">{f.body}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="mt-24 grid gap-10 border-t border-ink-700 pt-14 md:grid-cols-[1fr_1.4fr]">
        <h2 className="font-display text-[40px] leading-[1.05]">
          Why look back <em className="text-verdigris">now</em>
        </h2>
        <div className="space-y-4 text-[17px] leading-relaxed text-mist">
          <p>
            For a few years, airdrops paid for a lot of people's time onchain. You bridged to chains nobody used yet,
            kept wallets warm through the bear market, and learned what a Merkle proof was the night a claim page
            went live.
          </p>
          <p>
            Fewer drops land now, and the filters are stricter. Whatever comes next, the record is still onchain. This
            is a way to read it.
          </p>
        </div>
      </section>

      <section className="mt-24 border-t border-ink-700 pt-10">
        <p className="eyebrow">Chains read</p>
        <p className="mt-4 font-mono text-[13px] leading-7 text-fog">
          {chainNames.map((n, i) => (
            <span key={n}>
              <span className="text-mist">{n}</span>
              {i < chainNames.length - 1 && <span className="px-2 text-ink-600">/</span>}
            </span>
          ))}
        </p>
      </section>
    </div>
  );
}
