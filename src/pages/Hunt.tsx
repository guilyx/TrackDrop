import { useState } from 'react';
import { useNow } from '../lib/useNow.ts';
import AddressForm from '../components/AddressForm.tsx';
import AirdropTable from '../components/AirdropTable.tsx';
import Estimator from '../components/Estimator.tsx';
import { useSession, type Session } from '../lib/session.ts';
import { CHAIN_BY_ID } from '../lib/chains.ts';
import { CAPITAL_DEFAULT, CLOSED, DEADLINES, DEFAULT_ODDS, FARM, REVIEWED, STATUS_LABEL, type FarmTarget } from '../data/farm.ts';
import { dateS, duration, int, shortAddr } from '../lib/format.ts';
import type { EstimatorInput } from '../analysis/estimator.ts';

const DAY = 86400;
const FALLBACK_COST: Record<number, number> = { 1: 1.2, 137: 0.01 };

export default function Hunt({ input }: { input?: string }) {
  return input ? <WithWallet input={input} /> : <HuntBody />;
}

function WithWallet({ input }: { input: string }) {
  const session = useSession(input);
  return <HuntBody session={session} />;
}

interface Standing {
  txs: number;
  recent: number;
  months: number;
  lastTs?: number;
  avgCost?: number;
  readable: boolean;
}

function standingFor(t: FarmTarget, s: Session | undefined, now: number): Standing | null {
  if (!s?.data || !t.chainIds.length) return null;
  let txs = 0;
  let recent = 0;
  let lastTs: number | undefined;
  let cost = 0;
  let costN = 0;
  const months = new Set<string>();
  let readable = false;
  for (const id of t.chainIds) {
    const h = s.data.chains.find((c) => c.chainId === id);
    if (!h || h.status !== 'done') continue;
    readable = true;
    const chain = CHAIN_BY_ID.get(id)!;
    for (const tx of h.txs) {
      txs++;
      months.add(new Date(tx.ts * 1000).toISOString().slice(0, 7));
      if (now - tx.ts < 90 * DAY) recent++;
      lastTs = Math.max(lastTs ?? 0, tx.ts);
      if (s.gas && now - tx.ts < 365 * DAY) {
        cost += tx.fee * s.gas.at(chain.gas, tx.ts);
        costN++;
      }
    }
  }
  return { txs, recent, months: months.size, lastTs, avgCost: costN ? cost / costN : undefined, readable };
}

function StandingLine({ st, now }: { st: Standing | null; now: number }) {
  if (!st) return null;
  if (!st.readable) return <p className="font-mono text-[12px] text-fog">Your standing: can't read this chain</p>;
  if (!st.txs) return <p className="font-mono text-[12px] text-fog">Your standing: not started</p>;
  const ago = st.lastTs ? (now - st.lastTs) / DAY : 0;
  return (
    <p className="font-mono text-[12px] text-mist">
      Your standing: {int(st.txs)} tx over {st.months} month{st.months === 1 ? '' : 's'} ·{' '}
      {st.recent ? <span className="text-verdigris">{st.recent} in the last 90 days</span> : <span className="text-brass">quiet for {duration(ago)}</span>}
    </p>
  );
}

function HuntBody({ session }: { session?: Session }) {
  const [targetId, setTargetId] = useState<string>(FARM[0].id);
  const [showAbsent, setShowAbsent] = useState(false);
  const target = FARM.find((f) => f.id === targetId)!;
  const loading = session && session.phase !== 'ready' && session.phase !== 'error';

  const now = useNow();
  const claimedValues = (session?.airdrops ?? []).filter((r) => r.status === 'claimed' && r.claimUsd).map((r) => r.claimUsd!);
  const payoutHints = [
    { label: 'Small', value: 150 },
    { label: 'Typical', value: 600 },
    { label: 'Large', value: 2500 },
  ];
  if (claimedValues.length) {
    const sorted = [...claimedValues].sort((a, b) => a - b);
    payoutHints.push({ label: 'Your median claim', value: sorted[Math.floor(sorted.length / 2)] });
  }

  const st = standingFor(target, session, now);
  const preset: Partial<EstimatorInput> = {
    oddsPct: DEFAULT_ODDS[target.status],
    capital: CAPITAL_DEFAULT[target.capital],
    costPerTx: Number((st?.avgCost ?? FALLBACK_COST[target.chainIds[0]] ?? 0.03).toFixed(3)),
  };

  const who = session ? session.ens ?? (session.address ? shortAddr(session.address) : session.input) : null;

  return (
    <div className="mx-auto max-w-6xl px-5 sm:px-8">
      <header className="pt-8">
        <p className="eyebrow">Airdrops{who ? ` · ${who}` : ''}</p>
        <h1 className="mt-4 max-w-3xl font-display text-[52px] leading-[0.98] sm:text-[72px]">
          Caught, missed, <em className="text-copper-bright">and still open.</em>
        </h1>
        {!session && (
          <div className="mt-8 max-w-xl">
            <p className="mb-4 text-[16px] text-mist">Check a wallet against past drops, and see your standing on the ones still running.</p>
            <AddressForm target="hunt" />
          </div>
        )}
      </header>

      {session && (
        <section className="mt-16">
          <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
            <div>
              <p className="eyebrow">Past drops</p>
              <h2 className="mt-3 font-display text-[40px] leading-none">How this wallet did</h2>
            </div>
            {session.phase === 'ready' && (
              <label className="flex cursor-pointer items-center gap-2 text-[14px] text-mist">
                <input type="checkbox" className="accent-copper" checked={showAbsent} onChange={(e) => setShowAbsent(e.target.checked)} />
                Include drops you weren't around for
              </label>
            )}
          </div>
          {session.phase === 'error' && <p className="text-oxblood">{session.error}</p>}
          {loading && <p className="text-[15px] text-mist">Reading the wallet… this can take a minute for busy wallets.</p>}
          {session.airdrops && <AirdropTable results={session.airdrops} showAbsent={showAbsent} />}
          <p className="mt-4 max-w-3xl text-[13px] leading-relaxed text-fog">
            “Claimed” means we found the token arriving from the claim. “Qualified, unclaimed” means the wallet's activity before the snapshot fits the
            published criteria but no claim turned up: maybe claimed to another address, maybe filtered as a sybil, maybe left on the table.
          </p>
        </section>
      )}

      <section className="mt-20">
        <p className="eyebrow">Deadlines</p>
        <h2 className="mt-3 font-display text-[40px] leading-none">Don't miss these</h2>
        <div className="mt-6 divide-y divide-ink-800 border-y border-ink-800">
          {DEADLINES.filter((d) => Date.parse(`${d.date}T23:59:59Z`) / 1000 > now).map((d) => {
            const days = Math.round((Date.parse(`${d.date}T00:00:00Z`) / 1000 - Math.floor(now / DAY) * DAY) / DAY);
            return (
              <div key={d.name} className="grid gap-1 py-3.5 sm:grid-cols-[200px_1fr_auto] sm:items-baseline sm:gap-6">
                <span className="text-[16px]">{d.name}</span>
                <span className="text-[15px] text-mist">{d.what}</span>
                <span className={`font-mono text-[13px] ${days <= 7 ? 'text-copper-bright' : 'text-mist'}`}>
                  {dateS(Date.parse(d.date) / 1000)} · {days <= 0 ? 'today' : days === 1 ? 'tomorrow' : `in ${days} days`}
                </span>
              </div>
            );
          })}
        </div>
      </section>

      <section className="mt-20">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="eyebrow">No token yet</p>
            <h2 className="mt-3 font-display text-[40px] leading-none">Still farmable</h2>
          </div>
          <p className="max-w-sm text-[13px] leading-relaxed text-fog">
            Researched {dateS(Date.parse(REVIEWED) / 1000)}. This changes weekly; check the project's own site before you spend anything.
          </p>
        </div>
        <div className="mt-8 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {FARM.map((t) => (
            <FarmCard key={t.id} t={t} session={session} now={now} selected={t.id === targetId} onEstimate={() => {
              setTargetId(t.id);
              document.getElementById('estimator')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
            }} />
          ))}
        </div>
      </section>

      <section id="estimator" className="mt-20 scroll-mt-6">
        <p className="eyebrow">Estimator</p>
        <h2 className="mt-3 font-display text-[40px] leading-none">Is it worth the gas?</h2>
        <p className="mt-4 max-w-2xl text-[15px] leading-relaxed text-mist">
          Pick a project above or just move the sliders. Costs include the yield your capital could have earned elsewhere and what you expect to lose along
          the way.
          {st?.avgCost !== undefined && ` Cost per transaction is your own average on ${target.chainLabel} over the last year.`}
        </p>
        <div className="mt-6 flex flex-wrap gap-2">
          {FARM.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTargetId(t.id)}
              className={`rounded-full border px-3 py-1.5 text-[13px] transition-colors ${
                t.id === targetId ? 'border-copper bg-copper/10 text-bone' : 'border-ink-700 text-mist hover:border-ink-600 hover:text-bone'
              }`}
            >
              {t.name}
            </button>
          ))}
        </div>
        <div className="mt-6">
          <Estimator key={`${targetId}-${preset.costPerTx}`} preset={preset} title={target.name} payoutHints={payoutHints} />
        </div>
      </section>

      <section className="mt-20">
        <p className="eyebrow">Closed or ruled out</p>
        <h2 className="mt-3 font-display text-[40px] leading-none">Stop farming these</h2>
        <div className="mt-6 divide-y divide-ink-800 border-y border-ink-800">
          {CLOSED.map((c) => (
            <div key={c.name} className="grid gap-1 py-3.5 sm:grid-cols-[200px_1fr] sm:gap-6">
              <span className="text-[16px]">{c.name}</span>
              <span className="text-[15px] text-mist">{c.note}</span>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}

function FarmCard({ t, session, now, selected, onEstimate }: { t: FarmTarget; session?: Session; now: number; selected: boolean; onEstimate: () => void }) {
  const st = standingFor(t, session, now);
  const statusColor = t.status === 'confirmed' ? 'var(--color-verdigris)' : t.status === 'points' ? 'var(--color-brass)' : 'var(--color-mist)';
  return (
    <article className={`card flex flex-col p-5 transition-colors ${selected ? 'border-copper/70' : ''}`}>
      <div className="flex items-start justify-between gap-3">
        <div>
          <h3 className="text-[19px] font-medium">{t.name}</h3>
          <p className="mt-0.5 text-[13px] text-fog">
            {t.category} · {t.chainLabel}
          </p>
        </div>
        <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-ink-700 px-2.5 py-1 text-[12px]">
          <span className="size-1.5 rounded-full" style={{ background: statusColor }} />
          {STATUS_LABEL[t.status]}
        </span>
      </div>
      <p className="mt-4 text-[14px] leading-relaxed text-bone/90">{t.what}</p>
      <p className="mt-3 text-[13px] leading-relaxed text-mist">
        <span className="text-fog">Risk: </span>
        {t.risk}
      </p>
      {t.deadline && (
        <p className="mt-3 font-mono text-[12px] text-copper-bright">
          {t.deadline.what} by {dateS(Date.parse(t.deadline.date) / 1000)}
        </p>
      )}
      <div className="mt-4 space-y-1">
        <p className="font-mono text-[12px] text-fog">
          Capital: {t.capital === 'low' ? 'under $100' : t.capital === 'mid' ? '$100–2k' : 'over $2k'} · confidence {t.confidence}
        </p>
        <StandingLine st={st} now={now} />
      </div>
      <div className="mt-auto flex items-center gap-4 pt-5">
        <button type="button" onClick={onEstimate} className="text-[14px] text-copper-bright hover:text-copper">
          Estimate →
        </button>
        <a href={t.url} target="_blank" rel="noreferrer" className="link text-[13px] text-mist">
          Site
        </a>
        <a href={t.sources[0].url} target="_blank" rel="noreferrer" className="link text-[13px] text-mist">
          Source
        </a>
      </div>
    </article>
  );
}

