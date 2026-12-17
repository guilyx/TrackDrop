/**
 * Cosmos chains. Public REST nodes are pruned, so for most chains only account state is
 * available: the sequence is the number of transactions the account has sent. Celestia has a
 * free indexer (Celenium) with full history.
 */
import { getJson, HttpError } from './http.ts';
import type { Aggregate, Tx } from '../analysis/types.ts';

interface AccountResponse {
  account?: { sequence?: string; account_number?: string; base_account?: { sequence?: string; account_number?: string } };
}

/** Transactions sent on a Cosmos chain, from the account's sequence. Null when the account doesn't exist. */
export async function fetchCosmosCount(rest: string, address: string, signal?: AbortSignal): Promise<Aggregate | null> {
  try {
    const res = await getJson<AccountResponse>(`https://rest.cosmos.directory/${rest}/cosmos/auth/v1beta1/accounts/${address}`, { retries: 1, signal });
    const acc = res.account?.base_account ?? res.account;
    const total = Number(acc?.sequence ?? 0);
    return { total };
  } catch (err) {
    if (err instanceof HttpError && (err.status === 404 || err.status === 400)) return null;
    throw err;
  }
}

interface CeleniumTx {
  hash: string;
  height: number;
  time: string;
  fee: string;
  status: string;
  message_types: string[];
}

const CELENIUM = 'https://api-mainnet.celenium.io/v1';
/** Celestia mainnet beta launched on 31 Oct 2023. */
export const CELESTIA_GENESIS_TS = Date.parse('2023-10-31T14:00:00Z') / 1000;

export async function fetchCelestiaTxs(address: string, opts: { signal?: AbortSignal; onPage?: (n: number) => void; cap?: number } = {}): Promise<{ txs: Tx[]; capped: boolean } | null> {
  try {
    await getJson(`${CELENIUM}/address/${address}`, { retries: 1, signal: opts.signal });
  } catch (err) {
    if (err instanceof HttpError && err.status < 500) return null;
    throw err;
  }
  const cap = opts.cap ?? 10_000;
  const out: Tx[] = [];
  for (let offset = 0; ; offset += 100) {
    const page = await getJson<CeleniumTx[]>(`${CELENIUM}/address/${address}/txs?limit=100&offset=${offset}&sort=asc`, { signal: opts.signal });
    for (const t of page) {
      out.push({
        hash: t.hash,
        ts: Math.floor(Date.parse(t.time) / 1000),
        block: t.height,
        from: address,
        to: t.message_types[0]?.replace(/^Msg/, '') ?? '',
        value: 0,
        fee: Number(t.fee) / 1e6,
        method: t.message_types[0] ?? '',
        failed: t.status !== 'success',
      });
    }
    opts.onPage?.(out.length);
    if (page.length < 100) return { txs: out, capped: false };
    if (out.length >= cap) return { txs: out, capped: true };
  }
}
