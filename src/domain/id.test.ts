import { describe, expect, it } from 'vitest';
import { createId } from './id';

describe('createId', () => {
  it('vytvori jedinecne neprazdne ID', () => {
    const first = createId();
    const second = createId();

    expect(first).toBeTruthy();
    expect(second).toBeTruthy();
    expect(first).not.toBe(second);
  });
});
