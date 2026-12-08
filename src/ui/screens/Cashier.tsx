import { useMemo, useState } from 'react';
import { repo } from '../../data';
import type { Tab } from '../../app/route';
import { useToast } from '../../app/toast';
import { balances, countFor, formatKc, spent } from '../../domain/billing/totals';
import type { Tally } from '../../domain/types';
import type { EveningData } from '../useEveningData';
import { AddPersonDialog } from '../components/AddPersonDialog';

const timeFmt = new Intl.DateTimeFormat('cs-CZ', { hour: 'numeric', minute: '2-digit' });

export function Cashier({ data, personId, go }: { data: EveningData; personId?: string; go: (t: Tab, pid?: string) => void }) {
  const { run } = useToast();
  const [adding, setAdding] = useState(false);
  const [bump, setBump] = useState<{ id: string; n: number } | null>(null);
  const { people, products, tallies, closed, evening } = data;
  const person = people.find((p) => p.id === personId) ?? people[0];
  const list = useMemo(() => balances(people, tallies, data.payments), [people, tallies, data.payments]);
  const active = products.filter((p) => p.active);

  if (people.length === 0) {
    return (
      <main className="content">
        <div className="card grow col" style={{ alignItems: 'flex-start' }}>
          <h1 style={{ fontSize: 28 }}>Pokladna</h1>
          <p className="muted" style={{ margin: 0 }}>
            Zatím tu nikdo není. Přidejte hráče nebo hosty.
          </p>
          <button className="btn primary" onClick={() => setAdding(true)} disabled={closed}>
            + Přidat osobu
          </button>
        </div>
        {adding && (
          <AddPersonDialog
            eveningId={evening.id}
            existing={people}
            defaultPlayer
            onAdded={(p) => go('cashier', p.id)}
            onClose={() => setAdding(false)}
          />
        )}
      </main>
    );
  }

  const mine = tallies.filter((t) => t.personId === person.id && t.voidedAt === undefined);
  const last: Tally | undefined = mine[mine.length - 1];
  const productName = (id: string) => products.find((p) => p.id === id)?.name ?? 'Smazaná položka';

  const tap = (productId: string) => {
    setBump((b) => ({ id: productId, n: (b?.n ?? 0) + 1 }));
    run(() => repo.addTally(evening.id, person.id, productId));
  };

  return (
    <main className="content">
      <section className="card tight side" aria-label="Lidé">
        <div className="row" style={{ padding: '4px 8px 10px 12px' }}>
          <h2 style={{ fontSize: 20 }}>Lidé</h2>
          <span className="sp" />
          <button className="btn sm ghost" onClick={() => setAdding(true)} disabled={closed}>
            + Přidat
          </button>
        </div>
        <div className="list">
          {list.map(({ person: x, spent: s, status }) => (
            <button
              key={x.id}
              className={`pick ${x.id === person.id ? 'on' : ''}`}
              aria-pressed={x.id === person.id}
              onClick={() => go('cashier', x.id)}
            >
              <span>
                <b>{x.name}</b>
                <small className={status === 'paid' ? 'st-paid' : undefined}>
                  {x.isPlayer ? 'Hráč' : 'Host'}
                  {status === 'paid' ? ' · zaplaceno' : status === 'partial' ? ' · doplatit' : ''}
                </small>
              </span>
              <b className="num">{formatKc(s)}</b>
            </button>
          ))}
        </div>
      </section>

      <section className="card grow col" aria-label={`Účet: ${person.name}`}>
        <div className="row" style={{ alignItems: 'flex-end' }}>
          <div className="grow">
            <span className="lbl">{person.isPlayer ? 'Hráč' : 'Host'}</span>
            <h1 style={{ fontSize: 36 }}>{person.name}</h1>
          </div>
          <div style={{ textAlign: 'right' }}>
            <span className="lbl">Útrata</span>
            <div className="amount" style={{ color: 'var(--les)' }} aria-live="polite">
              {formatKc(spent(person.id, tallies))}
            </div>
          </div>
        </div>

        {active.length === 0 ? (
          <p className="empty">
            Žádné aktivní položky.{' '}
            <button className="btn sm" onClick={() => go('settings')}>
              Upravit inventář
            </button>
          </p>
        ) : (
          <div className="prods">
            {active.map((p) => {
              const c = countFor(person.id, p.id, tallies);
              return (
                <button
                  key={p.id}
                  className={`prod ${bump?.id === p.id ? 'bump' : ''}`}
                  onClick={() => tap(p.id)}
                  onAnimationEnd={() => setBump(null)}
                  disabled={closed}
                  aria-label={`Přidat ${p.name}, ${formatKc(p.price)}${c ? `, zatím ${c} kusů` : ''}`}
                >
                  <b>{p.name}</b>
                  <span className="num">{formatKc(p.price)}</span>
                  {c > 0 && <span className="cnt num">{c}×</span>}
                </button>
              );
            })}
          </div>
        )}

        <div className="row" style={{ borderTop: '1px solid var(--line)', paddingTop: 14 }}>
          <div className="grow">
            <span className="lbl">Poslední čárka</span>
            <div>{last ? `${productName(last.productId)} · ${timeFmt.format(last.createdAt)}` : 'Zatím nic'}</div>
          </div>
          <button
            className="btn"
            disabled={!last || closed}
            onClick={() => run(() => repo.voidLastTally(evening.id, person.id))}
          >
            ↶ Vrátit poslední
          </button>
          <button className="btn pay" onClick={() => go('billing', person.id)}>
            K vyúčtování
          </button>
        </div>
      </section>

      {adding && (
        <AddPersonDialog
          eveningId={evening.id}
          existing={people}
          defaultPlayer={false}
          onAdded={(p) => go('cashier', p.id)}
          onClose={() => setAdding(false)}
        />
      )}
    </main>
  );
}
