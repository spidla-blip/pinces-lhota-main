import { useState } from 'react';
import { repo } from '../../data';
import type { EveningData } from '../useEveningData';
import { useToast } from '../../app/toast';
import { AddPersonDialog } from './AddPersonDialog';
import { Dialog } from './Dialog';

export function AddTournamentPlayerDialog(props: { data: EveningData; onClose: () => void }) {
  const { run } = useToast();
  const [addingNew, setAddingNew] = useState(false);
  const tournament = props.data.tournament;
  if (!tournament) return null;

  const candidates = props.data.people.filter((person) => !tournament.playerIds.includes(person.id));
  const addExisting = (personId: string) =>
    run(async () => {
      await repo.addTournamentPlayer(tournament.id, personId);
      props.onClose();
    });

  if (addingNew) {
    return (
      <AddPersonDialog
        eveningId={props.data.evening.id}
        existing={props.data.people}
        defaultPlayer
        hidePlayerChoice
        onAdded={(person) => repo.addTournamentPlayer(tournament.id, person.id)}
        onClose={() => setAddingNew(false)}
      />
    );
  }

  const help =
    tournament.mode === 'round_robin'
      ? 'Nový hráč dostane zápas proti každému účastníkovi.'
      : tournament.mode === 'groups_knockout'
        ? 'Nový hráč se zařadí do nejmenší skupiny a odehraje zápasy s jejími hráči.'
        : 'Pavouk se znovu rozlosuje. Přidání je možné jen před prvním výsledkem.';

  return (
    <Dialog title="Přidat hráče do turnaje" onClose={props.onClose}>
      <div className="col">
        <p className="hint">{help}</p>
        {candidates.length > 0 ? (
          <div className="col" style={{ gap: 8 }}>
            {candidates.map((person) => (
              <button
                key={person.id}
                className="pick"
                style={{ minHeight: 52 }}
                onClick={() => addExisting(person.id)}
                aria-label={`Přidat do turnaje: ${person.name}`}
              >
                <span>{person.name}</span>
                <small className="hint">{person.isPlayer ? 'Hráč' : 'Host · označit jako hráče'}</small>
              </button>
            ))}
          </div>
        ) : (
          <p className="hint">V pokladně zatím není žádná další osoba.</p>
        )}
        <div className="row">
          <button className="btn sm" onClick={() => setAddingNew(true)}>
            + Přidat nového hráče
          </button>
          <span className="sp" />
          <button className="btn" onClick={props.onClose}>
            Zrušit
          </button>
        </div>
      </div>
    </Dialog>
  );
}
