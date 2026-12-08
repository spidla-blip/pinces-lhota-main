import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { PincesDb } from './db';
import { DexieRepository } from './dexieRepo';

let n = 0;
let repo: DexieRepository;
beforeEach(() => {
  repo = new DexieRepository(new PincesDb(`test-${n++}`));
});

async function seed() {
  const e = await repo.createEvening();
  const [pepa, tom] = [
    await repo.addPerson(e.id, { name: 'Pepa', isPlayer: true }),
    await repo.addPerson(e.id, { name: 'Tomáš Říha', isPlayer: true }),
  ];
  const host = await repo.addPerson(e.id, { name: 'Host', isPlayer: false });
  const products = await repo.listProducts(e.id);
  return { e, pepa, tom, host, products };
}

describe('DexieRepository', () => {
  it('data přežijí „reload“ (nová instance nad stejnou DB)', async () => {
    const name = `reload-${n++}`;
    const r1 = new DexieRepository(new PincesDb(name));
    const e = await r1.createEvening();
    const p = await r1.addPerson(e.id, { name: 'Pepa', isPlayer: true });
    const [beer] = await r1.listProducts(e.id);
    await r1.addTally(e.id, p.id, beer.id);
    r1.db.close();
    const r2 = new DexieRepository(new PincesDb(name));
    expect(await r2.listTallies(e.id)).toHaveLength(1);
    expect((await r2.listPeople(e.id))[0].name).toBe('Pepa');
  });

  it('export a import vrátí identický stav', async () => {
    const { e, pepa, tom, products } = await seed();
    await repo.addTally(e.id, pepa.id, products[0].id);
    await repo.addTally(e.id, pepa.id, products[1].id);
    await repo.voidLastTally(e.id, pepa.id);
    await repo.addPayment({ eveningId: e.id, personId: pepa.id, amount: 40, method: 'cash' });
    const t = await repo.startTournament({
      eveningId: e.id, mode: 'knockout', setsToWin: 2, thirdPlaceMatch: false, playerIds: [pepa.id, tom.id], chargeFee: true,
    });
    const [m] = await repo.listMatches(t.id);
    await repo.saveResult(m.id, [[11, 5], [11, 7]]);

    const a = await repo.exportAll();
    const other = new DexieRepository(new PincesDb(`import-${n++}`));
    await other.createEvening(); // existující data se přepíšou
    await other.importAll(JSON.parse(JSON.stringify(a)));
    const b = await other.exportAll();
    const strip = (x: typeof a) => ({ ...x, exportedAt: 0 });
    const sortAll = (x: typeof a) =>
      Object.fromEntries(
        Object.entries(strip(x)).map(([k, v]) => [k, Array.isArray(v) ? [...v].sort((p, q) => p.id.localeCompare(q.id)) : v]),
      );
    expect(sortAll(b)).toEqual(sortAll(a));
  });

  it('změna ceny neovlivní napsané čárky; použitou položku nejde smazat', async () => {
    const { e, pepa, products } = await seed();
    const beer = products[0];
    await repo.addTally(e.id, pepa.id, beer.id);
    await repo.updateProduct(beer.id, { price: 99 });
    const [t] = await repo.listTallies(e.id);
    expect(t.unitPrice).toBe(40);
    await expect(repo.removeProduct(beer.id)).rejects.toThrow(/vypnout/);
    await repo.updateProduct(beer.id, { active: false });
    await repo.removeProduct(products[1].id); // nepoužitou jde smazat
    expect(await repo.listProducts(e.id)).toHaveLength(products.length - 1);
  });

  it('počítá malé i velké pivo a naražení nového sudu oddělí jeho čárky', async () => {
    const { e, pepa, products } = await seed();
    const [large, small] = products;
    await repo.updateProduct(large.id, { beerGroup: 'Pivo 10°', beerServingMl: 500 });
    await repo.updateProduct(small.id, { beerGroup: 'Pivo 10°', beerServingMl: 300 });
    await repo.addTally(e.id, pepa.id, large.id);
    const keg = await repo.startKeg(e.id, 'Pivo 10°', 50000);
    await repo.addTally(e.id, pepa.id, small.id);

    expect(await repo.getEvening(e.id)).toMatchObject({
      beerKegs: [{ id: keg.id, group: 'Pivo 10°', capacityMl: 50000, tappedAt: keg.tappedAt }],
    });
    expect(await repo.listTallies(e.id)).toMatchObject([
      { beerGroup: 'Pivo 10°', beerServingMl: 500, beerKegId: undefined },
      { beerGroup: 'Pivo 10°', beerServingMl: 300, beerKegId: keg.id },
    ]);
  });

  it('nový sud stejného druhu uzavře předchozí a zachová jeho historii', async () => {
    const { e, products } = await seed();
    await repo.updateProduct(products[0].id, { beerGroup: 'Pivo 10°', beerServingMl: 500 });
    const first = await repo.startKeg(e.id, 'Pivo 10°', 30000);
    const second = await repo.startKeg(e.id, 'Pivo 10°', 50000);
    const saved = await repo.getEvening(e.id);

    expect(saved?.beerKegs).toHaveLength(2);
    expect(saved?.beerKegs?.[0]).toMatchObject({ id: first.id, finishedAt: second.tappedAt });
    expect(saved?.beerKegs?.[1]?.id).toBe(second.id);
    expect(saved?.beerKegs?.[1]?.finishedAt).toBeUndefined();
  });

  it('nový večer převezme nastavení, inventář a lidi', async () => {
    const { e } = await seed();
    await repo.updateEvening(e.id, { account: '19-2000145399/0800', name: 'Turnaj' });
    const e2 = await repo.createEvening(e.id);
    expect(e2).toMatchObject({ account: '19-2000145399/0800', name: 'Turnaj', status: 'open' });
    expect((await repo.listPeople(e2.id)).map((p) => p.name)).toEqual(['Pepa', 'Tomáš Říha', 'Host']);
    expect(await repo.listProducts(e2.id)).toHaveLength((await repo.listProducts(e.id)).length);
  });

  it('smaže večer i všechna jeho související data, ostatní večery zůstanou', async () => {
    const { e, pepa, tom, products } = await seed();
    const other = await repo.createEvening();
    await repo.addTally(e.id, pepa.id, products[0].id);
    await repo.addPayment({ eveningId: e.id, personId: pepa.id, amount: 40, method: 'cash' });
    const tournament = await repo.startTournament({
      eveningId: e.id,
      mode: 'knockout',
      setsToWin: 2,
      thirdPlaceMatch: false,
      playerIds: [pepa.id, tom.id],
      chargeFee: false,
    });

    await repo.deleteEvening(e.id);

    expect(await repo.getEvening(e.id)).toBeUndefined();
    expect(await repo.listPeople(e.id)).toEqual([]);
    expect(await repo.listProducts(e.id)).toEqual([]);
    expect(await repo.listTallies(e.id)).toEqual([]);
    expect(await repo.listPayments(e.id)).toEqual([]);
    expect(await repo.getTournament(e.id)).toBeUndefined();
    expect(await repo.listMatches(tournament.id)).toEqual([]);
    expect(await repo.getEvening(other.id)).toMatchObject({ id: other.id });
  });

  it('vrátit poslední storno jen poslední nestornovanou čárku', async () => {
    const { e, pepa, products } = await seed();
    await repo.addTally(e.id, pepa.id, products[0].id);
    await repo.addTally(e.id, pepa.id, products[1].id);
    const v1 = await repo.voidLastTally(e.id, pepa.id);
    expect(v1?.productId).toBe(products[1].id);
    const v2 = await repo.voidLastTally(e.id, pepa.id);
    expect(v2?.productId).toBe(products[0].id);
    expect(await repo.voidLastTally(e.id, pepa.id)).toBeNull();
    expect(await repo.listTallies(e.id)).toHaveLength(2);
  });

  it('uzavřený večer nepřijme čárky ani platby', async () => {
    const { e, pepa, products } = await seed();
    await repo.closeEvening(e.id);
    await expect(repo.addTally(e.id, pepa.id, products[0].id)).rejects.toThrow(/uzavřený/);
    await expect(repo.addPayment({ eveningId: e.id, personId: pepa.id, amount: 10, method: 'qr' })).rejects.toThrow();
    await repo.reopenEvening(e.id);
    await repo.addTally(e.id, pepa.id, products[0].id);
  });

  it('startovné se připíše jen jednou', async () => {
    const { e, pepa, tom } = await seed();
    const input = { eveningId: e.id, mode: 'round_robin' as const, setsToWin: 2 as const, thirdPlaceMatch: false, playerIds: [pepa.id, tom.id], chargeFee: true };
    await repo.startTournament(input);
    await repo.deleteTournament(e.id);
    await repo.startTournament(input);
    expect(await repo.listTallies(e.id)).toHaveLength(2);
  });

  it('pozdní hráč v tabulce dostane zápas proti každému a zachová výsledky', async () => {
    const e = await repo.createEvening();
    const ids: string[] = [];
    for (const name of ['A', 'B', 'C', 'D']) ids.push((await repo.addPerson(e.id, { name, isPlayer: true })).id);
    const tournament = await repo.startTournament({
      eveningId: e.id,
      mode: 'round_robin',
      setsToWin: 2,
      thirdPlaceMatch: false,
      playerIds: ids,
      chargeFee: false,
    });
    const before = await repo.listMatches(tournament.id);
    await repo.saveResult(before[0].id, [[11, 5], [11, 7]]);
    const late = await repo.addPerson(e.id, { name: 'Opozdilec', isPlayer: false });

    await repo.addTournamentPlayer(tournament.id, late.id);

    const after = await repo.listMatches(tournament.id);
    expect(after).toHaveLength(10);
    expect(after.find((match) => match.id === before[0].id)).toMatchObject({ winnerId: before[0].playerA, sets: [[11, 5], [11, 7]] });
    expect(after.filter((match) => match.playerA === late.id || match.playerB === late.id)).toHaveLength(4);
    expect((await repo.listPeople(e.id)).find((person) => person.id === late.id)?.isPlayer).toBe(true);
    expect((await repo.getTournament(e.id))?.playerIds).toContain(late.id);
  });

  it('pozdní hráč ve skupinách zachová výsledky a dostane snapshot startovného', async () => {
    const e = await repo.createEvening();
    const ids: string[] = [];
    for (const name of ['A', 'B', 'C', 'D', 'E', 'F']) ids.push((await repo.addPerson(e.id, { name, isPlayer: true })).id);
    const late = await repo.addPerson(e.id, { name: 'Opozdilec', isPlayer: false });
    const fee = (await repo.listProducts(e.id)).find((product) => product.category === 'fee')!;
    const tournament = await repo.startTournament({
      eveningId: e.id,
      mode: 'groups_knockout',
      setsToWin: 2,
      thirdPlaceMatch: false,
      playerIds: ids,
      chargeFee: true,
      groupCount: 2,
      advancePerGroup: 2,
    });
    const before = await repo.listMatches(tournament.id);
    await repo.saveResult(before[0].id, [[11, 5], [11, 7]]);
    await repo.updateProduct(fee.id, { price: 75 });

    await repo.addTournamentPlayer(tournament.id, late.id);

    const after = await repo.listMatches(tournament.id);
    const newMatches = after.filter((match) => match.playerA === late.id || match.playerB === late.id);
    expect(newMatches).toHaveLength(3);
    expect(newMatches.every((match) => match.stage === 'group' && match.group === 0)).toBe(true);
    expect(after.find((match) => match.id === before[0].id)?.winnerId).toBe(before[0].playerA);
    expect((await repo.listTallies(e.id)).find((tally) => tally.personId === late.id)).toMatchObject({
      productId: fee.id,
      unitPrice: 50,
    });

    for (const match of after.filter((item) => item.stage === 'group' && !item.winnerId)) {
      await repo.saveResult(match.id, [[11, 5], [11, 7]]);
    }
    const tooLate = await repo.addPerson(e.id, { name: 'Ještě později', isPlayer: true });
    await expect(repo.addTournamentPlayer(tournament.id, tooLate.id)).rejects.toThrow(/do rozehraných skupin/);
    expect((await repo.getTournament(e.id))?.playerIds).not.toContain(tooLate.id);
  });

  it('v pavouku lze přidat hráče přes volné losy, po prvním výsledku už ne', async () => {
    const e = await repo.createEvening();
    const ids: string[] = [];
    for (const name of ['A', 'B', 'C']) ids.push((await repo.addPerson(e.id, { name, isPlayer: true })).id);
    const tournament = await repo.startTournament({
      eveningId: e.id,
      mode: 'knockout',
      setsToWin: 2,
      thirdPlaceMatch: false,
      playerIds: ids,
      chargeFee: false,
    });
    const firstLate = await repo.addPerson(e.id, { name: 'D', isPlayer: true });
    await repo.addTournamentPlayer(tournament.id, firstLate.id);
    const secondLate = await repo.addPerson(e.id, { name: 'E', isPlayer: true });
    await repo.addTournamentPlayer(tournament.id, secondLate.id);

    let matches = await repo.listMatches(tournament.id);
    expect(matches.some((match) => match.isBye && match.winnerId)).toBe(true);
    expect(matches.some((match) => !match.isBye && match.winnerId)).toBe(false);
    const playable = matches.find((match) => !match.isBye && match.playerA && match.playerB)!;
    await repo.saveResult(playable.id, [[11, 5], [11, 7]]);
    const tooLate = await repo.addPerson(e.id, { name: 'F', isPlayer: true });

    await expect(repo.addTournamentPlayer(tournament.id, tooLate.id)).rejects.toThrow(/prvním výsledkem/);
    matches = await repo.listMatches(tournament.id);
    expect((await repo.getTournament(e.id))?.playerIds).not.toContain(tooLate.id);
    expect(matches.find((match) => match.id === playable.id)?.winnerId).toBe(playable.playerA);
  });

  it('neplatné skóre nejde uložit', async () => {
    const { e, pepa, tom } = await seed();
    const t = await repo.startTournament({ eveningId: e.id, mode: 'round_robin', setsToWin: 2, thirdPlaceMatch: false, playerIds: [pepa.id, tom.id], chargeFee: false });
    const [m] = await repo.listMatches(t.id);
    await expect(repo.saveResult(m.id, [[11, 10], [11, 5]])).rejects.toThrow();
    await expect(repo.saveResult(m.id, [[13, 9], [11, 5]])).rejects.toThrow();
    await repo.saveResult(m.id, [[11, 9], [11, 5]]);
    expect((await repo.getTournament(e.id))?.status).toBe('finished');
  });

  it('skupiny + pavouk: zámek skupin, zrušení pavouka, záloha', async () => {
    const e = await repo.createEvening();
    const ids: string[] = [];
    for (const n of ['A', 'B', 'C', 'D', 'E', 'F']) ids.push((await repo.addPerson(e.id, { name: n, isPlayer: true })).id);
    const t = await repo.startTournament({
      eveningId: e.id, mode: 'groups_knockout', setsToWin: 2, thirdPlaceMatch: true, playerIds: ids, chargeFee: false,
      groupCount: 2, advancePerGroup: 2,
    });
    await expect(
      repo.startTournament({ eveningId: e.id, mode: 'groups_knockout', setsToWin: 2, thirdPlaceMatch: false, playerIds: ids, chargeFee: false }),
    ).rejects.toThrow();
    const tt = (await repo.getTournament(e.id))!;
    expect(tt.groups!.flat().sort()).toEqual([...ids].sort());

    const groupMs = await repo.listMatches(t.id);
    expect(groupMs).toHaveLength(6); // 2 skupiny po 3
    await expect(repo.startKnockout(t.id, tt.groups!)).rejects.toThrow(/dohrané/);
    for (const m of groupMs) await repo.saveResult(m.id, [[11, 3], [11, 3]]);
    await expect(repo.startKnockout(t.id, [tt.groups![1], tt.groups![0]])).rejects.toThrow(/neodpovídá/);
    await repo.startKnockout(t.id, tt.groups!);
    let ms = await repo.listMatches(t.id);
    expect(ms.filter((m) => m.stage === 'knockout')).toHaveLength(4); // 2 semifinále, finále, o 3. místo
    expect((await repo.getTournament(e.id))!.groupFinalOrder).toEqual(tt.groups);

    // skupiny jsou zamčené
    await expect(repo.saveResult(groupMs[0].id, [[3, 11], [3, 11]])).rejects.toThrow(/Pavouk/);
    // zrušení pavouka bez výsledků jde, pak jde zase opravit skupinu
    await repo.cancelKnockout(t.id);
    expect((await repo.getTournament(e.id))!.groupFinalOrder).toBeUndefined();
    await repo.saveResult(groupMs[0].id, [[3, 11], [3, 11]]);
    await repo.startKnockout(t.id, tt.groups!);

    ms = await repo.listMatches(t.id);
    const semis = ms.filter((m) => m.stage === 'knockout' && m.round === 1);
    await repo.saveResult(semis[0].id, [[11, 3], [11, 3]]);
    await expect(repo.cancelKnockout(t.id)).rejects.toThrow(/výsledky/);
    await repo.saveResult(semis[1].id, [[11, 3], [11, 3]]);
    ms = await repo.listMatches(t.id);
    for (const m of ms.filter((x) => x.stage === 'knockout' && x.round === 2)) await repo.saveResult(m.id, [[11, 3], [11, 3]]);
    expect((await repo.getTournament(e.id))!.status).toBe('finished');

    // záloha s novými poli
    const a = await repo.exportAll();
    const other = new DexieRepository(new PincesDb(`import-${n++}`));
    await other.importAll(JSON.parse(JSON.stringify(a)));
    const b = await other.exportAll();
    expect(b.tournaments).toEqual(a.tournaments);
    expect([...b.matches].sort((x, y) => x.id.localeCompare(y.id))).toEqual([...a.matches].sort((x, y) => x.id.localeCompare(y.id)));
  });

  it('stará záloha bez nových polí jde importovat', async () => {
    const old = {
      format: 'pinces-lhota', version: 1, exportedAt: 1,
      evenings: [{ id: 'e1', name: 'X', date: '2026-01-01', status: 'closed', account: '', messageTemplate: '', createdAt: 1 }],
      products: [], people: [], tallies: [], payments: [],
      tournaments: [{ id: 't1', eveningId: 'e1', mode: 'knockout', setsToWin: 2, pointsToWin: 11, winBy: 2, thirdPlaceMatch: false, playerIds: [], status: 'running', createdAt: 1 }],
      matches: [],
    };
    await repo.importAll(old as never);
    expect((await repo.getTournament('e1'))?.mode).toBe('knockout');
  });
});
