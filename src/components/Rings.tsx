import { SERIES } from '../lib/palette.ts';
import type { YearStats } from '../analysis/journey.ts';

/**
 * Growth rings: one ring per year, from the first year at the centre outwards.
 * Ring weight follows that year's transaction count.
 */
export default function Rings({ years, size = 320, animate = true }: { years: YearStats[]; size?: number; animate?: boolean }) {
  const max = Math.max(1, ...years.map((y) => y.txs));
  const n = Math.max(1, years.length);
  const r0 = size * 0.08;
  const step = (size / 2 - r0 - 6) / n;
  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} role="img" aria-label={`${n} rings, one per year`}>
      {years.map((y, i) => {
        const r = r0 + step * (i + 0.5);
        const w = y.txs === 0 ? 1 : 1.5 + (step - 3) * Math.sqrt(y.txs / max);
        const color = y.txs === 0 ? 'var(--color-ink-700)' : SERIES[i % 2 === 0 ? 0 : 1];
        const len = 2 * Math.PI * r;
        return (
          <circle
            key={y.year}
            cx={size / 2}
            cy={size / 2}
            r={r}
            fill="none"
            stroke={color}
            strokeOpacity={y.txs === 0 ? 1 : 0.35 + 0.65 * Math.sqrt(y.txs / max)}
            strokeWidth={w}
            strokeDasharray={animate ? `${len} ${len}` : undefined}
            style={
              animate
                ? {
                    strokeDashoffset: len,
                    animation: `ring-draw 1400ms cubic-bezier(0.2,0.7,0.1,1) ${120 + i * 140}ms forwards`,
                    transform: 'rotate(-90deg)',
                    transformOrigin: 'center',
                  }
                : undefined
            }
          />
        );
      })}
      <circle cx={size / 2} cy={size / 2} r={r0 * 0.45} fill="var(--color-bone)" />
    </svg>
  );
}
