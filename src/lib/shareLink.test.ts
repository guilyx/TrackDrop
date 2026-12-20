import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { ARCHETYPES, TIERS, cardQuery, describe as describeCard, page, parseCard } from '../../api/r.ts';
import { ALL_TIERS } from '../analysis/gas.ts';
import { buildJourney } from '../analysis/journey.ts';
import { cardParams } from './share.ts';
import type { Tx } from '../analysis/types.ts';

const q = (s: string) => new URLSearchParams(s);

describe('share link card', () => {
  it('reads a normal link', () => {
    const c = parseCard(q('input=nick.eth&t=1054&c=3&g=27461&d=8&v=55366&a=resident&r=whale&y=2019-2026&ys=40.212.300'))!;
    expect(c).toMatchObject({ input: 'nick.eth', label: 'nick.eth', txs: 1054, chains: 3, gas: 27461, drops: 8, claimed: 55366, archetype: 'resident', tier: 'whale', from: 2019, to: 2026, years: [40, 212, 300] });
    expect(describeCard(c).description).toBe('1,054 transactions across 3 chains since 2019, $27,461 on gas, 8 airdrops caught.');
  });

  it('labels addresses, names and wallet sets', () => {
    const addr = '0x5a3e000000000000000000000000000000c0ffee';
    expect(parseCard(q(`input=${addr}`))!.label).toBe('0x5a3e…ffee');
    expect(parseCard(q(`input=${addr}&n=Vitalik.eth`))!.label).toBe('vitalik.eth');
    expect(parseCard(q(`input=${addr}&n=<b>hi</b>`))!.label).toBe('0x5a3e…ffee');
    expect(parseCard(q(`input=${addr},So1anaAddre55111111111111111111111111111111&n=x.eth`))!.label).toBe('2 wallets');
  });

  it('rejects junk and clamps numbers', () => {
    expect(parseCard(q('input=<script>'))).toBeNull();
    expect(parseCard(q(''))).toBeNull();
    const c = parseCard(q('input=nick.eth&t=-4&c=9999&g=abc&a=hacker&r=god&y=1990-2026&ys=1.x.3'))!;
    expect(c).toMatchObject({ txs: 0, chains: 200, gas: 0, archetype: undefined, tier: undefined, from: undefined, years: [1, 0, 3] });
  });

  it('round-trips through its own query', () => {
    const c = parseCard(q('input=0x5a3e000000000000000000000000000000c0ffee&n=me.eth&t=5&c=1&g=2&d=0&a=early&r=window&y=2024-2024&ys=5'))!;
    expect(parseCard(q(cardQuery(c)))).toEqual(c);
  });

  it('escapes the crawler page and points it at the image and the replay', () => {
    const c = parseCard(q('input=nick.eth&t=1&c=1&g=1&d=0'))!;
    const html = page({ ...c, label: '"><script>x</script>' }, 'https://trackdrop.xyz');
    expect(html).not.toContain('<script>x');
    expect(html).toContain('property="og:image" content="https://trackdrop.xyz/api/r?input=nick.eth&amp;');
    expect(html).toContain('img=1"');
    expect(html).toContain('location.replace("https://trackdrop.xyz/#/w/nick.eth/play")');
  });

  it('uses the same archetype and tier names as the app', () => {
    const src = readFileSync(new URL('../analysis/archetype.ts', import.meta.url), 'utf8');
    const pairs = Object.fromEntries([...src.matchAll(/id: '([a-z-]+)',\s*\n\s*title: '([^']+)'/g)].map((m) => [m[1], m[2]]));
    expect(pairs).toEqual(ARCHETYPES);
    expect(Object.fromEntries(ALL_TIERS.map((t) => [t.id, t.name]))).toEqual(TIERS);
  });

  it('carries a journey into a card', () => {
    const tx = (iso: string, fee: number): Tx => ({ hash: iso, ts: Date.parse(iso) / 1000, block: 1, from: '0xaa', to: '0xbb', value: 0, fee, method: '0x', failed: false });
    const j = buildJourney(
      { address: '0xaa', fetchedAt: Date.parse('2026-12-01'), chains: [{ chainId: 1, status: 'done', txs: [tx('2021-03-01', 0.1), tx('2023-05-01', 0.2)], received: 0 }] },
      { at: () => 1000, current: () => 1000 },
    )!;
    const c = parseCard(new URLSearchParams(`input=0xaa00000000000000000000000000000000000000&${cardParams(j, [], 'me.eth')}`))!;
    expect(c).toMatchObject({ label: 'me.eth', txs: 2, chains: 1, gas: 300, drops: 0, tier: 'regular', archetype: j.archetype.id, from: 2021, to: 2023, years: [1, 0, 1] });
  });
});
