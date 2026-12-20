import { useState } from 'react';
import type { Session } from '../lib/session.ts';
import type { Journey } from '../analysis/journey.ts';
import { renderShareCard } from '../lib/shareCard.ts';
import { go } from '../lib/router.ts';
import { shareUrl } from '../lib/share.ts';
import ShareOnX from '../components/ShareOnX.tsx';

export default function ShareActions({ session, journey, onClose }: { session: Session; journey: Journey; onClose: () => void }) {
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const caught = (session.airdrops ?? []).filter((r) => r.status === 'claimed').length;
  const input = session.sample ? 'sample' : session.input;

  const save = async () => {
    setBusy(true);
    try {
      const many = (session.addresses?.length ?? 0) > 1 ? `${session.addresses!.length} wallets` : undefined;
      const blob = await renderShareCard(journey, { name: many ?? session.ens, caught, sample: session.sample });
      const file = new File([blob], `trackdrop-${(session.ens ?? session.address ?? 'wallet').slice(0, 12)}.png`, { type: 'image/png' });
      if (navigator.canShare?.({ files: [file] }) && matchMedia('(pointer: coarse)').matches) {
        await navigator.share({ files: [file], title: 'TrackDrop' });
      } else {
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = file.name;
        a.click();
        setTimeout(() => URL.revokeObjectURL(url), 2000);
      }
    } catch {
      /* user cancelled the share sheet */
    } finally {
      setBusy(false);
    }
  };

  const copy = async () => {
    const url = shareUrl(session, journey);
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      /* clipboard blocked */
    }
  };

  return (
    <div data-interactive className="animate-rise space-y-3 [animation-delay:200ms]">
      {!session.sample && <ShareOnX session={session} journey={journey} className="btn btn-primary w-full justify-center" />}
      <div className="grid grid-cols-2 gap-3">
        <button type="button" className={session.sample ? 'btn btn-primary' : 'btn btn-ghost'} onClick={save} disabled={busy}>
          {busy ? 'Rendering…' : 'Save image'}
        </button>
        <button type="button" className="btn btn-ghost" onClick={copy}>
          {copied ? 'Copied' : 'Copy link'}
        </button>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <button type="button" className="btn btn-ghost" onClick={onClose}>
          Full ledger
        </button>
        <button
          type="button"
          className="btn btn-ghost"
          onClick={() => {
            onClose();
            go({ name: 'hunt', input });
          }}
        >
          What's left to farm
        </button>
      </div>
    </div>
  );
}
