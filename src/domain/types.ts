export type ID = string;
/** Celé Kč, bez haléřů. */
export type Kc = number;

export interface Evening {
  id: ID;
  name: string;
  /** YYYY-MM-DD v lokálním čase */
  date: string;
  status: 'open' | 'closed';
  /** "19-2000145399/0800" nebo IBAN, jak zadal uživatel */
  account: string;
  /** "PINCES LHOTA {datum} {jmeno}" */
  messageTemplate: string;
  createdAt: number;
  closedAt?: number;
  beerKegs?: BeerKeg[];
}

export type ProductCategory = 'drink' | 'food' | 'fee';

export interface BeerKeg {
  id: ID;
  group: string;
  capacityMl: number;
  tappedAt: number;
  finishedAt?: number;
}

export interface Product {
  id: ID;
  eveningId: ID;
  name: string;
  price: Kc;
  category: ProductCategory;
  active: boolean;
  sortOrder: number;
  beerGroup?: string;
  beerServingMl?: number;
}

export interface Person {
  id: ID;
  eveningId: ID;
  name: string;
  isPlayer: boolean;
  sortOrder: number;
}

/** 1 řádek = 1 kus */
export interface Tally {
  id: ID;
  eveningId: ID;
  personId: ID;
  productId: ID;
  /** snapshot ceny v okamžiku zápisu */
  unitPrice: Kc;
  createdAt: number;
  beerGroup?: string;
  beerServingMl?: number;
  beerKegId?: ID;
  /** storno (undo), nikdy fyzicky nemazat */
  voidedAt?: number;
}

export interface Payment {
  id: ID;
  eveningId: ID;
  personId: ID;
  amount: Kc;
  method: 'cash' | 'qr';
  paidAt: number;
}

export type TournamentMode = 'round_robin' | 'knockout' | 'groups_knockout';
export type SetScore = [number, number];

export interface Tournament {
  id: ID;
  eveningId: ID;
  mode: TournamentMode;
  /** 2 = na 3 sety, 3 = na 5 setů */
  setsToWin: 2 | 3;
  pointsToWin: 11;
  winBy: 2;
  thirdPlaceMatch: boolean;
  /** v pořadí nasazení (index 0 = nasazený 1) */
  playerIds: ID[];
  status: 'running' | 'finished';
  createdAt: number;
  /** jen groups_knockout: hráči ve skupinách (index 0 = skupina A) */
  groups?: ID[][];
  /** jen groups_knockout: kolik hráčů postupuje z každé skupiny */
  advancePerGroup?: 2 | 4;
  /** jen groups_knockout: konečné pořadí skupin potvrzené při vytvoření pavouka */
  groupFinalOrder?: ID[][];
  /** startovné zvolené při startu turnaje, včetně ceny jako snapshotu */
  startFee?: { productId: ID; unitPrice: Kc };
  /** jen groups_knockout: počet stolů použitých pro rozpis */
  tableCount?: number;
  /** jen groups_knockout: orientační délka zápasu v minutách */
  matchDurationMinutes?: number;
}

export type GroupCount = 2 | 4;

export interface Match {
  id: ID;
  tournamentId: ID;
  round: number;
  slot: number;
  playerA?: ID;
  playerB?: ID;
  seedA?: number;
  seedB?: number;
  sets: SetScore[];
  winnerId?: ID;
  isBye: boolean;
  isThirdPlace: boolean;
  nextMatchId?: ID;
  nextSlot?: 'A' | 'B';
  loserNextMatchId?: ID;
  loserNextSlot?: 'A' | 'B';
  /** jen groups_knockout: fáze zápasu */
  stage?: 'group' | 'knockout';
  /** jen zápasy skupiny: index skupiny (0 = A) */
  group?: number;
  /** jen groups_knockout: přiřazený stůl */
  tableNumber?: number;
  /** jen groups_knockout: pořadí časového bloku, od 1 */
  scheduleSlot?: number;
}

export interface StartInput {
  eveningId: ID;
  mode: TournamentMode;
  setsToWin: 2 | 3;
  thirdPlaceMatch: boolean;
  /** už v pořadí nasazení */
  playerIds: ID[];
  chargeFee: boolean;
  /** jen groups_knockout */
  groupCount?: GroupCount;
  advancePerGroup?: 2 | 4;
  /** jen groups_knockout */
  tableCount?: number;
  /** jen groups_knockout */
  matchDurationMinutes?: number;
}

export interface BackupV1 {
  format: 'pinces-lhota';
  version: 1;
  exportedAt: number;
  evenings: Evening[];
  products: Product[];
  people: Person[];
  tallies: Tally[];
  payments: Payment[];
  tournaments: Tournament[];
  matches: Match[];
}
