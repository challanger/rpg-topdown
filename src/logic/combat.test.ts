import { describe, it, expect } from 'vitest';
import { hasCooldownElapsed, shouldTurretFire, aimVelocity, shouldDropHeart } from './combat';

describe('hasCooldownElapsed', () => {
  it('is false before the cooldown has elapsed', () => {
    expect(hasCooldownElapsed(1000, 500, 800)).toBe(false);
  });

  it('is true once exactly the cooldown has elapsed', () => {
    expect(hasCooldownElapsed(1300, 500, 800)).toBe(true);
  });

  it('is true well past the cooldown', () => {
    expect(hasCooldownElapsed(5000, 500, 800)).toBe(true);
  });
});

describe('shouldTurretFire', () => {
  it('fires when in range and cooldown has elapsed', () => {
    expect(shouldTurretFire(200, 260, 3000, 0, 2000)).toBe(true);
  });

  it('does not fire when out of range, even off cooldown', () => {
    expect(shouldTurretFire(400, 260, 3000, 0, 2000)).toBe(false);
  });

  it('does not fire when in range but still on cooldown', () => {
    expect(shouldTurretFire(200, 260, 1000, 500, 2000)).toBe(false);
  });

  it('treats exactly-at-range as in range', () => {
    expect(shouldTurretFire(260, 260, 3000, 0, 2000)).toBe(true);
  });
});

describe('aimVelocity', () => {
  it('produces a vector of the requested magnitude', () => {
    const v = aimVelocity(30, 40, 100); // 3-4-5 triangle
    expect(v.x).toBeCloseTo(60);
    expect(v.y).toBeCloseTo(80);
    expect(Math.hypot(v.x, v.y)).toBeCloseTo(100);
  });

  it('handles a purely horizontal aim', () => {
    expect(aimVelocity(50, 0, 200)).toEqual({ x: 200, y: 0 });
  });

  it('falls back to a default direction instead of dividing by zero when target is on top of the source', () => {
    const v = aimVelocity(0, 0, 150);
    expect(Number.isFinite(v.x)).toBe(true);
    expect(Number.isFinite(v.y)).toBe(true);
  });
});

describe('shouldDropHeart', () => {
  it('drops when the roll is below the chance', () => {
    expect(shouldDropHeart(0.3, 0.5)).toBe(true);
    expect(shouldDropHeart(0, 0.5)).toBe(true);
  });

  it('does not drop when the roll is at or above the chance', () => {
    expect(shouldDropHeart(0.5, 0.5)).toBe(false);
    expect(shouldDropHeart(0.9, 0.5)).toBe(false);
  });

  it('respects a different drop chance', () => {
    expect(shouldDropHeart(0.05, 0.1)).toBe(true);
    expect(shouldDropHeart(0.2, 0.1)).toBe(false);
  });
});
