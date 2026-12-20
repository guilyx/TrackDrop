/** Thin wrappers around localStorage that never throw (private mode, quota, disabled storage). */

export function readJson<T>(key: string): T | null {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}

export function writeJson(key: string, value: unknown): boolean {
  try {
    localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

export function remove(key: string) {
  try {
    localStorage.removeItem(key);
  } catch {
    /* ignore */
  }
}

const KEY_SETTING = 'trackdrop:etherscan-key';

export const getEtherscanKey = () => {
  try {
    return localStorage.getItem(KEY_SETTING) ?? '';
  } catch {
    return '';
  }
};

export const setEtherscanKey = (key: string) => {
  try {
    if (key) localStorage.setItem(KEY_SETTING, key.trim());
    else localStorage.removeItem(KEY_SETTING);
  } catch {
    /* ignore */
  }
};

const SOLANA_RPC_SETTING = 'trackdrop:solana-rpc';

/** Optional Solana RPC URL with full history (e.g. a free Helius endpoint). */
export const getSolanaRpc = () => {
  try {
    return localStorage.getItem(SOLANA_RPC_SETTING) ?? '';
  } catch {
    return '';
  }
};

export const setSolanaRpc = (url: string) => {
  try {
    if (url) localStorage.setItem(SOLANA_RPC_SETTING, url.trim());
    else localStorage.removeItem(SOLANA_RPC_SETTING);
  } catch {
    /* ignore */
  }
};

const STATS_OPT_OUT = 'trackdrop:stats-opt-out';

/** True when this browser asked not to add its wallets to the anonymous stats. */
export const getStatsOptOut = () => {
  try {
    return localStorage.getItem(STATS_OPT_OUT) === '1';
  } catch {
    return false;
  }
};

export const setStatsOptOut = (out: boolean) => {
  try {
    if (out) localStorage.setItem(STATS_OPT_OUT, '1');
    else localStorage.removeItem(STATS_OPT_OUT);
  } catch {
    /* ignore */
  }
};
