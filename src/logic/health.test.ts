import { describe, it, expect } from 'vitest';
import { applyDamage, applyHealing, isDepleted, heartKeyForSlot, heartKeysForHealth } from './health';

describe('applyDamage', () => {
  it('subtracts the given amount', () => {
    expect(applyDamage(6, 1)).toBe(5);
    expect(applyDamage(6, 2)).toBe(4);
  });

  it('never goes below zero', () => {
    expect(applyDamage(1, 2)).toBe(0);
    expect(applyDamage(0, 1)).toBe(0);
  });
});

describe('applyHealing', () => {
  it('adds the given amount', () => {
    expect(applyHealing(2, 2, 6)).toBe(4);
  });

  it('never exceeds the max', () => {
    expect(applyHealing(5, 2, 6)).toBe(6);
    expect(applyHealing(6, 2, 6)).toBe(6);
  });
});

describe('isDepleted', () => {
  it('is true at exactly zero', () => {
    expect(isDepleted(0)).toBe(true);
  });

  it('is true below zero (defensive)', () => {
    expect(isDepleted(-1)).toBe(true);
  });

  it('is false while any health remains', () => {
    expect(isDepleted(1)).toBe(false);
    expect(isDepleted(6)).toBe(false);
  });
});

describe('heartKeyForSlot', () => {
  it('is full when the slot has 2+ units remaining', () => {
    // 6 units, slot 0 → 6 remaining for that slot
    expect(heartKeyForSlot(6, 0)).toBe('heart-full');
    // slot 1 → 4 remaining
    expect(heartKeyForSlot(6, 1)).toBe('heart-full');
  });

  it('is half when the slot has exactly 1 unit remaining', () => {
    // 5 units: slot 0 → 5 (full), slot 1 → 3 (full), slot 2 → 1 (half)
    expect(heartKeyForSlot(5, 2)).toBe('heart-half');
    // 1 unit total: slot 0 → 1 (half)
    expect(heartKeyForSlot(1, 0)).toBe('heart-half');
  });

  it('is empty when the slot has 0 or fewer units remaining', () => {
    expect(heartKeyForSlot(0, 0)).toBe('heart-empty');
    // 2 units: slot 1 → 0 remaining
    expect(heartKeyForSlot(2, 1)).toBe('heart-empty');
  });
});

describe('heartKeysForHealth', () => {
  it('returns one key per heart, full health', () => {
    expect(heartKeysForHealth(6, 3)).toEqual(['heart-full', 'heart-full', 'heart-full']);
  });

  it('returns a mix of full/half/empty at partial health', () => {
    // 3 units → 1 full heart, 1 half heart, 1 empty heart
    expect(heartKeysForHealth(3, 3)).toEqual(['heart-full', 'heart-half', 'heart-empty']);
  });

  it('returns all empty at zero health', () => {
    expect(heartKeysForHealth(0, 3)).toEqual(['heart-empty', 'heart-empty', 'heart-empty']);
  });
});
