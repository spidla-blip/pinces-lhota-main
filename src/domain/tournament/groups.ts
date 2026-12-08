import type { GroupCount, ID, Match, Tournament } from '../types';
import { canEditResult, finalMatch, roundName } from './knockout';
import { roundRobin } from './roundRobin';
import { shuffle } from './shuffle';
import { standings, type StandingRow } from './standings';

export interface GroupConfig {
  groupCount: GroupCount;
  advancePerGroup: 2 | 4;
}

export const GROUP_CONFIGS: GroupConfig[] = [
  { groupCount: 2, advancePerGroup: 2 },
  { groupCount: 2, advancePerGroup: 4 },
  { groupCount: 4, advancePerGroup: 2 },
];

/** Každá skupina musí mít víc hráčů, než kolik postupuje. */
export function minPlayers(c: GroupConfig): number {
  return c.groupCount * (c.advancePerGroup + 1);
}

export function isValidGroupConfig(n: number, c: GroupConfig): boolean {
  return GROUP_CONFIGS.some((x) => x.groupCount === c.groupCount && x.advancePerGroup === c.advancePerGroup) && n >= minPlayers(c);
}

/** Doporučená konfigurace: 6–9 → 2×2, 10–11 → 2×4, 12+ → 4×2. */
export function recommendedGroupConfig(n: number): GroupConfig | undefined {
  if (n >= 12) return GROUP_CONFIGS[2];
  if (n >= 10) return GROUP_CONFIGS[1];
  if (n >= 6) return GROUP_CONFIGS[0];
  return undefined;
}

export function groupLetter(i: number): string {
  return String.fromCharCode(65 + i);
}

/** Los: zamíchat a rozdávat po řadě, velikosti skupin se liší nejvýš o 1. */
export function splitIntoGroups(ids: ID[], groupCount: number, random: () => number = Math.random): ID[][] {
  const groups: ID[][] = Array.from({ length: groupCount }, () => []);
  shuffle(ids, random).forEach((id, i) => groups[i % groupCount].push(id));
  return groups;
}

export function groupSizes(n: number, groupCount: number): number[] {
  return Array.from({ length: groupCount }, (_, i) => Math.floor(n / groupCount) + (i < n % groupCount ? 1 : 0));
}

export function groupMatchCount(n: number, groupCount: number): number {
  return groupSizes(n, groupCount).reduce((s, k) => s + (k * (k - 1)) / 2, 0);
}

export function knockoutAfterGroupsCount(c: GroupConfig, thirdPlace: boolean): number {
  const total = c.groupCount * c.advancePerGroup;
  return total - 1 + (thirdPlace && total >= 4 ? 1 : 0);
}

/** Zápasy skupinové fáze (každý s každým uvnitř skupiny). */
export function buildGroupStage(tournamentId: ID, groups: ID[][], newId: () => ID): Match[] {
  return groups.flatMap((ids, group) =>
    roundRobin(ids).map<Match>((p) => ({
      id: newId(),
      tournamentId,
      round: p.round,
      slot: p.slot,
      playerA: p.a,
      playerB: p.b,
      sets: [],
      isBye: false,
      isThirdPlace: false,
      stage: 'group',
      group,
    })),
  );
}

export const groupMatches = (matches: Match[], group: number) =>
  matches.filter((m) => m.stage === 'group' && m.group === group);

export const knockoutMatches = (matches: Match[]) => matches.filter((m) => m.stage === 'knockout');

export function groupStandings(groups: ID[][], matches: Match[]): StandingRow[][] {
  return groups.map((ids, i) => standings(ids, groupMatches(matches, i)));
}

export function isGroupStageFinished(matches: Match[]): boolean {
  const gm = matches.filter((m) => m.stage === 'group');
  return gm.length > 0 && gm.every((m) => !!m.winnerId);
}

/** Nerozhodnutá shoda, která ovlivňuje postup nebo nasazení (zasahuje postupová místa). */
export function qualifierTie(rows: StandingRow[], advance: number): boolean {
  return rows.slice(0, advance).some((r) => r.tie);
}

/** Dvojice smí ručně prohodit pořadí jen v rámci nerozhodnuté shody. */
export function canSwap(a: StandingRow, b: StandingRow): boolean {
  return a.tie && b.tie && a.rank === b.rank;
}

type Ref = [group: number, place: number];
const CROSSOVER: Record<string, Array<[Ref, Ref]>> = {
  // 2 skupiny × 2: semifinále A1–B2, B1–A2
  '2x2': [
    [[0, 1], [1, 2]],
    [[1, 1], [0, 2]],
  ],
  // 2 skupiny × 4: čtvrtfinále jako MS, A1 a B1 v opačných polovinách
  '2x4': [
    [[0, 1], [1, 4]],
    [[1, 2], [0, 3]],
    [[1, 1], [0, 4]],
    [[0, 2], [1, 3]],
  ],
  // 4 skupiny × 2
  '4x2': [
    [[0, 1], [1, 2]],
    [[2, 1], [3, 2]],
    [[1, 1], [0, 2]],
    [[3, 1], [2, 2]],
  ],
};

function crossover(c: GroupConfig): Array<[Ref, Ref]> {
  const spec = CROSSOVER[`${c.groupCount}x${c.advancePerGroup}`];
  if (!spec) throw new Error('Nepodporovaná konfigurace skupin.');
  return spec;
}

/** Dvojice 1. kola pavouka z konečného pořadí skupin. */
export function crossoverPairs(finalOrder: ID[][], c: GroupConfig): Array<[ID, ID]> {
  const pick = ([g, p]: Ref) => {
    const id = finalOrder[g]?.[p - 1];
    if (!id) throw new Error(`Ve skupině ${groupLetter(g)} chybí ${p}. místo.`);
    return id;
  };
  return crossover(c).map(([a, b]) => [pick(a), pick(b)]);
}

/** Popisky dvojic pro náhled, např. ["A1", "B4"]. */
export function crossoverLabels(c: GroupConfig): Array<[string, string]> {
  const label = ([g, p]: Ref) => `${groupLetter(g)}${p}`;
  return crossover(c).map(([a, b]) => [label(a), label(b)]);
}

/** Mapa hráč → „A1“ podle konečného pořadí (jen postupující). */
export function qualifierLabels(finalOrder: ID[][], advance: number): Map<ID, string> {
  const map = new Map<ID, string>();
  finalOrder.forEach((ids, g) => ids.slice(0, advance).forEach((id, i) => map.set(id, `${groupLetter(g)}${i + 1}`)));
  return map;
}

/** Popisek zápasu pro UI podle režimu. */
export function matchLabel(t: Tournament, matches: Match[], m: Match): string {
  if (t.mode === 'round_robin') return `Kolo ${m.round}`;
  if (m.stage === 'group') return `Skupina ${groupLetter(m.group ?? 0)} · kolo ${m.round}`;
  const ko = t.mode === 'groups_knockout' ? knockoutMatches(matches) : matches;
  return roundName(m.round, finalMatch(ko)?.round ?? m.round, m.isThirdPlace);
}

/** Důvod, proč výsledek zápasu nejde zapsat ani opravit, nebo null. */
export function resultLockReason(t: Tournament, matches: Match[], m: Match): string | null {
  if (t.mode === 'round_robin') return null;
  if (t.mode === 'groups_knockout' && m.stage === 'group') {
    return knockoutMatches(matches).length > 0
      ? 'Pavouk už je vytvořený. Pro opravu skupiny ho nejdřív zrušte.'
      : null;
  }
  const ko = t.mode === 'groups_knockout' ? knockoutMatches(matches) : matches;
  if (m.winnerId && !canEditResult(ko, m.id)) {
    return 'Výsledek už nejde opravit: navazující zápas je odehraný. Nejdřív smažte jeho výsledek.';
  }
  return null;
}
