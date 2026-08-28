/**
 * Whether a target at (targetX, targetY) is within `radius` px of the
 * attack's hit point (typically the player's position offset toward
 * whichever direction they're facing — see facingIndicatorOffset in
 * movement.ts, which GameScene reuses to place the hit point).
 */
export function isWithinAttackRange(
  hitX: number,
  hitY: number,
  targetX: number,
  targetY: number,
  radius: number
): boolean {
  return Math.hypot(targetX - hitX, targetY - hitY) <= radius;
}
