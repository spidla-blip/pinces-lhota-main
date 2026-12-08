import { useEffect, useMemo, useState } from 'react';
import QRCode from 'qrcode';
import { repo } from '../../data';
import type { Tab } from '../../app/route';
import { useToast } from '../../app/toast';
import { balances, breakdown, eveningTotals, formatKc, nextUnpaid, type PersonBalance } from '../../domain/billing/totals';
import { parseCzAccount } from '../../domain/billing/czAccount';
import { buildMessage, buildSpd } from '../../domain/billing/spd';
import type { EveningData } from '../useEveningData';

function statusText(b: PersonBalance, lastMethod?: 'cash' | 'qr'): [string, string | undefined] {
  switch (b.status) {
    case 'nothing':
      return ['Nic k úhradě', undefined];
    case 'paid':
      return [lastMethod === 'qr' ? 'Zaplaceno QR' : 'Zaplaceno hotově', 'st-paid'];
    case 'partial':
      return [`Doplatit ${formatKc(b.due)}`, 'st-due'];
    default:
      return ['Nezaplaceno', 'st-due'];
  }
}

export function QrSvg({ text }: { text: string }) {
  const [svg, setSvg] = useState('');
  useEffect(() => {
    let alive = true;
    QRCode.toString(text, { type: 'svg', errorCorrectionLevel: 'M', margin: 2, color: { dark: '#1E2420', light: '#FFFFFF' } })
      .then((s) => alive && setSvg(s))
      .catch(() => alive && setSvg(''));
    return () => {
      alive = false;
    };
  }, [text]);
  return <div className="qr" role="img" aria-label="QR Platba" dangerouslySetInnerHTML={{ __html: svg }} />;
}

export function Billing({ data, personId, go }: { data: EveningData; personId?: string; go: (t: Tab, pid?: string) => void }) {
  const { run } = useToast();
  const { people, tallies, payments, products, evening, closed } = data;
  const list = useMemo(() => balances(people, tallies, payments), [people, tallies, payments]);
  const totals = eveningTotals(list);

  if (people.length === 0) {
    return (
      <main className="content">
        <div className="card grow">
          <p className="empty">Nikdo tu ještě není. Lidi přidáte v Pokladně.</p>
        </div>
      </main>
    );
  }

  const fallback = list.find((b) => b.due > 0) ?? list[0];
  const current = list.find((b) => b.person.id === personId) ?? fallback;
  const p = current.person;
  const lines = breakdown(p.id, tallies, products);
  const myPayments = payments.filter((x) => x.personId === p.id);
  const lastMethod = (id: string) => payments.filter((x) => x.personId === id).at(-1)?.method;
  const acc = parseCzAccount(evening.account);
  const message = buildMessage(evening.messageTemplate, evening.date, p.name);
  const spd = acc.ok && current.due > 0 ? buildSpd(acc.iban, current.due, message) : null;

  const pay = (method: 'cash' | 'qr') =>
    run(async () => {
      await repo.addPayment({ eveningId: evening.id, personId: p.id, amount: current.due, method });
      const after = list.map((b) => (b.person.id === p.id ? { ...b, due: 0 } : b));
      const next = nextUnpaid(after, p.id);
      if (next) go('billing', next);
    });

  return (
    <main className="content">
      <section className="card tight side" aria-label="Stav plateb">
        <div style={{ padding: '4px 12px 10px' }}>
          <h2 style={{ fontSize: 20 }}>Vyúčtování</h2>
          <div className="row" style={{ marginTop: 10, gap: 8 }}>
            <span className="pill g num">Zaplaceno {formatKc(totals.paid)}</span>
            <span className="pill w num">Zbývá {formatKc(totals.due)}</span>
          </div>
        </div>
        <div className="list">
          {list.map((b) => {
            const [text, cls] = statusText(b, lastMethod(b.person.id));
            const on = b.person.id === p.id;
            return (
              <button key={b.person.id} className={`pick ${on ? 'on' : ''}`} aria-pressed={on} onClick={() => go('billing', b.person.id)}>
                <span>
                  <b>{b.person.name}</b>
                  <small className={cls}>{text}</small>
                </span>
                <b className="num">{formatKc(b.spent)}</b>
              </button>
            );
          })}
        </div>
      </section>

      <section className="card grow row" style={{ alignItems: 'stretch', gap: 24 }} aria-label={`Platba: ${p.name}`}>
        <div className="col grow" style={{ minWidth: 260 }}>
          <div>
            <span className="lbl">{p.isPlayer ? 'Hráč' : 'Host'}</span>
            <h1 style={{ fontSize: 36 }}>{p.name}</h1>
          </div>
          <table className="tb">
            <thead>
              <tr>
                <th>Položka</th>
                <th className="r">Ks</th>
                <th className="r">Cena</th>
                <th className="r">Celkem</th>
              </tr>
            </thead>
            <tbody className="num">
              {lines.length === 0 && (
                <tr>
                  <td colSpan={4} className="muted">
                    Bez útraty
                  </td>
                </tr>
              )}
              {lines.map((l) => (
                <tr key={`${l.productId}|${l.unitPrice}`}>
                  <td>{l.name}</td>
                  <td className="r">{l.count}</td>
                  <td className="r muted">{formatKc(l.unitPrice)}</td>
                  <td className="r">
                    <b>{formatKc(l.total)}</b>
                  </td>
                </tr>
              ))}
              {current.paid > 0 && (
                <tr>
                  <td>Zaplaceno</td>
                  <td />
                  <td />
                  <td className="r" style={{ color: 'var(--les)' }}>
                    −{formatKc(current.paid)}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
          <div className="row">
            <span className="muted">K úhradě</span>
            <span className="sp" />
            <span className="amount" style={{ color: 'var(--drevo)' }}>
              {formatKc(current.due)}
            </span>
          </div>
          <div className="row" style={{ marginTop: 'auto' }}>
            <button className="btn primary grow" disabled={closed || current.due <= 0 || !acc.ok} onClick={() => pay('qr')}>
              Zaplaceno QR
            </button>
            <button className="btn pay grow" disabled={closed || current.due <= 0} onClick={() => pay('cash')}>
              Zaplaceno hotově
            </button>
          </div>
          {myPayments.length > 0 && !closed && (
            <button
              className="btn sm"
              style={{ alignSelf: 'flex-start' }}
              onClick={() => run(() => repo.removeLastPayment(evening.id, p.id))}
            >
              Zrušit poslední platbu ({formatKc(myPayments.at(-1)!.amount)})
            </button>
          )}
        </div>

        <div className="col" style={{ width: 300, background: 'var(--bg)', borderRadius: 14, padding: 18, alignItems: 'center' }}>
          <span className="lbl" style={{ alignSelf: 'flex-start' }}>
            QR Platba
          </span>
          {current.due <= 0 ? (
            <p className="empty">Není co platit.</p>
          ) : !acc.ok ? (
            <div className="col" style={{ alignItems: 'flex-start', width: '100%' }}>
              <div className="msg bad">{evening.account ? acc.error : 'Účet pro QR platby není nastavený.'}</div>
              <button className="btn sm" onClick={() => go('settings')}>
                Nastavit účet
              </button>
            </div>
          ) : (
            <>
              {spd && <QrSvg text={spd} />}
              <dl style={{ width: '100%', fontSize: 13, display: 'grid', gridTemplateColumns: 'auto 1fr', gap: '4px 10px', margin: 0 }}>
                <dt className="muted">Účet</dt>
                <dd className="num" style={{ textAlign: 'right', margin: 0 }}>
                  {evening.account}
                </dd>
                <dt className="muted">Částka</dt>
                <dd className="num" style={{ textAlign: 'right', margin: 0, fontWeight: 700 }}>
                  {formatKc(current.due)}
                </dd>
                <dt className="muted">Zpráva</dt>
                <dd style={{ textAlign: 'right', margin: 0, overflowWrap: 'anywhere' }}>{message}</dd>
              </dl>
            </>
          )}
        </div>
      </section>
    </main>
  );
}
