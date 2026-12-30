import {
  isNativeNovelAiHost,
  splitWardrobeOutfit,
  stripMacroComments,
  type AgentContext,
  type SceneIllustrationCharacterPrompt,
  recordOrEmpty,
} from "@marinara-engine/shared";
import { normalizeAvatarLookupName } from "../game/npc-avatar-utils.js";
import { normalizeIllustratorAppearance, type IllustratorReferenceResolution } from "./illustrator-references.js";
import { trimmedStringOrEmpty } from "../../utils/large-json.js";

/**
 * Native NovelAI per-character captions shared by the Storyboard planner and the
 * roleplay Illustrator. NovelAI V4/V4.5 accept up to 6 character captions on a
 * 5x5 grid; V5 accepts 22 on a free canvas. Both take normalized centers.
 */
export const NOVELAI_V4_MAX_CHARACTER_PROMPTS = 6;
export const NOVELAI_V5_MAX_CHARACTER_PROMPTS = 22;

const NOVELAI_CHARACTER_PROMPT_MODEL =
  /^nai-diffusion-(?:4(?:-(?:curated-preview|curated|full))?|4-5(?:-(?:curated|full))?|5(?:-(?:curated|full(?:-medium)?))?)(?:-inpainting)?$/i;
const NOVELAI_V5_MODEL = /^nai-diffusion-5(?:-(?:curated|full(?:-medium)?))?(?:-inpainting)?$/i;

function promptText(value: unknown): string {
  return typeof value === "string" ? value.trim().replace(/\s+/g, " ") : "";
}

/** Whether the model accepts native character captions at all (V4, V4.5, V5). */
export function isNovelAiCharacterPromptModel(model: string): boolean {
  return NOVELAI_CHARACTER_PROMPT_MODEL.test(model.trim());
}

/** Caption cap for a NovelAI model: 22 on V5, 6 on V4/V4.5 and anything unrecognised. */
export function resolveNovelAiCharacterPromptLimit(model: string): number {
  return NOVELAI_V5_MODEL.test(model.trim()) ? NOVELAI_V5_MAX_CHARACTER_PROMPTS : NOVELAI_V4_MAX_CHARACTER_PROMPTS;
}

export { isNativeNovelAiHost };

/**
 * Only a connection that talks to NovelAI's own image host receives the native
 * request body; proxies expose chat completions and would drop the captions.
 */
export function supportsNovelAiCharacterPrompts(connection: { model?: unknown; baseUrl?: unknown }): boolean {
  try {
    const url = new URL(trimmedStringOrEmpty(connection.baseUrl));
    return (
      url.protocol === "https:" &&
      isNativeNovelAiHost(url.hostname) &&
      isNovelAiCharacterPromptModel(trimmedStringOrEmpty(connection.model))
    );
  } catch {
    return false;
  }
}

export function normalizeCharacterPromptCoordinate(value: unknown, fallback: number): number {
  const numeric = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(numeric)) return fallback;
  return Math.round(Math.min(1, Math.max(0, numeric)) * 100) / 100;
}

function matchCharacterPromptName(value: unknown, characters: string[]): string | null {
  const exact = trimmedStringOrEmpty(value);
  if (characters.includes(exact)) return exact;
  const requested = normalizeAvatarLookupName(exact);
  if (!requested) return null;
  const matches = characters.filter((name) => normalizeAvatarLookupName(name) === requested);
  return matches.length === 1 ? matches[0]! : null;
}

/**
 * Validate prompt-writer output against the scene's visible-character list.
 * Unknown names, duplicates, and empty prompts are dropped; positions clamp to
 * the unit square; missing positions are filled from the default layout; the
 * result is capped at the model's caption limit.
 */
export function sanitizeCharacterPrompts(
  value: unknown,
  characters: string[],
  limit: number,
): SceneIllustrationCharacterPrompt[] {
  if (!Array.isArray(value) || characters.length === 0 || limit <= 0) return [];
  const seen = new Set<string>();
  const candidates: Array<
    Omit<SceneIllustrationCharacterPrompt, "position"> & { position?: { x: number; y: number } }
  > = [];

  for (const rawEntry of value) {
    if (candidates.length >= limit) break;
    const entry = recordOrEmpty(rawEntry);
    const name = matchCharacterPromptName(entry.name, characters);
    const prompt = promptText(entry.prompt);
    if (!name || !prompt) continue;
    if (seen.has(name)) continue;
    seen.add(name);

    const rawPosition = recordOrEmpty(entry.position);
    const hasPosition = rawPosition.x != null || rawPosition.y != null;
    candidates.push({
      name,
      prompt,
      negativePrompt: promptText(entry.negativePrompt) || undefined,
      position: hasPosition
        ? {
            x: normalizeCharacterPromptCoordinate(rawPosition.x, 0.5),
            y: normalizeCharacterPromptCoordinate(rawPosition.y, 0.5),
          }
        : undefined,
    });
  }

  // A caption without a position stays without one: NovelAI places those characters itself (#10018).
  return candidates.map(({ position, ...entry }) => (position ? { ...entry, position } : entry));
}

/** Caption rules every prompt writer that emits NovelAI character captions follows, whatever its JSON shape. */
export const NOVELAI_CHARACTER_PROMPT_RULES = [
  'Each character "prompt": start with girl, boy or other (no number), then the canonical character tag if one exists, fixed traits from the card or persona Appearance (copy Danbooru tags verbatim, convert prose to tags), the current outfit (the tracker\'s first, else what the scene describes, else the Appearance\'s "Outfit (…):" part), expression, pose and gaze.',
  "Interactions: NovelAI action roles (source#hug, target#hug, mutual#hug) in the relevant character prompts.",
  '"negativePrompt": traits that belong only to the other visible characters, or "".',
  '"position": leave it out unless the scene has a clear layout (who is left or right). Normalized center: x 0 left to 1 right, y 0 top to 1 bottom. Without positions NovelAI places the characters itself.',
] as const;

const CHARACTER_PROMPT_SHAPE =
  '[ { "name": string, "prompt": string, "negativePrompt": string, "position"?: { "x": number, "y": number } } ]';

/**
 * The caption rules for one writer (#10018): one caption per visible named character, a solo one included, so the
 * fixed traits always have a caption to go in. `charactersField` / `promptField` name where that writer keeps its
 * visible names (Mari has no list) and its base scene prompt; `none` says what to send when nobody named is visible.
 */
function novelAiCaptionRuleLines(args: {
  limit: number;
  charactersField?: string;
  promptField: string;
  none: string;
}): string[] {
  return [
    `One entry per visible named character, even when only one is visible${args.charactersField ? `, spelled exactly as in ${args.charactersField}` : ""}. No visible named character: ${args.none}. At most ${args.limit}; past that, keep the most important for this beat and treat the rest as unnamed background.`,
    `Base ${args.promptField}: subject-count tags (1girl, 2girls, 1boy), the shared interaction, camera, composition, environment, lighting, mood and props. No character's appearance or clothing.`,
    ...NOVELAI_CHARACTER_PROMPT_RULES,
  ].map((line) => `- ${line}`);
}

/** System-prompt block appended for the roleplay Illustrator when its image connection is native NovelAI. */
export function buildIllustratorCharacterPromptInstruction(limit: number): string {
  if (limit <= 0) return "";
  return [
    "<illustrator_character_prompts>",
    "The image connection is NovelAI with native character prompts.",
    `Extend the JSON with "characterPrompts": ${CHARACTER_PROMPT_SHAPE}.`,
    ...novelAiCaptionRuleLines({ limit, charactersField: '"characters"', promptField: '"prompt"', none: "return []" }),
    "</illustrator_character_prompts>",
  ].join("\n");
}

/** The same rules for a Game or Roleplay storyboard, whose keyframes each carry their own captions. */
export function buildStoryboardCharacterPromptInstruction(limit: number): string {
  if (limit <= 0) return "";
  return [
    "The image connection is NovelAI with native character prompts.",
    `Extend every keyframe with "characterPrompts": ${CHARACTER_PROMPT_SHAPE}.`,
    ...novelAiCaptionRuleLines({
      limit,
      charactersField: "keyframe.characters",
      promptField: "keyframe.imagePrompt",
      none: "return []",
    }),
  ].join("\n");
}

/**
 * The same rules for Professor Mari, who sends captions as `mari images generate --character-prompts <json>`.
 * Shown by `mari images connections`, and by preview and generate, when the image connection is native NovelAI.
 */
export function buildMariCharacterPromptRules(limit: number): string[] {
  if (limit <= 0) return [];
  return [
    `This image connection is NovelAI with native character prompts. Add --character-prompts '${CHARACTER_PROMPT_SHAPE}'.`,
    ...novelAiCaptionRuleLines({
      limit,
      promptField: "--prompt",
      none: "leave --character-prompts out",
    }),
  ];
}

/** Read a prompt writer's characterPrompts field off its parsed JSON result. */
/**
 * How many captions to read from the writer's answer: what the connection that draws takes. One without native captions
 * still gets those written for the other connection of the request, as generateImage adds them to its prompt.
 */
export function writtenCaptionLimit(
  drawing: Parameters<typeof supportsNovelAiCharacterPrompts>[0],
  ...others: Array<Parameters<typeof supportsNovelAiCharacterPrompts>[0]>
): number {
  const connection = [drawing, ...others].find(supportsNovelAiCharacterPrompts);
  return connection ? resolveNovelAiCharacterPromptLimit(String(connection.model ?? "")) : 0;
}

export function readCharacterPrompts(
  data: Record<string, unknown>,
  characters: string[],
  limit: number,
): SceneIllustrationCharacterPrompt[] {
  return sanitizeCharacterPrompts(data.characterPrompts, characters, limit);
}

export type CharacterAppearanceSource = {
  name: string;
  appearance: string;
  /** The chat's worn outfit, `Outfit (<name>): …`, given its own line in the writer's reference (#10061). */
  outfit?: string | null;
  negativeTags?: string | null;
};

/**
 * Per-character image-prompt appearance overrides (#7053), keyed by character id
 * and carried on `AgentContext.memory`. Built by the generate/retry routes from
 * each card's enabled, non-empty `extensions.imageAppearance`.
 */
export const IMAGE_APPEARANCE_OVERRIDES_MEMORY_KEY = "_illustratorImageAppearanceOverrides";

/**
 * Reads one entity's normalized image-prompt appearance override. Returns null
 * when it has no override, so callers fall back to the normal appearance.
 * Normalization keeps macro-stripping and whitespace handling identical to the normal
 * appearance path (the shared helper is trim-only).
 */
export function readIllustratorImageAppearanceOverride(
  memory: Record<string, unknown> | undefined,
  entityId: string | null | undefined,
): string | null {
  if (!entityId) return null;
  const overrides = memory?.[IMAGE_APPEARANCE_OVERRIDES_MEMORY_KEY];
  if (!overrides || typeof overrides !== "object") return null;
  return normalizeIllustratorAppearance((overrides as Record<string, unknown>)[entityId]);
}

/**
 * One character's (or the persona's) entry in the prompt writer's appearance reference: the
 * image override (#7053) or else the card appearance, with the chat's worn outfit split onto its
 * own line (#10061), plus the negatives. Paths that send the override to the image model as it
 * is keep reading the plain list through `readImageAppearanceOverride`.
 */
export function buildWriterAppearanceSource(input: {
  name: string;
  memory: Record<string, unknown> | undefined;
  entityId: string | null | undefined;
  appearance: string | null | undefined;
  outfitTags: { name: string; tags: string } | null | undefined;
  outfitLine: string | null | undefined;
}): CharacterAppearanceSource {
  const base = readIllustratorImageAppearanceOverride(input.memory, input.entityId) ?? input.appearance ?? "";
  const split = splitWardrobeOutfit(base, input.outfitTags, input.outfitLine);
  return {
    name: input.name,
    appearance: split.appearance,
    outfit: split.outfit,
    negativeTags: readIllustratorImageNegativeTags(input.memory, input.entityId),
  };
}

/**
 * Who the Illustrator's prompt writer describes: each card, then the persona, as
 * `buildWriterAppearanceSource` entries. Personas are keyed by their own id, like
 * characters (#7053); it lives on memory. Both writers use it: the automatic Illustrator
 * passes the whole cast, a named `[illustrate: characters="…"]` cast passes its pick.
 */
export function buildIllustratorAppearanceSources(
  context: Pick<AgentContext, "characters" | "persona" | "memory">,
  cast: { characters: readonly AgentContext["characters"][number][]; persona: boolean } = {
    characters: context.characters,
    persona: true,
  },
): CharacterAppearanceSource[] {
  return [
    ...cast.characters.map((char) =>
      buildWriterAppearanceSource({
        name: char.name,
        memory: context.memory,
        entityId: char.id,
        appearance: char.appearance,
        outfitTags: char.wardrobeOutfitTags,
        outfitLine: char.outfit,
      }),
    ),
    ...(context.persona && cast.persona
      ? [
          buildWriterAppearanceSource({
            name: context.persona.name,
            memory: context.memory,
            entityId: personaEntityId(context.memory),
            appearance: context.persona.appearance,
            outfitTags: context.persona.wardrobeOutfitTags,
            outfitLine: context.persona.outfit,
          }),
        ]
      : []),
  ];
}

/**
 * Who has looks in the appearance reference that comes with NovelAI caption rules, which has the writer copy them into
 * the captions. Attach card appearance off, or no captions: nobody. A worn outfit alone says nothing of their looks.
 */
export function namesWithWrittenCaptionLooks(
  context: Pick<AgentContext, "characters" | "persona" | "memory">,
): Set<string> {
  if (context.memory._illustratorCaptionAppearanceReference !== true) return new Set();
  const outfits = new Set([...context.characters, context.persona].map((card) => card?.outfit?.trim() ?? ""));
  return new Set(
    buildIllustratorAppearanceSources(context)
      .filter((source) => !outfits.has(source.appearance.trim()) && source.appearance.trim() !== "")
      .map((source) => source.name.trim()),
  );
}

/**
 * Builds the override map from card infos plus an optional persona, or null when
 * nothing overrides. Personas are keyed by their own id, exactly like
 * characters, so both halves of Attach Card Appearance stay symmetric (#7053).
 */
export function buildIllustratorImageAppearanceOverrides(
  characters: Array<{ id: string; imageAppearanceOverride?: string }>,
  persona?: { id?: string | null; imageAppearanceOverride?: string } | null,
): Record<string, string> | null {
  return buildEntityTextMap(
    characters.map((character) => [character.id, character.imageAppearanceOverride]),
    persona ? [persona.id, persona.imageAppearanceOverride] : null,
  );
}

/**
 * Per-character negative image tags (#10009), keyed by entity id like the
 * appearance overrides. Only the prompt writer reads them, so a negative is
 * written once (into the right caption or the image's negative) and never
 * added again by the server.
 */
export const IMAGE_NEGATIVE_TAGS_MEMORY_KEY = "_illustratorImageNegativeTags";

export function readIllustratorImageNegativeTags(
  memory: Record<string, unknown> | undefined,
  entityId: string | null | undefined,
): string | null {
  if (!entityId) return null;
  const tags = memory?.[IMAGE_NEGATIVE_TAGS_MEMORY_KEY];
  if (!tags || typeof tags !== "object") return null;
  return normalizeIllustratorAppearance((tags as Record<string, unknown>)[entityId]);
}

export function buildIllustratorImageNegativeTags(
  characters: Array<{ id: string; imageNegativeTags?: string }>,
  persona?: { id?: string | null; imageNegativeTags?: string } | null,
): Record<string, string> | null {
  return buildEntityTextMap(
    characters.map((character) => [character.id, character.imageNegativeTags]),
    persona ? [persona.id, persona.imageNegativeTags] : null,
  );
}

function buildEntityTextMap(
  characters: Array<[string, string | undefined]>,
  persona: [string | null | undefined, string | undefined] | null,
): Record<string, string> | null {
  const entries = characters.filter((entry): entry is [string, string] => !!entry[1]);
  if (persona?.[0] && persona[1]) entries.push([persona[0], persona[1]]);
  return entries.length > 0 ? Object.fromEntries(entries) : null;
}

/** The user identity's image-map key; `_personaId` remains a persona-store id. */
export function personaEntityId(memory: Record<string, unknown> | undefined): string | null {
  const id = memory?._userIdentityId;
  if (typeof id === "string" && id) return id;
  const personaId = memory?._personaId;
  return typeof personaId === "string" && personaId ? personaId : null;
}

const ENSEMBLE_SEGMENT = /\[([^\]]+)\]\s*([^[]*)/g;

/**
 * Ensemble cards keep one Appearance block for several characters, written as
 * "[NAME] tags | [NAME] tags". Returns one segment per marker, or null when the
 * block has no markers and therefore describes a single character.
 */
export function splitEnsembleAppearance(appearance: string): CharacterAppearanceSource[] | null {
  const text = appearance.trim();
  if (!text.startsWith("[")) return null;
  const segments: CharacterAppearanceSource[] = [];
  for (const match of text.matchAll(ENSEMBLE_SEGMENT)) {
    const name = (match[1] ?? "").trim();
    const body = (match[2] ?? "")
      .replace(/^[\s,|]+/, "")
      .replace(/[\s,|]+$/, "")
      .trim();
    if (!name) continue;
    segments.push({ name, appearance: body });
  }
  return segments.length > 0 ? segments : null;
}

/**
 * Appearance reference handed to the prompt writer when Attach Card Appearance
 * is on. The writer copies fixed traits into the image prompt or matching
 * native caption, treats clothing as a default
 * the tracker or scene overrides, and ignores characters who are not visible.
 * Nothing here is appended to the image prompt by the server.
 */
export function buildCharacterAppearanceReferenceBlock(
  sources: CharacterAppearanceSource[],
  nativeCaptions = true,
): string {
  const { lines, hasNegativeTags } = characterReferenceLines(sources, true);
  if (lines.length === 0) return "";
  return [
    "<character_appearance_reference>",
    "Card and persona Appearance fields for this chat, each line starting with the character's name. Use them only for characters who are visible in the scene.",
    nativeCaptions
      ? "Fixed traits (body, face, hair, eyes, skin, markings) go verbatim into that character's caption when they are already Danbooru tags; convert prose into Danbooru tags."
      : "Use these fixed traits (body, face, hair, eyes, skin, markings) instead of the normal card appearance in the image prompt. Follow the selected image model's prompt format.",
    'Clothing and accessory tags here are the character\'s default outfit. A "[Name] Outfit (name):" line is what this chat dressed them in and replaces that character\'s default clothing. An Appearance starting with "Form (name):" is the form this chat gave them (a transformation or disguise); "Current form: name" or "Current outfit: name" only names one. The tracker\'s current outfit or what the scene describes overrides both; drop the default clothing tags when it does.',
    nativeCaptions ? "Do not repeat these traits in the base prompt." : "",
    hasNegativeTags ? characterNegativeTagsRule(nativeCaptions) : "",
    ...lines,
    "</character_appearance_reference>",
  ]
    .filter(Boolean)
    .join("\n");
}

/**
 * The negative tags alone (#10009), for a writer that gets no appearance reference: the built-in Illustrator and
 * Illustrate commands without NovelAI captions, where the server appends the appearance itself. The writer still
 * owns the negatives there, as everywhere it writes the prompt.
 */
export function buildCharacterNegativeTagsReferenceBlock(sources: CharacterAppearanceSource[]): string {
  const { lines } = characterReferenceLines(sources, false);
  if (lines.length === 0) return "";
  return [
    "<character_negative_tags>",
    "Negative image tags from the card and persona Appearance fields for this chat, one line per character. Use them only for characters who are visible in the scene.",
    characterNegativeTagsRule(false),
    ...lines,
    "</character_negative_tags>",
  ].join("\n");
}

function characterReferenceLines(
  sources: CharacterAppearanceSource[],
  includeAppearance: boolean,
): { lines: string[]; hasNegativeTags: boolean } {
  const lines: string[] = [];
  let hasNegativeTags = false;
  for (const source of sources) {
    const text = stripMacroComments(source.appearance).trim().replace(/\s+/g, " ");
    const negative = stripMacroComments(source.negativeTags ?? "")
      .trim()
      .replace(/\s+/g, " ");
    const outfit = stripMacroComments(source.outfit ?? "")
      .trim()
      .replace(/\s+/g, " ");
    if (!negative && (!includeAppearance || (!text && !outfit))) continue;
    // An ensemble card's negatives belong to the card, so every named character on it gets them.
    const segments = (text ? splitEnsembleAppearance(text) : null) ?? [{ name: source.name.trim(), appearance: text }];
    for (const segment of segments) {
      if (!segment.name) continue;
      if (includeAppearance && segment.appearance) lines.push(`[${segment.name}] ${segment.appearance}`);
      if (includeAppearance && outfit) lines.push(`[${segment.name}] ${outfit}`);
      if (negative) {
        lines.push(`[${segment.name}] Negative tags: ${negative}`);
        hasNegativeTags = true;
      }
    }
  }
  return { lines, hasNegativeTags };
}

/**
 * How the writer handles a "[Name] Negative tags:" line (#10009). The writer is their only
 * owner: the server never adds them again, so prompt grammar "off" can't send them twice. A
 * shared negative prompt applies to every character in the picture, so without native
 * captions they only go in when that character is alone.
 */
function characterNegativeTagsRule(nativeCaptions: boolean): string {
  const scope = "unless a tag directly conflicts with what the scene describes. Never put them in a positive prompt.";
  return nativeCaptions
    ? `A "[Name] Negative tags:" line lists what that character must not be drawn with. When they are visible, copy those tags verbatim into that character's caption negativePrompt, ${scope}`
    : `A "[Name] Negative tags:" line lists what that character must not be drawn with. When they are the only visible character, copy those tags verbatim into the top-level "negativePrompt" of your JSON, ${scope} When several characters are visible, leave them out of "negativePrompt", which applies to everyone, and keep those traits out of the prompt instead.`;
}

/** Keep appearance for visible characters omitted from a partial caption response. */
export function buildUncaptionedCharacterAppearanceBlock(
  sources: Array<{ name: string; appearance?: string | null }>,
  characters: string[],
  characterPrompts: SceneIllustrationCharacterPrompt[],
): string {
  const covered = new Set(characterPrompts.map((entry) => entry.name));
  const lines: string[] = [];
  for (const source of sources) {
    const appearance = stripMacroComments(source.appearance ?? "").trim();
    if (!appearance) continue;
    for (const segment of splitEnsembleAppearance(appearance) ?? [{ name: source.name, appearance }]) {
      const name = matchCharacterPromptName(segment.name, characters);
      if (!name || covered.has(name) || !segment.appearance) continue;
      const line = `${name}'s Appearance: ${segment.appearance}`;
      covered.add(name);
      lines.push(line);
    }
  }
  return lines.join("\n");
}

/** One prompt tag, compared without case, underscores, or NovelAI/SD emphasis syntax. */
function normalizePromptTag(tag: string): string {
  return tag
    .replace(/-?\d+(?:\.\d+)?::/g, "")
    .replace(/::/g, "")
    .replace(/[{}()[\]]/g, "")
    .replace(/_/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
}

function promptTags(text: string): string[] {
  return text
    .split(/[,|\n]/)
    .map(normalizePromptTag)
    .filter(Boolean);
}

/** At least half of the appearance's tags are already in the prompt. Prose rarely matches, so it is kept. */
function appearanceAlreadyInPrompt(appearance: string, prompt: Set<string>): boolean {
  // An ensemble card's "[NAME]" markers are labels, not tags.
  const tags = promptTags(appearance.replace(/\[[^\]]*\]/g, ","));
  if (tags.length === 0) return false;
  return tags.filter((tag) => prompt.has(tag)).length * 2 >= tags.length;
}

/**
 * The appearance text the server appends to an Illustrator image prompt (Attach Card Appearance).
 *
 * - Captions survived validation: every pictured character the writer didn't caption.
 * - No captions: only the cast the writer says is visible (`characters`). The resolver also selects anyone the
 *   reply mentions, which is right for references but put strangers' appearance into the picture. `characters: []`
 *   means nobody is visible (a scenery shot): nothing. A writer that didn't say (no `characters` key, mostly
 *   custom agents) keeps the resolver's whole cast.
 * - When the writer already had the appearance reference and wrote no captions anyway (it was asked for one per
 *   visible character, a solo one included), it put the traits in its prompt, so a character whose tags are mostly
 *   there already is not appended again.
 */
export function buildIllustratorAppearanceAppendix(args: {
  /** Chat cast and persona with image overrides, then the resolver's sources; read only when captions survived. */
  sources: Array<{ name: string; appearance?: string | null }>;
  /** The writer's `characters`, or null when its output had no such list. */
  pictured: string[] | null;
  characterPrompts: SceneIllustrationCharacterPrompt[];
  /** The writer's raw output had caption entries, even if validation dropped them all. */
  wroteCaptions: boolean;
  resolution: Pick<IllustratorReferenceResolution, "appearanceSources" | "requestedAppearanceNames">;
  /** The image prompt before anything is appended. */
  prompt: string;
  /** The writer got the card appearance reference (`agentAttachesCardAppearance`). */
  writerHadAppearance: boolean;
}): string {
  if (args.characterPrompts.length > 0) {
    return buildUncaptionedCharacterAppearanceBlock(args.sources, args.pictured ?? [], args.characterPrompts);
  }
  if (args.pictured?.length === 0) return "";
  const writerNames = args.pictured;
  const pictured = writerNames ? args.resolution.requestedAppearanceNames : null;
  // Dropped captions held the writer's tags, so only an empty caption list means they went into the prompt.
  const promptTagSet = args.writerHadAppearance && !args.wroteCaptions ? new Set(promptTags(args.prompt)) : null;
  const lines: string[] = [];
  for (const { name, appearance } of args.resolution.appearanceSources) {
    // An ensemble card ("[Alice] … | [Carol] …") gives only the members the writer pictured, as the caption path
    // does, even when the card itself was matched only in the reply. Naming the card itself keeps the whole block.
    const members =
      writerNames && !matchCharacterPromptName(name, writerNames)
        ? (splitEnsembleAppearance(appearance) ?? []).flatMap((segment) => {
            const member = matchCharacterPromptName(segment.name, writerNames);
            return member && segment.appearance ? [{ name: member, appearance: segment.appearance }] : [];
          })
        : [];
    if (members.length === 0 && pictured && !pictured.includes(name)) continue;
    for (const entry of members.length > 0 ? members : [{ name, appearance }]) {
      if (promptTagSet && appearanceAlreadyInPrompt(entry.appearance, promptTagSet)) continue;
      lines.push(`${entry.name}'s Appearance: ${entry.appearance}`);
    }
  }
  return lines.join("\n");
}
