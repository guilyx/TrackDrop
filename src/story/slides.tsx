import type { ReactNode } from 'react';
import type { Session } from '../lib/session.ts';
import type { Journey } from '../analysis/journey.ts';
import type { AirdropResult } from '../analysis/airdrops.ts';
import { chainName, getChain, txUrl } from '../lib/chains.ts';
import { FAMILY_LABEL } from '../lib/addresses.ts';
import { ERAS } from '../data/eras.ts';
import { seriesColor } from '../lib/palette.ts';
import { methodName } from '../analysis/methods.ts';
import { buildGasReport, type GasReport } from '../analysis/gas.ts';
import { useCountUp } from './useCountUp.ts';
import { useNow } from '../lib/useNow.ts';
import Rings from '../components/Rings.tsx';
import ShareActions from './ShareActions.tsx';
import {
  date,
  dateS,
  dayKey,
  duration,
  hourLabel,
  int,
  plural,
  shortAddr,
  tokenAmount,
  usd,
} from '../lib/format.ts';

export interface SlideDef {
  id: string;
  duration: number;
  glow: string;
  render: () => ReactNode;
}

const glow = {
  copper: 'radial-gradient(90% 55% at 50% 105%, rgb(219 134 80 / 0.30), transparent 72%)',
  copperTop: 'radial-gradient(90% 50% at 100% 0%, rgb(219 134 80 / 0.24), transparent 70%)',
  verdigris: 'radial-gradient(90% 55% at 0% 0%, rgb(80 175 155 / 0.24), transparent 72%)',
  verdigrisLow: 'radial-gradient(90% 55% at 50% 105%, rgb(80 175 155 / 0.24), transparent 72%)',
  plum: 'radial-gradient(90% 55% at 100% 100%, rgb(150 116 187 / 0.24), transparent 72%)',
  brass: 'radial-gradient(90% 55% at 0% 100%, rgb(219 185 112 / 0.20), transparent 72%)',
  slate: 'radial-gradient(90% 55% at 100% 0%, rgb(102 148 210 / 0.22), transparent 72%)',
  oxblood: 'radial-gradient(90% 55% at 50% 0%, rgb(199 76 65 / 0.20), transparent 72%)',
};


/* ---------- shared pieces ---------- */

function Eyebrow({ children }: { children: ReactNode }) {
  return <p className="eyebrow animate-fade">{children}</p>;
}

function Headline({ children, size = 'lg' }: { children: ReactNode; size?: 'lg' | 'md' }) {
  return (
    <h2
      className={`mt-4 animate-rise font-display leading-[1.0] tracking-[-0.005em] ${
        size === 'lg' ? 'text-[46px] sm:text-[54px] [@media(max-height:700px)]:text-[38px]' : 'text-[38px] sm:text-[44px] [@media(max-height:700px)]:text-[32px]'
      }`}
    >
      {children}
    </h2>
  );
}

function Body({ children, delay = 120 }: { children: ReactNode; delay?: number }) {
  return (
    <p className="mt-5 animate-rise text-[17px] leading-relaxed text-mist [@media(max-height:700px)]:mt-3 [@media(max-height:700px)]:text-[15px]" style={{ animationDelay: `${delay}ms` }}>
      {children}
    </p>
  );
}

function Big({ value, run = true, format = int, className = '' }: { value: number; run?: boolean; format?: (n: number) => string; className?: string }) {
  const v = useCountUp(value, run);
  return <span className={`font-sans font-semibold tracking-[-0.045em] ${className}`}>{format(v)}</span>;
}

function Row({ label, value, delay = 0 }: { label: ReactNode; value: ReactNode; delay?: number }) {
  return (
    <div className="flex animate-rise items-baseline justify-between gap-4 border-t border-bone/10 py-3.5 [@media(max-height:700px)]:py-2.5" style={{ animationDelay: `${delay}ms` }}>
      <span className="text-[15px] text-mist">{label}</span>
      <span className="text-right text-[16px] text-bone">{value}</span>
    </div>
  );
}

function Spacer() {
  return <div className="flex-1" />;
}

/* ---------- slides ---------- */

function Cover({ j, s }: { j: Journey; s: Session }) {
  const y0 = j.years[0].year;
  const y1 = j.years[j.years.length - 1].year;
  const years = Math.round(j.spanDays / 365.25);
  const span = years >= 1 ? `${NUMBER_WORDS[years] ?? years} year${years === 1 ? '' : 's'}` : `${Math.max(1, Math.round(j.spanDays / 30.4))} months`;
  return (
    <>
      <Eyebrow>
        TrackDrop · {y0 === y1 ? y0 : `${y0}–${y1}`}
      </Eyebrow>
      <div className="mt-6 flex flex-1 items-center justify-center">
        <Rings years={j.years} size={260} />
      </div>
      <Headline>
        {span} onchain.
        <br />
        <em className="text-copper-bright">Here’s how it went.</em>
      </Headline>
      <p className="mt-4 animate-fade font-mono text-[13px] text-fog [animation-delay:300ms]">
        {(s.addresses?.length ?? 0) > 1
          ? `${s.addresses!.length} wallets · ${[...new Set(s.addresses!.map((a) => FAMILY_LABEL[a.family]))].join(', ')}`
          : `${s.ens ? `${s.ens} · ` : ''}${shortAddr(j.address)}`}{' '}
        · one ring per calendar year
      </p>
    </>
  );
}

const NUMBER_WORDS: Record<number, string> = { 1: 'One', 2: 'Two', 3: 'Three', 4: 'Four', 5: 'Five', 6: 'Six', 7: 'Seven', 8: 'Eight', 9: 'Nine', 10: 'Ten', 11: 'Eleven', 12: 'Twelve' };

function Origin({ j, names }: { j: Journey; names: Record<string, string> }) {
  const tx = j.first.tx;
  const chain = getChain(j.first.chainId);
  const method = tx ? (chain?.family === 'evm' && !tx.to ? 'contract deployment' : methodName(tx.method, names)) : null;
  const now = useNow();
  const ago = (now - j.first.ts) / 86400;
  return (
    <>
      <Eyebrow>Where it started</Eyebrow>
      <Headline>
        It started on <em className="text-verdigris">{date(j.first.ts)}</em>.
      </Headline>
      <Body>
        Your first {tx ? 'transaction' : 'recorded activity'} was on {chainName(j.first.chainId)}
        {method ? (
          <>
            {' '}
            and called <span className="font-mono text-[15px] text-bone">{method}</span>
          </>
        ) : null}
        . That was {duration(ago)} ago.
      </Body>
      <Spacer />
      <div>
        <Row label="Chain" value={chainName(j.first.chainId)} delay={200} />
        {tx && tx.fee > 0 && chain?.gas !== 'NONE' && (
          <Row label="Fee paid" value={`${tx.fee.toPrecision(2)} ${chain?.gas === 'USD' ? 'USDC' : chain?.gas ?? ''}`} delay={260} />
        )}
        {tx && (
          <Row
            label="Transaction"
            value={
              <a data-interactive className="link font-mono text-[14px]" href={txUrl(j.first.chainId, tx.hash)} target="_blank" rel="noreferrer">
                {shortAddr(tx.hash)}
              </a>
            }
            delay={320}
          />
        )}
      </div>
    </>
  );
}

function Scale({ j }: { j: Journey }) {
  return (
    <>
      <Eyebrow>Since then</Eyebrow>
      <div className="mt-10">
        <Big value={j.totalTxs} className="block text-[96px] leading-[0.9] sm:text-[112px]" />
        <p className="mt-3 animate-fade font-display text-[30px] italic text-copper-bright">transactions sent</p>
      </div>
      <Spacer />
      <div>
        <Row label="Chains" value={int(j.chains.length)} delay={150} />
        <Row label="Days with at least one" value={int(j.activeDays)} delay={210} />
        <Row label="Different months" value={int(j.activeMonths)} delay={270} />
        <Row label="Contracts touched" value={int(j.uniqueContracts)} delay={330} />
      </div>
    </>
  );
}

function TopChains({ j }: { j: Journey }) {
  const top = j.chains.slice(0, 5);
  const share = top[0].txs / j.totalTxs;
  return (
    <>
      <Eyebrow>Where you spent your time</Eyebrow>
      <Headline size="md">
        {chainName(top[0].chainId)} took {share >= 0.5 ? <em className="text-copper-bright">most of it</em> : <em className="text-copper-bright">the biggest share</em>}.
      </Headline>
      <Body>
        {Math.round(share * 100)}% of everything you sent{j.chains.length > 1 ? `, across ${j.chains.length} chains in total` : ''}.
      </Body>
      <Spacer />
      <ol className="space-y-4">
        {top.map((c, i) => (
          <li key={c.chainId} className="animate-rise" style={{ animationDelay: `${150 + i * 80}ms` }}>
            <div className="flex items-baseline justify-between text-[16px]">
              <span>
                <span className="mr-3 font-mono text-[13px] text-fog">{i + 1}</span>
                {chainName(c.chainId)}
              </span>
              <span className="tabular font-mono text-[14px] text-mist">{int(c.txs)}</span>
            </div>
            <div className="mt-1.5 h-[6px] rounded-full bg-bone/10">
              <div
                className="h-full origin-left animate-grow-x rounded-full"
                style={{ width: `${(c.txs / top[0].txs) * 100}%`, background: seriesColor(i), animationDelay: `${300 + i * 90}ms` }}
              />
            </div>
            <p className="mt-1 font-mono text-[11px] text-fog">{c.firstTs ? `since ${dateS(c.firstTs)}` : 'count only'}</p>
          </li>
        ))}
      </ol>
    </>
  );
}

function Early({ j }: { j: Journey }) {
  const early = j.chains
    .filter((c) => c.chainId !== 1 && c.earlyPct !== undefined && c.earlyPct < 25)
    .sort((a, b) => a.chainAgeDays! - b.chainAgeDays!)
    .slice(0, 4);
  const best = early[0];
  const days = best.chainAgeDays!;
  return (
    <>
      <Eyebrow>How early</Eyebrow>
      <Headline size="md">
        You were on {chainName(best.chainId)} <em className="text-verdigris">early</em>.
      </Headline>
      <Body>
        {days === 0
          ? 'Your first transaction there landed the same day as its first block.'
          : `Your first transaction there came ${plural(days, 'day')} after its first block.`}
      </Body>
      <Spacer />
      <div>
        <p className="eyebrow mb-3">Where you arrived in each chain's life so far</p>
        {early.map((c, i) => (
          <div key={c.chainId} className="animate-rise border-t border-bone/10 py-3" style={{ animationDelay: `${150 + i * 80}ms` }}>
            <div className="flex items-baseline justify-between">
              <span className="text-[15px]">{chainName(c.chainId)}</span>
              <span className="font-mono text-[14px] text-mist">day {int(c.chainAgeDays!)}</span>
            </div>
            <div className="relative mt-2 h-[6px] rounded-full bg-bone/10">
              <div className="absolute inset-y-0 left-0 rounded-full bg-verdigris" style={{ width: `${Math.max(1.5, c.earlyPct!)}%` }} />
            </div>
          </div>
        ))}
      </div>
    </>
  );
}

function Years({ j }: { j: Journey }) {
  const peak = j.years.reduce((a, b) => (b.txs > a.txs ? b : a));
  const max = peak.txs;
  return (
    <>
      <Eyebrow>Year by year</Eyebrow>
      <Headline size="md">
        <em className="text-copper-bright">{peak.year}</em> was your year.
      </Headline>
      <Body>
        {int(peak.txs)} transactions. {ERAS[peak.year] ?? ''}
      </Body>
      <Spacer />
      <div className="flex h-[180px] items-end gap-2" role="img" aria-label="Transactions per year">
        {j.years.map((y, i) => (
          <div key={y.year} className="flex h-full flex-1 flex-col items-center justify-end gap-2">
            <span className="font-mono text-[11px] text-mist">{y.txs ? int(y.txs) : ''}</span>
            <div
              className="w-full max-w-[28px] origin-bottom animate-grow-y rounded-t-[4px]"
              style={{
                height: `${Math.max(y.txs ? 3 : 0, (y.txs / max) * 100)}%`,
                background: y.year === peak.year ? 'var(--color-copper)' : 'var(--color-ink-600)',
                animationDelay: `${200 + i * 70}ms`,
              }}
            />
          </div>
        ))}
      </div>
      <div className="mt-2 flex gap-2 border-t border-bone/15 pt-2">
        {j.years.map((y) => (
          <span key={y.year} className={`flex-1 text-center font-mono text-[11px] ${y.year === peak.year ? 'text-bone' : 'text-fog'}`}>
            {j.years.length > 7 ? `’${String(y.year).slice(2)}` : y.year}
          </span>
        ))}
      </div>
    </>
  );
}

function Gas({ j }: { j: Journey }) {
  return (
    <>
      <Eyebrow>The cost of admission</Eyebrow>
      <div className="mt-10">
        <Big value={j.gasUsd} format={(n) => usd(n)} className="block text-[84px] leading-[0.9] text-copper-bright sm:text-[96px]" />
        <p className="mt-3 animate-fade font-display text-[30px] italic">spent on gas.</p>
      </div>
      <Body delay={200}>Priced at the month you paid it, not at today's price.</Body>
      <Spacer />
      <div>
        {j.priciest && (
          <Row
            label="Most expensive"
            value={
              <>
                {usd(j.priciest.usd, { cents: true })}
                <span className="block font-mono text-[12px] text-fog">
                  {date(j.priciest.ts)} · {chainName(j.priciest.chainId)}
                </span>
              </>
            }
            delay={200}
          />
        )}
        {j.failedTxs > 0 && (
          <Row
            label="Reverted"
            value={
              <>
                {plural(j.failedTxs, 'transaction')}
                <span className="block font-mono text-[12px] text-fog">{usd(j.failedGasUsd, { cents: true })} for nothing</span>
              </>
            }
            delay={260}
          />
        )}
        <Row label="Per transaction" value={usd(j.gasUsd / Math.max(1, j.detailedTxs), { cents: true })} delay={320} />
      </div>
    </>
  );
}

function Rhythm({ j }: { j: Journey }) {
  const max = Math.max(...j.hours);
  const days = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
  const busiestDay = j.weekdays.indexOf(Math.max(...j.weekdays));
  return (
    <>
      <Eyebrow>When you showed up</Eyebrow>
      <Headline size="md">
        Mostly around <em className="text-plum">{hourLabel(j.peakHour)}</em>.
      </Headline>
      <Body>
        {days[busiestDay]}s were your busiest day of the week. {Math.round(j.nightShare * 100)}% of your transactions went out between midnight and 6am.
      </Body>
      <Spacer />
      <div className="flex h-[150px] items-end gap-[3px]" role="img" aria-label="Transactions by hour of day, local time">
        {j.hours.map((h, i) => (
          <div
            key={i}
            className="flex-1 origin-bottom animate-grow-y rounded-t-[3px]"
            style={{
              height: `${Math.max(h ? 3 : 1, (h / max) * 100)}%`,
              background: i === j.peakHour ? 'var(--color-plum)' : 'var(--color-ink-600)',
              animationDelay: `${150 + i * 25}ms`,
            }}
          />
        ))}
      </div>
      <div className="mt-2 flex justify-between border-t border-bone/15 pt-2 font-mono text-[11px] text-fog">
        <span>00</span>
        <span>06</span>
        <span>12</span>
        <span>18</span>
        <span>23</span>
      </div>
      <p className="mt-2 font-mono text-[11px] text-fog">Your local time</p>
    </>
  );
}

function BigDay({ j }: { j: Journey }) {
  if (!j.busiestDay) return null;
  return (
    <>
      <Eyebrow>Your biggest day</Eyebrow>
      <Headline size="md">{dayKey(j.busiestDay.date)}</Headline>
      <Body>
        {int(j.busiestDay.count)} transactions in one day, mostly on {chainName(j.busiestDay.chainId)}.
      </Body>
      <Spacer />
      <div>
        <Row
          label="Longest streak"
          value={
            <>
              {plural(j.longestStreak.days, 'day')} in a row
              <span className="block font-mono text-[12px] text-fog">from {dayKey(j.longestStreak.start, true)}</span>
            </>
          }
          delay={160}
        />
        {j.longestGap.days > 0 && (
          <Row
            label="Longest silence"
            value={
              <>
                {plural(j.longestGap.days, 'day')}
                <span className="block font-mono text-[12px] text-fog">ended {dayKey(j.longestGap.end, true)}</span>
              </>
            }
            delay={220}
          />
        )}
        <Row label="Active weeks" value={int(j.activeWeeks)} delay={280} />
      </div>
    </>
  );
}

function Habits({ j, s }: { j: Journey; s: Session }) {
  const named = j.topMethods.filter((m) => m.method !== '0x').slice(0, 5);
  const top = named[0];
  const label = (m: string) => methodName(m, s.methodNames) ?? m;
  const contract = j.topContracts[0];
  const contractLabel = contract ? s.contractNames[`${contract.chainId}:${contract.address}`] ?? shortAddr(contract.address) : null;
  return (
    <>
      <Eyebrow>Habits</Eyebrow>
      <Headline size="md">
        You called <span className="font-mono text-[0.62em] tracking-normal text-brass">{label(top.method)}</span> {int(top.count)} times.
      </Headline>
      {contract && (
        <Body>
          Most visited contract: <span className="text-bone">{contractLabel}</span> on {chainName(contract.chainId)}, {plural(contract.count, 'time')}.
        </Body>
      )}
      <Spacer />
      <div>
        <p className="eyebrow mb-3">Functions you called most</p>
        {named.map((m, i) => (
          <Row key={m.method} label={<span className="font-mono text-[14px] text-bone">{label(m.method)}</span>} value={<span className="font-mono text-[14px]">{int(m.count)}</span>} delay={140 + i * 60} />
        ))}
      </div>
    </>
  );
}

function ArchetypeSlide({ j }: { j: Journey }) {
  return (
    <>
      <Eyebrow>If you had to be one thing</Eyebrow>
      <div className="flex flex-1 flex-col justify-center">
        <p className="animate-fade font-mono text-[13px] text-mist">You were</p>
        <h2 className="mt-3 animate-rise font-display text-[64px] leading-[0.95] text-copper-bright sm:text-[72px]">{j.archetype.title}</h2>
        <p className="mt-6 max-w-sm animate-rise text-[19px] leading-relaxed [animation-delay:200ms]">{j.archetype.line}</p>
      </div>
    </>
  );
}

function Caught({ results }: { results: AirdropResult[] }) {
  const claimed = results.filter((r) => r.status === 'claimed').sort((a, b) => (b.claimUsd ?? 0) - (a.claimUsd ?? 0));
  const totalAtClaim = claimed.reduce((s, r) => s + (r.claimUsd ?? 0), 0);
  const totalToday = claimed.reduce((s, r) => s + (r.todayUsd ?? 0), 0);
  return (
    <>
      <Eyebrow>Drops you caught</Eyebrow>
      <Headline size="md">
        {claimed.length === 1 ? 'One airdrop' : `${claimed.length} airdrops`} landed in <em className="text-verdigris">this wallet</em>.
      </Headline>
      {totalAtClaim > 0 && (
        <Body>
          Worth about {usd(totalAtClaim, { compact: true })} on the day you claimed{totalToday > 0 ? `, ${usd(totalToday, { compact: true })} at today's prices` : ''}.
        </Body>
      )}
      <Spacer />
      <div>
        <div className="mb-2 grid grid-cols-[1fr_auto_auto] gap-x-5 font-mono text-[11px] uppercase tracking-wider text-fog">
          <span>Token</span>
          <span className="text-right">At claim</span>
          <span className="text-right">Today</span>
        </div>
        {claimed.slice(0, 7).map((r, i) => (
          <div key={r.def.id} className="grid animate-rise grid-cols-[1fr_auto_auto] items-baseline gap-x-5 border-t border-bone/10 py-3" style={{ animationDelay: `${150 + i * 70}ms` }}>
            <span>
              <span className="text-[16px]">{r.def.ticker}</span>
              <span className="ml-2 font-mono text-[12px] text-fog">{r.claim?.amount ? tokenAmount(r.claim.amount) : ''}</span>
            </span>
            <span className="text-right font-mono text-[14px]">{r.claimUsd !== undefined ? usd(r.claimUsd, { compact: true }) : '—'}</span>
            <span className="text-right font-mono text-[14px] text-mist">{r.todayUsd !== undefined ? usd(r.todayUsd, { compact: true }) : '—'}</span>
          </div>
        ))}
      </div>
    </>
  );
}

function Missed({ results }: { results: AirdropResult[] }) {
  const order: Record<string, number> = { eligible: 0, late: 1, close: 2 };
  const missed = results
    .filter((r) => r.status === 'eligible' || r.status === 'late' || r.status === 'close')
    .sort(
      (a, b) =>
        order[a.status] - order[b.status] ||
        Number(Boolean(a.notUsed)) - Number(Boolean(b.notUsed)) ||
        (a.daysLate ?? 0) - (b.daysLate ?? 0) ||
        (b.claimUsd ?? 0) - (a.claimUsd ?? 0),
    )
    .slice(0, 6);
  const tag = (r: AirdropResult) =>
    r.status === 'eligible'
      ? r.def.strength === 'strong'
        ? 'Qualified, no claim'
        : 'Maybe qualified'
      : r.status === 'late'
        ? `${int(r.daysLate ?? 0)} days late`
        : r.notUsed
          ? 'Never used it'
          : 'Under the bar';
  const lateOnes = missed.filter((r) => r.status === 'late');
  return (
    <>
      <Eyebrow>The ones that got away</Eyebrow>
      <Headline size="md">
        {lateOnes.length > 0 ? (
          <>
            Sometimes you were <em className="text-oxblood">just late</em>.
          </>
        ) : (
          <>
            Not every drop <em className="text-oxblood">landed</em>.
          </>
        )}
      </Headline>
      <Body>Based on your activity before each snapshot. Approximate: projects never publish every rule.</Body>
      <Spacer />
      <div>
        {missed.map((r, i) => (
          <div key={r.def.id} className="flex animate-rise items-baseline justify-between gap-4 border-t border-bone/10 py-3" style={{ animationDelay: `${150 + i * 70}ms` }}>
            <span className="text-[16px]">
              {r.def.ticker}
              <span className="ml-2 text-[13px] text-fog">{r.def.project}</span>
            </span>
            <span className={`text-right font-mono text-[13px] ${r.status === 'eligible' ? 'text-brass' : 'text-mist'}`}>{tag(r)}</span>
          </div>
        ))}
      </div>
    </>
  );
}

function Outro({ j, s, onClose }: { j: Journey; s: Session; onClose: () => void }) {
  const caught = (s.airdrops ?? []).filter((r) => r.status === 'claimed').length;
  const y0 = j.years[0].year;
  const y1 = j.years[j.years.length - 1].year;
  return (
    <>
      <Eyebrow>That was {y0 === y1 ? y0 : `${y0} to ${y1}`}</Eyebrow>
      <div className="mt-5 grid shrink-0 grid-cols-2 gap-px overflow-hidden rounded-2xl border border-bone/10 bg-bone/10">
        {[
          ['Transactions', int(j.totalTxs)],
          ['Chains', int(j.chains.length)],
          ['Gas', usd(j.gasUsd, { compact: true })],
          ['Drops caught', int(caught)],
        ].map(([k, v], i) => (
          <div key={k} className="animate-fade bg-ink-950/80 p-4" style={{ animationDelay: `${i * 70}ms` }}>
            <p className="eyebrow">{k}</p>
            <p className="mt-2 text-[30px] font-semibold tracking-[-0.03em]">{v}</p>
          </div>
        ))}
      </div>
      <div className="flex min-h-0 flex-1 items-center justify-center overflow-hidden py-3 [@media(max-height:700px)]:hidden">
        <Rings years={j.years} size={160} animate={false} />
      </div>
      <div className="flex-1 [@media(min-height:701px)]:hidden" />
      <p className="animate-rise font-display text-[34px] leading-tight text-copper-bright">{j.archetype.title}</p>
      <p className="mt-1 mb-6 animate-rise font-mono text-[12px] text-mist">
        most of it on {chainName(j.chains[0].chainId)} · {j.uniqueContracts} contracts · {j.activeDays} active days
      </p>
      <ShareActions session={s} journey={j} onClose={onClose} />
    </>
  );
}

function GasTier({ r, input }: { r: GasReport; input: string }) {
  return (
    <>
      <Eyebrow>Gas tier</Eyebrow>
      <p className="mt-10 animate-rise font-display text-[56px] leading-[0.95] text-copper-bright sm:text-[64px]">{r.tier.name}</p>
      <Body delay={180}>{r.tier.line}</Body>
      <Spacer />
      <ul className="space-y-5">
        {r.badges.slice(0, 3).map((b, i) => (
          <li key={b.id} className="animate-rise" style={{ animationDelay: `${260 + i * 80}ms` }}>
            <p className="text-[19px] font-medium">{b.title}</p>
            <p className="mt-0.5 text-[14px] leading-snug text-mist">{b.line}</p>
          </li>
        ))}
      </ul>
      <a data-interactive className="link mt-8 mb-2 inline-block animate-fade font-mono text-[13px] text-mist" href={`#/gas/${encodeURIComponent(input)}`}>
        Full gas report →
      </a>
    </>
  );
}

/* ---------- assembly ---------- */

export function buildSlides(s: Session, onClose: () => void): SlideDef[] {
  const j = s.journey;
  if (!j) return [];
  const results = s.airdrops ?? [];
  const out: SlideDef[] = [];
  const add = (id: string, glowBg: string, render: () => ReactNode, ms = 6500) => out.push({ id, duration: ms, glow: glowBg, render });

  add('cover', glow.copper, () => <Cover j={j} s={s} />, 5500);
  add('origin', glow.verdigris, () => <Origin j={j} names={s.methodNames} />);
  add('scale', glow.copperTop, () => <Scale j={j} />);
  if (j.chains.length > 1) add('chains', glow.copper, () => <TopChains j={j} />, 8000);
  if (j.chains.some((c) => c.chainId !== 1 && c.earlyPct !== undefined && c.earlyPct < 25)) add('early', glow.verdigrisLow, () => <Early j={j} />, 7500);
  if (j.years.length > 1) add('years', glow.brass, () => <Years j={j} />, 8000);
  if (j.gasUsd > 0) add('gas', glow.copper, () => <Gas j={j} />, 7500);
  const gasReport = s.data && s.gas ? buildGasReport(s.data, s.gas, { airdrops: s.airdrops, names: s.methodNames }) : null;
  if (gasReport && gasReport.totalUsd >= 1) add('gas-tier', glow.brass, () => <GasTier r={gasReport} input={s.sample ? 'sample' : s.input} />, 8000);
  if (j.detailedTxs >= 10) add('rhythm', glow.plum, () => <Rhythm j={j} />, 7500);
  if (j.activeDays >= 3 && j.busiestDay) add('bigday', glow.slate, () => <BigDay j={j} />, 7000);
  if (j.topMethods.some((m) => m.method !== '0x')) add('habits', glow.brass, () => <Habits j={j} s={s} />, 7500);
  add('archetype', glow.copperTop, () => <ArchetypeSlide j={j} />, 6500);
  if (results.some((r) => r.status === 'claimed')) add('caught', glow.verdigris, () => <Caught results={results} />, 8500);
  if (results.some((r) => r.status === 'eligible' || r.status === 'late' || r.status === 'close'))
    add('missed', glow.oxblood, () => <Missed results={results} />, 8500);
  add('outro', glow.copper, () => <Outro j={j} s={s} onClose={onClose} />, 10_000);
  return out;
}
