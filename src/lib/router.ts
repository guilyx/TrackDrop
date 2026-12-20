import { useSyncExternalStore } from 'react';

export type Route =
  | { name: 'home' }
  | { name: 'wallet'; input: string; story: boolean }
  | { name: 'hunt'; input?: string }
  | { name: 'gas'; input: string }
  | { name: 'about' };

function parse(hash: string): Route {
  const path = hash.replace(/^#\/?/, '').split('?')[0];
  const parts = path.split('/').filter(Boolean).map(decodeURIComponent);
  if (parts[0] === 'w' && parts[1]) return { name: 'wallet', input: parts[1], story: parts[2] === 'play' };
  if (parts[0] === 'hunt') return { name: 'hunt', input: parts[1] };
  if (parts[0] === 'gas' && parts[1]) return { name: 'gas', input: parts[1] };
  if (parts[0] === 'about') return { name: 'about' };
  return { name: 'home' };
}

const subscribe = (cb: () => void) => {
  window.addEventListener('hashchange', cb);
  return () => window.removeEventListener('hashchange', cb);
};

let lastHash = '';
let lastRoute: Route = { name: 'home' };
const snapshot = () => {
  if (window.location.hash !== lastHash) {
    lastHash = window.location.hash;
    lastRoute = parse(lastHash);
  }
  return lastRoute;
};

export const useRoute = () => useSyncExternalStore(subscribe, snapshot);

export function href(route: Route): string {
  switch (route.name) {
    case 'home':
      return '#/';
    case 'wallet':
      return `#/w/${encodeURIComponent(route.input)}${route.story ? '/play' : ''}`;
    case 'hunt':
      return route.input ? `#/hunt/${encodeURIComponent(route.input)}` : '#/hunt';
    case 'gas':
      return `#/gas/${encodeURIComponent(route.input)}`;
    case 'about':
      return '#/about';
  }
}

export function go(route: Route, replace = false) {
  const target = href(route);
  if (replace) window.history.replaceState(null, '', target);
  else window.location.hash = target;
  if (replace) window.dispatchEvent(new HashChangeEvent('hashchange'));
  window.scrollTo({ top: 0 });
}

/** Old links looked like `/?address=0x...`. */
export function migrateLegacyUrl() {
  const legacy = new URLSearchParams(window.location.search).get('address');
  if (legacy && !window.location.hash) {
    window.history.replaceState(null, '', `${window.location.pathname}#/w/${legacy}`);
  }
}
