import { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { repo } from '../../data';
import { navigate } from '../../app/route';
import { useToast } from '../../app/toast';
import type { StorageStatus } from '../../app/storage';
import { weekdayDateCz } from '../../domain/dates';
import { formatKc } from '../../domain/billing/totals';
import type { Evening } from '../../domain/types';
import { BackupControls } from '../components/BackupControls';
import { Dialog } from '../components/Dialog';

interface Row {
  evening: Evening;
  people: number;
  total: number;
  mode?: string;
}

export function Evenings({ storage }: { storage: StorageStatus | null }) {
  const { run } = useToast();
  const [deleting, setDeleting] = useState<Evening | null>(null);
  const [confirmationName, setConfirmationName] = useState('');
  const rows = useLiveQuery(async (): Promise<Row[]> => {
    const evenings = await repo.listEvenings();
    return Promise.all(
      evenings.map(async (evening) => {
        const [people, tallies, t] = await Promise.all([
          repo.listPeople(evening.id),
          repo.listTallies(evening.id),
          repo.getTournament(evening.id),
        ]);
        const total = tallies.reduce((s, x) => (x.voidedAt === undefined ? s + x.unitPrice : s), 0);
        return { evening, people: people.length, total, mode: t ? { knockout: 'pavouk', round_robin: 'tabulka', groups_knockout: 'skupiny + pavouk' }[t.mode] : undefined };
      }),
    );
  });

  const open = rows?.filter((r) => r.evening.status === 'open') ?? [];
  const closed = rows?.filter((r) => r.evening.status === 'closed') ?? [];

  const create = () =>
    run(async () => {
      const latest = rows?.[0]?.evening;
      const e = await repo.createEvening(latest?.id);
      navigate({ name: 'evening', eveningId: e.id, tab: latest ? 'cashier' : 'settings' });
    });

  const openEvening = (id: string) => navigate({ name: 'evening', eveningId: id, tab: 'cashier' });
  const confirmDelete = () => {
    if (!deleting || confirmationName !== deleting.name) return;
    run(async () => {
      await repo.deleteEvening(deleting.id);
      setDeleting(null);
      setConfirmationName('');
    });
  };

  return (
    <main className="content">
      <div className="col grow">
        <div className="row">
          <h1 style={{ fontSize: 36 }}>Večery</h1>
          <span className="sp" />
          <button className="btn primary" onClick={create}>
            + Nový večer
          </button>
        </div>
        {rows && rows.length > 0 && (
          <p className="hint" style={{ margin: 0 }}>
            Nový večer převezme nastavení, inventář a lidi z posledního večera.
          </p>
        )}

        {rows === undefined && <p className="muted">Načítám…</p>}
        {rows?.length === 0 && (
          <div className="card col" style={{ alignItems: 'flex-start' }}>
            <h2 style={{ fontSize: 22 }}>Vítejte</h2>
            <p style={{ margin: 0 }} className="muted">
              Zatím tu není žádný večer. Založte první, nastavte účet pro QR platby a přidejte lidi.
            </p>
            <button className="btn primary" onClick={create}>
              Založit první večer
            </button>
          </div>
        )}

        {open.map((r) => (
          <div key={r.evening.id} className="card row" style={{ background: 'var(--les)', color: 'var(--les-ink)', border: 0 }}>
            <div className="grow">
              <span className="lbl" style={{ color: 'inherit', opacity: 0.85 }}>
                Probíhá
              </span>
              <h2 style={{ fontSize: 24 }}>
                {weekdayDateCz(r.evening.date)} · {r.evening.name}
              </h2>
              <span style={{ fontSize: 14, opacity: 0.85 }}>
                {r.people} lidí{r.mode ? ` · ${r.mode}` : ''}
              </span>
            </div>
            <span className="num" style={{ fontWeight: 700, fontSize: 20 }}>
              {formatKc(r.total)}
            </span>
            <button
              className="btn"
              style={{ background: '#fff', color: 'var(--les)', border: 0 }}
              onClick={() => openEvening(r.evening.id)}
            >
              Pokračovat
            </button>
            <button className="btn sm danger" onClick={() => setDeleting(r.evening)}>
              Smazat
            </button>
          </div>
        ))}

        {closed.length > 0 && <span className="lbl">Uzavřené večery</span>}
        {closed.map((r) => (
          <div key={r.evening.id} className="card row">
            <div className="grow">
              <h2 style={{ fontSize: 20 }}>
                {weekdayDateCz(r.evening.date)} · {r.evening.name}
              </h2>
              <span className="hint">
                {r.people} lidí{r.mode ? ` · ${r.mode}` : ''}
              </span>
            </div>
            <span className="num" style={{ fontWeight: 600 }}>
              {formatKc(r.total)}
            </span>
            <span className="pill">Uzavřeno</span>
            <button className="btn sm" onClick={() => openEvening(r.evening.id)}>
              Otevřít
            </button>
            <button className="btn sm danger" onClick={() => setDeleting(r.evening)}>
              Smazat
            </button>
          </div>
        ))}

        <div className="card row">
          <span className="grow hint">
            Data jsou jen v tomto zařízení.{' '}
            {storage?.persisted === true
              ? 'Úložiště je trvalé.'
              : storage?.persisted === false
                ? 'Prohlížeč nepovolil trvalé úložiště, pravidelně zálohujte.'
                : ''}{' '}
            Na iPadu nainstalujte přes „Přidat na plochu“.
          </span>
          <BackupControls />
        </div>
      </div>
      {deleting && (
        <Dialog
          title="Smazat večer?"
          label="Nevratná akce"
          onClose={() => {
            setDeleting(null);
            setConfirmationName('');
          }}
        >
          <div className="col" style={{ gap: 12 }}>
            <p role="alert" style={{ margin: 0 }}>
              Trvale se smaže večer „{deleting.name}“ včetně lidí, inventáře, čárek, plateb, turnaje a výsledků.
              Tuto akci nelze vrátit.
            </p>
            <label className="col" style={{ gap: 6 }}>
              <span className="lbl">Pro potvrzení napište přesný název večera</span>
              <input
                className="field"
                aria-label="Název večera pro potvrzení"
                value={confirmationName}
                onChange={(e) => setConfirmationName(e.target.value)}
                autoFocus
              />
            </label>
            <div className="row">
              <span className="sp" />
              <button
                className="btn"
                onClick={() => {
                  setDeleting(null);
                  setConfirmationName('');
                }}
              >
                Zrušit
              </button>
              <button className="btn danger" disabled={confirmationName !== deleting.name} onClick={confirmDelete}>
                Smazat celý večer
              </button>
            </div>
          </div>
        </Dialog>
      )}
    </main>
  );
}
