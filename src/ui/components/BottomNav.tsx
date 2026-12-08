import type { Tab } from '../../app/route';
import { TabIcon } from './Icons';

const ITEMS: Array<[Tab, string]> = [
  ['tournament', 'Turnaj'],
  ['cashier', 'Pokladna'],
  ['billing', 'Vyúčtování'],
  ['settings', 'Nastavení'],
];

export function BottomNav({ tab, onChange }: { tab: Tab; onChange: (t: Tab) => void }) {
  return (
    <nav className="bottom" aria-label="Hlavní navigace">
      {ITEMS.map(([t, label]) => (
        <button key={t} onClick={() => onChange(t)} aria-current={t === tab ? 'page' : undefined}>
          <TabIcon tab={t} />
          {label}
        </button>
      ))}
    </nav>
  );
}
