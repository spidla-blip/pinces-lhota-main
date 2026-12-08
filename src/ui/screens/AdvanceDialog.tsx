import { useState } from 'react';
import { repo } from '../../data';
import { useToast } from '../../app/toast';
import {
  canSwap,
  crossoverLabels,
  groupLetter,
  groupStandings,
  qualifierTie,
  type GroupConfig,
} from '../../domain/tournament/groups';
import type { EveningData } from '../useEveningData';
import { Dialog } from '../components/Dialog';

/** Potvrzení postupu ze skupin: pořadí, ruční rozhodnutí shody, náhled křížení. */
export function AdvanceDialog({ data, onClose, onDone }: { data: EveningData; onClose: () => void; onDone: () => void }) {
  const { run } = useToast();
  const t = data.tournament!;
  const advance = t.advancePerGroup ?? 2;
  const config: GroupConfig = { groupCount: t.groups!.length as 2 | 4, advancePerGroup: advance };
  const [rows, setRows] = useState(() => groupStandings(t.groups!, data.matches));
  const ties = rows.some((r) => qualifierTie(r, advance));
  const label = new Map<string, string>();
  rows.forEach((g, gi) => g.forEach((r, i) => label.set(`${groupLetter(gi)}${i + 1}`, data.nameOf(r.playerId))));

  const swap = (g: number, i: number) =>
    setRows((all) =>
      all.map((list, gi) => {
        if (gi !== g) return list;
        const next = [...list];
        [next[i], next[i + 1]] = [next[i + 1], next[i]];
        return next;
      }),
    );

  const create = () =>
    run(async () => {
      await repo.startKnockout(
        t.id,
        rows.map((g) => g.map((r) => r.playerId)),
      );
      onDone();
    });

  return (
    <Dialog title="Postup do pavouka" onClose={onClose}>
      {ties ? (
        <div className="msg bad">
          Na postupových místech je shoda, kterou pravidla nerozhodla. Pořadí hráčů se štítkem „shoda“ upravte šipkami
          (např. podle losu nebo rozstřelu).
        </div>
      ) : (
        <div className="msg ok">Pořadí ve skupinách je rozhodnuté.</div>
      )}
      <div className="groups" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))' }}>
        {rows.map((list, g) => (
          <div key={g} className="col" style={{ gap: 6 }}>
            <span className="lbl">Skupina {groupLetter(g)}</span>
            {list.map((r, i) => {
              const q = i < advance;
              return (
                <div key={r.playerId} className="row" style={{ gap: 8, flexWrap: 'nowrap', minHeight: 44 }}>
                  <span className="num" style={{ width: 28, fontWeight: 700, color: q ? 'var(--les)' : 'var(--mut)' }}>
                    {groupLetter(g)}
                    {i + 1}
                  </span>
                  <span className="grow" style={{ fontWeight: q ? 600 : 400 }}>
                    {data.nameOf(r.playerId)}
                    {r.tie && (
                      <span className="pill" style={{ marginLeft: 8 }}>
                        shoda
                      </span>
                    )}
                  </span>
                  <span className="num hint">{r.wins} v.</span>
                  {i > 0 && canSwap(list[i - 1], r) ? (
                    <button className="btn sm icon-btn" aria-label={`Posunout ${data.nameOf(r.playerId)} výš`} onClick={() => swap(g, i - 1)}>
                      ↑
                    </button>
                  ) : (
                    <span style={{ width: 44 }} />
                  )}
                </div>
              );
            })}
          </div>
        ))}
      </div>
      <div className="col" style={{ gap: 6 }}>
        <span className="lbl">{config.groupCount * advance === 4 ? 'Semifinále' : 'Čtvrtfinále'}</span>
        {crossoverLabels(config).map(([a, b]) => (
          <div key={a + b} className="row" style={{ gap: 8 }}>
            <span className="num hint" style={{ width: 64 }}>
              {a}–{b}
            </span>
            <span>
              {label.get(a)} <span className="muted">vs</span> {label.get(b)}
            </span>
          </div>
        ))}
      </div>
      <div className="row">
        <span className="sp" />
        <button className="btn" onClick={onClose}>
          Zpět
        </button>
        <button className="btn primary" onClick={create} disabled={data.closed}>
          Vytvořit pavouka
        </button>
      </div>
    </Dialog>
  );
}
