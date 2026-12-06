import {
  ttsRoleplaySpeakerExtractorResponseSchema,
  type TTSConfig,
  type TTSRoleplaySpeakerExtractorResponse,
  type TTSRoleplaySpeakerSegment,
} from "@marinara-engine/shared";
import { api } from "./api-client";
import {
  deleteCachedTTSAudioKeys,
  getCachedTTSAudioBlob,
  getOrCreateCachedTTSAudioBlob,
  setCachedTTSAudioBlob,
  TTS_EDITED_SPEAKER_SEGMENTS_KEY_PREFIX,
  TTS_SPEAKER_SEGMENTS_KEY_PREFIX,
} from "./tts-audio-cache";
import {
  buildTTSVoiceRequests,
  cleanTTSInputText,
  filterTTSText,
  hashTTSCacheKey,
  normalizeTTSCharacterName,
  getTTSPersonaVoice,
  isTTSNarratorSourceLine,
  isTTSPersonaSpeaker,
  resolveTTSNarratorVoice,
  resolveTTSVoiceForSpeaker,
  splitTTSChunks,
  type TTSVoiceRequest,
  type TTSVoicePersona,
} from "./tts-dialogue";

export type ExtractRoleplayTTSSpeakersInput = {
  message: string;
  group: string;
  user: string;
  characters: string[];
  messageAuthor?: string;
  debugMode: boolean;
};

export async function extractRoleplayTTSSpeakers(
  input: ExtractRoleplayTTSSpeakersInput,
): Promise<TTSRoleplaySpeakerExtractorResponse> {
  const response = await api.post<unknown>("/tts/roleplay-speaker-extractor", input);
  return ttsRoleplaySpeakerExtractorResponseSchema.parse(response);
}

export type MessageTTSVoiceRequestsInput = {
  text: string;
  config: TTSConfig;
  fallbackSpeaker?: string | null;
  fallbackCharacterId?: string | null;
  resolveCharacterIdForSpeaker?: (speaker?: string | null) => string | null | undefined;
  persona?: TTSVoicePersona | null;
  isAmbiguousSpeaker?: (speaker?: string | null) => boolean;
  /** Given for a Roleplay reply: while the speaker extractor is on, it splits the text by speaker. */
  speakers?: {
    chatName?: string | null;
    characters: string[];
    user?: string | null;
    messageAuthor?: string | null;
    debugMode: boolean;
  } | null;
  /** Only reuse an answer the extractor already gave for this text; never ask it. */
  cachedOnly?: boolean;
};

/** Compute the deterministic cache key for a message's extracted speaker segments. */
export function computeTTSSpeakerSegmentsCacheKey(
  input: Pick<MessageTTSVoiceRequestsInput, "text" | "config" | "speakers">,
): { extractorInput: ExtractRoleplayTTSSpeakersInput; speakersCacheKey: string } | null {
  const { text, config, speakers } = input;
  if (!speakers || !config.roleplaySpeakerExtractorEnabled) return null;
  const extractorInput: ExtractRoleplayTTSSpeakersInput = {
    message: filterTTSText(text, config),
    group: speakers.chatName || speakers.characters.join(", "),
    user: speakers.user || "User",
    characters: speakers.characters,
    messageAuthor: speakers.messageAuthor ?? undefined,
    debugMode: speakers.debugMode,
  };
  const { debugMode: _debugMode, ...prompt } = extractorInput;
  const speakersCacheKey = `${TTS_SPEAKER_SEGMENTS_KEY_PREFIX}${hashTTSCacheKey(
    JSON.stringify([config.roleplaySpeakerExtractorEmotionsEnabled, prompt]),
  )}`;
  return { extractorInput, speakersCacheKey };
}

/** Separate cache key for user-edited speaker scripts so Clear cached voice preserves manual edits. */
export function editedTTSSpeakerSegmentsCacheKey(speakersCacheKey: string): string {
  const suffix = speakersCacheKey.startsWith(TTS_SPEAKER_SEGMENTS_KEY_PREFIX)
    ? speakersCacheKey.slice(TTS_SPEAKER_SEGMENTS_KEY_PREFIX.length)
    : speakersCacheKey;
  return `${TTS_EDITED_SPEAKER_SEGMENTS_KEY_PREFIX}${suffix}`;
}

/** Read previously extracted (or user-edited) speaker segments from cache without calling the extractor LLM. */
export async function readCachedRoleplayTTSSegments(
  speakersCacheKey: string,
): Promise<TTSRoleplaySpeakerSegment[] | null> {
  const edited = await getCachedTTSAudioBlob(editedTTSSpeakerSegmentsCacheKey(speakersCacheKey));
  const saved = edited ?? (await getCachedTTSAudioBlob(speakersCacheKey));
  if (!saved) return null;
  try {
    const { segments } = ttsRoleplaySpeakerExtractorResponseSchema.parse(JSON.parse(await saved.text()));
    return segments;
  } catch {
    return null;
  }
}

/**
 * Validate and save speaker segments back into the cache (#10313).
 *
 * - `userEdited: true` (default) writes to the dedicated edited-script key so
 *   Clear cached voice drops audio clips and auto-extractions without losing manual edits.
 * - `userEdited: false` (used by Extract / Re-extract) replaces the auto-extracted cache
 *   entry and clears any prior manual edit key.
 */
export async function saveCachedRoleplayTTSSegments(
  speakersCacheKey: string,
  segments: readonly TTSRoleplaySpeakerSegment[],
  options: { userEdited?: boolean } = {},
): Promise<TTSRoleplaySpeakerSegment[]> {
  const parsed = ttsRoleplaySpeakerExtractorResponseSchema.parse({ segments });
  const blob = new Blob([JSON.stringify(parsed)], { type: "application/json" });
  const editedKey = editedTTSSpeakerSegmentsCacheKey(speakersCacheKey);
  if (options.userEdited === false) {
    await deleteCachedTTSAudioKeys([editedKey]);
    await setCachedTTSAudioBlob(speakersCacheKey, blob);
  } else {
    // Drop any in-flight or stale auto-extracted copy and store the manual edit under its own key.
    await deleteCachedTTSAudioKeys([speakersCacheKey]);
    await setCachedTTSAudioBlob(editedKey, blob);
  }
  return parsed.segments;
}

/**
 * The voice requests for one chat message. Auto-play and the Speak button both build them here, so they reach the same
 * cached clips. The speaker extractor's answer is kept beside the clips: reading the reply again asks neither the
 * extractor nor the voice provider. `speakersCacheKey` names the auto-extracted answer, so clearing the message's voice
 * forgets it while preserving any user-edited script stored under its dedicated key.
 */
export async function buildMessageTTSVoiceRequests(
  input: MessageTTSVoiceRequestsInput,
): Promise<{ requests: TTSVoiceRequest[]; speakersCacheKey?: string }> {
  const { text, config } = input;
  const voiceArgs = [
    input.fallbackSpeaker,
    input.fallbackCharacterId,
    input.resolveCharacterIdForSpeaker,
    input.persona,
    input.isAmbiguousSpeaker,
  ] as const;
  const standardRequests = () => buildTTSVoiceRequests(text, config, ...voiceArgs);
  const computed = computeTTSSpeakerSegmentsCacheKey(input);
  if (!computed) return { requests: standardRequests() };
  const { extractorInput, speakersCacheKey } = computed;
  try {
    const edited = await getCachedTTSAudioBlob(editedTTSSpeakerSegmentsCacheKey(speakersCacheKey));
    const saved =
      edited ??
      (input.cachedOnly
        ? await getCachedTTSAudioBlob(speakersCacheKey)
        : await getOrCreateCachedTTSAudioBlob(
            speakersCacheKey,
            async () =>
              new Blob([JSON.stringify(await extractRoleplayTTSSpeakers(extractorInput))], {
                type: "application/json",
              }),
          ));
    if (!saved) return { requests: standardRequests(), speakersCacheKey };
    const { segments } = ttsRoleplaySpeakerExtractorResponseSchema.parse(JSON.parse(await saved.text()));
    return { requests: buildExtractedRoleplayTTSVoiceRequests(segments, config, ...voiceArgs), speakersCacheKey };
  } catch (error) {
    console.warn("[TTS] Roleplay speaker extractor failed; reading the message without it.", error);
    return { requests: standardRequests(), speakersCacheKey };
  }
}

export function buildExtractedRoleplayTTSVoiceRequests(
  segments: readonly TTSRoleplaySpeakerSegment[],
  config: TTSConfig,
  fallbackSpeaker?: string | null,
  fallbackCharacterId?: string | null,
  resolveCharacterIdForSpeaker?: (speaker?: string | null) => string | null | undefined,
  persona?: TTSVoicePersona | null,
  isAmbiguousSpeaker?: (speaker?: string | null) => boolean,
): TTSVoiceRequest[] {
  const fallbackSpeakerKey = normalizeTTSCharacterName(fallbackSpeaker);
  const spokenSegments = config.dialogueOnly ? segments.filter((segment) => segment.kind === "dialogue") : segments;

  return spokenSegments.flatMap<TTSVoiceRequest>((segment, segmentIndex) => {
    if (segment.kind === "narration") {
      const voice = resolveTTSNarratorVoice(config);
      const narrator = isTTSNarratorSourceLine(config, "Narrator");
      if (config.source === "elevenlabs" && !voice && !narrator) return [];
      return splitTTSChunks(cleanTTSInputText(segment.text, config), config).map((text) => ({
        text,
        speaker: "Narrator",
        voice,
        ...(narrator ? { narrator } : {}),
      }));
    }

    const speaker = segment.speaker || fallbackSpeaker || undefined;
    const speakerKey = normalizeTTSCharacterName(speaker);
    const characterId = speaker
      ? (resolveCharacterIdForSpeaker?.(speaker) ??
        (speakerKey && speakerKey === fallbackSpeakerKey ? fallbackCharacterId : undefined))
      : fallbackCharacterId;
    // A configured character voice always wins. If per-character routing cannot
    // find one, let the enabled NPC pool provide a stable fallback for that
    // speaker, including known chat characters without an assignment.
    const npcFallbackHint =
      !characterId || characterId === persona?.id || config.voiceMode === "per-character"
        ? { name: speaker ?? "" }
        : null;
    const personaSpeaker = Boolean(
      persona?.id && (persona.id === characterId || (!characterId && isTTSPersonaSpeaker(speaker, persona))),
    );
    const personaVoice = persona?.id === characterId ? getTTSPersonaVoice(config, persona) : "";
    const voice =
      personaVoice ||
      resolveTTSVoiceForSpeaker(
        personaSpeaker && characterId !== persona?.id ? { ...config, voiceMode: "single" } : config,
        speaker,
        characterId,
        npcFallbackHint,
        !characterId && Boolean(isAmbiguousSpeaker?.(speaker)),
      );
    const narrator = isTTSNarratorSourceLine(config, speaker, personaVoice);
    if (config.source === "elevenlabs" && !voice && !narrator) return [];

    const chunks = splitTTSChunks(segment.text, config);
    return chunks.map((text, chunkIndex) => ({
      text,
      speaker,
      ...(characterId ? { characterId } : {}),
      voice,
      ...(narrator ? { narrator } : {}),
      ...(config.dialogueOnly &&
      segmentIndex < spokenSegments.length - 1 &&
      chunkIndex === chunks.length - 1 &&
      config.dialoguePauseMs > 0
        ? { pauseAfterMs: config.dialoguePauseMs }
        : {}),
    }));
  });
}
