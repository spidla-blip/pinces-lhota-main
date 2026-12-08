# CLAUDE.md: Pinčes Lhota Netřeba

Tento soubor je hlavní zadání pro Claude Code. Čti ho na začátku každé session.
Detaily jsou v `TECH_SPEC.md` (datový model, algoritmy, logika) a `DESIGN.md` (vzhled, obrazovky).

## Co stavíme

Offline PWA pro večery stolního tenisu (pinčes) ve Lhotě Netřebě. Běží na jednom tabletu u baru, obsluhuje ji jeden správce.

Dvě části:
1. **Turnaj**: režim tabulka (každý s každým) nebo pavouk (vyřazovací). Režim volí uživatel, aplikace od 6 hráčů doporučí pavouka. Výsledky se zapisují po setech i bodech.
2. **Pokladna**: čárky za pití a jídlo pro hráče i nehrající hosty, editovatelný inventář a ceny pro každý večer, na konci součet k úhradě hotově nebo QR Platba (formát SPD). Žádná platební brána, žádný terminál.

## Odsouhlasená rozhodnutí (neměnit bez dotazu)

| Oblast | Rozhodnutí |
|---|---|
| Provoz | 1 tablet na šířku (cca 1194×834), 1 správce, bez přihlašování |
| Platforma | PWA, plně offline, instalace na plochu |
| Data | IndexedDB přes Dexie, žádný backend. Datová vrstva za rozhraním `Repository`, aby šel později podložit backend |
| Večer | Samostatná jednotka: nastavení, inventář, lidé, turnaj, čárky, platby |
| Lidé | Vázaní na večer, import z minulého večera. Globální adresář až ve fázi 2 |
| Režimy | Tabulka a pavouk. Čtyřhra až ve fázi 2 |
| Zápas | 2 nebo 3 vítězné sety, set do 11, rozdíl 2 (vše v datech turnaje) |
| Pořadí v tabulce | výhry, rozdíl setů, rozdíl bodů, vzájemný zápas |
| Pavouk | velikost = nejbližší mocnina 2, volné losy dostanou nasazení hráči, zápas o 3. místo volitelný (výchozí vypnuto) |
| Oprava výsledku | v pavouku jen dokud vítěz (ani poražený do zápasu o 3. místo) neodehrál navazující zápas |
| Pozdní hráč | tabulka do dohrání, skupiny do dohrání skupin, čistý pavouk pouze před prvním skutečným výsledkem; automatické startovné použije snapshot ze startu |
| Čárka | 1 řádek = 1 kus, se snapshotem ceny. Storno je soft delete (`voidedAt`) |
| Startovné | běžná položka inventáře (druh `fee`), při startu turnaje volba připsat všem hráčům |
| Platba | QR Platba SPD 1.0 na účet z nastavení večera, nebo hotově. Platba = záznam `Payment` |
| Odolnost | `navigator.storage.persist()`, varování v anonymním okně, export a import JSON |

## Stack

- React 19 + TypeScript (strict) + Vite
- Dexie 4 + `dexie-react-hooks` (`useLiveQuery`)
- `vite-plugin-pwa` (Workbox, precache všeho, `registerType: 'autoUpdate'`)
- `qrcode` (npm) pro generování QR do SVG, lokálně, bez sítě
- `pdfmake` pro lokální stažení rozpisu a výsledků turnaje jako PDF
- CSS: Tailwind CSS 4 s tokeny z `DESIGN.md` (žádná UI knihovna, komponenty jsou jednoduché)
- Fonty: Bricolage Grotesque + Inter, **self-hosted** přes `@fontsource` (offline)
- Testy: Vitest pro doménovou logiku (turnaj, účet, SPD, součty), Playwright pro 2 až 3 kritické toky
- Bez routeru třetí strany: stačí jednoduchý stav obrazovky, případně `#hash`

Nepřidávej další závislosti bez dotazu.

## Struktura projektu

```
src/
  domain/          # čistá logika bez Reactu a bez DB (testovaná Vitestem)
    tournament/    # roundRobin.ts, knockout.ts, sets.ts, standings.ts
    billing/       # totals.ts, czAccount.ts, spd.ts
    types.ts
  data/
    repository.ts  # rozhraní Repository
    dexieRepo.ts   # implementace nad Dexie
    db.ts          # schéma Dexie + migrace
    backup.ts      # export/import JSON + validace
  ui/
    tournamentPdf.ts # sestavení PDF rozpisu a výsledků
    components/    # Button, Card, Segmented, Stepper, Dialog, BottomNav, Header
    screens/       # Evenings, Cashier, Billing, TournamentStart, Table, Bracket, ResultDialog, Settings
  app/             # App.tsx, stav obrazovky, PWA registrace, persist()
  styles/tokens.css
```

Pravidla:
- `domain/` nesmí importovat React ani Dexie. Všechny výpočty (součty, pořadí, postupy v pavouku) jsou tady.
- UI nikdy nepočítá peníze ani pořadí samo, vždy volá `domain/`.
- Částky jsou celá čísla v Kč (`number`, bez haléřů). Formát `1 400 Kč` přes `Intl.NumberFormat('cs-CZ')`.
- Datum večera je `YYYY-MM-DD` v lokálním čase. Nikdy `toISOString()` pro datum.
- Ukládej hned po každé akci (Dexie transakce), žádné tlačítko Uložit u pokladny.

## Fáze a akceptační kritéria

Pracuj po fázích. Na konci každé fáze: testy zelené, `npm run build` projde, krátké shrnutí co je hotovo a co ne. Další fázi začni až po mém potvrzení.

**F0 Scaffold**
- Vite + React + TS, Tailwind s tokeny, fonty offline, PWA manifest (název „Pinčes Lhota“, ikona = značka pálky, barva #2E5E3B), service worker.
- Hotovo když: `npm run build && npm run preview` jde nainstalovat jako PWA a běží offline.

**F1 Data**
- Dexie schéma podle `TECH_SPEC.md`, `Repository` + `DexieRepository`, export a import JSON s validací verze.
- `navigator.storage.persist()` při startu, detekce anonymního okna (odhad přes `navigator.storage.estimate()` quota) a varovný pruh.
- Hotovo když: data přežijí reload, export a import vrátí identický stav (test).

**F2 Večery a Nastavení**
- Seznam večerů, nový večer (převezme nastavení, inventář a lidi z posledního), Nastavení: název, datum, účet s validací, šablona zprávy, inventář (název, cena, druh, aktivní, pořadí), lidé.
- Hotovo když: změna ceny neovlivní už napsané čárky; použitou položku nejde smazat, jen vypnout.

**F3 Pokladna**
- Seznam lidí s útratou, detail osoby, dlaždice aktivních položek s počtem kusů, „Vrátit poslední“ (storno poslední nestornované čárky dané osoby), přidání osoby (hráč/host).
- Hotovo když: ťuknutí přidá čárku do 100 ms, undo funguje i po reloadu.

**F4 Vyúčtování**
- Stav plateb (zaplaceno/zbývá), rozpis osoby seskupený podle položky a ceny, QR Platba, „Zaplaceno QR“ / „Zaplaceno hotově“, zrušení poslední platby.
- Hotovo když: SPD řetězec a IBAN odpovídají testovacím vektorům v `TECH_SPEC.md`; s neplatným účtem je QR nahrazen chybou s odkazem do Nastavení.

**F5 Turnaj: start a tabulka**
- Start: výběr hráčů, režim s počtem zápasů a doporučením, počet vítězných setů, nasazení (los / podle pořadí), zápas o 3. místo, startovné.
- Tabulka: pořadí, matice vzájemných zápasů, „Na řadě“, zadání výsledku.
- Hotovo když: rozpis pro 3 až 12 hráčů má každou dvojici právě jednou (test).

**F6 Pavouk a výsledky**
- Pavouk s volnými losy, automatický postup, zápas o 3. místo, dialog výsledku s validací setů, zamčení opravy.
- Hotovo když: testy pro 2 až 16 hráčů dohrají turnaj do vítěze; neplatné skóre (11:10, 13:9) nejde uložit.

**F7 Uzavření a doladění**
- Uzavření večera (zámek pokladny, výzva k záloze, přehled nezaplacených), znovuotevření, prázdné stavy, přístupnost (fokus, `aria-*`), test na tabletu.

## Prototyp a design

- Klikací prototyp (vanilla JS, jen ukázka chování): artefakt „Pinčes Lhota – prototyp“. Logika v něm (`czAccount`, `roundRobin`, `knockout`, `evalSets`, `standings`) je ověřená a můžeš ji převzít do `domain/` v TypeScriptu.
- Design: artefakt „Pinčes Lhota Netřeba – design“ (9 obrazovek). Vzhled se řídí `DESIGN.md`.

## Jak se mnou pracovat

- Komunikuj česky, stručně a věcně. Bez dlouhých pomlček.
- Před nevratnými kroky (migrace schématu, mazání dat, změna formátu zálohy) se zeptej.
- Když narazíš na rozpor v zadání, zastav se a zeptej se, nevymýšlej.
- U každého návrhu uveď trade-off.

## Mimo rozsah (fáze 2)

Backend a synchronizace, náhled pro hráče na mobilu, globální adresář lidí, statistiky napříč večery, čtyřhra, tisk, vrácení peněz při platbě hotově.
