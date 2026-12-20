export function Stat({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return (
    <div className="border-t border-ink-700 pt-4">
      <p className="eyebrow">{label}</p>
      <p className="mt-3 text-[34px] font-semibold leading-none tracking-[-0.03em] sm:text-[40px]">{value}</p>
      {sub && <p className="mt-2 font-mono text-[12px] text-fog">{sub}</p>}
    </div>
  );
}

export function Section({ eyebrow, title, children, aside }: { eyebrow: string; title: string; children: React.ReactNode; aside?: React.ReactNode }) {
  return (
    <section className="mt-20">
      <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="eyebrow">{eyebrow}</p>
          <h2 className="mt-3 font-display text-[38px] leading-none sm:text-[44px]">{title}</h2>
        </div>
        {aside}
      </div>
      {children}
    </section>
  );
}
