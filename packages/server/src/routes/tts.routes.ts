import type { FastifyInstance } from "fastify";
import { z } from "zod";
import {
  ttsConfigSchema,
  ttsVoiceAssignmentInputSchema,
  ttsVoiceModeInputSchema,
  setCharacterVoiceAssignment,
  normalizeMusicEnemyTier,
  isMistralBaseUrl,
  isNanoGptBaseUrl,
  isOpenRouterBaseUrl,
} from "@marinara-engine/shared";
import { createAppSettingsStorage } from "../services/storage/app-settings.storage.js";
import { createConnectionsStorage } from "../services/storage/connections.storage.js";
import { logger } from "../lib/logger.js";
import { errorMessageWithReason } from "../utils/error-reason.js";
import { AudioGenerationConfigurationError, generateAudioAsset } from "../services/audio/generative-audio.service.js";
import {
  checkVoiceServerReachable,
  configuredBaseUrl,
  fallbackVoices,
  fetchProviderModels,
  fetchProviderVoices,
} from "../services/audio/tts-provider.js";
import {
  createTTSSettings,
  LEGACY_TTS_CONFIG_SENTINEL,
  resolveAudioConfig,
  TTS_CONNECTION_UNAVAILABLE,
} from "../services/audio/tts-settings.js";
import { speakSchema, speakText } from "../services/audio/tts-speech.js";
import { extractRoleplaySpeakers, roleplaySpeakerExtractorSchema } from "../services/audio/tts-speaker-extractor.js";

const gameAudioSchema = z.object({
  kind: z.enum(["sfx", "music"]),
  prompt: z.string().trim().min(1).max(4_100),
  debugMode: z.boolean().default(false),
  /** Optional audio-connection override (#5146); absent = default/legacy resolution. */
  audioConnectionId: z.string().optional(),
  /** Context-track request (#5161): a persistent composition generated ONCE
   *  per area slug or encounter tier into the scoreable music library
   *  (music/<axis>/<key>/), instead of a throwaway per-prompt clip. Music only. */
  context: z
    .object({
      axis: z.enum(["area", "tier"]),
      key: z
        .string()
        .trim()
        .min(1)
        .max(80)
        .regex(/^[a-z0-9][a-z0-9_-]*$/),
      /** Composition length; context tracks default to 120s. */
      lengthMs: z.number().int().min(10_000).max(300_000).optional(),
    })
    .optional(),
});

export async function ttsRoutes(app: FastifyInstance) {
  const storage = createAppSettingsStorage(app.db);
  const connections = createConnectionsStorage(app.db);
  const settings = createTTSSettings(storage, connections);

  /**
   * GET /api/tts/config
   * Returns TTS config with the API key masked.
   */
  app.get("/config", async () => settings.readConfigView());

  /**
   * PUT /api/tts/config
   * Saves TTS config. Encrypts the API key before storage.
   * If apiKey equals the mask, the existing key is kept unchanged.
   */
  app.put("/config", async (req, reply) => {
    const input = ttsConfigSchema.parse(req.body);
    await settings.saveConfig(input);
    return reply.status(204).send();
  });

  const UNREADABLE_SETTINGS = { error: "The saved text to speech settings could not be read." };

  /**
   * PUT /api/tts/config/voice-assignment
   * Sets or clears one character's voice and leaves every other setting as stored,
   * so a voice picked in the Character Editor cannot undo a newer settings save.
   */
  app.put("/config/voice-assignment", async (req, reply) => {
    const { characterId, characterName, voice } = ttsVoiceAssignmentInputSchema.parse(req.body);
    const saved = await settings.updateStoredConfig((existing) => ({
      ...existing,
      voiceAssignments: setCharacterVoiceAssignment(existing.voiceAssignments, { characterId, characterName }, voice),
    }));
    if (!saved) return reply.status(409).send(UNREADABLE_SETTINGS);
    return reply.status(204).send();
  });

  /**
   * PUT /api/tts/config/voice-mode
   * Switches between one shared voice and a voice per character and leaves every other setting
   * as stored, so the Character Editor's "Use a voice per character" cannot undo a newer save.
   */
  app.put("/config/voice-mode", async (req, reply) => {
    const { voiceMode } = ttsVoiceModeInputSchema.parse(req.body);
    const saved = await settings.updateStoredConfig((existing) => ({ ...existing, voiceMode }));
    if (!saved) return reply.status(409).send(UNREADABLE_SETTINGS);
    return reply.status(204).send();
  });

  /**
   * GET /api/tts/voices
   * Fetches available voices from the configured provider. `model` asks for the voices of a model the connection does
   * not hold yet, so an editor can tell them before it saves; only the connection it names answers then.
   */
  app.get("/voices", async (req, reply) => {
    const { connectionId, model } = (req.query ?? {}) as { connectionId?: string; model?: unknown };
    const askedModel = typeof model === "string" ? model.trim() : "";
    // Without an explicit connection this endpoint serves the TTS settings
    // card — resolving the default audio connection here would show the card
    // voices for a source it is not configuring.
    const cfg = await resolveAudioConfig(
      storage,
      connections,
      connectionId || LEGACY_TTS_CONFIG_SENTINEL,
      !!askedModel,
    );
    if (cfg.connectionUnavailable)
      return reply.status(409).send({ error: cfg.unavailableText ?? TTS_CONNECTION_UNAVAILABLE });

    try {
      return await fetchProviderVoices(askedModel ? { ...cfg, model: askedModel } : cfg);
    } catch (error) {
      logger.warn(error, "TTS voice discovery failed for source %s", cfg.source);
      // These speak through the "openai" source, but OpenAI's voices are not their models' voices (#11356).
      const base = configuredBaseUrl(cfg);
      const service = isNanoGptBaseUrl(base)
        ? "NanoGPT"
        : isOpenRouterBaseUrl(base)
          ? "OpenRouter"
          : isMistralBaseUrl(base)
            ? "Mistral"
            : cfg.source === "elevenlabs" && cfg.apiKey
              ? "ElevenLabs"
              : null;
      if (service) {
        return reply.status(502).send({
          error: `Could not load ${service} voices. Check the connection and try again.`,
          detail: errorMessageWithReason(error, "Unknown provider error"),
        });
      }
      return fallbackVoices(cfg.source);
    }
  });

  /**
   * GET /api/tts/reachable
   * Whether the voice server the user hosts answers at all (any HTTP status counts), so Connections can say
   * "Unreachable" on its row instead of "In use" (QC panel 8 V-54). Built-in and cloud voices answer null.
   */
  app.get("/reachable", async () =>
    checkVoiceServerReachable(await resolveAudioConfig(storage, connections, LEGACY_TTS_CONFIG_SENTINEL)),
  );

  /**
   * GET /api/tts/models
   * Fetches text-to-speech-capable models from ElevenLabs.
   */
  app.get("/models", async (req, reply) => {
    const { connectionId } = (req.query ?? {}) as { connectionId?: string };
    const cfg = await resolveAudioConfig(storage, connections, connectionId || LEGACY_TTS_CONFIG_SENTINEL);
    if (cfg.connectionUnavailable)
      return reply.status(409).send({ error: cfg.unavailableText ?? TTS_CONNECTION_UNAVAILABLE });

    try {
      return await fetchProviderModels(cfg);
    } catch (error) {
      logger.warn(error, "TTS model discovery failed for source %s", cfg.source);
      return reply.status(502).send({
        error: "Could not load ElevenLabs models. Check the connection and try again.",
        detail: errorMessageWithReason(error, "Unknown provider error"),
      });
    }
  });

  /**
   * POST /api/tts/roleplay-speaker-extractor
   * Uses one isolated LLM call to classify the newest Roleplay message for ordered TTS playback.
   */
  app.post("/roleplay-speaker-extractor", async (req, reply) => {
    const input = roleplaySpeakerExtractorSchema.parse(req.body);
    const answer = await extractRoleplaySpeakers(storage, connections, input);
    return answer.code === 200 ? answer.body : reply.status(answer.code).send(answer.body);
  });

  /**
   * POST /api/tts/game-audio
   * Generates and caches scene-specific Game mode music or sound effects.
   */
  app.post("/game-audio", async (req, reply) => {
    const { kind, prompt, audioConnectionId, context, debugMode } = gameAudioSchema.parse(req.body);
    if (context && kind !== "music") {
      return reply.status(400).send({ error: "Context tracks are music only" });
    }
    if (kind === "music" && !context) {
      // The per-prompt 30-second music path is retired (#5161); leaving it
      // reachable would let stray callers keep filling music/generated/ with
      // clips nothing selects.
      return reply.status(400).send({ error: "Music generation requires a context key (area or tier)" });
    }
    if (context?.axis === "tier") {
      // Aliases (elite, legendary, …) are accepted but the STORED key must be
      // canonical — a music/tier/elite/ folder would be a paid composition the
      // scorer can never select.
      const canonicalTier = normalizeMusicEnemyTier(context.key);
      if (!canonicalTier) {
        return reply.status(400).send({ error: `Unknown encounter tier "${context.key}"` });
      }
      context.key = canonicalTier;
    }
    try {
      return await generateAudioAsset(app.db, { kind, prompt, audioConnectionId, context, debugMode });
    } catch (error) {
      if (error instanceof AudioGenerationConfigurationError) {
        return reply.status(error.statusCode).send({ error: error.message });
      }
      logger.error(error, "Game %s audio generation failed", kind);
      return reply.status(502).send({
        error: `Game ${kind} audio generation failed`,
        detail: error instanceof Error ? error.message : "Unknown provider error",
      });
    }
  });

  // Keep the campaign route distinct so older servers refuse requests that need a source check.
  for (const [path, schema] of [
    ["/speak", speakSchema],
    ["/campaign/speak", speakSchema.required({ campaignNarratorSource: true })],
  ] as const) {
    app.post(path, async (req, reply) => {
      const answer = await speakText(storage, connections, schema.parse(req.body), req.log);
      if (answer.code !== 200) return reply.status(answer.code).send(answer.body);
      reply.header("Content-Type", answer.contentType);
      reply.header("Content-Length", String(answer.audio.byteLength));
      return reply.send(answer.audio);
    });
  }
}
