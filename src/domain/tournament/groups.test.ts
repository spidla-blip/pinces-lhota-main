import { describe, expect, it } from 'vitest';
import type { Match } from '../types';
import { createTournament } from './build';
import {
  GROUP_CONFIGS,
  canSwap,
  crossoverLabels,
  crossoverPairs,
  groupMatches,
  groupStandings,
  isGroupStageFinished,
  isValidGroupConfig,
  matchLabel,
  minPlayers,
  qualifierLabels,
  qualifierTie,
  recommendedGroupConfig,
  resultLockReason,
  splitIntoGroups,
} from './groups';
import { applyMatchResult, buildKnockoutFromPairs, isKnockoutFinished, knockoutPodium } from './knockout';
import { upcoming } from './schedule';

let k = 0;
const id = () => `m${k++}`;
const players = (n: number) => Array.from({ length: n }, (_, i) => `p${String(i + 1).padStart(2, '0')}`);
const strength = (pid: string) => Number(pid.slice(1)); // nižší číslo = silnější

/** Odehraje zápas: vyhraje silnější hráč. */
function play(ms: Match[], m: Match): Match[] {
  const aWins = strength(m.playerA!) < strength(m.playerB!);
  return applyMatchResult(ms, m.id, aWins ? [[11, 5], [11, 5]] : [[5, 11], [5, 11]], aWins ? 'A' : 'B');
}

describe('skupiny', () => {
  it('rozdělení losem: každý právě jednou, velikosti ±1', () => {
    for (let n = 6; n <= 16; n++) {
      for (const g of [2, 4]) {
        const groups = splitIntoGroups(players(n), g);
        expect(groups.flat().sort()).toEqual(players(n));
        const sizes = groups.map((x) => x.length);
        expect(Math.max(...sizes) - Math.min(...sizes)).toBeLessThanOrEqual(1);
      }
    }
  });

  it('konfigurace a doporučení', () => {
    expect(GROUP_CONFIGS.map(minPlayers)).toEqual([6, 10, 12]);
    expect(recommendedGroupConfig(5)).toBeUndefined();
    expect(recommendedGroupConfig(8)).toEqual({ groupCount: 2, advancePerGroup: 2 });
    expect(recommendedGroupConfig(10)).toEqual({ groupCount: 2, advancePerGroup: 4 });
    expect(recommendedGroupConfig(14)).toEqual({ groupCount: 4, advancePerGroup: 2 });
    expect(isValidGroupConfig(9, { groupCount: 2, advancePerGroup: 4 })).toBe(false);
  });

  it('každá dvojice ve skupině právě jednou, mezi skupinami nikdy', () => {
    const { tournament: t, matches } = createTournament(
      { eveningId: 'e', mode: 'groups_knockout', setsToWin: 2, thirdPlaceMatch: false, playerIds: players(11), chargeFee: false, groupCount: 2, advancePerGroup: 4 },
      0,
      id,
    );
    t.groups!.forEach((ids, g) => {
      const gm = groupMatches(matches, g);
      expect(gm).toHaveLength((ids.length * (ids.length - 1)) / 2);
      const keys = new Set(gm.map((m) => [m.playerA, m.playerB].sort().join('-')));
      expect(keys.size).toBe(gm.length);
      for (const m of gm) expect(ids).toContain(m.playerA);
      for (const m of gm) expect(ids).toContain(m.playerB);
    });
  });

  it('křížení: první místa v opačných polovinách pavouka', () => {
    expect(crossoverLabels({ groupCount: 2, advancePerGroup: 2 })).toEqual([['A1', 'B2'], ['B1', 'A2']]);
    expect(crossoverLabels({ groupCount: 2, advancePerGroup: 4 })).toEqual([
      ['A1', 'B4'], ['B2', 'A3'], ['B1', 'A4'], ['A2', 'B3'],
    ]);
    expect(crossoverLabels({ groupCount: 4, advancePerGroup: 2 })).toEqual([
      ['A1', 'B2'], ['C1', 'D2'], ['B1', 'A2'], ['D1', 'C2'],
    ]);
    for (const c of GROUP_CONFIGS) {
      const labels = crossoverLabels(c).flat();
      const half = labels.length / 2;
      expect(labels.indexOf('A1') < half).not.toBe(labels.indexOf('B1') < half);
      // nikdo nehraje proti své skupině v 1. kole
      for (const [a, b] of crossoverLabels(c)) expect(a[0]).not.toBe(b[0]);
    }
  });

  it('2×4 páruje čtvrtfinále napříč skupinami a propojuje je do semifinále', () => {
    const groups = [
      ['A1', 'A2', 'A3', 'A4'],
      ['B1', 'B2', 'B3', 'B4'],
    ];
    const pairs = crossoverPairs(groups, { groupCount: 2, advancePerGroup: 4 });
    const matches = buildKnockoutFromPairs('t', pairs, false, id);
    const quarterfinals = matches.filter((m) => m.round === 1);
    const semifinals = matches.filter((m) => m.round === 2);

    expect(quarterfinals.map((m) => [m.playerA, m.playerB])).toEqual([
      ['A1', 'B4'],
      ['B2', 'A3'],
      ['B1', 'A4'],
      ['A2', 'B3'],
    ]);
    expect(quarterfinals.every((m) => m.playerA![0] !== m.playerB![0])).toBe(true);
    expect(semifinals).toHaveLength(2);
    expect(semifinals.map((semi) => quarterfinals.filter((match) => match.nextMatchId === semi.id).length)).toEqual([
      2,
      2,
    ]);
  });

  it('shoda na postupových místech a prohození', () => {
    const ms: Match[] = [
      ['a', 'b'], ['b', 'c'], ['c', 'a'],
    ].map(([x, y]) => ({ id: id(), tournamentId: 't', round: 1, slot: 0, playerA: x, playerB: y, sets: [[11, 9], [11, 9]], winnerId: x, isBye: false, isThirdPlace: false, stage: 'group', group: 0 }));
    const [rows] = groupStandings([['a', 'b', 'c']], ms);
    expect(qualifierTie(rows, 2)).toBe(true);
    expect(canSwap(rows[0], rows[1])).toBe(true);
  });

  for (let n = 6; n <= 16; n++) {
    for (const c of GROUP_CONFIGS.filter((x) => isValidGroupConfig(n, x))) {
      for (const third of [false, true]) {
        it(`n = ${n}, ${c.groupCount}×${c.advancePerGroup}, o 3. místo ${third}: dohraje se do vítěze`, () => {
          const { tournament: t, matches } = createTournament(
            { eveningId: 'e', mode: 'groups_knockout', setsToWin: 2, thirdPlaceMatch: third, playerIds: players(n), chargeFee: false, ...c },
            0,
            id,
          );
          let ms = matches;
          for (let guard = 0; guard < 200 && !isGroupStageFinished(ms); guard++) {
            const m = upcoming(ms, t.mode)[0];
            expect(m.stage).toBe('group');
            expect(resultLockReason(t, ms, m)).toBeNull();
            ms = play(ms, m);
          }
          expect(isGroupStageFinished(ms)).toBe(true);
          const order = groupStandings(t.groups!, ms).map((rows) => rows.map((r) => r.playerId));
          const labels = qualifierLabels(order, c.advancePerGroup);
          expect(labels.size).toBe(c.groupCount * c.advancePerGroup);

          const ko = buildKnockoutFromPairs(t.id, crossoverPairs(order, c), t.thirdPlaceMatch, id);
          ms = [...ms, ...ko];
          // po vytvoření pavouka jsou skupiny zamčené
          expect(resultLockReason(t, ms, ms.find((m) => m.stage === 'group')!)).not.toBeNull();
          for (let guard = 0; guard < 50; guard++) {
            const m = upcoming(ms, t.mode)[0];
            if (!m) break;
            expect(m.stage).toBe('knockout');
            expect(matchLabel(t, ms, m)).not.toMatch(/Skupina/);
            ms = play(ms, m);
          }
          const koDone = ms.filter((m) => m.stage === 'knockout');
          expect(isKnockoutFinished(koDone)).toBe(true);
          // nejsilnější hráč vyhraje
          expect(knockoutPodium(koDone).first).toBe('p01');
          if (third) expect(knockoutPodium(koDone).third).toBeDefined();
        });
      }
    }
  }
});
