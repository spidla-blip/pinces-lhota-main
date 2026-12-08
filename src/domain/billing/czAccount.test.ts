import { describe, expect, it } from 'vitest';
import { formatIban, parseCzAccount } from './czAccount';

describe('parseCzAccount', () => {
  it('převede účet s předčíslím na IBAN', () => {
    const r = parseCzAccount('19-2000145399/0800');
    expect(r).toMatchObject({ ok: true, iban: 'CZ6508000000192000145399' });
  });
  it('přijme platný IBAN i s mezerami', () => {
    expect(parseCzAccount('CZ6508000000192000145399')).toMatchObject({ ok: true, iban: 'CZ6508000000192000145399' });
    expect(parseCzAccount('CZ65 0800 0000 1920 0014 5399')).toMatchObject({ ok: true });
  });
  it('odmítne číslo, které nesplní modulo 11', () => {
    const r = parseCzAccount('2000145398/0800');
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error).toMatch(/modulo 11/);
  });
  it('odmítne IBAN se špatným kontrolním součtem', () => {
    expect(parseCzAccount('CZ6608000000192000145399').ok).toBe(false);
  });
  it('odmítne prázdný vstup a špatný formát', () => {
    expect(parseCzAccount('').ok).toBe(false);
    expect(parseCzAccount('   ').ok).toBe(false);
    expect(parseCzAccount('abc').ok).toBe(false);
    expect(parseCzAccount('2000145399').ok).toBe(false);
    expect(parseCzAccount('2000145399/80').ok).toBe(false);
  });
  it('účet bez předčíslí', () => {
    // 2000145399 splňuje modulo 11 sám o sobě
    const r = parseCzAccount('2000145399/0800');
    expect(r).toMatchObject({ ok: true, iban: 'CZ7908000000002000145399' });
    expect(parseCzAccount('CZ7908000000002000145399').ok).toBe(true);
  });
  it('formátuje IBAN po čtveřicích', () => {
    expect(formatIban('CZ6508000000192000145399')).toBe('CZ65 0800 0000 1920 0014 5399');
  });
});
