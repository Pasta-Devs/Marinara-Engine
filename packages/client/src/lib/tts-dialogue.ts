import {
  decodeEncodedSpeakerTags,
  isShortFormOfCharacterName,
  normalizeTextForMatch,
  LOCAL_TTS_PLAYBACK_DEFAULTS,
  parseNamePrefixFormat,
  setCharacterVoiceAssignment,
  TTS_CHUNK_CHAR_LIMIT,
  TTS_SOURCE_CONNECTION_PREFIX,
  TTS_WHISPER_TONE,
  TTS_VOICE_MAX_LENGTH,
  type GameNpcVoice,
  type TTSConfig,
  type TTSConfigResponse,
  type TTSRoleplaySpeakerSegment,
  type TTSVoiceAssignment,
} from "@marinara-engine/shared";
import { DIALOGUE_QUOTE_CAPTURE_GROUP_PATTERN_SOURCE, stripSurroundingDialogueQuotes } from "./dialogue-quotes";
import { parseMessageExtraRecord } from "./chat-message-extra";
import { placeRoleplayWhispers, type RoleplayPersonaWhisper, type RoleplayWhisperPlace } from "./roleplay-tts-whispers";

export interface TTSUtterance {
  text: string;
  speaker?: string;
  tone?: string;
  whisper?: RoleplayWhisperPlace;
}

export interface TTSVoiceRequest {
  text: string;
  paragraphIndex?: number;
  speaker?: string;
  /** The chat character the speaker resolved to (the one whose voice reads the line), if any. */
  characterId?: string;
  tone?: string;
  voice?: string;
  /** Read by the narrator voice on the narrator's own source (getTTSNarratorSource). */
  narrator?: boolean;
  pauseAfterMs?: number;
  /** The line of the extracted script this clip reads. Kept when a clip is cut, and not part of its cache key. */
  segmentIndex?: number;
  /** A whisper to the user's persona (#11880), which is not part of the message text. */
  whisper?: RoleplayWhisperPlace;
}

export interface CachedTTSVoiceRequest extends TTSVoiceRequest {
  cacheKey: string;
  cacheAliases?: string[];
}

export type TTSVoicePersona = { id?: string; name: string };

/** Sent messages retain their original speaker after the chat changes personas. */
export function resolveTTSMessagePersona(
  message: { role: string; extra?: unknown },
  fallbackPersona?: TTSVoicePersona | null,
): TTSVoicePersona | null {
  if (message.role === "user") {
    const extra = parseMessageExtraRecord(message.extra);
    if (Object.hasOwn(extra, "personaSnapshot")) {
      const snapshot = extra.personaSnapshot;
      if (snapshot && typeof snapshot === "object" && !Array.isArray(snapshot)) {
        const { personaId, name } = snapshot as { personaId?: unknown; name?: unknown };
        if (typeof personaId === "string" && personaId.trim()) {
          return { id: personaId, name: typeof name === "string" ? name : "" };
        }
      }
      return null;
    }
  }
  return fallbackPersona ?? null;
}

/** A persona is spoken only when its own row is enabled by the existing voice mode. */
export function getTTSPersonaVoice(
  config: Pick<TTSConfig, "voiceMode" | "voiceAssignments">,
  persona?: TTSVoicePersona | null,
): string {
  if (config.voiceMode !== "per-character" || !persona?.id) return "";
  return getCharacterVoiceAssignment(config.voiceAssignments, persona.id).trim();
}

export function normalizeTTSCharacterName(value?: string | null): string {
  return (value ?? "").toLowerCase().replace(/[_-]+/g, " ").replace(/\s+/g, " ").trim();
}

export function normalizeTTSCharacterBaseName(value?: string | null): string {
  let normalized = normalizeTTSCharacterName(value);
  let previous = "";
  while (normalized && normalized !== previous) {
    previous = normalized;
    normalized = normalized
      .replace(/^[`*"'“”‘’]+|[`*"'“”‘’:]+$/g, "")
      .replace(/\s*(?:\([^()]*\)|\[[^\]]*\]|\{[^{}]*})\s*$/g, "")
      .trim();
  }

  const separatedVariant = normalized.match(/^(.+?)\s+(?:[-–—:|])\s+[^-–—:|]+$/);
  const base = separatedVariant?.[1]?.trim();
  return base && base.length > 0 ? base : normalized;
}

/** A chat card as a speaker name may name it: its name, or the Conversation display name the bubbles and group
 *  speaker prefixes use, or one of its explicit aliases. */
export type TTSSpeakerCard = { name: string; convoDisplayName?: string; nameAliases?: readonly string[] | null };

/** The chat card a speaker name names, and whether it fitted more than one, so no single card can be meant. */
function matchTTSSpeaker(
  speaker: string | null | undefined,
  characters: Iterable<readonly [string, TTSSpeakerCard]>,
  persona?: TTSVoicePersona | null,
): { id: string | null; ambiguous: boolean } {
  const entries: (readonly [string, TTSSpeakerCard])[] = [...characters];
  if (persona?.id && !isTTSNarratorSpeaker(speaker) && !entries.some(([id]) => id === persona.id))
    entries.push([persona.id, persona]);
  const normalizedSpeaker = normalizeTTSCharacterName(speaker);
  if (!normalizedSpeaker) return { id: null, ambiguous: false };
  const pick = (matches: readonly (readonly [string, unknown])[]) => ({
    id: matches.length === 1 ? matches[0]![0] : null,
    ambiguous: matches.length > 1,
  });

  const exactMatches = entries.filter(
    ([, character]) => normalizeTTSCharacterName(character.name) === normalizedSpeaker,
  );
  if (exactMatches.length > 0) return pick(exactMatches);
  const displayNameMatches = entries.filter(
    ([, character]) => normalizeTTSCharacterName(character.convoDisplayName) === normalizedSpeaker,
  );
  if (displayNameMatches.length > 0) return pick(displayNameMatches);

  if (
    persona?.id &&
    ["you", "user", "player", "player character", "playername", "player name", "protagonist", "pc"].includes(
      normalizedSpeaker,
    )
  )
    return { id: persona.id, ambiguous: false };

  const speakerBase = normalizeTTSCharacterBaseName(speaker);
  if (!speakerBase) return { id: null, ambiguous: false };
  const baseMatches = entries.filter(([, character]) => normalizeTTSCharacterBaseName(character.name) === speakerBase);
  if (baseMatches.length > 0) return pick(baseMatches);

  if (isTTSNarratorSpeaker(speakerBase)) return { id: null, ambiguous: false };
  // Match a whole alias before short forms. Count cards, so duplicate aliases on one card are harmless.
  const aliasMatches = entries.filter(
    ([id, { nameAliases }]) =>
      id !== persona?.id &&
      Array.isArray(nameAliases) &&
      nameAliases.some((alias) => {
        if (typeof alias !== "string") return false;
        const key = normalizeTTSCharacterName(alias);
        return key === normalizedSpeaker || key === speakerBase;
      }),
  );
  if (aliasMatches.length > 0) return pick(aliasMatches);
  // "Junpei" is the chat card "Junpei Iori", so it never borrows another card's voice by that name (#8638).
  return pick(entries.filter(([, character]) => isShortFormOfCharacterName(speakerBase, character.name)));
}

export function findTTSCharacterIdBySpeakerName(
  speaker: string | null | undefined,
  characters: Iterable<readonly [string, TTSSpeakerCard]>,
  persona?: TTSVoicePersona | null,
): string | null {
  return matchTTSSpeaker(speaker, characters, persona).id;
}

/**
 * Whether a speaker name fits more than one card in the chat (persona included), such as "Junpei" for "Junpei Iori"
 * and "Junpei Kato". Such a speaker is one of them, so it never takes the voice of a card outside the chat (#8638).
 */
export function isTTSSpeakerAmbiguous(
  speaker: string | null | undefined,
  characters: Iterable<readonly [string, TTSSpeakerCard]>,
  persona?: TTSVoicePersona | null,
): boolean {
  return matchTTSSpeaker(speaker, characters, persona).ambiguous;
}

export function isTTSNarratorSpeaker(value?: string | null): boolean {
  const normalized = normalizeTTSCharacterName(value);
  return normalized === "narrator" || normalized === "gm" || normalized === "game master" || normalized === "system";
}

export function isTTSPersonaSpeaker(speaker: string | null | undefined, persona?: TTSVoicePersona | null): boolean {
  return Boolean(persona?.id && findTTSCharacterIdBySpeakerName(speaker, [], persona) === persona.id);
}

export type TTSNpcVoiceGender = "male" | "female" | "unknown";

export type RpVoiceLookup = (speaker: string) => GameNpcVoice | null;

export interface TTSNpcVoiceHint {
  name: string;
  description?: string | null;
  gender?: string | null;
  pronouns?: string | null;
  notes?: string[] | null;
  /** The voice the player picked for this NPC (#10907), used while its voice source still speaks. */
  ttsVoice?: GameNpcVoice | null;
}

/** The voice source a picked voice belongs to: the Audio connection, or the source when the card uses none. */
export function getTTSVoiceSourceKey(config: Partial<Pick<TTSConfig, "source" | "connectionId">>): string {
  return config.connectionId?.trim() || `${TTS_SOURCE_CONNECTION_PREFIX}${config.source ?? ""}`;
}

/** The voice picked for an NPC while its voice source still speaks, else "" for the automatic voice. */
export function getTTSNpcChosenVoice(
  config: Partial<Pick<TTSConfig, "source" | "connectionId">>,
  choice?: GameNpcVoice | null,
): string {
  return choice?.id && choice.source === getTTSVoiceSourceKey(config) ? choice.id : "";
}

const MALE_NPC_HINTS =
  /\b(he|him|his|himself|man|male|boy|father|brother|son|husband|king|prince|lord|sir|gentleman|waiter|barman|guard|soldier|wizard|priest)\b/i;
const FEMALE_NPC_HINTS =
  /\b(she|her|hers|herself|woman|female|girl|mother|sister|daughter|wife|queen|princess|lady|madam|waitress|barmaid|maid|witch|priestess)\b/i;

function stableTTSIndex(seed: string, length: number): number {
  if (length <= 0) return 0;
  let hash = 0;
  for (let index = 0; index < seed.length; index += 1) {
    hash = (hash << 5) - hash + seed.charCodeAt(index);
    hash |= 0;
  }
  return Math.abs(hash) % length;
}

export function hashTTSCacheKey(value: string): string {
  let h1 = 0xdeadbeef ^ value.length;
  let h2 = 0x41c6ce57 ^ value.length;
  for (let index = 0; index < value.length; index += 1) {
    const ch = value.charCodeAt(index);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return `${value.length.toString(36)}-${(h2 >>> 0).toString(36)}${(h1 >>> 0).toString(36)}`;
}

function buildTTSConfigCacheSignature(config: TTSConfig): string {
  return [
    config.connectionId,
    config.source,
    config.baseUrl,
    config.model,
    config.audioFormat,
    config.speed,
    config.elevenLabsStability,
    config.elevenLabsLanguageCode,
    config.voice,
    config.skipTagContent ? "skip-tags" : "read-tags",
    config.skipCodeBlocks !== false ? "skip-code" : "read-code",
    config.skipBracketedText ? "skip-brackets" : "read-brackets",
    config.roleplaySpeakerExtractorEmotionsEnabled ? "emotion-indicators" : "plain-speech",
    config.narratorVoiceEnabled ? "narrator-voice" : "narrator-global",
    config.narratorVoice,
    config.voiceMode,
    JSON.stringify(config.voiceAssignments ?? []),
    config.npcDefaultVoicesEnabled ? "npc-defaults" : "npc-global",
    JSON.stringify(config.npcDefaultMaleVoices ?? []),
    JSON.stringify(config.npcDefaultFemaleVoices ?? []),
    ...getTTSEmotionCacheKeyParts(config),
  ].join("\n");
}

export function withTTSVoiceRequestCacheKeys(
  requests: TTSVoiceRequest[],
  config: TTSConfig,
  messageId: string,
): CachedTTSVoiceRequest[] {
  const configSignature = buildTTSConfigCacheSignature(config);
  let lines = 0;
  let whispers = 0;
  return requests.map((request) => {
    // Whispers are counted apart, so the lines around them keep the keys, and the takes, they had without them.
    const index = request.whisper ? `whisper-${whispers++}` : lines++;
    const requestSignature = [
      configSignature,
      request.voice ?? "",
      request.speaker ?? "",
      request.tone ?? "",
      request.text,
      // Narration on the narrator's own source is keyed by that source; every other line keeps its key.
      ...(request.narrator ? getTTSNarratorSourceCacheKeyParts(config) : []),
    ].join("\n");
    const textHash = hashTTSCacheKey(requestSignature);
    const messageHash = hashTTSCacheKey(`${messageId}\n${index}\n${requestSignature}`);
    return {
      ...request,
      cacheKey: `chat-voice-line-v2:${messageId}:${index}:${messageHash}`,
      cacheAliases: [`chat-voice-line-text-v2:${textHash}`],
    };
  });
}

export function inferTTSNpcVoiceGender(hint?: TTSNpcVoiceHint | null): TTSNpcVoiceGender {
  const explicitText = [hint?.gender, hint?.pronouns].filter(Boolean).join(" ");
  if (/\b(she|her|hers|female|feminine|woman|girl)\b/i.test(explicitText)) return "female";
  if (/\b(he|him|his|male|masculine|man|boy)\b/i.test(explicitText)) return "male";
  if (/\b(they|them|their|nonbinary|non-binary|neutral|unknown)\b/i.test(explicitText)) return "unknown";

  const text = [hint?.name, hint?.description, ...(hint?.notes ?? [])].filter(Boolean).join(" ");
  if (!text.trim()) return "unknown";

  const female = FEMALE_NPC_HINTS.test(text);
  const male = MALE_NPC_HINTS.test(text);
  if (female && !male) return "female";
  if (male && !female) return "male";
  return "unknown";
}

function sameVoicePool(left: string[], right: string[]): boolean {
  if (left.length === 0 || right.length === 0 || left.length !== right.length) return false;
  const rightSet = new Set(right);
  return left.every((voice) => rightSet.has(voice));
}

function resolveNpcDefaultVoice(
  config: Partial<
    Pick<TTSConfig, "source" | "npcDefaultVoicesEnabled" | "npcDefaultMaleVoices" | "npcDefaultFemaleVoices">
  >,
  npcHint?: TTSNpcVoiceHint | null,
): string {
  if (!config.npcDefaultVoicesEnabled || !npcHint) return "";

  const maleVoices = (config.npcDefaultMaleVoices ?? []).filter(Boolean);
  const femaleVoices = (config.npcDefaultFemaleVoices ?? []).filter(Boolean);
  const combinedVoices = [...new Set([...femaleVoices, ...maleVoices])];
  const gender = inferTTSNpcVoiceGender(npcHint);
  const poolsAreUnpartitioned = sameVoicePool(maleVoices, femaleVoices);
  const pool =
    gender === "female"
      ? !poolsAreUnpartitioned && femaleVoices.length > 0
        ? femaleVoices
        : combinedVoices
      : gender === "male"
        ? !poolsAreUnpartitioned && maleVoices.length > 0
          ? maleVoices
          : combinedVoices
        : combinedVoices;

  if (pool.length === 0) return "";
  const seed = normalizeTTSCharacterName(npcHint.name) || npcHint.name;
  return pool[stableTTSIndex(seed, pool.length)] ?? "";
}

/** The voice a character's own per-character row names, or "" when it has none. */
export function getCharacterVoiceAssignment(
  assignments: readonly TTSVoiceAssignment[] | undefined,
  characterId: string,
): string {
  return assignments?.find((entry) => entry.characterId === characterId && entry.voice)?.voice ?? "";
}

/**
 * The voice a character still gets from its name without a row of its own, such as
 * an AU copy using the original card's voice, or "" when it uses the default voice.
 */
export function getCharacterNameVoice(
  assignments: readonly TTSVoiceAssignment[] | undefined,
  character: Pick<TTSVoiceAssignment, "characterId" | "characterName">,
): string {
  const otherRows = setCharacterVoiceAssignment(assignments, character, "");
  return resolveTTSVoiceForSpeaker(
    { voice: "", voiceMode: "per-character", voiceAssignments: otherRows },
    character.characterName,
    character.characterId,
  );
}

export function resolveTTSVoiceForSpeaker(
  config: Pick<TTSConfig, "voice"> &
    Partial<
      Pick<
        TTSConfig,
        | "source"
        | "connectionId"
        | "voiceMode"
        | "voiceAssignments"
        | "narratorVoiceEnabled"
        | "narratorVoice"
        | "npcDefaultVoicesEnabled"
        | "npcDefaultMaleVoices"
        | "npcDefaultFemaleVoices"
      >
    >,
  speaker?: string | null,
  characterId?: string | null,
  npcHint?: TTSNpcVoiceHint | null,
  /** The speaker fits several chat cards (see isTTSSpeakerAmbiguous), so no card outside the chat may voice it. */
  ambiguousInChat = false,
  rpVoice?: RpVoiceLookup,
): string {
  const fallbackVoice = config.voice ?? "";
  if (config.narratorVoiceEnabled && isTTSNarratorSpeaker(speaker)) return config.narratorVoice || fallbackVoice;

  // The voice the player picked for this NPC wins over a card's voice and the NPC pool.
  const choice =
    npcHint?.ttsVoice ??
    (speaker && !characterId && !ambiguousInChat && !isTTSNarratorSpeaker(speaker) ? rpVoice?.(speaker) : null);
  const npcChosenVoice = getTTSNpcChosenVoice(config, choice);
  if (npcChosenVoice) return npcChosenVoice;

  if (config.voiceMode === "per-character" && !ambiguousInChat) {
    const assignments = Array.isArray(config.voiceAssignments) ? config.voiceAssignments : [];
    // A character's own row wins over another card that only shares its name.
    const ownVoice = characterId ? getCharacterVoiceAssignment(assignments, characterId) : "";
    if (ownVoice) return ownVoice;
    const normalizedSpeaker = normalizeTTSCharacterName(speaker);
    const namedAssignment = normalizedSpeaker
      ? assignments.find((entry) => entry.voice && normalizeTTSCharacterName(entry.characterName) === normalizedSpeaker)
      : undefined;
    if (namedAssignment?.voice) return namedAssignment.voice;

    const normalizedSpeakerBase = normalizeTTSCharacterBaseName(speaker);
    if (normalizedSpeakerBase) {
      const baseMatchedVoices = new Set<string>();
      for (const entry of assignments) {
        if (!entry.voice || !entry.characterName) continue;
        if (normalizeTTSCharacterBaseName(entry.characterName) === normalizedSpeakerBase) {
          baseMatchedVoices.add(entry.voice);
        }
      }
      if (baseMatchedVoices.size === 1) return [...baseMatchedVoices][0] ?? "";
    }

    // A speaker no chat card claims may be a voiced card called by part of its name, such as an NPC
    // card "Junpei Iori" named "Junpei" (#8638). Cards that would give it different voices use none.
    if (!characterId && normalizedSpeakerBase && !isTTSNarratorSpeaker(normalizedSpeakerBase)) {
      const shortFormVoices = new Set(
        assignments
          .filter((entry) => entry.voice && isShortFormOfCharacterName(normalizedSpeakerBase, entry.characterName))
          .map((entry) => entry.voice),
      );
      if (shortFormVoices.size === 1) return [...shortFormVoices][0] ?? "";
    }
  }

  const npcDefaultVoice = resolveNpcDefaultVoice(config, npcHint);
  if (npcDefaultVoice) return npcDefaultVoice;
  if (config.source === "elevenlabs" && config.npcDefaultVoicesEnabled && npcHint) return "";
  return fallbackVoice;
}

export function resolveTTSNarratorVoice(
  config: Pick<TTSConfig, "voice"> & Partial<Pick<TTSConfig, "narratorVoiceEnabled" | "narratorVoice">>,
): string {
  const fallbackVoice = config.voice ?? "";
  return config.narratorVoiceEnabled ? config.narratorVoice || fallbackVoice : fallbackVoice;
}

type TTSNarratorSourceConfig = Partial<
  Pick<TTSConfigResponse, "narratorVoiceEnabled" | "narratorSource" | "narratorSourceVoice" | "narratorSourceIdentity">
>;

/**
 * The narrator's own source (#9970) while narration can be read there: an Audio connection's ID or a `tts-source:`
 * value, or "" while narration speaks with the main source. GET /tts/config sends narratorSourceIdentity only while
 * that source can read, so a source that is gone, or ElevenLabs with no voice, leaves narration to the main source
 * and its own checks.
 */
export function getTTSNarratorSource(config: TTSNarratorSourceConfig): string {
  return config.narratorVoiceEnabled && config.narratorSourceIdentity ? (config.narratorSource ?? "").trim() : "";
}

/** The GM chooses from the voices of the source that actually reads the narration. */
export function gameGmVoiceSource(config: TTSConfigResponse) {
  const connectionId = getTTSNarratorSource(config);
  const identity = config.narratorSourceIdentity;
  if (connectionId && identity) {
    return { ...identity, connectionId, voice: config.narratorSourceVoice || identity.voice };
  }
  return {
    source: config.source,
    baseUrl: config.baseUrl,
    connectionId: config.connectionId,
    voice: resolveTTSNarratorVoice(config),
  };
}

/** A save can name a voice, never a connection to contact. Only the current narrator's source can supply it. */
export function withGameGmVoice(config: TTSConfigResponse | undefined, choice?: GameNpcVoice | null) {
  if (
    !config ||
    typeof choice?.id !== "string" ||
    !choice.id.trim() ||
    choice.id.length > TTS_VOICE_MAX_LENGTH ||
    choice.source !== getTTSVoiceSourceKey(gameGmVoiceSource(config))
  )
    return config;
  const narratorSource = getTTSNarratorSource(config);
  return {
    ...config,
    narratorVoiceEnabled: true,
    narratorVoice: choice.id,
    narratorSource,
    ...(narratorSource ? { narratorSourceVoice: choice.id } : {}),
    // The server checks this source against its current settings before it accepts the voice.
    campaignNarratorSource: choice.source,
  };
}

/** What the Send emotion switch adds to a clip's key. Untouched, it adds nothing, so older clips stay valid. */
export function getTTSEmotionCacheKeyParts(config: Pick<TTSConfig, "sendEmotion">): string[] {
  return config.sendEmotion == null ? [] : [config.sendEmotion ? "send-emotion" : "no-send-emotion"];
}

/** What a clip read on the narrator's own source is keyed by: the source, its adapter, address and model, and voices. */
export function getTTSNarratorSourceCacheKeyParts(config: TTSNarratorSourceConfig): string[] {
  const source = getTTSNarratorSource(config);
  const identity = config.narratorSourceIdentity;
  if (!source || !identity) return [];
  return [
    source,
    config.narratorSourceVoice ?? "",
    identity.source,
    identity.baseUrl,
    identity.model,
    identity.voice,
    ...getTTSEmotionCacheKeyParts({ sendEmotion: identity.sendEmotion ?? null }),
  ];
}

/** Whether the narrator voice reads a speaker's line on the narrator's own source; a persona's own voice wins. */
export function isTTSNarratorSourceLine(
  config: TTSNarratorSourceConfig,
  speaker: string | null | undefined,
  personaVoice = "",
): boolean {
  return !personaVoice && Boolean(getTTSNarratorSource(config)) && isTTSNarratorSpeaker(speaker);
}

const VN_TTS_LINE_PREFIX_RE =
  /^\s*(?:Dialogue\s*)?\[[^\]\r\n]+\]\s*(?:\[(?:main|side|extra|action|thought|whisper(?::[^\]\r\n]+)?)\])?\s*(?:\[[^\]\r\n]+\])?\s*:\s*/gim;

const VN_TTS_METADATA_TAG_RE =
  /\[(?:main|side|extra|action|thought|whisper(?::[^\]\r\n]+)?|neutral|happy|sad|angry|surprised|scared|disgusted|thinking|laughing|crying|blushing|smirk|embarrassed|determined|confused|sleepy|custom)\]/gi;

/** A delivery cue such as "[sighs]", kept in speech while emotion indicators are on. */
const TTS_CUE_RE = /\[[^\]\r\n]*\]/g;
/** Inline code, which is never read. */
const TTS_INLINE_CODE_RE = /`[^`\n]*`/g;

function stripTTSMarkup(value: string, preserveSpeakerTags = false): string {
  const withoutNonSpeechBlocks = value
    .replace(/<!--[\s\S]*?-->/g, " ")
    .replace(/<(style|script|template|code|pre|svg|math)\b[^>]*>[\s\S]*?<\/\1\s*>/gi, " ");

  if (!preserveSpeakerTags) return withoutNonSpeechBlocks.replace(/<[^>]+>/g, " ");
  return withoutNonSpeechBlocks.replace(/<(?!\/?speaker(?:=|\s|>))[^>]+>/gi, " ");
}

type TTSReadOptions = Partial<
  Pick<
    TTSConfig,
    "skipTagContent" | "skipCodeBlocks" | "skipBracketedText" | "skipEmojis" | "roleplaySpeakerExtractorEmotionsEnabled"
  >
> & {
  preserveEmotionIndicators?: boolean;
};

/** A `sticker:name:` token, as Conversation shows it (lib/sticker-render.tsx). */
const TTS_STICKER_TOKEN_RE = /sticker:[a-z0-9_]+:/g;
/** `:name:` shortcodes, as Conversation shows emojis (lib/custom-emoji-render.tsx), standing apart from other words,
 *  so "10:30:45" and "std::vector::" stay. */
const TTS_EMOJI_SHORTCODE_RE = /(?<![\p{L}\p{N}_:])(?::[a-z0-9_]+:)+(?![\p{L}\p{N}_:])/giu;
/** A Unicode emoji with its skin tone, variation selector, tag and joined parts, a flag, or a keycap. */
const TTS_EMOJI_RE =
  /[0-9#*]\uFE0F?\u20E3|[\p{Extended_Pictographic}\p{Regional_Indicator}](?:\uFE0F|\p{Emoji_Modifier}|[\u{E0020}-\u{E007F}]|\u200D[\p{Extended_Pictographic}\p{Regional_Indicator}])*/gu;

/** Emojis, emoji shortcodes and stickers out of speech. */
function skipTTSEmojis(value: string): string {
  return value.replace(TTS_STICKER_TOKEN_RE, " ").replace(TTS_EMOJI_SHORTCODE_RE, " ").replace(TTS_EMOJI_RE, " ");
}

/** Filter complete blocks before speaker extraction or line chunking can split them. */
export function filterTTSText(value: string, options: TTSReadOptions = {}): string {
  let filtered = value
    .replace(/<!--[\s\S]*?-->/g, " ")
    .replace(/(`{3,}|~{3,}|'{3,})[ \t]*(?:[\w+-]+[ \t]*\r?\n)?([\s\S]*?)\1/g, (_match, _fence, content: string) =>
      options.skipCodeBlocks !== false ? " " : content,
    );
  if (options.skipTagContent) {
    const parts: string[] = [];
    const tags: string[] = [];
    let cursor = 0;
    for (const match of filtered.matchAll(/<\/?([a-z][\w:-]*)\b[^>]*>/gi)) {
      if (tags.length === 0) parts.push(filtered.slice(cursor, match.index));
      const name = match[1]!.toLowerCase();
      if (name === "speaker") {
        if (tags.length === 0) parts.push(match[0]);
      } else if (match[0].startsWith("</")) {
        const start = tags.lastIndexOf(name);
        if (start >= 0) tags.length = start;
      } else if (
        !/\/\s*>$/.test(match[0]) &&
        !/^(?:area|base|br|col|embed|hr|img|input|link|meta|param|source|track|wbr)$/.test(name)
      ) {
        tags.push(name);
      }
      cursor = match.index + match[0].length;
    }
    if (tags.length === 0) parts.push(filtered.slice(cursor));
    filtered = parts.join(" ");
  }
  const preserveEmotions = options.preserveEmotionIndicators ?? options.roleplaySpeakerExtractorEmotionsEnabled;
  return options.skipBracketedText && !preserveEmotions
    ? filtered.replace(/!?\[[^\]]*\](?:\([^)]*\))?/g, " ")
    : filtered;
}

/**
 * The cleanup every spoken line goes through: Speak, auto-play, the speaker extractor's lines and Game narration.
 * Other speech, such as a Conversation call's lines, calls it too. Pass the TTS settings as `options`: they choose
 * what is skipped, emojis and stickers included (`skipEmojis`, on by default in the settings). Returns "" when nothing
 * is left to say.
 */
export function cleanTTSInputText(value: string, options: TTSReadOptions = {}): string {
  const preserveEmotions = options.preserveEmotionIndicators ?? options.roleplaySpeakerExtractorEmotionsEnabled;
  const markupFree = stripTTSMarkup(filterTTSText(value, options));
  const emojiFree = options.skipEmojis ? skipTTSEmojis(markupFree) : markupFree;
  let cleaned = emojiFree
    .replace(VN_TTS_LINE_PREFIX_RE, "")
    .replace(TTS_INLINE_CODE_RE, " ")
    .replace(/!\[([^\]]*)\]\([^)]+\)/g, "$1")
    .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
    .replace(/^\s{0,3}#{1,6}\s+/gm, "")
    .replace(/^\s{0,3}>\s?/gm, "")
    .replace(/^\s*(?:[-*+]\s+|\d+[.)]\s+)/gm, "")
    .replace(/~~([\s\S]*?)~~/g, "$1")
    .replace(/\*\*([\s\S]*?)\*\*/g, "$1")
    .replace(/__([\s\S]*?)__/g, "$1")
    .replace(/\*([^*\n]+)\*/g, "$1")
    .replace(/_([^_\n]+)_/g, "$1")
    .replace(/[*~`]/g, "")
    .replace(/\{(shake|shout|whisper|glow|pulse|wave|flicker|drip|bounce|tremble|glitch|expand):([^}]+)\}/gi, "$2");
  // Speaker/scene structure never belongs in speech, even when audio cues are kept.
  cleaned = cleaned.replace(/\[(?:main|side|extra|action|thought|whisper:[^\]\r\n]+)\]/gi, " ");
  if (!preserveEmotions) {
    cleaned = cleaned.replace(/\[[a-z_]+:[^\]]*\]/gi, "").replace(VN_TTS_METADATA_TAG_RE, " ");
  }
  cleaned = cleaned
    .replace(/\s+/g, " ")
    .replace(/\s+([,.;:!?])/g, "$1")
    .trim();
  // What stood only around skipped emojis, such as "👍.", "😂 `code` !!" or a kept cue as in "[Happy] 😂", is no
  // speech either, so nothing is synthesized for an emoji-only or sticker-only message. The check runs on the cleaned
  // line, after code and markup.
  const speech = preserveEmotions ? cleaned.replace(TTS_CUE_RE, " ") : cleaned;
  return emojiFree === markupFree || /[\p{L}\p{N}]/u.test(speech) ? cleaned : "";
}

/** Keep cue punctuation/spacing out of split decisions while retaining original text offsets. */
function matchTTSChunkPieces(value: string, pattern: RegExp): string[] {
  const protectedText = value.replace(TTS_CUE_RE, (cue) => cue.replace(/[.!?…。！？,;:\s]/g, "\uE000"));
  return [...protectedText.matchAll(pattern)].map((match) => value.slice(match.index, match.index + match[0].length));
}

function splitOversizedTTSPiece(value: string, maxChars: number): string[] {
  const chunks: string[] = [];
  let current = "";
  const words = matchTTSChunkPieces(value, /\[[^\]]*\]|[^\s[]+|\[/g);

  for (const word of words) {
    if (word.length > maxChars) {
      if (current) {
        chunks.push(current);
        current = "";
      }
      for (let index = 0; index < word.length; index += maxChars) {
        chunks.push(word.slice(index, index + maxChars));
      }
      continue;
    }

    const next = current ? `${current} ${word}` : word;
    if (next.length <= maxChars) {
      current = next;
    } else {
      if (current) chunks.push(current);
      current = word;
    }
  }

  if (current) chunks.push(current);
  return chunks;
}

function packTTSChunkPieces(pieces: string[], maxChars: number): string[] {
  const chunks: string[] = [];
  let current = "";

  for (const piece of pieces.map((part) => part.trim()).filter(Boolean)) {
    if (piece.length > maxChars) {
      if (current) {
        chunks.push(current);
        current = "";
      }
      const clausePieces = matchTTSChunkPieces(piece, /[^,;:]+[,;:]?|[,;:]+/g).filter((part) => part.trim());
      if (clausePieces.length > 1 && clausePieces.every((part) => part.trim().length < piece.length)) {
        chunks.push(...packTTSChunkPieces(clausePieces, maxChars));
      } else {
        chunks.push(...splitOversizedTTSPiece(piece, maxChars));
      }
      continue;
    }

    const next = current ? `${current} ${piece}` : piece;
    if (next.length <= maxChars) {
      current = next;
    } else {
      if (current) chunks.push(current);
      current = piece;
    }
  }

  if (current) chunks.push(current);
  return chunks;
}

function splitCleanTTSInputIntoChunks(value: string, maxChars = TTS_CHUNK_CHAR_LIMIT): string[] {
  if (value.length <= maxChars) return [value];
  const sentencePieces = matchTTSChunkPieces(
    value,
    /[^.!?…。！？]+(?:[.!?…。！？]+["')\]}»”’]*)?|[.!?…。！？]+["')\]}»”’]*|.+/g,
  );
  return packTTSChunkPieces(sentencePieces, maxChars);
}

type PlaybackConfig = TTSConfig & Partial<Pick<TTSConfigResponse, "local" | "narratorSourceIdentity">>;

export function localSpeechSettings(config?: PlaybackConfig) {
  return config?.local && config.source === "openai"
    ? (config.localPlayback ?? LOCAL_TTS_PLAYBACK_DEFAULTS)
    : undefined;
}

export function localNarrationLimit(config: PlaybackConfig) {
  if (!config.progressivePlayback || getTTSNarratorSource(config)) return undefined;
  return localSpeechSettings(config)?.narrationChars;
}

export function splitTTSChunks(value: string, options: TTSReadOptions = {}, maxChars = TTS_CHUNK_CHAR_LIMIT): string[] {
  return filterTTSText(value, options)
    .split(/\r?\n+/)
    .map((chunk) => cleanTTSInputText(chunk, options))
    .filter(Boolean)
    .flatMap((chunk) => splitCleanTTSInputIntoChunks(chunk, maxChars));
}

/**
 * A message split at lines that open with a chat character's or the persona's name and a colon, such as
 * "Lilya: I was hoping you'd stop by!", the way the Conversation bubble splits it (parseNamePrefixFormat). The name
 * is who speaks the line, not part of it. Text before the first such line stays with the message's own speaker.
 */
function splitTTSNamePrefixes(
  text: string,
  fallbackSpeaker?: string | null,
  resolveCharacterIdForSpeaker?: (speaker?: string | null) => string | null | undefined,
): { text: string; speaker?: string | null }[] {
  const knownNames = new Set<string>();
  for (const line of text.split("\n")) {
    const colon = line.indexOf(":");
    const name = colon > 0 ? line.slice(0, colon).trim() : "";
    if (name && resolveCharacterIdForSpeaker?.(name)) knownNames.add(normalizeTextForMatch(name));
  }
  const segments = parseNamePrefixFormat(text, knownNames);
  if (!segments) return [{ text, speaker: fallbackSpeaker }];
  return segments.map((segment) => ({ text: segment.text, speaker: segment.speaker ?? fallbackSpeaker }));
}

/**
 * What a whisper to the user's persona says, as lines of the message's speaker. Models write most whispers without
 * quotes, so one without them is a single spoken line, also with Only read dialogues (#11880).
 */
export function ttsWhisperSegments(
  whisper: RoleplayPersonaWhisper,
  config: TTSConfig,
  speaker?: string | null,
): Extract<TTSRoleplaySpeakerSegment, { kind: "dialogue" }>[] {
  const quoted = config.dialogueOnly ? extractDialogueUtterances(whisper.text, null, config) : [];
  const lines = quoted.length ? quoted : [{ text: cleanTTSInputText(whisper.text, config) }];
  return lines.flatMap(({ text }) =>
    text
      ? [
          {
            kind: "dialogue" as const,
            speaker: speaker ?? "",
            text,
            tone: TTS_WHISPER_TONE,
            whisper: { offset: whisper.offset, index: whisper.index },
          },
        ]
      : [],
  );
}

export function buildTTSVoiceRequests(
  text: string,
  config: TTSConfig,
  fallbackSpeaker?: string | null,
  fallbackCharacterId?: string | null,
  resolveCharacterIdForSpeaker?: (speaker?: string | null) => string | null | undefined,
  persona?: TTSVoicePersona | null,
  isAmbiguousSpeaker?: (speaker?: string | null) => boolean,
  rpVoice?: RpVoiceLookup,
  /** The message's whispers to the user's persona, each read at its place in `text` (roleplayPersonaWhispers). */
  whispers: readonly RoleplayPersonaWhisper[] = [],
): TTSVoiceRequest[] {
  // Markup goes first, speaker tags apart, so a "Name:" line inside a non-speech block or a tag's attribute cannot
  // split it open and get read.
  const normalized = stripTTSMarkup(filterTTSText(decodeEncodedSpeakerTags(text), config), true);
  const hasSpeakerTags = /<speaker="[^"]*">/i.test(normalized);
  const narrationLimit = localNarrationLimit(config);
  const shouldExtractUtterances = config.dialogueOnly || hasSpeakerTags;
  // Speaker tags win over name prefixes, as in the Conversation bubble (parseGroupedSpeakerSegments). Inline code is
  // never read, so it goes before the split for the same reason.
  const parts = hasSpeakerTags
    ? [{ text: normalized, speaker: fallbackSpeaker }]
    : splitTTSNamePrefixes(normalized.replace(TTS_INLINE_CODE_RE, " "), fallbackSpeaker, resolveCharacterIdForSpeaker);
  const utterances = parts.flatMap(({ text: part, speaker: partSpeaker }) =>
    hasSpeakerTags && !config.dialogueOnly
      ? extractSpeakerTaggedUtterances(part, partSpeaker, true, config, !!narrationLimit)
      : shouldExtractUtterances
        ? extractDialogueUtterances(part, partSpeaker, config)
        : [
            {
              text: narrationLimit && isTTSNarratorSpeaker(partSpeaker) ? part : cleanTTSInputText(part, config),
              speaker: partSpeaker || undefined,
            } satisfies TTSUtterance,
          ],
  );

  const fallbackSpeakerKey = normalizeTTSCharacterName(fallbackSpeaker);
  const readUtterance = (utterance: TTSUtterance, pauseAfter: boolean): TTSVoiceRequest[] => {
    const speaker = utterance.speaker || fallbackSpeaker || undefined;
    const speakerKey = normalizeTTSCharacterName(speaker);
    const resolvedCharacterId = speaker
      ? (resolveCharacterIdForSpeaker?.(speaker) ??
        (speakerKey && speakerKey === fallbackSpeakerKey ? fallbackCharacterId : undefined))
      : fallbackCharacterId;
    const personaSpeaker = Boolean(
      persona?.id &&
      (persona.id === resolvedCharacterId || (!resolvedCharacterId && isTTSPersonaSpeaker(speaker, persona))),
    );
    const personaVoice = persona?.id === resolvedCharacterId ? getTTSPersonaVoice(config, persona) : "";
    const voice =
      personaVoice ||
      resolveTTSVoiceForSpeaker(
        personaSpeaker && resolvedCharacterId !== persona?.id ? { ...config, voiceMode: "single" } : config,
        speaker,
        resolvedCharacterId,
        undefined,
        !resolvedCharacterId && Boolean(isAmbiguousSpeaker?.(speaker)),
        personaSpeaker ? undefined : rpVoice,
      );
    // The narrator's own source has voices of its own, so the main source's missing voice does not silence it.
    const narrator = isTTSNarratorSourceLine(config, speaker, personaVoice);
    if (config.source === "elevenlabs" && !voice && !narrator) return [];

    const chunks = splitTTSChunks(utterance.text, config, isTTSNarratorSpeaker(speaker) ? narrationLimit : undefined);
    return chunks.map((chunk, chunkIndex) => ({
      text: chunk,
      speaker,
      ...(resolvedCharacterId ? { characterId: resolvedCharacterId } : {}),
      tone: utterance.tone,
      voice,
      ...(narrator ? { narrator } : {}),
      ...(utterance.whisper ? { whisper: utterance.whisper } : {}),
      ...(config.dialogueOnly && pauseAfter && chunkIndex === chunks.length - 1 && config.dialoguePauseMs > 0
        ? { pauseAfterMs: config.dialoguePauseMs }
        : {}),
    }));
  };
  const lines = utterances.flatMap((utterance, index) =>
    readUtterance(utterance, whispers.length > 0 || index < utterances.length - 1),
  );
  if (!whispers.length) return lines;
  return placeRoleplayWhispers(lines, text, whispers, (whisper) =>
    ttsWhisperSegments(whisper, config, fallbackSpeaker).flatMap((line) => readUtterance(line, true)),
  ).map((line, index, all) => (index === all.length - 1 ? { ...line, pauseAfterMs: undefined } : line));
}

function isLikelyTTSVNSpeaker(value: string): boolean {
  const speaker = value.trim();
  if (!speaker || speaker.length > 48) return false;
  if (/^(?:ooc|note|notes?|meta|system|debug|info|warning|warn|time|timestamp|link|url|image|img)$/i.test(speaker)) {
    return false;
  }
  if (/^\d{1,2}:\d{2}(?::\d{2})?(?:\s*[ap]m)?$/i.test(speaker)) return false;
  if (/^(?:https?:\/\/|www\.)/i.test(speaker)) return false;
  if (/^\d+$/.test(speaker)) return false;
  return /^[\p{L}\p{N}][\p{L}\p{N}' ._-]{0,47}$/u.test(speaker);
}

export function extractDialogueUtterances(
  text: string,
  fallbackSpeaker?: string | null,
  options: TTSReadOptions = {},
): TTSUtterance[] {
  // Remove ordinary HTML before looking for quoted dialogue. Otherwise quote
  // marks inside style/class attributes are mistaken for spoken lines.
  const speechText = stripTTSMarkup(text, true);
  const utterances: TTSUtterance[] = [];
  utterances.push(...extractSpeakerTaggedUtterances(speechText, fallbackSpeaker, false, options));
  const untaggedSpeechText = speechText.replace(/<speaker="[^"]*">[\s\S]*?<\/speaker>/gi, " ");

  const vnLineRe = /^\s*(?:Dialogue\s*)?\[([^\]]+)\]\s*(?:\[([^\]]+)\])?\s*(?:\[([^\]]+)\])?\s*:\s*(.+)$/i;
  for (const rawLine of untaggedSpeechText.split(/\r?\n/)) {
    const line = rawLine.trim();
    const match = line.match(vnLineRe);
    if (!match) continue;

    const rawSpeaker = match[1]?.trim() ?? "";
    if (!isLikelyTTSVNSpeaker(rawSpeaker)) continue;
    const speaker = rawSpeaker || fallbackSpeaker || undefined;
    const firstTag = match[2]?.trim();
    const secondTag = match[3]?.trim();
    const tone =
      secondTag ||
      (firstTag && !/^(main|side|extra|thought|action|whisper(?::.+)?)$/i.test(firstTag) ? firstTag : undefined);
    const spoken = cleanTTSInputText(stripSurroundingDialogueQuotes((match[4] ?? "").trim()), options);
    if (spoken) {
      utterances.push({ text: spoken, speaker, tone });
    }
  }

  const quoteRe = new RegExp(DIALOGUE_QUOTE_CAPTURE_GROUP_PATTERN_SOURCE, "g");
  let quoteMatch: RegExpExecArray | null;
  while ((quoteMatch = quoteRe.exec(untaggedSpeechText)) !== null) {
    const spoken = cleanTTSInputText(
      quoteMatch.slice(1).find((group) => typeof group === "string" && group.length > 0) ?? "",
      options,
    );
    if (spoken) {
      utterances.push({ text: spoken, speaker: fallbackSpeaker || undefined });
    }
  }

  return dedupeUtterances(utterances);
}

function extractSpeakerTaggedUtterances(
  text: string,
  fallbackSpeaker?: string | null,
  includeNarration = false,
  options: TTSReadOptions = {},
  preserveNarrationBreaks = false,
): TTSUtterance[] {
  const utterances: TTSUtterance[] = [];
  const speakerTagRe = /<speaker="([^"]*)">([\s\S]*?)<\/speaker>/gi;
  let speakerTagMatch: RegExpExecArray | null;
  let lastIndex = 0;

  const addNarration = (value: string) => {
    if (!includeNarration) return;
    const spoken = cleanTTSInputText(value, options);
    if (spoken) utterances.push({ text: preserveNarrationBreaks ? value : spoken, speaker: "Narrator" });
  };

  while ((speakerTagMatch = speakerTagRe.exec(text)) !== null) {
    addNarration(text.slice(lastIndex, speakerTagMatch.index));

    const speaker = speakerTagMatch[1]?.trim() || fallbackSpeaker || undefined;
    const spoken = cleanTTSInputText(stripSurroundingDialogueQuotes((speakerTagMatch[2] ?? "").trim()), options);
    if (spoken) {
      utterances.push({ text: spoken, speaker });
    }
    lastIndex = speakerTagRe.lastIndex;
  }

  addNarration(text.slice(lastIndex));
  return utterances;
}

function dedupeUtterances(utterances: TTSUtterance[]): TTSUtterance[] {
  const seen = new Set<string>();
  const result: TTSUtterance[] = [];
  for (const utterance of utterances) {
    const key = `${normalizeTTSCharacterName(utterance.speaker)}\n${utterance.text.toLowerCase()}`;
    if (seen.has(key)) continue;
    seen.add(key);
    result.push(utterance);
  }
  return result;
}
