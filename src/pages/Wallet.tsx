import { useCallback, useState } from 'react';
import ShareOnX from '../components/ShareOnX.tsx';
import { useSession, refreshSession, type Session } from '../lib/session.ts';
import { getChain, type ChainId } from '../lib/chains.ts';
import { FAMILY_LABEL } from '../lib/addresses.ts';
import { go } from '../lib/router.ts';
import { date, duration, int, shortAddr, usd } from '../lib/format.ts';
import Layout from '../components/Layout.tsx';
import CrawlProgress from '../components/CrawlProgress.tsx';
import Story from '../story/Story.tsx';
import { EraList, MonthHeatmap, YearStack } from '../components/Charts.tsx';
import ChainTable from '../components/ChainTable.tsx';
import AirdropTable from '../components/AirdropTable.tsx';
import Rings from '../components/Rings.tsx';
import type { Journey } from '../analysis/journey.ts';

export default function Wallet({ input, autoplay }: { input: string; autoplay: boolean }) {
  const [version, setVersion] = useState(0);
  const session = useSession(input);
  const [playing, setPlaying] = useState(autoplay);
  const close = useCallback(() => {
    setPlaying(false);
    if (autoplay) go({ name: 'wallet', input, story: false }, true);
  }, [autoplay, input]);

  const ready = session.phase === 'ready';

  return (
    <Layout>
      {session.phase === 'error' ? (
        <ErrorState session={session} onRetry={() => {
          refreshSession(input);
          setVersion(version + 1);
        }} />
      ) : !ready ? (
        <CrawlProgress session={session} />
      ) : !session.journey ? (
        <Empty session={session} />
      ) : (
        <Ledger session={session} j={session.journey} onPlay={() => setPlaying(true)} onRefresh={() => {
          refreshSession(input);
          setVersion(version + 1);
        }} />
      )}
      {ready && playing && session.journey && <Story session={session} onClose={close} />}
    </Layout>
  );
}

function ErrorState({ session, onRetry }: { session: Session; onRetry: () => void }) {
  return (
    <div className="mx-auto max-w-2xl px-5 pt-16 sm:px-8">
      <p className="eyebrow text-oxblood">Something went wrong</p>
      <h1 className="mt-4 font-display text-[48px] leading-tight">Couldn't read that wallet.</h1>
      <p className="mt-4 text-[16px] text-mist">{session.error}</p>
      <div className="mt-8 flex gap-3">
        <button className="btn btn-primary" onClick={onRetry}>
          Try again
        </button>
        <a className="btn btn-ghost" href="#/">
          Another wallet
        </a>
      </div>
    </div>
  );
}

function Empty({ session }: { session: Session }) {
  const unreadable = Object.values(session.events).filter((e) => e.status === 'error' || e.status === 'skipped');
  return (
    <div className="mx-auto max-w-2xl px-5 pt-16 sm:px-8">
      <p className="eyebrow">{shortAddr(session.address ?? '')}</p>
      <h1 className="mt-4 font-display text-[48px] leading-tight">A clean slate.</h1>
      <p className="mt-4 text-[16px] leading-relaxed text-mist">
        This wallet hasn't sent a transaction on any chain we could read.
        {unreadable.length > 0 && ` ${unreadable.length} chains were unavailable or need an Etherscan key (top right).`}
      </p>
      <div className="mt-8 flex flex-wrap gap-3">
        <a className="btn btn-primary" href={`#/hunt/${encodeURIComponent(session.input)}`}>
          See what's still farmable
        </a>
        <a className="btn btn-ghost" href="#/">
          Another wallet
        </a>
      </div>
    </div>
  );
}

function Stat({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return (
    <div className="border-t border-ink-700 pt-4">
      <p className="eyebrow">{label}</p>
      <p className="mt-3 text-[34px] font-semibold leading-none tracking-[-0.03em] sm:text-[40px]">{value}</p>
      {sub && <p className="mt-2 font-mono text-[12px] text-fog">{sub}</p>}
    </div>
  );
}

function Section({ eyebrow, title, children, aside }: { eyebrow: string; title: string; children: React.ReactNode; aside?: React.ReactNode }) {
  return (
    <section className="mt-20">
      <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="eyebrow">{eyebrow}</p>
          <h2 className="mt-3 font-display text-[38px] leading-none sm:text-[44px]">{title}</h2>
        </div>
        {aside}
      </div>
      {children}
    </section>
  );
}

function Ledger({ session, j, onPlay, onRefresh }: { session: Session; j: Journey; onPlay: () => void; onRefresh: () => void }) {
  const results = session.airdrops ?? [];
  const caught = results.filter((r) => r.status === 'claimed');
  const unread = Object.values(session.events).filter((e) => e.status === 'error' || e.status === 'skipped');
  const input = session.sample ? 'sample' : session.input;
  const addrs = session.addresses ?? [];
  const addressFor = (chainId: ChainId) =>
    session.data?.chains.find((c) => String(c.chainId) === String(chainId) && c.address && (c.txs.length || c.aggregate))?.address ?? j.address;
  const y0 = j.years[0].year;
  const y1 = j.years[j.years.length - 1].year;

  return (
    <div className="mx-auto max-w-6xl px-5 sm:px-8">
      <header className="grid gap-10 pt-8 md:grid-cols-[1fr_auto] md:items-center">
        <div>
          <p className="eyebrow">
            {session.sample ? 'Sample wallet · made-up data' : 'Ledger'} · {y0 === y1 ? y0 : `${y0}–${y1}`}
          </p>
          <h1 className="mt-4 break-all font-display text-[48px] leading-[1] sm:text-[68px]">
            {addrs.length > 1 ? (
              `${addrs.length} wallets`
            ) : (
              session.ens ?? <span className="font-mono text-[0.6em] tracking-tight">{shortAddr(j.address)}</span>
            )}
          </h1>
          {addrs.length > 1 && (
            <p className="mt-3 flex flex-wrap gap-2">
              {addrs.map((a) => (
                <span key={a.address} className="rounded-full border border-ink-700 px-2.5 py-1 font-mono text-[12px] text-mist">
                  <span className="text-fog">{FAMILY_LABEL[a.family]}</span> {a.label ?? shortAddr(a.address)}
                </span>
              ))}
            </p>
          )}
          <p className="mt-4 max-w-xl text-[17px] leading-relaxed text-mist">
            <span className="text-bone">{j.archetype.title}.</span> {j.archetype.line}
          </p>
          <div className="mt-7 flex flex-wrap gap-3">
            <button className="btn btn-primary" onClick={onPlay}>
              <svg width="14" height="14" viewBox="0 0 24 24" aria-hidden="true">
                <path d="M7 4v16l13-8z" fill="currentColor" />
              </svg>
              Replay
            </button>
            <ShareOnX session={session} journey={j} />
            <a className="btn btn-ghost" href={`#/hunt/${encodeURIComponent(input)}`}>
              Airdrops for this wallet
            </a>
            {!session.sample && (
              <button className="btn btn-ghost" onClick={onRefresh} title="Read the explorers again">
                Refresh
              </button>
            )}
          </div>
        </div>
        <div className="hidden justify-self-center md:block">
          <Rings years={j.years} size={250} animate={false} />
        </div>
      </header>

      <div className="mt-14 grid grid-cols-2 gap-x-6 gap-y-8 lg:grid-cols-5">
        <Stat label="Transactions" value={int(j.totalTxs)} sub={`${int(j.failedTxs)} reverted`} />
        <Stat label="Chains" value={int(j.chains.length)} sub={`most on ${getChain(j.chains[0].chainId)?.name}`} />
        <Stat label="Active days" value={int(j.activeDays)} sub={`over ${duration(j.spanDays)}`} />
        <Stat label="Spent on fees" value={usd(j.gasUsd, { compact: true })} sub={j.priciest ? `max ${usd(j.priciest.usd)} in one tx` : 'no fee data'} />
        <Stat label="Drops caught" value={int(caught.length)} sub={caught.length ? tickerList(caught.map((c) => c.def.ticker)) : 'none found'} />
      </div>

      {unread.length > 0 && (
        <p className="mt-8 rounded-xl border border-ink-700 bg-ink-900/60 px-4 py-3 text-[14px] text-mist">
          Not included: {unread.map((e) => getChain(e.chainId)?.name).join(', ')}.{' '}
          {unread.some((e) => e.status === 'skipped') ? 'Add a free Etherscan key in settings to read the rest.' : 'Their explorers did not respond; try Refresh later.'}
        </p>
      )}

      <Section eyebrow="Every month" title="When you were active">
        <div className="card p-5 sm:p-7">
          <MonthHeatmap j={j} />
        </div>
      </Section>

      <Section eyebrow="Every year" title="Where it happened">
        <div className="grid items-start gap-6 lg:grid-cols-[1.5fr_1fr]">
          <div className="card p-5 sm:p-7">
            <YearStack j={j} />
          </div>
          <div className="card p-5 sm:p-7">
            <p className="eyebrow mb-3">For context</p>
            <EraList j={j} />
          </div>
        </div>
      </Section>

      <Section eyebrow="Every chain" title="The ledger" aside={<p className="max-w-xs text-[13px] text-fog">“Arrived” counts days from the chain's first block to your first transaction on it.</p>}>
        <ChainTable j={j} addressFor={addressFor} />
      </Section>

      <Section
        eyebrow="Airdrops"
        title="Caught and missed"
        aside={
          <a className="link text-[14px] text-mist" href={`#/hunt/${encodeURIComponent(input)}`}>
            What's still farmable →
          </a>
        }
      >
        <AirdropTable results={results} />
      </Section>

      <Section eyebrow="Firsts" title="A few more numbers">
        <dl className="grid gap-x-10 sm:grid-cols-2">
          {[
            ['First activity', `${date(j.first.ts)} on ${getChain(j.first.chainId)?.name}`],
            ['Latest activity', `${date(j.last.ts)} on ${getChain(j.last.chainId)?.name}`],
            ['Busiest day', j.busiestDay ? `${int(j.busiestDay.count)} transactions` : '—'],
            ['Longest streak', `${int(j.longestStreak.days)} days`],
            ['Longest silence', `${int(j.longestGap.days)} days`],
            ['Contracts touched', int(j.uniqueContracts)],
            ['Contracts deployed', int(j.deployments)],
            ['Reverted transactions', `${int(j.failedTxs)} (${usd(j.failedGasUsd, { cents: true })} in gas)`],
          ].map(([k, v]) => (
            <div key={k} className="flex items-baseline justify-between gap-4 border-b border-ink-800 py-3.5">
              <dt className="text-[15px] text-mist">{k}</dt>
              <dd className="text-right text-[15px]">{v}</dd>
            </div>
          ))}
        </dl>
      </Section>
    </div>
  );
}

/** "OP ×3 · DYM": repeated rounds of one token collapse into a count. */
function tickerList(tickers: string[]): string {
  const counts = new Map<string, number>();
  for (const t of tickers) counts.set(t, (counts.get(t) ?? 0) + 1);
  return [...counts].map(([t, n]) => (n > 1 ? `${t} ×${n}` : t)).join(' · ');
}
