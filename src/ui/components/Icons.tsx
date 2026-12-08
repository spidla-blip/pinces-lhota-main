import type { Tab } from '../../app/route';

const PATHS: Record<Tab, string[]> = {
  tournament: ['M10 4a6 6 0 1 0 0 12 6 6 0 0 0 0-12z', 'm14.5 14.5 5 5', 'M19 3.5a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3z'],
  cashier: ['M6 4v16', 'M10 4v16', 'M14 4v16', 'M18 4v16', 'M3 15l18-6'],
  billing: ['M6 3h12v18l-3-2-3 2-3-2-3 2z', 'M9 8h6', 'M9 12h6'],
  settings: ['M4 7h10', 'M18 7h2', 'M4 17h4', 'M12 17h8', 'M16 5a2 2 0 1 0 0 4 2 2 0 0 0 0-4z', 'M10 15a2 2 0 1 0 0 4 2 2 0 0 0 0-4z'],
};

export function TabIcon({ tab }: { tab: Tab }) {
  return (
    <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {PATHS[tab].map((d) => (
        <path key={d} d={d} />
      ))}
    </svg>
  );
}
