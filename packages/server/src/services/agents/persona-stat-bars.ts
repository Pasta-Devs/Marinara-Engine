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
  const bars = (Array.isArray(parsed) ? parsed : []).filter(
    (bar): bar is CharacterStat =>
      isNamedTrackerRow(bar) &&
      typeof bar.value === "number" &&
      Number.isFinite(bar.value) &&
      typeof bar.max === "number" &&
      Number.isFinite(bar.max) &&
      bar.max >= 0 &&
      typeof bar.color === "string",
  );
  // An old, wholly malformed result is not an intentional deletion. Recover from the card.
  return (bars.length > 0 ? bars : configured).map((bar) => ({ ...bar }));
}
