import { useEffect, useState } from 'react';

const reducedMotion = () => typeof window !== 'undefined' && Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);

/** Animates from 0 to `target` once `run` is true. Jumps straight there with reduced motion. */
export function useCountUp(target: number, run: boolean, ms = 1100): number {
  const [reduced] = useState(reducedMotion);
  const [value, setValue] = useState(0);
  useEffect(() => {
    if (!run || reduced) return;
    let raf = 0;
    const t0 = performance.now();
    const tick = (now: number) => {
      const p = Math.min(1, (now - t0) / ms);
      setValue(target * (1 - Math.pow(1 - p, 3)));
      if (p < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [target, run, ms, reduced]);
  if (!run) return 0;
  return reduced ? target : value;
}
