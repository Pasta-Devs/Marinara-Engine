import {
  DEFAULT_GENERATION_PARAMS,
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
import { debugJson } from "../../lib/logger.js";
import { messageTextWithImagesForLog } from "../../lib/log-redaction.js";
import {
  agentRequestOptions,
  appendAgentHistoryMessages,
  buildAgentCurrentLocationBlock,
  buildAgentReferenceSections,
  insertAgentAuthorNotes,
  buildCommittedTrackerStateContext,
  buildGameImageInstructionsBlock,
  buildIllustratorCharacterPromptInstructionBlock,
  buildIllustratorLookBlocks,
  buildLoreBlock,
  fallbackAgentOf,
  formatAgentReplyForPrompt,
  gameImageStylePromptFor,
  gateAgentTemperature,
  jsonAgentResponseFormatOverride,
  normalizeAgentContextSize,
  prepareAgentProviderMessages,
  renderAgentPromptTemplate,
  resolveAgentCallMaxTokens,
  runAgentModelCall,
} from "../agents/agent-executor.js";
import type { ResolvedAgent } from "../agents/agent-pipeline.js";
import {
  buildCurrentGameStateJson,
  resolveAgentTrackerSections,
  trackerSectionsForAgentTypes,
  type TrackerContextSections,
} from "../agents/agent-tracker-context.js";
import { estimateMessagesTokens, measureContextBudget, type ChatMessage } from "../llm/base-provider.js";
import { runWithFallbackAgents } from "./fallback-notification.js";
import { normalizeAgentMaxTokens, normalizeMaxContext } from "./generation-parameters.js";
import { showRoleplayMasksIn } from "./roleplay-commands.js";
import { appendImagePromptInstructions, formatOptionalVideoOffer } from "./image-prompt-instructions.js";
import {
  readWriterReferenceNames,
  WRITER_REFERENCE_NAMES_MEMORY_KEY,
  withWriterReferencePictures,
  writerVisionKey,
} from "../image/writer-reference-pictures.js";
import { isRecord, trimmedStringOrEmpty } from "../../utils/large-json.js";
import { selectIllustratorNamedCast } from "../image/illustrator-references.js";

const DEFAULT_MANUAL_ILLUSTRATION_MAX_TOKENS = 1_800;
// Opens the system prompt, like the automatic agents' <role>, so the writer knows its job before the cards.
const MANUAL_ILLUSTRATION_ROLE = [
  "<role>",
  "You are the Illustrator prompt writer for a manual Gallery illustration request.",
  "</role>",
].join("\n");
const MANUAL_ILLUSTRATION_SYSTEM_PROMPT = [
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
  /** Generated videos: the planner asked for a clip of this picture (Pictures and clips). */
  generateVideo?: boolean;
  /** Generated videos: how the clip moves, written to the video connection's instructions. */
  videoPrompt?: string;
};

export type ManualIllustratorPromptResult = {
  plan: ManualIllustratorPromptPlan;
  tokensUsed: number;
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

function normalizeCharacterNames(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return Array.from(
    new Set(
      value
        .map(trimmedStringOrEmpty)
        .filter(Boolean)
        .map((name) => name.slice(0, 120)),
    ),
  ).slice(0, NOVELAI_V5_MAX_CHARACTER_PROMPTS);
}

function normalizeAspectRatio(value: unknown): ManualIllustratorPromptPlan["aspectRatio"] {
  const normalized = trimmedStringOrEmpty(value).toLowerCase();
  if (normalized === "portrait" || normalized === "landscape" || normalized === "square") {
    return normalized;
  }
  return "";
}

export function parseManualIllustratorPromptPlan(value: unknown): ManualIllustratorPromptPlan | null {
  const record = showRoleplayMasksIn(parseRecord(value));
  const prompt = trimmedStringOrEmpty(record.prompt ?? record.imagePrompt ?? record.description);
  if (!prompt) return null;
  const characters = record.characters ?? record.visibleCharacters;
  return {
    prompt,
    negativePrompt: trimmedStringOrEmpty(record.negativePrompt ?? record.negative_prompt),
    style: trimmedStringOrEmpty(record.style ?? record.artStyle),
    ...(Array.isArray(characters) ? { characters: normalizeCharacterNames(characters) } : {}),
    aspectRatio: normalizeAspectRatio(record.aspectRatio ?? record.aspect_ratio),
    reason: trimmedStringOrEmpty(record.reason).slice(0, 500),
    characterPrompts: Array.isArray(record.characterPrompts) ? record.characterPrompts.slice(0, 32) : [],
    ...(record.generateVideo === true ? { generateVideo: true } : {}),
    ...(trimmedStringOrEmpty(record.videoPrompt)
      ? { videoPrompt: trimmedStringOrEmpty(record.videoPrompt).slice(0, 2_000) }
      : {}),
  };
}

/**
 * The newest message, when it is the assistant's, is the reply the writer draws from. Like the automatic
 * Illustrator's `<assistant_response>`, it leaves the history and sits next to the request. The button's
 * history ends with that reply; `[illustrate]` / `[video]` add theirs with `withCommandSourceReply`.
 */
function splitNewestAssistantReply(context: AgentContext): {
  history: AgentContext;
  reply: AgentContext["recentMessages"][number] | null;
  replyText: string;
} {
  const newest = context.recentMessages.at(-1);
  const replyText = newest?.role === "assistant" ? formatAgentReplyForPrompt(newest) : "";
  if (!newest || !replyText) return { history: context, reply: null, replyText: "" };
  return { history: { ...context, recentMessages: context.recentMessages.slice(0, -1) }, reply: newest, replyText };
}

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
 * The cast a manual illustration was asked for (`/illustrate characters="…"`): the writer's reference pictures,
 * appearance reference and captions follow these names, as for `[illustrate: characters="…"]`. No names leaves the
 * context as it is.
 */
export function withManualIllustratorCast(context: AgentContext, names: readonly string[] | undefined): AgentContext {
  if (!names?.length) return context;
  return { ...context, memory: { ...context.memory, [WRITER_REFERENCE_NAMES_MEMORY_KEY]: [...names] } };
}

/**
 * The picked names as the cards spell them, so the picture's `characters` list matches what the writer's captions
 * call each person ("Raven" is "Raven Blackwood"). A name no card or persona matches stays as typed.
 */
export function resolveManualIllustratorCastNames(
  context: Pick<AgentContext, "characters" | "persona">,
  names: readonly string[],
): string[] {
  const resolved: string[] = [];
  for (const name of names) {
    const cast = selectIllustratorNamedCast([name], context.characters, context.persona);
    const matches = [
      ...cast.characters.map((character) => character.name),
      ...(cast.persona ? [context.persona!.name] : []),
    ];
    for (const match of matches.length > 0 ? matches : [name]) {
      if (!resolved.some((existing) => existing.toLowerCase() === match.toLowerCase())) resolved.push(match);
    }
  }
  return resolved;
}

/**
 * The names the user picked, read back from a manual run's data. The picture's `characters` list holds the cards'
 * spellings ("Alice Smith"), which the image step would re-resolve ("Smith" is the persona); the picks as typed keep
 * it to exactly those people. Null when no cast was picked.
 */
export function readManualIllustratorPickedCast(data: Record<string, unknown>): string[] | null {
  const picked = data.pickedCharacters;
  if (!Array.isArray(picked)) return null;
  const names = picked.filter((name): name is string => typeof name === "string" && name.trim().length > 0);
  return names.length > 0 ? names : null;
}

/** The request the writer depicts, with the cast spelled out the way `[illustrate: characters="…"]` does. */
export function withManualIllustratorCastRequest(
  request: string | undefined,
  names: readonly string[] | undefined,
): string | undefined {
  if (!names?.length) return request;
  return [request, `Involved characters: ${names.join(", ")}. Depict only these participants.`]
    .filter(Boolean)
    .join("\n");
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
  /** Generated videos: the clip offer the Illustrator agent gets, so a manual illustration can become a clip too. */
  videoOffer?: Parameters<typeof formatOptionalVideoOffer>[0] | null;
  /** The Illustrator agent's Context sources; omitted means the built-in defaults. */
  contextSources?: CustomAgentContextSources;
  /** The Illustrator's resolved Tracker data sections; omitted means All sections. */
  trackerSections?: TrackerContextSections;
}): ChatMessage[] {
  // Custom prompts may mix visual instructions with schemas or generation conditions.
  // Preserve them intact; the manual contract below overrides only when/how to return the prompt.
  const promptModeInstruction = args.selectedPromptTemplate?.trim();
  // Characters, persona, the current location, lorebook entries, summary and author notes follow
  // the Illustrator's Context sources, exactly as in an automatic Illustrator run (#8246, #8251, #9426).
  const contextSources = args.contextSources ?? getAgentContextSources({ settings: {} });
  const trackerSections = args.trackerSections ?? trackerSectionsForAgentTypes(["illustrator"]);
  const currentGameState = contextSources.trackerData
    ? buildCurrentGameStateJson(args.context.gameState, trackerSections)
    : null;
  // Game mode's image rules replace the style profile's block in a Game chat, as for the automatic Illustrator.
  const gameImageStylePrompt = gameImageStylePromptFor(args.context);
  const reference = buildAgentReferenceSections(args.context, contextSources);
  // This turn's data goes after the history, before the reply, as for the automatic agents (#10162).
  const lorebookAfterChat = contextSources.activatedLorebookEntriesAfterChat === true;
  const turnContext = [
    lorebookAfterChat ? reference.lorebook : "",
    currentGameState ? ["<current_game_state>", currentGameState, "</current_game_state>"].join("\n") : "",
    buildAgentCurrentLocationBlock(args.context, contextSources),
  ]
    .filter(Boolean)
    .join("\n\n");
  // The automatic agents' order (#10162): role, the instructions and fixed rules, the cards, then the rest.
  const systemPrompt = [
    MANUAL_ILLUSTRATION_ROLE,
    promptModeInstruction
      ? [
          "<selected_illustrator_prompt_mode>",
          "Selected Illustrator instructions for the scene, perspective, style, and visual format:",
          promptModeInstruction,
          "</selected_illustrator_prompt_mode>",
        ].join("\n")
      : "No selected Illustrator prompt mode supplied; use one coherent scene illustration.",
    MANUAL_ILLUSTRATION_SYSTEM_PROMPT,
    ...buildIllustratorLookBlocks(args.context, args.styleInstruction, gameImageStylePrompt),
    gameImageStylePrompt ? buildGameImageInstructionsBlock(gameImageStylePrompt) : "",
    buildLoreBlock(args.context, contextSources),
    buildIllustratorCharacterPromptInstructionBlock(args.characterPromptInstruction),
    reference.summary,
    lorebookAfterChat ? "" : reference.lorebook,
  ]
    .filter(Boolean)
    .join("\n\n");
  const messages: ChatMessage[] = [
    {
      role: "system",
      content: systemPrompt,
      contextKind: "prompt",
    },
  ];
  // The automatic Illustrator's history: HTML stripped, group speakers named, committed tracker state.
  // Its window is the messages before the reply, like an automatic run, which reads history before the reply exists.
  const { history, reply, replyText } = splitNewestAssistantReply(args.context);
  appendAgentHistoryMessages(messages, history, {
    // Chat History off sends no earlier turns, as for the automatic Illustrator; the reply still goes below.
    contextSize: contextSources.chatHistory ? normalizeAgentContextSize(args.contextSize) : 0,
    includeTrackerData: contextSources.trackerData,
    trackerSections,
  });
  insertAgentAuthorNotes(messages, reference.authorNotes, args.context.authorNotesDepth);
  // The reply's own committed tracker state follows it once, as its history turn would have carried it.
  const replyTrackerState =
    reply && contextSources.trackerData && reply.gameState
      ? buildCommittedTrackerStateContext(reply, trackerSections, {})
      : null;
  // The image connection's instructions sit next to the request, as in the automatic
  // Illustrator call, so the writer follows them instead of losing them above the chat (#7357).
  const instruction = appendImagePromptInstructions(
    [
      ...(turnContext ? [turnContext, ""] : []),
      ...(replyText ? ["<assistant_response>", replyText, "</assistant_response>"] : []),
      ...(replyTrackerState ? [replyTrackerState] : []),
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

/**
 * A request over the window loses its oldest chat turns first, as the automatic agents' context fit does. The last
 * `keepLast` messages stay.
 */
function dropOldestHistoryTurns(messages: ChatMessage[], excessTokens: number, keepLast: number): ChatMessage[] {
  const dropped = new Set<ChatMessage>();
  for (const message of messages.slice(0, -keepLast)) {
    if (excessTokens <= 0) break;
    if (message.contextKind !== "history") continue;
    dropped.add(message);
    excessTokens -= estimateMessagesTokens([message]);
  }
  return dropped.size > 0 ? messages.filter((message) => !dropped.has(message)) : messages;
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
  const agent = args.illustratorAgent;
  // Conditional macros flattened as for every agent call (`runAgent`).
  const builtMessages = prepareAgentProviderMessages(
    buildManualIllustratorPromptMessages({
      context: args.context,
      contextSize: agent.settings.contextSize,
      selectedPromptTemplate,
      styleInstruction: args.styleInstruction,
      characterPromptInstruction: args.characterPromptInstruction,
      imagePromptInstructions: args.imagePromptInstructions,
      request: args.request,
      videoOffer: args.videoOffer,
      contextSources: getAgentContextSources(agent),
      trackerSections: resolveAgentTrackerSections(agent),
    }),
  );
  // Writer reference pictures (V-102 Fallback A): the image connection drops them, so the writer sees them.
  const { messages: writerMessages, provider: writerProvider } = withWriterReferencePictures(
    builtMessages,
    agent.provider,
    args.context.memory,
    writerVisionKey(agent.connectionId, agent.model),
    "[illustrate]",
  );

  const maxContext = normalizeMaxContext(agent.provider.maxContextValue) ?? DEFAULT_GENERATION_PARAMS.maxContext;
  const measureRequest = (requestMessages: ChatMessage[]) => {
    // Thinking room only takes what the window leaves free; the writer's own budget must still fit (#7131).
    const maxTokens = resolveAgentCallMaxTokens(
      agent.provider,
      agent,
      normalizeAgentMaxTokens(agent.settings.maxTokens, DEFAULT_MANUAL_ILLUSTRATION_MAX_TOKENS),
      { messages: requestMessages, maxContext },
    );
    return measureContextBudget(requestMessages, { maxContext, maxTokens });
  };
  const fitHistory = (requestMessages: ChatMessage[], keepLast: number) => {
    const { estimatedTokens, inputBudget } = measureRequest(requestMessages);
    return dropOldestHistoryTurns(requestMessages, estimatedTokens - inputBudget, keepLast);
  };
  // The final message is the request with the newest reply. A chat that ends on the user has no reply in it: the scene
  // is the user's turn, which author's notes can separate from the request, so everything from that turn on stays.
  const sceneIndex = splitNewestAssistantReply(args.context).replyText
    ? -1
    : writerMessages.map((message) => message.contextKind).lastIndexOf("history");
  const keptAtEnd = sceneIndex < 0 ? 1 : writerMessages.length - sceneIndex;
  const messages = fitHistory(writerMessages, keptAtEnd);
  args.debugLog?.(
    "[debug/illustrator/manual-illustration-prompt] messages:\n%s",
    messages
      .map((message) => `${message.role}:\n${messageTextWithImagesForLog(message.content, message.images)}`)
      .join("\n\n"),
  );

  // The prompt writer keeps its own temperature; the connection decides whether one is sent (#7131).
  const temperature = gateAgentTemperature(agent, 0.55);
  // Measured per attempt: the repair retry carries the invalid reply too, so it must fit again.
  const callOptions = (requestMessages: ChatMessage[]) => {
    const { fits, maxTokens } = measureRequest(requestMessages);
    if (!fits) {
      throw new Error(
        "Manual Illustrator request exceeds the connection context limit. Shorten the selected prompt, reduce the Illustrator context size or Context sources, or increase the connection context limit.",
      );
    }
    return {
      model: agent.model,
      temperature,
      maxTokens,
      maxContext,
      preserveContext: true,
      enableCaching: agent.enableCaching,
      anthropicExtendedCacheTtl: agent.anthropicExtendedCacheTtl,
      cachingAtDepth: agent.cachingAtDepth,
      ...agentRequestOptions(agent, true),
      ...jsonAgentResponseFormatOverride(agent, agent.model),
    };
  };

  // The agent call core: agent_debug events, progress and the inactivity timeout, and a connection
  // fallback notice that names the Illustrator (#10017). It streams for progress but keeps no streamed
  // text (keepalive-only tokens), so a primary that fails after a partial reply can still fall back.
  const call = await runWithFallbackAgents([fallbackAgentOf(agent)], () =>
    runAgentModelCall({
      config: agent,
      context: args.context,
      provider: writerProvider,
      model: agent.model,
      messages,
      temperature,
      callOptions,
      stream: args.context.streaming !== false,
      collectStreamedText: false,
      signal: args.signal,
      startTime: Date.now(),
      evaluate: (raw) => {
        const plan = parseManualIllustratorPromptPlan(raw);
        return {
          value: plan,
          retryMessages: plan
            ? null
            : fitHistory(
                [
                  ...messages,
                  { role: "assistant", content: raw.slice(0, 7_000), contextKind: "history" },
                  {
                    role: "user",
                    content:
                      'Return the requested JSON object now. "prompt" must be a non-empty string. Do not include shouldGenerate or generateBackground.',
                    contextKind: "prompt",
                  },
                ],
                keptAtEnd + 2,
              ),
        };
      },
    }),
  );
  const plan = call.value;
  if (!plan) throw new Error("Illustrator returned an invalid manual illustration prompt.");
  args.debugLog?.("[debug/illustrator/manual-illustration-prompt] plan:\n%s", debugJson(plan));
  return { plan, tokensUsed: call.totalTokens };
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
