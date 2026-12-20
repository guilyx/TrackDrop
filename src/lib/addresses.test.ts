import { describe, expect, it } from 'vitest';
import { base58Decode, base58Encode, bech32Decode, classify, convertBech32, evmToBech32, splitInput } from './addresses.ts';

describe('addresses', () => {
  it('round-trips base58', () => {
    const mint = 'JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN';
    const bytes = base58Decode(mint)!;
    expect(bytes.length).toBe(32);
    expect(base58Encode(bytes)).toBe(mint);
  });

  it('converts a Cosmos Hub address to another prefix and back', () => {
    // BIP-173 test vector style: decode must succeed and re-encoding is reversible.
    const celestia = 'celestia12j5lmpyjzyhjamw5jad692unvtlax3z5kxzqm5';
    expect(bech32Decode(celestia)?.prefix).toBe('celestia');
    const cosmos = convertBech32(celestia, 'cosmos')!;
    expect(cosmos.startsWith('cosmos1')).toBe(true);
    expect(convertBech32(cosmos, 'celestia')).toBe(celestia);
    expect(bech32Decode(celestia.slice(0, -1) + 'q')).toBeNull();
  });

  it('classifies each family', () => {
    expect(classify('0xd8dA6BF26964aF9D7eEd9e03E53415D37aA96045')).toEqual({ family: 'evm', address: '0xd8da6bf26964af9d7eed9e03e53415d37aa96045' });
    expect(classify('0x04718f5a0fc34cc1af16a1cdee98ffb20c31f5cd61d6ab07201858f4287c938d')).toMatchObject({ family: 'starknet' });
    expect(classify('JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN')).toMatchObject({ family: 'solana' });
    expect(classify('celestia12j5lmpyjzyhjamw5jad692unvtlax3z5kxzqm5')).toMatchObject({ family: 'cosmos' });
    expect(classify('vitalik.eth')).toEqual({ name: 'vitalik.eth' });
    expect(classify('not an address')).toBeNull();
  });

  it('encodes an EVM address for ethsecp256k1 Cosmos chains', () => {
    const dym = evmToBech32('dym', '0x0000000000000000000000000000000000000001');
    expect(dym.startsWith('dym1')).toBe(true);
    expect(bech32Decode(dym)?.prefix).toBe('dym');
    expect(convertBech32(dym, 'init')!.startsWith('init1')).toBe(true);
  });

  it('splits multi-wallet input', () => {
    expect(splitInput(' 0xabc, name.eth  7xKX+cosmos1x ')).toEqual(['0xabc', 'name.eth', '7xKX', 'cosmos1x']);
  });
});
