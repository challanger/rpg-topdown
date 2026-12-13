/**
 * Picks the next waypoint for a wandering villager from the current node's
 * `links`. Avoids turning straight back to `previous` unless it is the only
 * way on (a dead end). `rand` is a number in [0, 1) so callers/tests control
 * the randomness.
 */
export function nextWaypoint(links: readonly string[], previous: string | undefined, rand: number): string | undefined {
  if (links.length === 0) return undefined;
  const options = links.length > 1 && previous ? links.filter((l) => l !== previous) : [...links];
  const index = Math.min(options.length - 1, Math.floor(rand * options.length));
  return options[index];
}

/** Splits a Tiled `links` property ("a,b,c") into trimmed, non-empty names. */
export function parseLinks(value: unknown): string[] {
  if (typeof value !== 'string') return [];
  return value
    .split(',')
    .map((s) => s.trim())
    .filter((s) => s.length > 0);
}
