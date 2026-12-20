import type { Journey } from '../analysis/journey.ts';
import type { Session } from '../lib/session.ts';
import { shareText, shareUrl, xIntentUrl } from '../lib/share.ts';

export function XLogo({ size = 14 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="currentColor"
        d="M18.24 2.25h3.31l-7.23 8.26 8.5 11.24h-6.66l-5.21-6.82-5.97 6.82H1.67l7.73-8.84L1.25 2.25h6.83l4.71 6.23 5.45-6.23Zm-1.16 17.52h1.83L7.08 4.13H5.12l11.96 15.64Z"
      />
    </svg>
  );
}

/** Opens X's composer with the wallet's numbers and a link to its replay. */
export default function ShareOnX({ session, journey, className = 'btn btn-ghost' }: { session: Session; journey: Journey; className?: string }) {
  if (session.sample) return null;
  const href = xIntentUrl(shareText(session, journey), shareUrl(session, journey));
  return (
    <a className={className} href={href} target="_blank" rel="noopener noreferrer">
      <XLogo />
      Share on X
    </a>
  );
}
