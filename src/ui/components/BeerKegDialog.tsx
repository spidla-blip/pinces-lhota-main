import { useState } from 'react';
import { repo } from '../../data';
import { useToast } from '../../app/toast';
import { Dialog } from './Dialog';

export function BeerKegDialog(props: {
  eveningId: string;
  groups: string[];
  activeGroups: string[];
  initialGroup?: string;
  onAfterStarted?: () => Promise<boolean>;
  onClose: () => void;
}) {
  const { run } = useToast();
  const [group, setGroup] = useState(
    props.initialGroup && props.groups.includes(props.initialGroup) ? props.initialGroup : (props.groups[0] ?? ''),
  );
  const [capacityLiters, setCapacityLiters] = useState('50');
  const capacity = Number(capacityLiters);
  const validCapacity = Number.isInteger(capacity) && capacity >= 1 && capacity <= 200;

  const start = async () => {
    const keg = await run(() => repo.startKeg(props.eveningId, group, capacity * 1000));
    if (!keg) return;
    if (props.onAfterStarted) await props.onAfterStarted();
    props.onClose();
  };

  return (
    <Dialog title="Narážím sud" onClose={props.onClose}>
      <label className="fl">
        Druh piva
        <select className="field" value={group} onChange={(e) => setGroup(e.target.value)}>
          {props.groups.map((option) => (
            <option key={option} value={option}>
              {option}
            </option>
          ))}
        </select>
      </label>
      <label className="fl">
        Objem sudu v litrech
        <input
          className={`field num ${validCapacity ? '' : 'invalid'}`}
          type="number"
          min={1}
          max={200}
          step={1}
          inputMode="numeric"
          value={capacityLiters}
          onChange={(e) => setCapacityLiters(e.target.value)}
        />
      </label>
      <p className="hint" style={{ margin: 0 }}>
        Malá i velká piva se počítají společně, pokud mají v inventáři stejnou skupinu sudu.
        {props.activeGroups.includes(group)
          ? ' Narážení nového sudu stejné skupiny uzavře předchozí.'
          : props.activeGroups.length > 0
            ? ' Ostatní aktivní sudy zůstanou v evidenci, lze tedy sledovat více druhů současně.'
            : ''}
      </p>
      <div className="row">
        <span className="sp" />
        <button className="btn" onClick={props.onClose}>
          Zrušit
        </button>
        <button className="btn primary" disabled={!group || !validCapacity} onClick={() => void start()}>
          Potvrdit naražení
        </button>
      </div>
    </Dialog>
  );
}
