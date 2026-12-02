import {
  DEFAULT_GENERATION_PARAMS,
  getAgentCardContextMode,
  getAgentContextSources,
  type AgentContext,
  type AgentResult,
  type CustomAgentContextSources,
} from "@marinara-engine/shared";
import {
  buildCharacterAppearanceReferenceBlock,
  buildCharacterNegativeTagsReferenceBlock,
  buildIllustratorAppearanceSources,
  NOVELAI_V5_MAX_CHARACTER_PROMPTS,
} from "../image/character-prompts.js";
import { debugJson, logger } from "../../lib/logger.js";
import { messageTextWithImagesForLog } from "../../lib/log-redaction.js";
import {
  agentRequestOptions,
  appendAgentHistoryMessages,
  buildAgentCurrentLocationBlock,
  buildAgentReferenceContextBlock,
  buildGameImageInstructionsBlock,
  buildIllustratorImageStyleInstructionBlock,
  gameImageStylePromptFor,
  gateAgentTemperature,
  normalizeAgentContextSize,
  renderAgentPromptTemplate,
  resolveAgentCallMaxTokens,
} from "../agents/agent-executor.js";
import type { ResolvedAgent } from "../agents/agent-pipeline.js";
import {
  buildCurrentGameStateJson,
  resolveAgentTrackerSections,
  trackerSectionsForAgentTypes,
  type TrackerContextSections,
} from "../agents/agent-tracker-context.js";
import { measureContextBudget, type ChatCompletionResult, type ChatMessage } from "../llm/base-provider.js";
import { normalizeAgentMaxTokens, normalizeMaxContext } from "./generation-parameters.js";
import { appendImagePromptInstructions, formatOptionalVideoOffer } from "./image-prompt-instructions.js";
import {
  readWriterReferenceNames,
  withWriterReferencePictures,
  writerVisionKey,
} from "../image/writer-reference-pictures.js";
import { isRecord } from "../../utils/large-json.js";
import { selectIllustratorNamedCast } from "../image/illustrator-references.js";

const DEFAULT_MANUAL_ILLUSTRATION_MAX_TOKENS = 1_800;
const MANUAL_ILLUSTRATION_SYSTEM_PROMPT = [
  "You are the Illustrator prompt writer for a manual Gallery illustration request.",
  "For this manual request, ignore automatic-generation conditions, cadence, and response schemas in the selected prompt above. Preserve its visual instructions and use the manual response schema below.",
  "The user already pressed Illustration. Do not decide whether to generate an image, do not discuss that decision, and do not return shouldGenerate or generateBackground fields.",
  "Write one detailed, provider-ready prompt for an image model that depicts the most visually important current scene established by the supplied conversation.",
  "Use the supplied character cards and user persona to keep identities, clothing, physical traits, relationships, and setting details consistent.",
  "Name every character who should be visible in the characters array. Do not add characters who are absent from the chosen moment.",
  "The selected Illustrator prompt mode controls the required visual format, layout, framing, text behavior, and aspect ratio. Preserve comic pages, manga pages, selfies, backgrounds, and other selected formats exactly; never collapse a requested multi-panel page into one ordinary scene.",
  "The prompt should describe subjects, actions, expressions, environment, camera/framing, lighting, atmosphere, and important props without narrating your reasoning.",
  "Return valid JSON only, with no markdown:",
  '{"prompt":"detailed provider-ready image prompt","negativePrompt":"optional exclusions","style":"optional scene-specific art direction","characters":["visible names"],"aspectRatio":"portrait|landscape|square","reason":"brief description of the chosen moment"}',
].join("\n");

export type ManualIllustratorPromptPlan = {
  prompt: string;
  negativePrompt: string;
  style: string;
  /** Absent when the writer didn't say; `[]` means nobody is visible (#10018). */
  characters?: string[];
  aspectRatio: "portrait" | "landscape" | "square" | "";
  reason: string;
  /** Raw NovelAI character captions; validated against characters at dispatch time. */
  characterPrompts: unknown[];
  /** Generated Videos: the planner asked for a clip of this picture (Pictures and clips). */
  generateVideo?: boolean;
  /** Generated Videos: how the clip moves, written to the video connection's instructions. */
  videoPrompt?: string;
};

export type ManualIllustratorPromptResult = {
  plan: ManualIllustratorPromptPlan;
  tokensUsed: number;
};

function readTrimmedString(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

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

function normalizeCharacterNames(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return Array.from(
    new Set(
      value
        .map(readTrimmedString)
        .filter(Boolean)
        .map((name) => name.slice(0, 120)),
    ),
  ).slice(0, NOVELAI_V5_MAX_CHARACTER_PROMPTS);
}

function normalizeAspectRatio(value: unknown): ManualIllustratorPromptPlan["aspectRatio"] {
  const normalized = readTrimmedString(value).toLowerCase();
  if (normalized === "portrait" || normalized === "landscape" || normalized === "square") {
    return normalized;
  }
  return "";
}

export function parseManualIllustratorPromptPlan(value: unknown): ManualIllustratorPromptPlan | null {
  const record = parseRecord(value);
  const prompt = readTrimmedString(record.prompt ?? record.imagePrompt ?? record.description);
  if (!prompt) return null;
  const characters = record.characters ?? record.visibleCharacters;
  return {
    prompt,
    negativePrompt: readTrimmedString(record.negativePrompt ?? record.negative_prompt),
    style: readTrimmedString(record.style ?? record.artStyle),
    ...(Array.isArray(characters) ? { characters: normalizeCharacterNames(characters) } : {}),
    aspectRatio: normalizeAspectRatio(record.aspectRatio ?? record.aspect_ratio),
    reason: readTrimmedString(record.reason).slice(0, 500),
    characterPrompts: Array.isArray(record.characterPrompts) ? record.characterPrompts.slice(0, 32) : [],
    ...(record.generateVideo === true ? { generateVideo: true } : {}),
    ...(readTrimmedString(record.videoPrompt)
      ? { videoPrompt: readTrimmedString(record.videoPrompt).slice(0, 2_000) }
      : {}),
  };
}

function appendContextField(parts: string[], label: string, value: string | undefined, maxLength: number): void {
  const text = value?.trim();
  if (text) parts.push(`${label}: ${text.slice(0, maxLength)}`);
}

function escapeContextAttribute(value: string): string {
  return value
    .trim()
    .slice(0, 120)
    .replace(/&/gu, "&amp;")
    .replace(/"/gu, "&quot;")
    .replace(/'/gu, "&apos;")
    .replace(/</gu, "&lt;")
    .replace(/>/gu, "&gt;");
}

/** Follows the Illustrator's Characters and Persona sources, as an automatic run does (#9426). */
function buildCharacterPersonaContext(
  context: AgentContext,
  sources: CustomAgentContextSources,
  trackerSections: TrackerContextSections,
): string {
  const parts: string[] = ["<visual_identity_context>"];
  const charactersMode = getAgentCardContextMode(sources, "characters");
  if (charactersMode !== "off" && context.characters.length > 0) {
    parts.push("<characters>");
    for (const character of context.characters) {
      parts.push(`<character name="${escapeContextAttribute(character.name)}">`);
      if (charactersMode === "publicFace") {
        appendContextField(parts, "Public Face", character.publicFace, 2_000);
        parts.push("</character>");
        continue;
      }
      appendContextField(parts, "Description", character.description, 2_000);
      appendContextField(parts, "Appearance", character.appearance, 1_500);
      appendContextField(parts, "Personality", character.personality, 1_000);
      appendContextField(parts, "Backstory", character.backstory, 1_000);
      appendContextField(parts, "Scenario", character.scenario, 1_000);
      parts.push("</character>");
    }
    parts.push("</characters>");
  }
  const personaMode = getAgentCardContextMode(sources, "persona");
  if (personaMode === "publicFace" && context.persona) {
    parts.push("<user_persona>");
    appendContextField(parts, "Name", context.persona.name, 120);
    appendContextField(parts, "Public Face", context.persona.publicFace, 2_000);
    parts.push("</user_persona>");
  } else if (personaMode === "full" && context.persona) {
    parts.push("<user_persona>");
    appendContextField(parts, "Name", context.persona.name, 120);
    appendContextField(parts, "Description", context.persona.description, 2_000);
    appendContextField(parts, "Appearance", context.persona.appearance, 1_500);
    appendContextField(parts, "Personality", context.persona.personality, 1_000);
    appendContextField(parts, "Backstory", context.persona.backstory, 1_000);
    appendContextField(parts, "Scenario", context.persona.scenario, 1_000);
    parts.push("</user_persona>");
  }
  // Follows the Tracker Data source and its sections, compacted like every agent copy (#9745):
  // never the stored row with its ids, avatar paths, crops and manual overrides.
  const trackerState = sources.trackerData ? buildCurrentGameStateJson(context.gameState, trackerSections) : null;
  if (trackerState) {
    parts.push("<current_tracker_state>");
    parts.push(trackerState);
    parts.push("</current_tracker_state>");
  }
  parts.push("</visual_identity_context>");
  return parts.join("\n");
}

/**
 * Longer than an agent's history cap: the manual writer gets no separate copy of the latest
 * reply, so its history is the whole scene it draws from.
 */
const MANUAL_HISTORY_MESSAGE_MAX_CHARS = 4_000;

/**
 * NovelAI caption rules for a manual prompt writer, followed by the card and persona
 * Appearance reference when Attach card appearance is on, so the writer turns them
 * into per-character captions instead of the server appending them to the prompt.
 * Without captions the server appends the appearance, so the writer gets only the
 * negative tags, which nobody else places (#10009).
 * An `[illustrate: characters="…"]` cast narrows both to the named cards; the persona
 * comes in only when named, like its reference picture and appended appearance.
 */
export function buildManualIllustratorCharacterPromptInstruction(
  context: AgentContext,
  characterPromptInstruction: string | undefined,
  attachCardAppearance: boolean,
): string | undefined {
  if (!attachCardAppearance) return characterPromptInstruction || undefined;
  // Picked like the reference pictures for the same cast, so "Raven" still names "Raven Blackwood".
  const namedCast = readWriterReferenceNames(context.memory).filter((name) => name.trim().length > 0);
  const cast =
    namedCast.length > 0
      ? selectIllustratorNamedCast(namedCast, context.characters, context.persona)
      : { characters: context.characters, persona: true };
  // #7053 override else card appearance; #10061 the worn outfit on its own line.
  const sources = buildIllustratorAppearanceSources(context, cast);
  if (!characterPromptInstruction) return buildCharacterNegativeTagsReferenceBlock(sources) || undefined;
  return [characterPromptInstruction, buildCharacterAppearanceReferenceBlock(sources)].filter(Boolean).join("\n");
}

/**
 * `[illustrate]` / `[video]` run after their reply is saved, but the agent history was read before it.
 * Adds that reply as the newest history message, so the writer sees the scene the command was written in.
 * When the history already ends with that message, the saved text replaces it (keeping its tracker state).
 */
export function withCommandSourceReply(
  context: AgentContext,
  reply: AgentContext["recentMessages"][number] | null | undefined,
): AgentContext {
  if (!reply?.content.trim()) return context;
  const last = context.recentMessages.at(-1);
  if (reply.id && last?.id === reply.id) {
    if (last.content === reply.content) return context;
    return {
      ...context,
      recentMessages: [...context.recentMessages.slice(0, -1), { ...last, ...reply }],
    };
  }
  return { ...context, recentMessages: [...context.recentMessages, reply] };
}

export function buildManualIllustratorPromptMessages(args: {
  context: AgentContext;
  contextSize: unknown;
  selectedPromptTemplate?: string;
  styleInstruction?: string;
  characterPromptInstruction?: string;
  imagePromptInstructions?: string;
  request?: string;
  /** Generated Videos: the clip offer the Illustrator agent gets, so a manual illustration can become a clip too. */
  videoOffer?: Parameters<typeof formatOptionalVideoOffer>[0] | null;
  /** The Illustrator agent's Context Sources; omitted means the built-in defaults. */
  contextSources?: CustomAgentContextSources;
  /** The Illustrator's resolved Tracker Data sections; omitted means All sections. */
  trackerSections?: TrackerContextSections;
}): ChatMessage[] {
  // Custom prompts may mix visual instructions with schemas or generation conditions.
  // Preserve them intact; the manual contract below overrides only when/how to return the prompt.
  const promptModeInstruction = args.selectedPromptTemplate?.trim();
  // Characters, persona, the current location, lorebook entries, summary and author notes follow
  // the Illustrator's Context Sources, exactly as in an automatic Illustrator run (#8246, #8251, #9426).
  const contextSources = args.contextSources ?? getAgentContextSources({ settings: {} });
  const currentLocation = buildAgentCurrentLocationBlock(args.context, contextSources);
  const referenceContext = buildAgentReferenceContextBlock(args.context, contextSources);
  const trackerSections = args.trackerSections ?? trackerSectionsForAgentTypes(["illustrator"]);
  // The automatic Illustrator's style rules: Game Mode's image rules in a Game chat, else the style profile's block.
  const gameImageStylePrompt = gameImageStylePromptFor(args.context);
  const styleBlock = gameImageStylePrompt
    ? buildGameImageInstructionsBlock(gameImageStylePrompt)
    : buildIllustratorImageStyleInstructionBlock(args.styleInstruction);
  const systemPrompt = [
    promptModeInstruction
      ? [
          "<selected_illustrator_prompt_mode>",
          "Selected Illustrator instructions for the scene, perspective, style, and visual format:",
          promptModeInstruction,
          "</selected_illustrator_prompt_mode>",
        ].join("\n")
      : "No selected Illustrator prompt mode supplied; use one coherent scene illustration.",
    MANUAL_ILLUSTRATION_SYSTEM_PROMPT,
    ...(styleBlock ? [styleBlock] : []),
    args.characterPromptInstruction?.trim() ?? "",
    buildCharacterPersonaContext(args.context, contextSources, trackerSections),
    ...(currentLocation ? [currentLocation] : []),
    ...(referenceContext ? [referenceContext] : []),
  ].join("\n\n");
  const messages: ChatMessage[] = [
    {
      role: "system",
      content: systemPrompt,
      contextKind: "prompt",
    },
  ];
  // The automatic Illustrator's history: HTML stripped, group speakers named, committed tracker state.
  appendAgentHistoryMessages(messages, args.context, {
    contextSize: normalizeAgentContextSize(args.contextSize),
    includeTrackerData: contextSources.trackerData,
    trackerSections,
    maxChars: MANUAL_HISTORY_MESSAGE_MAX_CHARS,
  });
  // The image connection's instructions sit next to the request, as in the automatic
  // Illustrator call, so the writer follows them instead of losing them above the chat (#7357).
  const instruction = appendImagePromptInstructions(
    [
      "<manual_gallery_illustration_request>",
      "Write the image-model prompt now for the current scene. The Illustration button has already selected the output type.",
      ...(args.request ? [`Depict this explicit request: ${args.request}`] : []),
      "</manual_gallery_illustration_request>",
      ...(args.videoOffer ? [formatOptionalVideoOffer(args.videoOffer)] : []),
    ].join("\n"),
    args.imagePromptInstructions,
  );
  const last = messages.at(-1);
  if (last?.role === "user") {
    last.content = `${last.content}\n\n${instruction}`;
  } else {
    messages.push({ role: "user", content: instruction, contextKind: "prompt" });
  }
  return messages;
}

export async function writeManualIllustratorPromptPlan(args: {
  illustratorAgent: ResolvedAgent;
  context: AgentContext;
  styleInstruction?: string;
  characterPromptInstruction?: string;
  imagePromptInstructions?: string;
  request?: string;
  videoOffer?: Parameters<typeof formatOptionalVideoOffer>[0] | null;
  signal?: AbortSignal;
  debugLog?: (message: string, ...args: unknown[]) => void;
}): Promise<ManualIllustratorPromptResult> {
  const selectedPromptTemplate = renderAgentPromptTemplate(
    args.illustratorAgent.promptTemplate,
    args.illustratorAgent.settings,
    args.context,
    { escapeValues: true },
  );
  const builtMessages = buildManualIllustratorPromptMessages({
    context: args.context,
    contextSize: args.illustratorAgent.settings.contextSize,
    selectedPromptTemplate,
    styleInstruction: args.styleInstruction,
    characterPromptInstruction: args.characterPromptInstruction,
    imagePromptInstructions: args.imagePromptInstructions,
    request: args.request,
    videoOffer: args.videoOffer,
    contextSources: getAgentContextSources(args.illustratorAgent),
    trackerSections: resolveAgentTrackerSections(args.illustratorAgent),
  });
  // Writer reference pictures (V-102 Fallback A): the image connection drops them, so the writer sees them.
  const { messages, provider: writerProvider } = withWriterReferencePictures(
    builtMessages,
    args.illustratorAgent.provider,
    args.context.memory,
    writerVisionKey(args.illustratorAgent.connectionId, args.illustratorAgent.model),
    "[illustrate]",
  );
  args.debugLog?.(
    "[debug/illustrator/manual-illustration-prompt] messages:\n%s",
    messages
      .map((message) => `${message.role}:\n${messageTextWithImagesForLog(message.content, message.images)}`)
      .join("\n\n"),
  );

  const maxContext =
    normalizeMaxContext(args.illustratorAgent.provider.maxContextValue) ?? DEFAULT_GENERATION_PARAMS.maxContext;
  const callPromptWriter = async (requestMessages: ChatMessage[]): Promise<ChatCompletionResult> => {
    // Thinking room only takes what the window leaves free; the writer's own budget must still fit (#7131).
    const maxTokens = resolveAgentCallMaxTokens(
      args.illustratorAgent.provider,
      args.illustratorAgent,
      normalizeAgentMaxTokens(args.illustratorAgent.settings.maxTokens, DEFAULT_MANUAL_ILLUSTRATION_MAX_TOKENS),
      { messages: requestMessages, maxContext },
    );
    if (!measureContextBudget(requestMessages, { maxContext, maxTokens }).fits) {
      throw new Error(
        "Manual Illustrator request exceeds the connection context limit. Shorten the selected prompt, reduce the Illustrator context size or Context Sources, or increase the connection context limit.",
      );
    }
    return writerProvider.chatComplete(requestMessages, {
      model: args.illustratorAgent.model,
      // The prompt writer keeps its own temperature; the connection decides whether one is sent (#7131).
      temperature: gateAgentTemperature(args.illustratorAgent, 0.55),
      maxTokens,
      maxContext,
      preserveContext: true,
      enableCaching: args.illustratorAgent.enableCaching,
      anthropicExtendedCacheTtl: args.illustratorAgent.anthropicExtendedCacheTtl,
      cachingAtDepth: args.illustratorAgent.cachingAtDepth,
      ...agentRequestOptions(args.illustratorAgent, true),
      signal: args.signal,
    });
  };

  let response = await callPromptWriter(messages);
  let tokensUsed = response.usage?.totalTokens ?? 0;
  let raw = response.content ?? "";
  let plan = parseManualIllustratorPromptPlan(raw);
  if (!plan && !args.signal?.aborted) {
    logger.warn("[illustrator-manual] Prompt writer returned invalid JSON; retrying once");
    response = await callPromptWriter([
      ...messages,
      { role: "assistant", content: raw.slice(0, 7_000), contextKind: "history" },
      {
        role: "user",
        content:
          'Return the requested JSON object now. "prompt" must be a non-empty string. Do not include shouldGenerate or generateBackground.',
        contextKind: "prompt",
      },
    ]);
    tokensUsed += response.usage?.totalTokens ?? 0;
    raw = response.content ?? "";
    plan = parseManualIllustratorPromptPlan(raw);
  }
  if (!plan) throw new Error("Illustrator returned an invalid manual illustration prompt.");
  args.debugLog?.("[debug/illustrator/manual-illustration-prompt] plan:\n%s", debugJson(plan));
  return { plan, tokensUsed };
}

/**
 * One manual Illustrator request, for every caller (the `[illustrate]` / `[video]` commands and
 * the Illustration button): the caption rules and appearance reference the route's setup put on
 * memory (`illustratorCaptionMemory`), the manual writer, and its `image_prompt` result. The user
 * already asked, so `shouldGenerate` is the host's; `data` adds the caller's own fields.
 */
export async function runManualIllustratorRequest(
  args: Omit<Parameters<typeof writeManualIllustratorPromptPlan>[0], "characterPromptInstruction"> & {
    data?: Record<string, unknown>;
  },
): Promise<AgentResult> {
  const startedAt = Date.now();
  const { data, ...writerArgs } = args;
  const memory = args.context.memory;
  const generated = await writeManualIllustratorPromptPlan({
    ...writerArgs,
    characterPromptInstruction: buildManualIllustratorCharacterPromptInstruction(
      args.context,
      typeof memory._illustratorCharacterPromptInstruction === "string"
        ? memory._illustratorCharacterPromptInstruction
        : undefined,
      memory._illustratorCaptionAppearanceReference === true || memory._illustratorNegativeTagsReference === true,
    ),
  });
  return {
    agentId: args.illustratorAgent.id,
    agentType: "illustrator",
    type: "image_prompt",
    data: { ...generated.plan, shouldGenerate: true, ...data },
    tokensUsed: generated.tokensUsed,
    durationMs: Date.now() - startedAt,
    success: true,
    error: null,
  };
}
