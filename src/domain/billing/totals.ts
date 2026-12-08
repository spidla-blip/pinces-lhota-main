import type { ID, Kc, Payment, Person, Product, Tally } from '../types';

const kcFormat = new Intl.NumberFormat('cs-CZ', { maximumFractionDigits: 0 });

/** 1400 -> "1 400 Kč" (nedělitelná mezera) */
export function formatKc(amount: Kc): string {
  return `${kcFormat.format(amount)} Kč`;
}

export function activeTallies(tallies: Tally[]): Tally[] {
  return tallies.filter((t) => t.voidedAt === undefined);
}

export function spent(personId: ID, tallies: Tally[]): Kc {
  let sum = 0;
  for (const t of tallies) if (t.personId === personId && t.voidedAt === undefined) sum += t.unitPrice;
  return sum;
}

export function paid(personId: ID, payments: Payment[]): Kc {
  let sum = 0;
  for (const p of payments) if (p.personId === personId) sum += p.amount;
  return sum;
}

/** Zbývá zaplatit. Nikdy záporné. */
export function due(personId: ID, tallies: Tally[], payments: Payment[]): Kc {
  return Math.max(0, spent(personId, tallies) - paid(personId, payments));
}

/** Počet nestornovaných kusů produktu u osoby. */
export function countFor(personId: ID, productId: ID, tallies: Tally[]): number {
  let n = 0;
  for (const t of tallies) if (t.personId === personId && t.productId === productId && t.voidedAt === undefined) n++;
  return n;
}

export interface BreakdownLine {
  productId: ID;
  name: string;
  unitPrice: Kc;
  count: number;
  total: Kc;
}

/** Rozpis seskupený podle (produkt, cena). Stejný produkt za dvě ceny = dva řádky. */
export function breakdown(personId: ID, tallies: Tally[], products: Product[]): BreakdownLine[] {
  const names = new Map(products.map((p) => [p.id, p]));
  const lines = new Map<string, BreakdownLine>();
  for (const t of tallies) {
    if (t.personId !== personId || t.voidedAt !== undefined) continue;
    const key = `${t.productId}|${t.unitPrice}`;
    const line = lines.get(key);
    if (line) {
      line.count++;
      line.total += t.unitPrice;
    } else {
      lines.set(key, {
        productId: t.productId,
        name: names.get(t.productId)?.name ?? 'Smazaná položka',
        unitPrice: t.unitPrice,
        count: 1,
        total: t.unitPrice,
      });
    }
  }
  const order = new Map(products.map((p) => [p.id, p.sortOrder]));
  return [...lines.values()].sort(
    (a, b) => (order.get(a.productId) ?? 1e9) - (order.get(b.productId) ?? 1e9) || a.unitPrice - b.unitPrice,
  );
}

export type PayStatus = 'nothing' | 'unpaid' | 'partial' | 'paid';

export interface PersonBalance {
  person: Person;
  spent: Kc;
  paid: Kc;
  due: Kc;
  status: PayStatus;
}

export function balances(people: Person[], tallies: Tally[], payments: Payment[]): PersonBalance[] {
  return people.map((person) => {
    const s = spent(person.id, tallies);
    const p = paid(person.id, payments);
    const d = Math.max(0, s - p);
    let status: PayStatus;
    if (s === 0 && p === 0) status = 'nothing';
    else if (d === 0) status = 'paid';
    else if (p > 0) status = 'partial';
    else status = 'unpaid';
    return { person, spent: s, paid: p, due: d, status };
  });
}

export interface EveningTotals {
  spent: Kc;
  paid: Kc;
  due: Kc;
  unpaidCount: number;
}

export function eveningTotals(list: PersonBalance[]): EveningTotals {
  let s = 0, p = 0, d = 0, n = 0;
  for (const b of list) {
    s += b.spent;
    p += b.paid;
    d += b.due;
    if (b.due > 0) n++;
  }
  return { spent: s, paid: p, due: d, unpaidCount: n };
}

/** Další nezaplacená osoba po `currentId` (cyklicky), nebo null. */
export function nextUnpaid(list: PersonBalance[], currentId: ID | null): ID | null {
  const idx = list.findIndex((b) => b.person.id === currentId);
  for (let k = 1; k <= list.length; k++) {
    const b = list[(idx + k + list.length) % list.length];
    if (b && b.due > 0 && b.person.id !== currentId) return b.person.id;
  }
  return null;
}
