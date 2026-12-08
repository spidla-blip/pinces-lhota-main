import { describe, expect, it } from 'vitest';
import type { Payment, Product, Tally } from '../types';
import { balances, breakdown, due, formatKc, nextUnpaid, paid, spent } from './totals';

const beer: Product = { id: 'beer', eveningId: 'e', name: 'Pivo', price: 40, category: 'drink', active: true, sortOrder: 0 };
let n = 0;
const t = (productId: string, unitPrice: number, extra: Partial<Tally> = {}): Tally => ({
  id: `t${n++}`, eveningId: 'e', personId: 'p', productId, unitPrice, createdAt: n, ...extra,
});
const pay = (amount: number): Payment => ({ id: `y${n++}`, eveningId: 'e', personId: 'p', amount, method: 'cash', paidAt: n });

describe('totals', () => {
  it('snapshot ceny: změna ceny produktu neovlivní napsané čárky', () => {
    const tallies = [t('beer', 40), t('beer', 40)];
    const changed = { ...beer, price: 45 };
    tallies.push(t('beer', changed.price));
    expect(spent('p', tallies)).toBe(125);
    const lines = breakdown('p', tallies, [changed]);
    expect(lines).toEqual([
      { productId: 'beer', name: 'Pivo', unitPrice: 40, count: 2, total: 80 },
      { productId: 'beer', name: 'Pivo', unitPrice: 45, count: 1, total: 45 },
    ]);
  });
  it('storno se nepočítá', () => {
    const tallies = [t('beer', 40), t('beer', 40, { voidedAt: 5 })];
    expect(spent('p', tallies)).toBe(40);
    expect(breakdown('p', tallies, [beer])[0].count).toBe(1);
  });
  it('částečná platba a nezáporné due', () => {
    const tallies = [t('beer', 40), t('beer', 40)];
    expect(due('p', tallies, [pay(50)])).toBe(30);
    expect(paid('p', [pay(50), pay(30)])).toBe(80);
    expect(due('p', tallies, [pay(100)])).toBe(0);
    const [b] = balances([{ id: 'p', eveningId: 'e', name: 'P', isPlayer: true, sortOrder: 0 }], tallies, [pay(50)]);
    expect(b.status).toBe('partial');
  });
  it('další nezaplacený', () => {
    const people = ['a', 'b', 'c'].map((id, i) => ({ id, eveningId: 'e', name: id, isPlayer: false, sortOrder: i }));
    const tallies = [t('beer', 40, { personId: 'a' }), t('beer', 40, { personId: 'c' })];
    const list = balances(people, tallies, []);
    expect(nextUnpaid(list, 'a')).toBe('c');
    expect(nextUnpaid(list, 'c')).toBe('a');
  });
  it('formát Kč', () => {
    expect(formatKc(1400).replace(/\s/g, ' ')).toBe('1 400 Kč');
  });
});
