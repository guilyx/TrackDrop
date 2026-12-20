import type { AirdropResult } from '../analysis/airdrops.ts';
import { RANK_COPY, type RankKey, type StatsResponse } from '../lib/stats.ts';
import { int } from '../lib/format.ts';
import { MIN_WALLETS_SHOWN } from '../lib/statsConfig.ts';

const SHOWN: RankKey[] = ['txs', 'gasUsd', 'dropsClaimed', 'earlier'];

/** How this wallet compares with the others read on TrackDrop. Silent until there are enough of them. */
export default function StatsStrip({ stats, airdrops }: { stats?: StatsResponse; airdrops?: AirdropResult[] }) {
  if (!stats || stats.n <= 0) return null;
  if (!stats.ranks)
    return (
      <p className="mt-8 font-mono text-[12px] text-fog">
        Rankings against other wallets start at {MIN_WALLETS_SHOWN}. {int(stats.n)} read so far.
      </p>
    );
  const shown = SHOWN.filter((k) => stats.ranks?.[k] !== undefined);
  const rarest = Object.entries(stats.drops ?? {}).sort((a, b) => a[1] - b[1])[0];
  const rarestDef = rarest && airdrops?.find((r) => r.def.id === rarest[0])?.def;
  return (
    <section className="mt-10 rounded-2xl border border-ink-700 bg-ink-900/60 p-5 sm:p-6">
      <p className="eyebrow">Against {int(stats.n)} other wallets read here</p>
      <div className="mt-5 grid grid-cols-2 gap-x-6 gap-y-6 lg:grid-cols-4">
        {shown.map((k) => (
          <div key={k}>
            <p className="font-mono text-[11px] uppercase tracking-wider text-fog">{RANK_COPY[k].label}</p>
            <p className="mt-2 text-[34px] font-semibold leading-none tracking-[-0.03em] text-verdigris">
              {Math.round(stats.ranks![k]! * 100)}%
            </p>
            <p className="mt-1.5 text-[13px] text-mist">{RANK_COPY[k].sub}</p>
          </div>
        ))}
      </div>
      {rarestDef && (
        <p className="mt-6 border-t border-ink-700 pt-4 text-[14px] text-mist">
          Rarest catch: <span className="text-bone">{rarestDef.project === rarestDef.ticker ? rarestDef.project : `${rarestDef.project} (${rarestDef.ticker})`}</span>, claimed by {Math.max(1, Math.round(rarest[1] * 100))}% of the wallets
          checked for it.
        </p>
      )}
    </section>
  );
}
