/**
 * Small fetch helper: per-host pacing, timeouts and retries with backoff.
 * Public explorers rate-limit aggressively, so every request to the same host waits its turn.
 */

const lastHit = new Map<string, number>();
const queues = new Map<string, Promise<void>>();

const MIN_GAP_MS: Record<string, number> = {
  'eth.blockscout.com': 220,
  'api.etherscan.io': 260,
  'api.routescan.io': 450,
  'scrollscan.com': 5200,
  'api.coingecko.com': 1500,
};

function gapFor(host: string): number {
  return MIN_GAP_MS[host] ?? 120;
}

async function waitTurn(host: string): Promise<void> {
  const prev = queues.get(host) ?? Promise.resolve();
  let release!: () => void;
  const mine = new Promise<void>((r) => (release = r));
  queues.set(
    host,
    prev.then(() => mine),
  );
  await prev;
  const wait = (lastHit.get(host) ?? 0) + gapFor(host) - Date.now();
  if (wait > 0) await sleep(wait);
  lastHit.set(host, Date.now());
  release();
}

export const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export class HttpError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

export interface GetOptions {
  retries?: number;
  timeoutMs?: number;
  signal?: AbortSignal;
}

export async function getJson<T = unknown>(url: string, opts: GetOptions = {}): Promise<T> {
  const { retries = 3, timeoutMs = 30_000, signal } = opts;
  const host = new URL(url).host;
  let lastError: unknown;
  for (let attempt = 0; attempt <= retries; attempt++) {
    if (signal?.aborted) throw new DOMException('Aborted', 'AbortError');
    await waitTurn(host);
    const ctrl = new AbortController();
    const onAbort = () => ctrl.abort();
    signal?.addEventListener('abort', onAbort, { once: true });
    const timer = setTimeout(() => ctrl.abort(), timeoutMs);
    try {
      const res = await fetch(url, { signal: ctrl.signal, headers: { accept: 'application/json' } });
      if (res.status === 429 || res.status >= 500) throw new HttpError(res.status, `HTTP ${res.status}`);
      if (!res.ok) throw new HttpError(res.status, `HTTP ${res.status}`);
      return (await res.json()) as T;
    } catch (err) {
      lastError = err;
      if (signal?.aborted) throw err;
      const status = err instanceof HttpError ? err.status : 0;
      if (status >= 400 && status < 500 && status !== 429) break;
      // Rate limited: back off harder.
      await sleep((status === 429 ? 2500 : 800) * 2 ** attempt + Math.random() * 300);
    } finally {
      clearTimeout(timer);
      signal?.removeEventListener('abort', onAbort);
    }
  }
  throw lastError instanceof Error ? lastError : new Error(String(lastError));
}

/** A signal that aborts when `parent` does or after `ms`, whichever comes first. */
export function withTimeout(parent: AbortSignal | undefined, ms: number): AbortSignal {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(new DOMException('Timed out', 'TimeoutError')), ms);
  const stop = () => {
    clearTimeout(timer);
    ctrl.abort(parent?.reason);
  };
  if (parent?.aborted) stop();
  else parent?.addEventListener('abort', stop, { once: true });
  ctrl.signal.addEventListener('abort', () => clearTimeout(timer), { once: true });
  return ctrl.signal;
}
