import { useState, type FormEvent } from 'react';
import { go } from '../lib/router.ts';
import { classify, splitInput } from '../lib/addresses.ts';

export default function AddressForm({
  autoFocus,
  target = 'wallet',
  compact,
}: {
  autoFocus?: boolean;
  target?: 'wallet' | 'hunt';
  compact?: boolean;
}) {
  const [value, setValue] = useState('');
  const [error, setError] = useState('');

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const parts = splitInput(value);
    const bad = parts.find((p) => !classify(p));
    if (!parts.length || bad) {
      setError(bad ? `“${bad.slice(0, 24)}” isn't an address we can read` : 'Enter an address or an ENS name');
      return;
    }
    const v = parts.join(',');
    setError('');
    if (target === 'hunt') go({ name: 'hunt', input: v });
    else go({ name: 'wallet', input: v, story: true });
  };

  return (
    <form onSubmit={submit} className="w-full" noValidate>
      <div
        className={`flex items-center gap-2 rounded-full border border-ink-600 bg-ink-950/70 p-1.5 pl-5 backdrop-blur transition-colors focus-within:border-copper ${
          compact ? '' : 'sm:p-2 sm:pl-6'
        }`}
      >
        <label htmlFor="wallet-input" className="sr-only">
          Wallet address or ENS name
        </label>
        <input
          id="wallet-input"
          autoFocus={autoFocus}
          value={value}
          onChange={(e) => {
            setValue(e.target.value);
            if (error) setError('');
          }}
          placeholder={compact ? '0x…, name.eth, Solana…' : 'EVM, Solana, Cosmos or Starknet address, or name.eth'}
          autoComplete="off"
          autoCapitalize="off"
          spellCheck={false}
          className={`min-w-0 flex-1 bg-transparent font-mono text-bone placeholder:text-fog focus:outline-none ${
            compact ? 'text-[14px]' : 'text-[15px] sm:text-[16px]'
          }`}
        />
        <button type="submit" className="btn btn-primary shrink-0">
          {target === 'hunt' ? 'Check' : 'Play it back'}
        </button>
      </div>
      <p className={`mt-2 h-5 pl-5 text-[13px] text-oxblood ${error ? '' : 'invisible'}`} role="alert">
        {error || ' '}
      </p>
      {!compact && (
        <p className="-mt-1 pl-5 text-[13px] text-fog">Several wallets? Separate them with commas and they're played back as one.</p>
      )}
    </form>
  );
}
