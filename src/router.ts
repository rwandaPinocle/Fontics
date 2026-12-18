import { useSyncExternalStore } from 'react';

export type Route = { page: 'levels' } | { page: 'explore' } | { page: 'play'; level: number };

const NAV = 'spellgen:navigate';

/** Opened straight from disk (the single-file build), there is no server to map /explore to the page: use #/explore. */
const HASH = location.protocol === 'file:';

/** The app's folder: the current path without a trailing explore or play segment. */
function root(): string {
  const p = location.pathname.replace(/(explore|play)\/?$/, '');
  return p.endsWith('/') ? p : p + '/';
}

export function parseRoute(path: string, search: string, count: number): Route {
  const seg = path.replace(/\/+$/, '').split('/').pop();
  if (seg === 'explore') return { page: 'explore' };
  if (seg === 'play') {
    const n = Number(new URLSearchParams(search).get('level'));
    if (Number.isInteger(n) && n >= 1 && n <= count) return { page: 'play', level: n };
  }
  return { page: 'levels' };
}

export function href(r: Route): string {
  const rest = r.page === 'explore' ? 'explore' : r.page === 'play' ? `play?level=${r.level}` : '';
  return HASH ? '#/' + rest : root() + rest;
}

/** The current route's path and query, from the URL path or, in hash mode, from the fragment. */
function current(): { path: string; search: string } {
  if (!HASH) return { path: location.pathname, search: location.search };
  const h = location.hash.slice(1) || '/', q = h.indexOf('?');
  return q < 0 ? { path: h, search: '' } : { path: h.slice(0, q), search: h.slice(q) };
}

export function navigate(r: Route): void {
  history.pushState(null, '', href(r));
  window.dispatchEvent(new Event(NAV));
  window.scrollTo(0, 0);
}

function subscribe(fn: () => void) {
  window.addEventListener('popstate', fn);
  window.addEventListener('hashchange', fn);
  window.addEventListener(NAV, fn);
  return () => {
    window.removeEventListener('popstate', fn);
    window.removeEventListener('hashchange', fn);
    window.removeEventListener(NAV, fn);
  };
}

const snapshot = () => location.pathname + location.search + location.hash;

/** The current route; `count` is the number of levels. */
export function useRoute(count: number): Route {
  useSyncExternalStore(subscribe, snapshot);
  const { path, search } = current();
  return parseRoute(path, search, count);
}
