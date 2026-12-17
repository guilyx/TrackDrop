import type { Journey } from '../analysis/journey.ts';
import { CHAIN_BY_ID } from './chains.ts';
import { SERIES, OTHER } from './palette.ts';
import { int, shortAddr, usd } from './format.ts';

const W = 1080;
const H = 1350;
const C = {
  ink: '#090f13',
  line: '#263033',
  bone: '#eee7db',
  mist: '#9aa8a8',
  fog: '#6c7779',
  copper: '#db8650',
  copperBright: '#ee955c',
  verdigris: '#50af9b',
};
const SERIF = '"Instrument Serif", Georgia, serif';
const SANS = '"Geist Variable", system-ui, sans-serif';
const MONO = '"Geist Mono Variable", ui-monospace, monospace';

async function fontsReady() {
  try {
    await Promise.all([
      document.fonts.load(`400 96px ${SERIF}`),
      document.fonts.load(`italic 400 96px ${SERIF}`),
      document.fonts.load(`600 88px ${SANS}`),
      document.fonts.load(`400 22px ${MONO}`),
    ]);
  } catch {
    /* draw with fallbacks */
  }
}

function glow(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, rgb: string, a: number) {
  const g = ctx.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, `rgba(${rgb},${a})`);
  g.addColorStop(1, `rgba(${rgb},0)`);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);
}

function grain(ctx: CanvasRenderingContext2D) {
  const img = ctx.getImageData(0, 0, W, H);
  const d = img.data;
  let seed = 7;
  for (let i = 0; i < d.length; i += 4) {
    seed = (seed * 16807) % 2147483647;
    const n = ((seed / 2147483647) - 0.5) * 14;
    d[i] += n;
    d[i + 1] += n;
    d[i + 2] += n;
  }
  ctx.putImageData(img, 0, 0);
}

function mark(ctx: CanvasRenderingContext2D, x: number, y: number, s: number) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(s / 32, s / 32);
  ctx.lineWidth = 2;
  ctx.strokeStyle = C.copper;
  ctx.lineJoin = 'round';
  ctx.stroke(new Path2D('M16 3.5C16 3.5 6.5 13.8 6.5 19.5a9.5 9.5 0 0 0 19 0C25.5 13.8 16 3.5 16 3.5Z'));
  ctx.strokeStyle = C.verdigris;
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.arc(16, 19.5, 4.8, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = C.bone;
  ctx.beginPath();
  ctx.arc(16, 19.5, 1.7, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function rings(ctx: CanvasRenderingContext2D, j: Journey, cx: number, cy: number, size: number) {
  const max = Math.max(1, ...j.years.map((y) => y.txs));
  const n = Math.max(1, j.years.length);
  const r0 = size * 0.08;
  const step = (size / 2 - r0 - 6) / n;
  j.years.forEach((y, i) => {
    const r = r0 + step * (i + 0.5);
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    if (y.txs === 0) {
      ctx.strokeStyle = C.line;
      ctx.globalAlpha = 1;
      ctx.lineWidth = 2;
    } else {
      const t = Math.sqrt(y.txs / max);
      ctx.strokeStyle = SERIES[i % 2 === 0 ? 0 : 1];
      ctx.globalAlpha = 0.35 + 0.65 * t;
      ctx.lineWidth = 3 + (step - 6) * t;
    }
    ctx.stroke();
  });
  ctx.globalAlpha = 1;
  ctx.fillStyle = C.bone;
  ctx.beginPath();
  ctx.arc(cx, cy, r0 * 0.45, 0, Math.PI * 2);
  ctx.fill();
}

function wrap(ctx: CanvasRenderingContext2D, text: string, maxW: number): string[] {
  const words = text.split(' ');
  const lines: string[] = [];
  let line = '';
  for (const w of words) {
    const test = line ? `${line} ${w}` : w;
    if (ctx.measureText(test).width > maxW && line) {
      lines.push(line);
      line = w;
    } else line = test;
  }
  if (line) lines.push(line);
  return lines;
}

export async function renderShareCard(j: Journey, opts: { name?: string; caught: number; sample?: boolean }): Promise<Blob> {
  await fontsReady();
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = C.ink;
  ctx.fillRect(0, 0, W, H);
  glow(ctx, W * 0.95, H * 1.02, 820, '219,134,80', 0.32);
  glow(ctx, 0, 0, 640, '80,175,155', 0.16);

  const y0 = j.years[0].year;
  const y1 = j.years[j.years.length - 1].year;
  const range = y0 === y1 ? String(y0) : `${y0}–${y1}`;

  // Header
  mark(ctx, 80, 74, 52);
  ctx.fillStyle = C.bone;
  ctx.font = `400 44px ${SERIF}`;
  ctx.textBaseline = 'alphabetic';
  ctx.fillText('TrackDrop', 146, 116);
  ctx.font = `400 24px ${MONO}`;
  ctx.fillStyle = C.mist;
  ctx.textAlign = 'right';
  ctx.fillText(range, W - 80, 112);
  ctx.textAlign = 'left';

  // Rings
  rings(ctx, j, 790, 420, 440);

  // Title block
  ctx.font = `400 22px ${MONO}`;
  ctx.fillStyle = C.mist;
  ctx.fillText(opts.name ?? shortAddr(j.address), 80, 250);
  ctx.font = `italic 400 92px ${SERIF}`;
  ctx.fillStyle = C.copperBright;
  const lines = wrap(ctx, j.archetype.title, 520);
  lines.slice(0, 3).forEach((l, i) => ctx.fillText(l, 80, 350 + i * 92));
  ctx.font = `400 30px ${SANS}`;
  ctx.fillStyle = C.bone;
  wrap(ctx, j.archetype.line, 520)
    .slice(0, 4)
    .forEach((l, i) => ctx.fillText(l, 80, 350 + lines.slice(0, 3).length * 92 + 20 + i * 42));

  // Stats grid
  const stats: [string, string][] = [
    ['TRANSACTIONS', int(j.totalTxs)],
    ['CHAINS', int(j.chains.length)],
    ['SPENT ON GAS', usd(j.gasUsd, { compact: true })],
    ['DROPS CAUGHT', int(opts.caught)],
  ];
  const gx = 80;
  const gy = 760;
  const cw = (W - 160) / 2;
  ctx.strokeStyle = C.line;
  ctx.lineWidth = 2;
  stats.forEach(([k, v], i) => {
    const x = gx + (i % 2) * cw;
    const y = gy + Math.floor(i / 2) * 170;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + cw - (i % 2 === 0 ? 40 : 0), y);
    ctx.stroke();
    ctx.font = `400 21px ${MONO}`;
    ctx.fillStyle = C.mist;
    ctx.fillText(k, x, y + 42);
    ctx.font = `600 84px ${SANS}`;
    ctx.fillStyle = C.bone;
    ctx.fillText(v, x - 3, y + 134);
  });

  // Chain split
  const by = 1130;
  ctx.font = `400 21px ${MONO}`;
  ctx.fillStyle = C.mist;
  ctx.fillText('WHERE IT HAPPENED', 80, by);
  const top = j.chains.slice(0, 5);
  const rest = j.totalTxs - top.reduce((s, c) => s + c.txs, 0);
  const parts = [...top.map((c, i) => ({ name: CHAIN_BY_ID.get(c.chainId)?.name ?? '', v: c.txs, color: SERIES[i] })), ...(rest > 0 ? [{ name: 'Other', v: rest, color: OTHER }] : [])];
  let x = 80;
  const bw = W - 160;
  parts.forEach((p) => {
    const w = (p.v / j.totalTxs) * bw;
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.roundRect(x, by + 24, Math.max(2, w - 4), 14, 7);
    ctx.fill();
    x += w;
  });
  ctx.font = `400 26px ${SANS}`;
  let lx = 80;
  parts.slice(0, 4).forEach((p) => {
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.arc(lx + 7, by + 76, 7, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = C.bone;
    ctx.fillText(p.name, lx + 24, by + 85);
    lx += 24 + ctx.measureText(p.name).width + 36;
  });

  // Footer
  ctx.font = `400 22px ${MONO}`;
  ctx.fillStyle = C.fog;
  ctx.fillText(opts.sample ? 'SAMPLE DATA' : shortAddr(j.address), 80, H - 64);
  ctx.textAlign = 'right';
  ctx.fillText('trackdrop.xyz', W - 80, H - 64);
  ctx.textAlign = 'left';

  grain(ctx);

  return new Promise((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Could not render image'))), 'image/png'));
}
