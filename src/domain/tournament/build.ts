import type { ID, Match, StartInput, Tournament } from '../types';
import { createId } from '../id';
import { buildKnockout } from './knockout';
import { roundRobin } from './roundRobin';
import { buildGroupStage, isValidGroupConfig, splitIntoGroups } from './groups';
import {
  DEFAULT_MATCH_DURATION_MINUTES,
  DEFAULT_TABLE_COUNT,
  MAX_MATCH_DURATION_MINUTES,
  scheduleGroupMatches,
} from './tableSchedule';

/** Vytvoří turnaj a jeho zápasy (čistá funkce, bez DB). */
export function createTournament(
  input: StartInput,
  now: number,
  newId: () => ID = createId,
  random: () => number = Math.random,
): { tournament: Tournament; matches: Match[] } {
  const n = input.playerIds.length;
  const tournament: Tournament = {
    id: newId(),
    eveningId: input.eveningId,
    mode: input.mode,
    setsToWin: input.setsToWin,
    pointsToWin: 11,
    winBy: 2,
    thirdPlaceMatch:
      input.thirdPlaceMatch && (input.mode === 'groups_knockout' || (input.mode === 'knockout' && n >= 4)),
    playerIds: [...input.playerIds],
    status: 'running',
    createdAt: now,
  };

  if (input.mode === 'groups_knockout') {
    const config = { groupCount: input.groupCount ?? 2, advancePerGroup: input.advancePerGroup ?? 2 } as const;
    if (!isValidGroupConfig(n, config)) {
      throw new Error(`Pro ${config.groupCount} skupiny s postupem ${config.advancePerGroup} je hráčů málo.`);
    }
    const tableCount = input.tableCount ?? DEFAULT_TABLE_COUNT;
    const matchDurationMinutes = input.matchDurationMinutes ?? DEFAULT_MATCH_DURATION_MINUTES;
    if (!Number.isInteger(matchDurationMinutes) || matchDurationMinutes < 1 || matchDurationMinutes > MAX_MATCH_DURATION_MINUTES) {
      throw new Error(`Délka zápasu musí být celé číslo od 1 do ${MAX_MATCH_DURATION_MINUTES} minut.`);
    }
    tournament.tableCount = tableCount;
    tournament.matchDurationMinutes = matchDurationMinutes;
    tournament.groups = splitIntoGroups(tournament.playerIds, config.groupCount, random);
    tournament.advancePerGroup = config.advancePerGroup;
    const matches = buildGroupStage(tournament.id, tournament.groups, newId);
    return { tournament, matches: scheduleGroupMatches(matches, tableCount) };
  }

  const matches =
    input.mode === 'knockout'
      ? buildKnockout(tournament.id, tournament.playerIds, tournament.thirdPlaceMatch, newId)
      : roundRobin(tournament.playerIds).map<Match>((p) => ({
          id: newId(),
          tournamentId: tournament.id,
          round: p.round,
          slot: p.slot,
          playerA: p.a,
          playerB: p.b,
          sets: [],
          isBye: false,
          isThirdPlace: false,
        }));
  return { tournament, matches };
}
