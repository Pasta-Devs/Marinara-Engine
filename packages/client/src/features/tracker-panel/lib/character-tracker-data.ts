import {
  CHARACTER_TRACKER_FIELDS,
  resolveCharacterTrackerFieldSettings,
  type CharacterTrackerField,
  type PresentCharacter,
} from "@marinara-engine/shared";
import { visibleText } from "./tracker-display";

const ALL_CHARACTER_TRACKER_FIELDS: ReadonlySet<CharacterTrackerField> = new Set(CHARACTER_TRACKER_FIELDS);

/**
 * Switched-off Character Tracker fields from `/agents`. Before configs load (or if the initial fetch fails),
 * every toggleable field is treated as off so disabled fields do not flash or stay visible on error (#10266).
 */
export function resolveLoadedCharacterTrackerFieldsOff(
  agentConfigs: ReadonlyArray<{ type: string; settings?: unknown }> | undefined,
): ReadonlySet<CharacterTrackerField> {
  if (!Array.isArray(agentConfigs)) return ALL_CHARACTER_TRACKER_FIELDS;
  const settings = agentConfigs.find((agent) => agent.type === "character-tracker")?.settings;
  return new Set(resolveCharacterTrackerFieldSettings(settings).fieldsOff);
}

export function getCharacterPortraitFallback(character: PresentCharacter, options?: { allowEmoji?: boolean }) {
  const emoji = options?.allowEmoji === false ? "" : character.emoji?.trim();
  if (emoji && emoji !== "?") return emoji;
  const initial = visibleText(character.name, "C").slice(0, 1).toUpperCase();
  return initial === "?" ? "C" : initial;
}

export function getCharacterFeatureKey(character: PresentCharacter, index: number) {
  const stableId = character.characterId || character.name || `character-${index}`;
  return stableId;
}

/**
 * Resolve which live tracked character a UI edit/remove/avatar action targets.
 *
 * Present-character `characterId`s are produced by the LLM character-tracker
 * agent and are not guaranteed unique — the agent prompt allows "ID or name",
 * so several present characters can share (or omit) an id. Resolving the target
 * with a plain `findIndex` by id therefore collapses every action onto the
 * first character that shares that id. Follow the same rule the other tracker
 * list mutations use (`findUniqueNamedIndex`): trust the id only when it
 * uniquely identifies one character.
 *
 * Resolution order:
 * - exactly one id match → that index (reorder-safe);
 * - the id was provided but no longer exists in live state → return -1 so the
 *   caller drops the action, matching the previous `findIndex(...) < 0` guard
 *   (the named character is gone; a positional write would hit the wrong row);
 * - a duplicate (ambiguous) or absent id → fall back to the rendered index the
 *   UI passed in.
 */
export function resolveCharacterTargetIndex(
  liveCharacters: PresentCharacter[],
  targetCharacterId: string | null | undefined,
  fallbackIndex: number,
): number {
  if (targetCharacterId) {
    let matchIndex = -1;
    let matchCount = 0;
    for (let index = 0; index < liveCharacters.length; index++) {
      if (liveCharacters[index]?.characterId === targetCharacterId) {
        matchIndex = index;
        if (++matchCount > 1) break;
      }
    }
    if (matchCount === 1) return matchIndex;
    // Named character is gone from live state — drop rather than write to whatever
    // now sits at the rendered index. Duplicate ids (matchCount > 1) fall through.
    if (matchCount === 0) return -1;
  }
  return fallbackIndex >= 0 && fallbackIndex < liveCharacters.length ? fallbackIndex : -1;
}
