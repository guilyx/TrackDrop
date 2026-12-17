import { useEffect, useState } from 'react';
import { CHAINS } from '../lib/chains.ts';
import type { Session } from '../lib/session.ts';
import { int, shortAddr } from '../lib/format.ts';

const PHASES: Record<Session['phase'], string> = {
  resolving: 'Resolving name',
  crawling: 'Reading explorers',
  pricing: 'Pricing gas by month',
  airdrops: 'Checking airdrop claims',
  ready: 'Done',
  error: 'Stopped',
};

export default function CrawlProgress({ session }: { session: Session }) {
  const [t0] = useState(() => Date.now());
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(id);
  }, []);
  const events = session.events;
  const done = CHAINS.filter((c) => ['done', 'error', 'skipped'].includes(events[c.id]?.status ?? '')).length;
  const total = Object.values(events).reduce((s, e) => s + e.count, 0);

  return (
    <div className="mx-auto max-w-3xl px-5 pt-10 sm:px-8 sm:pt-16">
      <p className="eyebrow">{PHASES[session.phase]}</p>
      <h1 className="mt-4 font-display text-[44px] leading-[1.02] sm:text-[60px]">
        Reading <span className="font-mono text-[0.55em] tracking-normal text-copper-bright">{session.ens ?? (session.address ? shortAddr(session.address) : session.input)}</span>
        <br />
        <em>across {CHAINS.length} chains.</em>
      </h1>
      <div className="mt-8 flex items-center gap-4">
        <div className="h-[3px] flex-1 overflow-hidden rounded-full bg-ink-800">
          <div className="h-full rounded-full bg-copper transition-[width] duration-500" style={{ width: `${(done / CHAINS.length) * 100}%` }} />
        </div>
        <span className="tabular font-mono text-[13px] text-mist">
          {done}/{CHAINS.length} · {int(total)} tx · {((now - t0) / 1000).toFixed(0)}s
        </span>
      </div>
      <ul className="mt-8 grid gap-x-8 sm:grid-cols-2">
        {CHAINS.map((c) => {
          const e = events[c.id];
          const status = e?.status ?? 'queued';
          return (
            <li key={c.id} className="flex items-center gap-3 border-b border-ink-800 py-2.5 text-[14px]">
              <StatusDot status={status} />
              <span className={status === 'queued' ? 'text-fog' : 'text-bone'}>{c.name}</span>
              <span className="ml-auto truncate pl-3 text-right font-mono text-[12px] text-fog">
                {status === 'loading' && (e.count ? `${int(e.count)} tx…` : e.source)}
                {status === 'done' && (e.count ? `${int(e.count)} tx` : 'no activity')}
                {status === 'skipped' && 'needs key'}
                {status === 'error' && <span className="text-oxblood">unavailable</span>}
              </span>
            </li>
          );
        })}
      </ul>
      <p className="mt-8 max-w-xl text-[14px] leading-relaxed text-fog">
        Public explorers are rate-limited, so big wallets take a minute. Everything happens in your browser; results are kept locally for an hour.
      </p>
    </div>
  );
}

function StatusDot({ status }: { status: string }) {
  if (status === 'loading')
    return <span className="size-2 animate-pulse rounded-full bg-copper" aria-label="loading" />;
  const color = status === 'done' ? 'bg-verdigris' : status === 'error' ? 'bg-oxblood' : status === 'skipped' ? 'bg-ink-600' : 'bg-ink-700';
  return <span className={`size-2 rounded-full ${color}`} aria-label={status} />;
}
