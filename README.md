# Pinčes Lhota Netřeba

Offline PWA pro večery stolního tenisu ve Lhotě Netřebě: turnaj (tabulka, pavouk nebo skupiny + pavouk) a pokladna s čárkami a QR Platbou. Běží na jednom tabletu, data zůstávají v zařízení (IndexedDB).

Zadání: [CLAUDE.md](CLAUDE.md) · technika: [TECH_SPEC.md](TECH_SPEC.md) · vzhled: [DESIGN.md](DESIGN.md)

## Spuštění

```bash
npm install
npm run dev          # vývoj na http://localhost:5173
npm test             # Vitest (doména + datová vrstva)
npm run test:e2e     # Playwright (build + preview, 4 toky)
npm run build        # produkční build do dist/
npm run preview      # náhled buildu (PWA, offline)
```

Nasazení do podadresáře (např. GitHub Pages): `BASE=/pinces-lhota/ npm run build`.

## Struktura

```
src/domain/   čistá logika (turnaj, účet/IBAN, SPD, součty), bez Reactu a DB
src/data/     Repository + DexieRepository, schéma, záloha JSON
src/ui/       komponenty a obrazovky
src/app/      App, hash routing, PWA, trvalé úložiště
```

## Provoz

- Instalace vyžaduje HTTPS. Na iPadu přes Safari „Sdílet → Přidat na plochu“, jinak může Safari po 7 dnech nečinnosti smazat data.
- Zálohu stahujte pravidelně (Večery nebo Nastavení → Stáhnout zálohu), aplikace ji nabízí i při uzavření večera.
- V Nastavení inventáře vyplňte u piva skupinu sudu a objem porce v ml. Malé a velké pivo ze stejného sudu mají stejnou skupinu. Pokladna ukáže počet piv (malá zvlášť), vytočené litry a odhad zbytku.
- Tlačítkem „Narážím sud“ zaznamenáte druh piva a objem. Pokud sud není evidovaný nebo další porce překročí jeho kapacitu, aplikace upozorní. Historii a případné přetočení najdete v Nastavení → Historie sudů. Lze mít aktivních více různých skupin sudů; nový sud stejné skupiny uzavře předchozí.
- Testovací večer lze smazat v seznamu večerů; potvrzení vyžaduje opsat jeho název a smaže všechna související data.
- Rozpis i průběžné/konečné výsledky turnaje lze stáhnout jako PDF z obrazovky Turnaj.
- Opozdilce lze přidat do rozehraného turnaje tlačítkem na obrazovce Turnaj; dostupnost závisí na aktuální fázi turnaje.
