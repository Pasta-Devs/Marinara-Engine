import {
  ttsConfigSchema,
  ttsSourceProfileFromConfig,
  ttsConnectionProfileFromConfig,
  resolveTtsRequestTimeoutMs,
  TTS_SETTINGS_KEY,
  TTS_API_KEY_MASK,
  type TTSSource,
  type TTSConfig,
  type TTSConfigResponse,
  type TTSSourceProfiles,
  TTS_SOURCE_DEFAULTS,
  TTS_SOURCES,
  ttsSourceOfConnectionId,
  ttsSourceProfileOf,
  ttsSourceSpeaksOnItsOwn,
  isMistralBaseUrl,
  isOpenRouterBaseUrl,
} from "@marinara-engine/shared";
import { createAppSettingsStorage } from "../storage/app-settings.storage.js";
import { localModels } from "../sidecar/local-models.js";
import { createConnectionsStorage } from "../storage/connections.storage.js";
import { encryptApiKey, decryptApiKey } from "../../utils/crypto.js";
import { logger } from "../../lib/logger.js";
import { logRateLimited } from "../../lib/log-rate-limit.js";
import { clearPocketTtsApiModeCache, ttsRunsLocally } from "./tts-provider.js";

/** The stored config, or null when one is stored that this version cannot read. */
function readStoredConfig(raw: string | null): TTSConfig | null {
  if (!raw) return ttsConfigSchema.parse({});
  try {
    return ttsConfigSchema.parse(JSON.parse(raw));
  } catch {
    return null;
  }
}

function parseStoredConfig(raw: string | null) {
  return readStoredConfig(raw) ?? ttsConfigSchema.parse({});
}

/** The top-level voice and speech fields, copied to the profile of the source or Audio connection chosen. */
function withActiveSourceProfile(config: TTSConfig): TTSConfig {
  const connectionId = config.connectionId.trim();
  if (connectionId) {
    return {
      ...config,
      connectionProfiles: { ...config.connectionProfiles, [connectionId]: ttsConnectionProfileFromConfig(config) },
    };
  }
  return {
    ...config,
    sourceProfiles: {
      ...config.sourceProfiles,
      [config.source]: ttsSourceProfileFromConfig(config),
    },
  };
}

/** Mask every stored provider key before returning TTS configuration to the browser. */
export function maskTTSConfigForResponse(config: TTSConfig): TTSConfig {
  const configWithProfiles = withActiveSourceProfile(config);
  const sourceProfiles: TTSSourceProfiles = {};
  for (const source of TTS_SOURCES) {
    const profile = configWithProfiles.sourceProfiles[source];
    if (!profile) continue;
    sourceProfiles[source] = {
      ...profile,
      apiKey: profile.apiKey ? TTS_API_KEY_MASK : "",
    };
  }
  return {
    ...configWithProfiles,
    apiKey: configWithProfiles.apiKey ? TTS_API_KEY_MASK : "",
    sourceProfiles,
  };
}

/**
 * Preserve masked provider credentials, encrypt new keys, and keep the active
 * provider fields synchronized with its source profile.
 */
export function prepareTTSConfigForStorage(
  input: TTSConfig,
  existing: TTSConfig,
  encryptKey: (value: string) => string = encryptApiKey,
): TTSConfig {
  const existingProfiles = withActiveSourceProfile(existing).sourceProfiles;
  const sourceProfiles: TTSSourceProfiles = { ...existingProfiles };

  for (const source of TTS_SOURCES) {
    const incomingProfile = input.sourceProfiles[source];
    if (!incomingProfile) continue;
    sourceProfiles[source] = {
      ...incomingProfile,
      apiKey:
        incomingProfile.apiKey === TTS_API_KEY_MASK
          ? (existingProfiles[source]?.apiKey ?? "")
          : encryptKey(incomingProfile.apiKey),
    };
  }

  const connectionProfiles = { ...existing.connectionProfiles, ...input.connectionProfiles };
  const connectionId = input.connectionId.trim();
  if (connectionId) {
    // The connection supplies the address, key and model, so the source's own stay exactly as stored.
    return withActiveSourceProfile({
      ...input,
      source: existing.source,
      baseUrl: existing.baseUrl,
      apiKey: existing.apiKey,
      model: existing.model,
      connectionId,
      sourceProfiles,
      connectionProfiles,
    });
  }

  const apiKey =
    input.apiKey === TTS_API_KEY_MASK ? (existingProfiles[input.source]?.apiKey ?? "") : encryptKey(input.apiKey);
  const storedConfig: TTSConfig = {
    ...input,
    apiKey,
    sourceProfiles,
    connectionProfiles,
  };
  storedConfig.sourceProfiles[input.source] = ttsSourceProfileFromConfig(storedConfig);
  return storedConfig;
}

/**
 * Resolve the stored config and decrypt the API key.
 * Returns config with the plain-text key (never sent to client).
 */
export async function loadConfig(storage: ReturnType<typeof createAppSettingsStorage>) {
  const raw = await storage.get(TTS_SETTINGS_KEY);
  const cfg = parseStoredConfig(raw);
  cfg.apiKey = decryptApiKey(cfg.apiKey);
  return cfg;
}

/**
 * Callers pass this sentinel for the TTS card's own choice: its Audio connection when one is
 * chosen, else its source settings even when audio connections exist.
 */
export const LEGACY_TTS_CONFIG_SENTINEL = "";

export const TTS_CONNECTION_UNAVAILABLE = "The audio connection chosen for Text to speech is missing or unavailable.";

type ResolvedAudioConfig = TTSConfig & {
  connectionName?: string;
  connectionUnavailable?: true;
  /** Why, where the chosen voice knows more than that it is unavailable. */
  unavailableText?: string;
  audioMusicEndpoint?: string | null;
  audioSoundEffectsEndpoint?: string | null;
  audioGenerationFormat?: string;
};

/**
 * Resolve the effective audio configuration (#5146): an audio CONNECTION —
 * the explicitly requested one, else the one chosen as the TTS card's Source
 * (#7848), else the category default — provides the identity half (source,
 * key, base URL, voice, and the sound-effect/music capability flags),
 * overlaid on the legacy TTS settings blob, which remains the knob store
 * (speed, stability, extractor settings, source profiles).
 * With no audio connection at all, behavior is exactly the legacy blob —
 * pre-migration installs keep working untouched.
 */
export async function resolveAudioConfig(
  storage: ReturnType<typeof createAppSettingsStorage>,
  connections: ReturnType<typeof createConnectionsStorage>,
  requestedConnectionId?: string | null,
  requireRequestedConnection = false,
): Promise<ResolvedAudioConfig> {
  const cfg = await loadConfig(storage);
  // A source on this device (`tts-source:`) has no connection row and speaks with its own settings. One that cannot
  // speak now, such as the built-in model with nothing downloaded or a source with no key left, is unavailable.
  const ownSource = ttsSourceOfConnectionId(requestedConnectionId);
  if (ownSource) {
    if (!ttsSourceSpeaksOnItsOwn(cfg, ownSource, localModels.voices.isDownloaded())) {
      const why = ownSource === "builtin" ? localModels.voices.unsupportedText() : null;
      return { ...cfg, apiKey: "", connectionUnavailable: true, ...(why && { unavailableText: why }) };
    }
    const profile = ttsSourceProfileOf(cfg, ownSource);
    return {
      ...cfg,
      ...profile,
      enabled: true,
      source: ownSource,
      // A profile's key is stored encrypted; the card's own source's key was decrypted above.
      apiKey: profile === cfg ? cfg.apiKey : decryptApiKey(profile?.apiKey ?? ""),
      baseUrl: profile?.baseUrl || TTS_SOURCE_DEFAULTS[ownSource].baseUrl,
      model: profile?.model || TTS_SOURCE_DEFAULTS[ownSource].model,
      voice: profile?.voice ?? "",
    };
  }
  const chosenConnectionId = cfg.connectionId.trim();
  let row = null;
  let explicitlyRequested = false;
  if (requestedConnectionId) {
    const candidate = await connections.getWithKey(requestedConnectionId);
    if (candidate?.provider === "audio") {
      row = candidate;
      explicitlyRequested = true;
    } else {
      if (requireRequestedConnection) return { ...cfg, apiKey: "", connectionUnavailable: true };
      logger.warn("Requested audio connection %s missing or not audio; using the default", requestedConnectionId);
    }
  }
  if (!row && chosenConnectionId) {
    const candidate = await connections.getWithKey(chosenConnectionId);
    if (candidate?.provider !== "audio") {
      // Never another connection's credentials, nor the card's own: the user chose this one.
      logger.warn("The TTS audio connection %s is missing or unavailable", chosenConnectionId);
      return { ...cfg, apiKey: "", connectionUnavailable: true };
    }
    row = candidate;
  }
  // The TTS settings card tests the blob it edits; the empty-string sentinel
  // must reach it even when a default audio connection exists.
  if (!row && requestedConnectionId === LEGACY_TTS_CONFIG_SENTINEL) return cfg;
  if (!row) row = await connections.getDefaultForAudio();
  if (!row) row = await connections.getFallbackForAudio();
  if (!row) return cfg;
  const source = (row.audioSource ?? "elevenlabs") as TTSSource;
  const resolved = {
    ...cfg,
    // An explicitly requested connection is a direct expression of intent;
    // default/fallback resolution keeps honoring the legacy master toggle so
    // an upgrade cannot silently re-enable TTS the user switched off.
    enabled: explicitlyRequested ? true : cfg.enabled,
    source,
    apiKey: row.apiKey,
    elevenLabsGameSoundEffects: row.audioSoundEffects === "true",
    elevenLabsGameMusic: row.audioMusic === "true",
    // The card's switch belongs to what the card speaks with, not to another connection, such as the narrator's.
    sendEmotion: explicitlyRequested && row.id !== chosenConnectionId ? null : cfg.sendEmotion,
    audioMusicEndpoint: row.audioMusicEndpoint,
    audioSoundEffectsEndpoint: row.audioSoundEffectsEndpoint,
    audioGenerationFormat: row.audioGenerationFormat,
    // The connection's own limit, never the settings card's: each one is set where its server is.
    requestTimeoutMs: resolveTtsRequestTimeoutMs(row.audioTimeoutMs),
    connectionName: row.name,
  };
  const connectionProfile = withActiveSourceProfile(cfg).connectionProfiles[row.id];
  if (connectionProfile) {
    // A connection with its own card profile uses only its own address, model and voices, so two
    // connections on the same adapter never borrow each other's or the source settings'.
    return {
      ...resolved,
      ...connectionProfile,
      baseUrl: row.baseUrl || TTS_SOURCE_DEFAULTS[source].baseUrl,
      voice: connectionProfile.voice || row.audioVoice || "",
      model: row.model || TTS_SOURCE_DEFAULTS[source].model,
    };
  }
  // Blank row fields fall back per the ROW's source. The blob's top-level
  // fields belong to its own active source — inheriting them would leak
  // cross-source values (e.g. the schema-default voice "alloy" into an
  // ElevenLabs row, defeating the missing-voice guard downstream).
  const profile =
    source === cfg.source && !chosenConnectionId ? cfg : withActiveSourceProfile(cfg).sourceProfiles[source];
  const namesOwnVoices = isOpenRouterBaseUrl(row.baseUrl ?? "") || isMistralBaseUrl(row.baseUrl ?? "");
  return {
    ...resolved,
    baseUrl: row.baseUrl || profile?.baseUrl || TTS_SOURCE_DEFAULTS[source].baseUrl,
    // The settings' voice belongs to the server they name; OpenRouter and Mistral know none of its voices.
    voice: row.audioVoice || (namesOwnVoices ? "" : profile?.voice) || "",
    model: row.model || profile?.model || TTS_SOURCE_DEFAULTS[source].model,
  };
}

/**
 * The narrator's own source (#9970), resolved, or null while narration reads with the main source: none is set, the
 * separate narrator voice is off, the chosen source is gone, or it is ElevenLabs with no voice to read with.
 */
export async function resolveNarratorSource(
  storage: ReturnType<typeof createAppSettingsStorage>,
  connections: ReturnType<typeof createConnectionsStorage>,
  config: TTSConfig,
): Promise<ResolvedAudioConfig | null> {
  const id = config.narratorVoiceEnabled ? config.narratorSource.trim() : "";
  if (!id) return null;
  // A deleted or blocked narrator must not acquire the default connection under the old identity.
  const narrator = await resolveAudioConfig(storage, connections, id, true);
  const voiced = narrator.source !== "elevenlabs" || !!(config.narratorSourceVoice || narrator.voice);
  if (!narrator.connectionUnavailable && voiced) return narrator;
  // Every narration line asks again, so this is reported once a minute, not once a line.
  logRateLimited(
    "warn",
    `tts-narrator-source:${id}`,
    { connectionId: id },
    "The narrator's voice source is missing, unavailable or has no voice; narrating with the main source",
  );
  return null;
}

/** The TTS card's Audio connection for display: its adapter, address and model, never its key. */
async function readChosenConnectionIdentity(
  connections: ReturnType<typeof createConnectionsStorage>,
  connectionId: string,
): Promise<Pick<TTSConfig, "source" | "baseUrl" | "model"> | null> {
  if (!connectionId) return null;
  const row = await connections.getById(connectionId);
  if (row?.provider !== "audio" || row.profileImportReviewRequired === "true") return null;
  const source = (row.audioSource ?? "elevenlabs") as TTSSource;
  return {
    source,
    baseUrl: row.baseUrl || TTS_SOURCE_DEFAULTS[source].baseUrl,
    model: row.model || TTS_SOURCE_DEFAULTS[source].model,
  };
}

/** The TTS settings card's config: read for display, saved whole, or changed in part, one save at a time. */
export function createTTSSettings(
  storage: ReturnType<typeof createAppSettingsStorage>,
  connections: ReturnType<typeof createConnectionsStorage>,
) {
  // Config saves read the stored settings and write them back. Storage can hold a write
  // (for example behind another request's transaction), so a save that read before
  // another one landed would overwrite it. Run them one at a time instead.
  // ponytail: in-process only, which covers the store's single writer process; any new
  // read-modify-write of TTS_SETTINGS_KEY must go through this chain too.
  let configWrites: Promise<unknown> = Promise.resolve();
  const withConfigWriteLock = <T>(write: () => Promise<T>): Promise<T> => {
    const run = configWrites.then(write);
    configWrites = run.catch(() => undefined);
    return run;
  };

  /** The stored config with every key masked, as GET /api/tts/config returns it. */
  const readConfigView = async () => {
    const raw = await storage.get(TTS_SETTINGS_KEY);
    const cfg = parseStoredConfig(raw);
    // With an Audio connection chosen, every reader sees the adapter, address and model it speaks with.
    const identity = await readChosenConnectionIdentity(connections, cfg.connectionId.trim());
    // Readers key the narrator's clips by its source's identity, and leave narration to the main source without one.
    const narrator = await resolveNarratorSource(storage, connections, cfg);
    const view = { ...maskTTSConfigForResponse(cfg), ...identity };
    return {
      ...view,
      local: ttsRunsLocally(view),
      narratorSourceIdentity: narrator && {
        source: narrator.source,
        baseUrl: narrator.baseUrl,
        model: narrator.model,
        voice: narrator.voice,
        ...(narrator.sendEmotion == null ? {} : { sendEmotion: narrator.sendEmotion }),
      },
    } satisfies TTSConfigResponse;
  };

  /** Saves the card's config: new keys are encrypted and a masked key keeps the stored one. */
  const saveConfig = (input: TTSConfig) =>
    withConfigWriteLock(async () => {
      const existing = parseStoredConfig(await storage.get(TTS_SETTINGS_KEY));
      const storedConfig = prepareTTSConfigForStorage(input, existing);
      clearPocketTtsApiModeCache(existing);
      clearPocketTtsApiModeCache(storedConfig);
      await storage.set(TTS_SETTINGS_KEY, JSON.stringify(storedConfig));
    });

  // Changes part of the stored settings and leaves everything else as stored. False when they cannot be read.
  const updateStoredConfig = (change: (config: TTSConfig) => TTSConfig) =>
    withConfigWriteLock(async () => {
      const existing = readStoredConfig(await storage.get(TTS_SETTINGS_KEY));
      // Settings this version cannot read (a newer version's, or edited by hand) stay as stored, not replaced by defaults.
      if (!existing) return false;
      // Keys stay exactly as stored (already encrypted); the active source profile mirrors the change, as on PUT /config.
      await storage.set(TTS_SETTINGS_KEY, JSON.stringify(withActiveSourceProfile(change(existing))));
      return true;
    });

  return { readConfigView, saveConfig, updateStoredConfig };
}
