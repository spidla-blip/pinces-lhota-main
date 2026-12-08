import { describe, expect, it } from 'vitest';
import type { Match } from '../types';
import { standings } from './standings';

let k = 0;
const m = (a: string, b: string, sets: [number, number][]): Match => {
  const wa = sets.filter(([x, y]) => x > y).length;
  const wb = sets.length - wa;
  return { id: `m${k++}`, tournamentId: 't', round: 1, slot: 0, playerA: a, playerB: b, sets, winnerId: wa > wb ? a : b, isBye: false, isThirdPlace: false };
};

describe('standings', () => {
  it('shoda výher řešená rozdílem setů', () => {
    const ms = [
      m('a', 'b', [[11, 5], [11, 5]]),
      m('b', 'c', [[11, 5], [11, 5]]),
      m('c', 'a', [[11, 5], [5, 11], [11, 9]]),
    ];
    // všichni 1 výhra; sety: a 3:2 (+1), b 2:2 (0), c 2:3 (-1)
    const s = standings(['a', 'b', 'c'], ms);
    expect(s.map((r) => r.playerId)).toEqual(['a', 'b', 'c']);
    expect(s.every((r) => !r.tie)).toBe(true);
  });

  it('shoda dvou řešená vzájemným zápasem', () => {
    const ms = [
      m('a', 'b', [[11, 9], [11, 9]]), // a porazí b
      m('b', 'c', [[11, 9], [11, 9]]),
      m('a', 'c', [[9, 11], [9, 11]]),
      m('c', 'd', [[9, 11], [9, 11]]),
      m('a', 'd', [[11, 9], [11, 9]]),
      m('b', 'd', [[11, 9], [11, 9]]),
    ];
    // a: 2 výhry, b: 2 výhry, c: 1, d: 1 — a a b mají stejné sety i body
    const s = standings(['b', 'a', 'c', 'd'], ms);
    expect(s[0].playerId).toBe('a');
    expect(s[1].playerId).toBe('b');
  });

  it('shoda tří je označená', () => {
    const ms = [
      m('a', 'b', [[11, 9], [11, 9]]),
      m('b', 'c', [[11, 9], [11, 9]]),
      m('c', 'a', [[11, 9], [11, 9]]),
    ];
    const s = standings(['a', 'b', 'c'], ms);
    expect(s.every((r) => r.tie)).toBe(true);
    expect(s.map((r) => r.rank)).toEqual([1, 1, 1]);
  });
});
