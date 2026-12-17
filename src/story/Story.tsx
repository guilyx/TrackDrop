import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import type { Session } from '../lib/session.ts';
import { buildSlides, type SlideDef } from './slides.tsx';
import { Mark } from '../components/Logo.tsx';
import { shortAddr } from '../lib/format.ts';

export default function Story({ session, onClose }: { session: Session; onClose: () => void }) {
  const slides = useMemo(() => buildSlides(session, onClose), [session, onClose]);
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const [held, setHeld] = useState(false);
  const progressRef = useRef<HTMLDivElement>(null);
  const elapsed = useRef(0);
  const pressAt = useRef(0);

  const slide: SlideDef | undefined = slides[index];
  const last = index === slides.length - 1;

  const next = useCallback(() => {
    elapsed.current = 0;
    setIndex((i) => Math.min(slides.length - 1, i + 1));
  }, [slides.length]);
  const prev = useCallback(() => {
    elapsed.current = 0;
    setIndex((i) => Math.max(0, i - 1));
  }, []);

  // Drive the progress bar and auto-advance.
  useEffect(() => {
    if (!slide) return;
    let raf = 0;
    let lastT = performance.now();
    const tick = (t: number) => {
      const dt = t - lastT;
      lastT = t;
      if (!paused && !held && !last) elapsed.current += dt;
      const p = last ? 1 : Math.min(1, elapsed.current / slide.duration);
      if (progressRef.current) progressRef.current.style.transform = `scaleX(${p})`;
      if (p >= 1 && !last) next();
      else raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [slide, paused, held, last, next]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'ArrowRight' || e.key === ' ') {
        e.preventDefault();
        next();
      } else if (e.key === 'ArrowLeft') prev();
      else if (e.key === 'Escape') onClose();
      else if (e.key.toLowerCase() === 'p') setPaused((p) => !p);
    };
    window.addEventListener('keydown', onKey);
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = prevOverflow;
    };
  }, [next, prev, onClose]);

  if (!slide) return null;

  const isInteractive = (el: EventTarget | null) => el instanceof Element && Boolean(el.closest('a,button,[data-interactive]'));

  return createPortal(
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-ink-950" role="dialog" aria-modal="true" aria-label="Your replay">
      {/* Ambient backdrop on wide screens: the slide's own glow, blurred. */}
      <div className="absolute inset-0 opacity-60 blur-3xl transition-[background] duration-700" style={{ background: slide.glow }} aria-hidden="true" />
      <div
        className="grain relative flex h-dvh w-full select-none flex-col overflow-hidden bg-ink-950 sm:h-[min(92dvh,860px)] sm:w-auto sm:aspect-[9/16] sm:rounded-[28px] sm:border sm:border-ink-700 sm:shadow-2xl sm:shadow-black/60"
        onPointerDown={(e) => {
          if (isInteractive(e.target)) return;
          pressAt.current = performance.now();
          setHeld(true);
        }}
        onPointerUp={(e) => {
          if (isInteractive(e.target)) return;
          setHeld(false);
          const tap = performance.now() - pressAt.current < 260;
          if (!tap) return;
          const rect = e.currentTarget.getBoundingClientRect();
          if (e.clientX - rect.left < rect.width / 3) prev();
          else next();
        }}
        onPointerLeave={() => setHeld(false)}
        onPointerCancel={() => setHeld(false)}
      >
        <div className="absolute inset-0 transition-[background] duration-700" style={{ background: slide.glow }} aria-hidden="true" />

        <div className="relative z-10 px-4 pt-[max(14px,env(safe-area-inset-top))] sm:px-5 sm:pt-5">
          <div className="flex gap-1" aria-hidden="true">
            {slides.map((s, i) => (
              <div key={s.id} className="h-[3px] flex-1 overflow-hidden rounded-full bg-bone/15">
                {i < index && <div className="h-full w-full bg-bone" />}
                {i === index && <div ref={progressRef} className="h-full w-full origin-left bg-bone" style={{ transform: 'scaleX(0)' }} />}
              </div>
            ))}
          </div>
          <div className="mt-3 flex items-center gap-2 text-[13px] text-mist">
            <Mark size={18} />
            <span className="font-mono">
              {(session.addresses?.length ?? 0) > 1 ? `${session.addresses!.length} wallets` : session.ens ?? shortAddr(session.address ?? '')}
            </span>
            {session.sample && <span className="rounded-full border border-ink-600 px-2 py-0.5 font-mono text-[10px] uppercase tracking-wider">Sample</span>}
            <span className="ml-auto" />
            <IconButton label={paused ? 'Play' : 'Pause'} onClick={() => setPaused((p) => !p)}>
              {paused ? <path d="M8 5v14l11-7z" fill="currentColor" stroke="none" /> : <path d="M8 5v14M16 5v14" />}
            </IconButton>
            <IconButton label="Close" onClick={onClose}>
              <path d="M6 6l12 12M18 6L6 18" />
            </IconButton>
          </div>
        </div>

        <div key={slide.id} className="relative z-10 flex min-h-0 flex-1 flex-col px-6 pt-6 pb-[max(24px,env(safe-area-inset-bottom))] sm:px-8 sm:pb-8">
          {slide.render()}
        </div>

        <p className="sr-only" aria-live="polite">
          Card {index + 1} of {slides.length}
        </p>
      </div>
    </div>,
    document.body,
  );
}

function IconButton({ label, onClick, children }: { label: string; onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      title={label}
      className="grid size-8 place-items-center rounded-full text-bone/80 transition-colors hover:bg-bone/10 hover:text-bone"
    >
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
        {children}
      </svg>
    </button>
  );
}
