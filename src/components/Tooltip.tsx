import { useState, type ReactNode } from 'react';

export interface Tip {
  x: number;
  y: number;
  content: ReactNode;
}

/** Hover/focus tooltip positioned relative to a chart container. */
export function useTip() {
  const [tip, setTip] = useState<Tip | null>(null);
  const node = tip ? (
    <div
      role="status"
      className="pointer-events-none absolute z-20 -translate-x-1/2 -translate-y-[calc(100%+10px)] whitespace-nowrap rounded-lg border border-ink-600 bg-ink-850 px-3 py-2 text-[13px] shadow-xl shadow-black/40"
      style={{ left: tip.x, top: tip.y }}
    >
      {tip.content}
    </div>
  ) : null;
  return { tip, setTip, node };
}

/** Coordinates of `el`'s top-centre relative to `container`. */
export function anchor(el: Element, container: Element | null): { x: number; y: number } {
  const r = el.getBoundingClientRect();
  const c = container?.getBoundingClientRect() ?? { left: 0, top: 0 };
  return { x: r.left - c.left + r.width / 2, y: r.top - c.top };
}
