import { Fragment, useState } from 'react';
import { repo } from '../../data';
import { useToast } from '../../app/toast';
import { evalSets, setStatus } from '../../domain/tournament/sets';
import { matchLabel, resultLockReason } from '../../domain/tournament/groups';
import type { Match, SetScore } from '../../domain/types';
import type { EveningData } from '../useEveningData';
import { Dialog } from '../components/Dialog';
import { Stepper } from '../components/Stepper';

export function ResultDialog({ data, match, onClose }: { data: EveningData; match: Match; onClose: () => void }) {
  const { run } = useToast();
  const t = data.tournament!;
  const maxSets = t.setsToWin * 2 - 1;
  const [sets, setSets] = useState<SetScore[]>(() =>
    Array.from({ length: maxSets }, (_, i) => (match.sets[i] ? [...match.sets[i]] : [0, 0]) as SetScore),
  );
  const a = data.nameOf(match.playerA);
  const b = data.nameOf(match.playerB);
  const ev = evalSets(sets, t);
  const lockReason = resultLockReason(t, data.matches, match);
  const locked = !!lockReason;
  const label = matchLabel(t, data.matches, match);

  const setVal = (i: number, side: 0 | 1, v: number) =>
    setSets((s) => s.map((x, j) => (j === i ? ((side === 0 ? [v, x[1]] : [x[0], v]) as SetScore) : x)));

  const save = () =>
    run(async () => {
      await repo.saveResult(match.id, sets);
      onClose();
    });

  return (
    <Dialog
      onClose={onClose}
      label={`${label} · ${t.setsToWin} vítězné sety do ${t.pointsToWin}`}
      title={
        <>
          {a} <span style={{ color: 'var(--mut)', fontWeight: 500 }}>vs</span> {b}
        </>
      }
    >
      {locked && (
        <div className="msg bad">{lockReason}</div>
      )}
      <div className="sets">
        <span />
        <b style={{ textAlign: 'center' }}>{a}</b>
        <span />
        <b style={{ textAlign: 'center' }}>{b}</b>
        <span className="sst" />
        {sets.map(([x, y], i) => {
          const st = setStatus([x, y], t);
          return (
            <Fragment key={i}>
              <span className="hint" style={{ fontSize: 14 }}>
                {i + 1}. set
              </span>
              <Stepper value={x} label={`${i + 1}. set, ${a}`} onChange={(v) => setVal(i, 0, v)} />
              <span style={{ textAlign: 'center' }} className="muted">
                :
              </span>
              <Stepper value={y} label={`${i + 1}. set, ${b}`} onChange={(v) => setVal(i, 1, v)} />
              <span
                className="sst"
                style={{
                  textAlign: 'right',
                  fontSize: 14,
                  fontWeight: 600,
                  color: st === 'valid' ? 'var(--les)' : st === 'invalid' ? 'var(--err)' : 'var(--mut)',
                }}
              >
                {st === 'valid' ? (x > y ? a : b) : st === 'invalid' ? 'Neplatné' : st === 'partial' ? 'Rozehráno' : ''}
              </span>
            </Fragment>
          );
        })}
      </div>
      <div className={`msg ${ev.error ? 'bad' : ev.canSave ? 'ok' : ''}`} aria-live="polite">
        {ev.error
          ? ev.error
          : ev.canSave
            ? `Vítěz: ${ev.winner === 'A' ? a : b} ${Math.max(ev.setsA, ev.setsB)}:${Math.min(ev.setsA, ev.setsB)} na sety.`
            : `Stav ${ev.setsA}:${ev.setsB} na sety. Doplňte body.`}
      </div>
      <div className="row">
        {match.winnerId && !locked && (
          <button
            className="btn sm danger"
            onClick={() =>
              run(async () => {
                await repo.clearResult(match.id);
                onClose();
              })
            }
          >
            Smazat výsledek
          </button>
        )}
        <span className="sp" />
        <button className="btn" onClick={onClose}>
          Zrušit
        </button>
        <button className="btn primary" disabled={!ev.canSave || locked || data.closed} onClick={save}>
          Uložit výsledek
        </button>
      </div>
    </Dialog>
  );
}

