import type { Journey } from '../analysis/journey.ts';
import { CHAIN_BY_ID, addressUrl } from '../lib/chains.ts';
import { dateS, int, usd } from '../lib/format.ts';
import { seriesColor } from '../lib/palette.ts';

export default function ChainTable({ j }: { j: Journey }) {
  const max = j.chains[0].txs;
  return (
    <div className="-mx-5 overflow-x-auto px-5 sm:mx-0 sm:px-0">
      <table className="w-full min-w-[720px]">
        <thead>
          <tr className="border-b border-ink-700">
            {['Chain', 'Transactions', 'First', 'Last', 'Months', 'Gas', 'Arrived at'].map((h, i) => (
              <th key={h} className={`py-3 pr-4 font-mono text-[11px] font-normal uppercase tracking-wider text-fog ${i > 1 ? 'text-right' : 'text-left'}`}>
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {j.chains.map((c, i) => {
            const chain = CHAIN_BY_ID.get(c.chainId)!;
            return (
              <tr key={c.chainId} className="border-b border-ink-800">
                <td className="py-3 pr-4">
                  <a href={addressUrl(c.chainId, j.address)} target="_blank" rel="noreferrer" className="inline-flex items-center gap-2.5 text-[15px] hover:text-copper-bright">
                    <span className="size-2.5 rounded-full" style={{ background: seriesColor(i) }} />
                    {chain.name}
                  </a>
                  {c.capped && <span className="ml-2 font-mono text-[10px] text-brass">capped</span>}
                </td>
                <td className="w-[28%] py-3 pr-4">
                  <div className="flex items-center gap-3">
                    <div className="h-[6px] flex-1 rounded-full bg-ink-800">
                      <div className="h-full rounded-full" style={{ width: `${Math.max(2, (c.txs / max) * 100)}%`, background: seriesColor(i) }} />
                    </div>
                    <span className="tabular w-12 text-right font-mono text-[13px]">{int(c.txs)}</span>
                  </div>
                </td>
                <td className="tabular py-3 pr-4 text-right font-mono text-[13px] text-mist">{dateS(c.first.ts)}</td>
                <td className="tabular py-3 pr-4 text-right font-mono text-[13px] text-mist">{dateS(c.last.ts)}</td>
                <td className="tabular py-3 pr-4 text-right font-mono text-[13px]">{int(c.activeMonths)}</td>
                <td className="tabular py-3 pr-4 text-right font-mono text-[13px]">{usd(c.gasUsd, { cents: true })}</td>
                <td className="tabular py-3 text-right font-mono text-[13px] text-mist" title="Share of the chain's current block height when you first transacted">
                  {c.earlyPct === undefined ? '—' : c.earlyPct < 1 ? '<1%' : `${Math.round(c.earlyPct)}%`}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
