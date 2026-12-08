export interface Pairing<T> {
  round: number;
  slot: number;
  a: T;
  b: T;
}

/** Rozpis každý s každým metodou kruhu. Kola od 1, sloty od 0. */
export function roundRobin<T>(players: T[]): Pairing<T>[] {
  const p: (T | null)[] = [...players];
  if (p.length < 2) return [];
  if (p.length % 2 === 1) p.push(null);
  const n = p.length;
  const out: Pairing<T>[] = [];
  for (let r = 0; r < n - 1; r++) {
    let slot = 0;
    for (let i = 0; i < n / 2; i++) {
      const a = p[i];
      const b = p[n - 1 - i];
      if (a === null || b === null) continue;
      out.push({ round: r + 1, slot: slot++, a, b });
    }
    // první zůstává, poslední přesunout na index 1
    const last = p.pop()!;
    p.splice(1, 0, last);
  }
  return out;
}

export function roundRobinMatchCount(n: number): number {
  return (n * (n - 1)) / 2;
}

export function roundRobinRoundCount(n: number): number {
  if (n < 2) return 0;
  return n % 2 === 0 ? n - 1 : n;
}
