# TECH_SPEC: Pinčes Lhota Netřeba

## 1. Datový model (TypeScript)

```ts
type ID = string;                 // crypto.randomUUID()
type Kc = number;                 // celé Kč

interface Evening {
  id: ID;
  name: string;                   // "Pinčes u nás"
  date: string;                   // YYYY-MM-DD, lokální
  status: 'open' | 'closed';
  account: string;                // "19-2000145399/0800" nebo IBAN, jak zadal uživatel
  messageTemplate: string;        // "PINCES LHOTA {datum} {jmeno}"
  createdAt: number;
  closedAt?: number;
}

interface Product {
  id: ID; eveningId: ID;
  name: string; price: Kc;
  category: 'drink' | 'food' | 'fee';
  active: boolean; sortOrder: number;
}

interface Person {
  id: ID; eveningId: ID;
  name: string; isPlayer: boolean; sortOrder: number;
}

interface Tally {                 // 1 řádek = 1 kus
  id: ID; eveningId: ID; personId: ID; productId: ID;
  unitPrice: Kc;                  // snapshot ceny v okamžiku zápisu
  createdAt: number;
  voidedAt?: number;              // storno (undo), nikdy fyzicky nemazat
}

interface Payment {
  id: ID; eveningId: ID; personId: ID;
  amount: Kc; method: 'cash' | 'qr'; paidAt: number;
}

interface Tournament {
  id: ID; eveningId: ID;          // max. 1 aktivní turnaj na večer
  mode: 'round_robin' | 'knockout' | 'groups_knockout';
  setsToWin: 2 | 3;               // 2 = na 3 sety, 3 = na 5 setů
  pointsToWin: 11; winBy: 2;
  thirdPlaceMatch: boolean;
  playerIds: ID[];                // v pořadí nasazení (index 0 = nasazený 1)
  status: 'running' | 'finished';
  createdAt: number;
  tableCount?: number;            // jen groups_knockout, výchozí 2
  matchDurationMinutes?: number;  // jen groups_knockout, výchozí 15
  startFee?: { productId: ID; unitPrice: Kc }; // snapshot startovného při startu turnaje
}

interface Match {
  id: ID; tournamentId: ID;
  round: number;                  // od 1
  slot: number;                   // pozice v kole
  playerA?: ID; playerB?: ID;
  seedA?: number; seedB?: number; // jen 1. kolo pavouku
  sets: Array<[number, number]>;  // jen odehrané sety
  winnerId?: ID;
  isBye: boolean;
  isThirdPlace: boolean;
  nextMatchId?: ID; nextSlot?: 'A' | 'B';
  loserNextMatchId?: ID; loserNextSlot?: 'A' | 'B';   // semifinále -> o 3. místo
  tableNumber?: number; scheduleSlot?: number;       // jen groups_knockout
}
```

### Dexie schéma (v1)

```ts
db.version(1).stores({
  evenings:    'id, date, status',
  products:    'id, eveningId, [eveningId+sortOrder]',
  people:      'id, eveningId, [eveningId+sortOrder]',
  tallies:     'id, eveningId, personId, [eveningId+personId], createdAt',
  payments:    'id, eveningId, personId',
  tournaments: 'id, eveningId',
  matches:     'id, tournamentId, [tournamentId+round]',
});
```

### Repository

```ts
interface Repository {
  listEvenings(): Promise<Evening[]>;
  createEvening(fromEveningId?: ID): Promise<Evening>;   // kopíruje nastavení, inventář, lidi
  deleteEvening(id: ID): Promise<void>;                  // smaže večer a všechna související data v transakci
  updateEvening(id: ID, patch: Partial<Evening>): Promise<void>;
  // products, people: list / add / update / reorder / remove (remove jen bez čárek)
  addTally(eveningId: ID, personId: ID, productId: ID): Promise<Tally>;
  voidLastTally(eveningId: ID, personId: ID): Promise<Tally | null>;
  addPayment(p: Omit<Payment, 'id' | 'paidAt'>): Promise<Payment>;
  removeLastPayment(eveningId: ID, personId: ID): Promise<void>;
  startTournament(input: StartInput): Promise<Tournament>;  // vytvoří i zápasy a startovné v 1 transakci
  addTournamentPlayer(tournamentId: ID, personId: ID): Promise<void>;
  saveResult(matchId: ID, sets: Array<[number, number]>): Promise<void>;
  clearResult(matchId: ID): Promise<void>;
  deleteTournament(eveningId: ID): Promise<void>;
  exportAll(): Promise<BackupV1>;
  importAll(b: BackupV1): Promise<void>;                     // nahradí vše, v 1 transakci
}
```

Každá metoda měnící víc tabulek běží v jedné Dexie transakci.

## 2. Pokladna

- `spent(person) = Σ unitPrice` nestornovaných čárek osoby.
- `paid(person) = Σ amount` plateb osoby.
- `due(person) = spent − paid`. Záporné nezobrazovat (max 0).
- Rozpis seskupit podle `(productId, unitPrice)`: stejný produkt za dvě různé ceny = dva řádky.
- „Vrátit poslední“: nastaví `voidedAt` u poslední nestornované čárky osoby (podle `createdAt`).
- „Zaplaceno QR/hotově“ vytvoří `Payment` na celé `due`. Po zaplacení vybrat dalšího nezaplaceného.
- Uzavřený večer: žádné nové čárky ani platby, jen čtení a export.

## 3. Účet a QR Platba

### Převod českého účtu na IBAN

Vstup `[předčíslí-]číslo/kódBanky` nebo `CZ` + 22 číslic (mezery ignorovat).

1. Předčíslí doplnit nulami na 6 číslic, číslo na 10.
2. Kontrola modulo 11: váhy předčíslí `[10,5,8,4,2,1]`, čísla `[6,3,7,9,10,5,8,4,2,1]`. Součet součinů musí být dělitelný 11.
3. `BBAN = kódBanky(4) + předčíslí(6) + číslo(10)`.
4. `check = 98 − (BBAN + "123500") mod 97` (C=12, Z=35, 00), použít `BigInt`, doplnit na 2 číslice.
5. IBAN = `CZ` + check + BBAN. U zadaného IBAN ověřit mod 97 = 1.

### SPD řetězec

```
SPD*1.0*ACC:{IBAN}*AM:{částka s 2 desetinnými místy, tečka}*CC:CZK*MSG:{zpráva}
```

- Zpráva = šablona s `{datum}` (formát `D.M.`) a `{jmeno}`, bez diakritiky (NFD + odstranit kombinující znaky), velkými písmeny, bez `*`, max. 60 znaků.
- QR: knihovna `qrcode`, error correction `M`, výstup SVG, bílý okraj kolem kódu.

### Testovací vektory

| Vstup | Výsledek |
|---|---|
| `19-2000145399/0800` | `CZ6508000000192000145399` |
| `CZ6508000000192000145399` | platný |
| `2000145398/0800` | chyba modulo 11 |
| IBAN výše, 235 Kč, Pepa, 12.12. | `SPD*1.0*ACC:CZ6508000000192000145399*AM:235.00*CC:CZK*MSG:PINCES LHOTA 12.12. PEPA` |
| jméno „Tomáš Říha“ | `MSG:... TOMAS RIHA` |

## 4. Turnaj

### Validace setu (`pointsToWin` = 11, `winBy` = 2)

- `0:0` = nehraný set.
- `max < 11` = rozehraný (nejde uložit, pokud je zápas jinak rozhodnutý).
- `max == 11 && min <= 9` = platný.
- `max > 11 && max − min == 2` = platný (12:10, 15:13).
- Jinak neplatný (11:10, 13:9, 12:9).

### Vyhodnocení zápasu

- Procházet sety v pořadí. Set po rozhodnutí zápasu = chyba „set navíc“.
- Rozehraný set a zároveň rozhodnutý zápas = chyba.
- Zápas je rozhodnutý, když někdo dosáhne `setsToWin`. Uložit jde jen rozhodnutý zápas bez chyby.

### Tabulka (round robin), metoda kruhu

```
p = hráči; když je lichý počet, přidej null (volno)
n = p.length
pro r v 0..n−2:
  pro i v 0..n/2−1: dvojice (p[i], p[n−1−i]), přeskoč null
  rotace: první zůstává, poslední přesunout na index 1
```

Počet zápasů `n(n−1)/2`, kol `n−1` (u lichého `n`).

Pořadí: výhry ↓, rozdíl setů ↓, rozdíl bodů ↓, vzájemný zápas (jen pro shodu dvou). Při shodě tří a více zůstává pořadí podle rozdílu bodů, případně los. Zobrazit poznámku „shoda“.

### Pavouk (knockout)

- `size = 2^ceil(log2(n))`, počet kol `log2(size)`.
- Pořadí nasazení do pozic: začni `[1,2]`, opakuj `next = flatMap(s => [s, 2·len+1−s])`, dokud délka < size. Pro 8: `[1,8,4,5,2,7,3,6]`. Dvojice jsou sousední páry.
- Nasazení `> n` = volný los. Zápas s volným losem: `isBye`, vítěz rovnou postupuje.
- Vítěz jde do `nextMatchId` na pozici `nextSlot` (lichý slot → B, sudý → A).
- Zápas o 3. místo: poražení semifinále přes `loserNextMatchId`.
- Oprava: povolena, dokud navazující zápas (ani zápas o 3. místo) nemá zapsaný výsledek. Smazání výsledku vyprázdní pozici v navazujícím zápase.
- Vítěz turnaje = vítěz finále. Turnaj `finished`, když má finále vítěze (a zápas o 3. místo, pokud existuje).
- „Na řadě“: první nerozhodnutý zápas s oběma hráči, řazeno podle kola, zápas o 3. místo před finále.

### Nasazení

- Los: Fisher–Yates nad vybranými hráči.
- Podle pořadí: pořadí v seznamu hráčů.

### Stoly a odhad (skupiny + pavouk)

- Při startu se zadá počet stolů (1–16) a průměrná délka zápasu v minutách (1–180).
- Výchozí hodnoty: 2 stoly, 15 minut na zápas.
- Skupinové zápasy dostanou konkrétní stůl a časovou vlnu. Rozpis se snaží držet skupinu na jednom stole, využije ale volné stoly pro souběžné zápasy, pokud se hráči nepřekrývají.
- Pavouk dostane rozpis stolů po kolech; zápas o 3. místo je zařazen před finále.
- Odhad je součet naplánovaných časových vln krát průměrná délka zápasu. Je orientační, nezahrnuje přestávky ani zdržení.
- Nová pole jsou volitelná, takže starší zálohy verze 1 zůstávají čitelné.

### Startovné

Při startu turnaje, pokud je zaškrtnuto a existuje aktivní produkt druhu `fee`, uložit jeho ID a cenu do `Tournament.startFee` a přidat čárku každému hráči, který ji ještě nemá (nestornovanou). Pozdě přidaný hráč dostane čárku se stejnou cenou, pokud už nemá nestornovanou čárku za tuto položku.

### Pozdní přidání hráče

- Tabulka: do dohrání přidat zápasy nového hráče se všemi účastníky; existující výsledky zůstávají.
- Skupiny + pavouk: do dohrání skupin přidat hráče do nejmenší skupiny a vytvořit jeho zápasy s ostatními hráči této skupiny. Po vytvoření pavouka už přidání není možné.
- Čistý pavouk: před prvním skutečným výsledkem pavouk znovu rozlosovat. Automatické volné losy se za odehraný výsledek nepovažují.
- Osoba přidaná tímto způsobem se označí jako hráč. Přidání do pokladny zůstává samostatné a dostupné i bez účasti v turnaji.
- Nová pole jsou volitelná, takže starší zálohy bez snapshotu startovného zůstávají čitelné; pozdní přidání do takového turnaje startovné automaticky nepřipisuje.

### Mazání večera a PDF

- Smazání večera odstraní v jedné Dexie transakci večer a jeho inventář, lidi, čárky, platby, turnaj i zápasy. UI vyžaduje potvrdit přesný název večera.
- Rozpis a průběžné/konečné výsledky lze stáhnout jako PDF pro všechny turnajové režimy. PDF se generuje lokálně přes `pdfmake`, včetně českých znaků.

## 5. Záloha

```ts
interface BackupV1 {
  format: 'pinces-lhota'; version: 1; exportedAt: number;
  evenings: Evening[]; products: Product[]; people: Person[];
  tallies: Tally[]; payments: Payment[]; tournaments: Tournament[]; matches: Match[];
}
```

- Export: stáhnout `pinces-YYYY-MM-DD-HHmm.json` (`<a download>` s Blob URL).
- Import: validace `format` a `version`, potvrzovací dialog („přepíše všechna data“), import v 1 transakci.
- Při uzavření večera nabídnout export.

## 6. PWA a odolnost

- `vite-plugin-pwa`: precache všech assetů včetně fontů, offline fallback na `index.html`.
- `navigator.storage.persist()` při prvním spuštění; výsledek zobrazit v Nastavení.
- Anonymní okno: odhad podle nízké `quota` z `navigator.storage.estimate()`, zobrazit varovný pruh (heuristika, nebrat jako jistotu).
- Hosting: libovolný statický hosting s HTTPS (Cloudflare Pages, Netlify, GitHub Pages). Bez HTTPS nejde instalace PWA.
- iPad: instalovat přes „Přidat na plochu“, jinak Safari může po 7 dnech nepoužívání smazat data.

## 7. Testy (minimum)

- `czAccount`: vektory výše + prázdný vstup + špatný formát.
- `spd`: vektor výše, diakritika, ořez na 60 znaků.
- `roundRobin`: n = 2..12, každá dvojice právě jednou, nikdo nehraje 2× v kole.
- `knockout`: n = 2..16, dohrát do vítěze, správné volné losy pro n = 5, 6, 7, zápas o 3. místo.
- `evalSets`: 11:9, 12:10, 11:10 (chyba), 13:9 (chyba), set navíc, rozehraný set.
- `standings`: shoda výher řešená rozdílem setů a vzájemným zápasem.
- `totals`: snapshot ceny po změně ceny produktu, storno, částečná platba.
