import { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { repo } from '../../data';
import { useToast } from '../../app/toast';
import type { Person } from '../../domain/types';
import { Dialog } from './Dialog';

export function AddPersonDialog(props: {
  eveningId: string;
  existing: Person[];
  defaultPlayer: boolean;
  hidePlayerChoice?: boolean;
  onAdded?: (p: Person) => void | Promise<void>;
  onClose: () => void;
}) {
  const { run } = useToast();
  const [name, setName] = useState('');
  const [player, setPlayer] = useState(props.defaultPlayer);
  const known = useLiveQuery(() => repo.listKnownNames(props.eveningId), [props.eveningId]) ?? [];
  const taken = new Set(props.existing.map((p) => p.name.toLocaleLowerCase('cs')));
  const suggestions = known.filter((n) => !taken.has(n.toLocaleLowerCase('cs'))).slice(0, 12);
  const duplicate = taken.has(name.trim().toLocaleLowerCase('cs'));

  const add = async (n: string) => {
    const p = await run(async () => {
      const created = await repo.addPerson(props.eveningId, { name: n, isPlayer: player });
      await props.onAdded?.(created);
      return created;
    });
    if (p) props.onClose();
  };

  return (
    <Dialog title="Přidat osobu" onClose={props.onClose}>
      <form
        className="col"
        onSubmit={(e) => {
          e.preventDefault();
          if (name.trim()) add(name);
        }}
      >
        <label className="fl">
          Jméno
          <input className="field" value={name} onChange={(e) => setName(e.target.value)} autoComplete="off" autoFocus required />
        </label>
        {duplicate && <span className="bad">Osoba s tímto jménem už tu je.</span>}
        {!props.hidePlayerChoice && (
          <label className="chk">
            <input type="checkbox" checked={player} onChange={(e) => setPlayer(e.target.checked)} />
            Hraje turnaj (hráč)
          </label>
        )}
        {suggestions.length > 0 && (
          <div className="col" style={{ gap: 8 }}>
            <span className="lbl">Z minulých večerů</span>
            <div className="row" style={{ gap: 6 }}>
              {suggestions.map((n) => (
                <button type="button" key={n} className="btn sm" onClick={() => add(n)}>
                  {n}
                </button>
              ))}
            </div>
          </div>
        )}
        <div className="row">
          <span className="sp" />
          <button type="button" className="btn" onClick={props.onClose}>
            Zrušit
          </button>
          <button className="btn primary" disabled={!name.trim() || duplicate}>
            Přidat
          </button>
        </div>
      </form>
    </Dialog>
  );
}
