import { describe, expect, it } from 'vitest';
import { roundRobin, roundRobinMatchCount, roundRobinRoundCount } from './roundRobin';

describe('roundRobin', () => {
  for (let n = 2; n <= 12; n++) {
    it(`n = ${n}: každá dvojice právě jednou, nikdo 2× v kole`, () => {
      const players = Array.from({ length: n }, (_, i) => `p${i}`);
      const pairs = roundRobin(players);
      expect(pairs).toHaveLength(roundRobinMatchCount(n));
      const seen = new Set<string>();
      for (const p of pairs) {
        expect(p.a).not.toBe(p.b);
        const key = [p.a, p.b].sort().join('-');
        expect(seen.has(key)).toBe(false);
        seen.add(key);
      }
      expect(seen.size).toBe((n * (n - 1)) / 2);
      const rounds = new Map<number, string[]>();
      for (const p of pairs) rounds.set(p.round, [...(rounds.get(p.round) ?? []), p.a, p.b]);
      for (const list of rounds.values()) expect(new Set(list).size).toBe(list.length);
      expect(rounds.size).toBe(roundRobinRoundCount(n));
    });
  }
});
