import { useState } from 'react';
import { repo } from '../../data';
import { useToast } from '../../app/toast';
import { formatKc } from '../../domain/billing/totals';
import { knockoutMatchCount } from '../../domain/tournament/knockout';
import { roundRobinMatchCount } from '../../domain/tournament/roundRobin';
import { recommendedMode } from '../../domain/tournament/schedule';
import {
  GROUP_CONFIGS,
  crossoverLabels,
  groupMatchCount,
  isValidGroupConfig,
  knockoutAfterGroupsCount,
  minPlayers,
  recommendedGroupConfig,
  type GroupConfig,
} from '../../domain/tournament/groups';
import { shuffle } from '../../domain/tournament/shuffle';
import {
  DEFAULT_MATCH_DURATION_MINUTES,
  DEFAULT_TABLE_COUNT,
  formatTournamentDuration,
  MAX_MATCH_DURATION_MINUTES,
  MAX_TABLE_COUNT,
  estimatedTournamentMinutes,
} from '../../domain/tournament/tableSchedule';
import type { TournamentMode } from '../../domain/types';
import type { EveningData } from '../useEveningData';
import { Segmented } from '../components/Segmented';
import { AddPersonDialog } from '../components/AddPersonDialog';
import { Stepper } from '../components/Stepper';

export function TournamentStart({ data }: { data: EveningData }) {
  const { run } = useToast();
  const { people, products, evening, closed } = data;
  const players = people.filter((p) => p.isPlayer);
  const [off, setOff] = useState<Set<string>>(new Set());
  const [mode, setMode] = useState<TournamentMode | null>(null);
  const [setsToWin, setSetsToWin] = useState<2 | 3>(2);
  const [seeding, setSeeding] = useState<'random' | 'order'>('random');
  const [third, setThird] = useState(false);
  const [fee, setFee] = useState(true);
  const [adding, setAdding] = useState(false);
  const [groupKey, setGroupKey] = useState<string | null>(null);
  const [tableCount, setTableCount] = useState(DEFAULT_TABLE_COUNT);
  const [matchDurationMinutes, setMatchDurationMinutes] = useState(DEFAULT_MATCH_DURATION_MINUTES);

  const selected = players.filter((p) => !off.has(p.id));
  const n = selected.length;
  const rec = recommendedMode(n);
  const chosen = mode ?? rec;
  const feeProduct = products.find((p) => p.category === 'fee' && p.active);
  const keyOf = (c: GroupConfig) => `${c.groupCount}x${c.advancePerGroup}`;
  const allowedConfigs = GROUP_CONFIGS.filter((c) => isValidGroupConfig(n, c));
  const recGroups = recommendedGroupConfig(n);
  const groupConfig =
    allowedConfigs.find((c) => keyOf(c) === groupKey) ?? recGroups ?? allowedConfigs[0] ?? GROUP_CONFIGS[0];
  const groupsAllowed = allowedConfigs.length > 0;
  const isGroups = chosen === 'groups_knockout';
  const canStart = n >= 2 && !closed && (!isGroups || isValidGroupConfig(n, groupConfig));
  const estimatedMinutes =
    isGroups && groupsAllowed
      ? estimatedTournamentMinutes(
          n,
          groupConfig.groupCount,
          groupConfig.advancePerGroup,
          tableCount,
          matchDurationMinutes,
          third,
        )
      : 0;

  const start = () =>
    run(async () => {
      const ids = selected.map((p) => p.id);
      await repo.startTournament({
        eveningId: evening.id,
        mode: chosen,
        setsToWin,
        thirdPlaceMatch: chosen !== 'round_robin' && third,
        playerIds: seeding === 'random' || chosen === 'groups_knockout' ? shuffle(ids) : ids,
        chargeFee: fee && !!feeProduct,
        ...(chosen === 'groups_knockout' ? groupConfig : {}),
        ...(chosen === 'groups_knockout' ? { tableCount, matchDurationMinutes } : {}),
      });
    });

  const toggle = (id: string) =>
    setOff((s) => {
      const next = new Set(s);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  return (
    <main className="content">
      <section className="card side col" aria-labelledby="t-players">
        <div className="row">
          <h2 id="t-players" style={{ fontSize: 20 }}>
            Hráči
          </h2>
          <span className="sp" />
          <span className="num hint">{n} vybráno</span>
        </div>
        {players.length === 0 && <p className="hint">Žádní hráči. Přidejte je nebo označte osobu jako hráče v Nastavení.</p>}
        {players.map((p) => (
          <label key={p.id} className="chk" style={{ background: 'var(--bg)', borderRadius: 10, padding: '0 12px' }}>
            <input type="checkbox" checked={!off.has(p.id)} onChange={() => toggle(p.id)} />
            {p.name}
          </label>
        ))}
        <button className="btn sm ghost" onClick={() => setAdding(true)} disabled={closed}>
          + Přidat hráče
        </button>
      </section>

      <section className="card grow col" style={{ gap: 20 }} aria-labelledby="t-new">
        <h1 id="t-new" style={{ fontSize: 28 }}>
          Nový turnaj
        </h1>
        <div className="col" style={{ gap: 8 }}>
          <span className="lbl" id="t-mode">
            Režim
          </span>
          <div className="modes" role="radiogroup" aria-labelledby="t-mode">
            <button className="opt" role="radio" aria-checked={chosen === 'round_robin'} onClick={() => setMode('round_robin')}>
              <span className="row">
                <b className="display" style={{ fontSize: 20 }}>
                  Tabulka
                </b>
                <span className="sp" />
                <span className="num">{roundRobinMatchCount(n)} zápasů</span>
              </span>
              <span style={{ fontSize: 14 }}>Každý s každým. Spravedlivé, ale dlouhé.</span>
            </button>
            <button className="opt" role="radio" aria-checked={chosen === 'knockout'} onClick={() => setMode('knockout')}>
              <span className="row">
                <b className="display" style={{ fontSize: 20 }}>
                  Pavouk
                </b>
                <span className="sp" />
                <span className="num">{knockoutMatchCount(n, third)} zápasů</span>
              </span>
              <span style={{ fontSize: 14 }}>Vyřazovací. Rychlý, prohra znamená konec.</span>
            </button>
            <button
              className="opt"
              role="radio"
              aria-checked={isGroups}
              disabled={!groupsAllowed}
              onClick={() => setMode('groups_knockout')}
            >
              <span className="row">
                <b className="display" style={{ fontSize: 20 }}>
                  Skupiny + pavouk
                </b>
                <span className="sp" />
                {groupsAllowed && (
                  <span className="num">
                    {groupMatchCount(n, groupConfig.groupCount) + knockoutAfterGroupsCount(groupConfig, third)} zápasů
                  </span>
                )}
              </span>
              <span style={{ fontSize: 14 }}>
                {groupsAllowed ? 'Jako MS: skupiny, pak pavouk křížem.' : `Od ${minPlayers(GROUP_CONFIGS[0])} hráčů.`}
              </span>
            </button>
          </div>
          <span className="ok">Doporučeno: {rec === 'knockout' ? 'pavouk (6 a více hráčů)' : 'tabulka (méně než 6 hráčů)'}</span>
        </div>

        <div className="row" style={{ gap: 28, alignItems: 'flex-start' }}>
          <div className="col" style={{ gap: 8 }}>
            <span className="lbl">Zápas</span>
            <Segmented
              label="Počet vítězných setů"
              value={setsToWin}
              options={[
                [2, '2 vítězné sety'],
                [3, '3 vítězné sety'],
              ]}
              onChange={setSetsToWin}
            />
            <span className="hint">Set do 11, rozdíl 2</span>
          </div>
          {isGroups && (
            <div className="col" style={{ gap: 8 }}>
              <span className="lbl">Skupiny</span>
              <Segmented
                label="Počet skupin a postupujících"
                value={keyOf(groupConfig)}
                options={allowedConfigs.map((c) => [keyOf(c), `${c.groupCount} skupiny · postup ${c.advancePerGroup}`])}
                onChange={setGroupKey}
              />
              <span className="hint">
                Rozdělení losem. {groupConfig.groupCount * groupConfig.advancePerGroup === 4 ? 'Semifinále' : 'Čtvrtfinále'}{' '}
                křížem: {crossoverLabels(groupConfig).map(([x, y]) => `${x}–${y}`).join(', ')}.
              </span>
              {allowedConfigs.length < GROUP_CONFIGS.length && (
                <span className="hint">
                  {GROUP_CONFIGS.filter((c) => !isValidGroupConfig(n, c))
                    .map((c) => `${c.groupCount} skupiny s postupem ${c.advancePerGroup} od ${minPlayers(c)} hráčů`)
                    .join(', ')}
                  .
                </span>
              )}
              <div className="row" style={{ gap: 20, alignItems: 'flex-end' }}>
                <div className="col" style={{ gap: 6 }}>
                  <span className="lbl">Počet stolů</span>
                  <Stepper
                    label="Počet stolů"
                    value={tableCount}
                    max={MAX_TABLE_COUNT}
                    onChange={(value) => setTableCount(Math.max(1, value))}
                  />
                </div>
                <div className="col" style={{ gap: 6 }}>
                  <span className="lbl">Minut na zápas</span>
                  <Stepper
                    label="Minut na zápas"
                    value={matchDurationMinutes}
                    max={MAX_MATCH_DURATION_MINUTES}
                    onChange={(value) => setMatchDurationMinutes(Math.max(1, value))}
                  />
                </div>
              </div>
              {groupsAllowed && (
                <span className="hint">
                  Odhad turnaje: {formatTournamentDuration(estimatedMinutes)}. Skupiny mají přednostně svůj stůl; rozpis
                  hlídá, aby hráč nehrál dva zápasy současně.
                </span>
              )}
            </div>
          )}
          {!isGroups && (
          <div className="col" style={{ gap: 8 }}>
            <span className="lbl">Nasazení</span>
            <Segmented
              label="Nasazení"
              value={seeding}
              options={[
                ['random', 'Los'],
                ['order', 'Podle pořadí'],
              ]}
              onChange={setSeeding}
            />
            {seeding === 'order' && <span className="hint">Pořadí v seznamu hráčů, první = nasazený 1.</span>}
          </div>
          )}
          {chosen !== 'round_robin' && (
            <div className="col" style={{ gap: 8 }}>
              <span className="lbl">Pavouk</span>
              <label className="chk">
                <input
                  type="checkbox"
                  checked={third}
                  disabled={!isGroups && n < 4}
                  onChange={(e) => setThird(e.target.checked)}
                />
                Zápas o 3. místo
              </label>
            </div>
          )}
        </div>

        <div className="row" style={{ marginTop: 'auto', borderTop: '1px solid var(--line)', paddingTop: 16 }}>
          {feeProduct ? (
            <label className="chk grow">
              <input type="checkbox" checked={fee} onChange={(e) => setFee(e.target.checked)} />
              Připsat startovné hráčům{' '}
              <span className="num" style={{ color: 'var(--drevo)', fontWeight: 600 }}>
                ({n} × {formatKc(feeProduct.price)})
              </span>
            </label>
          ) : (
            <span className="grow hint">Startovné: v inventáři není aktivní položka druhu Startovné.</span>
          )}
          <button className="btn primary" disabled={!canStart} onClick={start}>
            Rozlosovat a začít
          </button>
        </div>
      </section>

      {adding && <AddPersonDialog eveningId={evening.id} existing={people} defaultPlayer onClose={() => setAdding(false)} />}
    </main>
  );
}
