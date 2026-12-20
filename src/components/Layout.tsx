import { useState, type ReactNode } from 'react';
import { Wordmark } from './Logo.tsx';
import Settings from './Settings.tsx';

const TIP_ADDRESS = '0x07eD706146545d01Fa66A3C08ebCa8C93a0089E5';

export function Header({ active }: { active?: 'home' | 'hunt' | 'about' | 'wallet' }) {
  const [settings, setSettings] = useState(false);
  const item = (key: string, label: string, to: string) => (
    <a
      href={to}
      className={`rounded-full px-3 py-1.5 text-[14px] transition-colors ${
        active === key ? 'bg-ink-800 text-bone' : 'text-mist hover:text-bone'
      }`}
    >
      {label}
    </a>
  );
  return (
    <header className="relative z-20 mx-auto flex w-full max-w-6xl items-center gap-2 px-5 py-5 sm:px-8">
      <a href="#/" aria-label="TrackDrop home" className="mr-auto">
        <Wordmark />
      </a>
      <nav className="flex items-center gap-1">
        {item('hunt', 'Airdrops', '#/hunt')}
        {item('about', 'How it works', '#/about')}
        <button
          type="button"
          onClick={() => setSettings(true)}
          className="ml-1 grid size-9 place-items-center rounded-full text-mist transition-colors hover:bg-ink-800 hover:text-bone"
          aria-label="Settings"
          title="Settings"
        >
          <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7">
            <path d="M4 7h10M18 7h2M4 17h4M12 17h8" strokeLinecap="round" />
            <circle cx="16" cy="7" r="2" />
            <circle cx="10" cy="17" r="2" />
          </svg>
        </button>
      </nav>
      <Settings open={settings} onClose={() => setSettings(false)} />
    </header>
  );
}

export function Footer() {
  return (
    <footer className="mx-auto mt-28 w-full max-w-6xl border-t border-ink-700 px-5 py-10 text-[13px] text-fog sm:px-8">
      <div className="flex flex-col gap-6 sm:flex-row sm:items-start sm:justify-between">
        <div className="max-w-md space-y-2">
          <p className="text-mist">
            Runs in your browser. Your address is read from public block explorers. An anonymous summary of each wallet feeds the
            rankings (see How it works). The site shows ads and counts visits with Google and Vercel Analytics.
          </p>
          <p>
            Estimates, not financial advice. Eligibility checks are approximations of published criteria.
          </p>
        </div>
        <div className="space-y-2 sm:text-right">
          <p>
            <a className="link" href="https://github.com/guilyx/TrackDrop" target="_blank" rel="noreferrer">
              Source on GitHub
            </a>{' '}
            · GPL-3.0
          </p>
          <p className="font-mono text-[12px]">
            Tips: <span className="select-all break-all text-mist">{TIP_ADDRESS}</span>
          </p>
        </div>
      </div>
    </footer>
  );
}

export default function Layout({ children, active }: { children: ReactNode; active?: 'home' | 'hunt' | 'about' }) {
  return (
    <div className="relative min-h-dvh overflow-x-clip">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-[720px] opacity-90"
        style={{
          background:
            'radial-gradient(60% 55% at 78% 0%, rgb(219 134 80 / 0.16), transparent 70%), radial-gradient(45% 45% at 8% 12%, rgb(80 175 155 / 0.10), transparent 70%)',
        }}
      />
      <div className="grain pointer-events-none absolute inset-0 z-0" aria-hidden="true" />
      <Header active={active} />
      <main className="relative z-10">{children}</main>
      <Footer />
    </div>
  );
}
