import { getJson } from './http.ts';

interface EnsData {
  address?: string;
  ens_primary?: string;
  ens?: string;
}

const API = 'https://api.ensdata.net';

export const isAddress = (s: string) => /^0x[0-9a-fA-F]{40}$/.test(s.trim());
export const looksLikeEns = (s: string) => /^[^\s/]+\.[a-z]{2,}$/i.test(s.trim()) && !isAddress(s);

/** Resolve an ENS name (or any name ensdata understands) to an address. */
export async function resolveName(name: string): Promise<string | null> {
  try {
    const res = await getJson<EnsData>(`${API}/${encodeURIComponent(name.trim().toLowerCase())}`, { retries: 1 });
    return res.address && isAddress(res.address) ? res.address : null;
  } catch {
    return null;
  }
}

/** Primary ENS name for an address, if one is set. */
export async function reverseName(address: string): Promise<string | null> {
  try {
    const res = await getJson<EnsData>(`${API}/${address}`, { retries: 1, timeoutMs: 8000 });
    return res.ens_primary || res.ens || null;
  } catch {
    return null;
  }
}
