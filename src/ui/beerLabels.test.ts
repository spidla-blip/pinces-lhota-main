import { describe, expect, it } from 'vitest';
import { formatBeerCounts } from './beerLabels';

describe('formatBeerCounts', () => {
  it('oddělí běžná a malá piva v požadovaném tvaru', () => {
    expect(formatBeerCounts(27, 3)).toBe('27 piv a 3 malá piva');
  });

  it('správně pojmenuje jeden kus a prázdný součet', () => {
    expect(formatBeerCounts(1, 1)).toBe('1 pivo a 1 malé pivo');
    expect(formatBeerCounts(0, 0)).toBe('0 piv');
  });
});
