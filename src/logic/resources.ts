/**
 * Tutorial gates (trees named "Gate…") stay chopped down for good. Ordinary
 * trees and rocks regrow when the player exits a building (see GameScene's
 * door handling), but a gate that regrew would wall the player back into
 * an earlier tutorial section.
 */
export function isPermanentlyCleared(name: string): boolean {
  return name.startsWith('Gate');
}

/** The chopped-object names to carry across a regrow event: only the permanent ones survive. */
export function keepAfterRegrow(names: readonly string[]): string[] {
  return names.filter(isPermanentlyCleared);
}
