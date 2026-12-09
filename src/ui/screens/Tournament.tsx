import { useState } from 'react';
import { repo } from '../../data';
import type { Tab } from '../../app/route';
import { useToast } from '../../app/toast';
import { knockoutPodium, roundName, finalMatch } from '../../domain/tournament/knockout';
import { isRoundRobinFinished, upcoming, waiting } from '../../domain/tournament/schedule';
import { standings, headToHead, setDiff } from '../../domain/tournament/standings';
import { playedSets } from '../../domain/tournament/sets';
import {
  groupLetter,
  groupMatches,
  isGroupStageFinished,
  knockoutMatches,
  matchLabel,
  qualifierLabels,
} from '../../domain/tournament/groups';
import { estimatedTournamentMinutes, formatTournamentDuration } from '../../domain/tournament/tableSchedule';
import { downloadGroupCrossTablePdf, downloadTournamentPdf } from '../tournamentPdf';
import type { ID, Match } from '../../domain/types';
import type { EveningData } from '../useEveningData';
import { ConfirmDialog } from '../components/Dialog';
import { AddTournamentPlayerDialog } from '../components/AddTournamentPlayerDialog';
import { Segmented } from '../components/Segmented';
import { TournamentStart } from './TournamentStart';
import { ResultDialog } from './ResultDialog';
import { AdvanceDialog } from './AdvanceDialog';

type NameOf = (id?: string) => string;
type SeedLabel = (m: Match, side: 'A' | 'B') => string;

const MODE_TITLE = { round_robin: 'tabulka', knockout: 'pavouk', groups_knockout: 'skupiny + pavouk' } as const;

export function Tournament({ data }: { data: EveningData; go: (t: Tab, pid?: string) => void }) {
  const { run } = useToast();
  const [openId, setOpenId] = useState<string | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);
  const [confirmCancelKo, setConfirmCancelKo] = useState(false);
  const [advancing, setAdvancing] = useState(false);
  const [addingPlayer, setAddingPlayer] = useState(false);
  const [view, setView] = useState<'groups' | 'bracket' | null>(null);
  const t = data.tournament;
  if (!t) return <TournamentStart data={data} />;

  const { matches, nameOf } = data;
  const isGroups = t.mode === 'groups_knockout';
  const ko = isGroups ? knockoutMatches(matches) : t.mode === 'knockout' ? matches : [];
  const hasKo = ko.length > 0;
  const shownView = isGroups ? (view === 'bracket' && hasKo ? 'bracket' : view === 'groups' ? 'groups' : hasKo ? 'bracket' : 'groups') : null;
  const queue = upcoming(matches, t.mode).sort((a, b) => {
    if (!isGroups) return 0;
    return (a.scheduleSlot ?? Number.MAX_SAFE_INTEGER) - (b.scheduleSlot ?? Number.MAX_SAFE_INTEGER) ||
      (a.tableNumber ?? Number.MAX_SAFE_INTEGER) - (b.tableNumber ?? Number.MAX_SAFE_INTEGER);
  });
  const next = queue[0];
  const currentSlot = isGroups ? next?.scheduleSlot : undefined;
  const currentMatches = isGroups && currentSlot !== undefined
    ? queue.filter((m) => m.scheduleSlot === currentSlot)
    : next
      ? [next]
      : [];
  const currentIds = new Set(currentMatches.map((m) => m.id));
  const laterQueue = queue.filter((m) => !currentIds.has(m.id));
  const real = matches.filter((m) => !m.isBye);
  const done = real.filter((m) => m.winnerId).length;
  const open = matches.find((m) => m.id === openId);
  const groupsDone = isGroups && isGroupStageFinished(matches);
  const koHasResults = ko.some((m) => !m.isBye && m.winnerId);
  const canAddPlayer =
    !data.closed &&
    (t.mode === 'round_robin'
      ? !isRoundRobinFinished(matches)
      : t.mode === 'groups_knockout'
        ? !hasKo && !groupsDone
        : !matches.some((m) => !m.isBye && m.winnerId));

  let winner: string | undefined;
  if (t.status === 'finished') {
    winner = t.mode === 'round_robin' ? standings(t.playerIds, matches)[0]?.playerId : knockoutPodium(ko).first;
  }
  const label = (m: Match) => matchLabel(t, matches, m);

  const qLabels = isGroups && t.groupFinalOrder ? qualifierLabels(t.groupFinalOrder, t.advancePerGroup ?? 2) : null;
  const estimatedMinutes =
    isGroups && t.groups && t.advancePerGroup && t.tableCount && t.matchDurationMinutes
      ? estimatedTournamentMinutes(
          t.playerIds.length,
          t.groups.length as 2 | 4,
          t.advancePerGroup,
          t.tableCount,
          t.matchDurationMinutes,
          t.thirdPlaceMatch,
        )
      : undefined;
  const seedLabel: SeedLabel | undefined = qLabels
    ? (m, side) => (m.round === 1 ? (qLabels.get((side === 'A' ? m.playerA : m.playerB) ?? '') ?? '') : '')
    : undefined;

  return (
    <main className="content">
      <section className="card grow col" aria-labelledby="t-title">
        <div className="row">
          <h1 id="t-title" style={{ fontSize: 28 }}>
            Turnaj · {MODE_TITLE[t.mode]}
          </h1>
          <span className="sp" />
          <span className="hint">
            {t.playerIds.length} hráčů · {t.setsToWin} vítězné sety do {t.pointsToWin}
            {isGroups &&
              t.tableCount &&
              t.matchDurationMinutes &&
              ` · ${t.tableCount} ${t.tableCount === 1 ? 'stůl' : t.tableCount < 5 ? 'stoly' : 'stolů'} · ${formatTournamentDuration(estimatedMinutes ?? 0)}`}
          </span>
        </div>
        {isGroups && (
          <Segmented
            label="Fáze turnaje"
            value={shownView!}
            options={hasKo ? [['groups', 'Skupiny'], ['bracket', 'Pavouk']] : [['groups', 'Skupiny']]}
            onChange={setView}
          />
        )}
        {t.mode === 'round_robin' && (
          <Table playerIds={t.playerIds} matches={matches} nameOf={nameOf} onOpen={setOpenId} />
        )}
        {(t.mode === 'knockout' || shownView === 'bracket') && (
          <Bracket matches={ko} n={t.playerIds.length} nameOf={nameOf} nextId={next?.id} onOpen={setOpenId} seedLabel={seedLabel} />
        )}
        {shownView === 'groups' && (
          <div className="groups">
            {t.groups!.map((ids, g) => (
              <Table
                key={g}
                title={`Skupina ${groupLetter(g)}`}
                playerIds={ids}
                matches={groupMatches(matches, g)}
                nameOf={nameOf}
                onOpen={setOpenId}
                onDownloadCrossTable={() => run(() => downloadGroupCrossTablePdf(data, g))}
                advance={t.advancePerGroup}
                order={t.groupFinalOrder?.[g]}
                compact
              />
            ))}
          </div>
        )}
      </section>

      <aside className="col side" aria-label="Průběh turnaje">
        {winner && (
          <div className="card" style={{ background: 'var(--les)', color: 'var(--les-ink)', border: 0 }}>
            <span className="lbl" style={{ color: 'inherit', opacity: 0.85 }}>
              Vítěz turnaje
            </span>
            <h2 style={{ fontSize: 32 }}>{nameOf(winner)}</h2>
            {t.mode !== 'round_robin' && <Podium matches={ko} nameOf={nameOf} />}
          </div>
        )}
        {groupsDone && !hasKo && (
          <div className="card col" style={{ background: 'var(--les)', color: 'var(--les-ink)', border: 0, gap: 12 }}>
            <span className="lbl" style={{ color: 'inherit', opacity: 0.85 }}>
              Skupiny dohrány
            </span>
            <h2 style={{ fontSize: 24 }}>Postup do pavouka</h2>
            <button
              className="btn"
              style={{ background: '#fff', color: 'var(--les)', border: 0 }}
              onClick={() => setAdvancing(true)}
              disabled={data.closed}
            >
              Vytvořit pavouka
            </button>
          </div>
        )}
        {currentMatches.length > 0 && (
          <div className="card col" style={{ background: 'var(--les)', color: 'var(--les-ink)', border: 0, gap: 12 }}>
            <span className="lbl" style={{ color: 'inherit', opacity: 0.85 }}>
              {isGroups && currentMatches.length > 1 ? 'Na řadě · současně na stolech' : `Na řadě · ${label(currentMatches[0])}`}
            </span>
            {currentMatches.map((m) => (
              <div key={m.id} className="col" style={{ gap: 8 }}>
                {isGroups && (
                  <span className="lbl" style={{ color: 'inherit', opacity: 0.85 }}>
                    {m.tableNumber ? `Stůl ${m.tableNumber} · ` : ''}{label(m)}
                  </span>
                )}
                <h2 style={{ fontSize: 26 }}>
                  {nameOf(m.playerA)} <span style={{ opacity: 0.7, fontWeight: 500 }}>vs</span> {nameOf(m.playerB)}
                </h2>
                <button
                  className="btn"
                  style={{ background: '#fff', color: 'var(--les)', border: 0 }}
                  onClick={() => setOpenId(m.id)}
                  disabled={data.closed}
                  aria-label={isGroups && m.tableNumber ? `Zapsat výsledek, stůl ${m.tableNumber}` : 'Zapsat výsledek'}
                >
                  Zapsat výsledek
                </button>
              </div>
            ))}
          </div>
        )}
        {!data.closed && (
          <div className="card col" style={{ gap: 8 }}>
            <button className="btn" onClick={() => setAddingPlayer(true)} disabled={!canAddPlayer}>
              Přidat hráče do turnaje
            </button>
            {!canAddPlayer && (
              <span className="hint">
                {t.mode === 'knockout'
                  ? 'Do pavouka lze přidávat jen před prvním výsledkem.'
                  : t.mode === 'groups_knockout'
                    ? 'Do skupin lze přidávat do jejich dohrání.'
                    : 'Do tabulky lze přidávat do dohrání všech zápasů.'}
              </span>
            )}
          </div>
        )}
        {(laterQueue.length > 0 || (hasKo && waiting(ko).length > 0)) && (
          <div className="card col" style={{ gap: 6 }}>
            <span className="lbl">Potom</span>
            {laterQueue.slice(0, 5).map((m) => (
              <button key={m.id} className="pick" style={{ minHeight: 48 }} onClick={() => setOpenId(m.id)}>
                <span>
                  {nameOf(m.playerA)} – {nameOf(m.playerB)}
                </span>
                <small className="hint">
                  {isGroups && m.tableNumber
                    ? `Stůl ${m.tableNumber} · `
                    : ''}
                  {label(m)}
                </small>
              </button>
            ))}
            {hasKo &&
              waiting(ko)
                .slice(0, Math.max(0, 6 - currentMatches.length - laterQueue.length))
                .map((m) => (
                  <div key={m.id} className="row hint" style={{ minHeight: 36, padding: '0 12px' }}>
                    <span className="grow">{label(m)}</span>
                    <span>čeká na hráče</span>
                  </div>
                ))}
          </div>
        )}
        <div className="card col" style={{ gap: 8 }}>
          <div className="row">
            <span>Odehráno</span>
            <span className="sp" />
            <b className="num">
              {done} z {real.length}
            </b>
          </div>
          <span className="hint">
            {isGroups
              ? 'Výsledky skupin jdou opravit, dokud není vytvořený pavouk. Opravu v pavouku zamkne odehrání navazujícího zápasu.'
              : 'Na zápas ťukněte pro zápis nebo opravu. Opravu v pavouku zamkne odehrání navazujícího zápasu.'}
          </span>
          <div className="row" style={{ gap: 8 }}>
            <button className="btn sm grow" onClick={() => run(() => downloadTournamentPdf(data, 'schedule'))}>
              Stáhnout rozpis PDF
            </button>
            <button className="btn sm grow" onClick={() => run(() => downloadTournamentPdf(data, 'results'))}>
              Stáhnout výsledky PDF
            </button>
          </div>
          {isGroups && hasKo && !koHasResults && (
            <button className="btn sm" onClick={() => setConfirmCancelKo(true)} disabled={data.closed}>
              Zrušit pavouka a opravit skupiny
            </button>
          )}
          <button className="btn sm danger" onClick={() => setConfirmReset(true)} disabled={data.closed}>
            Zrušit turnaj a začít znovu
          </button>
        </div>
      </aside>

      {open && <ResultDialog data={data} match={open} onClose={() => setOpenId(null)} />}
      {addingPlayer && <AddTournamentPlayerDialog data={data} onClose={() => setAddingPlayer(false)} />}
      {advancing && (
        <AdvanceDialog
          data={data}
          onClose={() => setAdvancing(false)}
          onDone={() => {
            setAdvancing(false);
            setView('bracket');
          }}
        />
      )}
      {confirmCancelKo && (
        <ConfirmDialog
          title="Zrušit pavouka?"
          text="Pavouk se smaže a výsledky skupin půjde znovu opravit. Pavouka pak vytvoříte znovu."
          confirm="Zrušit pavouka"
          danger
          onClose={() => setConfirmCancelKo(false)}
          onConfirm={() =>
            run(async () => {
              await repo.cancelKnockout(t.id);
              setView('groups');
            })
          }
        />
      )}
      {confirmReset && (
        <ConfirmDialog
          title="Zrušit turnaj?"
          text="Turnaj a všechny jeho výsledky se smažou. Čárky v pokladně (i startovné) zůstanou."
          confirm="Smazat turnaj"
          danger
          onClose={() => setConfirmReset(false)}
          onConfirm={() => run(() => repo.deleteTournament(data.evening.id))}
        />
      )}
    </main>
  );
}

function Podium({ matches, nameOf }: { matches: Match[]; nameOf: NameOf }) {
  const p = knockoutPodium(matches);
  return (
    <div style={{ fontSize: 14, opacity: 0.9, marginTop: 6 }}>
      {p.second && <div>2. {nameOf(p.second)}</div>}
      {p.third && <div>3. {nameOf(p.third)}</div>}
    </div>
  );
}

function setsWon(m: Match, side: 'A' | 'B') {
  return playedSets(m.sets).filter(([a, b]) => (side === 'A' ? a > b : b > a)).length;
}

function PlayerLine(props: { m: Match; side: 'A' | 'B'; nameOf: NameOf; n: number; seedLabel?: SeedLabel }) {
  const { m, side, nameOf, n } = props;
  const id = side === 'A' ? m.playerA : m.playerB;
  const seed = side === 'A' ? m.seedA : m.seedB;
  const win = !!m.winnerId && m.winnerId === id && !m.isBye;
  const sets = playedSets(m.sets);
  const tag = props.seedLabel ? props.seedLabel(m, side) : m.round === 1 && seed && seed <= n ? String(seed) : '';
  return (
    <div className={`pl ${win ? 'win' : ''} ${!id ? 'x' : ''}`}>
      <span className="s num" style={props.seedLabel ? { width: 24 } : undefined}>
        {tag}
      </span>
      <span className="n">{id ? nameOf(id) : m.isBye ? 'volný los' : 'čeká'}</span>
      <span className="pts num">{sets.map(([a, b]) => (side === 'A' ? a : b)).join(' ')}</span>
      <span className="st num">{sets.length ? setsWon(m, side) : ''}</span>
    </div>
  );
}

function MatchCard(props: { m: Match; n: number; nameOf: NameOf; live: boolean; onOpen: (id: string) => void; seedLabel?: SeedLabel }) {
  const { m, nameOf, live } = props;
  const playable = !m.isBye && !!m.playerA && !!m.playerB;
  const cls = m.isBye ? 'bye' : m.winnerId ? '' : live ? 'live' : playable ? '' : 'wait';
  const inner = (
    <>
      {live && <span className="tag">Na řadě</span>}
      <PlayerLine m={m} side="A" nameOf={nameOf} n={props.n} seedLabel={props.seedLabel} />
      <PlayerLine m={m} side="B" nameOf={nameOf} n={props.n} seedLabel={props.seedLabel} />
    </>
  );
  if (!playable) return <div className={`m ${cls}`}>{inner}</div>;
  return (
    <button
      className={`m ${cls}`}
      onClick={() => props.onOpen(m.id)}
      aria-label={`${nameOf(m.playerA)} proti ${nameOf(m.playerB)}${m.winnerId ? `, vyhrál ${nameOf(m.winnerId)}` : ''}`}
    >
      {inner}
    </button>
  );
}

function Bracket(props: {
  matches: Match[];
  n: number;
  nameOf: NameOf;
  nextId?: string;
  onOpen: (id: string) => void;
  seedLabel?: SeedLabel;
}) {
  const { matches } = props;
  const final = finalMatch(matches);
  const rounds = final?.round ?? 1;
  const third = matches.find((m) => m.isThirdPlace);
  const card = (m: Match) => (
    <MatchCard key={m.id} m={m} n={props.n} nameOf={props.nameOf} live={m.id === props.nextId} onOpen={props.onOpen} seedLabel={props.seedLabel} />
  );
  return (
    <div className="bracket">
      {Array.from({ length: rounds }, (_, i) => i + 1).map((r) => (
        <div key={r} className="rnd">
          <span className="lbl">{roundName(r, rounds)}</span>
          <div className="ms">
            {matches
              .filter((m) => m.round === r && !m.isThirdPlace)
              .sort((a, b) => a.slot - b.slot)
              .map(card)}
            {r === rounds && third && (
              <>
                <span className="lbl" style={{ marginTop: 12 }}>
                  O 3. místo
                </span>
                {card(third)}
              </>
            )}
          </div>
        </div>
      ))}
    </div>
  );
}

function Table(props: {
  playerIds: ID[];
  matches: Match[];
  nameOf: NameOf;
  onOpen: (id: string) => void;
  title?: string;
  /** počet postupujících (zvýraznění) */
  advance?: number;
  /** potvrzené pořadí (po ručním rozhodnutí shody) */
  order?: ID[];
  compact?: boolean;
  onDownloadCrossTable?: () => void;
}) {
  const { matches, nameOf, playerIds, advance, order } = props;
  let rows = standings(playerIds, matches);
  if (order) rows = order.map((id) => rows.find((r) => r.playerId === id)!).filter(Boolean);
  const anyTie = !order && rows.some((r) => r.tie);
  const rounds = Math.max(0, ...matches.map((m) => m.round));
  return (
    <div className="col" style={{ gap: 12 }}>
      {props.title && (
        <div className="row">
          <h2 className="grow" style={{ fontSize: 20 }}>{props.title}</h2>
          {props.onDownloadCrossTable && (
            <button className="btn sm" onClick={props.onDownloadCrossTable}>
              Křížová tabulka PDF
            </button>
          )}
        </div>
      )}
      <div style={{ overflowX: 'auto' }}>
        <table className="tb">
          <caption className="lbl" style={{ textAlign: 'left', paddingBottom: 6 }}>
            Pořadí{advance ? ` · postupují první ${advance}` : ''}
          </caption>
          <thead>
            <tr>
              <th>#</th>
              <th>Hráč</th>
              {!props.compact && <th className="r">Zápasy</th>}
              <th className="r">Výhry</th>
              <th className="r">Sety</th>
              <th className="r">Body</th>
            </tr>
          </thead>
          <tbody className="num">
            {rows.map((r, i) => {
              const q = advance !== undefined && i < advance;
              const cut = advance !== undefined && i === advance - 1 && i < rows.length - 1;
              return (
                <tr key={r.playerId} className={`${q ? 'q' : ''} ${cut ? 'cut' : ''}`}>
                  <td className={q ? '' : 'muted'}>{order ? i + 1 : r.rank}.</td>
                  <th scope="row" style={{ color: 'var(--ink)', fontSize: 15, fontWeight: i === 0 ? 700 : 600 }}>
                    {nameOf(r.playerId)}
                    {r.tie && !order && (
                      <span className="pill" style={{ marginLeft: 8 }}>
                        shoda
                      </span>
                    )}
                  </th>
                  {!props.compact && <td className="r">{r.played}</td>}
                  <td className="r" style={{ color: 'var(--les)', fontWeight: 700 }}>
                    {r.wins}
                  </td>
                  <td className="r">
                    {r.setsFor}:{r.setsAgainst}{' '}
                    <span className="muted" style={{ fontSize: 12 }}>
                      ({setDiff(r) > 0 ? '+' : ''}
                      {setDiff(r)})
                    </span>
                  </td>
                  <td className="r muted">
                    {r.pointsFor}:{r.pointsAgainst}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
        {anyTie && (
          <p className="hint">Shoda: kritéria (výhry, rozdíl setů, rozdíl bodů, vzájemný zápas) pořadí nerozhodla.</p>
        )}
      </div>
      <div style={{ overflowX: 'auto' }}>
        <table className="mx" style={{ width: 'auto' }}>
          <caption className="lbl" style={{ textAlign: 'left', paddingBottom: 4 }}>
            Vzájemné zápasy (sety z pohledu řádku), {rounds} kol
          </caption>
          <thead>
            <tr>
              <th />
              {playerIds.map((id) => (
                <th key={id} scope="col">
                  {nameOf(id)}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {playerIds.map((rowId) => (
              <tr key={rowId}>
                <th scope="row" style={{ color: 'var(--ink)', fontWeight: 600, whiteSpace: 'nowrap' }}>
                  {nameOf(rowId)}
                </th>
                {playerIds.map((colId) => {
                  if (rowId === colId) return <td key={colId} className="self" />;
                  const h = headToHead(matches, rowId, colId);
                  if (!h) return <td key={colId} />;
                  const played = !!h.match.winnerId;
                  return (
                    <td key={colId} className={`num ${played && h.match.winnerId === rowId ? 'w' : ''}`}>
                      <button
                        onClick={() => props.onOpen(h.match.id)}
                        aria-label={`${nameOf(rowId)} proti ${nameOf(colId)}${played ? `, ${h.setsRow}:${h.setsCol}` : ', zapsat'}`}
                        style={played ? undefined : { color: 'var(--mut)' }}
                      >
                        {played ? `${h.setsRow}:${h.setsCol}` : '–'}
                      </button>
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
