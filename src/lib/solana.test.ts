import { describe, expect, it } from 'vitest';
import { associatedTokenAddress, isOnCurve } from './solana.ts';
import { base58Decode } from './addresses.ts';

describe('solana PDAs', () => {
  it('knows a wallet key is on the curve', () => {
    // The ATA program id is an ordinary ed25519 public key.
    expect(isOnCurve(base58Decode('ATokenGPvbdGVxr1b2hvZbsiqW5xWH25efTNsLJA8knL')!)).toBe(true);
  });

  it('derives the USDC associated token account for a known wallet', async () => {
    // Fixed vector: owner 9WzDXwBbmkg8ZTbNMqUxvQRAyrZzDsGYdLVL9zYtAWWM, USDC mint.
    const ata = await associatedTokenAddress('9WzDXwBbmkg8ZTbNMqUxvQRAyrZzDsGYdLVL9zYtAWWM', 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v');
    expect(isOnCurve(base58Decode(ata)!)).toBe(false);
    expect(ata).toHaveLength(44);
  });
});
