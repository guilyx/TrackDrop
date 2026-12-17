/**
 * Chart colours. Categorical order is fixed and was validated for protan/deutan separation
 * and contrast against the ink-900 surface (adjacent pairs ΔE ≥ 10, normal vision ΔE ≥ 20).
 * Colour follows rank within one wallet's view and never changes after load.
 */
export const SERIES = ['#d4804a', '#3ead98', '#9674bb', '#b8963f', '#6694d2', '#c76171'] as const;
export const OTHER = '#4a565b';

/** Sequential copper ramp for magnitude (dark → bright on a dark surface). */
export const RAMP = ['#6f3f22', '#93532c', '#b76935', '#d98348', '#f3a768'] as const;
export const EMPTY = '#172023';

export const seriesColor = (i: number) => (i < SERIES.length ? SERIES[i] : OTHER);

export function rampColor(value: number, max: number): string {
  if (value <= 0 || max <= 0) return EMPTY;
  const t = Math.sqrt(value / max);
  return RAMP[Math.min(RAMP.length - 1, Math.floor(t * RAMP.length))];
}
