import { isNamedTrackerRow, type CharacterStat } from "@marinara-engine/shared";

/** Null is uninitialized; an array, including [], is the chat's own bar list. */
export function resolvePersonaStatBars(saved: unknown, configured: readonly CharacterStat[]): CharacterStat[] {
  let parsed = saved;
  if (typeof parsed === "string") {
    try {
      parsed = JSON.parse(parsed);
    } catch {
      parsed = null;
    }
  }
  if (Array.isArray(parsed) && parsed.length === 0) return [];
  const named = Array.isArray(parsed) ? parsed.filter(isNamedTrackerRow) : [];
  // An old, wholly malformed result is not an intentional deletion. Recover from the card.
  return (named.length > 0 ? named : configured).filter(isNamedTrackerRow).map((bar) => ({ ...bar }) as CharacterStat);
}
