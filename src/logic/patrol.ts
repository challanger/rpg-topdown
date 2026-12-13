export interface PatrolBounds {
  left: number;
  right: number;
  top: number;
  bottom: number;
}

/**
 * Computes a patrol zone's usable bounds from a rectangle authored in the
 * map (see the PatrolZone objects in overworld.json), inset by half the patrolling
 * sprite's size so its whole body stays inside the zone rather than just
 * its center point.
 */
export function patrolBoundsFromZone(
  zoneX: number,
  zoneY: number,
  zoneWidth: number,
  zoneHeight: number,
  spriteHalfWidth: number,
  spriteHalfHeight: number
): PatrolBounds {
  return {
    left: zoneX + spriteHalfWidth,
    right: zoneX + zoneWidth - spriteHalfWidth,
    top: zoneY + spriteHalfHeight,
    bottom: zoneY + zoneHeight - spriteHalfHeight
  };
}

/**
 * Which velocity a patrolling enemy should have this frame, given its
 * current position, patrol bounds, and current velocity. Reflects each
 * axis independently the moment it's at-or-past an edge while still
 * heading further out — like a DVD-logo bounce — so a diagonally moving
 * patroller can bounce off a corner naturally. Otherwise keeps going the
 * same way.
 */
export function nextPatrolVelocity(
  x: number,
  y: number,
  bounds: PatrolBounds,
  vx: number,
  vy: number
): { vx: number; vy: number } {
  let nextVx = vx;
  let nextVy = vy;

  if (x <= bounds.left && vx < 0) nextVx = -vx;
  else if (x >= bounds.right && vx > 0) nextVx = -vx;

  if (y <= bounds.top && vy < 0) nextVy = -vy;
  else if (y >= bounds.bottom && vy > 0) nextVy = -vy;

  return { vx: nextVx, vy: nextVy };
}

/** Clamps a position so it can never sit outside its patrol bounds, even for a frame. */
export function clampToPatrolBounds(x: number, y: number, bounds: PatrolBounds): { x: number; y: number } {
  return {
    x: Math.min(Math.max(x, bounds.left), bounds.right),
    y: Math.min(Math.max(y, bounds.top), bounds.bottom)
  };
}
