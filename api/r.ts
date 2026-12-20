/**
 * Share links with a picture. The site routes on the URL hash, which link crawlers never see, so
 * every replay link used to preview with the same image. A share link is now
 * `/r/<wallet>?t=…` (rewritten here by vercel.json). Crawlers get a page whose og:image is this
 * wallet's card (`?img=1`, a 1200×630 PNG); people are sent straight on to the replay.
 *
 * The numbers ride in the link, so the card renders without a crawl or a database. Anyone could
 * hand-edit them; the replay the link opens always recomputes from the chain.
 */
import { ImageResponse } from '@vercel/og';
import { readFile } from 'node:fs/promises';

/** Must match src/analysis/archetype.ts (checked by a test). */
export const ARCHETYPES: Record<string, string> = {
  'night-shift': 'The Night Shift',
  early: 'Early',
  cartographer: 'The Cartographer',
  resident: 'The Resident',
  grinder: 'The Grinder',
  'long-game': 'The Long Game',
  tourist: 'The Tourist',
  minimalist: 'The Minimalist',
  regular: 'The Regular',
};

/** Must match ALL_TIERS in src/analysis/gas.ts (checked by a test). */
export const TIERS: Record<string, string> = {
  window: 'Window Shopper',
  pocket: 'Pocket Change',
  regular: 'Regular at the Pump',
  favorite: "Validator's Favorite Customer",
  patron: "Block Builder's Patron",
  whale: 'Gas Whale',
  'load-bearing': 'Load-Bearing Wallet',
};

export interface Card {
  input: string;
  label: string;
  txs: number;
  chains: number;
  gas: number;
  drops: number;
  claimed: number;
  archetype?: string;
  tier?: string;
  from?: number;
  to?: number;
  /** Transactions per year, first year first (drawn as rings). */
  years: number[];
}

const NAME = /^[a-z0-9-]{1,40}(\.[a-z0-9-]{1,40}){0,3}\.(eth|sol|stark)$/i;
const ADDRESS_PART = /^[A-Za-z0-9.:_-]{3,100}$/;

const int = (v: string | null, max: number) => {
  const n = Math.round(Number(v));
  return Number.isFinite(n) ? Math.min(Math.max(n, 0), max) : 0;
};

const short = (a: string) => (a.length > 14 ? `${a.slice(0, 6)}…${a.slice(-4)}` : a);

/** Reads and cleans the card from a share link's query. Null when the wallet part is unusable. */
export function parseCard(q: URLSearchParams): Card | null {
  const input = (q.get('input') ?? '').trim();
  const parts = input.split(',').filter(Boolean);
  if (!parts.length || parts.length > 10 || !parts.every((p) => ADDRESS_PART.test(p))) return null;
  const n = q.get('n') ?? '';
  const label = parts.length > 1 ? `${parts.length} wallets` : NAME.test(n) ? n.toLowerCase() : NAME.test(parts[0]) ? parts[0].toLowerCase() : short(parts[0]);
  const [from, to] = (q.get('y') ?? '').split('-').map((x) => int(x, 2100));
  const years = (q.get('ys') ?? '')
    .split('.')
    .filter(Boolean)
    .slice(0, 30)
    .map((x) => int(x, 1e8));
  const a = q.get('a') ?? '';
  const r = q.get('r') ?? '';
  return {
    input: parts.join(','),
    label,
    txs: int(q.get('t'), 1e8),
    chains: int(q.get('c'), 200),
    gas: int(q.get('g'), 1e10),
    drops: int(q.get('d'), 500),
    claimed: int(q.get('v'), 1e11),
    archetype: ARCHETYPES[a] ? a : undefined,
    tier: TIERS[r] ? r : undefined,
    from: from >= 2009 ? from : undefined,
    to: to >= 2009 && (!from || to >= from) ? to : undefined,
    years,
  };
}

/** The card's own query, normalised (so equal cards share one cached image). */
export function cardQuery(c: Card): string {
  const p = new URLSearchParams({ input: c.input });
  if (NAME.test(c.label) && c.label !== c.input.toLowerCase()) p.set('n', c.label);
  p.set('t', String(c.txs));
  p.set('c', String(c.chains));
  p.set('g', String(c.gas));
  p.set('d', String(c.drops));
  if (c.claimed) p.set('v', String(c.claimed));
  if (c.archetype) p.set('a', c.archetype);
  if (c.tier) p.set('r', c.tier);
  if (c.from) p.set('y', `${c.from}-${c.to ?? c.from}`);
  if (c.years.length) p.set('ys', c.years.join('.'));
  return p.toString();
}

const num = (n: number) => n.toLocaleString('en-US');
const money = (n: number) => (n >= 100_000 ? `$${(n / 1000).toFixed(0)}k` : `$${num(n)}`);

export function describe(c: Card): { title: string; description: string } {
  const since = c.from ? ` since ${c.from}` : '';
  const bits = [`${num(c.txs)} transactions across ${num(c.chains)} chain${c.chains === 1 ? '' : 's'}${since}`];
  if (c.gas) bits.push(`${money(c.gas)} on gas`);
  bits.push(`${num(c.drops)} airdrop${c.drops === 1 ? '' : 's'} caught`);
  const who = c.archetype ? `${c.label}: ${ARCHETYPES[c.archetype]}` : c.label;
  return { title: `${who} · TrackDrop`, description: `${bits.join(', ')}.` };
}

const esc = (s: string) => s.replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch]!);

export function page(c: Card, origin: string): string {
  const { title, description } = describe(c);
  const q = cardQuery(c);
  const image = `${origin}/api/r?${q}&img=1`;
  const target = `${origin}/#/w/${encodeURIComponent(c.input)}/play`;
  return `<!doctype html>
<html lang="en"><head>
<meta charset="utf-8">
<title>${esc(title)}</title>
<meta name="description" content="${esc(description)}">
<meta property="og:type" content="website">
<meta property="og:site_name" content="TrackDrop">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(description)}">
<meta property="og:url" content="${esc(`${origin}/r/${encodeURIComponent(c.input)}?${q}`)}">
<meta property="og:image" content="${esc(image)}">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="${esc(title)}">
<meta name="twitter:description" content="${esc(description)}">
<meta name="twitter:image" content="${esc(image)}">
<meta http-equiv="refresh" content="0; url=${esc(target)}">
<style>body{background:#090f13;color:#eee7db;font:16px system-ui;display:grid;place-items:center;height:100vh;margin:0}a{color:#ee955c}</style>
</head><body><a href="${esc(target)}">Open the replay</a>
<script>location.replace(${JSON.stringify(target)})</script>
</body></html>`;
}

/* ---------- the card ---------- */

type Node = { type: string; props: Record<string, unknown> };
const h = (type: string, style: Record<string, unknown>, ...children: (Node | string)[]): Node => ({
  type,
  props: { style: type === 'div' ? { display: 'flex', ...style } : style, children: children.length === 1 ? children[0] : children },
});

const C = { ink: '#090f13', bone: '#eee7db', mist: '#9aa8a8', fog: '#6c7779', line: '#263033', copper: '#ee955c', series: ['#d4804a', '#3ead98'] };

function rings(years: number[], size: number): Node {
  const ys = years.length ? years : [1];
  const max = Math.max(1, ...ys);
  const r0 = size * 0.08;
  const step = (size / 2 - r0 - 6) / ys.length;
  const circles: Node[] = ys.map((t, i) => {
    const r = r0 + step * (i + 0.5);
    const w = t === 0 ? 1 : 1.5 + (step - 3) * Math.sqrt(t / max);
    return {
      type: 'circle',
      props: {
        cx: size / 2,
        cy: size / 2,
        r,
        fill: 'none',
        stroke: t === 0 ? C.line : C.series[i % 2],
        'stroke-opacity': t === 0 ? 1 : 0.35 + 0.65 * Math.sqrt(t / max),
        'stroke-width': w,
      },
    };
  });
  circles.push({ type: 'circle', props: { cx: size / 2, cy: size / 2, r: r0 * 0.45, fill: C.bone } });
  return { type: 'svg', props: { width: size, height: size, viewBox: `0 0 ${size} ${size}`, children: circles } };
}

function stat(label: string, value: string): Node {
  return h(
    'div',
    { flexDirection: 'column', marginRight: 44 },
    h('div', { fontFamily: 'Geist Mono', fontSize: 17, color: C.fog, letterSpacing: 1.5 }, label.toUpperCase()),
    h('div', { fontSize: 46, fontWeight: 600, marginTop: 6, letterSpacing: -1 }, value),
  );
}

export function cardTree(c: Card): Node {
  const span = c.from ? (c.to && c.to !== c.from ? `${c.from} – ${c.to}` : String(c.from)) : '';
  // The image engine sizes boxes without their padding, so the margin sits on an inner frame.
  return h(
    'div',
    {
      width: 1200,
      height: 630,
      backgroundColor: C.ink,
      backgroundImage: 'radial-gradient(circle at 88% 8%, #33200f 0%, #090f13 58%)',
      color: C.bone,
      fontFamily: 'Geist',
    },
    h(
      'div',
      { flexGrow: 1, margin: '52px 60px', justifyContent: 'space-between' },
      h(
        'div',
        { flexDirection: 'column', justifyContent: 'space-between', width: 640 },
        h(
          'div',
          { alignItems: 'baseline' },
          h('div', { fontFamily: 'Instrument Serif', fontSize: 38, marginRight: 24 }, 'TrackDrop'),
          h('div', { fontFamily: 'Geist Mono', fontSize: 22, color: C.mist }, span),
        ),
        h(
          'div',
          { flexDirection: 'column' },
          h('div', { fontFamily: 'Geist Mono', fontSize: 28, color: C.mist }, c.label),
          h('div', { fontFamily: 'Instrument Serif', fontSize: 92, lineHeight: 1, color: C.copper, marginTop: 10 }, c.archetype ? ARCHETYPES[c.archetype] : 'Onchain replay'),
          h('div', { fontSize: 28, marginTop: 14, color: C.bone }, c.tier ? `Gas tier: ${TIERS[c.tier]}` : ' '),
        ),
        h('div', {}, stat('Transactions', num(c.txs)), stat('Chains', num(c.chains)), stat('Gas', money(c.gas)), stat('Drops', num(c.drops))),
      ),
      h(
        'div',
        { flexDirection: 'column', alignItems: 'center', justifyContent: 'space-between' },
        rings(c.years, 380),
        h('div', { fontFamily: 'Geist Mono', fontSize: 20, color: C.fog }, 'trackdrop.xyz'),
      ),
    ),
  );
}

let fonts: Promise<{ name: string; data: ArrayBuffer; weight: 400 | 600; style: 'normal' }[]> | undefined;
function loadFonts() {
  const file = (f: string) => readFile(new URL(`./_fonts/${f}`, import.meta.url)).then((b) => b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer);
  fonts ??= Promise.all([
    file('geist-latin-400-normal.woff').then((data) => ({ name: 'Geist', data, weight: 400 as const, style: 'normal' as const })),
    file('geist-latin-600-normal.woff').then((data) => ({ name: 'Geist', data, weight: 600 as const, style: 'normal' as const })),
    file('geist-mono-latin-400-normal.woff').then((data) => ({ name: 'Geist Mono', data, weight: 400 as const, style: 'normal' as const })),
    file('instrument-serif-latin-400-normal.woff').then((data) => ({ name: 'Instrument Serif', data, weight: 400 as const, style: 'normal' as const })),
  ]);
  fonts.catch(() => (fonts = undefined));
  return fonts;
}

export async function GET(request: Request): Promise<Response> {
  const url = new URL(request.url);
  const card = parseCard(url.searchParams);
  if (!card) return Response.redirect(`${url.origin}/`, 302);
  if (url.searchParams.get('img') === '1') {
    const res = new ImageResponse(cardTree(card) as unknown as ConstructorParameters<typeof ImageResponse>[0], { width: 1200, height: 630, fonts: await loadFonts() });
    res.headers.set('cache-control', 'public, max-age=31536000, immutable');
    return res;
  }
  return new Response(page(card, url.origin), {
    headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'public, s-maxage=86400, stale-while-revalidate=604800' },
  });
}
