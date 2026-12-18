import { z } from "zod";
import {
  ttsRoleplaySpeakerExtractorResponseSchema,
  type TTSRoleplaySpeakerExtractorResponse,
} from "@marinara-engine/shared";
import { createAppSettingsStorage } from "../storage/app-settings.storage.js";
import { TTS_EMOTION_CUE_GUIDANCE } from "../tts-emotion-guidance.js";
import { createConnectionsStorage } from "../storage/connections.storage.js";
import { getChatGenerationTimeoutMs } from "../../config/runtime-config.js";
import { logger, logDebugOverride } from "../../lib/logger.js";
import { createLLMProvider } from "../llm/provider-registry.js";
import { resolveBaseUrl } from "../generation/connection-base-url.js";
import { resolveStoredChatOptions, resolveStoredMaxTokens } from "../generation/generation-parameters.js";
import { clampGenerationMaxOutputTokens } from "../generation/output-token-limits.js";
import { withAlwaysOnThinkingHeadroom } from "../generation/agent-generation-parameters.js";
import { loadConfig } from "./tts-settings.js";

export const roleplaySpeakerExtractorSchema = z.object({
  message: z.string().trim().min(1).max(100_000),
  group: z.string().trim().max(500).default(""),
  user: z.string().trim().max(120).default("User"),
  characters: z.array(z.string().trim().min(1).max(120)).max(100).default([]),
  messageAuthor: z.string().trim().max(120).default(""),
  debugMode: z.boolean().default(false),
});

const extractedDialogueSchema = z.object({
  dialogue: z
    .array(
      z.object({
        speaker: z.string().trim().min(1).max(120),
        text: z.string().trim().min(1).max(100_000),
        speech: z.string().trim().min(1).max(100_000).optional(),
      }),
    )
    .max(500),
});

export function buildRoleplaySpeakerExtractorPrompt(input: {
  group: string;
  user: string;
  characters: string[];
  messageAuthor?: string;
  includeEmotions: boolean;
}): string {
  const participants = input.characters.length > 0 ? input.characters.join(", ") : "the roleplay characters";
  const roleplayName = input.group || participants;
  const messageAuthorInstruction = input.messageAuthor
    ? `This response was generated for ${input.messageAuthor}. Use that exact name for dialogue not explicitly attributed to a different speaker.`
    : "";
  const emotionInstruction = input.includeEmotions
    ? `In "speech", copy the exact dialogue and insert emotional indicators directly in [brackets] before the words they affect. ${TTS_EMOTION_CUE_GUIDANCE} Preserve every original word, punctuation mark, quote, and space; only insert bracketed cues and their separating spaces. Do not otherwise add, remove, reorder, or rewrite any dialogue.`
    : 'Do not add emotional indicators. Omit the "speech" field.';

  return `You are preparing a message for text-to-speech reading from a roleplay chat between ${roleplayName} and ${input.user}, but it is possible there are other characters involved and mentioned in the message itself.

Known chat characters: ${participants}
${messageAuthorInstruction}

Extract all dialogue lines. Copy every dialogue line exactly without changing any part of it, skip all narration beats, and assign who says it. ${emotionInstruction}

Return JSON only in this exact shape:
{"dialogue":[{"speaker":"Name","text":"Exact source dialogue line"${input.includeEmotions ? ',"speech":"Exact dialogue with only inserted [indicators]"' : ""}}]}

Example input:
Dottore sighs and stands up. "I've had enough of your shenanigans," he drawls. "You're wasting my time, subject. This is your last chance to change my mind before I send you to Lab Thirteen."
A pregnant pause settles in the room.
"Skill issue," Mari chuckles, crossing her arms.

Example output:
{"dialogue":[{"speaker":"Dottore","text":"\\\"I've had enough of your shenanigans,\\\""${input.includeEmotions ? ',"speech":"[Low, steady voice, restrained irritation] \\\"I\'ve had enough of your shenanigans,\\\""' : ""}},{"speaker":"Dottore","text":"\\\"You're wasting my time, subject. This is your last chance to change my mind before I send you to Lab Thirteen.\\\""${input.includeEmotions ? ',"speech":"[Firm, controlled impatience] \\\"You\'re wasting my time, subject. [sigh] This is your last chance to change my mind before I send you to Lab Thirteen.\\\""' : ""}},{"speaker":"Mari","text":"\\\"Skill issue,\\\""${input.includeEmotions ? ',"speech":"[Dry chuckle, faint amusement] \\\"Skill issue,\\\""' : ""}}]}`;
}

export function buildRoleplaySpeakerExtractorUserPrompt(message: string): string {
  // Some Responses-compatible providers validate only input messages, not
  // system instructions, before allowing json_object response formatting.
  return `Return the extracted dialogue as a json object matching the requested schema.\n\nMessage to prepare:\n${message}`;
}

function extractJsonObject(value: string): string {
  const fenced = value.match(/```(?:json)?\s*([\s\S]*?)```/i)?.[1]?.trim();
  if (fenced) return fenced;
  const start = value.indexOf("{");
  const end = value.lastIndexOf("}");
  if (start < 0 || end <= start) throw new Error("Speaker extractor returned no JSON object");
  return value.slice(start, end + 1);
}

function validateAnnotatedDialogue(source: string, speech: string): string {
  let sourceCursor = 0;
  let speechCursor = 0;
  while (speechCursor < speech.length) {
    if (speech[speechCursor] === "[") {
      let indicatorEnd = -1;
      for (let cursor = speechCursor + 1; cursor <= speechCursor + 81 && cursor < speech.length; cursor++) {
        if (speech[cursor] === "\r" || speech[cursor] === "\n") break;
        if (speech[cursor] === "]") {
          indicatorEnd = cursor;
          break;
        }
      }
      if (indicatorEnd > speechCursor + 1) {
        const bracketSpan = speech.slice(speechCursor, indicatorEnd + 1);
        if (source.startsWith(bracketSpan, sourceCursor)) {
          sourceCursor += bracketSpan.length;
          speechCursor += bracketSpan.length;
        } else {
          speechCursor = indicatorEnd + 1;
          if (speech[speechCursor] === " " && source[sourceCursor] !== " ") speechCursor += 1;
        }
        continue;
      }
    }

    if (sourceCursor >= source.length || speech[speechCursor] !== source[sourceCursor]) {
      throw new Error("Speaker extractor changed dialogue while adding emotion indicators");
    }
    sourceCursor += 1;
    speechCursor += 1;
  }
  if (sourceCursor === source.length) return speech;
  throw new Error("Speaker extractor changed dialogue while adding emotion indicators");
}

/** Build an exact, ordered queue by locating extracted dialogue inside the original message. */
export function parseRoleplaySpeakerExtractorOutput(
  raw: string,
  message: string,
  includeEmotions: boolean,
): TTSRoleplaySpeakerExtractorResponse {
  const extracted = extractedDialogueSchema.parse(JSON.parse(extractJsonObject(raw)));
  const segments: TTSRoleplaySpeakerExtractorResponse["segments"] = [];
  let cursor = 0;

  for (const line of extracted.dialogue) {
    const dialogueIndex = message.indexOf(line.text, cursor);
    if (dialogueIndex < 0) {
      throw new Error(`Speaker extractor changed or could not locate a dialogue line from ${line.speaker}`);
    }

    const narration = message.slice(cursor, dialogueIndex);
    if (narration.trim()) segments.push({ kind: "narration", text: narration });
    segments.push({
      kind: "dialogue",
      speaker: line.speaker,
      text:
        includeEmotions && line.speech
          ? validateAnnotatedDialogue(line.text, line.speech)
          : message.slice(dialogueIndex, dialogueIndex + line.text.length),
    });
    cursor = dialogueIndex + line.text.length;
  }

  const trailingNarration = message.slice(cursor);
  if (trailingNarration.trim()) segments.push({ kind: "narration", text: trailingNarration });
  return ttsRoleplaySpeakerExtractorResponseSchema.parse({ segments });
}

function withoutTemperatureCustomParameter(value: Record<string, unknown> | undefined): Record<string, unknown> {
  if (!value) return {};
  return Object.fromEntries(Object.entries(value).filter(([key]) => key.toLowerCase() !== "temperature"));
}

/** What POST /api/tts/roleplay-speaker-extractor sends: the ordered segments, or a refusal's status and body. */
export type RoleplaySpeakerExtractorAnswer =
  { code: 200; body: TTSRoleplaySpeakerExtractorResponse } | { code: 400 | 502; body: Record<string, unknown> };

/** Uses one isolated LLM call to classify the newest Roleplay message for ordered TTS playback. */
export async function extractRoleplaySpeakers(
  storage: ReturnType<typeof createAppSettingsStorage>,
  connections: ReturnType<typeof createConnectionsStorage>,
  input: z.infer<typeof roleplaySpeakerExtractorSchema>,
): Promise<RoleplaySpeakerExtractorAnswer> {
  const cfg = await loadConfig(storage);
  if (!cfg.roleplaySpeakerExtractorEnabled) {
    return { code: 400, body: { error: "Roleplay speaker extractor is not enabled" } };
  }

  const configuredConnectionId = cfg.roleplaySpeakerExtractorConnectionId.trim();
  const connection = configuredConnectionId
    ? await connections.getWithKey(configuredConnectionId)
    : await connections.getDefaultForAgents();
  if (!connection) {
    return {
      code: 400,
      body: {
        error: configuredConnectionId
          ? "The selected Roleplay speaker extractor connection is unavailable"
          : "No default agent connection is configured for Roleplay speaker extractor",
      },
    };
  }
  if (
    connection.provider === "image_generation" ||
    connection.provider === "video_generation" ||
    connection.provider === "audio"
  ) {
    return { code: 400, body: { error: "Roleplay speaker extractor requires a language-model connection" } };
  }

  const baseUrl = resolveBaseUrl(connection);
  if (!baseUrl || !connection.model.trim()) {
    return { code: 400, body: { error: "Roleplay speaker extractor connection has no usable model or Base URL" } };
  }

  const includeEmotions = cfg.roleplaySpeakerExtractorEmotionsEnabled;
  const systemPrompt = buildRoleplaySpeakerExtractorPrompt({
    group: input.group,
    user: input.user || "User",
    characters: input.characters,
    messageAuthor: input.messageAuthor,
    includeEmotions,
  });
  const userPrompt = buildRoleplaySpeakerExtractorUserPrompt(input.message);
  logDebugOverride(input.debugMode, "[debug/tts/speaker-extractor] system prompt:\n%s", systemPrompt);
  logDebugOverride(input.debugMode, "[debug/tts/speaker-extractor] user prompt:\n%s", userPrompt);

  const storedOptions = resolveStoredChatOptions(connection.defaultParameters, connection.provider, connection.model);
  const maxTokens = withAlwaysOnThinkingHeadroom({
    provider: connection.provider,
    model: connection.model,
    maxTokens: clampGenerationMaxOutputTokens({
      provider: connection.provider,
      model: connection.model,
      maxTokens: resolveStoredMaxTokens(connection.defaultParameters, 8192),
      maxTokensOverride: connection.maxTokensOverride,
    }),
    reasoningEffort: storedOptions.reasoningEffort,
    maxTokensOverride: connection.maxTokensOverride,
  });
  const provider = createLLMProvider(
    connection.provider,
    baseUrl,
    connection.apiKey,
    connection.maxContext,
    connection.openrouterProvider,
    connection.maxTokensOverride,
    connection.claudeFastMode === "true",
    connection.treatAsLocalEndpoint === "true",
    undefined,
    connection.id,
  );

  try {
    const {
      temperature: _storedTemperature,
      customParameters,
      enabledParameters,
      ...connectionOptions
    } = storedOptions;
    const result = await provider.chatComplete(
      [
        { role: "system", content: systemPrompt },
        { role: "user", content: userPrompt },
      ],
      {
        ...connectionOptions,
        model: connection.model,
        maxTokens,
        maxContext: connection.maxContext,
        customParameters: withoutTemperatureCustomParameter(customParameters),
        enabledParameters: {
          ...enabledParameters,
          temperature: false,
          maxTokens: true,
        },
        enableCaching: connection.enableCaching === "true",
        anthropicExtendedCacheTtl: connection.anthropicExtendedCacheTtl === "true",
        cachingAtDepth: Number(connection.cachingAtDepth) || 5,
        responseFormat: { type: "json_object" },
        debugMode: input.debugMode,
        signal: AbortSignal.timeout(getChatGenerationTimeoutMs()),
      },
    );
    const raw = result.content?.trim() ?? "";
    logDebugOverride(input.debugMode, "[debug/tts/speaker-extractor] raw response:\n%s", raw);
    if (!raw) throw new Error("Speaker extractor returned an empty response");
    return { code: 200, body: parseRoleplaySpeakerExtractorOutput(raw, input.message, includeEmotions) };
  } catch (error) {
    logger.warn(error, "Roleplay speaker extractor failed with connection %s", connection.id);
    return {
      code: 502,
      body: {
        error: "Roleplay speaker extractor failed",
        detail: error instanceof Error ? error.message : "Unknown provider error",
      },
    };
  }
}
