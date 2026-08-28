export interface DoorTarget {
  mapKey: string;
  spawnName: string;
}

/**
 * Reads a door's destination from its (already-flattened, see
 * tiledProps.ts) Tiled object properties: which map it leads to, and
 * which named spawn point in that map the player should appear at.
 * Where doors lead is level *content*, not code — so a door missing one
 * of these properties is a map-authoring bug, not something to silently
 * guess around. Returns null so the caller can decide how to handle it
 * (e.g. log a warning and ignore the door) rather than transitioning
 * somewhere wrong.
 */
export function doorTargetFromProperties(props: Record<string, unknown>): DoorTarget | null {
  const mapKey = props.targetMap;
  const spawnName = props.targetSpawn;
  if (typeof mapKey !== 'string' || mapKey.length === 0) return null;
  if (typeof spawnName !== 'string' || spawnName.length === 0) return null;
  return { mapKey, spawnName };
}
