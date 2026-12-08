import { describe, expect, it } from 'vitest';
import { evalSets, setStatus } from './sets';

const r3 = { setsToWin: 3, pointsToWin: 11, winBy: 2 };
const r2 = { setsToWin: 2, pointsToWin: 11, winBy: 2 };

describe('setStatus', () => {
  it.each([
    [[11, 9], 'valid'],
    [[12, 10], 'valid'],
    [[15, 13], 'valid'],
    [[11, 0], 'valid'],
    [[11, 10], 'invalid'],
    [[13, 9], 'invalid'],
    [[12, 9], 'invalid'],
    [[0, 0], 'empty'],
    [[7, 5], 'partial'],
  ] as const)('%j -> %s', (s, st) => {
    expect(setStatus([s[0], s[1]])).toBe(st);
  });
});

describe('evalSets', () => {
  it('rozhodnutý zápas na 2 vítězné', () => {
    const e = evalSets([[11, 9], [12, 10]], r2);
    expect(e).toMatchObject({ winner: 'A', canSave: true, setsA: 2, setsB: 0 });
  });
  it('neplatné skóre nejde uložit', () => {
    expect(evalSets([[11, 10], [11, 5]], r2).canSave).toBe(false);
    expect(evalSets([[13, 9], [11, 5]], r2).error).toMatch(/neplatné/);
  });
  it('set navíc', () => {
    const e = evalSets([[11, 9], [11, 9], [11, 9]], r2);
    expect(e.canSave).toBe(false);
    expect(e.error).toMatch(/navíc/);
  });
  it('rozehraný set při rozhodnutém zápase', () => {
    const e = evalSets([[11, 9], [5, 3], [11, 9]], r2);
    expect(e.canSave).toBe(false);
    expect(e.error).toMatch(/rozehraný/);
  });
  it('nerozhodnutý zápas nejde uložit', () => {
    const e = evalSets([[11, 9], [9, 11], [0, 0]], r2);
    expect(e).toMatchObject({ decided: false, canSave: false, error: undefined });
  });
  it('na 3 vítězné sety, vyhraje B', () => {
    const e = evalSets([[11, 9], [5, 11], [9, 11], [10, 12]], r3);
    expect(e).toMatchObject({ winner: 'B', setsA: 1, setsB: 3, canSave: true });
  });
  it('prázdné sety mezi se ignorují', () => {
    expect(evalSets([[11, 9], [0, 0], [11, 3]], r2).canSave).toBe(true);
  });
});
