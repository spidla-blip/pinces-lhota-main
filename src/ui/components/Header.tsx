import { navigate } from '../../app/route';
import { weekdayDateCz } from '../../domain/dates';
import { formatKc } from '../../domain/billing/totals';
import type { EveningData } from '../useEveningData';
import { Mark } from './Mark';

export function Header({ data }: { data?: EveningData }) {
  const total = data ? data.tallies.reduce((s, t) => (t.voidedAt === undefined ? s + t.unitPrice : s), 0) : 0;
  return (
    <header className="top">
      <button className="brand" onClick={() => navigate({ name: 'evenings' })} aria-label="Pinčes Lhota Netřeba, přehled večerů">
        <Mark />
        <span>
          <b>Pinčes</b>
          <small>Lhota Netřeba</small>
        </span>
      </button>
      {data && (
        <div className="meta">
          <span>
            {weekdayDateCz(data.evening.date)}
            {data.closed ? ' · uzavřeno' : ''}
          </span>
          <span className="num">{data.people.length} lidí</span>
          <span>
            Celkem <strong className="num">{formatKc(total)}</strong>
          </span>
        </div>
      )}
    </header>
  );
}
