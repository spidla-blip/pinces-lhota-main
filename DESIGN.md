# DESIGN: Pinčes Lhota Netřeba

Minimalistický, věcný, „hospodská tabule převedená do tabletu“. Velké dotykové plochy, žádné dekorace. Referenční obrazovky jsou v artefaktu „Pinčes Lhota Netřeba – design“.

## Značka

Zelená pálka s hnědou dřevěnou rukojetí a hnědým míčkem. Není to úřední znak (Lhota Netřeba registrovaný znak nemá), heraldiku nenapodobovat.

```svg
<svg viewBox="0 0 64 64" aria-hidden="true">
  <rect x="41" y="35" width="10" height="24" rx="4" fill="#7B5433" transform="rotate(-45 46 47)"/>
  <circle cx="26" cy="26" r="20" fill="#2E5E3B"/>
  <circle cx="53" cy="11" r="5" fill="#7B5433"/>
</svg>
```

Wordmark: „Pinčes“ (Bricolage Grotesque 700) nad „Lhota Netřeba“ (Inter 12 px, `--mut`).

## Tokeny

```css
:root {
  --les: #2E5E3B;        /* akce, výběr, vítěz, aktivní stav */
  --les-ink: #FFFFFF;    /* text na zelené */
  --les-soft: #E3ECE1;   /* zvýraznění výhry, úspěch */
  --les-live: #EEF3EC;   /* zápas na řadě */
  --drevo: #7B5433;      /* ceny, platba, částka k úhradě */
  --drevo-soft: #F3EBE3;
  --bg: #F5F2EA;         /* pozadí aplikace, dlaždice položek */
  --card: #FFFFFF;
  --ink: #1E2420;        /* text */
  --mut: #5E655F;        /* sekundární text, popisky (kontrast 6:1 na bílé) */
  --line: #E2DDD1;       /* rámečky, oddělovače */
  --line-dash: #CFC8B8;  /* volný los, čekající zápas */
  --err: #A0331F; --err-soft: #F7E4DF;

  --r-sm: 10px; --r-md: 12px; --r-lg: 16px;
  --gap: 12px; --pad: 24px;
}
```

Tmavý režim není v rozsahu MVP (tablet u baru, světlé prostředí). Tokeny jsou připravené tak, aby šel doplnit.

## Typografie

| Použití | Písmo | Velikost |
|---|---|---|
| Nadpis obrazovky | Bricolage Grotesque 700 | 28 px |
| Jméno osoby v detailu | Bricolage Grotesque 700 | 36 px |
| Velká částka | Bricolage Grotesque 700, `tabular-nums` | 40 až 44 px |
| Text, tlačítka | Inter 500/600 | 15 až 17 px |
| Popisky sekcí | Inter 600, verzálky, prostrkání 0.06em | 12 px |
| Minimum | | 12 px |

Čísla vždy `font-variant-numeric: tabular-nums` a `white-space: nowrap`.

## Rozvržení (tablet na šířku)

- Hlavička 72 px: značka vlevo, vpravo datum večera, počet lidí, celkem.
- Obsah: padding 24 px, panely jako bílé karty (`--r-lg`, rámeček `--line`).
- Typicky: levý panel 300 až 340 px (seznam), pravý panel zbytek (detail).
- Spodní navigace 80 px: Turnaj, Pokladna, Vyúčtování, Nastavení. Aktivní položka zelená a tučná.
- Úvodní obrazovka Večery je bez spodní navigace.
- Pod 760 px šířky panely pod sebe (mobil jen jako nouzovka).

## Komponenty

- **Tlačítko primární**: výška 52 až 56 px, `--les`, bílý text, `--r-md`.
- **Tlačítko platby**: obrys `--drevo`.
- **Dlaždice položky**: výška 88 px, mřížka 3 sloupce, `--bg` pozadí, název 17 px, cena `--drevo`. Počet kusů jako zelený odznak vpravo nahoře („3×“).
- **Řádek osoby**: výška 56 px, jméno + „Hráč/Host“, útrata vpravo. Vybraný = plné zelené pozadí.
- **Přepínač (segmented)**: Tabulka / Pavouk, 2 / 3 vítězné sety, Los / Podle pořadí.
- **Karta zápasu**: 2 řádky (nasazení, jméno, body v setech malým šedým, počet setů). Vítěz zelený tučný. Na řadě = rámeček 2 px `--les` + pozadí `--les-live` + štítek „Na řadě“. Volný los a čekající = čárkovaný rámeček.
- **Stepper bodů**: − / číslo / +, tlačítka 48 px, číslo editovatelné (numerická klávesnice).
- **Zpráva validace**: neutrální `--bg`, úspěch `--les-soft`, chyba `--err-soft`.
- **QR panel**: QR na bílém podkladu 232 až 260 px, pod ním účet, částka, zpráva.

## Obrazovky

1. **Večery**: probíhající večer jako zelený pruh s „Pokračovat“, seznam uzavřených, „Nový večer“, info pruh o úložišti a záloze.
2. **Pokladna**: lidé vlevo, detail osoby vpravo, 9 dlaždic, „Vrátit poslední“, „K vyúčtování“.
3. **Vyúčtování**: stav plateb vlevo (zaplaceno / zbývá, stav u každého), rozpis + částka + tlačítka plateb, QR panel vpravo.
4. **Start turnaje**: hráči se zaškrtnutím, volba režimu s počtem zápasů a doporučením, formát, nasazení, startovné, „Rozlosovat a začít“.
5. **Tabulka**: pořadí, matice vzájemných zápasů, vpravo „Na řadě“ a rozpis dalších kol.
6. **Pavouk**: kola ve sloupcích (bez spojovacích čar), vpravo „Na řadě“ a „Potom“.
7. **Zadání výsledku**: modal, sety se steppery, živá validace a vítěz, „Uložit“ aktivní jen pro platný rozhodnutý zápas.
8. **Nastavení**: Večer, Platba QR (validace účtu s IBAN), Záloha, Inventář (tabulka s editací), Lidé.

## Přístupnost

- Dotykové plochy min. 44 px, v pokladně 56 až 88 px.
- Skutečné `<button>`, `<input>`, `<label>`; ikonová tlačítka s `aria-label`.
- Viditelný fokus (obrys `--drevo`).
- Barva nikdy jako jediný nosič informace: stav platby má i text, vítěz je tučný.
- Bez animací kromě krátké zpětné vazby při přidání čárky (respektovat `prefers-reduced-motion`).
