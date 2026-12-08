import type {
  BackupV1,
  BeerKeg,
  Evening,
  ID,
  Match,
  Payment,
  Person,
  Product,
  SetScore,
  StartInput,
  Tally,
  Tournament,
} from '../domain/types';

export type NewProduct = Omit<Product, 'id' | 'eveningId' | 'sortOrder'>;
export type NewPerson = Omit<Person, 'id' | 'eveningId' | 'sortOrder'>;

/** Datová vrstva. Dnes nad Dexie, později může být podložená backendem. */
export interface Repository {
  // čtení (volat uvnitř useLiveQuery kvůli reaktivitě)
  listEvenings(): Promise<Evening[]>;
  getEvening(id: ID): Promise<Evening | undefined>;
  listProducts(eveningId: ID): Promise<Product[]>;
  listPeople(eveningId: ID): Promise<Person[]>;
  listTallies(eveningId: ID): Promise<Tally[]>;
  listPayments(eveningId: ID): Promise<Payment[]>;
  getTournament(eveningId: ID): Promise<Tournament | undefined>;
  listMatches(tournamentId: ID): Promise<Match[]>;
  /** Jména lidí z ostatních večerů (pro rychlé přidání), nejčastější první. */
  listKnownNames(exceptEveningId: ID): Promise<string[]>;

  // večery
  createEvening(fromEveningId?: ID): Promise<Evening>;
  /** Smaže večer a všechna související data v jedné transakci. */
  deleteEvening(id: ID): Promise<void>;
  updateEvening(id: ID, patch: Partial<Omit<Evening, 'id'>>): Promise<void>;
  closeEvening(id: ID): Promise<void>;
  reopenEvening(id: ID): Promise<void>;
  startKeg(eveningId: ID, group: string, capacityMl: number): Promise<BeerKeg>;

  // inventář
  addProduct(eveningId: ID, p: NewProduct): Promise<Product>;
  updateProduct(id: ID, patch: Partial<NewProduct>): Promise<void>;
  reorderProducts(eveningId: ID, orderedIds: ID[]): Promise<void>;
  /** Jen pokud položka nemá žádnou čárku. Jinak chyba (použít vypnutí). */
  removeProduct(id: ID): Promise<void>;
  isProductUsed(id: ID): Promise<boolean>;

  // lidé
  addPerson(eveningId: ID, p: NewPerson): Promise<Person>;
  updatePerson(id: ID, patch: Partial<NewPerson>): Promise<void>;
  reorderPeople(eveningId: ID, orderedIds: ID[]): Promise<void>;
  /** Jen pokud osoba nemá čárky, platby ani není v turnaji. */
  removePerson(id: ID): Promise<void>;
  isPersonUsed(id: ID): Promise<boolean>;

  // pokladna
  addTally(eveningId: ID, personId: ID, productId: ID): Promise<Tally>;
  voidLastTally(eveningId: ID, personId: ID): Promise<Tally | null>;
  addPayment(p: Omit<Payment, 'id' | 'paidAt'>): Promise<Payment>;
  removeLastPayment(eveningId: ID, personId: ID): Promise<void>;

  // turnaj
  startTournament(input: StartInput): Promise<Tournament>;
  /** Přidá existující osobu do turnaje, pokud to jeho fáze dovoluje. */
  addTournamentPlayer(tournamentId: ID, personId: ID): Promise<void>;
  saveResult(matchId: ID, sets: SetScore[]): Promise<void>;
  clearResult(matchId: ID): Promise<void>;
  deleteTournament(eveningId: ID): Promise<void>;
  /** Skupiny + pavouk: po dohrání skupin založí pavouka z konečného pořadí skupin. */
  startKnockout(tournamentId: ID, finalOrder: ID[][]): Promise<void>;
  /** Skupiny + pavouk: zruší pavouka, jen pokud v něm není žádný výsledek. */
  cancelKnockout(tournamentId: ID): Promise<void>;

  // záloha
  exportAll(): Promise<BackupV1>;
  importAll(b: BackupV1): Promise<void>;
}

export class DomainError extends Error {}
