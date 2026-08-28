export type HeartKey = 'heart-full' | 'heart-half' | 'heart-empty';

/**
 * Reduces a health-units total by `amount`, clamped so it never goes
 * below zero. Health is tracked in half-heart units (2 units per heart).
 */
export function applyDamage(currentUnits: number, amount: number): number {
  return Math.max(0, currentUnits - amount);
}

/** Increases a health-units total by `amount`, clamped so it never exceeds `maxUnits` (a heart pickup shouldn't overheal). */
export function applyHealing(currentUnits: number, amount: number, maxUnits: number): number {
  return Math.min(maxUnits, currentUnits + amount);
}

/** True once health has been reduced to (or past) zero. */
export function isDepleted(units: number): boolean {
  return units <= 0;
}

/**
 * Which heart icon a given heart "slot" (0 = leftmost) should show for
 * the current health total. Each slot represents 2 units: 2+ remaining
 * for that slot is a full heart, exactly 1 is a half heart, 0 is empty.
 */
export function heartKeyForSlot(healthUnits: number, slotIndex: number): HeartKey {
  const remaining = healthUnits - slotIndex * 2;
  if (remaining >= 2) return 'heart-full';
  if (remaining === 1) return 'heart-half';
  return 'heart-empty';
}

/** Heart icon keys for all `heartCount` slots, in left-to-right order. */
export function heartKeysForHealth(healthUnits: number, heartCount: number): HeartKey[] {
  return Array.from({ length: heartCount }, (_, i) => heartKeyForSlot(healthUnits, i));
}
