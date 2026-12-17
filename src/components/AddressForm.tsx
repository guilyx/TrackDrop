import { useState, type FormEvent } from 'react';
import { go } from '../lib/router.ts';
import { isAddress, looksLikeEns } from '../lib/ens.ts';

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
    const v = value.trim();
    if (!isAddress(v) && !looksLikeEns(v)) {
      setError('Enter a 0x address or an ENS name like vitalik.eth');
      return;
    }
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
          placeholder="0x… or name.eth"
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
    </form>
  );
}
