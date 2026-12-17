import { useMemo, useState } from 'react';
import { DEFAULT_INPUT, estimate, type EstimatorInput } from '../analysis/estimator.ts';
import { int, usd } from '../lib/format.ts';

interface Field {
  key: keyof EstimatorInput;
  label: string;
  hint: string;
  min: number;
  max: number;
  step: number;
  /** Slider on a log scale for money-like values. */
  log?: boolean;
  unit: '$' | '%' | 'mo' | '/wk';
}

const FIELDS: Field[] = [
  { key: 'capital', label: 'Capital deployed', hint: 'What sits in the protocol or on the chain', min: 0, max: 100000, step: 10, log: true, unit: '$' },
  { key: 'months', label: 'How long', hint: 'Months of activity', min: 1, max: 24, step: 1, unit: 'mo' },
  { key: 'txPerWeek', label: 'Transactions per week', hint: 'Swaps, deposits, votes, anything', min: 0, max: 50, step: 1, unit: '/wk' },
  { key: 'costPerTx', label: 'Cost per transaction', hint: 'Gas plus any protocol fee', min: 0, max: 50, step: 0.01, log: true, unit: '$' },
  { key: 'entryExit', label: 'Getting in and out', hint: 'Bridges, swaps, withdrawal fees', min: 0, max: 500, step: 1, log: true, unit: '$' },
  { key: 'forgoneApy', label: 'Yield given up', hint: 'What the capital earns elsewhere, per year', min: 0, max: 20, step: 0.5, unit: '%' },
  { key: 'drawdownPct', label: 'Expected loss on capital', hint: 'Exploits, depegs, slippage, liquidations', min: 0, max: 50, step: 0.5, unit: '%' },
  { key: 'oddsPct', label: 'Odds it pays you', hint: 'Token happens and your wallet qualifies', min: 0, max: 100, step: 1, unit: '%' },
  { key: 'payout', label: 'Allocation if it lands', hint: 'What you think it would be worth', min: 0, max: 50000, step: 10, log: true, unit: '$' },
];

const toSlider = (f: Field, v: number) => (f.log ? Math.log10(1 + v) / Math.log10(1 + f.max) : (v - f.min) / (f.max - f.min));
const fromSlider = (f: Field, t: number) => {
  const raw = f.log ? 10 ** (t * Math.log10(1 + f.max)) - 1 : f.min + t * (f.max - f.min);
  const snapped = Math.round(raw / f.step) * f.step;
  return Math.min(f.max, Math.max(f.min, Number(snapped.toFixed(2))));
};

function fmt(f: Field, v: number) {
  if (f.unit === '$') return v < 10 && v % 1 ? `$${v.toFixed(2)}` : `$${int(v)}`;
  if (f.unit === '%') return `${v}%`;
  if (f.unit === 'mo') return `${v} mo`;
  return `${v}/wk`;
}

/** Remount with a new `key` to load a different preset. */
export default function Estimator({ preset, title, payoutHints }: { preset?: Partial<EstimatorInput>; title?: string; payoutHints?: { label: string; value: number }[] }) {
  const [input, setInput] = useState<EstimatorInput>({ ...DEFAULT_INPUT, ...preset });
  const r = useMemo(() => estimate(input), [input]);
  const set = (k: keyof EstimatorInput, v: number) => setInput((p) => ({ ...p, [k]: v }));

  const costParts = [
    { label: 'Gas', v: r.gas, color: 'var(--color-copper)' },
    { label: 'Yield given up', v: r.carry, color: 'var(--color-brass)' },
    { label: 'Expected loss', v: r.drawdown, color: 'var(--color-plum)' },
    { label: 'In and out', v: r.entryExit, color: 'var(--color-slate)' },
  ];
  const scale = Math.max(r.totalCost, r.expectedValue, 1);
  const positive = r.net >= 0;

  return (
    <div className="card grid overflow-hidden lg:grid-cols-[1.15fr_1fr]">
      <div className="space-y-5 p-5 sm:p-7">
        {title && <p className="eyebrow">Estimating · {title}</p>}
        {FIELDS.map((f) => {
          const t = toSlider(f, input[f.key]);
          return (
            <div key={f.key}>
              <div className="flex items-baseline justify-between gap-3">
                <label htmlFor={`est-${f.key}`} className="text-[15px]">
                  {f.label}
                  <span className="ml-2 hidden text-[12px] text-fog sm:inline">{f.hint}</span>
                </label>
                <input
                  aria-label={`${f.label} value`}
                  type="number"
                  inputMode="decimal"
                  className="tabular w-24 rounded-md border border-ink-700 bg-ink-950 px-2 py-1 text-right font-mono text-[13px] focus:border-copper focus:outline-none"
                  value={input[f.key]}
                  min={f.min}
                  max={f.max}
                  step={f.step}
                  onChange={(e) => set(f.key, Number(e.target.value))}
                />
              </div>
              <input
                id={`est-${f.key}`}
                type="range"
                className="range mt-1"
                min={0}
                max={1}
                step={0.001}
                value={Math.min(1, Math.max(0, t))}
                style={{ ['--fill' as string]: `${Math.min(100, Math.max(0, t * 100))}%` }}
                onChange={(e) => set(f.key, fromSlider(f, Number(e.target.value)))}
                aria-valuetext={fmt(f, input[f.key])}
              />
              {f.key === 'payout' && payoutHints && payoutHints.length > 0 && (
                <div className="mt-2 flex flex-wrap gap-2">
                  {payoutHints.map((h) => (
                    <button
                      key={h.label}
                      type="button"
                      onClick={() => set('payout', Math.round(h.value))}
                      className="rounded-full border border-ink-700 px-2.5 py-1 font-mono text-[11px] text-mist transition-colors hover:border-copper hover:text-bone"
                    >
                      {h.label} · {usd(h.value, { compact: true })}
                    </button>
                  ))}
                </div>
              )}
            </div>
          );
        })}
      </div>

      <div className="border-t border-ink-700 bg-ink-950/50 p-5 sm:p-7 lg:border-t-0 lg:border-l">
        <p className="eyebrow">Expected result</p>
        <p className={`mt-4 text-[52px] font-semibold leading-none tracking-[-0.04em] ${positive ? 'text-verdigris' : 'text-oxblood'}`}>
          {positive ? '+' : ''}
          {usd(r.net)}
        </p>
        <p className="mt-3 text-[15px] leading-relaxed text-mist">
          {r.breakEvenPayout === Infinity ? (
            'With zero odds, nothing pays.'
          ) : (
            <>
              Worth it if the allocation beats <span className="text-bone">{usd(r.breakEvenPayout)}</span>, or if your odds are above{' '}
              <span className="text-bone">{r.breakEvenOddsPct === Infinity ? '—' : `${Math.min(100, r.breakEvenOddsPct).toFixed(r.breakEvenOddsPct < 10 ? 1 : 0)}%`}</span>.
            </>
          )}
        </p>

        <div className="mt-8 space-y-5" role="img" aria-label={`Total cost ${usd(r.totalCost)}, expected value ${usd(r.expectedValue)}`}>
          <div>
            <div className="flex justify-between text-[14px]">
              <span className="text-mist">Total cost</span>
              <span className="font-mono">{usd(r.totalCost)}</span>
            </div>
            <div className="mt-2 flex h-3 gap-[2px] overflow-hidden rounded-[4px]" style={{ width: `${(r.totalCost / scale) * 100}%`, minWidth: r.totalCost > 0 ? 4 : 0 }}>
              {costParts
                .filter((p) => p.v > 0)
                .map((p) => (
                  <div key={p.label} style={{ flexGrow: p.v, background: p.color }} title={`${p.label}: ${usd(p.v)}`} />
                ))}
            </div>
          </div>
          <div>
            <div className="flex justify-between text-[14px]">
              <span className="text-mist">Expected value</span>
              <span className="font-mono">{usd(r.expectedValue)}</span>
            </div>
            <div className="mt-2 h-3 rounded-[4px] bg-verdigris" style={{ width: `${(r.expectedValue / scale) * 100}%`, minWidth: r.expectedValue > 0 ? 4 : 0 }} />
          </div>
        </div>

        <dl className="mt-8">
          {costParts.map((p) => (
            <div key={p.label} className="flex items-center justify-between border-t border-ink-800 py-2.5 text-[14px]">
              <dt className="flex items-center gap-2 text-mist">
                <span className="size-2 rounded-full" style={{ background: p.color }} />
                {p.label}
                {p.label === 'Gas' && <span className="font-mono text-[11px] text-fog">{int(r.txCount)} tx</span>}
              </dt>
              <dd className="font-mono">{usd(p.v, { cents: true })}</dd>
            </div>
          ))}
        </dl>
        <p className="mt-6 text-[12px] leading-relaxed text-fog">
          Expected value = odds × allocation. The odds and allocation are your guesses; the calculator only keeps the arithmetic honest.
        </p>
      </div>
    </div>
  );
}
