import type { AirdropResult, AirdropStatus } from '../analysis/airdrops.ts';
import { getChain } from '../lib/chains.ts';
import { dateS, int, tokenAmount, usd } from '../lib/format.ts';

const STATUS: Record<AirdropStatus, { label: string; color: string; icon: string }> = {
  claimed: { label: 'Claimed', color: 'var(--color-verdigris)', icon: 'M5 12.5l4.5 4.5L19 7.5' },
  eligible: { label: 'Qualified, unclaimed', color: 'var(--color-brass)', icon: 'M12 6v8M12 18v.5' },
  close: { label: 'Under the bar', color: 'var(--color-mist)', icon: 'M6 12h12' },
  late: { label: 'Arrived late', color: 'var(--color-oxblood)', icon: 'M12 7v5l3 2M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z' },
  absent: { label: 'Not there', color: 'var(--color-fog)', icon: 'M7 7l10 10M17 7L7 17' },
  unknown: { label: "Can't check", color: 'var(--color-fog)', icon: 'M9.5 9a2.5 2.5 0 1 1 3.5 2.3c-.6.3-1 .9-1 1.6V14M12 18v.5' },
};

export function StatusBadge({ status, weak, notUsed }: { status: AirdropStatus; weak?: boolean; notUsed?: boolean }) {
  const s = STATUS[status];
  const label = status === 'eligible' && weak ? 'Possibly qualified' : notUsed ? "Didn't use it" : s.label;
  return (
    <span className="inline-flex items-center gap-1.5 whitespace-nowrap text-[13px]" style={{ color: s.color }}>
      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d={s.icon} />
      </svg>
      <span className="text-bone/90">{label}</span>
    </span>
  );
}

const ORDER: AirdropStatus[] = ['claimed', 'eligible', 'close', 'late', 'unknown', 'absent'];

export default function AirdropTable({ results, showAbsent = false }: { results: AirdropResult[]; showAbsent?: boolean }) {
  const sorted = results
    .filter((r) => showAbsent || r.status !== 'absent')
    .sort(
      (a, b) =>
        ORDER.indexOf(a.status) - ORDER.indexOf(b.status) ||
        (b.claimUsd ?? 0) - (a.claimUsd ?? 0) ||
        Date.parse(b.def.snapshot) - Date.parse(a.def.snapshot),
    );
  const rows = sorted.filter((r) => r.status !== 'unknown' && !r.notUsed);
  const notUsed = sorted.filter((r) => r.notUsed);
  const unknown = sorted.filter((r) => r.status === 'unknown');
  if (!rows.length && !unknown.length && !notUsed.length)
    return <p className="text-[15px] text-mist">None of the drops we track overlap with this wallet's history.</p>;
  return (
    <div>
      {rows.length > 0 ? (
        <div className="divide-y divide-ink-800 border-y border-ink-800">
          {rows.map((r) => (
            <Row key={r.def.id} r={r} />
          ))}
        </div>
      ) : (
        <p className="text-[15px] text-mist">No claims or near-misses among the drops we could check.</p>
      )}
      <Group label={`${notUsed.length} drop${notUsed.length === 1 ? '' : 's'} for protocols this wallet never used`} rows={notUsed} compact />
      <Group label={`${unknown.length} couldn't be checked from here`} rows={unknown} />
    </div>
  );
}

function Group({ label, rows, compact }: { label: string; rows: AirdropResult[]; compact?: boolean }) {
  if (!rows.length) return null;
  return (
    <details className="group mt-4">
      <summary className="cursor-pointer list-none text-[14px] text-mist transition-colors hover:text-bone">
        <span className="mr-2 font-mono text-fog group-open:hidden">+</span>
        <span className="mr-2 hidden font-mono text-fog group-open:inline">−</span>
        {label}
      </summary>
      {compact ? (
        <p className="mt-3 flex flex-wrap gap-2">
          {rows.map((r) => (
            <span key={r.def.id} className="rounded-full border border-ink-700 px-2.5 py-1 text-[13px] text-mist" title={r.detail}>
              {r.def.ticker} <span className="text-fog">{r.def.project}</span>
            </span>
          ))}
        </p>
      ) : (
        <div className="mt-2 divide-y divide-ink-800 border-y border-ink-800">
          {rows.map((r) => (
            <Row key={r.def.id} r={r} />
          ))}
        </div>
      )}
    </details>
  );
}

function Row({ r }: { r: AirdropResult }) {
  return (
    <div className="grid gap-x-6 gap-y-2 py-4 sm:grid-cols-[170px_190px_1fr_auto] sm:items-baseline">
      <div>
        <span className="text-[17px] font-medium">{r.def.ticker}</span>
        <span className="ml-2 text-[14px] text-mist">{r.def.project}</span>
        <p className="mt-0.5 font-mono text-[11px] text-fog">
          snapshot {dateS(Date.parse(r.def.snapshot) / 1000)} · {getChain(r.def.claimChainId)?.name ?? r.def.claimChainId}
        </p>
      </div>
      <StatusBadge status={r.status} weak={r.def.strength === 'weak'} notUsed={r.notUsed} />
      <p className="text-[14px] leading-relaxed text-mist">
        {r.detail}
        {r.status === 'eligible' && r.estAmount && !r.detail.includes('never claimed') ? ` Estimated allocation: ${int(r.estAmount)} ${r.def.ticker}.` : ''}
      </p>
      <div className="text-left sm:text-right">
        {r.claim && (
          <p className="font-mono text-[14px]">{r.claim.amount ? `${tokenAmount(r.claim.amount)} ${r.def.ticker}` : <span className="text-mist">amount not public</span>}</p>
        )}
        {r.claimUsd !== undefined && (
          <p className="font-mono text-[12px] text-mist">
            {usd(r.claimUsd, { compact: true })} {r.claim ? 'at claim' : 'then'}
            {r.todayUsd !== undefined ? ` · ${usd(r.todayUsd, { compact: true })} now` : ''}
          </p>
        )}
      </div>
    </div>
  );
}
