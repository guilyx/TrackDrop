export function Mark({ size = 22 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden="true">
      <path
        d="M16 3.5C16 3.5 6.5 13.8 6.5 19.5a9.5 9.5 0 0 0 19 0C25.5 13.8 16 3.5 16 3.5Z"
        fill="none"
        stroke="var(--color-copper)"
        strokeWidth="2"
        strokeLinejoin="round"
      />
      <circle cx="16" cy="19.5" r="4.8" fill="none" stroke="var(--color-verdigris)" strokeWidth="1.8" />
      <circle cx="16" cy="19.5" r="1.7" fill="var(--color-bone)" />
    </svg>
  );
}

export function Wordmark() {
  return (
    <span className="inline-flex items-center gap-2">
      <Mark />
      <span className="font-display text-[22px] leading-none tracking-tight">TrackDrop</span>
    </span>
  );
}
