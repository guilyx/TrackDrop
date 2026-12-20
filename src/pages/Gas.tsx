import { useEffect, useMemo, useRef } from 'react';
import Layout from '../components/Layout.tsx';
import CrawlProgress from '../components/CrawlProgress.tsx';
import { Section, Stat } from '../components/Section.tsx';
import { TableToggle } from '../components/Charts.tsx';
import { anchor, useTip } from '../components/Tooltip.tsx';
import { useSession, lookupMethods, type Session } from '../lib/session.ts';
import { chainName, txUrl } from '../lib/chains.ts';
import { compactNum, date, dayKey, int, monthKeyLabel, num1, tokenAmount, usd } from '../lib/format.ts';
import { OTHER, seriesColor } from '../lib/palette.ts';
import { methodName } from '../analysis/methods.ts';
import { ALL_TIERS, KIND_LABEL, buildGasReport, type GasReport } from '../analysis/gas.ts';

export default function Gas({ input }: { input: string }) {
  const session = useSession(input);
  const report = useMemo(
    () =>
      session.phase === 'ready' && session.data && session.gas
        ? buildGasReport(session.data, session.gas, { airdrops: session.airdrops, names: session.methodNames })
        : null,
    [session.phase, session.data, session.gas, session.airdrops, session.methodNames],
  );
  const unnamed = report?.unnamed.join(',') ?? '';
  useEffect(() => {
    if (unnamed) void lookupMethods(input, unnamed.split(','));
  }, [input, unnamed]);

  return (
    <Layout>
      {session.phase === 'error' ? (
        <Message title="Couldn't read that wallet." body={session.error ?? 'The explorers did not answer.'} input={input} />
      ) : session.phase !== 'ready' ? (
        <CrawlProgress session={session} />
      ) : !report ? (
        <Message title="No gas paid." body="This wallet never sent a transaction we could price." input={input} />
      ) : (
        <Report session={session} r={report} />
      )}
    </Layout>
  );
}

function Message({ title, body, input }: { title: string; body: string; input: string }) {
  return (
    <div className="mx-auto max-w-3xl px-5 py-24 sm:px-8">
      <p className="eyebrow">Gas</p>
      <h1 className="mt-4 font-display text-[48px] leading-tight">{title}</h1>
      <p className="mt-3 text-mist">{body}</p>
      <a className="btn btn-ghost mt-8" href={`#/w/${encodeURIComponent(input)}`}>
        Back to the ledger
      </a>
    </div>
  );
}

function Report({ session, r }: { session: Session; r: GasReport }) {
  const input = session.sample ? 'sample' : session.input;
  const y0 = r.years[0].year;
  const y1 = r.years[r.years.length - 1].year;
  const delta = r.todayUsd - r.totalUsd;
  return (
    <div className="mx-auto max-w-6xl px-5 sm:px-8">
      <header className="pt-8">
        <p className="eyebrow">
          Gas · {y0 === y1 ? y0 : `${y0}–${y1}`} · <a className="link" href={`#/w/${encodeURIComponent(input)}`}>back to the ledger</a>
        </p>
        <h1 className="mt-5 font-display text-[52px] leading-[0.95] text-copper-bright sm:text-[84px]">{r.tier.name}</h1>
        <p className="mt-4 max-w-xl text-[18px] leading-relaxed text-mist">{r.tier.line}</p>
        <TierLadder r={r} />
        {session.stats?.ranks?.gasUsd !== undefined && (
          <p className="mt-4 text-[15px] text-mist">
            More gas than <span className="text-verdigris">{Math.round(session.stats.ranks.gasUsd * 100)}%</span> of the{' '}
            {int(session.stats.n)} other wallets read here.
          </p>
        )}
      </header>

      <div className="mt-14 grid grid-cols-2 gap-x-6 gap-y-8 lg:grid-cols-5">
        <Stat label="Spent on gas" value={usd(r.totalUsd)} sub={`${int(r.txs)} transactions`} />
        <Stat
          label="At today's prices"
          value={usd(r.todayUsd)}
          sub={Math.abs(delta) < 1 ? 'about the same' : `${delta > 0 ? '+' : '−'}${usd(Math.abs(delta))} vs. when paid`}
        />
        <Stat label="Typical transaction" value={usd(r.medianUsd, { cents: true })} sub={`mean ${usd(r.avgUsd, { cents: true })}`} />
        <Stat
          label="Lost to reverts"
          value={usd(r.failed.usd, { cents: r.failed.usd < 100 })}
          sub={`${int(r.failed.count)} failed · ${Math.round(r.failed.share * 100)}% of gas`}
        />
        <Stat
          label="Validators funded"
          value={r.validators >= 0.01 ? num1(r.validators) : '< 0.01'}
          sub="32 ETH each, at today's price"
        />
      </div>

      {r.badges.length > 0 && (
        <Section eyebrow="Badges" title="What the receipts say">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {r.badges.map((b) => (
              <div key={b.id} className="rounded-xl border border-ink-700 bg-ink-900 p-5">
                <p className="font-display text-[26px] leading-tight text-bone">{b.title}</p>
                <p className="mt-2 text-[14px] leading-relaxed text-mist">{b.line}</p>
              </div>
            ))}
          </div>
        </Section>
      )}

      <Section
        eyebrow="Every month"
        title="When you paid"
        aside={
          r.worstMonth && (
            <p className="font-mono text-[12px] text-fog">
              worst month: {monthKeyLabel(r.worstMonth.key)} · {usd(r.worstMonth.usd)}
              {r.worstDay && (
                <>
                  <br />
                  worst day: {dayKey(r.worstDay.key)} · {usd(r.worstDay.usd)}
                </>
              )}
            </p>
          )
        }
      >
        <MonthBars months={r.months} />
      </Section>

      <div className="grid gap-x-12 lg:grid-cols-2">
        <Section eyebrow="By chain" title="Where it went">
          <BarList
            rows={r.byChain.map((c, i) => ({
              key: String(c.chainId),
              label: chainName(c.chainId),
              value: c.usd,
              color: seriesColor(i),
              right: usd(c.usd, { cents: c.usd < 10 }),
              sub: [`${int(c.txs)} tx`, c.gas === 'NONE' || c.gas === 'USD' ? '' : `${tokenAmount(c.native)} ${c.gas}`, `${usd(c.avgUsd, { cents: true })} avg`]
                .filter(Boolean)
                .join(' · '),
            }))}
          />
        </Section>
        <Section eyebrow="By kind" title="What you paid for">
          <BarList
            rows={r.byKind.map((k, i) => ({
              key: k.kind,
              label: KIND_LABEL[k.kind],
              value: k.usd,
              color: k.kind === 'other' ? OTHER : seriesColor(i),
              right: usd(k.usd, { cents: k.usd < 10 }),
              sub: `${int(k.txs)} tx`,
            }))}
          />
          <p className="mt-4 text-[13px] text-fog">Sorted by function name. Calls nobody has named yet count as "Other".</p>
        </Section>
      </div>

      {r.eth && (
        <Section
          eyebrow="Ethereum mainnet"
          title="What you paid per unit"
          aside={
            <p className="font-mono text-[12px] text-fog">
              median {num1(r.eth.medianGwei)} gwei · max {int(r.eth.maxGwei)} gwei on {date(r.eth.maxTx.ts)}
            </p>
          }
        >
          <BarList
            rows={r.eth.buckets.map((b, i) => ({
              key: b.label,
              label: `${b.label} gwei`,
              value: b.txs,
              color: i >= 4 ? 'var(--color-oxblood)' : 'var(--color-copper)',
              right: int(b.txs),
              sub: r.eth ? `${Math.round((b.txs / r.eth.txs) * 100)}%` : '',
            }))}
          />
          <p className="mt-4 text-[13px] text-fog">
            {r.eth.above100
              ? `${int(r.eth.above100)} of your ${int(r.eth.txs)} mainnet transactions went through at 100 gwei or more.`
              : 'You never paid 100 gwei or more. Patience, or luck.'}
          </p>
        </Section>
      )}

      <Section eyebrow="The top five" title="Most expensive transactions">
        <div className="overflow-x-auto rounded-xl border border-ink-700">
          <table className="w-full min-w-[560px]">
            <thead className="bg-ink-900">
              <tr className="text-left font-mono text-[11px] uppercase tracking-wider text-fog">
                <th className="px-4 py-3 font-normal">Date</th>
                <th className="px-4 py-3 font-normal">Chain</th>
                <th className="px-4 py-3 font-normal">Call</th>
                <th className="px-4 py-3 text-right font-normal">Gas</th>
              </tr>
            </thead>
            <tbody>
              {r.top.map((e) => (
                <tr key={`${e.chainId}${e.tx.hash}`} className="border-t border-ink-800 text-[14px]">
                  <td className="px-4 py-3 tabular">{date(e.tx.ts)}</td>
                  <td className="px-4 py-3">{chainName(e.chainId)}</td>
                  <td className="px-4 py-3 font-mono text-[13px] text-mist">
                    {methodName(e.tx.method, session.methodNames) ?? e.tx.method}
                    {e.tx.failed && <span className="ml-2 text-oxblood">reverted</span>}
                  </td>
                  <td className="px-4 py-3 text-right tabular">
                    <a className="link" href={txUrl(e.chainId, e.tx.hash)} target="_blank" rel="noreferrer">
                      {usd(e.usd, { cents: true })}
                    </a>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Section>

      {r.claimedUsd > 0 && (
        <Section eyebrow="The trade" title="Gas against airdrops">
          <BarList
            rows={[
              { key: 'gas', label: 'Spent on gas', value: r.totalUsd, color: 'var(--color-copper)', right: usd(r.totalUsd), sub: 'priced when paid' },
              { key: 'drops', label: 'Airdrops claimed', value: r.claimedUsd, color: 'var(--color-verdigris)', right: usd(r.claimedUsd), sub: 'priced on claim day' },
            ]}
          />
        </Section>
      )}

      <p className="mt-16 max-w-2xl text-[13px] leading-relaxed text-fog">
        Fees are priced at the gas token's average price in the month you paid them. Chains read as counts only (some Cosmos chains) have
        no fees here. L2 fees include the L1 data fee when the explorer reports it.
      </p>
    </div>
  );
}

function TierLadder({ r }: { r: GasReport }) {
  const idx = ALL_TIERS.findIndex((t) => t.id === r.tier.id);
  const next = ALL_TIERS[idx + 1];
  return (
    <div className="mt-8 max-w-3xl">
      <div className="flex gap-1.5" role="img" aria-label={`Tier ${idx + 1} of ${ALL_TIERS.length}: ${r.tier.name}`}>
        {ALL_TIERS.map((t, i) => (
          <div key={t.id} className="flex-1">
            <div
              className="h-2 rounded-full"
              style={{ background: i < idx ? 'var(--color-copper-deep)' : i === idx ? 'var(--color-copper-bright)' : 'var(--color-ink-700)' }}
            />
            <p className={`mt-2 hidden font-mono text-[10px] sm:block ${i === idx ? 'text-bone' : 'text-fog'}`}>${compactNum(t.min)}+</p>
          </div>
        ))}
      </div>
      <p className="mt-3 font-mono text-[12px] text-fog">
        tier {idx + 1} of {ALL_TIERS.length}
        {next ? ` · ${usd(next.min - r.totalUsd)} more and you're "${next.name}"` : ' · the top. There is no next tier.'}
      </p>
    </div>
  );
}

interface BarRow {
  key: string;
  label: string;
  value: number;
  color: string;
  right: string;
  sub?: string;
}

function BarList({ rows }: { rows: BarRow[] }) {
  const max = Math.max(...rows.map((r) => r.value), 0);
  return (
    <ul className="space-y-4">
      {rows.map((r) => (
        <li key={r.key}>
          <div className="flex items-baseline justify-between gap-4 text-[14px]">
            <span>{r.label}</span>
            <span className="tabular">{r.right}</span>
          </div>
          <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-ink-800">
            <div className="h-full rounded-full" style={{ width: `${max ? Math.max(1, (r.value / max) * 100) : 0}%`, background: r.color }} />
          </div>
          {r.sub && <p className="mt-1 font-mono text-[11px] text-fog">{r.sub}</p>}
        </li>
      ))}
    </ul>
  );
}

function MonthBars({ months }: { months: GasReport['months'] }) {
  const box = useRef<HTMLDivElement>(null);
  const { setTip, node } = useTip();
  const max = Math.max(...months.map((m) => m.usd), 0);
  const H = 200;
  return (
    <div>
      <div ref={box} className="relative" onMouseLeave={() => setTip(null)}>
        <div className="relative ml-12 border-b border-ink-700" style={{ height: H }}>
          {[0.5, 1].map((t) => (
            <div key={t} className="absolute inset-x-0 border-t border-ink-800" style={{ bottom: `${t * 100}%` }}>
              <span className="absolute -left-12 -translate-y-1/2 font-mono text-[11px] text-fog tabular">{usd(max * t, { compact: true })}</span>
            </div>
          ))}
          <div className="absolute inset-0 flex items-end gap-px">
            {months.map((m) => {
              const show = (el: Element) =>
                setTip({
                  ...anchor(el, box.current),
                  content: (
                    <p>
                      <span className="font-mono text-mist">{monthKeyLabel(m.key)}</span>
                      <span className="ml-3">{usd(m.usd, { cents: m.usd < 10 })}</span>
                    </p>
                  ),
                });
              return (
                <div
                  key={m.key}
                  tabIndex={0}
                  aria-label={`${monthKeyLabel(m.key)}: ${usd(m.usd)}`}
                  className="flex h-full min-w-0 flex-1 items-end"
                  onMouseEnter={(e) => show(e.currentTarget)}
                  onFocus={(e) => show(e.currentTarget)}
                  onBlur={() => setTip(null)}
                >
                  <div
                    className="w-full rounded-t-[2px] bg-copper"
                    style={{ height: `${max ? (m.usd / max) * 100 : 0}%`, minHeight: m.usd > 0 ? 2 : 0 }}
                  />
                </div>
              );
            })}
          </div>
        </div>
        <div className="relative ml-12 mt-2 h-4">
          {months.map((m, i) =>
            m.key.endsWith('-01') || (i === 0 && m.key.slice(5) <= '06') ? (
              <span
                key={m.key}
                className="absolute font-mono text-[11px] text-mist"
                style={{ left: `${(i / months.length) * 100}%` }}
              >
                {m.key.slice(0, 4)}
              </span>
            ) : null,
          )}
        </div>
        {node}
      </div>
      <TableToggle>
        <table className="w-full">
          <tbody>
            {months
              .filter((m) => m.usd > 0)
              .map((m) => (
                <tr key={m.key} className="border-t border-ink-800">
                  <td className="px-3 py-1.5 text-[13px]">{monthKeyLabel(m.key)}</td>
                  <td className="px-3 py-1.5 text-right tabular text-[13px]">{usd(m.usd, { cents: true })}</td>
                </tr>
              ))}
          </tbody>
        </table>
      </TableToggle>
    </div>
  );
}
