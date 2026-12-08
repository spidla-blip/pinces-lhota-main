import type { ID, Match } from '../types';

export interface StandingRow {
  playerId: ID;
  rank: number;
  played: number;
  wins: number;
  losses: number;
  setsFor: number;
  setsAgainst: number;
  pointsFor: number;
  pointsAgainst: number;
  /** shoda tří a více hráčů, kterou nerozhodla kritéria */
  tie: boolean;
}

export const setDiff = (r: StandingRow) => r.setsFor - r.setsAgainst;
export const pointDiff = (r: StandingRow) => r.pointsFor - r.pointsAgainst;

/**
 * Pořadí v tabulce: výhry, rozdíl setů, rozdíl bodů, vzájemný zápas (jen pro shodu dvou).
 * Při shodě tří a více zůstává pořadí podle nasazení a řádky mají `tie`.
 */
export function standings(playerIds: ID[], matches: Match[]): StandingRow[] {
  const rows = new Map<ID, StandingRow>();
  playerIds.forEach((id) =>
    rows.set(id, {
      playerId: id,
      rank: 0,
      played: 0,
      wins: 0,
      losses: 0,
      setsFor: 0,
      setsAgainst: 0,
      pointsFor: 0,
      pointsAgainst: 0,
      tie: false,
    }),
  );

  for (const m of matches) {
    if (m.isBye || !m.winnerId || !m.playerA || !m.playerB) continue;
    const a = rows.get(m.playerA);
    const b = rows.get(m.playerB);
    if (!a || !b) continue;
    a.played++;
    b.played++;
    if (m.winnerId === m.playerA) {
      a.wins++;
      b.losses++;
    } else {
      b.wins++;
      a.losses++;
    }
    for (const [pa, pb] of m.sets) {
      if (pa === 0 && pb === 0) continue;
      a.pointsFor += pa;
      a.pointsAgainst += pb;
      b.pointsFor += pb;
      b.pointsAgainst += pa;
      if (pa > pb) {
        a.setsFor++;
        b.setsAgainst++;
      } else {
        b.setsFor++;
        a.setsAgainst++;
      }
    }
  }

  const seed = new Map(playerIds.map((id, i) => [id, i]));
  const key = (r: StandingRow) => [r.wins, setDiff(r), pointDiff(r)];
  const cmp = (x: StandingRow, y: StandingRow) => {
    const kx = key(x);
    const ky = key(y);
    for (let i = 0; i < kx.length; i++) if (kx[i] !== ky[i]) return ky[i] - kx[i];
    return 0;
  };

  const list = [...rows.values()].sort((x, y) => cmp(x, y) || seed.get(x.playerId)! - seed.get(y.playerId)!);

  // skupiny shody podle všech tří kritérií
  const result: StandingRow[] = [];
  let i = 0;
  while (i < list.length) {
    let j = i + 1;
    while (j < list.length && cmp(list[i], list[j]) === 0) j++;
    const group = list.slice(i, j);
    if (group.length === 2) {
      const [x, y] = group;
      const h2h = matches.find(
        (m) =>
          !!m.winnerId &&
          !m.isBye &&
          ((m.playerA === x.playerId && m.playerB === y.playerId) ||
            (m.playerA === y.playerId && m.playerB === x.playerId)),
      );
      if (h2h?.winnerId === y.playerId) group.reverse();
      else if (!h2h) group.forEach((r) => (r.tie = true));
    } else if (group.length > 2 && group.some((r) => r.played > 0)) {
      group.forEach((r) => (r.tie = true));
    }
    result.push(...group);
    i = j;
  }

  // pořadí: stejné číslo jen pro nerozhodnutou shodu
  result.forEach((r, idx) => {
    const prev = result[idx - 1];
    r.rank = prev && r.tie && prev.tie && cmp(prev, r) === 0 ? prev.rank : idx + 1;
  });
  return result;
}

/** Výsledek vzájemného zápasu pro matici: [sety řádkového hráče, sety soupeře] nebo null. */
export function headToHead(matches: Match[], rowId: ID, colId: ID): { match: Match; setsRow: number; setsCol: number } | null {
  const m = matches.find(
    (x) => (x.playerA === rowId && x.playerB === colId) || (x.playerA === colId && x.playerB === rowId),
  );
  if (!m) return null;
  let sa = 0;
  let sb = 0;
  for (const [a, b] of m.sets) {
    if (a === 0 && b === 0) continue;
    if (a > b) sa++;
    else sb++;
  }
  return m.playerA === rowId ? { match: m, setsRow: sa, setsCol: sb } : { match: m, setsRow: sb, setsCol: sa };
}
