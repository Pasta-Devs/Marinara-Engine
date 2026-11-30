// ──────────────────────────────────────────────
// "Get a character" from an empty character picker (New character, Import, Browse online, Ask Professor Mari) can
// leave the setup page (the editor, the card browser) and come back. This remembers which picker asked and which
// characters existed then, so the first character added afterwards is picked there when the picker shows again.
// ──────────────────────────────────────────────

type PendingPick = { key: string; knownIds: ReadonlySet<string>; expiresAt: number };

// ponytail: module state, so a reload forgets it (the character is still in the library, just not picked).
// Upgrade path: keep it with the chat's setup draft if people lose picks across reloads.
const PENDING_PICK_TTL_MS = 30 * 60_000;
let pending: PendingPick | null = null;

/** Remember that the picker `key` asked for a new character while the library held `knownIds`. */
export function awaitNewCharacter(key: string, knownIds: readonly string[], now = Date.now()) {
  pending = { key, knownIds: new Set(knownIds), expiresAt: now + PENDING_PICK_TTL_MS };
}

/** The character added since picker `key` asked (the newest, when several were), if any; it is handed out once. */
export function takeNewCharacter(
  key: string,
  characters: ReadonlyArray<{ id: string; createdAt?: string | null }>,
  now = Date.now(),
): string | null {
  if (!pending) return null;
  if (pending.expiresAt <= now) {
    pending = null;
    return null;
  }
  if (pending.key !== key) return null;
  const known = pending.knownIds;
  const added = characters
    .filter((character) => !known.has(character.id))
    .sort((a, b) => String(b.createdAt ?? "").localeCompare(String(a.createdAt ?? "")))[0];
  if (!added) return null;
  pending = null;
  return added.id;
}
