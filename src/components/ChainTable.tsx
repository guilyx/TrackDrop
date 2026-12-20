import type { Journey } from '../analysis/journey.ts';
import { getChain, addressUrl, type ChainId } from '../lib/chains.ts';
import { dateS, int, usd } from '../lib/format.ts';
import { seriesColor } from '../lib/palette.ts';

export default function ChainTable({ j, addressFor }: { j: Journey; addressFor: (chainId: ChainId) => string }) {
  const max = j.chains[0].txs;
  return (
    <div className="-mx-5 overflow-x-auto px-5 sm:mx-0 sm:px-0">
      <table className="w-full min-w-[720px]">
        <thead>
          <tr className="border-b border-ink-700">
            {['Chain', 'Transactions', 'First', 'Last', 'Months', 'Gas', 'Arrived'].map((h, i) => (
              <th key={h} className={`py-3 pr-4 font-mono text-[11px] font-normal uppercase tracking-wider text-fog ${i > 1 ? 'text-right' : 'text-left'}`}>
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {j.chains.map((c, i) => {
            const chain = getChain(c.chainId)!;
            return (
              <tr key={c.chainId} className="border-b border-ink-800">
                <td className="py-3 pr-4">
                  <a href={addressUrl(c.chainId, addressFor(c.chainId))} target="_blank" rel="noreferrer" className="inline-flex items-center gap-2.5 text-[15px] hover:text-copper-bright">
                    <span className="size-2.5 rounded-full" style={{ background: seriesColor(i) }} />
                    {chain.name}
                  </a>
                  {c.capped && <span className="ml-2 font-mono text-[10px] text-brass">capped</span>}
                  {c.countsOnly && <span className="ml-2 font-mono text-[10px] text-fog" title="Only a transaction count is available for this chain">count only</span>}
                </td>
                <td className="w-[28%] py-3 pr-4">
                  <div className="flex items-center gap-3">
                    <div className="h-[6px] flex-1 rounded-full bg-ink-800">
                      <div className="h-full rounded-full" style={{ width: `${Math.max(2, (c.txs / max) * 100)}%`, background: seriesColor(i) }} />
                    </div>
                    <span className="tabular w-12 text-right font-mono text-[13px]">{int(c.txs)}</span>
                  </div>
                </td>
                <td className="tabular py-3 pr-4 text-right font-mono text-[13px] text-mist">{c.firstTs ? dateS(c.firstTs) : '—'}</td>
                <td className="tabular py-3 pr-4 text-right font-mono text-[13px] text-mist">{c.lastTs ? dateS(c.lastTs) : '—'}</td>
                <td className="tabular py-3 pr-4 text-right font-mono text-[13px]">{int(c.activeMonths)}</td>
                <td className="tabular py-3 pr-4 text-right font-mono text-[13px]" title={c.estimatedFees ? 'Estimated from a sample of transactions' : undefined}>
                  {c.countsOnly ? '—' : `${c.estimatedFees ? '≈' : ''}${usd(c.gasUsd, { cents: true })}`}
                </td>
                <td className="tabular py-3 text-right font-mono text-[13px] text-mist" title="Days between the chain's first block and your first transaction on it">
                  {c.chainAgeDays === undefined ? '—' : `day ${int(c.chainAgeDays)}`}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
