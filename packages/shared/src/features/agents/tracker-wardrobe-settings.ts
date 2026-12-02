/**
 * Character Tracker outfit changes (#10134). With the setting on, a tracker agent sees each chat character's Wardrobe
 * outfits in `<wardrobe_options>` and may name the one a character changed into; the Engine sets the chat's pick.
 * The instruction is appended to the agent's own prompt, so it reaches the default and custom templates alike, and
 * the user may edit it like the portrait rewrite prompt.
 */
export const DEFAULT_TRACKER_WARDROBE_INSTRUCTION = [
  "Wardrobe: <wardrobe_options> lists the outfits saved for some characters and the one each wears now.",
  'Only when the latest message has one of those characters change into different clothing, add a top-level "wardrobe" array next to "presentCharacters":',
  '"wardrobe": [{ "character": "name exactly as in <wardrobe_options>", "outfit": "outfit name exactly as in <wardrobe_options>" }]',
  "Pick the outfit whose description matches what they wear now.",
  'Leave "wardrobe" out when nobody changed clothes, when the new clothing matches none of their listed outfits, or when they already wear that outfit.',
].join("\n");

/** Longest outfit description sent in `<wardrobe_options>`; longer prose is cut to keep the tracker's prompt small. */
export const TRACKER_WARDROBE_DESCRIPTION_MAX = 200;

export interface TrackerWardrobeSettings {
  /** Whether the agent may change the chat's Wardrobe outfits. */
  enabled: boolean;
  /** The instruction appended to the agent's prompt; the built-in default when blank. */
  instruction: string;
}

/** True when `value` is non-empty and differs from the built-in instruction. */
export function isCustomTrackerWardrobeInstruction(value: string): boolean {
  const trimmed = value.trim();
  return Boolean(trimmed) && trimmed !== DEFAULT_TRACKER_WARDROBE_INSTRUCTION.trim();
}

/** Saved settings keep only what differs from the defaults (off, built-in instruction). */
export function serializeTrackerWardrobeSettings(args: {
  enabled: boolean;
  instruction: string;
}): Record<string, unknown> {
  return {
    ...(args.enabled ? { changeOutfitsFromStory: true } : {}),
    ...(isCustomTrackerWardrobeInstruction(args.instruction) ? { wardrobeInstruction: args.instruction.trim() } : {}),
  };
}

export function resolveTrackerWardrobeSettings(
  settings: Record<string, unknown> | null | undefined,
): TrackerWardrobeSettings {
  const saved = typeof settings?.wardrobeInstruction === "string" ? settings.wardrobeInstruction.trim() : "";
  return {
    enabled: settings?.changeOutfitsFromStory === true,
    instruction: saved || DEFAULT_TRACKER_WARDROBE_INSTRUCTION,
  };
}

export interface TrackerWardrobeChange {
  character: string;
  outfit: string;
  /** The name as the model wrote it, when XML-unescaping changed it: matching must not prefer one over the other. */
  rawCharacter?: string;
  rawOutfit?: string;
}

/** <wardrobe_options> sends names XML-escaped; a model may echo "Raven&apos;s Coat" back. */
function unescapeXml(value: string): string {
  return value
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&(?:apos|#39);/g, "'")
    .replace(/&amp;/g, "&");
}

/** The `wardrobe` entries of a tracker result; anything malformed is dropped. */
export function readTrackerWardrobeChanges(data: unknown): TrackerWardrobeChange[] {
  if (!data || typeof data !== "object" || Array.isArray(data)) return [];
  const raw = (data as Record<string, unknown>).wardrobe;
  if (!Array.isArray(raw)) return [];
  const changes: TrackerWardrobeChange[] = [];
  for (const entry of raw) {
    if (!entry || typeof entry !== "object" || Array.isArray(entry)) continue;
    const { character, outfit } = entry as Record<string, unknown>;
    if (typeof character !== "string" || typeof outfit !== "string") continue;
    if (!character.trim() || !outfit.trim()) continue;
    const rawCharacter = character.trim();
    const rawOutfit = outfit.trim();
    const change: TrackerWardrobeChange = { character: unescapeXml(rawCharacter), outfit: unescapeXml(rawOutfit) };
    if (change.character !== rawCharacter) change.rawCharacter = rawCharacter;
    if (change.outfit !== rawOutfit) change.rawOutfit = rawOutfit;
    changes.push(change);
  }
  return changes;
}
