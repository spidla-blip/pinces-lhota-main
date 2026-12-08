import { describe, expect, it } from 'vitest';
import { buildMessage, buildSpd, sanitizeSpdText } from './spd';

describe('SPD', () => {
  it('odpovídá testovacímu vektoru', () => {
    const msg = buildMessage('PINCES LHOTA {datum} {jmeno}', '2026-12-12', 'Pepa');
    expect(buildSpd('CZ6508000000192000145399', 235, msg)).toBe(
      'SPD*1.0*ACC:CZ6508000000192000145399*AM:235.00*CC:CZK*MSG:PINCES LHOTA 12.12. PEPA',
    );
  });
  it('odstraní diakritiku', () => {
    expect(buildMessage('PINCES LHOTA {datum} {jmeno}', '2026-12-12', 'Tomáš Říha')).toBe('PINCES LHOTA 12.12. TOMAS RIHA');
  });
  it('datum bez úvodních nul', () => {
    expect(buildMessage('{datum}', '2026-03-05', 'x')).toBe('5.3.');
  });
  it('odstraní hvězdičky a ořízne na 60 znaků', () => {
    expect(sanitizeSpdText('a*b')).toBe('AB');
    const long = sanitizeSpdText('x'.repeat(100));
    expect(long).toHaveLength(60);
  });
});
