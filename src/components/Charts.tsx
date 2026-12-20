import { Fragment, useRef } from 'react';
import type { Journey } from '../analysis/journey.ts';
import { getChain } from '../lib/chains.ts';
import { OTHER, RAMP, EMPTY, rampColor, seriesColor } from '../lib/palette.ts';
import { compactNum, int, monthKeyLabel } from '../lib/format.ts';
import { ERAS } from '../data/eras.ts';
import { anchor, useTip } from './Tooltip.tsx';

const MONTHS = ['J', 'F', 'M', 'A', 'M', 'J', 'J', 'A', 'S', 'O', 'N', 'D'];

export function TableToggle({ children }: { children: React.ReactNode }) {
  return (
    <details className="group mt-4">
      <summary className="cursor-pointer list-none font-mono text-[12px] text-fog transition-colors hover:text-mist">
        <span className="group-open:hidden">Show as table</span>
        <span className="hidden group-open:inline">Hide table</span>
      </summary>
      <div className="mt-3 max-h-80 overflow-auto rounded-lg border border-ink-700">{children}</div>
    </details>
  );
}

const th = 'px-3 py-2 text-left font-mono text-[11px] font-normal uppercase tracking-wider text-fog';
const td = 'px-3 py-1.5 tabular text-[13px]';

/** Calendar heatmap: one row per year, one cell per month. */
export function MonthHeatmap({ j }: { j: Journey }) {
  const box = useRef<HTMLDivElement>(null);
  const { setTip, node } = useTip();
  const max = Math.max(...Object.values(j.months));
  const years = j.years.map((y) => y.year);
  return (
    <div>
      <div ref={box} className="relative" onMouseLeave={() => setTip(null)}>
        <div className="grid grid-cols-[44px_repeat(12,minmax(0,1fr))] gap-[3px]">
          <span />
          {MONTHS.map((m, i) => (
            <span key={i} className="pb-1 text-center font-mono text-[10px] text-fog">
              {m}
            </span>
          ))}
          {years.map((y) => (
            <Fragment key={y}>{row(y)}</Fragment>
          ))}
        </div>
        {node}
      </div>
      <div className="mt-4 flex items-center gap-2 font-mono text-[11px] text-fog">
        <span>Fewer</span>
        <span className="size-3 rounded-[3px]" style={{ background: EMPTY }} />
        {RAMP.map((c) => (
          <span key={c} className="size-3 rounded-[3px]" style={{ background: c }} />
        ))}
        <span>More</span>
      </div>
      <TableToggle>
        <table className="w-full">
          <thead className="sticky top-0 bg-ink-900">
            <tr>
              <th className={th}>Month</th>
              <th className={`${th} text-right`}>Transactions</th>
            </tr>
          </thead>
          <tbody>
            {Object.entries(j.months)
              .sort()
              .map(([k, v]) => (
                <tr key={k} className="border-t border-ink-800">
                  <td className={td}>{monthKeyLabel(k)}</td>
                  <td className={`${td} text-right`}>{int(v)}</td>
                </tr>
              ))}
          </tbody>
        </table>
      </TableToggle>
    </div>
  );

  function row(y: number) {
    return (
      <>
        <span className="flex items-center font-mono text-[11px] text-mist">{y}</span>
        {MONTHS.map((_, m) => {
          const key = `${y}-${String(m + 1).padStart(2, '0')}`;
          const v = j.months[key] ?? 0;
          const show = (el: Element) =>
            setTip({
              ...anchor(el, box.current),
              content: (
                <>
                  <span className="text-mist">{monthKeyLabel(key)}</span>
                  <span className="ml-3 font-mono">{v ? int(v) : 'none'}</span>
                </>
              ),
            });
          return (
            <span
              key={key}
              tabIndex={0}
              aria-label={`${monthKeyLabel(key)}: ${v} transactions`}
              onMouseEnter={(e) => show(e.currentTarget)}
              onFocus={(e) => show(e.currentTarget)}
              onBlur={() => setTip(null)}
              className="h-[22px] rounded-[4px] outline-offset-1 transition-transform hover:scale-y-125 sm:h-[26px]"
              style={{ background: rampColor(v, max) }}
            />
          );
        })}
      </>
    );
  }
}

/** Stacked columns per year, split by the wallet's top chains. */
export function YearStack({ j }: { j: Journey }) {
  const box = useRef<HTMLDivElement>(null);
  const { setTip, node } = useTip();
  const top = j.chains.slice(0, 5).map((c) => c.chainId);
  const series = [...top.map((id, i) => ({ id, name: getChain(id)?.name ?? '', color: seriesColor(i) }))];
  const hasOther = j.chains.length > 5;
  if (hasOther) series.push({ id: -1, name: 'Other', color: OTHER });
  const max = Math.max(...j.years.map((y) => y.txs));
  const ticks = niceTicks(max);
  const H = 220;

  const segs = (byChain: Record<string, number>) => {
    const out = top.map((id, i) => ({ name: series[i].name, color: series[i].color, v: byChain[String(id)] ?? 0 }));
    const topKeys = top.map(String);
    if (hasOther) out.push({ name: 'Other', color: OTHER, v: Object.entries(byChain).filter(([id]) => !topKeys.includes(id)).reduce((s, [, v]) => s + v, 0) });
    return out;
  };

  return (
    <div>
      <div className="mb-5 flex flex-wrap gap-x-5 gap-y-2">
        {series.map((s) => (
          <span key={s.id} className="inline-flex items-center gap-2 text-[13px] text-mist">
            <span className="size-2.5 rounded-full" style={{ background: s.color }} />
            {s.name}
          </span>
        ))}
      </div>
      <div ref={box} className="relative" onMouseLeave={() => setTip(null)}>
        <div className="relative ml-10" style={{ height: H }}>
          {ticks.map((t) => (
            <div key={t} className="absolute inset-x-0 border-t border-ink-800" style={{ bottom: `${(t / ticks[ticks.length - 1]) * 100}%` }}>
              <span className="absolute -left-10 -translate-y-1/2 font-mono text-[11px] text-fog tabular">{compactNum(t)}</span>
            </div>
          ))}
          <div className="absolute inset-0 flex items-end justify-around">
            {j.years.map((y) => {
              const total = ticks[ticks.length - 1];
              const parts = segs(y.byChain).filter((p) => p.v > 0);
              const show = (el: Element) =>
                setTip({
                  ...anchor(el, box.current),
                  content: (
                    <div className="space-y-1">
                      <p className="font-mono text-mist">
                        {y.year} · {int(y.txs)} tx
                      </p>
                      {parts.map((p) => (
                        <p key={p.name} className="flex items-center gap-2">
                          <span className="size-2 rounded-full" style={{ background: p.color }} />
                          {p.name}
                          <span className="ml-auto pl-4 font-mono">{int(p.v)}</span>
                        </p>
                      ))}
                    </div>
                  ),
                });
              return (
                <div
                  key={y.year}
                  tabIndex={0}
                  aria-label={`${y.year}: ${y.txs} transactions`}
                  className="flex h-full w-[40px] flex-col-reverse items-center gap-[2px] rounded-sm"
                  onMouseEnter={(e) => show(e.currentTarget)}
                  onFocus={(e) => show(e.currentTarget)}
                  onBlur={() => setTip(null)}
                >
                  {parts.map((p, i) => (
                    <div
                      key={p.name}
                      className={`w-6 ${i === parts.length - 1 ? 'rounded-t-[4px]' : ''}`}
                      style={{ height: `${(p.v / total) * 100}%`, background: p.color, minHeight: 2 }}
                    />
                  ))}
                </div>
              );
            })}
          </div>
        </div>
        <div className="ml-10 flex justify-around border-t border-ink-700 pt-2">
          {j.years.map((y) => (
            <span key={y.year} className="w-[40px] text-center font-mono text-[11px] text-mist">
              {y.year}
            </span>
          ))}
        </div>
        {node}
      </div>
      <TableToggle>
        <table className="w-full">
          <thead className="sticky top-0 bg-ink-900">
            <tr>
              <th className={th}>Year</th>
              {series.map((s) => (
                <th key={s.id} className={`${th} text-right`}>
                  {s.name}
                </th>
              ))}
              <th className={`${th} text-right`}>Total</th>
            </tr>
          </thead>
          <tbody>
            {j.years.map((y) => (
              <tr key={y.year} className="border-t border-ink-800">
                <td className={td}>{y.year}</td>
                {segs(y.byChain).map((p) => (
                  <td key={p.name} className={`${td} text-right`}>
                    {int(p.v)}
                  </td>
                ))}
                <td className={`${td} text-right`}>{int(y.txs)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </TableToggle>
    </div>
  );
}

export function EraList({ j }: { j: Journey }) {
  return (
    <ul className="divide-y divide-ink-800">
      {j.years
        .filter((y) => ERAS[y.year])
        .map((y) => (
          <li key={y.year} className="grid grid-cols-[56px_1fr_auto] items-baseline gap-4 py-3">
            <span className="font-mono text-[13px] text-mist">{y.year}</span>
            <span className="text-[14px] text-mist">{ERAS[y.year]}</span>
            <span className="tabular font-mono text-[13px]">{y.txs ? int(y.txs) : '—'}</span>
          </li>
        ))}
    </ul>
  );
}

function niceTicks(max: number): number[] {
  if (max <= 0) return [0, 1];
  const raw = max / 4;
  const mag = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => s >= raw) ?? raw;
  const top = Math.ceil(max / step) * step;
  const out: number[] = [];
  for (let t = 0; t <= top + 1e-9; t += step) out.push(Math.round(t));
  return out;
}
