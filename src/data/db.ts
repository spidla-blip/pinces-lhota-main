import Dexie, { type EntityTable } from 'dexie';
import type { Evening, Match, Payment, Person, Product, Tally, Tournament } from '../domain/types';

export class PincesDb extends Dexie {
  evenings!: EntityTable<Evening, 'id'>;
  products!: EntityTable<Product, 'id'>;
  people!: EntityTable<Person, 'id'>;
  tallies!: EntityTable<Tally, 'id'>;
  payments!: EntityTable<Payment, 'id'>;
  tournaments!: EntityTable<Tournament, 'id'>;
  matches!: EntityTable<Match, 'id'>;

  constructor(name = 'pinces-lhota') {
    super(name);
    this.version(1).stores({
      evenings: 'id, date, status',
      products: 'id, eveningId, [eveningId+sortOrder]',
      people: 'id, eveningId, [eveningId+sortOrder]',
      tallies: 'id, eveningId, personId, [eveningId+personId], createdAt',
      payments: 'id, eveningId, personId',
      tournaments: 'id, eveningId',
      matches: 'id, tournamentId, [tournamentId+round]',
    });
  }

  get allTables() {
    return [this.evenings, this.products, this.people, this.tallies, this.payments, this.tournaments, this.matches];
  }
}
