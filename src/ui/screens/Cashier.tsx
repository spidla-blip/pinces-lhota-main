import { useMemo, useState } from 'react';
import { repo } from '../../data';
import type { Tab } from '../../app/route';
import { useToast } from '../../app/toast';
import { balances, countFor, formatKc, spent } from '../../domain/billing/totals';
import { beerStats } from '../../domain/billing/beer';
import { formatBeerCounts } from '../beerLabels';
import type { Product, Tally } from '../../domain/types';
import type { EveningData } from '../useEveningData';
import { AddPersonDialog } from '../components/AddPersonDialog';
import { BeerKegDialog } from '../components/BeerKegDialog';
import { Dialog } from '../components/Dialog';

const timeFmt = new Intl.DateTimeFormat('cs-CZ', { hour: 'numeric', minute: '2-digit' });
const numberFmt = new Intl.NumberFormat('cs-CZ', { maximumFractionDigits: 1 });
const formatLiters = (ml: number) => numberFmt.format(ml / 1000);
const formatHalfLiters = (ml: number) => numberFmt.format(ml / 500);

export function Cashier({ data, personId, go }: { data: EveningData; personId?: string; go: (t: Tab, pid?: string) => void }) {
  const { run } = useToast();
  const [adding, setAdding] = useState(false);
  const [startingKeg, setStartingKeg] = useState(false);
  const [kegAfterStartProductId, setKegAfterStartProductId] = useState<string | null>(null);
  const [startingKegGroup, setStartingKegGroup] = useState<string | undefined>();
  const [beerWarning, setBeerWarning] = useState<{ product: Product; reason: 'no-keg' | 'capacity'; excessMl?: number } | null>(null);
  const [bump, setBump] = useState<{ id: string; n: number } | null>(null);
  const { people, products, tallies, closed, evening } = data;
  const person = people.find((p) => p.id === personId) ?? people[0];
  const list = useMemo(() => balances(people, tallies, data.payments), [people, tallies, data.payments]);
  const active = products.filter((p) => p.active);
  const beerGroups = [
    ...new Set(
      products.filter((p) => p.active).flatMap((p) => (p.beerGroup?.trim() ? [p.beerGroup.trim()] : [])),
    ),
  ];
  const beer = beerStats(products, tallies, evening.beerKegs);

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

  const tap = async (productId: string) => {
    const saved = await run(() => repo.addTally(evening.id, person.id, productId));
    if (!saved) return false;
    setBump((b) => ({ id: productId, n: (b?.n ?? 0) + 1 }));
    return true;
  };

  const requestTap = (product: Product) => {
    const group = product.beerGroup?.trim();
    if (!group) {
      void tap(product.id);
      return;
    }

    const keg = beer.activeKegs.find((item) => item.keg.group === group);
    if (!keg) {
      setBeerWarning({ product, reason: 'no-keg' });
      return;
    }
    if (
      keg.pouredMl !== undefined &&
      product.beerServingMl !== undefined &&
      keg.pouredMl <= keg.keg.capacityMl &&
      keg.pouredMl + product.beerServingMl > keg.keg.capacityMl
    ) {
      setBeerWarning({
        product,
        reason: 'capacity',
        excessMl: keg.pouredMl + product.beerServingMl - keg.keg.capacityMl,
      });
      return;
    }
    void tap(product.id);
  };

  const startKegFor = (product?: Product) => {
    setBeerWarning(null);
    setKegAfterStartProductId(product?.id ?? null);
    setStartingKegGroup(product?.beerGroup);
    setStartingKeg(true);
  };

  const addAfterKegStarted = async () => {
    if (!kegAfterStartProductId) return true;
    return tap(kegAfterStartProductId);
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

        {beerGroups.length === 0 && (
          <div className="msg">
            Počítadlo zapnete v Nastavení vyplněním skupiny a objemu u položek piva.
            <button className="btn sm" style={{ marginLeft: 10 }} onClick={() => go('settings')}>
              Nastavení inventáře
            </button>
          </div>
        )}

        {beerGroups.length > 0 && (
          <section className="card col" style={{ gap: 8, padding: 14 }} aria-label="Pivní statistiky">
            <div className="row">
              <div>
                <span className="lbl">Celkem vypito</span>
                <div style={{ fontSize: 22, fontWeight: 700 }}>
                  {formatBeerCounts(beer.totalServings - beer.smallServings, beer.smallServings)}
                </div>
              </div>
              <span className="sp" />
              <button className="btn sm" onClick={() => startKegFor()} disabled={closed}>
                Narážím sud
              </button>
            </div>
            {beer.activeKegs.length === 0 ? (
              <span className="hint">Není zaznamenán naražený sud.</span>
            ) : (
              <div className="col" style={{ gap: 4 }}>
                {beer.activeKegs.map(({ keg, servings, smallServings, pouredMl, remainingMl }) => (
                  <div key={keg.id} className="row" style={{ gap: 8 }}>
                    <b>{keg.group}</b>
                    <span className="sp" />
                    <span className="num">
                      {formatBeerCounts(servings - smallServings, smallServings)}
                      {' '}z aktuálního sudu
                      {pouredMl !== undefined &&
                        ` · vytočeno ${formatLiters(pouredMl)} l (${formatHalfLiters(pouredMl)} piv)`}
                    </span>
                    <span className="pill num">
                      {remainingMl === undefined
                        ? 'Doplňte objem porce'
                        : `zbývá ${formatLiters(remainingMl)} l z ${formatLiters(keg.capacityMl)} l`}
                    </span>
                    {pouredMl !== undefined && pouredMl > keg.capacityMl && (
                      <span className="pill w">
                        Přetočeno {formatLiters(pouredMl - keg.capacityMl)} l ({formatHalfLiters(pouredMl - keg.capacityMl)} piv)
                      </span>
                    )}
                  </div>
                ))}
              </div>
            )}
            {beer.unassignedServings > 0 && (
              <span className="pill w">
                {formatBeerCounts(
                  beer.unassignedServings - beer.unassignedSmallServings,
                  beer.unassignedSmallServings,
                )}{' '}
                bez přiřazeného sudu
              </span>
            )}
          </section>
        )}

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
                  onClick={() => requestTap(p)}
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
      {startingKeg && (
        <BeerKegDialog
          eveningId={evening.id}
          groups={beerGroups}
          activeGroups={beer.activeKegs.map(({ keg }) => keg.group)}
          initialGroup={startingKegGroup}
          onAfterStarted={addAfterKegStarted}
          onClose={() => {
            setStartingKeg(false);
            setKegAfterStartProductId(null);
            setStartingKegGroup(undefined);
          }}
        />
      )}
      {beerWarning && (
        <Dialog
          title={beerWarning.reason === 'no-keg' ? 'Není naražený sud' : 'Sud je podle čárek téměř vytočený'}
          onClose={() => setBeerWarning(null)}
        >
          <p style={{ margin: 0 }}>
            {beerWarning.reason === 'no-keg'
              ? `Pro „${beerWarning.product.beerGroup}“ není zaznamenaný aktuální sud.`
              : `Tato porce překročí kapacitu aktuálního sudu asi o ${formatLiters(beerWarning.excessMl ?? 0)} l. Narážíte nový sud?`}
          </p>
          <div className="row">
            <span className="sp" />
            <button className="btn" onClick={() => setBeerWarning(null)}>
              Zrušit
            </button>
            {beerWarning.reason === 'no-keg' ? (
              <button
                className="btn"
                onClick={async () => {
                  if (await tap(beerWarning.product.id)) setBeerWarning(null);
                }}
              >
                Zapsat bez sudu
              </button>
            ) : (
              <button
                className="btn"
                onClick={async () => {
                  if (await tap(beerWarning.product.id)) setBeerWarning(null);
                }}
              >
                Přidat ke stávajícímu
              </button>
            )}
            <button className="btn primary" onClick={() => startKegFor(beerWarning.product)}>
              {beerWarning.reason === 'no-keg' ? 'Narážím sud a zapíšu pivo' : 'Narážím nový sud'}
            </button>
          </div>
        </Dialog>
      )}
    </main>
  );
}
