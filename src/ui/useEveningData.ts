import { useLiveQuery } from 'dexie-react-hooks';
import { repo } from '../data';
import type { Evening, Match, Payment, Person, Product, Tally, Tournament } from '../domain/types';

export interface EveningData {
  evening: Evening;
  products: Product[];
  people: Person[];
  tallies: Tally[];
  payments: Payment[];
  tournament?: Tournament;
  matches: Match[];
  closed: boolean;
  nameOf: (id?: string) => string;
}

/** Všechna data večera v jednom živém dotazu (přepočítá se po každé změně). */
export function useEveningData(eveningId: string): EveningData | undefined {
  return useLiveQuery(async () => {
    const evening = await repo.getEvening(eveningId);
    if (!evening) return undefined;
    const [products, people, tallies, payments, tournament] = await Promise.all([
      repo.listProducts(eveningId),
      repo.listPeople(eveningId),
      repo.listTallies(eveningId),
      repo.listPayments(eveningId),
      repo.getTournament(eveningId),
    ]);
    const matches = tournament ? await repo.listMatches(tournament.id) : [];
    const names = new Map(people.map((p) => [p.id, p.name]));
    return {
      evening,
      products,
      people,
      tallies,
      payments,
      tournament,
      matches,
      closed: evening.status === 'closed',
      nameOf: (id?: string) => (id ? (names.get(id) ?? '?') : ''),
    };
  }, [eveningId]);
}
