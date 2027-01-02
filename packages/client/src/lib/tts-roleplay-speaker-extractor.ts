import {
  decodeEncodedSpeakerTags,
  type GameState,
  ttsRoleplaySpeakerExtractorResponseSchema,
  type TTSConfig,
  type TTSRoleplaySpeakerExtractorResponse,
  type TTSRoleplaySpeakerSegment,
} from "@marinara-engine/shared";
import { api } from "./api-client";
import { useGameStateStore } from "../stores/game-state.store";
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
  localNarrationLimit,
  type CachedTTSVoiceRequest,
  ttsWhisperSegments,
  type TTSVoiceRequest,
  type RpVoiceLookup,
  type TTSVoicePersona,
} from "./tts-dialogue";
import { placeRoleplayWhispers, type RoleplayPersonaWhisper } from "./roleplay-tts-whispers";

type SpeakerScene = Pick<GameState, "chatId" | "messageId" | "swipeIndex"> & {
  cardIds: readonly string[];
  autoplay?: boolean;
};

export type ExtractRoleplayTTSSpeakersInput = {
  scene?: SpeakerScene;
  message: string;
  group: string;
  user: string;
  characters: string[];
  messageAuthor?: string;
  debugMode: boolean;
};

type SceneCharacter = Pick<GameState["presentCharacters"][number], "characterId" | "name">;

/** Who the tracker saw in the scene at one reply and swipe. */
export function fetchSceneCharacters(chatId: string, messageId: string, swipeIndex: number): Promise<SceneCharacter[]> {
  return api.get<SceneCharacter[]>(
    `/chats/${encodeURIComponent(chatId)}/messages/${encodeURIComponent(messageId)}/scene-characters?swipeIndex=${swipeIndex}`,
  );
}

async function sceneCharacters(scene: SpeakerScene): Promise<SceneCharacter[]> {
  const { chatId, messageId, swipeIndex } = scene;
  const current = useGameStateStore.getState().current;
  // Auto-play can start before the tracker has processed the new reply.
  if (
    current?.chatId === chatId &&
    (current.messageId === messageId ? current.swipeIndex === swipeIndex : scene.autoplay)
  )
    return current.presentCharacters;
  try {
    return await fetchSceneCharacters(chatId, messageId, swipeIndex);
  } catch {
    // Missing tracker context should never prevent speech.
    return [];
  }
}

function speakerRoster(names: string[], cardIds: readonly string[], present: SceneCharacter[]) {
  const seen = new Set<string>();
  const roster: string[] = [];
  const add = (name: string) => {
    const key = normalizeTTSCharacterName(name);
    if (!key || seen.has(key) || name.trim().length > 120 || roster.length >= 100) return;
    seen.add(key);
    roster.push(name.trim());
  };
  names.forEach(add);
  for (const npc of present) {
    if (typeof npc?.name === "string" && !cardIds.includes(npc.characterId)) add(npc.name);
  }
  return roster;
}

export async function extractRoleplayTTSSpeakers(
  input: ExtractRoleplayTTSSpeakersInput,
): Promise<TTSRoleplaySpeakerExtractorResponse> {
  // A reply that is only a whisper has no text to split.
  if (!input.message.trim()) return { segments: [] };
  const { scene, ...payload } = input;
  if (scene) payload.characters = speakerRoster(input.characters, scene.cardIds, await sceneCharacters(scene));
  const response = await api.post<unknown>("/tts/roleplay-speaker-extractor", payload);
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
  rpVoice?: RpVoiceLookup;
  /** The reply's whispers to the user's persona (roleplayPersonaWhispers), which `text` does not hold. */
  whispers?: readonly RoleplayPersonaWhisper[];
  /** Given for a Roleplay reply: while the speaker extractor is on, it splits the text by speaker. */
  speakers?: {
    scene?: SpeakerScene;
    chatName?: string | null;
    characters: string[];
    user?: string | null;
    messageAuthor?: string | null;
    debugMode: boolean;
  } | null;
  /** Only reuse an answer the extractor already gave for this text; never ask it. */
  cachedOnly?: boolean;
};

const TAGGED_SCRIPT_VERSION = "tagged-v3:";
/** Adds a reply's whispers to the lines its text was split into. */
export type AddTTSWhisperSegments = (segments: readonly TTSRoleplaySpeakerSegment[]) => TTSRoleplaySpeakerSegment[];

/** What a script key ends with when the reply has whispers to the persona. */
const WHISPERS_KEY_MARK = ":whispers:";

/**
 * A script key without the reply's whispers. The extractor's own answer is kept under it, because it never holds
 * them, and the keys of one text with other whispers share it.
 */
function keyWithoutWhispers(scriptKey: string): string {
  return scriptKey.split(WHISPERS_KEY_MARK)[0]!;
}

/** Compute the deterministic cache key for a message's extracted speaker segments. */
export function computeTTSSpeakerSegmentsCacheKey(
  input: Pick<MessageTTSVoiceRequestsInput, "text" | "config" | "speakers" | "whispers" | "fallbackSpeaker">,
): {
  extractorInput: ExtractRoleplayTTSSpeakersInput;
  speakersCacheKey: string;
  addWhispers: AddTTSWhisperSegments;
} | null {
  const { text, config, speakers, whispers = [], fallbackSpeaker } = input;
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
  const tagged = /<speaker="|<\/speaker>/.test(decodeEncodedSpeakerTags(prompt.message));
  const speakersCacheKey = `${TTS_SPEAKER_SEGMENTS_KEY_PREFIX}${tagged ? TAGGED_SCRIPT_VERSION : ""}${hashTTSCacheKey(
    JSON.stringify([config.roleplaySpeakerExtractorEmotionsEnabled, prompt]),
  )}${whispers.length ? `${WHISPERS_KEY_MARK}${hashTTSCacheKey(JSON.stringify(whispers.map(({ text: whisper }) => whisper)))}` : ""}`;
  // Scene context is a hint for new extractions. Tracker updates must not discard edits or takes.
  if (speakers.scene) extractorInput.scene = speakers.scene;
  return {
    extractorInput,
    speakersCacheKey,
    addWhispers: (segments) =>
      placeRoleplayWhispers(segments, text, whispers, (whisper) =>
        ttsWhisperSegments(whisper, config, fallbackSpeaker),
      ),
  };
}

const EDITED_SCRIPTS_STORAGE_KEY = "marinara:tts-edited-scripts-v1";
// In-memory store used only when running outside a browser (Node regressions) where window.localStorage is absent.
const editedScriptsFallback = new Map<string, TTSRoleplaySpeakerSegment[]>();
/** Audio-cache keys whose best-effort IndexedDB cleanup failed and should be retried on subsequent cache operations. */
const pendingCacheCleanups = new Set<string>();

async function flushPendingCacheCleanups(additionalKeys: readonly string[] = []): Promise<void> {
  for (const key of additionalKeys) pendingCacheCleanups.add(key);
  if (pendingCacheCleanups.size === 0) return;
  const keys = [...pendingCacheCleanups];
  try {
    await deleteCachedTTSAudioKeys(keys);
    for (const key of keys) pendingCacheCleanups.delete(key);
  } catch (err) {
    console.warn("[TTS] Cleaning up superseded speaker script cache entries failed; will retry later:", err);
  }
}

const isSameTextScript = (key: string, other: string) => keyWithoutWhispers(key) === keyWithoutWhispers(other);

function readAllPersistedEditedScripts(): Record<string, TTSRoleplaySpeakerSegment[]> {
  if (typeof window === "undefined") {
    return Object.fromEntries(editedScriptsFallback.entries());
  }
  const raw = window.localStorage.getItem(EDITED_SCRIPTS_STORAGE_KEY);
  if (!raw) return {};
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object") return {};
    return parsed as Record<string, TTSRoleplaySpeakerSegment[]>;
  } catch {
    return {};
  }
}

/** The edited script of a reply. `whispersChanged` when it was saved with other whispers than the reply has now. */
function readEditedScript(
  editedKey: string,
): { segments: TTSRoleplaySpeakerSegment[]; whispersChanged: boolean } | null {
  try {
    const map = readAllPersistedEditedScripts();
    const savedKey = editedKey in map ? editedKey : Object.keys(map).find((key) => isSameTextScript(key, editedKey));
    if (!savedKey) return null;
    const { segments } = ttsRoleplaySpeakerExtractorResponseSchema.parse({ segments: map[savedKey] });
    return { segments, whispersChanged: savedKey !== editedKey };
  } catch {
    return null;
  }
}

/**
 * Persist a manual edited script outside the evictable audio cache so iOS's 150-entry memory cap
 * cannot drop user edits, and throw loudly if the browser cannot persist the edit. It replaces an edit of the same
 * text saved with other whispers.
 */
function writeEditedScript(editedKey: string, segments: TTSRoleplaySpeakerSegment[]): void {
  if (typeof window === "undefined") {
    for (const key of editedScriptsFallback.keys())
      if (isSameTextScript(key, editedKey)) editedScriptsFallback.delete(key);
    editedScriptsFallback.set(editedKey, segments);
    return;
  }
  const next = readAllPersistedEditedScripts();
  for (const key of Object.keys(next)) if (isSameTextScript(key, editedKey)) delete next[key];
  next[editedKey] = segments;
  window.localStorage.setItem(EDITED_SCRIPTS_STORAGE_KEY, JSON.stringify(next));
}

function deleteEditedScript(editedKey: string, options: { throwOnError?: boolean } = {}): void {
  if (typeof window === "undefined") {
    for (const key of editedScriptsFallback.keys())
      if (isSameTextScript(key, editedKey)) editedScriptsFallback.delete(key);
    return;
  }
  try {
    const next = readAllPersistedEditedScripts();
    const saved = Object.keys(next).filter((key) => isSameTextScript(key, editedKey));
    if (!saved.length) return;
    for (const key of saved) delete next[key];
    if (Object.keys(next).length === 0) {
      window.localStorage.removeItem(EDITED_SCRIPTS_STORAGE_KEY);
    } else {
      window.localStorage.setItem(EDITED_SCRIPTS_STORAGE_KEY, JSON.stringify(next));
    }
  } catch (err) {
    if (options.throwOnError) throw err;
    // Ignore optional cleanup errors when storage is unavailable.
  }
}

/** Test helper for resetting non-evictable manual script edits between regression cases. */
export function __resetEditedTTSScriptsForTests(): void {
  editedScriptsFallback.clear();
  pendingCacheCleanups.clear();
  if (typeof window !== "undefined") {
    try {
      window.localStorage.removeItem(EDITED_SCRIPTS_STORAGE_KEY);
    } catch {
      // Ignore storage errors in tests.
    }
  }
}

/** Separate cache key for user-edited speaker scripts so Clear cached voice preserves manual edits. */
export function editedTTSSpeakerSegmentsCacheKey(speakersCacheKey: string): string {
  const suffix = speakersCacheKey.startsWith(TTS_SPEAKER_SEGMENTS_KEY_PREFIX)
    ? speakersCacheKey.slice(TTS_SPEAKER_SEGMENTS_KEY_PREFIX.length)
    : speakersCacheKey;
  // Only automatic extractions need refreshing. Keep the original key for saved edits.
  const fingerprint = suffix.startsWith(TAGGED_SCRIPT_VERSION) ? suffix.slice(TAGGED_SCRIPT_VERSION.length) : suffix;
  return `${TTS_EDITED_SPEAKER_SEGMENTS_KEY_PREFIX}${fingerprint}`;
}

/**
 * Read previously extracted (or user-edited) speaker segments from cache without calling the extractor LLM.
 * A script edited with the reply's whispers in it is read as it was saved. The extractor's answer gets them from
 * `addWhispers`, and so does a script edited while the reply had other whispers, or none were read yet (#11880).
 */
export async function readCachedRoleplayTTSSegments(
  speakersCacheKey: string,
  addWhispers: AddTTSWhisperSegments = (segments) => [...segments],
): Promise<TTSRoleplaySpeakerSegment[] | null> {
  if (pendingCacheCleanups.size > 0) {
    await flushPendingCacheCleanups();
  }
  const storedEdit = readEditedScript(editedTTSSpeakerSegmentsCacheKey(speakersCacheKey));
  if (storedEdit) {
    return storedEdit.whispersChanged
      ? addWhispers(storedEdit.segments.filter((segment) => segment.kind === "narration" || !segment.whisper))
      : storedEdit.segments;
  }
  const extractedKey = keyWithoutWhispers(speakersCacheKey);
  const legacyEdited = await getCachedTTSAudioBlob(editedTTSSpeakerSegmentsCacheKey(extractedKey));
  const saved = legacyEdited ?? (await getCachedTTSAudioBlob(extractedKey));
  if (!saved) return null;
  try {
    const { segments } = ttsRoleplaySpeakerExtractorResponseSchema.parse(JSON.parse(await saved.text()));
    return addWhispers(segments);
  } catch {
    return null;
  }
}

/**
 * Validate and save speaker segments back into storage (#10313).
 *
 * - `userEdited: true` (default) writes to the dedicated non-evictable edited-script store so
 *   Clear cached voice and iOS's 150-entry audio memory cap never discard manual edits, and
 *   throws if browser persistence fails.
 * - `userEdited: false` (used by Extract / Re-extract) replaces the auto-extracted cache
 *   entry (failing if persistent IndexedDB writes fail when enabled) and clears any prior manual edit.
 *   The answer is kept, and returned, without the reply's whispers.
 */
export async function saveCachedRoleplayTTSSegments(
  speakersCacheKey: string,
  segments: readonly TTSRoleplaySpeakerSegment[],
  options: { userEdited?: boolean } = {},
): Promise<TTSRoleplaySpeakerSegment[]> {
  const parsed = ttsRoleplaySpeakerExtractorResponseSchema.parse({ segments });
  const editedKey = editedTTSSpeakerSegmentsCacheKey(speakersCacheKey);
  const extractedKey = keyWithoutWhispers(speakersCacheKey);
  if (options.userEdited === false) {
    const blob = new Blob([JSON.stringify(parsed)], { type: "application/json" });
    // Cancel any queued cleanup for the key we are about to replace, then write the replacement first
    // so a failed IndexedDB transaction preserves the previous saved manual edit.
    pendingCacheCleanups.delete(extractedKey);
    await setCachedTTSAudioBlob(extractedKey, blob, { throwOnPersistError: true });
    // Removal of the active manual override must succeed so playback does not stay stuck on the old edit.
    deleteEditedScript(editedKey, { throwOnError: true });
    await flushPendingCacheCleanups([keyWithoutWhispers(editedKey)]);
  } else {
    // Persist the manual edit first so a storage failure aborts before touching the auto-extracted cache.
    writeEditedScript(editedKey, parsed.segments);
    // Cleanup of superseded IndexedDB copies is best-effort and retried later so cleanup failures never
    // mask an already-committed manual edit in localStorage.
    await flushPendingCacheCleanups([extractedKey, keyWithoutWhispers(editedKey)]);
  }
  return parsed.segments;
}

/**
 * The voice requests for one chat message. Auto-play and the Speak button both build them here, so they reach the same
 * cached clips. The speaker extractor's answer is kept beside the clips: reading the reply again asks neither the
 * extractor nor the voice provider. `speakersCacheKey` names the auto-extracted answer, so clearing the message's voice
 * forgets it while preserving any user-edited script stored in the dedicated non-evictable store.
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
    input.rpVoice,
  ] as const;
  const standardRequests = () => buildTTSVoiceRequests(text, config, ...voiceArgs, input.whispers);
  const computed = computeTTSSpeakerSegmentsCacheKey(input);
  if (!computed) return { requests: standardRequests() };
  const { extractorInput, addWhispers, ...script } = computed;
  const speakersCacheKey = keyWithoutWhispers(script.speakersCacheKey);
  try {
    let segments = await readCachedRoleplayTTSSegments(script.speakersCacheKey, addWhispers);
    if (!segments && !input.cachedOnly) {
      const saved = await getOrCreateCachedTTSAudioBlob(
        speakersCacheKey,
        async () =>
          new Blob([JSON.stringify(await extractRoleplayTTSSpeakers(extractorInput))], { type: "application/json" }),
      );
      segments = addWhispers(ttsRoleplaySpeakerExtractorResponseSchema.parse(JSON.parse(await saved.text())).segments);
    }
    if (!segments) return { requests: standardRequests(), speakersCacheKey };
    return { requests: buildExtractedRoleplayTTSVoiceRequests(segments, config, ...voiceArgs), speakersCacheKey };
  } catch (error) {
    console.warn("[TTS] Roleplay speaker extractor failed; reading the message without it.", error);
    return { requests: standardRequests(), speakersCacheKey };
  }
}

export interface TTSVoiceRequestSegmentOrigin {
  segmentIndex: number;
  chunkIndex: number;
}

export interface TTSVoiceRequestWithSegmentOrigin extends TTSVoiceRequestSegmentOrigin {
  request: TTSVoiceRequest;
}

/**
 * Key a script's clips and name the script line each belongs to. Keying can cut a clip at a paragraph or a sound cue,
 * so the origins are read from the keyed clips rather than from the entries that went in.
 */
export function keyTTSRequestsWithOrigins(
  entries: readonly TTSVoiceRequestWithSegmentOrigin[],
  key: (requests: TTSVoiceRequest[]) => CachedTTSVoiceRequest[],
): { requests: CachedTTSVoiceRequest[]; origins: TTSVoiceRequestSegmentOrigin[] } {
  const requests = key(entries.map(({ request, segmentIndex }) => ({ ...request, segmentIndex })));
  const clipsPerLine = new Map<number, number>();
  const origins = requests.map(({ segmentIndex = -1 }) => {
    const chunkIndex = clipsPerLine.get(segmentIndex) ?? 0;
    clipsPerLine.set(segmentIndex, chunkIndex + 1);
    return { segmentIndex, chunkIndex };
  });
  return { requests, origins };
}

type BuiltTTSVoiceRequests = {
  requests: readonly Pick<CachedTTSVoiceRequest, "cacheAliases">[];
  origins: readonly TTSVoiceRequestSegmentOrigin[];
};

/**
 * Map request indices from a newly saved script back to the previous script's request indices, one script line at a
 * time, so filtering (e.g. `dialogueOnly`) and multi-chunk splitting keep takes aligned. Within a line, clips that
 * read the same come first and the rest pair up in order. A line that now has fewer clips hands the takes of the
 * clips left over to its last one (`merged`: previous index, next index).
 */
export function mapTTSRequestOrigins(
  previous: BuiltTTSVoiceRequests,
  next: BuiltTTSVoiceRequests,
  segmentOriginIndices: readonly (number | undefined)[],
): { originIndices: Array<number | undefined>; merged: Array<[number, number]> } {
  const clipsByLine = (origins: readonly TTSVoiceRequestSegmentOrigin[]) => {
    const lines = new Map<number, number[]>();
    origins.forEach(({ segmentIndex }, index) => lines.set(segmentIndex, [...(lines.get(segmentIndex) ?? []), index]));
    return lines;
  };
  const previousLines = clipsByLine(previous.origins);
  const originIndices = next.origins.map((): number | undefined => undefined);
  const merged: Array<[number, number]> = [];
  for (const [segmentIndex, clips] of clipsByLine(next.origins)) {
    const origin = segmentOriginIndices[segmentIndex];
    const left = [...(origin === undefined ? [] : (previousLines.get(origin) ?? []))];
    for (const clip of clips) {
      const words = next.requests[clip]?.cacheAliases?.[0];
      const same = words ? left.findIndex((index) => previous.requests[index]?.cacheAliases?.[0] === words) : -1;
      if (same >= 0) originIndices[clip] = left.splice(same, 1)[0];
    }
    for (const clip of clips) originIndices[clip] ??= left.shift();
    for (const index of left) merged.push([index, clips.at(-1)!]);
  }
  return { originIndices, merged };
}

export function buildExtractedRoleplayTTSVoiceRequestsWithOrigins(
  segments: readonly TTSRoleplaySpeakerSegment[],
  config: TTSConfig,
  fallbackSpeaker?: string | null,
  fallbackCharacterId?: string | null,
  resolveCharacterIdForSpeaker?: (speaker?: string | null) => string | null | undefined,
  persona?: TTSVoicePersona | null,
  isAmbiguousSpeaker?: (speaker?: string | null) => boolean,
  rpVoice?: RpVoiceLookup,
): TTSVoiceRequestWithSegmentOrigin[] {
  const fallbackSpeakerKey = normalizeTTSCharacterName(fallbackSpeaker);
  const spokenEntries = segments
    .map((segment, segmentIndex) => ({ segment, segmentIndex }))
    .filter(({ segment }) => !config.dialogueOnly || segment.kind === "dialogue");

  return spokenEntries.flatMap<TTSVoiceRequestWithSegmentOrigin>(({ segment, segmentIndex }, spokenPos) => {
    if (segment.kind === "narration") {
      const voice = resolveTTSNarratorVoice(config);
      const narrator = isTTSNarratorSourceLine(config, "Narrator");
      if (config.source === "elevenlabs" && !voice && !narrator) return [];
      // Keep the editable row intact. Cleaning before splitting would erase its paragraph breaks.
      const limit = localNarrationLimit(config);
      const narration = limit ? segment.text : cleanTTSInputText(segment.text, config);
      return splitTTSChunks(narration, config, limit).map((text, chunkIndex) => ({
        segmentIndex,
        chunkIndex,
        request: {
          text,
          speaker: "Narrator",
          voice,
          ...(narrator ? { narrator } : {}),
        },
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
        personaSpeaker ? undefined : rpVoice,
      );
    const narrator = isTTSNarratorSourceLine(config, speaker, personaVoice);
    if (config.source === "elevenlabs" && !voice && !narrator) return [];

    const chunks = splitTTSChunks(segment.text, config);
    const tone = segment.tone?.trim();
    return chunks.map((text, chunkIndex) => ({
      segmentIndex,
      chunkIndex,
      request: {
        text,
        speaker,
        ...(characterId ? { characterId } : {}),
        ...(tone ? { tone } : {}),
        voice,
        ...(narrator ? { narrator } : {}),
        ...(segment.whisper ? { whisper: segment.whisper } : {}),
        ...(config.dialogueOnly &&
        spokenPos < spokenEntries.length - 1 &&
        chunkIndex === chunks.length - 1 &&
        config.dialoguePauseMs > 0
          ? { pauseAfterMs: config.dialoguePauseMs }
          : {}),
      },
    }));
  });
}

export function buildExtractedRoleplayTTSVoiceRequests(
  segments: readonly TTSRoleplaySpeakerSegment[],
  config: TTSConfig,
  fallbackSpeaker?: string | null,
  fallbackCharacterId?: string | null,
  resolveCharacterIdForSpeaker?: (speaker?: string | null) => string | null | undefined,
  persona?: TTSVoicePersona | null,
  isAmbiguousSpeaker?: (speaker?: string | null) => boolean,
  rpVoice?: RpVoiceLookup,
): TTSVoiceRequest[] {
  return buildExtractedRoleplayTTSVoiceRequestsWithOrigins(
    segments,
    config,
    fallbackSpeaker,
    fallbackCharacterId,
    resolveCharacterIdForSpeaker,
    persona,
    isAmbiguousSpeaker,
    rpVoice,
  ).map((entry) => entry.request);
}
