import type { ID, Match } from '../types';

export function bracketSize(n: number): number {
  if (n <= 1) return 1;
  return 2 ** Math.ceil(Math.log2(n));
}

export function roundCount(n: number): number {
  return Math.log2(bracketSize(n));
}

/** Pořadí nasazení do pozic. Pro 8: [1,8,4,5,2,7,3,6]. */
export function seedPositions(size: number): number[] {
  let order = [1, 2];
  if (size < 2) return [1];
  while (order.length < size) {
    const len = order.length;
    order = order.flatMap((s) => [s, 2 * len + 1 - s]);
  }
  return order;
}

/** Počet skutečných zápasů (bez volných losů), včetně o 3. místo. */
export function knockoutMatchCount(n: number, thirdPlace: boolean): number {
  if (n < 2) return 0;
  return n - 1 + (thirdPlace && n >= 4 ? 1 : 0);
}

export function roundName(round: number, rounds: number, isThirdPlace = false): string {
  if (isThirdPlace) return 'O 3. místo';
  const fromEnd = rounds - round;
  if (fromEnd === 0) return 'Finále';
  if (fromEnd === 1) return 'Semifinále';
  if (fromEnd === 2) return 'Čtvrtfinále';
  return `${round}. kolo`;
}

export interface FirstRoundSlot {
  playerA?: ID;
  playerB?: ID;
  seedA?: number;
  seedB?: number;
}

/**
 * Vytvoří zápasy pavouka. `playerIds` jsou v pořadí nasazení.
 * Volné losy jsou rovnou vyhodnocené a vítěz postoupil.
 */
export function buildKnockout(
  tournamentId: ID,
  playerIds: ID[],
  thirdPlace: boolean,
  newId: () => ID = () => crypto.randomUUID(),
): Match[] {
  const n = playerIds.length;
  if (n < 2) return [];
  const size = bracketSize(n);
  const positions = seedPositions(size);
  const slots: FirstRoundSlot[] = Array.from({ length: size / 2 }, (_, i) => {
    const seedA = positions[i * 2];
    const seedB = positions[i * 2 + 1];
    return {
      seedA,
      seedB,
      playerA: seedA <= n ? playerIds[seedA - 1] : undefined,
      playerB: seedB <= n ? playerIds[seedB - 1] : undefined,
    };
  });
  return buildBracket(tournamentId, slots, thirdPlace && n >= 4, newId);
}

/** Pavouk z pevně daných dvojic 1. kola (např. křížení po skupinách). Počet dvojic musí být mocnina 2. */
export function buildKnockoutFromPairs(
  tournamentId: ID,
  pairs: Array<[ID, ID]>,
  thirdPlace: boolean,
  newId: () => ID = () => crypto.randomUUID(),
): Match[] {
  const slots = pairs.map(([playerA, playerB]) => ({ playerA, playerB }));
  return buildBracket(tournamentId, slots, thirdPlace, newId).map((m) => ({ ...m, stage: 'knockout' as const }));
}

/** Jádro: zápasy všech kol, napojení, o 3. místo a vyhodnocení volných losů. */
export function buildBracket(
  tournamentId: ID,
  firstRound: FirstRoundSlot[],
  thirdPlace: boolean,
  newId: () => ID = () => crypto.randomUUID(),
): Match[] {
  const size = firstRound.length * 2;
  if (size < 2 || (size & (size - 1)) !== 0) throw new Error('Počet dvojic v 1. kole musí být mocnina 2.');
  const rounds = Math.log2(size);
  const byRound: Match[][] = [];

  for (let r = 1; r <= rounds; r++) {
    const count = size / 2 ** r;
    byRound.push(
      Array.from({ length: count }, (_, slot) => ({
        id: newId(),
        tournamentId,
        round: r,
        slot,
        sets: [],
        isBye: false,
        isThirdPlace: false,
      })),
    );
  }

  // napojení na navazující zápasy
  for (let r = 0; r < rounds - 1; r++) {
    for (const m of byRound[r]) {
      const next = byRound[r + 1][Math.floor(m.slot / 2)];
      m.nextMatchId = next.id;
      m.nextSlot = m.slot % 2 === 0 ? 'A' : 'B';
    }
  }

  let third: Match | undefined;
  if (thirdPlace && rounds >= 2) {
    third = {
      id: newId(),
      tournamentId,
      round: rounds,
      slot: 1,
      sets: [],
      isBye: false,
      isThirdPlace: true,
    };
    for (const semi of byRound[rounds - 2]) {
      semi.loserNextMatchId = third.id;
      semi.loserNextSlot = semi.slot % 2 === 0 ? 'A' : 'B';
    }
  }

  // obsazení 1. kola
  for (const m of byRound[0]) {
    const s = firstRound[m.slot];
    if (s.seedA !== undefined) m.seedA = s.seedA;
    if (s.seedB !== undefined) m.seedB = s.seedB;
    if (s.playerA) m.playerA = s.playerA;
    if (s.playerB) m.playerB = s.playerB;
    if (!m.playerA || !m.playerB) m.isBye = true;
  }

  const all = [...byRound.flat(), ...(third ? [third] : [])];
  const map = new Map(all.map((m) => [m.id, m]));

  // volné losy: vítěz rovnou postupuje
  for (const m of byRound[0]) {
    if (!m.isBye) continue;
    const w = m.playerA ?? m.playerB;
    if (!w) continue;
    m.winnerId = w;
    placeInto(map, m.nextMatchId, m.nextSlot, w);
  }
  return all;
}

function placeInto(map: Map<ID, Match>, matchId: ID | undefined, slot: 'A' | 'B' | undefined, player: ID | undefined) {
  if (!matchId || !slot) return;
  const m = map.get(matchId);
  if (!m) return;
  if (slot === 'A') m.playerA = player;
  else m.playerB = player;
}

function loserOf(m: Match): ID | undefined {
  if (!m.winnerId || m.isBye) return undefined;
  return m.winnerId === m.playerA ? m.playerB : m.playerA;
}

function hasResult(m: Match | undefined): boolean {
  return !!m && !m.isBye && m.winnerId !== undefined;
}

/**
 * Oprava výsledku je povolena, dokud vítěz ani poražený (do zápasu o 3. místo)
 * neodehrál navazující zápas.
 */
export function canEditResult(matches: Match[], matchId: ID): boolean {
  const map = new Map(matches.map((m) => [m.id, m]));
  const m = map.get(matchId);
  if (!m || m.isBye) return false;
  if (hasResult(map.get(m.nextMatchId ?? ''))) return false;
  if (hasResult(map.get(m.loserNextMatchId ?? ''))) return false;
  return true;
}

/** Vrátí kopii zápasů po smazání výsledku, včetně vyprázdnění navazujících pozic. */
export function clearMatchResult(matches: Match[], matchId: ID): Match[] {
  const copy = matches.map((m) => ({ ...m, sets: [...m.sets] }));
  const map = new Map(copy.map((m) => [m.id, m]));
  const m = map.get(matchId);
  if (!m || m.isBye) return copy;
  m.sets = [];
  m.winnerId = undefined;
  placeInto(map, m.nextMatchId, m.nextSlot, undefined);
  placeInto(map, m.loserNextMatchId, m.loserNextSlot, undefined);
  return copy;
}

/** Vrátí kopii zápasů se zapsaným výsledkem a postupem vítěze (a poraženého do o 3. místo). */
export function applyMatchResult(
  matches: Match[],
  matchId: ID,
  sets: Array<[number, number]>,
  winnerSide: 'A' | 'B',
): Match[] {
  const copy = clearMatchResult(matches, matchId);
  const map = new Map(copy.map((m) => [m.id, m]));
  const m = map.get(matchId);
  if (!m) return copy;
  const winner = winnerSide === 'A' ? m.playerA : m.playerB;
  if (!winner) throw new Error('Zápas nemá oba hráče.');
  m.sets = sets.map(([a, b]) => [a, b]);
  m.winnerId = winner;
  placeInto(map, m.nextMatchId, m.nextSlot, winner);
  placeInto(map, m.loserNextMatchId, m.loserNextSlot, loserOf(m));
  return copy;
}

export function finalMatch(matches: Match[]): Match | undefined {
  let best: Match | undefined;
  for (const m of matches) if (!m.isThirdPlace && (!best || m.round > best.round)) best = m;
  return best;
}

/** Turnaj skončil: finále má vítěze (a zápas o 3. místo, pokud existuje). */
export function isKnockoutFinished(matches: Match[]): boolean {
  const final = finalMatch(matches);
  if (!final?.winnerId) return false;
  const third = matches.find((m) => m.isThirdPlace);
  return !third || !!third.winnerId;
}

export interface Podium {
  first?: ID;
  second?: ID;
  third?: ID;
}

export function knockoutPodium(matches: Match[]): Podium {
  const final = finalMatch(matches);
  const third = matches.find((m) => m.isThirdPlace);
  return {
    first: final?.winnerId,
    second: final ? loserOf(final) : undefined,
    third: third?.winnerId,
  };
}
