import {
  sceneShelter,
  type BackgroundTimeOfDay,
  type BackgroundWeatherVersionKey,
  findImageStyleProfile,
  removeCopiedPromptGuidance,
  resolveGameSetupArtStylePrompt,
  type GameState,
  type ImageStyleProfileSettings,
} from "@marinara-engine/shared";
import { normalizePictureCheckMode, resolvePictureDecisionBackend } from "../decision/picture-decisions.js";
import type { DB } from "../../db/connection.js";
import { debugJson, logger } from "../../lib/logger.js";
import type { ResolvedAgent } from "../agents/agent-pipeline.js";
import type { ChatMessage } from "../llm/base-provider.js";
import {
  agentRequestOptions,
  gateAgentTemperature,
  normalizeAgentContextSize,
  resolveAgentCallMaxTokens,
} from "../agents/agent-executor.js";
import {
  buildBackgroundProviderPrompt,
  generateChatBackground,
  generateChatBackgroundWeatherVersion,
  generateChatBackgroundWindowMask,
  chatBackgroundWindowMaskKnown,
  type ChatBackgroundGenRequest,
} from "../game/game-asset-generation.js";
import { imageConnectionTakesReferencePicture } from "../image/image-generation.js";
import { resolveWriterImageConnection } from "../image/writer-reference-pictures.js";
import {
  buildIllustratorCharacterPromptInstruction,
  resolveNovelAiCharacterPromptLimit,
  supportsNovelAiCharacterPrompts,
} from "../image/character-prompts.js";
import { resolveConnectionImageDefaults, resolveConnectionImageQuality } from "../image/image-generation-defaults.js";
import { loadImageGenerationUserSettings } from "../image/image-generation-settings.js";
import { resolveImagePromptReviewSize } from "../image/image-prompt-review.js";
import { createConnectionsStorage } from "../storage/connections.storage.js";
import { createPromptOverridesStorage } from "../storage/prompt-overrides.storage.js";
import { appendImagePromptInstructions, resolveImagePromptWriterInstructions } from "./image-prompt-instructions.js";
import { userMessageWithTexts } from "./prompt-texts.js";
import { resolveImageConnectionFallback, resolveReferenceImageConnection } from "./media-connection-fallback.js";
import { isRecord, trimmedStringOrEmpty } from "../../utils/large-json.js";

const ROLEPLAY_BACKGROUND_MODES = new Set(["roleplay"]);
const BACKGROUND_PLAN_MAX_TOKENS = 1_200;
const BACKGROUND_PLAN_SYSTEM_PROMPT = [
  "You write one reusable, character-free scene background prompt for Marinara Roleplay.",
  "The first-stage Illustrator or a committed tracker update has already established that the scene entered a meaningfully new location. Do not reconsider that decision.",
  "Treat the current tracker location as authoritative when it is present. Otherwise infer the current location from the latest assistant response and recent context.",
  "Describe a single full-frame environment with a readable spatial layout: architecture or nature, important props, weather, time of day, lighting, atmosphere, and environmental storytelling.",
  "Do not include characters, people, crowds, portraits, dialogue, captions, signs with readable text, UI, panels, collages, watermarks, logos, or meta-instructions.",
  "Choose a concise concrete English location name using ordinary filename-safe words, such as enchanted forest or moonlit palace courtyard.",
  "Return valid JSON only, with no markdown:",
  '{"locationName":"short concrete location","prompt":"detailed background-only image prompt","tags":["3-8","useful","lowercase tags"],"reason":"brief scene-change reason"}',
].join("\n");

type ConnectionsStorage = ReturnType<typeof createConnectionsStorage>;

export type IllustratorBackgroundPlan = {
  locationName: string;
  prompt: string;
  tags: string[];
  reason: string;
};

export type GeneratedIllustratorBackground = IllustratorBackgroundPlan & {
  filename: string;
  url: string;
  /** A library picture of this place was shown instead of painting a new one. */
  reused?: boolean;
};

type IllustratorSceneBackgroundArgs = {
  db: DB;
  chatId: string;
  chatName?: string | null;
  chatMode: "roleplay" | "game";
  chatMetadata: Record<string, unknown>;
  currentBackground: string | null;
  illustratorAgent: ResolvedAgent;
  assistantResponse: string;
  decisionReason?: string;
  gameState: GameState | null;
  recentMessages: Array<{ role: string; content: string; gameState?: GameState | null }>;
  signal?: AbortSignal;
  debugLog?: (message: string, ...args: unknown[]) => void;
};

function parseRecord(value: unknown): Record<string, unknown> {
  if (isRecord(value)) return value;
  if (typeof value !== "string") return {};
  const text = value
    .trim()
    .replace(/^```(?:json)?\s*/iu, "")
    .replace(/\s*```$/u, "");
  const start = text.indexOf("{");
  const end = text.lastIndexOf("}");
  if (start < 0 || end <= start) return {};
  try {
    const parsed = JSON.parse(text.slice(start, end + 1));
    return isRecord(parsed) ? parsed : {};
  } catch {
    return {};
  }
}

function normalizeBackgroundTag(value: unknown): string {
  return trimmedStringOrEmpty(value)
    .toLowerCase()
    .replace(/[^a-z0-9 _-]/gu, "")
    .replace(/\s+/gu, " ")
    .trim()
    .slice(0, 40);
}

function normalizeBackgroundTags(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return Array.from(new Set(value.map(normalizeBackgroundTag).filter(Boolean))).slice(0, 8);
}

export function illustratorBackgroundGenerationEnabled(
  chatMode: unknown,
  chatMetadata: Record<string, unknown>,
): boolean {
  return (
    ROLEPLAY_BACKGROUND_MODES.has(String(chatMode ?? "")) && chatMetadata.illustratorAutoBackgroundsEnabled === true
  );
}

export function illustratorRequestedBackground(value: unknown): boolean {
  if (value === true) return true;
  if (typeof value !== "string") return false;
  return value.trim().toLowerCase() === "yes" || value.trim().toLowerCase() === "true";
}

export function illustratorTrackerLocationChanged(previousLocation: unknown, currentLocation: unknown): boolean {
  const normalize = (value: unknown) => trimmedStringOrEmpty(value).replace(/\s+/gu, " ").toLowerCase();
  const previous = normalize(previousLocation);
  const current = normalize(currentLocation);
  return current.length > 0 && current !== previous;
}

export function parseIllustratorBackgroundPlan(value: unknown): IllustratorBackgroundPlan | null {
  const record = parseRecord(value);
  const locationName = trimmedStringOrEmpty(record.locationName ?? record.location ?? record.name).slice(0, 120);
  const prompt = trimmedStringOrEmpty(record.prompt ?? record.description);
  if (!locationName || !prompt) return null;
  return {
    locationName,
    prompt,
    tags: normalizeBackgroundTags(record.tags),
    reason: trimmedStringOrEmpty(record.reason).slice(0, 300),
  };
}

function trackerSummary(gameState: GameState | null): Record<string, unknown> | null {
  if (!gameState) return null;
  const fields = {
    date: gameState.date || undefined,
    time: gameState.time || undefined,
    location: gameState.location || undefined,
    weather: gameState.weather || undefined,
    temperature: gameState.temperature || undefined,
  };
  return Object.values(fields).some(Boolean) ? fields : null;
}

export function buildIllustratorBackgroundPlanUserPrompt(args: {
  chatName?: string | null;
  currentBackground?: string | null;
  assistantResponse: string;
  decisionReason?: string;
  gameState: GameState | null;
  recentMessages: Array<{ role: string; content: string; gameState?: GameState | null }>;
}): string {
  const trackedLocations = args.recentMessages
    .map((message) => trimmedStringOrEmpty(message.gameState?.location))
    .filter(Boolean);
  const previousTrackedLocations = trackedLocations
    .filter((location, index) => trackedLocations.lastIndexOf(location) === index)
    .slice(-3);
  const recentContext = args.recentMessages
    .map((message) => `${message.role}: ${message.content.replace(/\s+/gu, " ").trim()}`)
    .filter((line) => !line.endsWith(": "))
    .join("\n");
  const currentTrackerSummary = trackerSummary(args.gameState);
  return [
    args.chatName ? `Chat: ${args.chatName}` : "",
    args.currentBackground
      ? `Currently active background: ${args.currentBackground}`
      : "Currently active background: none",
    currentTrackerSummary ? `Current tracker state: ${JSON.stringify(currentTrackerSummary)}` : "",
    previousTrackedLocations.length > 0
      ? `Recent committed tracker locations: ${previousTrackedLocations.join(" -> ")}`
      : "",
    args.decisionReason ? `First-stage Illustrator reason: ${args.decisionReason}` : "",
    `Latest assistant scene:\n${args.assistantResponse.trim()}`,
    recentContext ? `Recent context:\n${recentContext}` : "",
  ]
    .filter(Boolean)
    .join("\n\n");
}

export function buildIllustratorBackgroundPlanSystemPrompt(
  styleInstruction?: string,
  imagePromptInstructions?: string | null,
): string {
  return appendImagePromptInstructions(
    [
      BACKGROUND_PLAN_SYSTEM_PROMPT,
      styleInstruction?.trim()
        ? `Visual style instruction for the image prompt you write: ${styleInstruction.trim()}\nExpress it as words for the image model; never copy its sentences into the prompt.`
        : "No visual style profile is selected. Keep the prompt style-neutral.",
    ].join("\n"),
    imagePromptInstructions,
  );
}

async function writeIllustratorBackgroundPlan(args: {
  illustratorAgent: ResolvedAgent;
  chatName?: string | null;
  currentBackground?: string | null;
  assistantResponse: string;
  decisionReason?: string;
  gameState: GameState | null;
  recentMessages: Array<{ role: string; content: string; gameState?: GameState | null }>;
  styleInstruction?: string;
  imagePromptInstructions?: string | null;
  signal?: AbortSignal;
  debugLog?: (message: string, ...args: unknown[]) => void;
}): Promise<IllustratorBackgroundPlan> {
  const recentMessages = args.recentMessages.slice(
    -normalizeAgentContextSize(args.illustratorAgent.settings.contextSize),
  );
  const userPrompt = buildIllustratorBackgroundPlanUserPrompt({ ...args, recentMessages });
  const systemPrompt = buildIllustratorBackgroundPlanSystemPrompt(args.styleInstruction, args.imagePromptInstructions);
  args.debugLog?.("[debug/illustrator/background-prompt] system:\n%s", systemPrompt);
  args.debugLog?.("[debug/illustrator/background-prompt] user:\n%s", userPrompt);

  const callPromptWriter = async (messages: ChatMessage[]) =>
    args.illustratorAgent.provider.chatComplete(messages, {
      model: args.illustratorAgent.model,
      // The prompt writer keeps its own temperature; the connection decides whether one is sent (#7131).
      temperature: gateAgentTemperature(args.illustratorAgent, 0.35),
      maxTokens: resolveAgentCallMaxTokens(
        args.illustratorAgent.provider,
        args.illustratorAgent,
        BACKGROUND_PLAN_MAX_TOKENS,
        {
          messages,
        },
      ),
      enableCaching: args.illustratorAgent.enableCaching,
      anthropicExtendedCacheTtl: args.illustratorAgent.anthropicExtendedCacheTtl,
      cachingAtDepth: args.illustratorAgent.cachingAtDepth,
      ...agentRequestOptions(args.illustratorAgent, false),
      signal: args.signal,
    });

  const messages: ChatMessage[] = [
    { role: "system", content: systemPrompt },
    userMessageWithTexts(userPrompt, [
      args.assistantResponse.trim(),
      ...recentMessages.map((message) => message.content.replace(/\s+/gu, " ").trim()),
    ]),
  ];
  let response = await callPromptWriter(messages);
  let raw = response.content ?? "";
  let plan = parseIllustratorBackgroundPlan(raw);
  if (!plan && !args.signal?.aborted) {
    logger.warn("[illustrator-background] Prompt writer returned invalid JSON; retrying once");
    response = await callPromptWriter([
      ...messages,
      { role: "assistant", content: raw },
      {
        role: "user",
        content:
          "Return the requested JSON object now. locationName and prompt must both be non-empty strings; tags must be an array of useful lowercase strings.",
      },
    ]);
    raw = response.content ?? "";
    plan = parseIllustratorBackgroundPlan(raw);
  }
  if (!plan) throw new Error("Illustrator returned an invalid background prompt plan.");
  args.debugLog?.("[debug/illustrator/background-prompt] plan:\n%s", debugJson(plan));
  return plan;
}

export function resolveIllustratorImageConnectionId(
  chatMode: unknown,
  chatMetadata: Record<string, unknown>,
  agentImageConnectionId: unknown,
): string {
  return (
    trimmedStringOrEmpty(
      chatMode === "game" ? chatMetadata.gameImageConnectionId : chatMetadata.illustratorImageConnectionId,
    ) || trimmedStringOrEmpty(agentImageConnectionId)
  );
}

/** Resolve the shared Illustrator style precedence used by manual illustrations and scene backgrounds. */
export function resolveIllustratorStyleProfile(
  setupConfig: Record<string, unknown>,
  chatMetadata: Record<string, unknown>,
  connectionStyleProfileId: unknown,
  styleProfiles: ImageStyleProfileSettings,
): { styleProfileId: string | null; styleInstruction: string } {
  const styleProfileId =
    trimmedStringOrEmpty(setupConfig.imageStyleProfileId) ||
    trimmedStringOrEmpty(chatMetadata.imageStyleProfileId) ||
    trimmedStringOrEmpty(connectionStyleProfileId) ||
    styleProfiles.defaultProfileId ||
    null;
  return {
    styleProfileId,
    styleInstruction: findImageStyleProfile(styleProfiles, styleProfileId).styleText.trim(),
  };
}

export async function resolveIllustratorPromptStyle(args: {
  db: DB;
  connections?: ConnectionsStorage;
  illustratorAgent: ResolvedAgent;
  chatMode: unknown;
  chatMetadata: Record<string, unknown>;
}): Promise<{ styleProfileId: string | null; styleInstruction: string }> {
  const connections = args.connections ?? createConnectionsStorage(args.db);
  const configuredImageConnectionId = resolveIllustratorImageConnectionId(
    args.chatMode,
    args.chatMetadata,
    args.illustratorAgent.settings.imageConnectionId,
  );
  const imageConnection =
    (configuredImageConnectionId ? await connections.getWithKey(configuredImageConnectionId) : null) ??
    (await connections.getDefaultForImageGeneration());
  const writesFor =
    imageConnection &&
    (await resolveWriterImageConnection({
      connections,
      imageConnection,
      chatMeta: args.chatMetadata,
      agentSettings: args.illustratorAgent.settings,
    }));
  const imageDefaults = writesFor ? resolveConnectionImageDefaults(writesFor) : null;
  const imageSettings = await loadImageGenerationUserSettings(args.db);
  const setupConfig = isRecord(args.chatMetadata.gameSetupConfig) ? args.chatMetadata.gameSetupConfig : {};
  return resolveIllustratorStyleProfile(
    setupConfig,
    args.chatMetadata,
    imageDefaults?.styleProfileId,
    imageSettings.styleProfiles,
  );
}

/**
 * Resolve the native NovelAI character-caption instruction for the Illustrator's
 * prompt writer. Empty unless the image connection this chat will render with is
 * NovelAI's own host on a V4+ model; the limit follows the model generation.
 */
export async function resolveIllustratorCharacterPromptInstruction(args: {
  connections: Pick<ConnectionsStorage, "getWithKey" | "getDefaultForImageGeneration">;
  illustratorAgent: ResolvedAgent;
  chatMode: unknown;
  chatMetadata: Record<string, unknown>;
}): Promise<{ instruction: string; limit: number }> {
  const configuredImageConnectionId = resolveIllustratorImageConnectionId(
    args.chatMode,
    args.chatMetadata,
    args.illustratorAgent.settings.imageConnectionId,
  );
  const chosen =
    (configuredImageConnectionId ? await args.connections.getWithKey(configuredImageConnectionId) : null) ??
    (await args.connections.getDefaultForImageGeneration());
  const imageConnection =
    chosen &&
    (await resolveWriterImageConnection({
      connections: args.connections,
      imageConnection: chosen,
      chatMeta: args.chatMetadata,
      agentSettings: args.illustratorAgent.settings,
    }));
  if (!imageConnection || !supportsNovelAiCharacterPrompts(imageConnection)) return { instruction: "", limit: 0 };
  const limit = resolveNovelAiCharacterPromptLimit(String(imageConnection.model ?? ""));
  return { instruction: buildIllustratorCharacterPromptInstruction(limit), limit };
}

/** Attach card appearance for the Illustrator's prompt writer: the chat's own switch, else the agent's default. */
export function illustratorAttachesCardAppearance(
  chatMetadata: Record<string, unknown>,
  agentSettings: Record<string, unknown>,
): boolean {
  return typeof chatMetadata.illustratorIncludeCharacterAppearance === "boolean"
    ? chatMetadata.illustratorIncludeCharacterAppearance
    : agentSettings.includeCharacterAppearance === true;
}

/**
 * The agent-context memory entries that hand both Illustrator prompt writers their NovelAI caption
 * rules and appearance reference. With captions, the instruction plus (when Attach card appearance
 * is on) the appearance reference. Without captions the server appends the appearance itself, so
 * the writer gets only the negative tags, which nobody else places (#10009).
 */
export function illustratorCaptionMemory(args: {
  characterPromptInstruction: string;
  attachCardAppearance: boolean;
  hasNegativeTags: boolean;
}): Record<string, unknown> {
  if (!args.characterPromptInstruction) {
    return args.attachCardAppearance && args.hasNegativeTags ? { _illustratorNegativeTagsReference: true } : {};
  }
  return {
    _illustratorCharacterPromptInstruction: args.characterPromptInstruction,
    ...(args.attachCardAppearance ? { _illustratorCaptionAppearanceReference: true } : {}),
  };
}

async function resolveIllustratorImageConnection(
  connections: ConnectionsStorage,
  illustratorAgent: ResolvedAgent,
  chatMode: "roleplay" | "game",
  chatMetadata: Record<string, unknown>,
) {
  const configuredId = resolveIllustratorImageConnectionId(
    chatMode,
    chatMetadata,
    illustratorAgent.settings.imageConnectionId,
  );
  let connection = configuredId ? await connections.getWithKey(configuredId) : null;
  if (configuredId && !connection) {
    logger.warn(
      "[illustrator-background] Image connection %s could not be resolved; falling back to the default Images connection",
      configuredId,
    );
  }
  connection ??= await connections.getDefaultForImageGeneration();
  if (!connection) {
    throw new Error("No image model is set for Illustrator or as the Images default in the Connections sidebar.");
  }
  return connection;
}

async function prepareIllustratorSceneBackground(
  args: IllustratorSceneBackgroundArgs,
  planOverride?: IllustratorBackgroundPlan,
  /** A weather or time of day version repaints a saved picture, so the connection for references draws it. */
  repaints = false,
) {
  const connections = createConnectionsStorage(args.db);
  const chosen = await resolveIllustratorImageConnection(
    connections,
    args.illustratorAgent,
    args.chatMode,
    args.chatMetadata,
  );
  const imageConnection = repaints ? await resolveReferenceImageConnection(connections, chosen) : chosen;
  const imageSettings = await loadImageGenerationUserSettings(args.db);
  const imageFallback = await resolveImageConnectionFallback(connections, imageConnection.id);
  const imageDefaults = resolveConnectionImageDefaults(imageConnection);
  const setupConfig = isRecord(args.chatMetadata.gameSetupConfig) ? args.chatMetadata.gameSetupConfig : {};
  const { styleProfileId, styleInstruction } = resolveIllustratorStyleProfile(
    setupConfig,
    args.chatMetadata,
    imageDefaults?.styleProfileId,
    imageSettings.styleProfiles,
  );
  // The background writer follows the image connection's instructions too (#7357).
  const imagePromptInstructions = resolveImagePromptWriterInstructions(imageConnection);
  const plan =
    planOverride ?? (await writeIllustratorBackgroundPlan({ ...args, styleInstruction, imagePromptInstructions }));
  const request: ChatBackgroundGenRequest = {
    chatId: args.chatId,
    locationSlug: plan.locationName,
    sceneDescription: removeCopiedPromptGuidance(plan.prompt, [styleInstruction, imagePromptInstructions], {
      promptMode: findImageStyleProfile(imageSettings.styleProfiles, styleProfileId).promptMode,
    }),
    genre: trimmedStringOrEmpty(setupConfig.genre) || undefined,
    setting: trimmedStringOrEmpty(setupConfig.setting) || undefined,
    currentLocation: args.gameState?.location ?? null,
    currentWeather: args.gameState?.weather ?? null,
    currentTimeOfDay: args.gameState?.time ?? null,
    worldOverview: trimmedStringOrEmpty(args.chatMetadata.gameWorldOverview) || null,
    artStyle: resolveGameSetupArtStylePrompt(setupConfig) || undefined,
    reason: plan.reason || args.decisionReason,
    tags: plan.tags,
    sourceMode: args.chatMode,
    imgModel: imageConnection.model || "",
    imgBaseUrl: imageConnection.baseUrl || "https://image.pollinations.ai",
    imgApiKey: imageConnection.apiKey || "",
    imgSource: imageConnection.imageGenerationSource || imageConnection.model || "",
    imgService: imageConnection.imageService || imageConnection.imageGenerationSource || "",
    imgEndpointId: imageConnection.imageEndpointId || undefined,
    imgComfyWorkflow: imageConnection.comfyuiWorkflow || undefined,
    imgDefaults: imageDefaults,
    imgQuality: resolveConnectionImageQuality(imageConnection),
    imgFallback: imageFallback,
    styleProfiles: imageSettings.styleProfiles,
    styleProfileId,
    promptOverridesStorage: createPromptOverridesStorage(args.db),
    size: imageSettings.background,
    preserveFullScenePrompt: true,
    providerReadyPrompt: true,
    omitProfileStyleText: true,
    omitProfileSubjectTags: true,
    debugLog: args.debugLog,
    signal: args.signal,
  };
  return { imageConnection, imageDefaults, imageSettings, plan, request };
}

export async function previewIllustratorSceneBackground(args: IllustratorSceneBackgroundArgs) {
  const prepared = await prepareIllustratorSceneBackground(args);
  const compiled = await buildBackgroundProviderPrompt(prepared.request);
  const size = resolveImagePromptReviewSize({
    connection: prepared.imageConnection,
    prompt: compiled.prompt,
    width: prepared.imageSettings.background.width,
    height: prepared.imageSettings.background.height,
    imageDefaults: prepared.imageDefaults,
  });
  return { plan: prepared.plan, ...compiled, ...size };
}

export async function generateIllustratorSceneBackground(
  args: IllustratorSceneBackgroundArgs & {
    /** Manual Gallery requests always render again, even when this location slug already exists. */
    force?: boolean;
    planOverride?: IllustratorBackgroundPlan;
    promptOverride?: string;
    negativePromptOverride?: string;
    /** After the plan is written: a library picture to show instead of painting one (null paints). */
    reuseExisting?: (plan: IllustratorBackgroundPlan) => string | null | Promise<string | null>;
  },
): Promise<GeneratedIllustratorBackground> {
  const { plan, request } = await prepareIllustratorSceneBackground(args, args.planOverride);
  const existing = await args.reuseExisting?.(plan);
  if (existing) {
    return { ...plan, filename: existing, url: `/api/backgrounds/file/${encodeURIComponent(existing)}`, reused: true };
  }
  const filename = await generateChatBackground({
    ...request,
    promptOverride: args.promptOverride,
    negativePromptOverride: args.negativePromptOverride,
    force: args.force === true,
  });
  if (!filename) throw new Error("Background image generation failed. Check the Illustrator image connection.");
  return {
    ...plan,
    filename,
    url: `/api/backgrounds/file/${encodeURIComponent(filename)}`,
  };
}

/**
 * The chat's picture check for a weather or time of day version: the version must show the weather
 * (through a window when the place is indoors) and the time of day. Off without the setting or a
 * decision model that reads pictures.
 */
async function weatherVersionPictureCheck(
  args: IllustratorSceneBackgroundArgs,
  version: BackgroundWeatherVersionKey | "",
  time: BackgroundTimeOfDay | "",
  shelter: ReturnType<typeof sceneShelter>,
) {
  const mode = normalizePictureCheckMode(args.chatMetadata.pictureCheck);
  if (mode === "off") return undefined;
  const backend = await resolvePictureDecisionBackend(args.db, args.signal);
  if (!backend) return undefined;
  const lines: Array<{ statement: string }> = [];
  if (version) {
    const weather = version.replace(/-/gu, " ");
    lines.push({
      statement:
        shelter === "outdoors"
          ? `The picture shows ${weather} weather.`
          : `The picture shows ${weather} weather, outside or through a window.`,
    });
  }
  if (time) lines.push({ statement: TIME_PICTURE_STATEMENTS[time] });
  return lines.length ? { mode, backend, lines } : undefined;
}

const TIME_PICTURE_STATEMENTS: Record<BackgroundTimeOfDay, string> = {
  dawn: "The picture shows the place at dawn.",
  day: "The picture shows the place in daylight.",
  sunset: "The picture shows the place at sunset.",
  night: "The picture shows the place at night.",
};

/** Whether the chat makes weather versions of its background (Chat settings > Illustrator). */
export function illustratorWeatherVersionsEnabled(chatMode: unknown, chatMetadata: Record<string, unknown>): boolean {
  return (
    ROLEPLAY_BACKGROUND_MODES.has(String(chatMode ?? "")) && chatMetadata.illustratorWeatherBackgroundsEnabled === true
  );
}

/** Whether the chat makes time of day versions of its background (Chat settings > Illustrator). */
export function illustratorTimeVersionsEnabled(chatMode: unknown, chatMetadata: Record<string, unknown>): boolean {
  return (
    ROLEPLAY_BACKGROUND_MODES.has(String(chatMode ?? "")) && chatMetadata.illustratorTimeBackgroundsEnabled === true
  );
}

/**
 * Make the weather and/or time of day version of a library background with the Illustrator's image
 * connection. No prompt-writer call: the picture itself is the canvas, and its saved scene prompt
 * (when Illustrator made it) says what the place is. Connections that can't take a picture are
 * skipped (null), since a fresh picture from text alone would be a different room.
 */
export async function generateIllustratorBackgroundWeatherVersion(
  args: IllustratorSceneBackgroundArgs & {
    baseFilename: string;
    version: BackgroundWeatherVersionKey | "";
    time?: BackgroundTimeOfDay | "";
    scenePrompt: string;
  },
): Promise<{ filename: string; url: string } | null> {
  const time = args.time ?? "";
  const shelter = sceneShelter(args.gameState?.location ?? null);
  const plan: IllustratorBackgroundPlan = {
    locationName: args.baseFilename,
    prompt: args.scenePrompt || args.gameState?.location || "the same place",
    tags: [],
    reason: [args.version ? `Weather changed to ${args.version}` : "", time ? `Time of day changed to ${time}` : ""]
      .filter(Boolean)
      .join("; "),
  };
  const { imageConnection, request } = await prepareIllustratorSceneBackground(args, plan, true);
  if (
    !imageConnectionTakesReferencePicture({
      source: imageConnection.imageGenerationSource || imageConnection.model || "",
      baseUrl: imageConnection.baseUrl || "https://image.pollinations.ai",
      serviceHint: imageConnection.imageService || imageConnection.imageGenerationSource || "",
      model: imageConnection.model || "",
      comfyWorkflow: imageConnection.comfyuiWorkflow || undefined,
    })
  ) {
    logger.info(
      "[background-weather] The Illustrator image connection can't start from a picture; no weather or time of day version made",
    );
    return null;
  }
  // The window stencil is made alongside the first indoor (or unsure) weather version, once per picture.
  const needsStencil =
    !!args.version && shelter !== "outdoors" && !(await chatBackgroundWindowMaskKnown(args.baseFilename));
  const [filename] = await Promise.all([
    generateChatBackgroundWeatherVersion({
      ...request,
      baseFilename: args.baseFilename,
      version: args.version,
      time,
      shelter,
      scenePrompt: args.scenePrompt,
      pictureCheck: await weatherVersionPictureCheck(args, args.version, time, shelter),
    }),
    needsStencil
      ? generateChatBackgroundWindowMask({ ...request, baseFilename: args.baseFilename })
      : Promise.resolve(null),
  ]);
  return filename ? { filename, url: `/api/backgrounds/file/${encodeURIComponent(filename)}` } : null;
}
