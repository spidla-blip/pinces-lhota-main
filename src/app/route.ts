import { useEffect, useState } from 'react';

export type Tab = 'tournament' | 'cashier' | 'billing' | 'settings';
export type Route = { name: 'evenings' } | { name: 'evening'; eveningId: string; tab: Tab; personId?: string };

const TABS: Tab[] = ['tournament', 'cashier', 'billing', 'settings'];

export function parseHash(hash: string): Route {
  const parts = hash.replace(/^#\/?/, '').split('/').filter(Boolean);
  if (parts[0] === 'vecer' && parts[1]) {
    const tab = (TABS as string[]).includes(parts[2]) ? (parts[2] as Tab) : 'cashier';
    return { name: 'evening', eveningId: parts[1], tab, personId: parts[3] };
  }
  return { name: 'evenings' };
}

export function toHash(r: Route): string {
  if (r.name === 'evenings') return '#/';
  return `#/vecer/${r.eveningId}/${r.tab}${r.personId ? `/${r.personId}` : ''}`;
}

export function navigate(r: Route) {
  const h = toHash(r);
  if (location.hash !== h) location.hash = h;
}

export function useRoute(): Route {
  const [route, setRoute] = useState(() => parseHash(location.hash));
  useEffect(() => {
    const on = () => setRoute(parseHash(location.hash));
    window.addEventListener('hashchange', on);
    return () => window.removeEventListener('hashchange', on);
  }, []);
  return route;
}
