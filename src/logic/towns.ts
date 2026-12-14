/** An enemy that belongs to a village (its `village` property in the map). */
export interface VillageEnemy {
  name: string;
  village: string;
}

/**
 * Villages whose enemies have ALL been defeated. A village with no enemies
 * on the map is never reported (nothing was ever there to clear).
 */
export function clearedVillages(enemies: readonly VillageEnemy[], defeated: ReadonlySet<string>): string[] {
  const remaining = new Map<string, number>();
  for (const e of enemies) {
    remaining.set(e.village, (remaining.get(e.village) ?? 0) + (defeated.has(e.name) ? 0 : 1));
  }
  return [...remaining.entries()].filter(([, left]) => left === 0).map(([village]) => village);
}

/** How many of a village's enemies are still standing. */
export function enemiesRemaining(enemies: readonly VillageEnemy[], village: string, defeated: ReadonlySet<string>): number {
  return enemies.filter((e) => e.village === village && !defeated.has(e.name)).length;
}
