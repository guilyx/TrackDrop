import { describe, expect, it } from 'vitest';
import { associatedTokenAddress, claimStatusAddress, claimStatusAmount, distributorAddress, isOnCurve } from './solana.ts';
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

describe('merkle distributor PDAs (vectors checked on mainnet)', () => {
  const MERJB = 'meRjbQXFNf5En86FXT2YPz1dQzLj4Yb3xK8u1MVgqpb';
  const DISLR = 'DiSLRwcSFvtwvMWSs7ubBMvYRaYNYupa76ZSuYLe6D7j';

  it('derives a Jito-style distributor and the claimant ClaimStatus (JUP 2024, v62)', async () => {
    const tree = await distributorAddress(MERJB, 'JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN', 62);
    expect(tree).toBe('FuXzBWGSurj2oqg4DMg6SseSa9WhWvoUFh2k8P416jqz');
    expect(await claimStatusAddress(MERJB, 'FDYtZbEs2V6tHm68GFCBxgXyqQ4319ZqDuZ2G6HubMwH', tree)).toBe('Ra6AkVD4uKwqaiwUnxXvfhrFeuQsenBRrsMHi3XFsBD');
  });

  it('derives base-keyed distributors (TNSR v2, ZEUS v10, CLOUD v6)', async () => {
    const tnsr = await distributorAddress(DISLR, 'TNSRxcUxoT9xBG3de7PiJyTDYu7kskLqcpddxnEJAS6', 2, 'F5tHrqSStu6NKEeLHtm7HZr5V6WVtkfkLgofQQErvZpd');
    expect(tnsr).toBe('Db61Cn8ddijb6zkuzkZBBeJ7jGR6EsJqSS4W5TG9rJrK');
    expect(await claimStatusAddress(DISLR, 'FYru5HZgxvhozB4irQjEmiWaQ8KNqk3C9Zdv6BN9jYPC', tnsr)).toBe('FaZSnb7VuQxHMGPkTFdQntkBi7So2v6C4SHerhuq8Tbt');
    expect(await distributorAddress(DISLR, 'ZEUS1aR7aX8DFFJf5QjWj2ftDDdNTroMNGo8YoQm3Gq', 10, 'EDJujxevKL4q8HxgBExfyfL2KPnp4bz7mRGq4w9kPZf5')).toBe(
      'H2m5LyksVpEgNjzxu7iQX38mN4Jcunc6qJNBUKssEyHd',
    );
    expect(await distributorAddress(DISLR, 'CLoUDKc4Ane7HeQcPpE3YHnznRxhMimJ4MyaUqyHFzAu', 6, '48WyXiFAX5bog259B8qkruVooFjFGuqXuNwnb9GqikXi')).toBe(
      'AaPs11aunnuLJErNRTVSHvbuhrW7c7ao4YowhwDa7EMB',
    );
  });

  it('reads the claimed amount from ClaimStatus data', () => {
    const bytes = new Uint8Array(104);
    const view = new DataView(bytes.buffer);
    view.setBigUint64(40, 0n, true);
    view.setBigUint64(56, 510_000_000_000n, true);
    const b64 = btoa(String.fromCharCode(...bytes));
    expect(claimStatusAmount({ data: [b64, 'base64'] }, 9)).toBe(510);
  });
});
