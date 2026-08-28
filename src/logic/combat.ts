/**
 * Note: the sidescroller's `isStomp` (jump-on-an-enemy's-head) check
 * doesn't carry over here — there's no jump/vertical axis in a top-down
 * RPG, so both enemy types are handled as plain contact/projectile
 * hazards instead of something the player can defeat by landing on.
 */

/** Whether at least `cooldownMs` has elapsed since `lastAt`. */
export function hasCooldownElapsed(now: number, lastAt: number, cooldownMs: number): boolean {
  return now - lastAt >= cooldownMs;
}

/**
 * Whether a turret should fire this frame: the target must be within
 * `range` and the fire cooldown must have elapsed.
 */
export function shouldTurretFire(
  distance: number,
  range: number,
  now: number,
  lastFireAt: number,
  cooldownMs: number
): boolean {
  return distance <= range && hasCooldownElapsed(now, lastFireAt, cooldownMs);
}

/**
 * A velocity vector of magnitude `speed` pointing from the origin toward
 * (dx, dy). Falls back to speed straight along dx (or 1 if both are 0,
 * to avoid a div-by-zero) when the two points coincide.
 */
export function aimVelocity(dx: number, dy: number, speed: number): { x: number; y: number } {
  const distance = Math.hypot(dx, dy);
  const norm = distance === 0 ? 1 : distance;
  return { x: (dx / norm) * speed, y: (dy / norm) * speed };
}

/**
 * Whether a defeated enemy should drop a heart pickup, given a random
 * roll in [0, 1) (typically Math.random()) and the drop chance (e.g.
 * 0.5 for 50%). Pulled out as its own function purely so the boundary
 * behavior is testable without depending on actual randomness.
 */
export function shouldDropHeart(roll: number, dropChance: number): boolean {
  return roll < dropChance;
}
