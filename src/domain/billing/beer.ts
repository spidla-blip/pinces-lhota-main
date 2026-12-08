import type { BeerKeg, Product, Tally } from '../types';

export interface KegStats {
  keg: BeerKeg;
  servings: number;
  smallServings: number;
  pouredMl?: number;
  remainingMl?: number;
  overrunMl?: number;
}

export interface BeerStats {
  totalServings: number;
  smallServings: number;
  unassignedServings: number;
  unassignedSmallServings: number;
  activeKegs: KegStats[];
  kegHistory: KegStats[];
}

export function beerStats(products: Product[], tallies: Tally[], kegs: BeerKeg[] = []): BeerStats {
  const productsById = new Map(products.map((product) => [product.id, product]));
  const entries = tallies.flatMap((tally) => {
    if (tally.voidedAt !== undefined) return [];
    const product = productsById.get(tally.productId);
    const group = tally.beerGroup !== undefined ? tally.beerGroup : product?.beerGroup;
    if (!group) return [];
    const servingMl = tally.beerServingMl ?? product?.beerServingMl;
    return [{
      group,
      kegId: tally.beerKegId,
      servingMl,
      small: servingMl !== undefined && servingMl < 500,
      trackedAtSale: tally.beerGroup !== undefined,
    }];
  });

  const kegHistory = kegs.map((keg) => {
    const fromThisKeg = entries.filter((entry) => entry.group === keg.group && entry.kegId === keg.id);
    const smallServings = fromThisKeg.filter((entry) => entry.small).length;
    const volumeKnown = fromThisKeg.every((entry) => Number.isInteger(entry.servingMl) && (entry.servingMl ?? 0) > 0);
    const pouredMl = volumeKnown ? fromThisKeg.reduce((total, entry) => total + (entry.servingMl ?? 0), 0) : undefined;
    return {
      keg,
      servings: fromThisKeg.length,
      smallServings,
      pouredMl,
      remainingMl: pouredMl === undefined ? undefined : Math.max(0, keg.capacityMl - pouredMl),
      overrunMl: pouredMl === undefined ? undefined : Math.max(0, pouredMl - keg.capacityMl),
    };
  });
  return {
    totalServings: entries.length,
    smallServings: entries.filter((entry) => entry.small).length,
    unassignedServings: entries.filter((entry) => entry.trackedAtSale && !entry.kegId).length,
    unassignedSmallServings: entries.filter((entry) => entry.trackedAtSale && !entry.kegId && entry.small).length,
    activeKegs: kegHistory.filter(({ keg }) => keg.finishedAt === undefined),
    kegHistory,
  };
}
