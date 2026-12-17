import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { searchShard } from './claims.ts';

const amounts = JSON.parse(readFileSync('public/data/strk/amounts.json', 'utf8')) as number[];

function lookup(kind: 'r' | 'e', hex: string, size: number): number | null {
  const h = hex.padStart(size * 2, '0');
  const bytes = Uint8Array.from({ length: size }, (_, i) => parseInt(h.slice(i * 2, i * 2 + 2), 16));
  const data = new Uint8Array(readFileSync(`public/data/strk/${kind}/${h.slice(-2)}.bin`));
  const i = searchShard(data, bytes.slice(-6, -1));
  return i < 0 ? null : amounts[i];
}

describe('STRK provisions index', () => {
  it('finds a known Starknet-user claim (500 STRK)', () => {
    expect(lookup('r', '0321b3841e05578e12eefe9bb33d11704c4986f65076bb04f6b499c64a202483', 32)).toBe(500);
  });

  it('finds the Starknet recipient of an Ethereum-identity claim (1,800 STRK)', () => {
    expect(lookup('r', '05efc5a1e70f53039182a272641e598d4429ede2e58d17c86ef99b7c426d066c', 32)).toBe(1800);
  });

  it('finds a claim by the Ethereum identity that qualified', () => {
    expect(lookup('e', 'e7b6ea3b9da372c996de1af04061711d87d23bb5', 20)).toBe(1800);
  });

  it('returns nothing for an address that never claimed', () => {
    expect(lookup('r', '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcd', 32)).toBeNull();
    expect(lookup('e', '000000000000000000000000000000000000dead', 20)).toBeNull();
  });
});
