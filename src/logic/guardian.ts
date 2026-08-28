export type GuardianState = 'patrol' | 'chase' | 'return';

/**
 * Decides the guardian's next state for this frame. A pure transition
 * table — GameScene is responsible for actually moving the sprite and
 * for recording where a chase started (that same point doubles as the
 * "return to" target, see GameScene's guardianReturnX/Y):
 *
 * - patrol -> chase: the player has come within triggerRange.
 * - chase -> return: it has chased far enough from where the chase
 *   started (distanceFromChaseStart) to exceed maxChaseDistance — a
 *   short, bounded chase rather than an indefinite one.
 * - return -> patrol: it has arrived back at that same point
 *   (distanceToReturnPoint, in practice the same measurement as
 *   distanceFromChaseStart, just named for what it means in this state)
 *   within returnArriveThreshold, and resumes patrolling from there.
 *
 * Deliberately does not re-check the player's distance while
 * returning — it always finishes the trip home before it can be
 * triggered into chasing again, rather than chasing indefinitely
 * whenever the player stays nearby.
 */
export function nextGuardianState(
  state: GuardianState,
  distanceToPlayer: number,
  triggerRange: number,
  distanceFromChaseStart: number,
  maxChaseDistance: number,
  distanceToReturnPoint: number,
  returnArriveThreshold: number
): GuardianState {
  if (state === 'patrol') {
    return distanceToPlayer <= triggerRange ? 'chase' : 'patrol';
  }
  if (state === 'chase') {
    return distanceFromChaseStart >= maxChaseDistance ? 'return' : 'chase';
  }
  return distanceToReturnPoint <= returnArriveThreshold ? 'patrol' : 'return';
}
