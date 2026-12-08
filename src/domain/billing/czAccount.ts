export type AccountResult =
  | { ok: true; iban: string; prefix: string; number: string; bank: string }
  | { ok: false; error: string };

const W_PREFIX = [10, 5, 8, 4, 2, 1];
const W_NUMBER = [6, 3, 7, 9, 10, 5, 8, 4, 2, 1];

function mod11(digits: string, weights: number[]): boolean {
  let sum = 0;
  for (let i = 0; i < digits.length; i++) sum += Number(digits[i]) * weights[i];
  return sum % 11 === 0;
}

/** Převod písmen na čísla (A=10 … Z=35) a mod 97 přes BigInt. */
function ibanMod97(rearranged: string): number {
  const numeric = rearranged.replace(/[A-Z]/g, (ch) => String(ch.charCodeAt(0) - 55));
  return Number(BigInt(numeric) % 97n);
}

function bbanParts(bban: string) {
  return { bank: bban.slice(0, 4), prefix: bban.slice(4, 10), number: bban.slice(10, 20) };
}

/**
 * Validuje český účet ve tvaru `[předčíslí-]číslo/kódBanky` nebo `CZ` + 22 číslic
 * a vrátí IBAN.
 */
export function parseCzAccount(input: string): AccountResult {
  const s = input.replace(/\s+/g, '').toUpperCase();
  if (!s) return { ok: false, error: 'Zadejte číslo účtu.' };

  if (s.startsWith('CZ')) {
    if (!/^CZ\d{22}$/.test(s)) return { ok: false, error: 'IBAN musí mít tvar CZ + 22 číslic.' };
    if (ibanMod97(s.slice(4) + s.slice(0, 4)) !== 1) {
      return { ok: false, error: 'Neplatný IBAN (kontrolní součet nesedí).' };
    }
    const p = bbanParts(s.slice(4));
    if (!mod11(p.prefix, W_PREFIX) || !mod11(p.number, W_NUMBER)) {
      return { ok: false, error: 'Neplatný IBAN (číslo účtu nesplňuje modulo 11).' };
    }
    return { ok: true, iban: s, ...p };
  }

  const m = /^(?:(\d{1,6})-)?(\d{2,10})\/(\d{4})$/.exec(s);
  if (!m) return { ok: false, error: 'Účet zadejte jako předčíslí-číslo/kód banky, např. 19-2000145399/0800.' };
  const prefix = (m[1] ?? '').padStart(6, '0');
  const number = m[2].padStart(10, '0');
  const bank = m[3];
  if (!mod11(prefix, W_PREFIX)) return { ok: false, error: 'Neplatné předčíslí (modulo 11).' };
  if (!mod11(number, W_NUMBER)) return { ok: false, error: 'Neplatné číslo účtu (modulo 11).' };
  if (/^0+$/.test(number)) return { ok: false, error: 'Neplatné číslo účtu.' };

  const bban = bank + prefix + number;
  const check = 98 - ibanMod97(bban + 'CZ00');
  const iban = 'CZ' + String(check).padStart(2, '0') + bban;
  return { ok: true, iban, prefix, number, bank };
}

/** "CZ6508000000192000145399" -> "CZ65 0800 0000 1920 0014 5399" */
export function formatIban(iban: string): string {
  return iban.replace(/(.{4})/g, '$1 ').trim();
}
