import { describe, it, expect } from 'vitest';
import { patrolBoundsFromZone, nextPatrolVelocity, clampToPatrolBounds } from './patrol';

describe('patrolBoundsFromZone', () => {
  it('insets the zone by the sprite half-size on every side', () => {
    const bounds = patrolBoundsFromZone(100, 200, 300, 120, 16, 16);
    expect(bounds).toEqual({ left: 116, right: 384, top: 216, bottom: 304 });
  });
});

describe('nextPatrolVelocity', () => {
  const bounds = { left: 0, right: 100, top: 0, bottom: 100 };

  it('keeps velocity unchanged while inside the bounds', () => {
    expect(nextPatrolVelocity(50, 50, bounds, 40, 0)).toEqual({ vx: 40, vy: 0 });
    expect(nextPatrolVelocity(50, 50, bounds, 0, -40)).toEqual({ vx: 0, vy: -40 });
  });

  it('reflects vx when hitting the right edge while moving right', () => {
    expect(nextPatrolVelocity(100, 50, bounds, 40, 0)).toEqual({ vx: -40, vy: 0 });
  });

  it('reflects vx when hitting the left edge while moving left', () => {
    expect(nextPatrolVelocity(0, 50, bounds, -40, 0)).toEqual({ vx: 40, vy: 0 });
  });

  it('reflects vy when hitting the bottom edge while moving down', () => {
    expect(nextPatrolVelocity(50, 100, bounds, 0, 40)).toEqual({ vx: 0, vy: -40 });
  });

  it('reflects vy when hitting the top edge while moving up', () => {
    expect(nextPatrolVelocity(50, 0, bounds, 0, -40)).toEqual({ vx: 0, vy: 40 });
  });

  it('does not reflect if already at an edge but heading back inward', () => {
    expect(nextPatrolVelocity(100, 50, bounds, -40, 0)).toEqual({ vx: -40, vy: 0 });
  });

  it('can bounce off a corner on both axes at once', () => {
    expect(nextPatrolVelocity(100, 100, bounds, 40, 40)).toEqual({ vx: -40, vy: -40 });
  });
});

describe('clampToPatrolBounds', () => {
  const bounds = { left: 10, right: 90, top: 20, bottom: 80 };

  it('leaves a position already inside the bounds unchanged', () => {
    expect(clampToPatrolBounds(50, 50, bounds)).toEqual({ x: 50, y: 50 });
  });

  it('clamps a position outside the bounds back onto the nearest edge', () => {
    expect(clampToPatrolBounds(-5, 200, bounds)).toEqual({ x: 10, y: 80 });
    expect(clampToPatrolBounds(500, -20, bounds)).toEqual({ x: 90, y: 20 });
  });
});
