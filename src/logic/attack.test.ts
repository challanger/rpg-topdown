import { describe, it, expect } from 'vitest';
import { isWithinAttackRange } from './attack';

describe('isWithinAttackRange', () => {
  it('is true when the target is exactly at the hit point', () => {
    expect(isWithinAttackRange(100, 100, 100, 100, 20)).toBe(true);
  });

  it('is true when the target is inside the radius', () => {
    expect(isWithinAttackRange(0, 0, 10, 10, 20)).toBe(true);
  });

  it('is true when the target is exactly at the radius boundary', () => {
    expect(isWithinAttackRange(0, 0, 30, 40, 50)).toBe(true); // 3-4-5 triangle scaled by 10
  });

  it('is false when the target is outside the radius', () => {
    expect(isWithinAttackRange(0, 0, 100, 100, 20)).toBe(false);
  });
});
