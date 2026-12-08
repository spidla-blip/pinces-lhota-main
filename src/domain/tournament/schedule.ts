import type { Match, TournamentMode } from '../types';

function playable(m: Match): boolean {
  return !m.isBye && !m.winnerId && !!m.playerA && !!m.playerB;
}

const stageRank = (m: Match) => (m.stage === 'knockout' ? 1 : 0);

/**
 * Hratelné zápasy v pořadí „Na řadě“: skupiny před pavoukem, podle kola,
 * ve skupinách se střídají skupiny, o 3. místo před finále.
 */
export function upcoming(matches: Match[], mode: TournamentMode): Match[] {
  const list = matches.filter(playable);
  return list.sort((a, b) => {
    if (stageRank(a) !== stageRank(b)) return stageRank(a) - stageRank(b);
    if (a.round !== b.round) return a.round - b.round;
    if (mode !== 'round_robin' && a.isThirdPlace !== b.isThirdPlace) return a.isThirdPlace ? -1 : 1;
    if ((a.group ?? 0) !== (b.group ?? 0)) return (a.group ?? 0) - (b.group ?? 0);
    return a.slot - b.slot;
  });
}

export function nextUp(matches: Match[], mode: TournamentMode): Match | undefined {
  return upcoming(matches, mode)[0];
}

/** Zápasy, které ještě čekají na hráče (pavouk). */
export function waiting(matches: Match[]): Match[] {
  return matches
    .filter((m) => !m.isBye && !m.winnerId && (!m.playerA || !m.playerB))
    .sort((a, b) => a.round - b.round || Number(a.isThirdPlace) - Number(b.isThirdPlace) || a.slot - b.slot);
}

export function isRoundRobinFinished(matches: Match[]): boolean {
  return matches.length > 0 && matches.every((m) => m.isBye || !!m.winnerId);
}

/** Doporučení režimu: od 6 hráčů pavouk. */
export function recommendedMode(n: number): TournamentMode {
  return n >= 6 ? 'knockout' : 'round_robin';
}
