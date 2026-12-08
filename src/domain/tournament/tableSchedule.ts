import type { GroupCount, ID, Match } from '../types';
import { groupSizes, knockoutAfterGroupsCount } from './groups';
import { roundRobin } from './roundRobin';

export const DEFAULT_TABLE_COUNT = 2;
export const DEFAULT_MATCH_DURATION_MINUTES = 15;
export const MAX_TABLE_COUNT = 16;
export const MAX_MATCH_DURATION_MINUTES = 180;

function assertScheduleInputs(tableCount: number) {
  if (!Number.isInteger(tableCount) || tableCount < 1 || tableCount > MAX_TABLE_COUNT) {
    throw new Error(`Počet stolů musí být celé číslo od 1 do ${MAX_TABLE_COUNT}.`);
  }
}

/** Přiřadí skupinové zápasy do časových bloků a stolů bez souběhu hráčů. */
export function scheduleGroupMatches(matches: Match[], tableCount: number): Match[] {
  assertScheduleInputs(tableCount);
  const remaining = new Set(matches.map((m) => m.id));
  const result = new Map<string, Match>();
  const byId = new Map(matches.map((m) => [m.id, m]));
  let scheduleSlot = 1;

  while (remaining.size > 0) {
    const minRound = new Map<number, number>();
    for (const id of remaining) {
      const m = byId.get(id)!;
      const group = m.group ?? 0;
      minRound.set(group, Math.min(minRound.get(group) ?? m.round, m.round));
    }
    const eligible = [...remaining]
      .map((id) => byId.get(id)!)
      .filter((m) => m.round === minRound.get(m.group ?? 0))
      .sort((a, b) => a.round - b.round || (a.group ?? 0) - (b.group ?? 0) || a.slot - b.slot);
    const usedPlayers = new Set<ID>();
    const usedMatches = new Set<string>();
    const scheduled: Match[] = [];

    for (let table = 1; table <= tableCount; table++) {
      const canPlace = (m: Match) =>
        !usedMatches.has(m.id) &&
        !usedPlayers.has(m.playerA!) &&
        !usedPlayers.has(m.playerB!);
      const preferred = eligible.find((m) => (m.group ?? 0) % tableCount + 1 === table && canPlace(m));
      const chosen = preferred ?? eligible.find(canPlace);
      if (!chosen) continue;

      const assigned = { ...chosen, tableNumber: table, scheduleSlot };
      scheduled.push(assigned);
      usedMatches.add(chosen.id);
      if (chosen.playerA) usedPlayers.add(chosen.playerA);
      if (chosen.playerB) usedPlayers.add(chosen.playerB);
    }

    if (scheduled.length === 0) throw new Error('Skupinové zápasy se nepodařilo rozlosovat na stoly.');
    for (const m of scheduled) {
      remaining.delete(m.id);
      result.set(m.id, m);
    }
    scheduleSlot++;
  }

  return matches.map((m) => result.get(m.id) ?? m);
}

/** Přiřadí zápasy každého kola pavouka na stoly a navazující časové bloky. */
export function scheduleKnockoutMatches(matches: Match[], tableCount: number, firstSlot: number): Match[] {
  assertScheduleInputs(tableCount);
  const result = new Map<string, Match>();
  const rounds = [...new Set(matches.filter((m) => !m.isBye).map((m) => m.round))].sort((a, b) => a - b);
  let scheduleSlot = firstSlot;

  for (const round of rounds) {
    const currentRound = matches
      .filter((m) => m.round === round && !m.isBye)
      .sort((a, b) => Number(b.isThirdPlace) - Number(a.isThirdPlace) || a.slot - b.slot);
    currentRound.forEach((m, i) => {
      result.set(m.id, {
        ...m,
        tableNumber: (i % tableCount) + 1,
        scheduleSlot: scheduleSlot + Math.floor(i / tableCount),
      });
    });
    scheduleSlot += Math.ceil(currentRound.length / tableCount);
  }

  return matches.map((m) => result.get(m.id) ?? m);
}

export function knockoutScheduleSlots(qualifierCount: number, tableCount: number, thirdPlace: boolean): number {
  assertScheduleInputs(tableCount);
  if (qualifierCount < 2) return 0;
  const rounds = Math.log2(qualifierCount);
  let slots = 0;
  for (let round = 1; round <= rounds; round++) {
    const matchCount = qualifierCount / 2 ** round + (round === rounds && thirdPlace ? 1 : 0);
    slots += Math.ceil(matchCount / tableCount);
  }
  return slots;
}

export function estimateGroupTournamentMinutes(
  playerCount: number,
  groupCount: GroupCount,
  advancePerGroup: 2 | 4,
  tableCount: number,
  matchDurationMinutes: number,
  thirdPlace: boolean,
): number {
  assertScheduleInputs(tableCount);
  if (
    !Number.isInteger(matchDurationMinutes) ||
    matchDurationMinutes < 1 ||
    matchDurationMinutes > MAX_MATCH_DURATION_MINUTES
  ) {
    throw new Error(`Délka zápasu musí být celé číslo od 1 do ${MAX_MATCH_DURATION_MINUTES} minut.`);
  }

  const groups = groupSizes(playerCount, groupCount).map((size, group) =>
    Array.from({ length: size }, (_, i) => `g${group}-p${i}`),
  );
  const matches = groups.flatMap((ids, group) =>
    roundRobin(ids).map<Match>((pair, slot) => ({
      id: `${group}-${slot}`,
      tournamentId: 'estimate',
      round: pair.round,
      slot: pair.slot,
      playerA: pair.a,
      playerB: pair.b,
      sets: [],
      isBye: false,
      isThirdPlace: false,
      stage: 'group',
      group,
    })),
  );
  const scheduledGroups = scheduleGroupMatches(matches, tableCount);
  const groupSlots = Math.max(0, ...scheduledGroups.map((m) => m.scheduleSlot ?? 0));
  const qualifiers = groupCount * advancePerGroup;
  const playoffSlots = knockoutScheduleSlots(qualifiers, tableCount, thirdPlace && qualifiers >= 4);
  return (groupSlots + playoffSlots) * matchDurationMinutes;
}

export function estimatedTournamentMinutes(
  playerCount: number,
  groupCount: GroupCount,
  advancePerGroup: 2 | 4,
  tableCount: number,
  matchDurationMinutes: number,
  thirdPlace: boolean,
): number {
  const qualifiers = groupCount * advancePerGroup;
  const groupAndPlayoffMatches = groupSizes(playerCount, groupCount).reduce((sum, size) => sum + (size * (size - 1)) / 2, 0)
    + knockoutAfterGroupsCount({ groupCount, advancePerGroup }, thirdPlace);
  if (groupAndPlayoffMatches === 0) return 0;
  return estimateGroupTournamentMinutes(
    playerCount,
    groupCount,
    advancePerGroup,
    tableCount,
    matchDurationMinutes,
    thirdPlace && qualifiers >= 4,
  );
}

export function formatTournamentDuration(minutes: number): string {
  const hours = Math.floor(minutes / 60);
  const remainder = minutes % 60;
  if (hours === 0) return `cca ${remainder} min`;
  if (remainder === 0) return `cca ${hours} h`;
  return `cca ${hours} h ${remainder} min`;
}
