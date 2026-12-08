import { evalSets } from '../domain/tournament/sets';
import {
  applyMatchResult,
  buildKnockout,
  buildKnockoutFromPairs,
  clearMatchResult,
  isKnockoutFinished,
} from '../domain/tournament/knockout';
import {
  crossoverPairs,
  isGroupStageFinished,
  isValidGroupConfig,
  knockoutMatches,
  resultLockReason,
} from '../domain/tournament/groups';
import { isRoundRobinFinished } from '../domain/tournament/schedule';
import { createTournament } from '../domain/tournament/build';
import {
  DEFAULT_MATCH_DURATION_MINUTES,
  DEFAULT_TABLE_COUNT,
  MAX_MATCH_DURATION_MINUTES,
  MAX_TABLE_COUNT,
  scheduleKnockoutMatches,
} from '../domain/tournament/tableSchedule';
import { todayLocal } from '../domain/dates';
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
import { PincesDb } from './db';
import { DEFAULT_EVENING_NAME, DEFAULT_PRODUCTS, DEFAULT_TEMPLATE } from './defaults';
import { DomainError, type NewPerson, type NewProduct, type Repository } from './repository';
import { validateBackup } from './backup';
import { createId } from '../domain/id';

const uid = createId;

const bySort = <T extends { sortOrder: number }>(a: T, b: T) => a.sortOrder - b.sortOrder;

export class DexieRepository implements Repository {
  private lastTs = 0;
  constructor(readonly db: PincesDb) {}

  /** Monotónní čas, aby „poslední čárka“ byla jednoznačná i při rychlém ťukání. */
  private now(): number {
    const t = Date.now();
    this.lastTs = t > this.lastTs ? t : this.lastTs + 1;
    return this.lastTs;
  }

  // ---------- čtení ----------
  async listEvenings() {
    const all = await this.db.evenings.toArray();
    return all.sort((a, b) => b.date.localeCompare(a.date) || b.createdAt - a.createdAt);
  }
  getEvening(id: ID) {
    return this.db.evenings.get(id);
  }
  async listProducts(eveningId: ID) {
    return (await this.db.products.where({ eveningId }).toArray()).sort(bySort);
  }
  async listPeople(eveningId: ID) {
    return (await this.db.people.where({ eveningId }).toArray()).sort(bySort);
  }
  async listTallies(eveningId: ID) {
    return (await this.db.tallies.where({ eveningId }).toArray()).sort((a, b) => a.createdAt - b.createdAt);
  }
  async listPayments(eveningId: ID) {
    return (await this.db.payments.where({ eveningId }).toArray()).sort((a, b) => a.paidAt - b.paidAt);
  }
  getTournament(eveningId: ID) {
    return this.db.tournaments.where({ eveningId }).first();
  }
  listMatches(tournamentId: ID) {
    return this.db.matches.where({ tournamentId }).toArray();
  }
  async listKnownNames(exceptEveningId: ID) {
    const all = await this.db.people.toArray();
    const counts = new Map<string, number>();
    for (const p of all) if (p.eveningId !== exceptEveningId) counts.set(p.name, (counts.get(p.name) ?? 0) + 1);
    return [...counts.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'cs')).map(([n]) => n);
  }

  // ---------- večery ----------
  async createEvening(fromEveningId?: ID): Promise<Evening> {
    const db = this.db;
    return db.transaction('rw', [db.evenings, db.products, db.people], async () => {
      const src = fromEveningId ? await db.evenings.get(fromEveningId) : undefined;
      const evening: Evening = {
        id: uid(),
        name: src?.name ?? DEFAULT_EVENING_NAME,
        date: todayLocal(),
        status: 'open',
        account: src?.account ?? '',
        messageTemplate: src?.messageTemplate ?? DEFAULT_TEMPLATE,
        createdAt: Date.now(),
      };
      await db.evenings.add(evening);
      if (src) {
        const products = (await db.products.where({ eveningId: src.id }).toArray()).sort(bySort);
        await db.products.bulkAdd(products.map((p, i) => ({ ...p, id: uid(), eveningId: evening.id, sortOrder: i })));
        const people = (await db.people.where({ eveningId: src.id }).toArray()).sort(bySort);
        await db.people.bulkAdd(people.map((p, i) => ({ ...p, id: uid(), eveningId: evening.id, sortOrder: i })));
      } else {
        await db.products.bulkAdd(
          DEFAULT_PRODUCTS.map((p, i) => ({ ...p, id: uid(), eveningId: evening.id, sortOrder: i })),
        );
      }
      return evening;
    });
  }

  async deleteEvening(id: ID) {
    const db = this.db;
    await db.transaction('rw', db.allTables, async () => {
      if (!(await db.evenings.get(id))) throw new DomainError('Večer neexistuje.');
      const tournaments = await db.tournaments.where({ eveningId: id }).toArray();
      const tournamentIds = tournaments.map((t) => t.id);
      if (tournamentIds.length > 0) await db.matches.where('tournamentId').anyOf(tournamentIds).delete();
      await Promise.all([
        db.products.where({ eveningId: id }).delete(),
        db.people.where({ eveningId: id }).delete(),
        db.tallies.where({ eveningId: id }).delete(),
        db.payments.where({ eveningId: id }).delete(),
        db.tournaments.where({ eveningId: id }).delete(),
      ]);
      await db.evenings.delete(id);
    });
  }

  async updateEvening(id: ID, patch: Partial<Omit<Evening, 'id'>>) {
    await this.db.evenings.update(id, patch);
  }
  async closeEvening(id: ID) {
    await this.db.evenings.update(id, { status: 'closed', closedAt: Date.now() });
  }
  async reopenEvening(id: ID) {
    const db = this.db;
    await db.transaction('rw', db.evenings, async () => {
      await db.evenings.update(id, { status: 'open' });
      await db.evenings.where('id').equals(id).modify((e) => delete e.closedAt);
    });
  }

  async startKeg(eveningId: ID, group: string, capacityMl: number): Promise<BeerKeg> {
    const normalizedGroup = group.trim();
    if (!normalizedGroup) throw new DomainError('Vyberte druh piva.');
    if (!Number.isInteger(capacityMl) || capacityMl < 1000 || capacityMl > 200000) {
      throw new DomainError('Objem sudu musí být celé číslo od 1 do 200 litrů.');
    }

    const db = this.db;
    return db.transaction('rw', [db.evenings, db.products], async () => {
      await this.assertOpen(eveningId);
      const groupExists = await db.products
        .where({ eveningId })
        .filter((p) => p.active && p.beerGroup === normalizedGroup)
        .count();
      if (groupExists === 0) throw new DomainError('Pro tento druh piva není v inventáři žádná aktivní položka.');

      const evening = await db.evenings.get(eveningId);
      if (!evening) throw new DomainError('Večer neexistuje.');
      const tappedAt = this.now();
      const keg: BeerKeg = { id: uid(), group: normalizedGroup, capacityMl, tappedAt };
      const beerKegs = (evening.beerKegs ?? []).map((item) =>
        item.group === normalizedGroup && item.finishedAt === undefined ? { ...item, finishedAt: tappedAt } : item,
      );
      await db.evenings.update(eveningId, { beerKegs: [...beerKegs, keg] });
      return keg;
    });
  }

  private async assertOpen(eveningId: ID) {
    const e = await this.db.evenings.get(eveningId);
    if (!e) throw new DomainError('Večer neexistuje.');
    if (e.status === 'closed') throw new DomainError('Večer je uzavřený.');
  }

  // ---------- inventář ----------
  async addProduct(eveningId: ID, p: NewProduct): Promise<Product> {
    const db = this.db;
    return db.transaction('rw', db.products, async () => {
      const count = await db.products.where({ eveningId }).count();
      const product: Product = { ...p, id: uid(), eveningId, sortOrder: count };
      await db.products.add(product);
      return product;
    });
  }
  async updateProduct(id: ID, patch: Partial<NewProduct>) {
    if (patch.price !== undefined && (!Number.isInteger(patch.price) || patch.price < 0)) {
      throw new DomainError('Cena musí být celé nezáporné číslo.');
    }
    if (patch.beerGroup !== undefined) patch = { ...patch, beerGroup: patch.beerGroup.trim() || undefined };
    if (
      patch.beerServingMl !== undefined &&
      (!Number.isInteger(patch.beerServingMl) || patch.beerServingMl < 1 || patch.beerServingMl > 2000)
    ) {
      throw new DomainError('Objem piva musí být celé číslo od 1 do 2 000 ml.');
    }
    await this.db.products.update(id, patch);
  }
  async reorderProducts(eveningId: ID, orderedIds: ID[]) {
    const db = this.db;
    await db.transaction('rw', db.products, async () => {
      for (let i = 0; i < orderedIds.length; i++) {
        await db.products.where({ id: orderedIds[i], eveningId }).modify({ sortOrder: i });
      }
    });
  }
  async isProductUsed(id: ID) {
    return (await this.db.tallies.filter((t) => t.productId === id).count()) > 0;
  }
  async removeProduct(id: ID) {
    const db = this.db;
    await db.transaction('rw', [db.products, db.tallies], async () => {
      if (await this.isProductUsed(id)) throw new DomainError('Položka už má čárky, jde jen vypnout.');
      await db.products.delete(id);
    });
  }

  // ---------- lidé ----------
  async addPerson(eveningId: ID, p: NewPerson): Promise<Person> {
    const name = p.name.trim();
    if (!name) throw new DomainError('Zadejte jméno.');
    const db = this.db;
    return db.transaction('rw', db.people, async () => {
      const count = await db.people.where({ eveningId }).count();
      const person: Person = { ...p, name, id: uid(), eveningId, sortOrder: count };
      await db.people.add(person);
      return person;
    });
  }
  async updatePerson(id: ID, patch: Partial<NewPerson>) {
    if (patch.name !== undefined) {
      patch = { ...patch, name: patch.name.trim() };
      if (!patch.name) throw new DomainError('Jméno nesmí být prázdné.');
    }
    await this.db.people.update(id, patch);
  }
  async reorderPeople(eveningId: ID, orderedIds: ID[]) {
    const db = this.db;
    await db.transaction('rw', db.people, async () => {
      for (let i = 0; i < orderedIds.length; i++) {
        await db.people.where({ id: orderedIds[i], eveningId }).modify({ sortOrder: i });
      }
    });
  }
  async isPersonUsed(id: ID) {
    const db = this.db;
    if ((await db.tallies.where({ personId: id }).count()) > 0) return true;
    if ((await db.payments.where({ personId: id }).count()) > 0) return true;
    const person = await db.people.get(id);
    if (!person) return false;
    const t = await db.tournaments.where({ eveningId: person.eveningId }).first();
    return !!t?.playerIds.includes(id);
  }
  async removePerson(id: ID) {
    const db = this.db;
    await db.transaction('rw', [db.people, db.tallies, db.payments, db.tournaments], async () => {
      if (await this.isPersonUsed(id)) throw new DomainError('Osoba už má útratu, platbu nebo hraje turnaj.');
      await db.people.delete(id);
    });
  }

  // ---------- pokladna ----------
  async addTally(eveningId: ID, personId: ID, productId: ID): Promise<Tally> {
    const db = this.db;
    return db.transaction('rw', [db.evenings, db.products, db.tallies], async () => {
      await this.assertOpen(eveningId);
      const product = await db.products.get(productId);
      if (!product) throw new DomainError('Položka neexistuje.');
      const evening = await db.evenings.get(eveningId);
      if (!evening) throw new DomainError('Večer neexistuje.');
      const beerGroup = product.beerGroup?.trim() || '';
      const activeKeg = beerGroup
        ? evening.beerKegs?.find((keg) => keg.group === beerGroup && keg.finishedAt === undefined)
        : undefined;
      const tally: Tally = {
        id: uid(),
        eveningId,
        personId,
        productId,
        unitPrice: product.price,
        createdAt: this.now(),
        beerGroup,
        beerServingMl: beerGroup ? product.beerServingMl : undefined,
        beerKegId: activeKeg?.id,
      };
      await db.tallies.add(tally);
      return tally;
    });
  }

  async voidLastTally(eveningId: ID, personId: ID): Promise<Tally | null> {
    const db = this.db;
    return db.transaction('rw', [db.evenings, db.tallies], async () => {
      await this.assertOpen(eveningId);
      const list = await db.tallies.where({ eveningId, personId }).filter((t) => t.voidedAt === undefined).toArray();
      if (list.length === 0) return null;
      const last = list.reduce((a, b) => (b.createdAt > a.createdAt ? b : a));
      const voidedAt = this.now();
      await db.tallies.update(last.id, { voidedAt });
      return { ...last, voidedAt };
    });
  }

  async addPayment(p: Omit<Payment, 'id' | 'paidAt'>): Promise<Payment> {
    if (!Number.isInteger(p.amount) || p.amount <= 0) throw new DomainError('Částka musí být kladné celé číslo.');
    const db = this.db;
    return db.transaction('rw', [db.evenings, db.payments], async () => {
      await this.assertOpen(p.eveningId);
      const payment: Payment = { ...p, id: uid(), paidAt: this.now() };
      await db.payments.add(payment);
      return payment;
    });
  }

  async removeLastPayment(eveningId: ID, personId: ID) {
    const db = this.db;
    await db.transaction('rw', [db.evenings, db.payments], async () => {
      await this.assertOpen(eveningId);
      const list = await db.payments.where({ personId }).filter((p) => p.eveningId === eveningId).toArray();
      if (list.length === 0) return;
      const last = list.reduce((a, b) => (b.paidAt > a.paidAt ? b : a));
      await db.payments.delete(last.id);
    });
  }

  // ---------- turnaj ----------
  async startTournament(input: StartInput): Promise<Tournament> {
    if (input.playerIds.length < 2) throw new DomainError('Turnaj potřebuje aspoň 2 hráče.');
    const db = this.db;
    return db.transaction('rw', [db.evenings, db.tournaments, db.matches, db.products, db.tallies], async () => {
      await this.assertOpen(input.eveningId);
      const existing = await db.tournaments.where({ eveningId: input.eveningId }).first();
      if (existing) throw new DomainError('Tento večer už turnaj má.');
      if (
        input.mode === 'groups_knockout' &&
        !isValidGroupConfig(input.playerIds.length, {
          groupCount: input.groupCount ?? 2,
          advancePerGroup: input.advancePerGroup ?? 2,
        })
      ) {
        throw new DomainError('Pro zvolený počet skupin a postupujících je hráčů málo.');
      }
      if (input.mode === 'groups_knockout') {
        const tableCount = input.tableCount ?? DEFAULT_TABLE_COUNT;
        const matchDurationMinutes = input.matchDurationMinutes ?? DEFAULT_MATCH_DURATION_MINUTES;
        if (!Number.isInteger(tableCount) || tableCount < 1 || tableCount > MAX_TABLE_COUNT) {
          throw new DomainError(`Počet stolů musí být celé číslo od 1 do ${MAX_TABLE_COUNT}.`);
        }
        if (
          !Number.isInteger(matchDurationMinutes) ||
          matchDurationMinutes < 1 ||
          matchDurationMinutes > MAX_MATCH_DURATION_MINUTES
        ) {
          throw new DomainError(`Délka zápasu musí být celé číslo od 1 do ${MAX_MATCH_DURATION_MINUTES} minut.`);
        }
      }
      const { tournament, matches } = createTournament(input, Date.now());
      const fee = input.chargeFee
        ? (await db.products.where({ eveningId: input.eveningId }).toArray())
            .filter((p) => p.category === 'fee' && p.active)
            .sort(bySort)[0]
        : undefined;
      if (fee) tournament.startFee = { productId: fee.id, unitPrice: fee.price };
      await db.tournaments.add(tournament);
      await db.matches.bulkAdd(matches);

      if (fee) {
        const tallies = await db.tallies.where({ eveningId: input.eveningId }).toArray();
        for (const pid of input.playerIds) {
          const has = tallies.some((t) => t.personId === pid && t.productId === fee.id && t.voidedAt === undefined);
          if (!has) {
            await db.tallies.add({
              id: uid(),
              eveningId: input.eveningId,
              personId: pid,
              productId: fee.id,
              unitPrice: fee.price,
              createdAt: this.now(),
            });
          }
        }
      }
      return tournament;
    });
  }

  async addTournamentPlayer(tournamentId: ID, personId: ID) {
    const db = this.db;
    await db.transaction(
      'rw',
      [db.evenings, db.people, db.tournaments, db.matches, db.products, db.tallies],
      async () => {
        const tournament = await db.tournaments.get(tournamentId);
        if (!tournament) throw new DomainError('Turnaj neexistuje.');
        await this.assertOpen(tournament.eveningId);
        const person = await db.people.get(personId);
        if (!person || person.eveningId !== tournament.eveningId) {
          throw new DomainError('Hráč nepatří do tohoto večera.');
        }
        if (tournament.playerIds.includes(personId)) throw new DomainError('Tento hráč už v turnaji je.');

        const matches = await db.matches.where({ tournamentId }).toArray();
        const playerIds = [...tournament.playerIds, personId];
        let updatedTournament: Tournament;
        let newMatches: Match[];

        if (tournament.mode === 'round_robin') {
          if (isRoundRobinFinished(matches)) throw new DomainError('Tabulka už je dohraná.');
          const firstRound = Math.max(0, ...matches.map((m) => m.round)) + 1;
          newMatches = tournament.playerIds.map<Match>((opponentId, index) => ({
            id: uid(),
            tournamentId,
            round: firstRound + index,
            slot: 0,
            playerA: personId,
            playerB: opponentId,
            sets: [],
            isBye: false,
            isThirdPlace: false,
          }));
          updatedTournament = { ...tournament, playerIds, status: 'running' };
        } else if (tournament.mode === 'knockout') {
          if (matches.some((m) => !m.isBye && m.winnerId)) {
            throw new DomainError('Do pavouka lze přidat hráče jen před prvním výsledkem.');
          }
          newMatches = buildKnockout(tournamentId, playerIds, tournament.thirdPlaceMatch);
          await db.matches.where({ tournamentId }).delete();
          updatedTournament = { ...tournament, playerIds, status: 'running' };
        } else {
          if (!tournament.groups || !tournament.advancePerGroup) {
            throw new DomainError('Turnaj nemá správně nastavené skupiny.');
          }
          if (knockoutMatches(matches).length > 0 || isGroupStageFinished(matches)) {
            throw new DomainError('Hráče lze přidat jen do rozehraných skupin.');
          }

          const groupIndex = tournament.groups.reduce(
            (smallest, group, index, groups) => (group.length < groups[smallest].length ? index : smallest),
            0,
          );
          const groupIds = tournament.groups[groupIndex];
          const groupMatches = matches.filter((m) => m.stage === 'group' && m.group === groupIndex);
          const firstRound = Math.max(0, ...groupMatches.map((m) => m.round)) + 1;
          const firstSlot = Math.max(0, ...matches.map((m) => m.scheduleSlot ?? 0)) + 1;
          const tableNumber = (groupIndex % (tournament.tableCount ?? DEFAULT_TABLE_COUNT)) + 1;
          newMatches = groupIds.map<Match>((opponentId, index) => ({
            id: uid(),
            tournamentId,
            round: firstRound + index,
            slot: index,
            playerA: personId,
            playerB: opponentId,
            sets: [],
            isBye: false,
            isThirdPlace: false,
            stage: 'group',
            group: groupIndex,
            tableNumber,
            scheduleSlot: firstSlot + index,
          }));
          const groups = tournament.groups.map((group, index) =>
            index === groupIndex ? [...group, personId] : [...group],
          );
          updatedTournament = { ...tournament, playerIds, groups, status: 'running' };
        }

        if (!person.isPlayer) await db.people.update(personId, { isPlayer: true });
        await db.tournaments.put(updatedTournament);
        await db.matches.bulkAdd(newMatches);

        const startFee = tournament.startFee;
        if (startFee) {
          const feeProduct = await db.products.get(startFee.productId);
          if (!feeProduct) throw new DomainError('Položka startovného už neexistuje.');
          const priorTallies = await db.tallies.where({ eveningId: tournament.eveningId, personId }).toArray();
          const hasFee = priorTallies.some((tally) => tally.productId === startFee.productId && tally.voidedAt === undefined);
          if (!hasFee) {
            await db.tallies.add({
              id: uid(),
              eveningId: tournament.eveningId,
              personId,
              productId: startFee.productId,
              unitPrice: startFee.unitPrice,
              createdAt: this.now(),
            });
          }
        }
      },
    );
  }

  private async withMatches(matchId: ID, fn: (t: Tournament, ms: Match[]) => Match[]) {
    const db = this.db;
    await db.transaction('rw', [db.evenings, db.tournaments, db.matches], async () => {
      const match = await db.matches.get(matchId);
      if (!match) throw new DomainError('Zápas neexistuje.');
      const t = await db.tournaments.get(match.tournamentId);
      if (!t) throw new DomainError('Turnaj neexistuje.');
      await this.assertOpen(t.eveningId);
      const ms = await db.matches.where({ tournamentId: t.id }).toArray();
      const next = fn(t, ms);
      await db.matches.bulkPut(next);
      const finished = isTournamentFinished(t, next);
      await db.tournaments.update(t.id, { status: finished ? 'finished' : 'running' });
    });
  }

  async saveResult(matchId: ID, sets: SetScore[]) {
    await this.withMatches(matchId, (t, ms) => {
      const m = ms.find((x) => x.id === matchId)!;
      if (m.isBye || !m.playerA || !m.playerB) throw new DomainError('Zápas nemá oba hráče.');
      const played = sets.filter(([a, b]) => a !== 0 || b !== 0);
      const ev = evalSets(played, t);
      if (!ev.canSave) throw new DomainError(ev.error ?? 'Zápas není rozhodnutý.');
      const lock = resultLockReason(t, ms, m);
      if (lock) throw new DomainError(lock);
      if (isBracketMatch(t, m)) {
        return mergeMatches(ms, applyMatchResult(bracketOf(t, ms), matchId, played, ev.winner!));
      }
      return ms.map((x) =>
        x.id === matchId ? { ...x, sets: played, winnerId: ev.winner === 'A' ? x.playerA : x.playerB } : x,
      );
    });
  }

  async clearResult(matchId: ID) {
    await this.withMatches(matchId, (t, ms) => {
      const m = ms.find((x) => x.id === matchId)!;
      const lock = resultLockReason(t, ms, m);
      if (lock) throw new DomainError(lock);
      if (isBracketMatch(t, m)) return mergeMatches(ms, clearMatchResult(bracketOf(t, ms), matchId));
      return ms.map((x) => (x.id === matchId ? { ...x, sets: [], winnerId: undefined } : x));
    });
  }

  async startKnockout(tournamentId: ID, finalOrder: ID[][]) {
    const db = this.db;
    await db.transaction('rw', [db.evenings, db.tournaments, db.matches], async () => {
      const t = await db.tournaments.get(tournamentId);
      if (!t || t.mode !== 'groups_knockout' || !t.groups || !t.advancePerGroup) {
        throw new DomainError('Turnaj nemá skupiny.');
      }
      await this.assertOpen(t.eveningId);
      const ms = await db.matches.where({ tournamentId }).toArray();
      if (knockoutMatches(ms).length > 0) throw new DomainError('Pavouk už existuje.');
      if (!isGroupStageFinished(ms)) throw new DomainError('Skupiny ještě nejsou dohrané.');
      const same = (a: ID[], b: ID[]) => a.length === b.length && [...a].sort().join() === [...b].sort().join();
      if (finalOrder.length !== t.groups.length || !t.groups.every((g, i) => same(g, finalOrder[i]))) {
        throw new DomainError('Pořadí skupin neodpovídá hráčům ve skupinách.');
      }
      const config = { groupCount: t.groups.length as 2 | 4, advancePerGroup: t.advancePerGroup };
      const unassignedKo = buildKnockoutFromPairs(t.id, crossoverPairs(finalOrder, config), t.thirdPlaceMatch);
      const tableCount = t.tableCount ?? DEFAULT_TABLE_COUNT;
      const firstSlot = Math.max(0, ...ms.filter((m) => m.stage === 'group').map((m) => m.scheduleSlot ?? 0)) + 1;
      const ko = scheduleKnockoutMatches(unassignedKo, tableCount, firstSlot);
      await db.matches.bulkAdd(ko);
      await db.tournaments.update(t.id, { groupFinalOrder: finalOrder.map((g) => [...g]), status: 'running' });
    });
  }

  async cancelKnockout(tournamentId: ID) {
    const db = this.db;
    await db.transaction('rw', [db.evenings, db.tournaments, db.matches], async () => {
      const t = await db.tournaments.get(tournamentId);
      if (!t) throw new DomainError('Turnaj neexistuje.');
      await this.assertOpen(t.eveningId);
      const ko = knockoutMatches(await db.matches.where({ tournamentId }).toArray());
      if (ko.some((m) => !m.isBye && m.winnerId)) {
        throw new DomainError('Pavouk už má výsledky, nejdřív je smažte.');
      }
      await db.matches.bulkDelete(ko.map((m) => m.id));
      await db.tournaments.update(t.id, { groupFinalOrder: undefined, status: 'running' });
    });
  }

  async deleteTournament(eveningId: ID) {
    const db = this.db;
    await db.transaction('rw', [db.evenings, db.tournaments, db.matches], async () => {
      await this.assertOpen(eveningId);
      const ts = await db.tournaments.where({ eveningId }).toArray();
      for (const t of ts) {
        await db.matches.where({ tournamentId: t.id }).delete();
        await db.tournaments.delete(t.id);
      }
    });
  }

  // ---------- záloha ----------
  async exportAll(): Promise<BackupV1> {
    const db = this.db;
    return db.transaction('r', db.allTables, async () => ({
      format: 'pinces-lhota' as const,
      version: 1 as const,
      exportedAt: Date.now(),
      evenings: await db.evenings.toArray(),
      products: await db.products.toArray(),
      people: await db.people.toArray(),
      tallies: await db.tallies.toArray(),
      payments: await db.payments.toArray(),
      tournaments: await db.tournaments.toArray(),
      matches: await db.matches.toArray(),
    }));
  }

  async importAll(b: BackupV1) {
    const check = validateBackup(b);
    if (!check.ok) throw new DomainError(check.error);
    const db = this.db;
    await db.transaction('rw', db.allTables, async () => {
      await Promise.all(db.allTables.map((t) => t.clear()));
      await db.evenings.bulkAdd(b.evenings);
      await db.products.bulkAdd(b.products);
      await db.people.bulkAdd(b.people);
      await db.tallies.bulkAdd(b.tallies);
      await db.payments.bulkAdd(b.payments);
      await db.tournaments.bulkAdd(b.tournaments);
      await db.matches.bulkAdd(b.matches);
    });
  }
}

/** Zápas se vyhodnocuje jako pavouk (postup vítěze). */
function isBracketMatch(t: Tournament, m: Match): boolean {
  return t.mode === 'knockout' || (t.mode === 'groups_knockout' && m.stage === 'knockout');
}

function bracketOf(t: Tournament, ms: Match[]): Match[] {
  return t.mode === 'groups_knockout' ? knockoutMatches(ms) : ms;
}

function mergeMatches(all: Match[], changed: Match[]): Match[] {
  const map = new Map(changed.map((m) => [m.id, m]));
  return all.map((m) => map.get(m.id) ?? m);
}

function isTournamentFinished(t: Tournament, ms: Match[]): boolean {
  if (t.mode === 'round_robin') return isRoundRobinFinished(ms);
  if (t.mode === 'knockout') return isKnockoutFinished(ms);
  const ko = knockoutMatches(ms);
  return ko.length > 0 && isKnockoutFinished(ko);
}
