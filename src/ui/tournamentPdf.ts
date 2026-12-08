import { weekdayDateCz } from '../domain/dates';
import { knockoutPodium, roundName, finalMatch } from '../domain/tournament/knockout';
import {
  crossoverLabels,
  groupLetter,
  groupMatches,
  groupStandings,
  knockoutMatches,
  matchLabel,
} from '../domain/tournament/groups';
import { standings } from '../domain/tournament/standings';
import type { Match } from '../domain/types';
import type { EveningData } from './useEveningData';

export type TournamentPdfKind = 'schedule' | 'results';

function playerName(match: Match, side: 'A' | 'B', data: EveningData): string {
  const id = side === 'A' ? match.playerA : match.playerB;
  return id ? data.nameOf(id) : match.isBye ? 'Volný los' : 'Postupující';
}

function resultText(match: Match, data: EveningData): string {
  if (!match.winnerId) return '—';
  const played = match.sets.filter(([a, b]) => a !== 0 || b !== 0);
  const aWins = played.filter(([a, b]) => a > b).length;
  const bWins = played.length - aWins;
  const scores = played.map(([a, b]) => `${a}:${b}`).join(', ');
  return `${data.nameOf(match.winnerId)} · ${aWins}:${bWins}${scores ? ` (${scores})` : ''}`;
}

function tableBlock(
  rows: unknown[][],
  widths: Array<string | number>,
  headerRows = 1,
): Record<string, unknown> {
  return {
    table: { headerRows, widths, body: rows, dontBreakRows: true },
    layout: {
      fillColor: (rowIndex: number) => (rowIndex === 0 ? '#EAF0E8' : null),
      hLineColor: () => '#D8DED5',
      vLineColor: () => '#D8DED5',
      paddingLeft: () => 6,
      paddingRight: () => 6,
      paddingTop: () => 5,
      paddingBottom: () => 5,
    },
    margin: [0, 0, 0, 14],
  };
}

function matchTable(matches: Match[], data: EveningData, kind: TournamentPdfKind): Record<string, unknown> {
  const rows: unknown[][] = [
    kind === 'schedule'
      ? ['#', 'Kolo / fáze', 'Hráči', 'Stůl']
      : ['#', 'Kolo / fáze', 'Hráči', 'Výsledek'],
  ];
  matches.forEach((match, index) => {
    const players = `${playerName(match, 'A', data)} – ${playerName(match, 'B', data)}`;
    if (kind === 'schedule') {
      rows.push([
        String(index + 1),
        matchLabel(data.tournament!, data.matches, match),
        players,
        match.tableNumber ? String(match.tableNumber) : '—',
      ]);
    } else {
      rows.push([
        String(index + 1),
        matchLabel(data.tournament!, data.matches, match),
        players,
        resultText(match, data),
      ]);
    }
  });
  return tableBlock(
    rows,
    kind === 'schedule' ? [24, 90, '*', 42] : [24, 90, '*', '*'],
  );
}

function standingsTable(
  rows: ReturnType<typeof standings>,
  data: EveningData,
): Record<string, unknown> {
  const body: unknown[][] = [
    ['#', 'Hráč', 'Zápasy', 'Výhry', 'Sety', 'Body'],
    ...rows.map((row) => [
      `${row.rank}.`,
      `${data.nameOf(row.playerId)}${row.tie ? ' · shoda' : ''}`,
      String(row.played),
      String(row.wins),
      `${row.setsFor}:${row.setsAgainst}`,
      `${row.pointsFor}:${row.pointsAgainst}`,
    ]),
  ];
  return tableBlock(body, [28, '*', 48, 42, 60, 70]);
}

function sortGroupMatches(matches: Match[]): Match[] {
  return [...matches].sort(
    (a, b) =>
      (a.scheduleSlot ?? Number.MAX_SAFE_INTEGER) - (b.scheduleSlot ?? Number.MAX_SAFE_INTEGER) ||
      a.round - b.round ||
      a.slot - b.slot,
  );
}

function addSection(content: unknown[], title: string) {
  content.push({ text: title, style: 'section', margin: [0, 12, 0, 5] });
}

function addRoundRobinContent(content: unknown[], data: EveningData, kind: TournamentPdfKind) {
  const tournament = data.tournament!;
  if (kind === 'results') {
    addSection(content, 'Pořadí');
    content.push(standingsTable(standings(tournament.playerIds, data.matches), data));
  }
  const rounds = [...new Set(data.matches.map((m) => m.round))].sort((a, b) => a - b);
  for (const round of rounds) {
    addSection(content, `${round}. kolo`);
    content.push(matchTable(data.matches.filter((m) => m.round === round).sort((a, b) => a.slot - b.slot), data, kind));
  }
}

function addKnockoutContent(
  content: unknown[],
  data: EveningData,
  matches: Match[],
  kind: TournamentPdfKind,
) {
  if (kind === 'results') {
    const podium = knockoutPodium(matches);
    addSection(content, 'Konečné pořadí');
    content.push({
      ul: [
        `1. místo: ${data.nameOf(podium.first) || 'zatím není rozhodnuto'}`,
        `2. místo: ${data.nameOf(podium.second) || 'zatím není rozhodnuto'}`,
        ...(matches.some((m) => m.isThirdPlace)
          ? [`3. místo: ${data.nameOf(podium.third) || 'zatím není rozhodnuto'}`]
          : []),
      ],
      margin: [0, 0, 0, 12],
    });
  }
  const rounds = [...new Set(matches.map((m) => m.round))].sort((a, b) => a - b);
  const finalRound = finalMatch(matches)?.round ?? 1;
  for (const round of rounds) {
    const roundMatches = matches
      .filter((m) => m.round === round)
      .sort((a, b) => Number(b.isThirdPlace) - Number(a.isThirdPlace) || a.slot - b.slot);
    addSection(content, roundName(round, finalRound));
    content.push(matchTable(roundMatches, data, kind));
  }
  if (matches.length === 0 && kind === 'results') {
    content.push({ text: 'Pavouk zatím nebyl vytvořen.', italics: true });
  }
}

function addGroupContent(content: unknown[], data: EveningData, kind: TournamentPdfKind) {
  const tournament = data.tournament!;
  const groups = tournament.groups ?? [];
  for (let group = 0; group < groups.length; group++) {
    const letter = groupLetter(group);
    addSection(content, `Skupina ${letter}${kind === 'schedule' && tournament.tableCount ? ` · stůl ${group % tournament.tableCount + 1}` : ''}`);
    if (kind === 'results') {
      const standingRows = groupStandings(groups, data.matches)[group];
      const finalOrder = tournament.groupFinalOrder?.[group];
      const orderedRows = finalOrder
        ? finalOrder.map((id) => standingRows.find((row) => row.playerId === id)!).filter(Boolean)
        : standingRows;
      content.push(standingsTable(orderedRows, data));
    }
    content.push(matchTable(sortGroupMatches(groupMatches(data.matches, group)), data, kind));
  }

  const knockout = knockoutMatches(data.matches);
  if (kind === 'schedule' && knockout.length === 0 && tournament.groups?.length && tournament.advancePerGroup) {
    addSection(content, 'Pavouk po skupinách');
    const pairs = crossoverLabels({
      groupCount: tournament.groups.length as 2 | 4,
      advancePerGroup: tournament.advancePerGroup,
    });
    const rows: unknown[][] = [['Kolo', 'Dvojice', 'Stůl']];
    const qualifiers = tournament.groups.length * tournament.advancePerGroup;
    const name = roundName(1, Math.log2(qualifiers));
    pairs.forEach(([a, b]) => rows.push([name, `${a} – ${b}`, '—']));
    content.push(tableBlock(rows, [110, '*', 46]));
  } else if (knockout.length > 0) {
    addKnockoutContent(content, data, knockout, kind);
  } else if (kind === 'results') {
    addSection(content, 'Pavouk');
    content.push({ text: 'Pavouk zatím nebyl vytvořen.', italics: true });
  }
}

export async function downloadTournamentPdf(data: EveningData, kind: TournamentPdfKind): Promise<void> {
  const tournament = data.tournament;
  if (!tournament) throw new Error('Turnaj neexistuje.');

  const content: unknown[] = [
    { text: kind === 'schedule' ? 'Rozpis turnaje' : tournament.status === 'finished' ? 'Výsledky turnaje' : 'Průběžné výsledky', style: 'title' },
    { text: `${data.evening.name} · ${weekdayDateCz(data.evening.date)}`, style: 'subtitle' },
    { text: `${tournament.playerIds.length} hráčů · ${tournament.setsToWin} vítězné sety do ${tournament.pointsToWin}`, margin: [0, 0, 0, 12] },
  ];

  if (tournament.mode === 'round_robin') {
    addRoundRobinContent(content, data, kind);
  } else if (tournament.mode === 'knockout') {
    addKnockoutContent(content, data, data.matches, kind);
  } else {
    addGroupContent(content, data, kind);
  }

  const [{ default: pdfMake }, { default: vfs }] = await Promise.all([
    import('pdfmake/build/pdfmake'),
    import('pdfmake/build/vfs_fonts'),
  ]);
  pdfMake.addVirtualFileSystem(vfs);
  const definition = {
    pageSize: 'A4',
    pageOrientation: 'landscape',
    pageMargins: [32, 36, 32, 40],
    defaultStyle: { font: 'Roboto', fontSize: 9 },
    styles: {
      title: { fontSize: 22, bold: true, color: '#234A30', margin: [0, 0, 0, 4] },
      subtitle: { fontSize: 12, color: '#526052', margin: [0, 0, 0, 6] },
      section: { fontSize: 13, bold: true, color: '#234A30' },
    },
    content,
    footer: (currentPage: number, pageCount: number) => ({
      text: `${data.evening.name} · ${currentPage} / ${pageCount}`,
      alignment: 'center',
      fontSize: 8,
      color: '#687268',
      margin: [0, 12, 0, 0],
    }),
  };
  const suffix = kind === 'schedule' ? 'rozpis' : 'vysledky';
  await pdfMake.createPdf(definition).download(`pinces-${data.evening.date}-${suffix}.pdf`);
}
