import { describe, expect, it } from 'vitest';
import { clearedVillages, enemiesRemaining } from './towns';

const enemies = [
  { name: 'A1', village: 'a' },
  { name: 'A2', village: 'a' },
  { name: 'B1', village: 'b' }
];

describe('clearedVillages', () => {
  it('reports nothing while enemies remain', () => {
    expect(clearedVillages(enemies, new Set())).toEqual([]);
    expect(clearedVillages(enemies, new Set(['A1']))).toEqual([]);
  });
  it('reports a village once every one of its enemies is defeated', () => {
    expect(clearedVillages(enemies, new Set(['A1', 'A2']))).toEqual(['a']);
    expect(clearedVillages(enemies, new Set(['A1', 'A2', 'B1'])).sort()).toEqual(['a', 'b']);
  });
  it('ignores defeated names from elsewhere', () => {
    expect(clearedVillages(enemies, new Set(['Z9']))).toEqual([]);
  });
});

describe('enemiesRemaining', () => {
  it('counts only that village', () => {
    expect(enemiesRemaining(enemies, 'a', new Set(['A1']))).toBe(1);
    expect(enemiesRemaining(enemies, 'b', new Set())).toBe(1);
    expect(enemiesRemaining(enemies, 'c', new Set())).toBe(0);
  });
});
