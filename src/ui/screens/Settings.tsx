import { useEffect, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { repo } from '../../data';
import { useToast } from '../../app/toast';
import type { StorageStatus } from '../../app/storage';
import { formatIban, parseCzAccount } from '../../domain/billing/czAccount';
import { buildMessage } from '../../domain/billing/spd';
import { balances, eveningTotals, formatKc } from '../../domain/billing/totals';
import { beerStats } from '../../domain/billing/beer';
import { formatBeerCounts } from '../beerLabels';
import type { ProductCategory } from '../../domain/types';
import type { EveningData } from '../useEveningData';
import { DraftInput } from '../components/DraftInput';
import { BackupControls } from '../components/BackupControls';
import { Dialog } from '../components/Dialog';
import { AddPersonDialog } from '../components/AddPersonDialog';
import { downloadBackup } from '../backupActions';

const CATEGORIES: Array<[ProductCategory, string]> = [
  ['drink', 'Pití'],
  ['food', 'Jídlo'],
  ['fee', 'Startovné'],
];

const isPrice = (v: string) => /^\d{1,6}$/.test(v.trim());
const kegDateFmt = new Intl.DateTimeFormat('cs-CZ', { dateStyle: 'short', timeStyle: 'short' });
const formatLiters = (ml: number) => new Intl.NumberFormat('cs-CZ', { maximumFractionDigits: 1 }).format(ml / 1000);
const formatHalfLiters = (ml: number) => new Intl.NumberFormat('cs-CZ', { maximumFractionDigits: 1 }).format(ml / 500);

function move<T>(arr: T[], i: number, d: number): T[] {
  const a = [...arr];
  const j = i + d;
  if (j < 0 || j >= a.length) return a;
  [a[i], a[j]] = [a[j], a[i]];
  return a;
}

export function Settings({ data, storage }: { data: EveningData; storage: StorageStatus | null }) {
  const { run, notify } = useToast();
  const { evening, products, people, tallies, closed } = data;
  const [closing, setClosing] = useState(false);
  const [adding, setAdding] = useState(false);
  const [account, setAccount] = useState(evening.account);
  useEffect(() => setAccount(evening.account), [evening.account]);
  const acc = parseCzAccount(account);
  const usedProducts = new Set(tallies.map((t) => t.productId));
  const usedPeople = useLiveQuery(
    async () => new Set((await Promise.all(people.map(async (p) => ((await repo.isPersonUsed(p.id)) ? p.id : '')))).filter(Boolean)),
    [people, tallies, data.payments, data.tournament],
  );
  const preview = buildMessage(evening.messageTemplate, evening.date, people[0]?.name ?? 'Pepa');
  const beer = beerStats(products, tallies, evening.beerKegs);

  const upd = (patch: Parameters<typeof repo.updateEvening>[1]) => run(() => repo.updateEvening(evening.id, patch));

  return (
    <main className="content">
      <div className="col side">
        <section className="card col" style={{ gap: 12 }} aria-labelledby="s-ev">
          <h2 id="s-ev" style={{ fontSize: 20 }}>
            Večer
          </h2>
          <label className="fl">
            Název
            <DraftInput value={evening.name} onCommit={(v) => upd({ name: v.trim() || evening.name })} />
          </label>
          <label className="fl">
            Datum
            <input
              className="field"
              type="date"
              value={evening.date}
              onChange={(e) => e.target.value && upd({ date: e.target.value })}
            />
          </label>
        </section>

        <section className="card col" style={{ gap: 12 }} aria-labelledby="s-qr">
          <h2 id="s-qr" style={{ fontSize: 20 }}>
            Platba QR
          </h2>
          <label className="fl">
            Číslo účtu nebo IBAN
            <input
              className={`field num ${account && !acc.ok ? 'invalid' : ''}`}
              value={account}
              placeholder="19-2000145399/0800"
              inputMode="text"
              autoComplete="off"
              aria-describedby="acc-st"
              onChange={(e) => setAccount(e.target.value)}
              onBlur={() => account !== evening.account && upd({ account: account.trim() })}
            />
          </label>
          <span id="acc-st" className={acc.ok ? 'ok' : 'bad'} aria-live="polite">
            {acc.ok ? `Platný účet · ${formatIban(acc.iban)}` : account ? acc.error : 'Bez účtu nepůjde platit přes QR.'}
          </span>
          <label className="fl">
            Zpráva pro příjemce
            <DraftInput value={evening.messageTemplate} onCommit={(v) => upd({ messageTemplate: v })} />
          </label>
          <span className="hint">
            Proměnné {'{datum}'} a {'{jmeno}'}. Diakritika se odstraní, max. 60 znaků. Ukázka: <b>{preview}</b>
          </span>
        </section>

        <section className="card col" style={{ gap: 10 }} aria-labelledby="s-bk">
          <h2 id="s-bk" style={{ fontSize: 20 }}>
            Záloha a večer
          </h2>
          <div className="row" style={{ gap: 8 }}>
            <BackupControls />
          </div>
          <span className="hint">
            Úložiště:{' '}
            {storage?.persisted === true ? 'trvalé' : storage?.persisted === false ? 'není trvalé, zálohujte' : 'neznámé'}
            {storage?.usageMb != null && ` · využito ${storage.usageMb} MB`}
          </span>
          {closed ? (
            <button className="btn sm" onClick={() => run(() => repo.reopenEvening(evening.id))}>
              Znovu otevřít večer
            </button>
          ) : (
            <button className="btn sm pay" onClick={() => setClosing(true)}>
              Uzavřít večer
            </button>
          )}
        </section>
      </div>

      <section className="card grow col" aria-labelledby="s-inv">
        <div className="row">
          <h1 id="s-inv" style={{ fontSize: 24 }}>
            Inventář a ceny
          </h1>
          <span className="sp" />
          <button
            className="btn sm primary"
            onClick={() => run(() => repo.addProduct(evening.id, { name: 'Nová položka', price: 0, category: 'drink', active: true }))}
          >
            + Položka
          </button>
        </div>
        <div style={{ overflowX: 'auto' }}>
          <table className="inv">
            <thead>
              <tr>
                <th>Položka</th>
                <th style={{ width: 96 }}>Cena Kč</th>
                <th style={{ width: 130 }}>Druh</th>
                <th style={{ width: 290 }}>Pivo: skupina / objem ml</th>
                <th style={{ width: 70, textAlign: 'center' }}>Aktivní</th>
                <th style={{ width: 150 }}>
                  <span className="sr-only">Akce</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {products.map((p, i) => (
                <tr key={p.id}>
                  <td>
                    <DraftInput
                      aria-label="Název položky"
                      value={p.name}
                      validate={(v) => v.trim().length > 0}
                      onCommit={(v) => run(() => repo.updateProduct(p.id, { name: v.trim() }))}
                    />
                  </td>
                  <td>
                    <DraftInput
                      aria-label={`Cena ${p.name}`}
                      className="field num"
                      inputMode="numeric"
                      style={{ textAlign: 'right' }}
                      value={String(p.price)}
                      validate={isPrice}
                      onCommit={(v) => run(() => repo.updateProduct(p.id, { price: Number(v.trim()) }))}
                    />
                  </td>
                  <td>
                    <select
                      className="field"
                      aria-label={`Druh ${p.name}`}
                      value={p.category}
                      onChange={(e) => run(() => repo.updateProduct(p.id, { category: e.target.value as ProductCategory }))}
                    >
                      {CATEGORIES.map(([k, v]) => (
                        <option key={k} value={k}>
                          {v}
                        </option>
                      ))}
                    </select>
                  </td>
                  <td>
                    <div className="row" style={{ gap: 6, flexWrap: 'nowrap' }}>
                      <DraftInput
                        aria-label={`Skupina sudu ${p.name}`}
                        value={p.beerGroup ?? ''}
                        placeholder="např. Pivo 10°"
                        onCommit={(v) => run(() => repo.updateProduct(p.id, { beerGroup: v.trim() || undefined }))}
                      />
                      <DraftInput
                        aria-label={`Objem porce piva ${p.name} v mililitrech`}
                        className="field num"
                        style={{ width: 86, textAlign: 'right' }}
                        inputMode="numeric"
                        value={p.beerServingMl == null ? '' : String(p.beerServingMl)}
                        placeholder="ml"
                        validate={(v) => v.trim() === '' || (/^\d{1,4}$/.test(v.trim()) && Number(v) <= 2000 && Number(v) > 0)}
                        onCommit={(v) =>
                          run(() => repo.updateProduct(p.id, { beerServingMl: v.trim() ? Number(v.trim()) : undefined }))
                        }
                      />
                    </div>
                  </td>
                  <td style={{ textAlign: 'center' }}>
                    <input
                      type="checkbox"
                      aria-label={`${p.name} aktivní`}
                      checked={p.active}
                      style={{ width: 22, height: 22, accentColor: 'var(--les)' }}
                      onChange={(e) => run(() => repo.updateProduct(p.id, { active: e.target.checked }))}
                    />
                  </td>
                  <td>
                    <div className="row" style={{ gap: 4, flexWrap: 'nowrap' }}>
                      <button
                        className="btn sm icon-btn"
                        aria-label={`Posunout ${p.name} nahoru`}
                        disabled={i === 0}
                        onClick={() => run(() => repo.reorderProducts(evening.id, move(products, i, -1).map((x) => x.id)))}
                      >
                        ↑
                      </button>
                      <button
                        className="btn sm icon-btn"
                        aria-label={`Posunout ${p.name} dolů`}
                        disabled={i === products.length - 1}
                        onClick={() => run(() => repo.reorderProducts(evening.id, move(products, i, 1).map((x) => x.id)))}
                      >
                        ↓
                      </button>
                      {!usedProducts.has(p.id) && (
                        <button
                          className="btn sm icon-btn"
                          aria-label={`Smazat ${p.name}`}
                          onClick={() => run(() => repo.removeProduct(p.id))}
                        >
                          ✕
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <span className="hint">
          Změna ceny platí jen pro nové čárky. Použitou položku nejde smazat, jen vypnout. Pořadí určuje dlaždice v Pokladně.
          {' '}U piva vyplňte společnou skupinu sudu a objem porce. Malé a velké pivo ze stejného sudu mají stejnou skupinu.
        </span>

        <details className="card">
          <summary style={{ cursor: 'pointer', fontWeight: 700 }}>Historie sudů</summary>
          <div className="col" style={{ gap: 8, marginTop: 12 }}>
            {beer.unassignedServings > 0 && (
              <div className="msg">
                Bez přiřazení ke konkrétnímu sudu: {formatBeerCounts(
                  beer.unassignedServings - beer.unassignedSmallServings,
                  beer.unassignedSmallServings,
                )}.
              </div>
            )}
            {beer.kegHistory.length === 0 ? (
              <span className="hint">Zatím nebyl zaznamenán žádný sud.</span>
            ) : (
              [...beer.kegHistory].reverse().map(({ keg, servings, smallServings, pouredMl, remainingMl, overrunMl }) => (
                <div key={keg.id} className="row" style={{ justifyContent: 'space-between', borderBottom: '1px solid var(--line)', paddingBottom: 8 }}>
                  <div>
                    <b>{keg.group} · {formatLiters(keg.capacityMl)} l</b>
                    <div className="hint">
                      Naražen {kegDateFmt.format(keg.tappedAt)}
                      {keg.finishedAt ? ` · ukončen ${kegDateFmt.format(keg.finishedAt)}` : ' · aktuální'}
                    </div>
                  </div>
                  <div className="num" style={{ textAlign: 'right' }}>
                    {formatBeerCounts(servings - smallServings, smallServings)}
                    {pouredMl === undefined ? (
                      <div className="hint">Nelze určit litry: chybí objem porce</div>
                    ) : (
                      <div className="hint">
                        Vytočeno {formatLiters(pouredMl)} l ({formatHalfLiters(pouredMl)} piv)
                        {overrunMl && overrunMl > 0
                          ? ` · přetočeno ${formatLiters(overrunMl)} l (${formatHalfLiters(overrunMl)} piv)`
                          : remainingMl !== undefined
                            ? ` · zbývalo ${formatLiters(remainingMl)} l`
                            : ''}
                      </div>
                    )}
                  </div>
                </div>
              ))
            )}
          </div>
        </details>

        <div className="row" style={{ marginTop: 12 }}>
          <h2 style={{ fontSize: 20 }}>Lidé</h2>
          <span className="sp" />
          <button className="btn sm ghost" onClick={() => setAdding(true)}>
            + Přidat osobu
          </button>
        </div>
        {people.length === 0 && <p className="hint">Zatím nikdo.</p>}
        <div className="col" style={{ gap: 6 }}>
          {people.map((p, i) => (
            <div key={p.id} className="row" style={{ gap: 8, flexWrap: 'nowrap' }}>
              <DraftInput
                aria-label="Jméno"
                className="field grow"
                value={p.name}
                validate={(v) => v.trim().length > 0}
                onCommit={(v) => run(() => repo.updatePerson(p.id, { name: v }))}
              />
              <label className="chk" style={{ whiteSpace: 'nowrap' }}>
                <input
                  type="checkbox"
                  checked={p.isPlayer}
                  onChange={(e) => run(() => repo.updatePerson(p.id, { isPlayer: e.target.checked }))}
                />
                Hráč
              </label>
              <button
                className="btn sm icon-btn"
                aria-label={`Posunout ${p.name} nahoru`}
                disabled={i === 0}
                onClick={() => run(() => repo.reorderPeople(evening.id, move(people, i, -1).map((x) => x.id)))}
              >
                ↑
              </button>
              <button
                className="btn sm icon-btn"
                aria-label={`Posunout ${p.name} dolů`}
                disabled={i === people.length - 1}
                onClick={() => run(() => repo.reorderPeople(evening.id, move(people, i, 1).map((x) => x.id)))}
              >
                ↓
              </button>
              {usedPeople && !usedPeople.has(p.id) ? (
                <button className="btn sm icon-btn" aria-label={`Odebrat ${p.name}`} onClick={() => run(() => repo.removePerson(p.id))}>
                  ✕
                </button>
              ) : (
                <span style={{ width: 44, flexShrink: 0 }} />
              )}
            </div>
          ))}
        </div>
      </section>

      {adding && (
        <AddPersonDialog eveningId={evening.id} existing={people} defaultPlayer onClose={() => setAdding(false)} />
      )}
      {closing && (
        <CloseEveningDialog
          data={data}
          onClose={() => setClosing(false)}
          onConfirm={() =>
            run(async () => {
              await repo.closeEvening(evening.id);
              notify('Večer je uzavřený.');
              setClosing(false);
            })
          }
        />
      )}
    </main>
  );
}

function CloseEveningDialog(props: { data: EveningData; onClose: () => void; onConfirm: () => void }) {
  const { run } = useToast();
  const { people, tallies, payments } = props.data;
  const list = balances(people, tallies, payments);
  const unpaid = list.filter((b) => b.due > 0);
  const totals = eveningTotals(list);
  return (
    <Dialog title="Uzavřít večer?" onClose={props.onClose}>
      <p style={{ margin: 0 }}>
        Po uzavření nepůjde psát čárky ani přijímat platby. Večer jde později znovu otevřít.
      </p>
      <div className="row" style={{ gap: 8 }}>
        <span className="pill g num">Zaplaceno {formatKc(totals.paid)}</span>
        <span className="pill w num">Zbývá {formatKc(totals.due)}</span>
      </div>
      {unpaid.length > 0 ? (
        <div className="col" style={{ gap: 6 }}>
          <span className="lbl">Nezaplaceno ({unpaid.length})</span>
          <table className="tb">
            <tbody>
              {unpaid.map((b) => (
                <tr key={b.person.id}>
                  <td>{b.person.name}</td>
                  <td className="r num" style={{ color: 'var(--drevo)', fontWeight: 600 }}>
                    {formatKc(b.due)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="msg ok">Všichni mají zaplaceno.</div>
      )}
      <div className="msg">Doporučujeme před uzavřením stáhnout zálohu.</div>
      <div className="row">
        <button className="btn ghost" onClick={() => run(downloadBackup)}>
          Stáhnout zálohu
        </button>
        <span className="sp" />
        <button className="btn" onClick={props.onClose}>
          Zpět
        </button>
        <button className="btn pay" onClick={props.onConfirm}>
          Uzavřít večer
        </button>
      </div>
    </Dialog>
  );
}
