import { describe, expect, it } from 'vitest';
import { beerStats } from './beer';
import type { BeerKeg, Product, Tally } from '../types';

const products: Product[] = [
  { id: 'large', eveningId: 'e', name: 'Pivo velké', price: 40, category: 'drink', active: true, sortOrder: 0, beerGroup: '10°', beerServingMl: 500 },
  { id: 'small', eveningId: 'e', name: 'Pivo malé', price: 25, category: 'drink', active: true, sortOrder: 1, beerGroup: '10°', beerServingMl: 300 },
  { id: 'cola', eveningId: 'e', name: 'Kofola', price: 30, category: 'drink', active: true, sortOrder: 2 },
];

const tally = (id: string, productId: string, createdAt: number, patch: Partial<Tally> = {}): Tally => ({
  id,
  eveningId: 'e',
  personId: 'p',
  productId,
  unitPrice: 40,
  createdAt,
  ...patch,
});

describe('beerStats', () => {
  it('counts big and small beers, skips voided tallies and non-beer products', () => {
    const stats = beerStats(products, [
      tally('1', 'large', 10),
      tally('2', 'small', 11),
      tally('3', 'cola', 12),
      tally('4', 'large', 13, { voidedAt: 14 }),
    ]);

    expect(stats.totalServings).toBe(2);
    expect(stats.smallServings).toBe(1);
  });

  it('counts servings and estimates remaining volume from the active keg only', () => {
    const keg: BeerKeg = { id: 'k', group: '10°', capacityMl: 50000, tappedAt: 20 };
    const stats = beerStats(products, [
      tally('old', 'large', 19, { beerGroup: '10°', beerServingMl: 500 }),
      tally('large', 'large', 21, { beerKegId: 'k' }),
      tally('small', 'small', 22, { beerKegId: 'k' }),
      tally('other', 'cola', 23),
    ], [keg]);

    expect(stats.totalServings).toBe(3);
    expect(stats.activeKegs).toMatchObject([
      { keg, servings: 2, smallServings: 1, pouredMl: 800, remainingMl: 49200, overrunMl: 0 },
    ]);
    expect(stats.unassignedServings).toBe(1);
  });

  it('does not claim a remaining volume when a beer serving size is not configured', () => {
    const unconfigured = { ...products[0], beerServingMl: undefined };
    const stats = beerStats([unconfigured], [tally('1', 'large', 21, { beerKegId: 'k' })], [
      { id: 'k', group: '10°', capacityMl: 50000, tappedAt: 20 },
    ]);

    expect(stats.activeKegs[0]).toMatchObject({ servings: 1, pouredMl: undefined, remainingMl: undefined });
  });

  it('keeps concurrently tapped beer groups separate', () => {
    const secondKeg: BeerKeg = { id: 'k2', group: '12°', capacityMl: 30000, tappedAt: 30 };
    const secondProduct = { ...products[0], id: 'other-beer', beerGroup: '12°' };
    const stats = beerStats([products[0], secondProduct], [
      tally('one', 'large', 21, { beerKegId: 'k' }),
      tally('two', 'other-beer', 31, { beerGroup: '12°', beerKegId: 'k2' }),
    ], [
      { id: 'k', group: '10°', capacityMl: 50000, tappedAt: 20 },
      secondKeg,
    ]);

    expect(stats.activeKegs.map(({ keg, servings }) => [keg.group, servings])).toEqual([
      ['10°', 1],
      ['12°', 1],
    ]);
  });

  it('reports the volume poured beyond a keg capacity', () => {
    const stats = beerStats(products, [
      tally('large1', 'large', 21, { beerKegId: 'k' }),
      tally('large2', 'large', 22, { beerKegId: 'k' }),
      tally('large3', 'large', 23, { beerKegId: 'k' }),
    ], [{ id: 'k', group: '10°', capacityMl: 1000, tappedAt: 20, finishedAt: 24 }]);

    expect(stats.kegHistory[0]).toMatchObject({
      servings: 3,
      pouredMl: 1500,
      remainingMl: 0,
      overrunMl: 500,
    });
  });
});
