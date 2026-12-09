/**
 * Character Tracker wardrobe changes (#10134, #10153). With the setting on, a tracker agent sees each chat character's
 * Wardrobe outfits and Forms in `<wardrobe_options>` and may name the one a character changed into, or take one off;
 * the Engine sets the chat's pick. The instruction is appended to the agent's own prompt, so it reaches the default
 * and custom templates alike, and the user may edit it like the portrait rewrite prompt.
 */
export const DEFAULT_TRACKER_WARDROBE_INSTRUCTION = [
  "Wardrobe: <wardrobe_options> lists the outfits and forms saved for some characters, and what each wears and is now.",
  'Only when the latest message changes one of those characters\' clothing or form, add a top-level "wardrobe" array next to "presentCharacters":',
  '"wardrobe": [{ "character": "name exactly as in <wardrobe_options>", "outfit": "outfit name exactly as listed", "form": "form name exactly as listed" }]',
  'Give only the keys that changed. "outfit": the outfit whose description matches what they wear now. If they change into clothing none of their outfits describe (a bathrobe after a shower), or undress, set "outfit": null and describe what they wear in their outfit field as usual.',
  '"form": set it when the story transforms them into one of their listed forms, and "form": null when they change back to their usual self.',
  'Leave "wardrobe" out when nothing changed, or when they already wear that outfit or are in that form.',
].join("\n");

/**
 * Persona Stats changes the persona's outfit and Form (#10465): the same rules and `wardrobe` array as the tracker's,
 * worded for the one persona it tracks. Its `<wardrobe_options>` lists only the persona.
 */
export const DEFAULT_PERSONA_WARDROBE_INSTRUCTION = [
  "Wardrobe: <wardrobe_options> lists the outfits and forms saved for the user's persona, and what they wear and are now.",
  'Only when the latest message changes the clothing or form of the persona, add a top-level "wardrobe" array next to "stats":',
  '"wardrobe": [{ "character": "their name exactly as in <wardrobe_options>", "outfit": "outfit name exactly as listed", "form": "form name exactly as listed" }]',
  'Give only the keys that changed. "outfit": the outfit whose description matches what they wear now. If they change into clothing none of their outfits describe (a bathrobe after a shower), or undress, set "outfit": null.',
  '"form": set it when the story transforms them into one of their listed forms, and "form": null when they change back to their usual self.',
  'Leave "wardrobe" out when nothing changed, or when they already wear that outfit or are in that form.',
].join("\n");

/** The built-in instruction for an agent: Persona Stats gets the persona's, every other the tracker's. */
export function defaultWardrobeInstructionFor(resultType: string | null | undefined): string {
  return resultType === "persona_stats_update"
    ? DEFAULT_PERSONA_WARDROBE_INSTRUCTION
    : DEFAULT_TRACKER_WARDROBE_INSTRUCTION;
}

/** Longest item description sent in `<wardrobe_options>`; longer prose is cut to keep the tracker's prompt small. */
export const TRACKER_WARDROBE_DESCRIPTION_MAX = 120;

export interface TrackerWardrobeSettings {
  /** Whether the agent may change the chat's Wardrobe outfits and Forms. */
  enabled: boolean;
  /** The instruction appended to the agent's prompt; the built-in default when blank. */
  instruction: string;
}

/** True when `value` is non-empty and differs from the built-in instruction (the tracker's unless given). */
export function isCustomTrackerWardrobeInstruction(
  value: string,
  defaultInstruction: string = DEFAULT_TRACKER_WARDROBE_INSTRUCTION,
): boolean {
  const trimmed = value.trim();
  return Boolean(trimmed) && trimmed !== defaultInstruction.trim();
}

/** Saved settings keep only what differs from the defaults (off, built-in instruction). */
export function serializeTrackerWardrobeSettings(args: {
  enabled: boolean;
  instruction: string;
  /** The agent's built-in instruction (#10465); the tracker's when absent. */
  defaultInstruction?: string;
}): Record<string, unknown> {
  return {
    ...(args.enabled ? { changeOutfitsFromStory: true } : {}),
    ...(isCustomTrackerWardrobeInstruction(args.instruction, args.defaultInstruction)
      ? { wardrobeInstruction: args.instruction.trim() }
      : {}),
  };
}

export function resolveTrackerWardrobeSettings(
  settings: Record<string, unknown> | null | undefined,
  defaultInstruction: string = DEFAULT_TRACKER_WARDROBE_INSTRUCTION,
): TrackerWardrobeSettings {
  const saved = typeof settings?.wardrobeInstruction === "string" ? settings.wardrobeInstruction.trim() : "";
  return {
    enabled: settings?.changeOutfitsFromStory === true,
    instruction: saved || defaultInstruction,
  };
}

/**
 * One character's change. A slot that is absent stays as it is; `null` takes the outfit off or ends the Form; a
 * string names the item (the Engine also reads "none" as `null`, unless the card has an item of that name).
 */
export interface TrackerWardrobeChange {
  character: string;
  outfit?: string | null;
  form?: string | null;
  /** The name as the model wrote it, when XML-unescaping changed it: matching must not prefer one over the other. */
  rawCharacter?: string;
  rawOutfit?: string;
  rawForm?: string;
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

/** A slot's value: `null` clears, a non-blank string names an item, anything else leaves the slot out. */
function readSlot(value: unknown): { name: string | null; raw?: string } | undefined {
  if (value === null) return { name: null };
  if (typeof value !== "string" || !value.trim()) return undefined;
  const raw = value.trim();
  const name = unescapeXml(raw);
  return name === raw ? { name } : { name, raw };
}

/** The `wardrobe` entries of a tracker result; anything malformed is dropped. */
export function readTrackerWardrobeChanges(data: unknown): TrackerWardrobeChange[] {
  if (!data || typeof data !== "object" || Array.isArray(data)) return [];
  const raw = (data as Record<string, unknown>).wardrobe;
  if (!Array.isArray(raw)) return [];
  const changes: TrackerWardrobeChange[] = [];
  for (const entry of raw) {
    if (!entry || typeof entry !== "object" || Array.isArray(entry)) continue;
    const fields = entry as Record<string, unknown>;
    if (typeof fields.character !== "string" || !fields.character.trim()) continue;
    const outfit = readSlot(fields.outfit);
    const form = readSlot(fields.form);
    if (!outfit && !form) continue;
    const rawCharacter = fields.character.trim();
    const change: TrackerWardrobeChange = { character: unescapeXml(rawCharacter) };
    if (change.character !== rawCharacter) change.rawCharacter = rawCharacter;
    if (outfit) {
      change.outfit = outfit.name;
      if (outfit.raw) change.rawOutfit = outfit.raw;
    }
    if (form) {
      change.form = form.name;
      if (form.raw) change.rawForm = form.raw;
    }
    changes.push(change);
  }
  return changes;
}
