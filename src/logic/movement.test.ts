import { describe, it, expect } from 'vitest';
import {
  normalizeMovementVector,
  facingFromVelocity,
  facingIndicatorOffset,
  facingRotationDegrees
} from './movement';

describe('normalizeMovementVector', () => {
  it('returns zero vector when there is no input', () => {
    expect(normalizeMovementVector(0, 0, 200)).toEqual({ x: 0, y: 0 });
  });

  it('scales single-axis input to exactly the given speed', () => {
    const right = normalizeMovementVector(1, 0, 200);
    expect(right.x).toBeCloseTo(200);
    expect(right.y).toBeCloseTo(0);

    const up = normalizeMovementVector(0, -1, 200);
    expect(up.x).toBeCloseTo(0);
    expect(up.y).toBeCloseTo(-200);
  });

  it('scales diagonal input so its magnitude equals speed (not faster)', () => {
    const diag = normalizeMovementVector(1, 1, 200);
    const magnitude = Math.hypot(diag.x, diag.y);
    expect(magnitude).toBeCloseTo(200);
    expect(diag.x).toBeCloseTo(diag.y);
  });
});

describe('facingFromVelocity', () => {
  it('keeps the current facing when velocity is ~zero', () => {
    expect(facingFromVelocity(0, 0, 'left')).toBe('left');
    expect(facingFromVelocity(0.005, -0.002, 'up')).toBe('up');
  });

  it('detects each of the 4 cardinal directions', () => {
    expect(facingFromVelocity(150, 0, 'up')).toBe('right');
    expect(facingFromVelocity(-150, 0, 'up')).toBe('left');
    expect(facingFromVelocity(0, 150, 'up')).toBe('down');
    expect(facingFromVelocity(0, -150, 'up')).toBe('up');
  });

  it('detects each of the 4 diagonal directions on equal-magnitude input', () => {
    expect(facingFromVelocity(120, 120, 'up')).toBe('down-right');
    expect(facingFromVelocity(-120, 120, 'up')).toBe('down-left');
    expect(facingFromVelocity(-120, -120, 'up')).toBe('up-left');
    expect(facingFromVelocity(120, -120, 'up')).toBe('up-right');
  });

  it('snaps to the nearest of the 8 directions for an off-axis vector', () => {
    // Mostly rightward with a slight downward component should still
    // read as "right", not get pulled all the way to "down-right".
    expect(facingFromVelocity(150, 10, 'up')).toBe('right');
  });
});

describe('facingIndicatorOffset', () => {
  it('places the indicator distance px out along each cardinal direction', () => {
    const up = facingIndicatorOffset('up', 20);
    expect(up.x).toBeCloseTo(0);
    expect(up.y).toBeCloseTo(-20);

    const down = facingIndicatorOffset('down', 20);
    expect(down.x).toBeCloseTo(0);
    expect(down.y).toBeCloseTo(20);

    const left = facingIndicatorOffset('left', 20);
    expect(left.x).toBeCloseTo(-20);
    expect(left.y).toBeCloseTo(0);

    const right = facingIndicatorOffset('right', 20);
    expect(right.x).toBeCloseTo(20);
    expect(right.y).toBeCloseTo(0);
  });

  it('places the indicator at a 45-degree offset for diagonal directions, at the same total distance', () => {
    const downRight = facingIndicatorOffset('down-right', 20);
    expect(downRight.x).toBeCloseTo(downRight.y);
    expect(Math.hypot(downRight.x, downRight.y)).toBeCloseTo(20);
    expect(downRight.x).toBeGreaterThan(0);
    expect(downRight.y).toBeGreaterThan(0);

    const upLeft = facingIndicatorOffset('up-left', 20);
    expect(upLeft.x).toBeLessThan(0);
    expect(upLeft.y).toBeLessThan(0);
    expect(Math.hypot(upLeft.x, upLeft.y)).toBeCloseTo(20);
  });
});

describe('facingRotationDegrees', () => {
  it('maps each cardinal facing to a 90-degree step, matching an up-pointing sprite', () => {
    expect(facingRotationDegrees('up')).toBe(0);
    expect(facingRotationDegrees('right')).toBe(90);
    expect(facingRotationDegrees('down')).toBe(180);
    expect(facingRotationDegrees('left')).toBe(270);
  });

  it('maps each diagonal facing to a 45-degree step between its neighboring cardinals', () => {
    expect(facingRotationDegrees('up-right')).toBe(45);
    expect(facingRotationDegrees('down-right')).toBe(135);
    expect(facingRotationDegrees('down-left')).toBe(225);
    expect(facingRotationDegrees('up-left')).toBe(315);
  });
});
