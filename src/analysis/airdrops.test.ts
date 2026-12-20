import { describe, expect, it } from 'vitest';
import { arbitrumPoints, evaluateAirdrop, optimismAmount } from './airdrops.ts';
import { AIRDROPS } from '../data/airdrops.ts';
import type { AirdropDef } from '../data/airdrops.ts';
import type { TokenTransfer, Tx, WalletData } from './types.ts';

const ME = '0x00000000000000000000000000000000000000aa';
const DIST = '0x00000000000000000000000000000000000000d1';
let n = 0;
const tx = (iso: string, extra: Partial<Tx> = {}): Tx => ({
  hash: `0xh${n++}`,
  ts: Date.parse(iso) / 1000,
  block: n,
  from: ME,
  to: '0x00000000000000000000000000000000000000bb',
  value: 0,
  fee: 0,
  method: '0x',
  failed: false,
  ...extra,
});

const wallet = (chains: Record<number, Tx[] | 'skipped'>): WalletData => ({
  address: ME,
  fetchedAt: 0,
  chains: Object.entries(chains).map(([id, txs]) =>
    txs === 'skipped'
      ? { chainId: Number(id), status: 'skipped' as const, txs: [], received: 0 }
      : { chainId: Number(id), status: 'done' as const, txs, received: 0 },
  ),
});

const def: AirdropDef = {
  id: 'test',
  ticker: 'TST',
  project: 'Test',
  chainId: 10,
  claimChainId: 10,
  token: '0x00000000000000000000000000000000000000cc',
  distributors: [DIST],
  snapshot: '2022-03-25T00:00:00Z',
  claimStart: '2022-05-31T00:00:00Z',
  claimEnd: '2023-05-31T00:00:00Z',
  rule: { kind: 'activity', minTxs: 2 },
  strength: 'strong',
  allocation: { kind: 'fixed', amount: 400 },
  criteria: 'At least 2 transactions before the snapshot.',
  coingecko: 'test',
  source: 'https://example.com',
};

const claimTransfer = (hash: string, iso: string): TokenTransfer => ({
  hash,
  ts: Date.parse(iso) / 1000,
  from: DIST,
  to: ME,
  token: def.token,
  symbol: 'TST',
  amount: 400,
});

describe('evaluateAirdrop', () => {
  it('marks a claim when the token came from the distributor in the window', () => {
    const claimTx = tx('2022-06-02T10:00:00Z', { to: DIST });
    const r = evaluateAirdrop(def, wallet({ 10: [tx('2022-01-01T00:00:00Z'), tx('2022-02-01T00:00:00Z'), claimTx] }), [claimTransfer(claimTx.hash, '2022-06-02T10:00:00Z')]);
    expect(r.status).toBe('claimed');
    expect(r.claim?.amount).toBe(400);
  });

  it('counts a claim sent by someone else (relayer, claim bot) when tokens come from the distributor', () => {
    const r = evaluateAirdrop(def, wallet({ 10: [tx('2022-01-01T00:00:00Z'), tx('2022-02-01T00:00:00Z')] }), [claimTransfer('0xrelayed', '2022-06-03T10:00:00Z')]);
    expect(r.status).toBe('claimed');
  });

  it('counts mints from 0x0 for tokens minted on claim, and sums tranches', () => {
    const zero = '0x0000000000000000000000000000000000000000';
    const d: AirdropDef = { ...def, distributors: ['0x00000000000000000000000000000000000000d9'], mintOnClaim: true };
    const parts = [
      { ...claimTransfer('0xa', '2022-06-01T10:00:00Z'), from: zero, amount: 1000 },
      { ...claimTransfer('0xb', '2022-07-01T10:00:00Z'), from: zero, amount: 59 },
    ];
    const r = evaluateAirdrop(d, wallet({ 10: [tx('2022-01-01T00:00:00Z')] }), parts);
    expect(r.status).toBe('claimed');
    expect(r.claim?.amount).toBe(1059);
    expect(r.claimParts).toHaveLength(2);
    // A mint is not a claim for tokens that don't mint on claim.
    const plain = evaluateAirdrop({ ...d, mintOnClaim: false }, wallet({ 10: [tx('2022-01-01T00:00:00Z')] }), parts);
    expect(plain.status).not.toBe('claimed');
  });

  it('ignores a transfer of the token outside the claim window', () => {
    const r = evaluateAirdrop(def, wallet({ 10: [tx('2022-01-01T00:00:00Z'), tx('2022-02-01T00:00:00Z')] }), [claimTransfer('0xbought', '2024-01-01T00:00:00Z')]);
    expect(r.status).toBe('eligible');
    expect(r.estAmount).toBe(400);
  });

  it('says close when there was activity but not enough', () => {
    const r = evaluateAirdrop(def, wallet({ 10: [tx('2022-01-01T00:00:00Z')] }), []);
    expect(r.status).toBe('close');
  });

  it('measures how late the wallet arrived', () => {
    const r = evaluateAirdrop(def, wallet({ 10: [tx('2022-04-04T00:00:00Z')] }), []);
    expect(r.status).toBe('late');
    expect(r.daysLate).toBe(10);
  });

  it('reports absent and unknown chains', () => {
    expect(evaluateAirdrop(def, wallet({ 10: [] }), []).status).toBe('absent');
    expect(evaluateAirdrop(def, wallet({ 10: 'skipped' }), undefined).status).toBe('unknown');
  });

  it('checks contract rules against the listed contracts only', () => {
    const router = '0x00000000000000000000000000000000000000e1';
    const d: AirdropDef = { ...def, rule: { kind: 'contracts', contracts: [router] } };
    const notUsed = evaluateAirdrop(d, wallet({ 10: [tx('2022-01-01T00:00:00Z')] }), []);
    expect(notUsed.status).toBe('close');
    expect(notUsed.notUsed).toBe(true);
    expect(evaluateAirdrop(d, wallet({ 10: [tx('2022-01-01T00:00:00Z', { to: router })] }), []).status).toBe('eligible');
  });
});

describe('arbitrumPoints', () => {
  it('scores months, transaction counts and Nova usage', () => {
    const months = ['01', '02', '03', '04', '05', '06', '07', '08', '09'];
    const arb = months.flatMap((m) => Array.from({ length: 12 }, (_, i) => tx(`2022-${m}-${String(i + 1).padStart(2, '0')}T00:00:00Z`)));
    const nova = Array.from({ length: 5 }, () => tx('2022-09-01T00:00:00Z'));
    // bridged 1 + months 3 + tx counts 4 (108 txs) + nova 2
    expect(arbitrumPoints(arb, nova)).toBe(10);
    expect(arbitrumPoints([tx('2022-01-01T00:00:00Z')], [])).toBe(1);
  });
});

describe('optimismAmount', () => {
  it('needs two active days and adds the repeat-user bonus for four weeks', () => {
    expect(optimismAmount([tx('2022-01-03T10:00:00Z'), tx('2022-01-03T11:00:00Z')])).toBe(0);
    expect(optimismAmount([tx('2022-01-03T10:00:00Z'), tx('2022-01-04T10:00:00Z')])).toBeCloseTo(776.86);
    const weekly = ['2022-01-03', '2022-01-10', '2022-01-17', '2022-01-24'].map((d) => tx(`${d}T10:00:00Z`));
    expect(optimismAmount(weekly)).toBeCloseTo(776.86 + 1692.49);
  });
});

describe('airdrop data', () => {
  it('has unique ids, valid addresses for each family and ordered dates', () => {
    const ids = new Set(AIRDROPS.map((a) => a.id));
    expect(ids.size).toBe(AIRDROPS.length);
    const evm = /^0x[0-9a-fA-F]{40}$/;
    for (const a of AIRDROPS) {
      const family = a.family ?? 'evm';
      if (family === 'evm') {
        expect(a.token, a.id).toMatch(evm);
        for (const d of a.distributors ?? []) expect(d, a.id).toMatch(evm);
        for (const x of a.extraClaims ?? []) expect(x.token, a.id).toMatch(evm);
      }
      if (family === 'solana') expect(a.token, a.id).toMatch(/^[1-9A-HJ-NP-Za-km-z]{32,44}$/);
      if (family === 'starknet') expect(a.token, a.id).toMatch(/^0x[0-9a-f]{1,64}$/);
      if (family === 'cosmos') expect(a.cosmos?.prefix, a.id).toBeTruthy();
      expect(Date.parse(a.snapshot), a.id).toBeLessThan(Date.parse(a.claimStart));
      if (a.claimEnd) expect(Date.parse(a.claimStart), a.id).toBeLessThan(Date.parse(a.claimEnd));
      if (a.rule.kind === 'contracts') for (const c of a.rule.contracts) expect(c, a.id).toMatch(evm);
    }
  });
});

describe('several wallets in one profile', () => {
  it('keeps the best outcome and adds up claims from two wallets', async () => {
    const { evaluateAll } = await import('./airdrops.ts');
    const other = '0x00000000000000000000000000000000000000ee';
    const data: WalletData = {
      address: ME,
      addresses: [
        { family: 'evm', address: ME },
        { family: 'evm', address: other },
      ],
      fetchedAt: 0,
      chains: [
        { chainId: 10, address: ME, status: 'done', txs: [tx('2022-01-01T00:00:00Z')], received: 0 },
        { chainId: 10, address: other, status: 'done', txs: [tx('2022-01-01T00:00:00Z', { from: other }), tx('2022-02-01T00:00:00Z', { from: other })], received: 0 },
      ],
    };
    const claims = {
      [`test|${ME}`]: [claimTransfer('0x1', '2022-06-01T00:00:00Z')],
      [`test|${other}`]: [{ ...claimTransfer('0x2', '2022-06-02T00:00:00Z'), to: other }],
    };
    const [r] = evaluateAll(data, claims, [def]);
    expect(r.status).toBe('claimed');
    expect(r.claim?.amount).toBe(800);
    // Each wallet's part keeps its own amount (they get priced one by one).
    expect(r.claimParts?.map((c) => c.amount)).toEqual([400, 400]);
  });
});

describe('mints that need a prior claim call (ZRO-style OFT tokens)', () => {
  it('counts a mint only right after the wallet called the claim contract on that chain', async () => {
    const zero = '0x0000000000000000000000000000000000000000';
    const claimContract = '0x00000000000000000000000000000000000000c1';
    const d: AirdropDef = {
      ...def,
      claimChainId: 42161,
      distributors: ['0x00000000000000000000000000000000000000a1'],
      extraClaims: [{ chainId: 1, token: def.token, distributors: [claimContract], mintOnClaim: true, mintRequiresCall: true }],
      rule: { kind: 'claim-only' },
    };
    const mint = { ...claimTransfer('0xm', '2022-06-10T12:00:00Z'), from: zero, chainId: 1 };
    const bridged = evaluateAirdrop(d, wallet({ 1: [tx('2022-06-01T00:00:00Z')] }), [mint]);
    expect(bridged.status).toBe('absent');
    const claimed = evaluateAirdrop(d, wallet({ 1: [tx('2022-06-10T11:58:00Z', { to: claimContract })] }), [mint]);
    expect(claimed.status).toBe('claimed');
  });
});

describe('claims seen only as a call (claim-and-stake, holding contracts)', () => {
  it('counts a successful call to the claim contract when no token reached the wallet', () => {
    const claimer = '0x00000000000000000000000000000000000000c2';
    const d: AirdropDef = { ...def, rule: { kind: 'claim-only' }, callClaims: [claimer] };
    const r = evaluateAirdrop(d, wallet({ 10: [tx('2022-06-02T10:00:00Z', { to: claimer })] }), []);
    expect(r.status).toBe('claimed');
    expect(r.claim?.amount).toBe(0);
    const failed = evaluateAirdrop(d, wallet({ 10: [tx('2022-06-02T10:00:00Z', { to: claimer, failed: true })] }), []);
    expect(failed.status).toBe('absent');
  });
});
