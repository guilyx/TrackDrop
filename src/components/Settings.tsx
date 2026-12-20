import { useEffect, useRef, useState } from 'react';
import { CHAINS } from '../lib/chains.ts';
import { getEtherscanKey, getSolanaRpc, getStatsOptOut, setEtherscanKey, setSolanaRpc, setStatsOptOut } from '../lib/storage.ts';

export default function Settings({ open, onClose }: { open: boolean; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const [key, setKey] = useState(getEtherscanKey);
  const [solRpc, setSolRpc] = useState(getSolanaRpc);
  const [shareStats, setShareStats] = useState(() => !getStatsOptOut());

  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);

  const keyOnly = CHAINS.filter((c) => c.keyOnly).map((c) => c.name);

  return (
    <dialog
      ref={ref}
      onClose={onClose}
      onClick={(e) => e.target === ref.current && onClose()}
      className="m-auto max-h-[90dvh] w-[min(92vw,520px)] overflow-y-auto rounded-2xl border border-ink-700 bg-ink-900 p-0 text-bone backdrop:bg-ink-950/80 backdrop:backdrop-blur-sm"
    >
      <form
        method="dialog"
        className="p-6 sm:p-7"
        onSubmit={() => {
          setEtherscanKey(key);
          setSolanaRpc(solRpc);
          setStatsOptOut(!shareStats);
          onClose();
        }}
      >
        <p className="eyebrow">Settings</p>
        <h2 className="mt-3 font-display text-3xl">Etherscan API key</h2>
        <p className="mt-3 text-[15px] leading-relaxed text-mist">
          Optional. Most chains are read from free public explorers. A free Etherscan key adds{' '}
          {keyOnly.join(', ')}, and gives a fallback when a public explorer is down.
        </p>
        <p className="mt-2 text-[15px] leading-relaxed text-mist">
          The key stays in this browser's local storage and is only sent to api.etherscan.io.
        </p>
        <label className="mt-5 block">
          <span className="eyebrow">Key</span>
          <input
            className="field mt-2"
            value={key}
            onChange={(e) => setKey(e.target.value)}
            placeholder="Paste your key"
            autoComplete="off"
            spellCheck={false}
          />
        </label>
        <h2 className="mt-8 font-display text-3xl">Solana RPC</h2>
        <p className="mt-3 text-[15px] leading-relaxed text-mist">
          Optional. Solana history comes from the public endpoint, which some networks block. A free RPC URL with full history (Helius, for
          example) makes Solana history and older Solana airdrop checks reliable. Stored in this browser only.
        </p>
        <label className="mt-5 block">
          <span className="eyebrow">RPC URL</span>
          <input
            className="field mt-2"
            value={solRpc}
            onChange={(e) => setSolRpc(e.target.value)}
            placeholder="https://mainnet.helius-rpc.com/?api-key=…"
            autoComplete="off"
            spellCheck={false}
          />
        </label>
        <h2 className="mt-8 font-display text-3xl">Anonymous stats</h2>
        <p className="mt-3 text-[15px] leading-relaxed text-mist">
          Each wallet read here adds a summary to a shared table: counts (transactions, chains, gas, airdrops claimed) and airdrop statuses. That
          is what the "against other wallets" rankings are made from. The address is turned into a one-way keyed hash and never stored.
        </p>
        <label className="mt-4 flex cursor-pointer items-center gap-3 text-[15px]">
          <input type="checkbox" className="size-4 accent-[var(--color-copper)]" checked={shareStats} onChange={(e) => setShareStats(e.target.checked)} />
          Add wallets I read to the stats
        </label>
        <p className="mt-2 text-[13px] text-fog">Off: your wallets are still compared with the others, but nothing about them is kept.</p>
        <div className="mt-6 flex flex-wrap items-center gap-3">
          <button type="submit" className="btn btn-primary">
            Save
          </button>
          <button type="button" className="btn btn-ghost" onClick={onClose}>
            Cancel
          </button>
          <a className="link ml-auto text-sm text-mist" href="https://etherscan.io/apis" target="_blank" rel="noreferrer">
            Get a free key
          </a>
        </div>
      </form>
    </dialog>
  );
}
