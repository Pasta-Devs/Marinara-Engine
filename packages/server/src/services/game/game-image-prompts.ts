// Game: the prompts behind backgrounds, portraits and scene illustrations (#10605): background tags, the narration
// summary, the dynamic image prompt writer and NPC story profiles.
import {
  WORLD_ART_FAMILIES,
  type SceneIllustrationRequest,
  resolveGameSetupArtStylePrompt,
  extractLeadingThinkingBlocks,
  type GameNpc,
  getDefaultAgentPrompt,
  resolveAgentPromptTemplate,
} from "@marinara-engine/shared";
import { stripGmCommandTags } from "./segment-edits.js";
import type { PromptOverridesStorage } from "../storage/prompt-overrides.storage.js";
import type { ChatMessage } from "../llm/base-provider.js";
import { loadPrompt, GAME_NARRATION_SUMMARIZER, GAME_IMAGE_PROMPT_DIRECTOR } from "../prompt-overrides/index.js";
import { createConnectionsStorage } from "../storage/connections.storage.js";
import { debugJson, logger } from "../../lib/logger.js";
import type {
  GameDynamicImagePromptKind,
  GameDynamicImagePromptRequest,
  GameDynamicImagePromptGenerator,
} from "./game-asset-generation.js";
import { trimmedStringOrNull, parseJsonRecord } from "../../utils/large-json.js";
import { createChatsStorage } from "../storage/chats.storage.js";
import { type NpcStoryProfile, buildNpcStoryProfileMessages, parseNpcStoryProfiles } from "./npc-story-profile.js";
import { getGameDynamicImagePromptTimeoutMs } from "../../config/runtime-config.js";
import { findCharAvatarFuzzy } from "./npc-avatar-utils.js";
import { createAgentsStorage } from "../storage/agents.storage.js";
import { addGameIllustratorAppearanceGrounding, fitGameIllustratorAppearance } from "./game-illustration-assets.js";
import { shortenTextForWindow, userMessageWithTexts } from "../generation/prompt-texts.js";
import {
  type StoredChatRecord,
  parseJSON,
  formatGameTranscript,
  applyGameSegmentEditsForPrompt,
  isSessionConclusionMessage,
} from "./game-chat-records.js";
import {
  resolveConnection,
  resolveGameModelAccessPolicy,
  resolveStoredGameGenerationParameters,
  inheritsChatGenerationParameters,
  createGameMainProvider,
  runGameChatComplete,
  gameGenOptions,
} from "./game-generation-runtime.js";
import { normalizeJournalMatch } from "./journal.service.js";
import { findNpcRecordByName, findRecordByName, resolveNpcPortraitAppearance } from "./scene-asset-npcs.js";

// A full tag such as backgrounds:wuxia:teahouse names an existing background: every art family's
// folder, and the game's own family when its kit names one, is stripped like the folders before it,
// so its slug is never doubled.
const GENERATED_BACKGROUND_PREFIX = new RegExp(
  `^(?:backgrounds|${WORLD_ART_FAMILIES.map((family) => family.replace(/_/g, "-")).join("|")}|user|generated|illustrations|q-[a-z0-9]{6,})-+`,
);

export function generatedBackgroundSlug(value: string, family?: string): string {
  const ownFamily = family
    ?.toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  let slug = value
    .trim()
    .toLowerCase()
    .replace(/:/g, "-")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  for (;;) {
    if (GENERATED_BACKGROUND_PREFIX.test(slug)) slug = slug.replace(GENERATED_BACKGROUND_PREFIX, "");
    else if (ownFamily && slug.startsWith(`${ownFamily}-`)) slug = slug.slice(ownFamily.length + 1);
    else break;
  }
  return slug || "scene";
}

const BACKGROUND_FALLBACK_IGNORED_WORDS = new Set(["background", "backgrounds", "generated", "user"]);

const BACKGROUND_FALLBACK_HINT = /default|start|town|village|forest|field|room|interior|corridor|hall|night|day/i;

function backgroundTagScore(requested: string, candidate: string): number {
  const words = requested
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((word) => word.length > 2 && !BACKGROUND_FALLBACK_IGNORED_WORDS.has(word));
  const parts = candidate
    .toLowerCase()
    .split(/[:_-]+/)
    .filter((part) => part.length > 1);

  let score = 0;
  for (const word of words) {
    for (const part of parts) {
      if (part.includes(word) || word.includes(part)) {
        score += word.length;
        break;
      }
    }
  }
  return score;
}

export function pickFallbackBackgroundTag(
  requested: string | undefined | null,
  manifest: Record<string, { path: string }>,
): string | null {
  const tags = Object.keys(manifest).filter(
    (tag) => tag.startsWith("backgrounds:") && !tag.startsWith("backgrounds:illustrations:"),
  );
  if (tags.length === 0) return null;

  const cleaned = requested?.trim() ?? "";
  if (cleaned) {
    let bestTag: string | null = null;
    let bestScore = 0;
    for (const tag of tags) {
      const score = backgroundTagScore(cleaned, tag);
      if (score > bestScore) {
        bestScore = score;
        bestTag = tag;
      }
    }
    if (bestTag && bestScore > 0) return bestTag;
  }

  return tags.find((tag) => BACKGROUND_FALLBACK_HINT.test(tag)) ?? tags[0]!;
}

export function gameImagePromptReviewId(kind: "background" | "illustration" | "portrait", key: string): string {
  return `${kind}:${generatedBackgroundSlug(key)}`;
}

type SummarizedIllustrationPrompt = {
  title?: string;
  prompt: string;
  characters?: string[];
  reason?: string;
  slug?: string;
};

function cleanGameTurnNarration(value: string): string {
  return stripGmCommandTags(value)
    .replace(/\r\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

function compactIllustrationContext(value: unknown): string {
  return typeof value === "string" ? value.trim().replace(/\s+/g, " ") : "";
}

function cleanOptionalIllustrationString(value: unknown, maxLength: number): string | undefined {
  if (typeof value !== "string") return undefined;
  const clean = value.trim().replace(/\s+/g, " ").slice(0, maxLength);
  return clean || undefined;
}

function sanitizeIllustrationCharacters(value: unknown, fallback?: string[]): string[] | undefined {
  const raw = Array.isArray(value) ? value : fallback;
  const characters = (raw ?? [])
    .map((character) => (typeof character === "string" ? character.trim().replace(/\s+/g, " ") : ""))
    .filter(Boolean);
  return characters.length ? Array.from(new Set(characters)).slice(0, 6) : undefined;
}

function sanitizeSummarizedIllustrationPrompt(
  raw: unknown,
  fallback: SceneIllustrationRequest,
): SummarizedIllustrationPrompt | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const record = raw as Record<string, unknown>;
  const prompt = cleanOptionalIllustrationString(record.prompt, 6500);
  if (!prompt || prompt.length < 40) return null;

  const slug = cleanOptionalIllustrationString(record.slug, 80)
    ?.toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80);

  return {
    prompt,
    title: cleanOptionalIllustrationString(record.title, 160) ?? fallback.title,
    characters: sanitizeIllustrationCharacters(record.characters, fallback.characters),
    reason: cleanOptionalIllustrationString(record.reason, 300) ?? fallback.reason,
    slug: slug || fallback.slug,
  };
}

function fallbackSummarizedIllustrationPrompt(
  raw: string,
  fallback: SceneIllustrationRequest,
): SummarizedIllustrationPrompt | null {
  const prompt = raw
    .trim()
    .replace(/^```(?:json)?/i, "")
    .replace(/```$/i, "")
    .trim();
  if (prompt.length < 40) return null;
  return {
    prompt: prompt.slice(0, 6500),
    title: fallback.title,
    characters: fallback.characters,
    reason: fallback.reason,
    slug: fallback.slug,
  };
}

function mergeSummarizedIllustration(
  illustration: SceneIllustrationRequest,
  summary: SummarizedIllustrationPrompt,
): SceneIllustrationRequest {
  return {
    ...illustration,
    prompt: summary.prompt,
    ...(summary.title ? { title: summary.title } : {}),
    ...(summary.characters?.length ? { characters: summary.characters } : {}),
    ...(summary.reason ? { reason: summary.reason } : {}),
    ...(summary.slug ? { slug: summary.slug } : {}),
  };
}

export async function buildIllustrationNarrationSummaryMessages(args: {
  promptOverridesStorage?: PromptOverridesStorage;
  illustration: SceneIllustrationRequest;
  narration: string;
  state?: string | null;
  location?: string | null;
  weather?: string | null;
  timeOfDay?: string | null;
  genre?: string | null;
  setting?: string | null;
  worldOverview?: string | null;
  artStyle?: string | null;
  imagePromptInstructions?: string | null;
  characterAppearanceContextBlock?: string | null;
}): Promise<ChatMessage[]> {
  const contextLines = [
    args.state ? `Mode: ${compactIllustrationContext(args.state)}` : "",
    args.location ? `Location: ${compactIllustrationContext(args.location)}` : "",
    args.weather ? `Weather: ${compactIllustrationContext(args.weather)}` : "",
    args.timeOfDay ? `Time: ${compactIllustrationContext(args.timeOfDay)}` : "",
    args.genre ? `Genre: ${compactIllustrationContext(args.genre)}` : "",
    args.setting ? `Setting: ${compactIllustrationContext(args.setting)}` : "",
    args.worldOverview ? `World: ${compactIllustrationContext(args.worldOverview)}` : "",
    args.artStyle ? `Art style: ${compactIllustrationContext(args.artStyle)}` : "",
    args.imagePromptInstructions
      ? `User image instructions: ${compactIllustrationContext(args.imagePromptInstructions)}`
      : "",
  ].filter(Boolean);

  const currentRequest = {
    title: args.illustration.title ?? null,
    prompt: args.illustration.prompt,
    characters: args.illustration.characters ?? [],
    reason: args.illustration.reason ?? null,
    slug: args.illustration.slug ?? null,
  };
  const gameContextBlock = contextLines.length ? `<game_context>\n${contextLines.join("\n")}\n</game_context>` : "";
  const currentIllustrationRequestJson = JSON.stringify(currentRequest, null, 2);
  const completedTurnNarration = cleanGameTurnNarration(args.narration);
  const summarizerVars = {
    gameContextBlock,
    currentIllustrationRequestJson,
    completedTurnNarration,
  };
  const summarizerPrompt = args.promptOverridesStorage
    ? await loadPrompt(args.promptOverridesStorage, GAME_NARRATION_SUMMARIZER, summarizerVars)
    : GAME_NARRATION_SUMMARIZER.defaultBuilder(summarizerVars);
  const appearanceContextBlock = args.characterAppearanceContextBlock?.trim() ?? "";
  const systemPrompt = addGameIllustratorAppearanceGrounding(summarizerPrompt, appearanceContextBlock);

  return [
    {
      role: "system",
      content: systemPrompt,
    },
    userMessageWithTexts(
      [
        gameContextBlock,
        `<current_illustration_request>\n${currentIllustrationRequestJson}\n</current_illustration_request>`,
        `<completed_turn_narration>\n${completedTurnNarration}\n</completed_turn_narration>`,
        [
          "Create JSON now.",
          "prompt: detailed concrete visual description only; preserve every visually important named character, pose, expression, setting detail, and mood from the completed turn. Do not truncate mid-detail. Keep the prompt under 6500 characters.",
          "characters: only visible named characters, max 6.",
          "slug: short lowercase filename slug.",
        ].join("\n"),
      ]
        .filter(Boolean)
        .join("\n\n"),
      [
        completedTurnNarration,
        compactIllustrationContext(args.worldOverview),
        compactIllustrationContext(args.setting),
      ],
    ),
  ];
}

export async function summarizeIllustrationFromNarration(args: {
  connections: ReturnType<typeof createConnectionsStorage>;
  promptOverridesStorage?: PromptOverridesStorage;
  chat: NonNullable<StoredChatRecord>;
  meta: Record<string, unknown>;
  setupConfig: Record<string, unknown> | null;
  latestState: { location?: string | null; weather?: string | null; time?: string | null } | null;
  illustration: SceneIllustrationRequest;
  narration?: string | null;
  characterAppearanceContextBlock?: string | null;
  debugLog?: (message: string, ...args: any[]) => void;
  signal?: AbortSignal;
}): Promise<SceneIllustrationRequest> {
  const narration = args.narration?.trim();
  if (!narration) return args.illustration;

  try {
    const sceneConnId =
      (args.meta.gameSceneConnectionId as string | undefined) ||
      (args.setupConfig?.sceneConnectionId as string) ||
      null;
    const { conn, baseUrl, defaultGenerationParameters } = await resolveConnection(
      args.connections,
      sceneConnId,
      args.chat,
    );
    const parameters = resolveStoredGameGenerationParameters(args.meta, defaultGenerationParameters, {
      includeChatParameters: inheritsChatGenerationParameters({
        requestedConnectionId: sceneConnId,
        resolvedConnectionId: conn.id,
        chatConnectionId: args.chat.connectionId,
      }),
    });
    const provider = await createGameMainProvider(args.connections, conn, baseUrl);
    const options = gameGenOptions(
      conn.model ?? "",
      {
        stream: false,
        maxTokens: 3000,
        responseFormat: { type: "json_object" },
        signal: args.signal,
      },
      parameters,
      conn.provider,
    );
    const builtMessages = await buildIllustrationNarrationSummaryMessages({
      promptOverridesStorage: args.promptOverridesStorage,
      illustration: args.illustration,
      narration,
      state: typeof args.meta.gameActiveState === "string" ? args.meta.gameActiveState : null,
      location: args.latestState?.location ?? null,
      weather: args.latestState?.weather ?? null,
      timeOfDay: args.latestState?.time ?? null,
      genre: (args.setupConfig?.genre as string | undefined) ?? null,
      setting: (args.setupConfig?.setting as string | undefined) ?? null,
      worldOverview: (args.meta.gameWorldOverview as string | undefined) ?? null,
      artStyle: resolveGameSetupArtStylePrompt(args.setupConfig) || null,
      imagePromptInstructions:
        typeof args.meta.gameImagePromptInstructions === "string" ? args.meta.gameImagePromptInstructions : null,
      characterAppearanceContextBlock: args.characterAppearanceContextBlock,
    });
    const messages = fitGameIllustratorAppearance(builtMessages, args.characterAppearanceContextBlock, {
      maxContext: resolveGameModelAccessPolicy({ ...conn, parameters }).effectiveMaxContext,
      maxTokens: options.maxTokens,
    });

    args.debugLog?.(
      "[debug/game/illustration-summarizer] request model=%s narrationChars=%d promptChars=%d",
      conn.model ?? "",
      narration.length,
      args.illustration.prompt.length,
    );
    args.debugLog?.("[debug/game/illustration-summarizer] prompt messages:\n%s", debugJson(messages));

    const result = await runGameChatComplete(
      provider,
      messages,
      options,
      "Game illustration narration summarizer",
      GAME_ILLUSTRATION_SUMMARY_TIMEOUT_MS,
    );
    const extraction = extractLeadingThinkingBlocks(result.content || "", parameters?.customThinkingTags);
    const raw = extraction.content.trim();
    args.debugLog?.("[debug/game/illustration-summarizer] raw response:\n%s", raw);
    if (!raw) return args.illustration;

    let summary: SummarizedIllustrationPrompt | null = null;
    try {
      summary = sanitizeSummarizedIllustrationPrompt(parseJSON(raw), args.illustration);
    } catch {
      summary = fallbackSummarizedIllustrationPrompt(raw, args.illustration);
    }
    return summary ? mergeSummarizedIllustration(args.illustration, summary) : args.illustration;
  } catch (err) {
    logger.warn(err, "[game/illustration-summarizer] Failed to summarize narration; using existing prompt");
    return args.illustration;
  }
}

function gameDynamicImagePromptKindLabel(kind: GameDynamicImagePromptKind): string {
  switch (kind) {
    case "portrait":
      return "NPC portrait";
    case "background":
      return "location background";
    case "illustration":
      return "key-moment scene illustration";
  }
}

function compactDynamicPromptText(value: unknown): string {
  if (typeof value !== "string") return "";
  return value
    .replace(/\r\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .replace(/\s+$/gm, "")
    .trim();
}

function compactDynamicPromptLine(value: unknown): string {
  return compactDynamicPromptText(value).replace(/\s+/g, " ");
}

function dynamicPromptBlock(tag: string, lines: string[]): string {
  const clean = lines
    .map((line) => line.trim())
    .filter(Boolean)
    .slice(0, 32);
  return clean.length ? `<${tag}>\n${clean.join("\n")}\n</${tag}>` : "";
}

export function sanitizeDynamicGameImagePromptResponse(raw: string): string | null {
  const stripped = raw
    .trim()
    .replace(/^```(?:json|text)?/i, "")
    .replace(/```$/i, "")
    .trim();
  let candidate = "";
  let parsedObject = false;

  try {
    const parsed = parseJSON(stripped);
    if (typeof parsed === "string") {
      candidate = parsed;
    } else if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
      parsedObject = true;
      const record = parsed as Record<string, unknown>;
      candidate =
        compactDynamicPromptText(record.prompt) ||
        compactDynamicPromptText(record.positivePrompt) ||
        compactDynamicPromptText(record.imagePrompt);
    }
  } catch {
    const promptMatch = stripped.match(
      /["']?(?:prompt|positivePrompt|imagePrompt)["']?\s*[:=]\s*["']([\s\S]+?)["']\s*[,}]/i,
    );
    candidate = promptMatch?.[1] ?? stripped;
  }

  if (parsedObject && !candidate) return null;

  candidate = compactDynamicPromptText(candidate || stripped)
    .replace(/^(?:positive\s+prompt|prompt|image\s+prompt)\s*:\s*/i, "")
    .trim();

  if (candidate.length < 20) return null;
  return candidate;
}

export async function buildDynamicGameImagePromptMessages(args: {
  promptOverridesStorage?: PromptOverridesStorage;
  illustratorPromptTemplate?: string | null;
  request: GameDynamicImagePromptRequest;
  meta: Record<string, unknown>;
  setupConfig: Record<string, unknown> | null;
  latestState: { location?: string | null; weather?: string | null; time?: string | null } | null;
  latestTurnNarration: string | null;
}): Promise<ChatMessage[]> {
  const gameContextLines = [
    `Asset kind: ${gameDynamicImagePromptKindLabel(args.request.kind)}`,
    args.setupConfig?.genre ? `Genre: ${compactDynamicPromptLine(args.setupConfig.genre)}` : "",
    args.setupConfig?.setting ? `Setting: ${compactDynamicPromptLine(args.setupConfig.setting)}` : "",
    resolveGameSetupArtStylePrompt(args.setupConfig)
      ? `Art style: ${compactDynamicPromptLine(resolveGameSetupArtStylePrompt(args.setupConfig))}`
      : "",
    typeof args.meta.gameActiveState === "string"
      ? `Game state: ${compactDynamicPromptLine(args.meta.gameActiveState)}`
      : "",
    args.latestState?.location ? `Current location: ${compactDynamicPromptLine(args.latestState.location)}` : "",
    args.latestState?.weather ? `Weather: ${compactDynamicPromptLine(args.latestState.weather)}` : "",
    args.latestState?.time ? `Time: ${compactDynamicPromptLine(args.latestState.time)}` : "",
    typeof args.meta.gameWorldOverview === "string"
      ? `World overview: ${compactDynamicPromptLine(args.meta.gameWorldOverview)}`
      : "",
    typeof args.meta.gameImagePromptInstructions === "string" && args.meta.gameImagePromptInstructions.trim()
      ? `User image instructions: ${compactDynamicPromptLine(args.meta.gameImagePromptInstructions)}`
      : "",
  ];
  const gameContextBlock = dynamicPromptBlock("game_context", gameContextLines);
  const assetContextLines = args.request.assetContext.map(compactDynamicPromptLine);
  const assetContextBlock = dynamicPromptBlock("asset_context", [
    `Title: ${compactDynamicPromptLine(args.request.title)}`,
    ...assetContextLines,
  ]);
  const latestTurnNarration =
    args.request.kind === "background" ? cleanGameTurnNarration(args.latestTurnNarration ?? "") : "";
  const latestTurnBlock = latestTurnNarration ? `<latest_gm_turn>\n${latestTurnNarration}\n</latest_gm_turn>` : "";
  const sourcePrompt = compactDynamicPromptText(args.request.sourcePrompt);
  const vars = {
    kindLabel: gameDynamicImagePromptKindLabel(args.request.kind),
    gameContextBlock,
    assetContextBlock,
    latestTurnBlock,
    sourcePrompt,
    maxCharacters: args.request.maxCharacters,
  };
  const directorPrompt = args.promptOverridesStorage
    ? await loadPrompt(args.promptOverridesStorage, GAME_IMAGE_PROMPT_DIRECTOR, vars)
    : GAME_IMAGE_PROMPT_DIRECTOR.defaultBuilder(vars);
  const illustratorPromptTemplate = compactDynamicPromptText(args.illustratorPromptTemplate);
  const systemPrompt = illustratorPromptTemplate
    ? [
        directorPrompt,
        [
          "<selected_illustrator_prompt_template>",
          "Apply the relevant visual, content, and provider-format requirements from this selected Illustrator template. The Game Prompt Director output contract remains authoritative.",
          illustratorPromptTemplate,
          "</selected_illustrator_prompt_template>",
        ].join("\n"),
      ].join("\n\n")
    : directorPrompt;
  return [
    { role: "system", content: systemPrompt },
    userMessageWithTexts(
      [
        gameContextBlock,
        latestTurnBlock,
        assetContextBlock,
        `<draft_prompt>\n${sourcePrompt}\n</draft_prompt>`,
        [
          `Rewrite this into one positive prompt for a ${gameDynamicImagePromptKindLabel(args.request.kind)}.`,
          latestTurnBlock
            ? "Treat the latest GM turn as the primary source for the visible environment. Use the draft prompt only as supporting context, and keep the result background-only."
            : "",
        ]
          .filter(Boolean)
          .join("\n"),
      ]
        .filter(Boolean)
        .join("\n\n"),
      [
        latestTurnNarration,
        sourcePrompt,
        ...assetContextLines,
        compactDynamicPromptLine(args.meta.gameWorldOverview),
        compactDynamicPromptLine(args.setupConfig?.setting),
      ],
    ),
  ];
}

type DynamicGamePromptConnections = Pick<
  ReturnType<typeof createConnectionsStorage>,
  "getWithKey" | "listRandomPool" | "getDefaultForAgents"
>;

/** Resolve the configured dynamic-prompt text connection without silently accepting stale fallbacks. */
export async function resolveDynamicGameImagePromptConnection(args: {
  connections: DynamicGamePromptConnections;
  meta: Record<string, unknown>;
  setupConfig: Record<string, unknown> | null;
  chatConnectionId: string | null;
}) {
  const explicitConnectionId = trimmedStringOrNull(args.meta.illustratorPromptConnectionId);
  if (explicitConnectionId) {
    const resolved = await resolveConnection(args.connections, explicitConnectionId, null);
    return { ...resolved, requestedConnectionId: explicitConnectionId };
  }

  let lastError: unknown;
  const candidateIds = Array.from(
    new Set(
      [
        trimmedStringOrNull(args.meta.gameSceneConnectionId),
        trimmedStringOrNull(args.setupConfig?.sceneConnectionId),
        trimmedStringOrNull(args.chatConnectionId),
      ].filter((id): id is string => Boolean(id)),
    ),
  );
  for (const candidateId of candidateIds) {
    try {
      const resolved = await resolveConnection(args.connections, candidateId, null);
      // Report the candidate that actually resolved: a stale scene id that matches the chat
      // connection but no longer exists must not make the fallback look like the chat connection.
      return { ...resolved, requestedConnectionId: candidateId };
    } catch (err) {
      lastError = err;
    }
  }

  const defaultAgentConnection = await args.connections.getDefaultForAgents();
  if (defaultAgentConnection) {
    const resolved = await resolveConnection(args.connections, defaultAgentConnection.id, null);
    return { ...resolved, requestedConnectionId: defaultAgentConnection.id };
  }

  throw lastError instanceof Error ? lastError : new Error("No text connection configured for dynamic image prompts");
}

/** Build provider options that preserve a custom Prompt Director's output format. */
export function dynamicGameImagePromptRequestOptions(kind: GameDynamicImagePromptKind, signal?: AbortSignal) {
  return {
    stream: false,
    maxTokens: kind === "illustration" ? 3000 : 1400,
    signal,
  };
}

export function shouldUseDynamicGameImagePromptGenerator(args: {
  enabled: boolean;
  hasCustomizedIllustratorPrompt: boolean;
  hasEnabledPromptDirectorOverride: boolean;
}): boolean {
  return args.enabled || args.hasCustomizedIllustratorPrompt || args.hasEnabledPromptDirectorOverride;
}

/**
 * Asks the game's text model who the named NPCs are, from the story so far, for portraits requested before anything
 * described them. One call for all of them; a failure only leaves them undescribed, as before.
 */
export async function readNpcStoryProfiles(args: {
  names: string[];
  connections: ReturnType<typeof createConnectionsStorage>;
  chats: ReturnType<typeof createChatsStorage>;
  chat: NonNullable<StoredChatRecord>;
  meta: Record<string, unknown>;
  setupConfig: Record<string, unknown> | null;
  debugLog?: (message: string, ...args: any[]) => void;
  signal?: AbortSignal;
}): Promise<Map<string, NpcStoryProfile>> {
  if (args.names.length === 0) return new Map();
  try {
    const transcript = formatGameTranscript(
      applyGameSegmentEditsForPrompt(await args.chats.listMessages(args.chat.id), args.meta)
        .filter((message) => message.role !== "system")
        .filter((message) => !isSessionConclusionMessage(message.content)),
    );
    if (!transcript.trim()) return new Map();
    const { conn, baseUrl, defaultGenerationParameters, requestedConnectionId } =
      await resolveDynamicGameImagePromptConnection({
        connections: args.connections,
        meta: args.meta,
        setupConfig: args.setupConfig,
        chatConnectionId: args.chat.connectionId,
      });
    const parameters = resolveStoredGameGenerationParameters(args.meta, defaultGenerationParameters, {
      includeChatParameters: inheritsChatGenerationParameters({
        requestedConnectionId,
        resolvedConnectionId: conn.id,
        chatConnectionId: args.chat.connectionId,
      }),
    });
    const provider = await createGameMainProvider(args.connections, conn, baseUrl);
    const options = gameGenOptions(
      conn.model ?? "",
      { stream: false, maxTokens: 1400, signal: args.signal },
      parameters,
      conn.provider,
    );
    const messages = shortenTextForWindow(
      buildNpcStoryProfileMessages({
        names: args.names,
        transcript,
        setting: trimmedStringOrNull(args.setupConfig?.setting),
      }),
      transcript,
      {
        maxContext: resolveGameModelAccessPolicy({ ...conn, parameters }).effectiveMaxContext,
        maxTokens: options.maxTokens,
      },
      true,
    );
    args.debugLog?.("[debug/game/npc-story-profile] prompt messages:\n%s", debugJson(messages));
    const result = await runGameChatComplete(
      provider,
      messages,
      options,
      "Game NPC story profile",
      getGameDynamicImagePromptTimeoutMs(),
      "imagePrompt",
    );
    const raw = extractLeadingThinkingBlocks(result.content || "", parameters?.customThinkingTags).content.trim();
    args.debugLog?.("[debug/game/npc-story-profile] raw response:\n%s", raw);
    return parseNpcStoryProfiles(raw, args.names);
  } catch (err) {
    if (args.signal?.aborted) throw err;
    logger.warn(err, "[game/generate-assets] Could not read NPC profiles from the story; portraits use names only");
    return new Map();
  }
}

/** The requested NPCs whose portrait will be drawn although nothing describes them yet. */
export function undescribedPortraitNpcNames(
  npcs: Array<{ name: string; description?: string | null }>,
  known: {
    forceNpcAvatarNames: ReadonlySet<string>;
    existingNpcAvatarByName: ReadonlyMap<string, string>;
    charAvatarByName: Parameters<typeof findCharAvatarFuzzy>[1];
    currentNpcs: GameNpc[];
    presentCharacters: Array<Record<string, unknown>>;
  },
): string[] {
  return npcs
    .filter((npc) => {
      const key = normalizeJournalMatch(npc.name);
      const drawn =
        known.forceNpcAvatarNames.has(key) ||
        (!known.existingNpcAvatarByName.get(key) && !findCharAvatarFuzzy(npc.name, known.charAvatarByName));
      if (!drawn) return false;
      const metadataNpc = findNpcRecordByName(known.currentNpcs, npc.name);
      const presentCharacter = findRecordByName(known.presentCharacters, npc.name);
      return !resolveNpcPortraitAppearance(npc, metadataNpc, presentCharacter).trim();
    })
    .map((npc) => npc.name);
}

export async function createDynamicGameImagePromptGenerator(args: {
  connections: ReturnType<typeof createConnectionsStorage>;
  agents: ReturnType<typeof createAgentsStorage>;
  promptOverridesStorage?: PromptOverridesStorage;
  chat: NonNullable<StoredChatRecord>;
  meta: Record<string, unknown>;
  setupConfig: Record<string, unknown> | null;
  latestState: { location?: string | null; weather?: string | null; time?: string | null } | null;
  latestTurnNarration: string | null;
  debugLog?: (message: string, ...args: any[]) => void;
  signal?: AbortSignal;
}): Promise<GameDynamicImagePromptGenerator | undefined> {
  const explicitlyEnabled = args.meta.gameImageDynamicPromptEnabled === true;
  try {
    const illustratorPrompt = await resolveGameIllustratorPromptTemplate(args.meta, args.agents);
    const promptDirectorOverride = await args.promptOverridesStorage?.get(GAME_IMAGE_PROMPT_DIRECTOR.key);
    if (
      !shouldUseDynamicGameImagePromptGenerator({
        enabled: explicitlyEnabled,
        hasCustomizedIllustratorPrompt: illustratorPrompt.customized,
        hasEnabledPromptDirectorOverride: promptDirectorOverride?.enabled === true,
      })
    ) {
      return undefined;
    }

    let resolvedConnection;
    try {
      resolvedConnection = await resolveDynamicGameImagePromptConnection({
        connections: args.connections,
        meta: args.meta,
        setupConfig: args.setupConfig,
        chatConnectionId: args.chat.connectionId,
      });
    } catch (err) {
      if (explicitlyEnabled) throw err;
      logger.warn(
        err,
        "[game/dynamic-image-prompt] No text connection available for implicit prompt rewriting; continuing without it",
      );
      return undefined;
    }
    const { conn, baseUrl, defaultGenerationParameters, requestedConnectionId } = resolvedConnection;
    const parameters = resolveStoredGameGenerationParameters(args.meta, defaultGenerationParameters, {
      includeChatParameters: inheritsChatGenerationParameters({
        requestedConnectionId,
        resolvedConnectionId: conn.id,
        chatConnectionId: args.chat.connectionId,
      }),
    });
    const provider = await createGameMainProvider(args.connections, conn, baseUrl);

    const generator: GameDynamicImagePromptGenerator = async (request) => {
      const messages = await buildDynamicGameImagePromptMessages({
        promptOverridesStorage: args.promptOverridesStorage,
        illustratorPromptTemplate: illustratorPrompt.promptTemplate,
        request,
        meta: args.meta,
        setupConfig: args.setupConfig,
        latestState: args.latestState,
        latestTurnNarration: args.latestTurnNarration,
      });
      args.debugLog?.(
        "[debug/game/dynamic-image-prompt] request kind=%s model=%s sourceChars=%d maxChars=%d",
        request.kind,
        conn.model ?? "",
        request.sourcePrompt.length,
        request.maxCharacters,
      );
      args.debugLog?.("[debug/game/dynamic-image-prompt] prompt messages:\n%s", debugJson(messages));

      const result = await runGameChatComplete(
        provider,
        messages,
        gameGenOptions(
          conn.model ?? "",
          dynamicGameImagePromptRequestOptions(request.kind, args.signal),
          parameters,
          conn.provider,
        ),
        `Game dynamic ${request.kind} image prompt`,
        getGameDynamicImagePromptTimeoutMs(),
        "imagePrompt",
      );
      const extraction = extractLeadingThinkingBlocks(result.content || "", parameters?.customThinkingTags);
      const raw = extraction.content.trim();
      args.debugLog?.("[debug/game/dynamic-image-prompt] raw response kind=%s:\n%s", request.kind, raw);
      const prompt = sanitizeDynamicGameImagePromptResponse(raw);
      if (prompt) {
        args.debugLog?.(
          "[debug/game/dynamic-image-prompt] selected prompt kind=%s chars=%d:\n%s",
          request.kind,
          prompt.length,
          prompt,
        );
      }
      return prompt;
    };
    // Only the player's own switch makes the rewrite required. A customized Illustrator prompt or
    // Prompt Director turns it on as well, but a failure there must not stop the picture being sent.
    generator.required = explicitlyEnabled;
    generator.signal = args.signal;
    return generator;
  } catch (err) {
    logger.warn(err, "[game/dynamic-image-prompt] Failed to initialise dynamic prompt generation");
    if (explicitlyEnabled) throw err;
    return undefined;
  }
}

export function selectLatestGameTurnNarration(
  messages: ReadonlyArray<{ role: string; content?: string | null }>,
): string | null {
  for (let index = messages.length - 1; index >= 0; index -= 1) {
    const message = messages[index];
    if (message?.role !== "assistant" && message?.role !== "narrator") continue;
    const content = message.content ?? "";
    if (message.role === "assistant" && content.trimStart().startsWith("[party-turn]")) continue;
    if (message.role === "narrator" && isSessionConclusionMessage(content)) continue;
    const narration = cleanGameTurnNarration(content);
    if (narration) return narration;
  }
  return null;
}

export async function resolveGameImageConnectionId(
  meta: Record<string, unknown>,
  agents: ReturnType<typeof createAgentsStorage>,
): Promise<string | null> {
  const chatConnectionId = trimmedStringOrNull(meta.gameImageConnectionId);
  if (chatConnectionId) return chatConnectionId;

  try {
    const illustrator = await agents.getByType("illustrator");
    return trimmedStringOrNull(parseJsonRecord(illustrator?.settings).imageConnectionId);
  } catch (err) {
    logger.warn(err, "[game.routes] Failed to resolve Illustrator image connection fallback");
    return null;
  }
}

async function resolveGameIllustratorPromptTemplate(
  meta: Record<string, unknown>,
  agents: ReturnType<typeof createAgentsStorage>,
): Promise<{ promptTemplate: string | null; customized: boolean }> {
  try {
    const illustrator = await agents.getByType("illustrator");
    if (!illustrator) return { promptTemplate: null, customized: false };
    const selections =
      meta.agentPromptTemplateIds &&
      typeof meta.agentPromptTemplateIds === "object" &&
      !Array.isArray(meta.agentPromptTemplateIds)
        ? (meta.agentPromptTemplateIds as Record<string, unknown>)
        : {};
    const selectedPromptTemplateId = trimmedStringOrNull(selections.illustrator);
    const fallbackPromptTemplate = getDefaultAgentPrompt("illustrator").trim();
    const promptTemplate = resolveAgentPromptTemplate({
      promptTemplate: illustrator.promptTemplate,
      fallbackPromptTemplate,
      settings: illustrator.settings,
      selectedPromptTemplateId,
    }).trim();
    return {
      promptTemplate: promptTemplate || null,
      customized:
        selectedPromptTemplateId !== null || (promptTemplate.length > 0 && promptTemplate !== fallbackPromptTemplate),
    };
  } catch (err) {
    logger.warn(err, "[game.routes] Failed to resolve the selected Illustrator prompt template");
    return { promptTemplate: null, customized: false };
  }
}

const GAME_ILLUSTRATION_SUMMARY_TIMEOUT_MS = 60 * 1000;
