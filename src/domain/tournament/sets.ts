import type { SetScore } from '../types';

export type SetStatus = 'empty' | 'partial' | 'valid' | 'invalid';

export interface Rules {
  setsToWin: number;
  pointsToWin: number;
  winBy: number;
}

export const DEFAULT_RULES: Rules = { setsToWin: 3, pointsToWin: 11, winBy: 2 };

/** Stav jednoho setu podle pravidel (set do 11, rozdíl 2). */
export function setStatus([a, b]: SetScore, rules: Pick<Rules, 'pointsToWin' | 'winBy'> = DEFAULT_RULES): SetStatus {
  if (!Number.isInteger(a) || !Number.isInteger(b) || a < 0 || b < 0) return 'invalid';
  if (a === 0 && b === 0) return 'empty';
  const max = Math.max(a, b);
  const min = Math.min(a, b);
  const { pointsToWin: p, winBy: w } = rules;
  if (max < p) return 'partial';
  if (max === p && min <= p - w) return 'valid';
  if (max > p && max - min === w) return 'valid';
  return 'invalid';
}

export interface SetsEvaluation {
  setsA: number;
  setsB: number;
  /** strana vítěze zápasu, pokud je rozhodnuto */
  winner?: 'A' | 'B';
  decided: boolean;
  /** chybová zpráva pro uživatele */
  error?: string;
  /** stav každého setu */
  statuses: SetStatus[];
  /** zápas jde uložit: rozhodnutý a bez chyby */
  canSave: boolean;
}

/**
 * Vyhodnotí sety zápasu. Nehrané sety (0:0) se ignorují.
 * Chyby: neplatné skóre, set navíc po rozhodnutí, rozehraný set při rozhodnutém zápase.
 */
export function evalSets(sets: SetScore[], rules: Rules): SetsEvaluation {
  let setsA = 0;
  let setsB = 0;
  let winner: 'A' | 'B' | undefined;
  let error: string | undefined;
  let partialAt = -1;
  const statuses = sets.map((s) => setStatus(s, rules));

  sets.forEach(([a, b], i) => {
    const st = statuses[i];
    if (st === 'empty' || error) return;
    if (winner) {
      error = `Set ${i + 1} je navíc, zápas už je rozhodnutý.`;
      return;
    }
    if (st === 'invalid') {
      error = `Set ${i + 1}: neplatné skóre ${a}:${b} (do ${rules.pointsToWin}, rozdíl ${rules.winBy}).`;
      return;
    }
    if (st === 'partial') {
      if (partialAt < 0) partialAt = i;
      return;
    }
    if (partialAt >= 0) {
      error = `Set ${partialAt + 1} je rozehraný.`;
      return;
    }
    if (a > b) setsA++;
    else setsB++;
    if (setsA >= rules.setsToWin) winner = 'A';
    else if (setsB >= rules.setsToWin) winner = 'B';
  });

  if (!error && winner && partialAt >= 0) error = `Set ${partialAt + 1} je rozehraný.`;
  const decided = winner !== undefined;
  return { setsA, setsB, winner, decided, error, statuses, canSave: decided && !error };
}

/** Odehrané sety bez prázdných 0:0. */
export function playedSets(sets: SetScore[]): SetScore[] {
  return sets.filter(([a, b]) => a !== 0 || b !== 0);
}
