import { describe, expect, it } from 'vitest';
import type { Match } from '../types';
import {
  applyMatchResult,
  buildKnockout,
  canEditResult,
  clearMatchResult,
  isKnockoutFinished,
  knockoutMatchCount,
  knockoutPodium,
  seedPositions,
} from './knockout';
import { nextUp } from './schedule';

let k = 0;
const id = () => `m${k++}`;
const players = (n: number) => Array.from({ length: n }, (_, i) => `p${i + 1}`);

/** Dohraje turnaj: vždy vyhraje hráč s nižším nasazením (p1 > p2 > …). */
function playOut(matches: Match[]): Match[] {
  let ms = matches;
  for (let guard = 0; guard < 100; guard++) {
    const m = nextUp(ms, 'knockout');
    if (!m) break;
    const a = Number(m.playerA!.slice(1));
    const b = Number(m.playerB!.slice(1));
    ms = applyMatchResult(ms, m.id, a < b ? [[11, 5], [11, 5]] : [[5, 11], [5, 11]], a < b ? 'A' : 'B');
  }
  return ms;
}

describe('knockout', () => {
  it('pořadí nasazení pro 8', () => {
    expect(seedPositions(8)).toEqual([1, 8, 4, 5, 2, 7, 3, 6]);
    expect(seedPositions(4)).toEqual([1, 4, 2, 3]);
  });

  for (let n = 2; n <= 16; n++) {
    for (const third of [false, true]) {
      it(`n = ${n}, o 3. místo ${third}: dohraje se do vítěze`, () => {
        const ms = buildKnockout('t', players(n), third, id);
        const real = ms.filter((m) => !m.isBye);
        expect(real).toHaveLength(knockoutMatchCount(n, third));
        const done = playOut(ms);
        expect(isKnockoutFinished(done)).toBe(true);
        const podium = knockoutPodium(done);
        expect(podium.first).toBe('p1');
        expect(podium.second).toBe('p2');
        if (third && n >= 4) expect(podium.third).toBe('p3');
        else expect(podium.third).toBeUndefined();
      });
    }
  }

  it.each([
    [5, ['p1', 'p2', 'p3']],
    [6, ['p1', 'p2']],
    [7, ['p1']],
  ])('volné losy pro n = %i dostanou nasazení %j', (n, expected) => {
    const ms = buildKnockout('t', players(n), false, id);
    const byes = ms.filter((m) => m.isBye);
    expect(byes.map((m) => m.winnerId).sort()).toEqual([...expected].sort());
    // hráč s volným losem je už v 2. kole
    for (const b of byes) {
      const next = ms.find((m) => m.id === b.nextMatchId)!;
      expect([next.playerA, next.playerB]).toContain(b.winnerId);
    }
  });

  it('oprava je zamčená po odehrání navazujícího zápasu', () => {
    let ms = buildKnockout('t', players(4), true, id);
    const [s1, s2] = ms.filter((m) => m.round === 1);
    ms = applyMatchResult(ms, s1.id, [[11, 3], [11, 3]], 'A');
    expect(canEditResult(ms, s1.id)).toBe(true);
    ms = applyMatchResult(ms, s2.id, [[11, 3], [11, 3]], 'A');
    const third = ms.find((m) => m.isThirdPlace)!;
    expect(third.playerA).toBe('p4');
    expect(third.playerB).toBe('p3');
    ms = applyMatchResult(ms, third.id, [[11, 3], [11, 3]], 'A');
    // poražený už odehrál o 3. místo
    expect(canEditResult(ms, s1.id)).toBe(false);
    expect(canEditResult(ms, s2.id)).toBe(false);
    ms = clearMatchResult(ms, third.id);
    expect(canEditResult(ms, s1.id)).toBe(true);
  });

  it('smazání výsledku vyprázdní pozici v navazujícím zápase', () => {
    let ms = buildKnockout('t', players(4), false, id);
    const s1 = ms.find((m) => m.round === 1)!;
    ms = applyMatchResult(ms, s1.id, [[11, 3], [11, 3]], 'B');
    const final = ms.find((m) => m.id === s1.nextMatchId)!;
    expect(final.playerA).toBe('p4');
    ms = clearMatchResult(ms, s1.id);
    expect(ms.find((m) => m.id === s1.nextMatchId)!.playerA).toBeUndefined();
  });
});
