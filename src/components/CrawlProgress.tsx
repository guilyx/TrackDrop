import { useEffect, useState } from 'react';
import { CHAINS, type Chain } from '../lib/chains.ts';
import { eventKey, plan } from '../lib/crawl.ts';
import { skipAirdrops, type Session } from '../lib/session.ts';
import { int, shortAddr } from '../lib/format.ts';
import type { CrawlEvent } from '../lib/crawl.ts';

const PHASES: Record<Session['phase'], string> = {
  resolving: 'Resolving names',
  crawling: 'Reading explorers',
  pricing: 'Pricing fees by month',
  airdrops: 'Checking airdrop claims',
  ready: 'Done',
  error: 'Stopped',
};

const RANK: Record<string, number> = { loading: 0, queued: 1, error: 2, skipped: 3, done: 4 };

export default function CrawlProgress({ session }: { session: Session }) {
  const [t0] = useState(() => Date.now());
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(id);
  }, []);

  // One row per chain, combining every address read on it.
  const pairs = session.addresses ? plan(session.addresses) : CHAINS.filter((c) => c.family === 'evm').map((chain) => ({ chain, address: '' }));
  const rows = new Map<string, { chain: Chain; events: (CrawlEvent | undefined)[] }>();
  for (const p of pairs) {
    const key = String(p.chain.id);
    const row = rows.get(key) ?? { chain: p.chain, events: [] };
    row.events.push(session.events[eventKey(p.chain.id, p.address)]);
    rows.set(key, row);
  }
  const list = [...rows.values()].map(({ chain, events }) => {
    const statuses = events.map((e) => e?.status ?? 'queued');
    const status = statuses.sort((a, b) => RANK[a] - RANK[b])[0];
    const count = events.reduce((s, e) => s + (e?.count ?? 0), 0);
    return { chain, status, count, source: events.find((e) => e?.source)?.source };
  });
  const finished = list.filter((r) => ['done', 'error', 'skipped'].includes(r.status)).length;
  const total = list.reduce((s, r) => s + r.count, 0);
  const who =
    session.addresses && session.addresses.length > 1
      ? `${session.addresses.length} wallets`
      : session.ens ?? (session.address ? shortAddr(session.address) : session.input);

  return (
    <div className="mx-auto max-w-3xl px-5 pt-10 sm:px-8 sm:pt-16">
      <p className="eyebrow">{PHASES[session.phase]}</p>
      <h1 className="mt-4 font-display text-[44px] leading-[1.02] sm:text-[60px]">
        Reading <span className="font-mono text-[0.55em] tracking-normal text-copper-bright">{who}</span>
        <br />
        <em>across {list.length} chains.</em>
      </h1>
      <div className="mt-8 flex items-center gap-4">
        <div className="h-[3px] flex-1 overflow-hidden rounded-full bg-ink-800">
          <div className="h-full rounded-full bg-copper transition-[width] duration-500" style={{ width: `${(finished / Math.max(1, list.length)) * 100}%` }} />
        </div>
        <span className="tabular font-mono text-[13px] text-mist">
          {finished}/{list.length} · {int(total)} tx · {((now - t0) / 1000).toFixed(0)}s
        </span>
      </div>
      {session.phase === 'airdrops' && session.airdropProgress && (
        <div className="mt-6 flex flex-wrap items-center gap-4 rounded-xl border border-ink-700 bg-ink-900/60 px-4 py-3">
          <span className="text-[14px] text-mist">
            Checking airdrops{' '}
            <span className="tabular font-mono text-bone">
              {session.airdropProgress.done} / {session.airdropProgress.total}
            </span>
          </span>
          <button type="button" className="link ml-auto text-[14px] text-mist" onClick={() => skipAirdrops(session.input)}>
            Show results now
          </button>
        </div>
      )}
      <ul className="mt-8 grid gap-x-8 sm:grid-cols-2">
        {list.map(({ chain, status, count, source }) => (
          <li key={String(chain.id)} className="flex items-center gap-3 border-b border-ink-800 py-2.5 text-[14px]">
            <StatusDot status={status} />
            <span className={status === 'queued' ? 'text-fog' : 'text-bone'}>{chain.name}</span>
            <span className="ml-auto truncate pl-3 text-right font-mono text-[12px] text-fog">
              {status === 'loading' && (count ? `${int(count)} tx…` : source)}
              {status === 'done' && (count ? `${int(count)} tx` : 'no activity')}
              {status === 'skipped' && 'needs key'}
              {status === 'error' && <span className="text-oxblood">unavailable</span>}
            </span>
          </li>
        ))}
      </ul>
      <p className="mt-8 max-w-xl text-[14px] leading-relaxed text-fog">
        Public explorers are rate-limited, so big wallets take a minute. Everything happens in your browser; results are kept locally for an hour.
      </p>
    </div>
  );
}

function StatusDot({ status }: { status: string }) {
  if (status === 'loading') return <span className="size-2 animate-pulse rounded-full bg-copper" aria-label="loading" />;
  const color = status === 'done' ? 'bg-verdigris' : status === 'error' ? 'bg-oxblood' : status === 'skipped' ? 'bg-ink-600' : 'bg-ink-700';
  return <span className={`size-2 rounded-full ${color}`} aria-label={status} />;
}
