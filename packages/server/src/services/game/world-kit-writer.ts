// The model writing a setting kit from the player's own setting. It starts from the
// kit the player has chosen (a starter kit, or one they have already changed), and what it writes
// is read as a kit or refused with the reasons, which are sent back once so it can correct them.
import {
  TACTICAL_ENVIRONMENTS,
  WORLD_ART_FAMILIES,
  WORLD_STARTER_KITS,
  parseWorldKit,
  type WorldKit,
  type WorldKitInput,
} from "@marinara-engine/shared";

export interface WorldKitWritingInput {
  genre: string;
  setting: string;
  tone: string;
  /** The kit to start from; the first starter kit when absent. */
  start?: WorldKitInput;
  language?: string;
}

export function buildWorldKitWritingPrompt(input: WorldKitWritingInput): { system: string; user: string } {
  const language = input.language?.trim();
  const system = [
    `You write a setting kit for a role-playing game: the words and scales used to describe a world of this kind. A world is generated later using these words, so every label must be the setting's own name for that thing.`,
    `Return one JSON object only, with exactly the keys and shape of the kit you start from. No prose, no code fences.`,
    `Rules:`,
    `- Ids are lowercase letters, digits and underscores, starting with a letter, and never repeat within one list.`,
    `- "layers" are the levels of place, outermost first. Exactly one layer has "settlements": true: the one whose places are towns, stations or camps that have a size and a market.`,
    `- "sizes" is that layer's size ladder, smallest first. "groupKinds" include everyday groups (households, shops, crews) as well as powers.`,
    `- "change.kinds" has exactly the eight keys of the kit you start from. Each label says what that kind of change looks like in this setting. Set "on" to false for a kind this setting should never have (a cozy slice of life has no crime, conflict or catastrophe). "pace" is one of still, slow, steady, quick.`,
    `- "loot" names what a won fight can drop, by rarity, as things this setting really has: a modern town drops a gift card or a first-aid kit, never an enchanted sword.`,
    `- "money" is what this setting pays in: its coins, each "value" how many of the smallest it is worth (the smallest is 1). "shop" lists everyday things this setting sells, each "price" in the smallest coin and "from" the smallest size that sells it (0 is the smallest on "sizes"); lodging or passage has "service": true.`,
    `- "elements" are what an elemental attack can be in this setting (five phases in wuxia, damage types in science fiction), each with the elements it "beats" and, for fire-like or lightning-like ones, "weather": "hot" (rain weakens it) or "charged" (rain strengthens it); an empty list means this setting has none (an ordinary modern town). "reactions" say what happens when one element hits a target that is still affected by another ("on" is the element already on the target, "with" is the new one): the reaction's name and how much harder the hit is ("times", 1 to 3). Leave both out to keep the six classic fantasy elements.`,
    `- "family" names the set of art and music the setting uses: one of ${WORLD_ART_FAMILIES.join(", ")} when one fits (a world of starships is scifi, the present day modern), or a new lowercase id of its own (letters, digits and underscores) when none does.`,
    `- "scenes" are the kinds of place a fight happens in, in this setting's words, each with "like" naming the battlefield layout its board uses: one of ${TACTICAL_ENVIRONMENTS.join(", ")}. "tiles" are this setting's words for the six kinds of tile on a tactical board (plains, forest, mountain, ruin, water, wall): rubble and cover in a city, reeds and shallows in a marsh. Leave both out to keep the engine's own battlefields and tile names.`,
    `- "cultures" describe how people are named. Never list the names themselves. Write real cultures with respect, never as caricature. An invented setting invents its own naming customs; never fall back on English or European names for a culture that is neither.`,
    `- No text may contain line breaks, square brackets or angle brackets. "summary" is at most 400 characters, each naming note at most 600.`,
    ...(language && language.toLowerCase() !== "english"
      ? [
          `- Write every label, summary and naming note in ${language}. Keep keys, ids and the pace and scale values in English.`,
        ]
      : []),
  ].join("\n");
  const user = [
    `Genre: ${input.genre}`,
    `Setting: ${input.setting}`,
    `Tone: ${input.tone}`,
    ``,
    `The kit to start from. Follow its shape and change its words to fit this setting:`,
    JSON.stringify(input.start ?? WORLD_STARTER_KITS[0]!, null, 2),
  ].join("\n");
  return { system, user };
}

/** The id every written kit has: it is the player's own, never one of the starter kits it began from. */
export const WRITTEN_WORLD_KIT_ID = "written";

/** Reads what the model wrote as a kit. The schema version and the id are the Engine's to set, never
 *  the model's: a written kit that kept a starter's id would read as that starter, unchanged. */
export function readWrittenWorldKit(data: unknown): { ok: true; kit: WorldKit } | { ok: false; issues: string[] } {
  if (!data || typeof data !== "object" || Array.isArray(data))
    return { ok: false, issues: ["kit: Not a JSON object"] };
  return parseWorldKit({ ...(data as Record<string, unknown>), schemaVersion: 1, id: WRITTEN_WORLD_KIT_ID });
}

/** The second turn after a refusal: the reasons, so the model can correct them. */
export function worldKitRepairPrompt(issues: string[]): string {
  return [
    `That kit was rejected for these reasons:`,
    ...issues.slice(0, 20).map((issue) => `- ${issue}`),
    `Return the whole corrected kit as one JSON object.`,
  ].join("\n");
}
