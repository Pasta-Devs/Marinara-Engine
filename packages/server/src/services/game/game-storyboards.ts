// Game: storyboards of a turn (#10605): the plan the model writes and its fallback, the sections and characters of each
// frame, the Illustrator prompt and the stored rows.
import type { PromptOverridesStorage } from "../storage/prompt-overrides.storage.js";
import {
  type SceneVideoPromptLimits,
  compactVideoPromptText,
  excerptIllustrationPromptForVideo,
  limitSceneVideoPromptForProvider,
} from "../video/prompt-context.js";
import { compactStoryboardAnimationPrompt } from "../video/storyboard-animation-refinement.js";
import { loadGameVideoPrompt } from "../video/game-video-prompt.js";
import { createGameStoryboardsStorage } from "../storage/game-storyboards.storage.js";
import {
  escapeXmlAttribute,
  type SceneIllustrationCharacterPrompt,
  type GameSceneVideoAspectRatio,
  type GameStoryboardStatus,
  type GameStoryboardKeyframeStatus,
  type StoryboardAnimationSuitability,
  GAME_STORYBOARD_ANIMATION_DURATION_SECONDS_MAX,
  GAME_STORYBOARD_ANIMATION_DURATION_SECONDS_MIN,
  GAME_STORYBOARD_KEYFRAME_COUNT_DEFAULT,
  GAME_STORYBOARD_KEYFRAME_COUNT_MAX,
  GAME_STORYBOARD_KEYFRAME_COUNT_MIN,
  recordOrEmpty,
  resolveGameSetupArtStylePrompt,
  normalizeAgentPromptTemplateOptions,
  GAME_STORYBOARD_PROMPT_TEMPLATE_VARIABLES,
  type GameTurnStoryboard,
  type GameTurnStoryboardKeyframe,
  type GeneratedSceneVideo,
} from "@marinara-engine/shared";
import { logger } from "../../lib/logger.js";
import { formatStoryboardFallbackSectionText, compactStoryboardFallbackBeat } from "./storyboard-planner-fallback.js";
import { normalizeAvatarLookupName, nameLookupWithoutLeadingPrefix, findCharAvatarFuzzy } from "./npc-avatar-utils.js";
import {
  NOVELAI_V5_MAX_CHARACTER_PROMPTS,
  sanitizeCharacterPrompts,
  buildStoryboardCharacterPromptInstruction,
  NOVELAI_V4_MAX_CHARACTER_PROMPTS,
} from "../image/character-prompts.js";
import { createChatsStorage } from "../storage/chats.storage.js";
import { trimmedStringOrNull } from "../../utils/large-json.js";
import { renderTemplate } from "../prompt-overrides/index.js";
import type { ChatMessage } from "../llm/base-provider.js";
import { createGalleryStorage } from "../storage/gallery.storage.js";
import { createGameSceneVideosStorage } from "../storage/game-scene-videos.storage.js";
import {
  type ChatGalleryImageRow,
  collectOmniCharacterNames,
  sceneTitleFromGalleryImage,
  buildOmniSettingLine,
  serializeGameSceneVideo,
} from "./game-scene-media.js";
import { GAME_SCENE_VIDEO_GENERATION_TIMEOUT_MS } from "./game-generation-runtime.js";
import { parseStoredJson } from "./jsonish.js";
import { addGameIllustratorAppearanceGrounding } from "./game-illustration-assets.js";
import { systemMessageWithTexts, userMessageWithTexts } from "../generation/prompt-texts.js";

type StoryboardGalleryAnimatePrompt = {
  prompt: string;
};

export async function buildStoryboardGalleryAnimatePrompt(args: {
  promptOverridesStorage: PromptOverridesStorage;
  galleryImage: ChatGalleryImageRow;
  plannedFrame: PlannedStoryboardKeyframe;
  frameIndex: number;
  setupConfig: Record<string, unknown> | null;
  latestState: unknown;
  meta: Record<string, unknown>;
  artStyle: string;
  promptLimits: SceneVideoPromptLimits;
  ownerMode?: "game" | "roleplay";
  debugMode?: boolean;
}): Promise<StoryboardGalleryAnimatePrompt> {
  const sourceDescription = `storyboard keyframe ${args.frameIndex + 1} (${args.galleryImage.id})`;
  const configuredVideoTemplates =
    args.ownerMode === "roleplay"
      ? args.meta.roleplayStoryboardVideoPromptTemplates
      : args.meta.gameStoryboardVideoPromptTemplates;
  const configuredVideoTemplateId =
    args.ownerMode === "roleplay"
      ? args.meta.roleplayStoryboardVideoPromptTemplateId
      : args.meta.gameStoryboardVideoPromptTemplateId;
  const narrationSummary = compactStoryboardAnimationPrompt(args.plannedFrame.narrationBeat);
  if (!narrationSummary) {
    throw new Error("Storyboard keyframe is missing its planned animation prompt.");
  }
  const characterNames =
    args.plannedFrame.characters.length > 0
      ? args.plannedFrame.characters
      : collectOmniCharacterNames(args.meta, args.latestState);

  const promptDraft = await loadGameVideoPrompt({
    promptOverridesStorage: args.promptOverridesStorage,
    meta: args.meta,
    customTemplates: configuredVideoTemplates,
    templateId: typeof configuredVideoTemplateId === "string" ? configuredVideoTemplateId : null,
    debugMode: args.debugMode,
    ctx: {
      sceneTitle: compactVideoPromptText(
        args.plannedFrame.title || sceneTitleFromGalleryImage(args.galleryImage),
        args.promptLimits.title,
      ),
      narrationSummary,
      illustrationPrompt:
        excerptIllustrationPromptForVideo(args.galleryImage.prompt, args.promptLimits.illustrationPrompt) ||
        `Use the supplied first-frame storyboard illustration for ${sourceDescription}.`,
      charactersLine: characterNames.length
        ? characterNames.join(", ")
        : "preserve any visible characters from the reference image",
      settingLine: buildOmniSettingLine(args.setupConfig, args.latestState, args.meta, args.promptLimits.artStyle),
      artStyleLine:
        compactVideoPromptText(args.artStyle, args.promptLimits.artStyle) || "match the supplied illustration",
      durationSeconds: args.plannedFrame.durationSeconds,
      aspectRatio: args.plannedFrame.aspectRatio,
      sourceIllustrationLine: `Use ${sourceDescription} as the first frame/reference image.`,
    },
  });
  return { prompt: limitSceneVideoPromptForProvider(promptDraft, args.promptLimits.finalPrompt) };
}

const GAME_STORYBOARD_STALE_RENDER_MS = GAME_SCENE_VIDEO_GENERATION_TIMEOUT_MS * 2;

const GAME_STORYBOARD_STALE_RENDER_ERROR =
  "Storyboard rendering was interrupted before completion. Generate it again to retry.";

type GameTurnStoryboardRow = NonNullable<
  Awaited<ReturnType<ReturnType<typeof createGameStoryboardsStorage>["getById"]>>
>;

type PlannedStoryboardKeyframe = {
  title: string;
  sectionStartIndex: number | null;
  sectionEndIndex: number | null;
  anchorQuote: string;
  anchorKind: StoryboardAnchorKind | "";
  narrationBeat: string;
  mangaPanelPrompt: string;
  imagePrompt: string;
  videoPrompt: string;
  characters: string[];
  characterPrompts: SceneIllustrationCharacterPrompt[];
  continuityNotes: string;
  cameraMotion: string;
  transitionHint: string;
  durationSeconds: number;
  aspectRatio: GameSceneVideoAspectRatio;
};

export type PlannedStoryboard = {
  title: string;
  summary: string;
  keyframes: PlannedStoryboardKeyframe[];
};

type StoryboardAnchorKind = "narration" | "dialogue" | "readable" | "system" | "user" | "assistant";

type StoryboardSourceSection = {
  index: number;
  kind: StoryboardAnchorKind;
  speaker?: string | null;
  content: string;
};

const STORYBOARD_STATUSES = new Set<GameStoryboardStatus>([
  "planning",
  "rendering_images",
  "rendering_videos",
  "complete",
  "partial",
  "failed",
]);

const STORYBOARD_KEYFRAME_STATUSES = new Set<GameStoryboardKeyframeStatus>([
  "planned",
  "rendering_image",
  "image_complete",
  "rendering_video",
  "complete",
  "failed",
]);

const STORYBOARD_ANCHOR_KINDS = new Set<StoryboardAnchorKind>([
  "narration",
  "dialogue",
  "readable",
  "system",
  "user",
  "assistant",
]);

const STORYBOARD_ANIMATION_SUITABILITY = new Set<StoryboardAnimationSuitability>([
  "suitable",
  "simplify",
  "subtle",
  "regenerate",
]);

function chatGalleryImageUrl(image: ChatGalleryImageRow, fallbackChatId: string): string {
  const parts = image.filePath.replace(/\\/g, "/").split("/").filter(Boolean);
  const ownerChatId = parts.length > 1 ? parts[0]! : fallbackChatId;
  const filename = parts[parts.length - 1] ?? image.filePath;
  return `/api/gallery/file/${encodeURIComponent(ownerChatId)}/${encodeURIComponent(filename)}`;
}

function normalizeStoryboardStatus(value: string): GameStoryboardStatus {
  return STORYBOARD_STATUSES.has(value as GameStoryboardStatus) ? (value as GameStoryboardStatus) : "failed";
}

function normalizeStoryboardKeyframeStatus(value: string): GameStoryboardKeyframeStatus {
  return STORYBOARD_KEYFRAME_STATUSES.has(value as GameStoryboardKeyframeStatus)
    ? (value as GameStoryboardKeyframeStatus)
    : "failed";
}

function normalizeStoryboardAnimationSuitability(value: string): StoryboardAnimationSuitability | "" {
  return STORYBOARD_ANIMATION_SUITABILITY.has(value as StoryboardAnimationSuitability)
    ? (value as StoryboardAnimationSuitability)
    : "";
}

function storyboardStaleRenderCutoff(): string {
  return new Date(Date.now() - GAME_STORYBOARD_STALE_RENDER_MS).toISOString();
}

/**
 * Process-start timestamp: any storyboard still "in progress" from BEFORE this moment belongs to a
 * previous (crashed) process, no matter how recently it was updated. Each chat is recovered on its
 * first storyboard read, before anything is listed: a startup-wide sweep would make the lazy store
 * (#5592) load every chat's storyboards.
 */
const storyboardBootRecoveryCutoff = new Date().toISOString();

export function storyboardRecoveryCutoff(): string {
  const stale = storyboardStaleRenderCutoff();
  return stale > storyboardBootRecoveryCutoff ? stale : storyboardBootRecoveryCutoff;
}

export async function recoverStaleGameStoryboards(
  storyboards: ReturnType<typeof createGameStoryboardsStorage>,
  cutoffUpdatedAt: string,
  context: string,
  chatId?: string,
) {
  try {
    const recovered = await storyboards.failInProgressUpdatedBefore(
      cutoffUpdatedAt,
      GAME_STORYBOARD_STALE_RENDER_ERROR,
      chatId,
    );
    if (recovered > 0) {
      logger.warn("[game/storyboard] marked %d stale storyboard render job(s) failed during %s", recovered, context);
    }
  } catch (err) {
    logger.warn(err, "[game/storyboard] failed to recover stale storyboard render jobs during %s", context);
  }
}

function normalizeStoryboardAspectRatio(
  value: unknown,
  fallback: GameSceneVideoAspectRatio,
): GameSceneVideoAspectRatio {
  return value === "9:16" || value === "16:9" ? value : fallback;
}

function clampStoryboardDuration(value: number): number {
  return Math.min(
    GAME_STORYBOARD_ANIMATION_DURATION_SECONDS_MAX,
    Math.max(GAME_STORYBOARD_ANIMATION_DURATION_SECONDS_MIN, Math.trunc(value)),
  );
}

export function normalizeStoryboardDuration(value: unknown, fallback: number): number {
  const parsed = typeof value === "number" ? value : Number.parseInt(String(value ?? ""), 10);
  return Number.isFinite(parsed) ? clampStoryboardDuration(parsed) : clampStoryboardDuration(fallback);
}

export function normalizeStoryboardKeyframeCount(
  value: unknown,
  fallback = GAME_STORYBOARD_KEYFRAME_COUNT_DEFAULT,
): number {
  const parsed = typeof value === "number" ? value : Number.parseInt(String(value ?? ""), 10);
  return Number.isFinite(parsed)
    ? Math.min(GAME_STORYBOARD_KEYFRAME_COUNT_MAX, Math.max(GAME_STORYBOARD_KEYFRAME_COUNT_MIN, Math.trunc(parsed)))
    : fallback;
}

/** One line of text; `max` is for what a planner writes and labels, never for what a model reads. */
export function compactStoryboardText(value: unknown, max = Infinity): string {
  const text = typeof value === "string" ? value.trim().replace(/\s+/g, " ") : "";
  return text.length > max ? `${text.slice(0, max - 1).trim()}...` : text;
}

export function compactStoryboardSourceNarration(value: string): string {
  return value
    .replace(/\r\n/g, "\n")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

function normalizeStoryboardAnchorKind(value: unknown): StoryboardAnchorKind | "" {
  const text = typeof value === "string" ? value.trim().toLowerCase() : "";
  return STORYBOARD_ANCHOR_KINDS.has(text as StoryboardAnchorKind) ? (text as StoryboardAnchorKind) : "";
}

function normalizeStoryboardSourceSectionKind(value: unknown): StoryboardAnchorKind {
  return normalizeStoryboardAnchorKind(value) || "narration";
}

export function normalizeStoryboardSections(rawSections: unknown, sourceNarration: string): StoryboardSourceSection[] {
  const sections = Array.isArray(rawSections)
    ? rawSections
        .map((raw): StoryboardSourceSection | null => {
          const section = recordOrEmpty(raw);
          const parsedIndex =
            typeof section.index === "number" ? section.index : Number.parseInt(String(section.index ?? ""), 10);
          if (!Number.isFinite(parsedIndex)) return null;
          const index = Math.trunc(parsedIndex);
          if (index < 0 || index > 1000) return null;
          const content = compactStoryboardText(section.content);
          if (!content) return null;
          return {
            index,
            kind: normalizeStoryboardSourceSectionKind(section.kind),
            speaker: compactStoryboardText(section.speaker) || null,
            content,
          };
        })
        .filter((section): section is StoryboardSourceSection => Boolean(section))
    : [];

  const deduped = new Map<number, StoryboardSourceSection>();
  for (const section of sections.sort((a, b) => a.index - b.index)) {
    if (!deduped.has(section.index)) deduped.set(section.index, section);
  }
  if (deduped.size > 0) return Array.from(deduped.values()).slice(0, 160);

  const paragraphs = sourceNarration
    .split(/\n{2,}/)
    .map((part) => compactStoryboardText(part))
    .filter(Boolean);
  const fallbackSections = (paragraphs.length > 0 ? paragraphs : [compactStoryboardText(sourceNarration)])
    .filter(Boolean)
    .map((content, index) => ({
      index,
      kind: "narration" as const,
      content,
    }));
  return fallbackSections.slice(0, 160);
}

export function buildStoryboardSectionsBlock(sections: StoryboardSourceSection[]): string {
  if (sections.length === 0) return "<turn_sections>\n</turn_sections>";
  const rows = sections.map((section) => {
    const speaker = section.speaker ? ` speaker="${escapeXmlAttribute(section.speaker)}"` : "";
    return `<section index="${section.index}" kind="${section.kind}"${speaker}>${escapeXmlAttribute(
      section.content,
    )}</section>`;
  });
  return `<turn_sections>\n${rows.join("\n")}\n</turn_sections>`;
}

function normalizeStoryboardSectionIndex(value: unknown, sections: StoryboardSourceSection[]): number | null {
  const parsed = typeof value === "number" ? value : Number.parseInt(String(value ?? ""), 10);
  if (!Number.isFinite(parsed)) return null;
  const index = Math.trunc(parsed);
  if (index < 0) return null;
  if (sections.length === 0) return index;
  const sorted = sections.map((section) => section.index).sort((a, b) => a - b);
  if (sorted.includes(index)) return index;
  if (index <= sorted[0]!) return sorted[0]!;
  if (index >= sorted[sorted.length - 1]!) return sorted[sorted.length - 1]!;
  return sorted.reduce((best, candidate) => (Math.abs(candidate - index) < Math.abs(best - index) ? candidate : best));
}

export function storyboardSectionsForRange(
  sections: StoryboardSourceSection[],
  startIndex: number | null,
  endIndex: number | null,
): StoryboardSourceSection[] {
  if (startIndex == null || endIndex == null) return [];
  const start = Math.min(startIndex, endIndex);
  const end = Math.max(startIndex, endIndex);
  return sections.filter((section) => section.index >= start && section.index <= end);
}

function storyboardSectionText(section: StoryboardSourceSection): string {
  return formatStoryboardFallbackSectionText(section.content, section.speaker);
}

function dominantStoryboardSectionKind(sections: StoryboardSourceSection[]): StoryboardAnchorKind | "" {
  const counts = new Map<StoryboardAnchorKind, number>();
  for (const section of sections) counts.set(section.kind, (counts.get(section.kind) ?? 0) + 1);
  let best: StoryboardAnchorKind | "" = "";
  let bestCount = 0;
  for (const [kind, count] of counts.entries()) {
    if (count > bestCount) {
      best = kind;
      bestCount = count;
    }
  }
  return best;
}

function parseStoryboardCharacters(value: unknown): string[] {
  if (Array.isArray(value)) {
    return Array.from(
      new Set(value.map((item) => (typeof item === "string" ? item.trim() : "")).filter(Boolean)),
    ).slice(0, 8);
  }
  if (typeof value === "string") {
    return Array.from(
      new Set(
        value
          .split(/[,;\n]/)
          .map((item) => item.trim())
          .filter(Boolean),
      ),
    ).slice(0, 8);
  }
  return [];
}

function storyboardSourceMentionsCharacter(sourceNarration: string, name: string): boolean {
  const cleanName = name.trim();
  if (!cleanName) return false;
  const escapedName = cleanName.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return new RegExp(`(^|[^\\p{L}\\p{N}])${escapedName}([^\\p{L}\\p{N}]|$)`, "iu").test(sourceNarration);
}

function storyboardMentionAliases(name: string): string[] {
  const normalizedName = normalizeAvatarLookupName(name);
  return Array.from(new Set([normalizedName, nameLookupWithoutLeadingPrefix(normalizedName)])).filter(Boolean);
}

function storyboardMentionAliasOwners(characterNames: string[]): Map<string, Set<string>> {
  const owners = new Map<string, Set<string>>();
  for (const name of characterNames) {
    const normalizedName = normalizeAvatarLookupName(name);
    if (!normalizedName) continue;
    for (const alias of storyboardMentionAliases(name)) {
      const aliasOwners = owners.get(alias) ?? new Set<string>();
      aliasOwners.add(normalizedName);
      owners.set(alias, aliasOwners);
    }
  }
  return owners;
}

function storyboardNormalizedMentionIndex(text: string, name: string, aliasOwners: Map<string, Set<string>>): number {
  const normalizedText = ` ${normalizeAvatarLookupName(text.replace(/['\u2019]s\b/giu, ""))} `;
  if (!normalizedText.trim()) return -1;
  let bestIndex = -1;
  const normalizedName = normalizeAvatarLookupName(name);
  // Visibility matching must not use per-word fuzzy aliases: color words like
  // "amber", "blue", and "violet" can otherwise promote old slime NPCs.
  // A shortened leading-prefix alias must also identify only one roster entry;
  // otherwise "Grish" would promote both "Old Grish" and "Young Grish".
  for (const normalizedAlias of storyboardMentionAliases(name)) {
    if (normalizedAlias !== normalizedName && (aliasOwners.get(normalizedAlias)?.size ?? 0) !== 1) continue;
    if (normalizedAlias.length < 2) continue;
    const escapedAlias = normalizedAlias.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const match = new RegExp(`(?:^| )${escapedAlias}(?= |$)`, "u").exec(normalizedText);
    if (!match) continue;
    if (bestIndex < 0 || match.index < bestIndex) bestIndex = match.index;
  }
  return bestIndex;
}

export function selectStoryboardAppearanceCharacterNames(args: {
  sourceNarration: string;
  sections: StoryboardSourceSection[];
  allowedCharacterNames: string[];
  activePersonaName?: string | null;
}): string[] {
  const sourceText = [args.sourceNarration, ...args.sections.map((section) => section.speaker ?? "")]
    .filter(Boolean)
    .join("\n");
  const activePersonaName = normalizeAvatarLookupName(args.activePersonaName ?? "");
  const aliasOwners = storyboardMentionAliasOwners(args.allowedCharacterNames);
  return args.allowedCharacterNames
    .map((name, order) => ({
      name,
      order,
      mentionIndex: storyboardNormalizedMentionIndex(sourceText, name, aliasOwners),
      isActivePersona: activePersonaName.length > 0 && normalizeAvatarLookupName(name) === activePersonaName,
    }))
    .filter((candidate) => candidate.isActivePersona || candidate.mentionIndex >= 0)
    .sort(
      (left, right) =>
        Number(right.isActivePersona) - Number(left.isActivePersona) ||
        left.mentionIndex - right.mentionIndex ||
        left.order - right.order,
    )
    .map((candidate) => candidate.name)
    .slice(0, 16);
}

function sanitizeStoryboardCharactersForRoster(
  value: unknown,
  allowedCharacterNames: string[] | undefined,
  sourceNarration: string,
): string[] {
  const characters = parseStoryboardCharacters(value);
  if (!allowedCharacterNames?.length) return characters;

  const allowed = new Set(
    allowedCharacterNames.map((name) => normalizeAvatarLookupName(name)).filter((name) => name.length > 0),
  );
  return characters.filter((name) => {
    const normalized = normalizeAvatarLookupName(name);
    return allowed.has(normalized) || storyboardSourceMentionsCharacter(sourceNarration, name);
  });
}

function reconcileStoryboardCharactersForFrame(args: {
  value: unknown;
  allowedCharacterNames: string[] | undefined;
  sourceNarration: string;
  frameText: string;
  maxCharacters?: number;
}): { characters: string[]; omittedMentionedCharacters: string[] } {
  const maxCharacters = Math.min(16, Math.max(1, Math.trunc(args.maxCharacters ?? 8)));
  const characters = sanitizeStoryboardCharactersForRoster(
    args.value,
    args.allowedCharacterNames,
    args.sourceNarration,
  );
  const result: string[] = [];
  const seen = new Set<string>();
  const addCharacter = (name: string): void => {
    const normalized = normalizeAvatarLookupName(name);
    if (!normalized || seen.has(normalized) || result.length >= maxCharacters) return;
    seen.add(normalized);
    result.push(name);
  };

  for (const name of characters) addCharacter(name);

  const aliasOwners = storyboardMentionAliasOwners(args.allowedCharacterNames ?? []);
  const mentionedAllowed = (args.allowedCharacterNames ?? [])
    .map((name) => ({ name, index: storyboardNormalizedMentionIndex(args.frameText, name, aliasOwners) }))
    .filter((entry) => entry.index >= 0)
    .sort((a, b) => a.index - b.index);

  for (const { name } of mentionedAllowed) addCharacter(name);

  const selected = new Set(result.map((name) => normalizeAvatarLookupName(name)));
  const omittedMentionedCharacters = mentionedAllowed
    .map((entry) => entry.name)
    .filter((name) => !selected.has(normalizeAvatarLookupName(name)));
  return { characters: result, omittedMentionedCharacters };
}

function appendStoryboardCharacterScopeToPrompt(
  prompt: string,
  characters: string[],
  omittedCharacters: string[],
): string {
  const cleanPrompt = prompt.trim();
  if (!characters.length) return cleanPrompt;
  const basePrompt = cleanPrompt.replace(/\s+Final visibility rule:[\s\S]*$/u, "").trim();
  const guard = [
    `Only depict these named visible characters: ${characters.join(", ")}.`,
    omittedCharacters.length
      ? `Treat these other named characters as off-screen for this keyframe: ${omittedCharacters.join(", ")}.`
      : "",
  ]
    .filter(Boolean)
    .join(" ");
  return `${basePrompt} Final visibility rule: ${guard}`.trim();
}

export function reconcileStoryboardFrameForRendering(args: {
  frame: PlannedStoryboardKeyframe;
  allowedCharacterNames: string[] | undefined;
  sourceNarration: string;
  maxVisibleCharacters: number;
}): PlannedStoryboardKeyframe {
  const basePrompt = args.frame.imagePrompt || args.frame.mangaPanelPrompt || args.frame.narrationBeat;
  const frameText = [args.frame.title, args.frame.imagePrompt, args.frame.mangaPanelPrompt, args.frame.narrationBeat]
    .filter(Boolean)
    .join("\n");
  const reconciledCharacters = reconcileStoryboardCharactersForFrame({
    value: args.frame.characters,
    allowedCharacterNames: args.allowedCharacterNames,
    sourceNarration: args.sourceNarration,
    frameText,
    maxCharacters: args.maxVisibleCharacters,
  });
  const scopedPrompt = appendStoryboardCharacterScopeToPrompt(
    basePrompt,
    reconciledCharacters.characters,
    reconciledCharacters.omittedMentionedCharacters,
  );
  const scopedMangaPanelPrompt = args.frame.mangaPanelPrompt
    ? appendStoryboardCharacterScopeToPrompt(
        args.frame.mangaPanelPrompt,
        reconciledCharacters.characters,
        reconciledCharacters.omittedMentionedCharacters,
      )
    : scopedPrompt;
  return {
    ...args.frame,
    imagePrompt: scopedPrompt,
    mangaPanelPrompt: scopedMangaPanelPrompt,
    characters: reconciledCharacters.characters,
    characterPrompts: sanitizeStoryboardCharacterPrompts(args.frame.characterPrompts, reconciledCharacters.characters),
  };
}

/** Plan-time sanitizer keeps up to the V5 cap; render time trims to the actual model's limit. */
function sanitizeStoryboardCharacterPrompts(
  value: unknown,
  characters: string[],
  limit = NOVELAI_V5_MAX_CHARACTER_PROMPTS,
): SceneIllustrationCharacterPrompt[] {
  return sanitizeCharacterPrompts(value, characters, limit);
}

function storyboardCharacterPromptIdentity(name: string): string {
  return name
    .replace(/[-_]+$/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

export function resolveStoryboardCharacterPromptsForImage(args: {
  prompts: SceneIllustrationCharacterPrompt[];
  characters: string[];
  characterDescriptions: Map<string, string>;
  includeCharacterAppearance: boolean;
  limit: number;
}): SceneIllustrationCharacterPrompt[] {
  if (args.characters.length === 0 || args.limit <= 0) return [];
  const promptByName = new Map(args.prompts.map((entry) => [normalizeAvatarLookupName(entry.name), entry] as const));
  const selectedCharacters = args.characters.slice(0, args.limit);

  return selectedCharacters.map((name) => {
    const existing = promptByName.get(normalizeAvatarLookupName(name));
    const identity = storyboardCharacterPromptIdentity(name);
    const appearance = args.includeCharacterAppearance
      ? compactStoryboardText(findCharAvatarFuzzy(name, args.characterDescriptions), 320)
      : "";
    const basePrompt = existing?.prompt || `character, ${identity}`;
    return {
      name,
      prompt: [basePrompt, appearance ? `appearance: ${appearance}` : ""].filter(Boolean).join(", "),
      negativePrompt: existing?.negativePrompt,
      // No position from the planner: NovelAI places the characters itself (#10018).
      ...(existing?.position ? { position: existing.position } : {}),
    };
  });
}

export function fallbackStoryboardPlan(args: {
  sourceNarration: string;
  sections: StoryboardSourceSection[];
  keyframeCount: number;
  durationSeconds: number;
  aspectRatio: GameSceneVideoAspectRatio;
  allowedCharacterNames?: string[];
  maxVisibleCharacters?: number;
}): PlannedStoryboard {
  const cleanNarration = compactStoryboardText(args.sourceNarration, 2000);
  const frameCount = normalizeStoryboardKeyframeCount(args.keyframeCount);
  const sentences = cleanNarration.split(/(?<=[.!?])\s+/).filter(Boolean);
  const chunks = Array.from({ length: frameCount }, (_, index) => {
    if (args.sections.length > 0) {
      const startPosition = Math.floor((index * args.sections.length) / frameCount);
      const endPosition = Math.max(startPosition, Math.floor(((index + 1) * args.sections.length) / frameCount) - 1);
      const sections = args.sections.slice(startPosition, endPosition + 1);
      return {
        text: sections.map(storyboardSectionText).join(" ") || cleanNarration,
        sections,
      };
    }
    const picked = sentences.filter((_, sentenceIndex) => sentenceIndex % frameCount === index).join(" ");
    return {
      text: picked || cleanNarration,
      sections: [] as StoryboardSourceSection[],
    };
  });

  return {
    title: compactStoryboardText(sentences[0] ?? "Turn storyboard", 120) || "Turn storyboard",
    summary: cleanNarration,
    keyframes: chunks.map((chunk, index) => {
      const firstSection = chunk.sections[0] ?? null;
      const lastSection = chunk.sections[chunk.sections.length - 1] ?? null;
      const beat = compactStoryboardFallbackBeat(chunk.text);
      const title = `Keyframe ${index + 1}`;
      const imagePrompt = `Manga illustration keyframe, cinematic anime panel, expressive character acting, detailed environment, dramatic lighting. ${beat}`;
      const reconciledCharacters = reconcileStoryboardCharactersForFrame({
        value: [],
        allowedCharacterNames: args.allowedCharacterNames,
        sourceNarration: args.sourceNarration,
        frameText: [title, imagePrompt, beat].join("\n"),
        maxCharacters: args.maxVisibleCharacters,
      });
      const scopedImagePrompt = appendStoryboardCharacterScopeToPrompt(
        imagePrompt,
        reconciledCharacters.characters,
        reconciledCharacters.omittedMentionedCharacters,
      );
      return {
        title,
        sectionStartIndex: firstSection?.index ?? null,
        sectionEndIndex: lastSection?.index ?? null,
        anchorQuote: compactStoryboardText(chunk.sections.map(storyboardSectionText).join(" "), 220),
        anchorKind: dominantStoryboardSectionKind(chunk.sections),
        narrationBeat: beat,
        mangaPanelPrompt: scopedImagePrompt,
        imagePrompt: scopedImagePrompt,
        videoPrompt: "",
        characters: reconciledCharacters.characters,
        characterPrompts: [],
        continuityNotes: "",
        cameraMotion: "",
        transitionHint: "",
        durationSeconds: args.durationSeconds,
        aspectRatio: args.aspectRatio,
      };
    }),
  };
}

export function sanitizeStoryboardPlan(
  raw: unknown,
  args: {
    sourceNarration: string;
    sections: StoryboardSourceSection[];
    keyframeCount: number;
    durationSeconds: number;
    aspectRatio: GameSceneVideoAspectRatio;
    allowedCharacterNames?: string[];
    maxVisibleCharacters?: number;
    narrationBeatMaxChars?: number;
  },
): PlannedStoryboard {
  const root = recordOrEmpty(raw);
  const rawKeyframes = Array.isArray(root.keyframes) ? root.keyframes : [];
  const fallback = fallbackStoryboardPlan(args);
  const keyframeCount = normalizeStoryboardKeyframeCount(args.keyframeCount);
  const frames = rawKeyframes
    .map((rawFrame, index): PlannedStoryboardKeyframe | null => {
      const frame = recordOrEmpty(rawFrame);
      const fallbackFrame = fallback.keyframes[index] ?? fallback.keyframes[0] ?? null;
      const narrationBeat = args.narrationBeatMaxChars
        ? compactStoryboardText(frame.narrationBeat, args.narrationBeatMaxChars)
        : compactStoryboardAnimationPrompt(frame.narrationBeat);
      const mangaPanelPrompt = compactStoryboardText(frame.mangaPanelPrompt, 5000);
      const imagePrompt = compactStoryboardText(frame.imagePrompt, 6500) || mangaPanelPrompt || narrationBeat;
      if (!narrationBeat && !imagePrompt) return null;
      let sectionStartIndex = normalizeStoryboardSectionIndex(frame.sectionStartIndex, args.sections);
      let sectionEndIndex = normalizeStoryboardSectionIndex(frame.sectionEndIndex, args.sections);
      if (sectionStartIndex == null && sectionEndIndex != null) sectionStartIndex = sectionEndIndex;
      if (sectionEndIndex == null && sectionStartIndex != null) sectionEndIndex = sectionStartIndex;
      if (sectionStartIndex == null && fallbackFrame) sectionStartIndex = fallbackFrame.sectionStartIndex;
      if (sectionEndIndex == null && fallbackFrame) sectionEndIndex = fallbackFrame.sectionEndIndex;
      if (sectionStartIndex != null && sectionEndIndex != null && sectionEndIndex < sectionStartIndex) {
        [sectionStartIndex, sectionEndIndex] = [sectionEndIndex, sectionStartIndex];
      }
      const coveredSections = storyboardSectionsForRange(args.sections, sectionStartIndex, sectionEndIndex);
      const anchorKind =
        normalizeStoryboardAnchorKind(frame.anchorKind) ||
        dominantStoryboardSectionKind(coveredSections) ||
        fallbackFrame?.anchorKind ||
        "";
      const anchorQuote =
        compactStoryboardText(frame.anchorQuote, 300) ||
        compactStoryboardText(coveredSections.map(storyboardSectionText).join(" "), 220) ||
        fallbackFrame?.anchorQuote ||
        "";
      const title = compactStoryboardText(frame.title, 120) || `Keyframe ${index + 1}`;
      const frameText = [title, imagePrompt, mangaPanelPrompt, narrationBeat].filter(Boolean).join("\n");
      const reconciledCharacters = reconcileStoryboardCharactersForFrame({
        value: frame.characters,
        allowedCharacterNames: args.allowedCharacterNames,
        sourceNarration: args.sourceNarration,
        frameText,
        maxCharacters: args.maxVisibleCharacters,
      });
      const scopedImagePrompt = appendStoryboardCharacterScopeToPrompt(
        imagePrompt,
        reconciledCharacters.characters,
        reconciledCharacters.omittedMentionedCharacters,
      );
      const characterPrompts = sanitizeStoryboardCharacterPrompts(
        frame.characterPrompts,
        reconciledCharacters.characters,
      );
      return {
        title,
        sectionStartIndex,
        sectionEndIndex,
        anchorQuote,
        anchorKind,
        narrationBeat,
        mangaPanelPrompt: mangaPanelPrompt || scopedImagePrompt,
        imagePrompt: scopedImagePrompt,
        videoPrompt: "",
        characters: reconciledCharacters.characters,
        characterPrompts,
        continuityNotes: "",
        cameraMotion: "",
        transitionHint: "",
        durationSeconds: normalizeStoryboardDuration(frame.durationSeconds, args.durationSeconds),
        aspectRatio: normalizeStoryboardAspectRatio(frame.aspectRatio, args.aspectRatio),
      };
    })
    .filter((frame): frame is PlannedStoryboardKeyframe => Boolean(frame))
    .slice(0, keyframeCount);

  if (frames.length < 1) return fallback;

  return {
    title: compactStoryboardText(root.title, 160) || fallback.title,
    summary: compactStoryboardText(root.summary, 2000) || fallback.summary,
    keyframes: frames,
  };
}

export function storyboardTurnNumberForMessage(
  messages: Array<{ id: string; role: string }>,
  messageId: string,
): number | null {
  let turnNumber = 0;
  for (const message of messages) {
    if (message.role === "assistant" || message.role === "narrator") turnNumber += 1;
    if (message.id === messageId) return turnNumber || null;
  }
  return null;
}

export function storyboardSlug(value: string, fallback: string): string {
  const slug = value
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60);
  return slug || fallback;
}

export async function resolveMessageContentForSwipe(
  chats: ReturnType<typeof createChatsStorage>,
  message: NonNullable<Awaited<ReturnType<ReturnType<typeof createChatsStorage>["getMessage"]>>>,
  swipeIndex: number,
): Promise<string> {
  if ((message.activeSwipeIndex ?? 0) === swipeIndex) return message.content ?? "";
  const swipes = await chats.getSwipes(message.id).catch(() => []);
  const target = swipes.find((swipe: { index?: number; content?: string }) => swipe.index === swipeIndex);
  return target?.content ?? message.content ?? "";
}

function buildStoryboardGameContextBlock(args: {
  meta: Record<string, unknown>;
  setupConfig: Record<string, unknown> | null;
  latestState: unknown;
  allowedCharacterNames?: string[];
}): string {
  const latest = recordOrEmpty(args.latestState);
  const lines = [
    `Mode: ${trimmedStringOrNull(args.meta.gameActiveState) ?? "game"}`,
    trimmedStringOrNull(latest.location) ? `Location: ${trimmedStringOrNull(latest.location)}` : "",
    trimmedStringOrNull(latest.weather) ? `Weather: ${trimmedStringOrNull(latest.weather)}` : "",
    trimmedStringOrNull(latest.time) ? `Time: ${trimmedStringOrNull(latest.time)}` : "",
    trimmedStringOrNull(args.setupConfig?.genre) ? `Genre: ${trimmedStringOrNull(args.setupConfig?.genre)}` : "",
    trimmedStringOrNull(args.setupConfig?.setting) ? `Setting: ${trimmedStringOrNull(args.setupConfig?.setting)}` : "",
    trimmedStringOrNull(args.meta.gameWorldOverview)
      ? `World: ${compactStoryboardText(args.meta.gameWorldOverview)}`
      : "",
    resolveGameSetupArtStylePrompt(args.setupConfig)
      ? `Art style: ${compactStoryboardText(resolveGameSetupArtStylePrompt(args.setupConfig))}`
      : "",
    trimmedStringOrNull(args.meta.gameImagePromptInstructions)
      ? `User image instructions: ${compactStoryboardText(args.meta.gameImagePromptInstructions)}`
      : "",
    args.allowedCharacterNames?.length
      ? `Allowed visible characters: ${compactStoryboardText(args.allowedCharacterNames.join(", "))}`
      : "",
  ].filter(Boolean);
  return `<game_context>\n${lines.join("\n")}\n</game_context>`;
}

export function buildStoryboardRoleplayContextBlock(args: {
  allowedCharacterNames?: string[];
  latestState: unknown;
  spatialBreadcrumb?: string | null;
}): string {
  const latest = recordOrEmpty(args.latestState);
  const presentCharacters = parseStoredJson<Array<Record<string, unknown>>>(latest.presentCharacters) ?? [];
  const lines = [
    "Mode: Roleplay",
    args.spatialBreadcrumb ? `Location: ${compactStoryboardText(args.spatialBreadcrumb)}` : "",
    args.allowedCharacterNames?.length
      ? `Allowed visible characters: ${compactStoryboardText(args.allowedCharacterNames.join(", "))}`
      : "",
    presentCharacters.length
      ? `Current Character Tracker state: ${compactStoryboardText(JSON.stringify(presentCharacters.slice(0, 20)))}`
      : "",
  ].filter(Boolean);
  return `<roleplay_context>\n${lines.map(escapeXmlAttribute).join("\n")}\n</roleplay_context>`;
}

async function loadStoryboardIllustratorSystemPrompt(args: {
  meta: Record<string, unknown>;
  generateVideos: boolean;
  ctx: GameStoryboardIllustratorCtx;
}): Promise<string> {
  const templates = normalizeAgentPromptTemplateOptions(args.meta.gameStoryboardPromptTemplates);
  const kindIdsValue = args.generateVideos
    ? args.meta.gameStoryboardAnimationPlannerTemplateIds
    : args.meta.gameStoryboardIllustrationPlannerTemplateIds;
  const kindIds = new Set(
    Array.isArray(kindIdsValue)
      ? kindIdsValue.filter((id): id is string => typeof id === "string" && id.trim().length > 0)
      : [],
  );
  const options = templates.filter((template) => kindIds.has(template.id));
  const selectedId = trimmedStringOrNull(
    args.generateVideos
      ? args.meta.gameStoryboardAnimationPromptTemplateId
      : args.meta.gameStoryboardIllustrationPromptTemplateId,
  );
  const selectedTemplate =
    (selectedId ? options.find((template) => template.id === selectedId) : undefined) ?? options[0];
  if (!selectedTemplate?.promptTemplate.trim()) {
    throw new Error(
      args.generateVideos
        ? "The Storyboard agent has no animation planner prompt configured."
        : "The Storyboard agent has no illustration planner prompt configured.",
    );
  }
  return renderTemplate(selectedTemplate.promptTemplate, args.ctx, [...GAME_STORYBOARD_PROMPT_TEMPLATE_VARIABLES]);
}

interface GameStoryboardIllustratorCtx extends Record<string, string | number | undefined> {
  gameContextBlock: string;
  sourceSectionsBlock: string;
  sourceNarration: string;
  keyframeCount: number;
  durationSeconds: number;
  aspectRatio: string;
}

export async function buildStoryboardIllustratorMessages(args: {
  meta: Record<string, unknown>;
  setupConfig: Record<string, unknown> | null;
  latestState: unknown;
  sourceNarration: string;
  sections: StoryboardSourceSection[];
  keyframeCount: number;
  durationSeconds: number;
  aspectRatio: GameSceneVideoAspectRatio;
  generateVideos: boolean;
  allowedCharacterNames?: string[];
  maxVisibleCharacters?: number;
  structuredCharacterPrompts?: boolean;
  /** NovelAI caption limit for the image model (V5 22, V4/4.5 6); used with `structuredCharacterPrompts`. */
  characterPromptLimit?: number;
  characterAppearanceContextBlock?: string | null;
}): Promise<{ systemPrompt: string; messages: ChatMessage[] }> {
  const gameContextBlock = buildStoryboardGameContextBlock({
    meta: args.meta,
    setupConfig: args.setupConfig,
    latestState: args.latestState,
    allowedCharacterNames: args.allowedCharacterNames,
  });
  const sourceSectionsBlock = buildStoryboardSectionsBlock(args.sections);
  const sourceNarrationBlock =
    args.sections.length > 0
      ? "<gm_turn_narration>\nUse the ordered <turn_sections> block above as the full GM turn narration source.\n</gm_turn_narration>"
      : `<gm_turn_narration>\n${args.sourceNarration}\n</gm_turn_narration>`;
  const promptCtx: GameStoryboardIllustratorCtx = {
    gameContextBlock,
    sourceSectionsBlock,
    sourceNarration: args.sourceNarration,
    keyframeCount: args.keyframeCount,
    durationSeconds: args.durationSeconds,
    aspectRatio: args.aspectRatio,
  };
  const baseSystemPrompt = await loadStoryboardIllustratorSystemPrompt({
    meta: args.meta,
    generateVideos: args.generateVideos,
    ctx: promptCtx,
  });
  // The Illustrator's caption rules, solo captions included (#10018).
  const structuredCharacterPromptInstructions = args.structuredCharacterPrompts
    ? buildStoryboardCharacterPromptInstruction(args.characterPromptLimit ?? NOVELAI_V4_MAX_CHARACTER_PROMPTS)
    : "";
  const appearanceContextBlock = args.characterAppearanceContextBlock?.trim() ?? "";
  const systemPrompt = [
    addGameIllustratorAppearanceGrounding(baseSystemPrompt, appearanceContextBlock),
    structuredCharacterPromptInstructions,
  ]
    .filter(Boolean)
    .join("\n\n");
  const promptTask = args.generateVideos
    ? "Create the animation-ready storyboard JSON now."
    : "Create the illustration storyboard JSON now.";
  // A planner template can hold the turn as well, and the appearance lines stand in the system prompt.
  const texts = [
    ...args.sections.map((section) => escapeXmlAttribute(section.content)),
    args.sourceNarration,
    compactStoryboardText(args.meta.gameWorldOverview),
    ...appearanceContextBlock.split("\n"),
  ];
  return {
    systemPrompt,
    messages: [
      systemMessageWithTexts(systemPrompt, texts),
      userMessageWithTexts(
        [
          gameContextBlock,
          sourceSectionsBlock,
          sourceNarrationBlock,
          [
            promptTask,
            `Target keyframes: ${args.keyframeCount}.`,
            `Aspect ratio: ${args.aspectRatio}.`,
            "Do not include videoPrompt, cameraMotion, transitionHint, or continuityNotes fields.",
            "Remember: storyboard only this GM narration turn, not the user's next CYOA/action.",
            "Use only allowed visible characters from game_context; include a new NPC only if that exact name appears in this GM narration.",
            args.maxVisibleCharacters
              ? `Each keyframe may include at most ${args.maxVisibleCharacters} visible named characters; if more are present in the narration, choose the most important for that visual beat and treat the others as off-screen or unnamed background.`
              : "",
            "Keep each keyframe.characters exactly in sync with named visible characters in imagePrompt.",
            args.structuredCharacterPrompts
              ? "Also keep each keyframe.characterPrompts exactly in sync with keyframe.characters, solo scenes included."
              : "",
          ].join("\n"),
        ].join("\n\n"),
        texts,
      ),
    ],
  };
}

export async function serializeGameTurnStoryboard(args: {
  storyboards: ReturnType<typeof createGameStoryboardsStorage>;
  gallery: ReturnType<typeof createGalleryStorage>;
  sceneVideos: ReturnType<typeof createGameSceneVideosStorage>;
  row: GameTurnStoryboardRow;
}): Promise<GameTurnStoryboard> {
  const frames = await args.storyboards.listKeyframes(args.row.id);
  const serializedFrames: GameTurnStoryboardKeyframe[] = [];
  for (const frame of frames) {
    let image: GameTurnStoryboardKeyframe["image"] = null;
    let video: GeneratedSceneVideo | null = null;
    if (frame.chatImageId) {
      const imageRow = await args.gallery.getById(frame.chatImageId, args.row.chatId).catch(() => null);
      if (imageRow) {
        image = {
          id: imageRow.id,
          url: chatGalleryImageUrl(imageRow, args.row.chatId),
          prompt: imageRow.prompt,
          provider: imageRow.provider,
          model: imageRow.model,
          createdAt: imageRow.createdAt,
        };
      }
    }
    if (frame.sceneVideoId) {
      const videoRow = await args.sceneVideos.getById(frame.sceneVideoId, args.row.chatId).catch(() => null);
      if (videoRow) video = serializeGameSceneVideo(videoRow);
    }

    serializedFrames.push({
      id: frame.id,
      storyboardId: frame.storyboardId,
      index: frame.index,
      title: frame.title,
      sectionStartIndex: frame.sectionStartIndex ?? null,
      sectionEndIndex: frame.sectionEndIndex ?? null,
      anchorQuote: frame.anchorQuote ?? "",
      anchorKind: normalizeStoryboardAnchorKind(frame.anchorKind),
      narrationBeat: frame.narrationBeat,
      mangaPanelPrompt: frame.mangaPanelPrompt,
      imagePrompt: frame.imagePrompt,
      videoPrompt: frame.videoPrompt,
      animationSuitability: normalizeStoryboardAnimationSuitability(frame.animationSuitability),
      characters: parseStoryboardCharacters(frame.characters),
      continuityNotes: frame.continuityNotes,
      cameraMotion: frame.cameraMotion,
      transitionHint: frame.transitionHint,
      durationSeconds: frame.durationSeconds,
      aspectRatio: normalizeStoryboardAspectRatio(frame.aspectRatio, "16:9"),
      chatImageId: frame.chatImageId ?? null,
      sceneVideoId: frame.sceneVideoId ?? null,
      image,
      video,
      status: normalizeStoryboardKeyframeStatus(frame.status),
      error: frame.error ?? null,
      createdAt: frame.createdAt,
      updatedAt: frame.updatedAt,
    });
  }

  return {
    id: args.row.id,
    chatId: args.row.chatId,
    messageId: args.row.messageId,
    swipeIndex: args.row.swipeIndex,
    snapshotId: args.row.snapshotId ?? null,
    sessionNumber: args.row.sessionNumber ?? null,
    turnNumber: args.row.turnNumber ?? null,
    title: args.row.title,
    sourceNarration: args.row.sourceNarration,
    sourceNarrationHash: args.row.sourceNarrationHash,
    status: normalizeStoryboardStatus(args.row.status),
    provider: args.row.provider,
    model: args.row.model,
    directorPrompt: args.row.directorPrompt,
    error: args.row.error ?? null,
    keyframes: serializedFrames,
    createdAt: args.row.createdAt,
    updatedAt: args.row.updatedAt,
  };
}
