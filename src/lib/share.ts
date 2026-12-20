import type { Journey } from '../analysis/journey.ts';
import type { Session } from './session.ts';
import { usd, int } from './format.ts';
import { buildGasReport } from '../analysis/gas.ts';

/** Public link to a wallet's replay. */
export function replayUrl(input: string): string {
  return `${location.origin}${location.pathname}#/w/${encodeURIComponent(input)}/play`;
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
