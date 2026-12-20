import type { Journey } from '../analysis/journey.ts';
import type { Session } from './session.ts';
import { usd, int } from './format.ts';
import { buildGasReport, tierFor } from '../analysis/gas.ts';
import type { AirdropResult } from '../analysis/airdrops.ts';

/** Public link to a wallet's replay. */
export function replayUrl(input: string): string {
  return `${location.origin}${location.pathname}#/w/${encodeURIComponent(input)}/play`;
}

/** Only Vercel serves /r/ share links (api/r.ts); elsewhere (GitHub Pages, local dev) links stay on the hash. */
const PREVIEWS = typeof location !== 'undefined' && /(^|\.)trackdrop\.xyz$|\.vercel\.app$/.test(location.hostname);

/** The numbers a share link carries, so its preview card renders without a crawl. */
export function cardParams(j: Journey, airdrops: AirdropResult[] = [], name?: string): URLSearchParams {
  const caught = airdrops.filter((r) => r.status === 'claimed');
  const p = new URLSearchParams();
  if (name) p.set('n', name);
  p.set('t', String(j.totalTxs));
  p.set('c', String(j.chains.length));
  p.set('g', String(Math.round(j.gasUsd)));
  p.set('d', String(caught.length));
  const claimed = Math.round(caught.reduce((s, r) => s + (r.claimUsd ?? 0), 0));
  if (claimed) p.set('v', String(claimed));
  p.set('a', j.archetype.id);
  p.set('r', tierFor(j.gasUsd).id);
  if (j.years.length) {
    p.set('y', `${j.years[0].year}-${j.years[j.years.length - 1].year}`);
    p.set('ys', j.years.map((y) => y.txs).join('.'));
  }
  return p;
}

/** The link to share: one with a preview card where the host can serve it, else the plain replay link. */
export function shareUrl(session: Session, j?: Journey): string {
  if (session.sample || !j || !PREVIEWS) return replayUrl(session.sample ? 'sample' : session.input);
  const single = (session.addresses?.length ?? 1) === 1;
  const p = cardParams(j, session.airdrops, single ? session.ens : undefined);
  return `${location.origin}/r/${encodeURIComponent(session.input)}?${p}`;
}

/** The post text: plain numbers, no hashtags. */
export function shareText(session: Session, j: Journey): string {
  const caught = (session.airdrops ?? []).filter((r) => r.status === 'claimed');
  const atClaim = caught.reduce((s, r) => s + (r.claimUsd ?? 0), 0);
  const since = j.years[0]?.year;
  const parts = [`${int(j.totalTxs)} transactions across ${int(j.chains.length)} chain${j.chains.length === 1 ? '' : 's'}${since ? ` since ${since}` : ''}`];
  if (j.gasUsd >= 1) parts.push(`${usd(j.gasUsd, { compact: true })} in gas`);
  if (caught.length) parts.push(`${int(caught.length)} airdrop${caught.length === 1 ? '' : 's'} caught${atClaim >= 1 ? ` (${usd(atClaim, { compact: true })} at claim)` : ''}`);
  const tier = session.data && session.gas ? buildGasReport(session.data, session.gas)?.tier : undefined;
  const lines = [`${parts.join(', ')}.`, j.archetype.title + '.'];
  if (tier) lines.push(`Gas tier: ${tier.name}.`);
  return `${lines.join('\n')}\n\nMy onchain replay on TrackDrop:`;
}

export function xIntentUrl(text: string, url: string): string {
  return `https://x.com/intent/tweet?text=${encodeURIComponent(text)}&url=${encodeURIComponent(url)}`;
}
