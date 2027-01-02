import { z } from "zod";
import {
  decodeEncodedSpeakerTags,
  splitRoleplaySpeakerParts,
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
  // An extra: a malformed list never costs the reader the dialogue.
  sounds: z
    .array(z.object({ text: z.string().trim().min(1).max(500), speech: z.string().trim().min(1).max(1000) }))
    .max(100)
    .catch([]),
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

  const soundInstruction = input.includeEmotions
    ? `

Some narration is a sound effect standing on its own as a whole sentence or line, such as "Whumm." or "*CRASH!*". List only those in "sounds", in order: "text" is the exact source text, and "speech" is the same text with one cue in [brackets] before it that tells the narrator how to perform the sound (weight, pitch, length, volume), such as "[deep, heavy boom, drawn out] Whumm." At most 80 characters inside the brackets. Never list ordinary narration, dialogue, or a sound word inside a longer sentence. Use an empty list when there are none.`
    : "";

  return `You are preparing a message for text-to-speech reading from a roleplay chat between ${roleplayName} and ${input.user}, but it is possible there are other characters involved and mentioned in the message itself.

Known chat characters: ${participants}
${messageAuthorInstruction}

Some turns may already be wrapped in <speaker="Name">...</speaker> tags. For each tagged turn, use the name from the tag as the speaker and never copy the tags themselves. A tagged turn can also hold actions or descriptions around the spoken words, with or without quotes or *asterisks*. Copy only the words said aloud, as one line per uninterrupted stretch of speech, and skip the actions. An emphasized word inside a spoken sentence, as in "I *really* mean it", is still speech: copy it with its asterisks.

Extract all dialogue lines. Copy every dialogue line exactly without changing any part of it, skip all narration beats, and assign who says it. ${emotionInstruction}${soundInstruction}

Return JSON only in this exact shape:
{"dialogue":[{"speaker":"Name","text":"Exact source dialogue line"${input.includeEmotions ? ',"speech":"Exact dialogue with only inserted [indicators]"' : ""}}]${input.includeEmotions ? ',"sounds":[{"text":"Exact sound effect","speech":"[how it sounds] Exact sound effect"}]' : ""}}

Example input:
Dottore sighs and stands up. "I've had enough of your shenanigans," he drawls. "You're wasting my time, subject. This is your last chance to change my mind before I send you to Lab Thirteen."
A pregnant pause settles in the room.
"Skill issue," Mari chuckles, crossing her arms.

Example output:
{"dialogue":[{"speaker":"Dottore","text":"\\\"I've had enough of your shenanigans,\\\""${input.includeEmotions ? ',"speech":"[Low, steady voice, restrained irritation] \\\"I\'ve had enough of your shenanigans,\\\""' : ""}},{"speaker":"Dottore","text":"\\\"You're wasting my time, subject. This is your last chance to change my mind before I send you to Lab Thirteen.\\\""${input.includeEmotions ? ',"speech":"[Firm, controlled impatience] \\\"You\'re wasting my time, subject. [sigh] This is your last chance to change my mind before I send you to Lab Thirteen.\\\""' : ""}},{"speaker":"Mari","text":"\\\"Skill issue,\\\""${input.includeEmotions ? ',"speech":"[Dry chuckle, faint amusement] \\\"Skill issue,\\\""' : ""}}]${input.includeEmotions ? ',"sounds":[]' : ""}}`;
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

type SpeakerSegment = TTSRoleplaySpeakerExtractorResponse["segments"][number];

/** A quote that ends like a sentence, such as "Later." or "Well," but not the "Exit" on a sign. */
const QUOTED_SPEECH = /"(?=\S)[^"]*[.!?…,—–-]"|[“„][^“”„]*[.!?…,—–-][”“]|«[^«»]*[.!?…,—–-]\s*»|»[^«»]*[.!?…,—–-]«/gu;
const ANY_QUOTE = /"(?=\S)[^"]*"|[“„][^“”„]*[”“]|«[^«»]*»|»[^«»]*«/gu;
const hasWords = (text: string) => /[\p{L}\p{N}]/u.test(text);

/** Give sound effects that stand on their own in the narration a line with their delivery cue. */
function cueNarratedSounds(
  segments: SpeakerSegment[],
  sounds: readonly { text: string; speech: string }[],
): SpeakerSegment[] {
  const result = [...segments];
  let index = 0;
  for (const { text, speech } of sounds) {
    let cued: string;
    try {
      cued = validateAnnotatedDialogue(text, speech);
    } catch {
      continue;
    }
    let start = -1;
    for (let at = index; at < result.length;) {
      const segment = result[at]!;
      start = segment.kind === "narration" ? segment.text.indexOf(text, start + 1) : -1;
      if (start < 0) {
        at++;
        continue;
      }
      // Only the characters beside the sound are read: a long reply can repeat the same word thousands of times.
      let beforeEnd = start;
      while (beforeEnd > 0 && "*_~".includes(segment.text[beforeEnd - 1]!)) beforeEnd--;
      const before = segment.text.slice(0, beforeEnd);
      const lastWordEnd = before.trimEnd().length;
      const startsSentence =
        lastWordEnd === 0 ||
        '.!?…:—"”*_'.includes(before[lastWordEnd - 1]!) ||
        before.slice(lastWordEnd).includes("\n");
      const after = segment.text.slice(start + text.length).replace(/^[*_~]+/, "");
      // Part of a longer sentence: cutting it out would break the sentence into pieces. Look further on.
      if (!startsSentence) continue;
      if (after.trim() && !/[.!?…—][*_~"”]*$/.test(text) && !/^[.!?…—]*[*_~]*[^\S\n]*\n/.test(after)) continue;
      const pieces: SpeakerSegment[] = [{ kind: "narration", text: cued }];
      if (/[\p{L}\p{N}]/u.test(before)) pieces.unshift({ kind: "narration", text: before });
      index = at + pieces.length;
      if (/[\p{L}\p{N}]/u.test(after)) pieces.push({ kind: "narration", text: after });
      result.splice(at, 1, ...pieces);
      break;
    }
  }
  // The reply holds at most this many lines; the cues are the part that can go.
  return result.length > 1001 ? segments : result;
}

/** Build an exact, ordered queue by locating extracted dialogue inside the original message. */
export function parseRoleplaySpeakerExtractorOutput(
  raw: string,
  message: string,
  includeEmotions: boolean,
): TTSRoleplaySpeakerExtractorResponse {
  const extracted = extractedDialogueSchema.parse(JSON.parse(extractJsonObject(raw)));
  const { parts } = splitRoleplaySpeakerParts(decodeEncodedSpeakerTags(message), null, { preserveTurns: true });
  // A tag with no name, or one too long for a line, says nothing about who speaks: the model's answer decides.
  for (const part of parts) {
    const length = part.speaker?.trim().length;
    if (length === 0 || (length ?? 0) > 120) part.speaker = null;
  }
  if (parts.some((part) => part.speaker !== null)) {
    // Providers sometimes echo the wrapper in text but omit it in speech (or vice versa).
    // Strip only structural tags before comparing the actual words and validating the cues.
    const unwrap = (value: string) =>
      splitRoleplaySpeakerParts(decodeEncodedSpeakerTags(value))
        .parts.map((part) => part.text)
        .join("")
        .trim();
    for (const line of extracted.dialogue) {
      line.text = unwrap(line.text);
      if (!line.text) throw new Error("Speaker extractor returned empty dialogue");
      if (line.speech) line.speech = unwrap(line.speech);
    }
  }
  const turnKey = (speaker: string, text: string) => JSON.stringify([speaker.trim(), text.trim()]);
  // Exact tagged turns in reverse order, so the earliest one is always last.
  const taggedTurns = new Map<string, number[]>();
  for (let index = parts.length - 1; index >= 0; index--) {
    const { speaker, text } = parts[index]!;
    if (speaker === null) continue;
    const key = turnKey(speaker, text);
    const turns = taggedTurns.get(key);
    if (turns) turns.push(index);
    else taggedTurns.set(key, [index]);
  }

  // Last part each line can occupy while every later line still fits after it.
  const latestParts = extracted.dialogue.map(() => -1);
  let partIndex = parts.length - 1;
  let end = parts[partIndex]?.text.length ?? 0;
  for (let index = extracted.dialogue.length - 1; index >= 0 && partIndex >= 0;) {
    const lineText = extracted.dialogue[index]!.text;
    const start = end >= lineText.length ? parts[partIndex]!.text.lastIndexOf(lineText, end - lineText.length) : -1;
    if (start >= 0) {
      latestParts[index--] = partIndex;
      end = start;
    } else {
      end = parts[--partIndex]?.text.length ?? 0;
    }
  }

  const matches: { line: (typeof extracted.dialogue)[number]; start: number }[][] = parts.map(() => []);
  const segments: TTSRoleplaySpeakerExtractorResponse["segments"] = [];
  partIndex = 0;
  let cursor = 0;

  for (const [lineIndex, line] of extracted.dialogue.entries()) {
    const turns = taggedTurns.get(turnKey(line.speaker, line.text));
    // Prefer an exact tagged turn over the same words in earlier narration.
    while (turns?.length && (turns.at(-1)! < partIndex || (turns.at(-1) === partIndex && cursor > 0))) turns.pop();
    const turn = turns?.at(-1) ?? -1;
    if (turn > partIndex && turn <= latestParts[lineIndex]!) {
      partIndex = turn;
      cursor = 0;
    }
    let dialogueIndex = parts[partIndex]?.text.indexOf(line.text, cursor) ?? -1;
    while (dialogueIndex < 0 && partIndex < parts.length - 1) {
      cursor = 0;
      dialogueIndex = parts[++partIndex]!.text.indexOf(line.text);
    }
    if (dialogueIndex < 0) {
      throw new Error(`Speaker extractor changed or could not locate a dialogue line from ${line.speaker}`);
    }

    matches[partIndex]!.push({ line, start: dialogueIndex });
    cursor = dialogueIndex + line.text.length;
  }

  for (const [index, part] of parts.entries()) {
    const { speaker, text: source } = part;
    // What the tagged speaker says without interruption, wrapper punctuation included.
    let spoken = "";
    const endTurn = () => {
      if (speaker !== null && spoken.trim()) segments.push({ kind: "dialogue", speaker, text: spoken });
      spoken = "";
    };
    const addAction = (action: string) => {
      endTurn();
      if (action.trim()) segments.push({ kind: "narration", text: action });
    };
    const addGap = (gap: string) => {
      if (speaker === null) return addAction(gap);
      // A tagged turn the model skipped altogether stays with its speaker.
      if (matches[index]!.length === 0 || !hasWords(gap.replace(ANY_QUOTE, ""))) {
        spoken += gap;
        return;
      }
      // The model leaves out what is not said aloud. Quoted speech in there is a line it missed; the rest is action.
      let from = 0;
      for (const quote of [...gap.matchAll(QUOTED_SPEECH), null]) {
        const between = gap.slice(from, quote?.index);
        // A quote mark alone at either end belongs to the line beside it.
        const [, closing = "", action = "", opening = ""] =
          between.match(/^(\s*["”“»](?=\s))?([\s\S]*?)((?<=\s)["“„«]\s*)?$/u) ?? [];
        if (hasWords(action)) {
          spoken += closing;
          addAction(action);
          spoken += opening;
        } else spoken += between;
        if (!quote) break;
        spoken += quote[0];
        from = quote.index + quote[0].length;
      }
    };
    cursor = 0;
    for (const { line, start } of matches[index]!) {
      addGap(source.slice(cursor, start));
      const text = includeEmotions && line.speech ? validateAnnotatedDialogue(line.text, line.speech) : line.text;
      cursor = start + line.text.length;
      if (speaker !== null) spoken += text;
      else segments.push({ kind: "dialogue", speaker: line.speaker, text });
    }
    addGap(source.slice(cursor));
    endTurn();
  }
  return ttsRoleplaySpeakerExtractorResponseSchema.parse({
    segments: includeEmotions ? cueNarratedSounds(segments, extracted.sounds) : segments,
  });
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
