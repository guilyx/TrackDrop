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
