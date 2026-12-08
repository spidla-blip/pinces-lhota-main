function regularNoun(count: number): string {
  if (count === 1) return 'pivo';
  return count >= 2 && count <= 4 ? 'piva' : 'piv';
}

function smallNoun(count: number): string {
  if (count === 1) return 'malé pivo';
  return count >= 2 && count <= 4 ? 'malá piva' : 'malých piv';
}

export function formatBeerCounts(regular: number, small: number): string {
  const parts: string[] = [];
  if (regular > 0) parts.push(`${regular} ${regularNoun(regular)}`);
  if (small > 0) parts.push(`${small} ${smallNoun(small)}`);
  return parts.length > 0 ? parts.join(' a ') : '0 piv';
}
