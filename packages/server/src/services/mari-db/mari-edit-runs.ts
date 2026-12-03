/**
 * One card Version per Professor Mari edit.
 *
 * A Mari reply often saves a card in several steps (one field, then another). Each saved step used to keep
 * the card as it was just before that step as its own Version, so one edit left a row of half-done Versions.
 * While a Mari run is open for a session, only the card's first save in that run keeps a Version (the card
 * as it was before Mari started); later saves in the same run do not. The finished card is the current card,
 * so its history reads "before Mari's edit" -> "after", the same as one deliberate Save.
 *
 * Writes outside an open run (the mari CLI on its own, a script) keep one Version per save, as before.
 */

type OpenRun = { token: symbol; snapshotted: Set<string> };

const openRuns = new Map<string, OpenRun>();

/** Opens a run for this Mari session and returns the token that closes it. A newer run replaces an older one. */
export function beginMariEditRun(sessionId: string): symbol {
  const token = Symbol("mari-edit-run");
  openRuns.set(sessionId, { token, snapshotted: new Set() });
  return token;
}

/** Closes the run, unless a newer run for the same session has replaced it. */
export function endMariEditRun(sessionId: string, token: symbol): void {
  if (openRuns.get(sessionId)?.token === token) openRuns.delete(sessionId);
}

/** Whether a save of this card in this session should keep a Version of the card first. */
export function mariEditNeedsVersion(sessionId: string, characterId: string): boolean {
  const run = openRuns.get(sessionId);
  return !run || !run.snapshotted.has(characterId);
}

/**
 * Records that these cards kept their Version in the session's open run. Called only once the save is
 * committed: a failed save rolls its Version back too, so the next save must keep one again.
 */
export function markMariEditVersioned(sessionId: string, characterIds: Iterable<string>): void {
  const run = openRuns.get(sessionId);
  if (!run) return;
  for (const id of characterIds) run.snapshotted.add(id);
}
