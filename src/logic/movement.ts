export type Facing = 'up' | 'down' | 'left' | 'right' | 'up-left' | 'up-right' | 'down-left' | 'down-right';

/**
 * Scales a raw input vector (each axis typically -1/0/1 from key state)
 * to a consistent movement speed, so diagonal movement isn't faster than
 * moving along a single axis — an unscaled (1,1) vector has magnitude
 * sqrt(2), which would let the player move ~41% faster on the diagonal.
 */
export function normalizeMovementVector(dx: number, dy: number, speed: number): { x: number; y: number } {
  if (dx === 0 && dy === 0) return { x: 0, y: 0 };
  const length = Math.hypot(dx, dy);
  return { x: (dx / length) * speed, y: (dy / length) * speed };
}

// Ordered so that FACING_ORDER[i] corresponds to a standard-math angle of
// i * 45 degrees (0 = pointing along +x/right, increasing clockwise since
// screen-space y grows downward) — this one ordering drives facing
// detection, indicator placement, and indicator rotation, so the three
// always agree with each other by construction.
const FACING_ORDER: Facing[] = [
  'right',
  'down-right',
  'down',
  'down-left',
  'left',
  'up-left',
  'up',
  'up-right'
];

/**
 * Which way the player should be considered "facing" this frame, given
 * their current velocity. Snaps to the nearest of 8 directions (4
 * cardinal + 4 diagonal), so moving diagonally shows a diagonal facing
 * instead of being forced onto a cardinal one. Standing still (both
 * axes ~0) keeps whatever direction they were already facing, rather
 * than snapping back to a default.
 */
export function facingFromVelocity(vx: number, vy: number, currentFacing: Facing): Facing {
  const EPSILON = 0.01;
  if (Math.abs(vx) < EPSILON && Math.abs(vy) < EPSILON) return currentFacing;
  const angleDeg = (Math.atan2(vy, vx) * 180) / Math.PI;
  const normalized = (angleDeg + 360) % 360;
  const index = Math.round(normalized / 45) % 8;
  return FACING_ORDER[index];
}

/** The standard-math angle (degrees, 0 = +x/right, clockwise) that a given facing points toward. */
function facingAngleDegrees(facing: Facing): number {
  return FACING_ORDER.indexOf(facing) * 45;
}

/**
 * Where to draw the facing indicator (or aim an attack — see attack.ts)
 * relative to the player's center, `distance` px out in whichever
 * direction they're facing.
 */
export function facingIndicatorOffset(facing: Facing, distance: number): { x: number; y: number } {
  const rad = (facingAngleDegrees(facing) * Math.PI) / 180;
  return { x: Math.cos(rad) * distance, y: Math.sin(rad) * distance };
}

/**
 * Rotation (degrees, clockwise) to apply to the indicator sprite, whose
 * source image points "up" by default — "up" is a -90-degree
 * standard-math angle, so this adds 90 to convert.
 */
export function facingRotationDegrees(facing: Facing): number {
  return (facingAngleDegrees(facing) + 90) % 360;
}
