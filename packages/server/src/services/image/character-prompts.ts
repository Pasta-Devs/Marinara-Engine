import {
  isNativeNovelAiHost,
  stripMacroComments,
  type SceneIllustrationCharacterPrompt,
} from "@marinara-engine/shared";
import { normalizeAvatarLookupName } from "../game/npc-avatar-utils.js";
import { normalizeIllustratorAppearance, type IllustratorReferenceResolution } from "./illustrator-references.js";

/**
 * Native NovelAI per-character captions shared by the Storyboard planner and the
 * roleplay Illustrator. NovelAI V4/V4.5 accept up to 6 character captions on a
 * 5x5 grid; V5 accepts 22 on a free canvas. Both take normalized centers.
 */
export const NOVELAI_V4_MAX_CHARACTER_PROMPTS = 6;
export const NOVELAI_V5_MAX_CHARACTER_PROMPTS = 22;

const NOVELAI_CHARACTER_PROMPT_MODEL =
  /^nai-diffusion-(?:4(?:-(?:curated-preview|curated|full))?|4-5(?:-(?:curated|full))?|5(?:-(?:curated|full))?)(?:-inpainting)?$/i;
const NOVELAI_V5_MODEL = /^nai-diffusion-5(?:-(?:curated|full))?(?:-inpainting)?$/i;

function readString(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

function asRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : {};
}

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
    const url = new URL(readString(connection.baseUrl));
    return (
      url.protocol === "https:" &&
      isNativeNovelAiHost(url.hostname) &&
      isNovelAiCharacterPromptModel(readString(connection.model))
    );
  } catch {
    return false;
  }
}

/** Spread characters left-to-right, wrapping onto rows of three past the third. */
export function defaultCharacterPromptPosition(index: number, total: number): { x: number; y: number } {
  if (total <= 1) return { x: 0.5, y: 0.5 };
  if (total <= 3) return { x: (index + 1) / (total + 1), y: 0.5 };

  const columns = 3;
  const rows = Math.ceil(total / columns);
  const row = Math.floor(index / columns);
  const rowStart = row * columns;
  const rowCount = Math.min(columns, total - rowStart);
  return {
    x: (index - rowStart + 1) / (rowCount + 1),
    y: (row + 1) / (rows + 1),
  };
}

export function normalizeCharacterPromptCoordinate(value: unknown, fallback: number): number {
  const numeric = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(numeric)) return fallback;
  return Math.round(Math.min(1, Math.max(0, numeric)) * 100) / 100;
}

function matchCharacterPromptName(value: unknown, characters: string[]): string | null {
  const exact = readString(value);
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
    const entry = asRecord(rawEntry);
    const name = matchCharacterPromptName(entry.name, characters);
    const prompt = promptText(entry.prompt);
    if (!name || !prompt) continue;
    if (seen.has(name)) continue;
    seen.add(name);

    const rawPosition = asRecord(entry.position);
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

  return candidates.map((entry, index) => ({
    ...entry,
    position: entry.position ?? defaultCharacterPromptPosition(index, candidates.length),
  }));
}

/** Rules shared by every prompt writer that emits NovelAI character captions. */
export const NOVELAI_CHARACTER_PROMPT_RULES = [
  "Start each character prompt with girl, boy, or other without a number, then add the canonical character tag or visual identity traits.",
  "For interactions, use NovelAI action roles such as source#hug, target#hug, or mutual#hug in the relevant character prompts when applicable.",
  "Use negativePrompt to block traits belonging only to the other visible characters. Use an empty string when no character-specific negative is needed.",
  "position is the character's approximate normalized center: x=0 is left, x=1 is right, y=0 is top, y=1 is bottom. Keep positions consistent with camera composition and character order.",
] as const;

/**
 * Caption rules shared by the roleplay Illustrator and Professor Mari. `promptField` names where the base scene
 * prompt goes: "prompt" in the Illustrator's JSON, --prompt on Mari's command line.
 */
function novelAiCaptionRuleLines(args: { limit: number; promptField: string; verb: "return" | "send" }): string[] {
  return [
    `Never ${args.verb} more than ${args.limit} entries. If more characters are visible, keep the most important for this beat and treat the rest as unnamed background.`,
    `Keep ${args.promptField} as the base scene prompt: subject-count tags such as 1girl, 2girls, or 1boy, the shared interaction, camera, composition, environment, lighting, mood, and props. Put character-specific identity, appearance, hair, eyes, build, clothing, expression, pose, and role in that character's own prompt so traits never leak between characters.`,
    "Fixed traits come from that character's card or persona Appearance field. If the Appearance field is already written as Danbooru tags, copy those tags verbatim into the caption; if it is prose, convert it into Danbooru tags. Do not restate fixed traits in the base prompt.",
    "Clothing comes from the tracker's current outfit for that character when one is present, converted into Danbooru tags; otherwise use what the scene describes. Put the clothing tags in the caption, not the base prompt.",
    ...NOVELAI_CHARACTER_PROMPT_RULES,
  ];
}

const CHARACTER_PROMPT_SHAPE =
  '[ { "name": string, "prompt": string, "negativePrompt": string, "position": { "x": number, "y": number } } ]';

/** System-prompt block appended for the roleplay Illustrator when its image connection is native NovelAI. */
export function buildIllustratorCharacterPromptInstruction(limit: number): string {
  if (limit <= 0) return "";
  const [cap, ...rules] = novelAiCaptionRuleLines({ limit, promptField: '"prompt"', verb: "return" });
  return [
    "<illustrator_character_prompts>",
    "The image connection is NovelAI with native multi-character prompting enabled for this request.",
    `Extend the JSON you return with "characterPrompts": ${CHARACTER_PROMPT_SHAPE}.`,
    'When two or more named characters are visible, include exactly one characterPrompts entry for every name in "characters", using the exact same spelling. For zero or one visible character, return an empty characterPrompts array.',
    cap!,
    ...rules,
    "</illustrator_character_prompts>",
  ].join("\n");
}

/**
 * The same rules for Professor Mari, who sends captions as `mari images generate --character-prompts <json>`.
 * Shown by `mari images connections`, and by preview and generate, when the image connection is native NovelAI.
 */
export function buildMariCharacterPromptRules(limit: number): string[] {
  if (limit <= 0) return [];
  return [
    `This image connection is NovelAI with native multi-character prompting. When two or more named characters are visible, give each its own prompt: add --character-prompts '${CHARACTER_PROMPT_SHAPE}' with exactly one entry per visible character. For zero or one visible character, leave it out.`,
    ...novelAiCaptionRuleLines({ limit, promptField: "--prompt", verb: "send" }),
  ];
}

/** Read a prompt writer's characterPrompts field off its parsed JSON result. */
export function readCharacterPrompts(
  data: Record<string, unknown>,
  characters: string[],
  limit: number,
): SceneIllustrationCharacterPrompt[] {
  return sanitizeCharacterPrompts(data.characterPrompts, characters, limit);
}

export type CharacterAppearanceSource = { name: string; appearance: string; negativeTags?: string | null };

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
    "Card and persona Appearance fields for this chat, one line per character. Use them only for characters who are visible in the scene.",
    nativeCaptions
      ? "Fixed traits (body, face, hair, eyes, skin, markings) go verbatim into that character's caption when they are already Danbooru tags; convert prose into Danbooru tags."
      : "Use these fixed traits (body, face, hair, eyes, skin, markings) instead of the normal card appearance in the image prompt. Follow the selected image model's prompt format.",
    "Clothing and accessory tags here are the character's default outfit. The tracker's current outfit or what the scene describes overrides them; drop the default clothing tags when it does.",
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
    if (!negative && (!includeAppearance || !text)) continue;
    // An ensemble card's negatives belong to the card, so every named character on it gets them.
    const segments = (text ? splitEnsembleAppearance(text) : null) ?? [{ name: source.name.trim(), appearance: text }];
    for (const segment of segments) {
      if (!segment.name) continue;
      if (includeAppearance && segment.appearance) lines.push(`[${segment.name}] ${segment.appearance}`);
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
    ? `A "[Name] Negative tags:" line lists what that character must not be drawn with. When they are visible, copy those tags verbatim into that character's caption negativePrompt, or into the top-level "negativePrompt" when they are the only visible character, ${scope}`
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
 * - Captions survived validation: every pictured character the writer didn't caption, as before.
 * - No captions: only the cast the writer says is visible (`characters`). The resolver also selects anyone the
 *   reply mentions, which is right for references but put strangers' appearance into the picture. `characters: []`
 *   means nobody is visible (a scenery shot): nothing. A writer that didn't say (no `characters` key, mostly custom
 *   agents) keeps the resolver's whole cast, as before.
 * - When the writer already had the appearance reference and wrote no captions (a single visible character on
 *   NovelAI always lands here), it put the traits in its prompt, so a character whose tags are mostly there
 *   already is not appended again.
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
  const pictured = args.pictured ? args.resolution.requestedAppearanceNames : null;
  // Dropped captions held the writer's tags, so only an empty caption list means they went into the prompt.
  const promptTagSet = args.writerHadAppearance && !args.wroteCaptions ? new Set(promptTags(args.prompt)) : null;
  return args.resolution.appearanceSources
    .filter(({ name }) => !pictured || pictured.includes(name))
    .filter(({ appearance }) => !promptTagSet || !appearanceAlreadyInPrompt(appearance, promptTagSet))
    .map(({ name, appearance }) => `${name}'s Appearance: ${appearance}`)
    .join("\n");
}
