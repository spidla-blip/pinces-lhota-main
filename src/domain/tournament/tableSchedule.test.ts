import { describe, expect, it } from 'vitest';
import type { Match } from '../types';
import { createTournament } from './build';
import {
  estimateGroupTournamentMinutes,
  scheduleGroupMatches,
  scheduleKnockoutMatches,
} from './tableSchedule';

const players = (count: number) => Array.from({ length: count }, (_, i) => `p${i}`);

describe('rozpis stolů', () => {
  it('přiřadí skupinové zápasy bez souběhu hráčů ani stolů', () => {
    const { matches } = createTournament(
      {
        eveningId: 'e',
        mode: 'groups_knockout',
        setsToWin: 2,
        thirdPlaceMatch: false,
        playerIds: players(12),
        chargeFee: false,
        groupCount: 4,
        advancePerGroup: 2,
        tableCount: 2,
      },
      0,
      () => crypto.randomUUID(),
      () => 0.5,
    );

    for (const slot of new Set(matches.map((m) => m.scheduleSlot))) {
      const simultaneous = matches.filter((m) => m.scheduleSlot === slot);
      expect(new Set(simultaneous.map((m) => m.tableNumber)).size).toBe(simultaneous.length);
      const playing = simultaneous.flatMap((m) => [m.playerA, m.playerB]);
      expect(new Set(playing).size).toBe(playing.length);
    }
    expect(matches.every((m) => m.tableNumber === 1 || m.tableNumber === 2)).toBe(true);
  });

  it('využije další stůl pro souběžné zápasy skupiny bez sdílených hráčů', () => {
    const matches: Match[] = [
      { id: 'a', tournamentId: 't', round: 1, slot: 0, playerA: 'p1', playerB: 'p2', sets: [], isBye: false, isThirdPlace: false, stage: 'group', group: 0 },
      { id: 'b', tournamentId: 't', round: 1, slot: 1, playerA: 'p3', playerB: 'p4', sets: [], isBye: false, isThirdPlace: false, stage: 'group', group: 0 },
    ];

    const scheduled = scheduleGroupMatches(matches, 2);
    expect(scheduled.map((m) => m.scheduleSlot)).toEqual([1, 1]);
    expect(scheduled.map((m) => m.tableNumber)).toEqual([1, 2]);
  });

  it('naplánuje další kolo pavouka až do následující časové vlny', () => {
    const matches: Match[] = [
      { id: 'semi-a', tournamentId: 't', round: 1, slot: 0, sets: [], isBye: false, isThirdPlace: false },
      { id: 'semi-b', tournamentId: 't', round: 1, slot: 1, sets: [], isBye: false, isThirdPlace: false },
      { id: 'final', tournamentId: 't', round: 2, slot: 0, sets: [], isBye: false, isThirdPlace: false },
    ];

    const scheduled = scheduleKnockoutMatches(matches, 2, 4);
    expect(scheduled.map((m) => [m.tableNumber, m.scheduleSlot])).toEqual([[1, 4], [2, 4], [1, 5]]);
  });

  it('odhad zohledňuje počet stolů, postup a délku zápasu', () => {
    expect(estimateGroupTournamentMinutes(6, 2, 2, 2, 15, false)).toBe(75);
    expect(estimateGroupTournamentMinutes(6, 2, 2, 1, 15, false)).toBe(135);
    expect(estimateGroupTournamentMinutes(6, 2, 2, 2, 10, false)).toBe(50);
  });
});
