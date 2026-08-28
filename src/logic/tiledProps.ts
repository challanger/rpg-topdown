export interface TiledProperty {
  name: string;
  value: unknown;
}

/**
 * Flattens a Tiled `properties` array (present on objects and on the map
 * root) into a plain key/value map. Every piece of data-driven behavior
 * in this game — which enemy kind a spawn point is, where a door leads,
 * which track a map plays — is read through this, so a bug here would
 * silently break level content without touching any "gameplay" code.
 *
 * Map-root properties in particular aren't reliably an array: Phaser's
 * Tiled JSON parser defaults a map's `.properties` to `{}` when the
 * Tiled file has no top-level `properties` key at all (as opposed to an
 * empty array) — so this has to tolerate that shape too, not just
 * undefined/array.
 */
export function propsToMap(props: TiledProperty[] | undefined): Record<string, unknown> {
  const result: Record<string, unknown> = {};
  if (Array.isArray(props)) {
    props.forEach((p) => {
      result[p.name] = p.value;
    });
  }
  return result;
}
