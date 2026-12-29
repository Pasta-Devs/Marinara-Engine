import { z } from "zod";
import {
  TTS_VOICE_MAX_LENGTH,
  TTS_SOURCE_CONNECTION_PREFIX,
  elevenLabsModelSupportsSpeed,
  normalizeElevenLabsTtsModelId,
  TTS_SOURCE_DEFAULTS,
  BUILTIN_TTS_DEFAULT_VOICE,
  OPENAI_TTS_END,
  isEndingOpenAiTtsModel,
  isMistralBaseUrl,
  isNanoGptBaseUrl,
  isOpenRouterBaseUrl,
  recordOrNull,
} from "@marinara-engine/shared";
import { createAppSettingsStorage } from "../storage/app-settings.storage.js";
import { localModels } from "../sidecar/local-models.js";
import { createConnectionsStorage } from "../storage/connections.storage.js";
import { safeFetch } from "../../utils/security.js";
import { detectTTSAudioMimeType, resolveTTSAudioResponseContentType } from "./audio-content-type.js";
import { elevenLabsHeaders, nanoGptHeaders, openAiHeaders, optionalBearerHeaders } from "./tts-catalog-headers.js";
import { openAiVoiceUrl } from "../../utils/openai-voice-url.js";
import { logger } from "../../lib/logger.js";
import { isRefusedFetch } from "../decision/system-one.client.js";
import {
  allowLocalTtsUrl,
  allowLoopbackTtsUrl,
  buildElevenLabsTextInput,
  buildOfficialPocketTtsForm,
  buildSpeechInstructions,
  clampElevenLabsSpeed,
  clampXaiSpeed,
  configuredBaseUrl,
  detectPocketTtsApiMode,
  ELEVENLABS_NON_TTS_MODELS,
  elevenLabsApiRoot,
  isNanoGptElevenLabsModel,
  nanoGptV1BaseUrl,
  normalizeNanoGptTtsModelId,
  openAiModelSupportsSpeechInstructions,
  openRouterSpeechModel,
  pocketTtsV1BaseUrl,
  readProviderErrorDetail,
  resolveTTSPcmFormat,
  resolveTTSRequestVoice,
  wrapTTSPcm16AsWav,
} from "./tts-provider.js";
import {
  LEGACY_TTS_CONFIG_SENTINEL,
  resolveAudioConfig,
  resolveNarratorSource,
  TTS_CONNECTION_UNAVAILABLE,
} from "./tts-settings.js";
import { requireProviderPermission } from "../connections/provider-permission.js";

const MAX_TTS_AUDIO_BYTES = 20 * 1024 * 1024;

export const speakSchema = z.object({
  text: z.string().min(1).max(4096),
  speaker: z.string().max(120).optional(),
  tone: z.string().max(80).optional(),
  voice: z.string().max(TTS_VOICE_MAX_LENGTH).optional(),
  /** Optional audio-connection override (#5146); absent = default/legacy resolution. */
  audioConnectionId: z.string().optional(),
  /** A line read by the separate narrator voice, which goes to the narrator's own source when one is set (#9970). */
  narrator: z.boolean().optional(),
  /** A campaign voice can only speak on the narrator source the player chose it for. */
  campaignNarratorSource: z.string().trim().min(1).optional(),
});

/** What POST /api/tts/speak sends: the audio with its type, or a refusal's status and body. */
export type TTSSpeechAnswer =
  { code: 200; contentType: string; audio: Buffer } | { code: 400 | 409 | 502; body: Record<string, unknown> };

/** Speaks one line with the configured source (or the narrator's) and checks the audio the provider returns. */
export async function speakText(
  storage: ReturnType<typeof createAppSettingsStorage>,
  connections: ReturnType<typeof createConnectionsStorage>,
  input: z.infer<typeof speakSchema>,
  log: { error: (err: unknown, msg: string) => void },
): Promise<TTSSpeechAnswer> {
  const { text, speaker, tone, voice, audioConnectionId, narrator, campaignNarratorSource } = input;
  // Campaign choices follow the Text to Speech card, even when Audio has a different default.
  const mainCfg = await resolveAudioConfig(
    storage,
    connections,
    campaignNarratorSource ? LEGACY_TTS_CONFIG_SENTINEL : audioConnectionId,
  );

  if (!mainCfg.enabled) {
    return { code: 400, body: { error: "TTS is not enabled" } };
  }

  // Narration goes to the narrator's own source with its own voice; without one it reads as before.
  const narratorCfg =
    narrator || campaignNarratorSource ? await resolveNarratorSource(storage, connections, mainCfg) : null;
  const cfg = narratorCfg ?? mainCfg;

  if (campaignNarratorSource) {
    const currentSource = narratorCfg
      ? mainCfg.narratorSource.trim()
      : mainCfg.connectionId.trim() || `${TTS_SOURCE_CONNECTION_PREFIX}${mainCfg.source}`;
    if (campaignNarratorSource !== currentSource) return { code: 409, body: { error: TTS_CONNECTION_UNAVAILABLE } };
  }
  if (cfg.connectionUnavailable) {
    return { code: 409, body: { error: cfg.unavailableText ?? TTS_CONNECTION_UNAVAILABLE } };
  }

  if (cfg.source === "elevenlabs" && !cfg.apiKey) {
    return { code: 400, body: { error: "ElevenLabs API key is not configured" } };
  }

  if (cfg.source === "xai" && !cfg.apiKey) {
    return { code: 400, body: { error: "xAI API key is not configured" } };
  }

  const requestVoice = resolveTTSRequestVoice(
    cfg.voice,
    narratorCfg && !campaignNarratorSource ? mainCfg.narratorSourceVoice : voice,
  );

  // The built-in voice model runs inside Marinara: no address, key or request to a server.
  if (cfg.source === "builtin") {
    try {
      const audio = await localModels.voices.speak(
        text,
        requestVoice || BUILTIN_TTS_DEFAULT_VOICE[localModels.voices.getActiveModel() ?? "kokoro-82m"],
        cfg.speed,
      );
      return { code: 200, contentType: "audio/wav", audio };
    } catch (error) {
      return { code: 502, body: { error: error instanceof Error ? error.message : String(error) } };
    }
  }

  if (cfg.source === "elevenlabs" && !requestVoice) {
    return { code: 400, body: { error: "ElevenLabs voice is not selected" } };
  }

  const base = configuredBaseUrl(cfg);
  const useNanoGptSpeech = isNanoGptBaseUrl(base);
  const usePocketTtsSpeech = cfg.source === "pockettts";
  const pocketTtsApiMode = usePocketTtsSpeech ? await detectPocketTtsApiMode(cfg) : null;
  const useOfficialPocketTtsSpeech = pocketTtsApiMode === "official";
  const useXaiSpeech = cfg.source === "xai";
  const useOpenRouterSpeech = cfg.source === "openai" && isOpenRouterBaseUrl(base);
  const useMistralSpeech = cfg.source === "openai" && isMistralBaseUrl(base);
  const configuredModel = (cfg.model || TTS_SOURCE_DEFAULTS[cfg.source].model).trim();
  const model = useNanoGptSpeech
    ? normalizeNanoGptTtsModelId(configuredModel)
    : cfg.source === "elevenlabs"
      ? normalizeElevenLabsTtsModelId(configuredModel)
      : configuredModel;
  const normalizedModel = model.toLowerCase();
  const nanoGptElevenLabsModel = useNanoGptSpeech && isNanoGptElevenLabsModel(model);
  if (cfg.source === "elevenlabs" && ELEVENLABS_NON_TTS_MODELS.has(normalizedModel)) {
    return {
      code: 400,
      body: {
        error: `ElevenLabs model "${model}" cannot generate text-to-speech`,
        detail: `That model is for Text to Voice / voice design. Use "eleven_v4" for Eleven v4 speech, "eleven_v3" for Eleven v3, or "eleven_multilingual_v2", "eleven_flash_v2_5", or "eleven_turbo_v2_5" for regular TTS.`,
      },
    };
  }

  const openRouterModel = useOpenRouterSpeech ? await openRouterSpeechModel(base, cfg.apiKey, model) : undefined;
  const askedFormat = cfg.source === "elevenlabs" || useXaiSpeech ? "mp3" : (cfg.audioFormat ?? "mp3");
  // Mistral's PCM is 32-bit float with no sample rate given, so it is never asked for.
  const formats = useMistralSpeech ? ["mp3", "wav"] : openRouterModel?.formats;
  const audioFormat =
    !formats?.length || formats.includes(askedFormat)
      ? askedFormat
      : ((["mp3", "wav", "pcm"] as const).find((format) => formats.includes(format)) ?? askedFormat);
  const includeSpeed = useXaiSpeech
    ? true
    : useNanoGptSpeech
      ? !nanoGptElevenLabsModel
      : cfg.source === "elevenlabs"
        ? elevenLabsModelSupportsSpeed(model)
        : true;
  const elevenLabsSpeed = clampElevenLabsSpeed(cfg.speed);
  const xaiSpeed = clampXaiSpeed(cfg.speed);
  const url = useNanoGptSpeech
    ? `${nanoGptV1BaseUrl(base)}/audio/speech`
    : usePocketTtsSpeech
      ? useOfficialPocketTtsSpeech
        ? `${base}/tts`
        : `${pocketTtsV1BaseUrl(base)}/audio/speech`
      : useXaiSpeech
        ? `${base}/tts`
        : cfg.source === "elevenlabs"
          ? `${elevenLabsApiRoot(base)}/v1/text-to-speech/${encodeURIComponent(requestVoice)}?output_format=mp3_44100_128`
          : openAiVoiceUrl(base, "/audio/speech");
  const providerText =
    cfg.source === "elevenlabs" || nanoGptElevenLabsModel || useOpenRouterSpeech
      ? buildElevenLabsTextInput(text, tone, model)
      : text;
  const elevenLabsLanguageCode = cfg.elevenLabsLanguageCode?.trim();
  const includeSpeakerInstructions = cfg.source !== "elevenlabs";
  const speechInstructions = useNanoGptSpeech
    ? !nanoGptElevenLabsModel && openAiModelSupportsSpeechInstructions(model)
      ? buildSpeechInstructions({ speaker, tone, includeSpeaker: includeSpeakerInstructions })
      : undefined
    : cfg.source === "openai" && openAiModelSupportsSpeechInstructions(model)
      ? buildSpeechInstructions({ speaker, tone })
      : undefined;
  const pocketTtsForm = useOfficialPocketTtsSpeech ? buildOfficialPocketTtsForm(providerText, requestVoice) : null;

  requireProviderPermission(url);
  let providerRes: Response;
  try {
    providerRes = await safeFetch(url, {
      method: "POST",
      headers: useNanoGptSpeech
        ? nanoGptHeaders(cfg.apiKey)
        : useXaiSpeech
          ? openAiHeaders(cfg.apiKey)
          : cfg.source === "elevenlabs"
            ? elevenLabsHeaders(cfg.apiKey)
            : useOfficialPocketTtsSpeech
              ? optionalBearerHeaders(cfg.apiKey)
              : openAiHeaders(cfg.apiKey),
      body: useNanoGptSpeech
        ? JSON.stringify({
            model,
            input: providerText,
            voice: requestVoice || "alloy",
            ...(includeSpeed ? { speed: cfg.speed } : {}),
            response_format: audioFormat,
            ...(speechInstructions ? { instructions: speechInstructions } : {}),
          })
        : useXaiSpeech
          ? JSON.stringify({
              text: providerText,
              voice_id: requestVoice || "eve",
              language: "auto",
              output_format: {
                codec: audioFormat,
                sample_rate: audioFormat === "mp3" ? 44_100 : 24_000,
                ...(audioFormat === "mp3" ? { bit_rate: 128_000 } : {}),
              },
              ...(includeSpeed ? { speed: xaiSpeed } : {}),
            })
          : cfg.source === "elevenlabs"
            ? JSON.stringify({
                text: providerText,
                model_id: model,
                ...(elevenLabsLanguageCode ? { language_code: elevenLabsLanguageCode } : {}),
                voice_settings: {
                  stability: cfg.elevenLabsStability,
                  ...(includeSpeed ? { speed: elevenLabsSpeed } : {}),
                },
              })
            : useOfficialPocketTtsSpeech
              ? pocketTtsForm
              : useOpenRouterSpeech || useMistralSpeech
                ? JSON.stringify({
                    model,
                    input: providerText,
                    // Some OpenRouter models have no voices to name and refuse one, and some have no speed.
                    [useMistralSpeech ? "voice_id" : "voice"]: requestVoice || openRouterModel?.voices[0],
                    speed: openRouterModel?.speed
                      ? Math.min(openRouterModel.speed.max, Math.max(openRouterModel.speed.min, cfg.speed))
                      : undefined,
                    response_format: audioFormat,
                  })
                : JSON.stringify({
                    model,
                    input: providerText,
                    voice: requestVoice || (usePocketTtsSpeech ? "alba" : ""),
                    ...(includeSpeed ? { speed: cfg.speed } : {}),
                    response_format: audioFormat,
                    ...(speechInstructions ? { instructions: speechInstructions } : {}),
                  }),
      signal: AbortSignal.timeout(cfg.requestTimeoutMs),
      // undici otherwise stops waiting after 300 s, whatever the limit above says.
      agentOptions: { headersTimeout: cfg.requestTimeoutMs, bodyTimeout: cfg.requestTimeoutMs },
      policy: {
        allowLocal: allowLocalTtsUrl(cfg),
        allowLoopback: allowLoopbackTtsUrl(cfg),
        allowedProtocols: ["https:", "http:"],
        flagName: "TTS_LOCAL_URLS_ENABLED",
      },
      maxResponseBytes: MAX_TTS_AUDIO_BYTES,
      decodeCompressedResponse: cfg.source === "elevenlabs",
    });
  } catch (err: unknown) {
    if (err instanceof Error && err.name === "TimeoutError") {
      const timeoutSeconds = cfg.requestTimeoutMs / 1000;
      const setting = cfg.connectionName
        ? `the "${cfg.connectionName}" audio connection`
        : "Connections > Jobs > Voice settings";
      logger.warn("TTS request timed out after %d s. Raise Request timeout in %s.", timeoutSeconds, setting);
      // The client words this for the user from the code; `error` stays as before for anything else reading it.
      return {
        code: 502,
        body: {
          error: "TTS request timed out",
          code: "tts_timeout",
          timeoutSeconds,
          connectionName: cfg.connectionName ?? null,
        },
      };
    }
    log.error(err, "TTS provider request failed");
    return { code: 502, body: { error: isRefusedFetch(err) ? err.message : "TTS provider unreachable" } };
  }

  if (!providerRes.ok) {
    const body = await providerRes.text().catch(() => "");
    // A voice ElevenLabs has removed, or a mistyped ID (https://elevenlabs.io/docs/eleven-api/resources/errors).
    // As with a timeout, the client words this for the user from the code.
    if (
      cfg.source === "elevenlabs" &&
      !useNanoGptSpeech &&
      providerRes.status === 404 &&
      body.includes("voice_not_found")
    ) {
      return {
        code: 502,
        body: {
          error: "This ElevenLabs voice is no longer available. Choose another voice.",
          code: "tts_voice_not_found",
          voice: requestVoice,
        },
      };
    }
    if (Date.now() >= OPENAI_TTS_END && isEndingOpenAiTtsModel(base, model)) {
      return {
        code: 502,
        body: {
          error: "OpenAI switched this voice model off on January 6, 2027. Choose another voice service.",
          code: "tts_openai_model_ended",
        },
      };
    }
    return {
      code: 502,
      body: { error: `TTS provider returned ${providerRes.status}`, detail: readProviderErrorDetail(body) },
    };
  }

  const contentType = providerRes.headers.get("content-type");
  let audioBuffer: ArrayBufferLike;
  try {
    // Mistral sends the audio as base64 inside JSON.
    const encoded = useMistralSpeech ? recordOrNull(await providerRes.json())?.audio_data : undefined;
    audioBuffer = useMistralSpeech
      ? Uint8Array.from(Buffer.from(typeof encoded === "string" ? encoded : "", "base64")).buffer
      : await providerRes.arrayBuffer();
  } catch (error: unknown) {
    logger.error(error, "Failed to read TTS provider response body");
    return { code: 502, body: { error: "TTS provider response could not be read" } };
  }

  const providerAudio = new Uint8Array(audioBuffer);
  const declaredMime = contentType?.split(";", 1)[0]?.trim().toLowerCase();
  const isRawPcm =
    declaredMime === "audio/pcm" ||
    (audioFormat === "pcm" && (!declaredMime || declaredMime === "application/octet-stream"));
  if (isRawPcm) {
    try {
      // A provider may return a WAV container despite a PCM request/header. Never double-wrap it.
      // Do not use generic MP3 sniffing here: FF FF is also a valid signed PCM sample (-1).
      if (detectTTSAudioMimeType(providerAudio) === "audio/wav") {
        const view = new DataView(providerAudio.buffer, providerAudio.byteOffset, providerAudio.byteLength);
        let valid = view.getUint32(4, true) + 8 === providerAudio.byteLength;
        let hasFormat = false;
        let hasData = false;
        let frameAlignment = 0;
        let offset = 12;
        // ponytail: check container bounds and fixed-frame layouts here; codec-specific validation stays with the browser decoder.
        while (valid && offset < providerAudio.byteLength) {
          if (offset + 8 > providerAudio.byteLength) {
            valid = false;
            break;
          }
          const chunkId = String.fromCharCode(...providerAudio.subarray(offset, offset + 4));
          const size = view.getUint32(offset + 4, true);
          const payloadOffset = offset + 8;
          offset = payloadOffset + size + (size % 2);
          valid = offset <= providerAudio.byteLength;
          if (chunkId === "fmt ") {
            valid &&= !hasFormat;
            hasFormat = size >= 16;
            valid &&= hasFormat;
            if (valid) {
              const formatTag = view.getUint16(payloadOffset, true);
              const channels = view.getUint16(payloadOffset + 2, true);
              const sampleRate = view.getUint32(payloadOffset + 4, true);
              const blockAlign = view.getUint16(payloadOffset + 12, true);
              const bitsPerSample = view.getUint16(payloadOffset + 14, true);
              if (formatTag === 1 || formatTag === 3) frameAlignment = blockAlign;
              // Compressed WAV formats can legitimately report zero bits per sample.
              valid =
                channels > 0 &&
                sampleRate > 0 &&
                ((formatTag !== 1 && formatTag !== 3) ||
                  (bitsPerSample > 0 &&
                    blockAlign * 8 === channels * bitsPerSample &&
                    view.getUint32(payloadOffset + 8, true) === sampleRate * blockAlign));
            }
          } else if (chunkId === "data") {
            hasData = size > 0;
            valid &&= hasData && hasFormat && (frameAlignment === 0 || size % frameAlignment === 0);
          }
        }
        if (!valid || !hasFormat || !hasData) {
          throw new Error("TTS provider returned malformed WAV audio");
        }
      } else {
        audioBuffer = wrapTTSPcm16AsWav(providerAudio, resolveTTSPcmFormat(contentType, base)).buffer;
      }
    } catch (error: unknown) {
      return {
        code: 502,
        body: {
          error: "TTS provider returned invalid PCM audio",
          detail: error instanceof Error ? error.message : "Unknown PCM error",
        },
      };
    }
  }

  const responseContentType = isRawPcm ? "audio/wav" : resolveTTSAudioResponseContentType(contentType, providerAudio);
  if (!responseContentType) {
    const body = new TextDecoder().decode(providerAudio);
    return {
      code: 502,
      body: {
        error: "TTS provider returned a non-audio response",
        detail: readProviderErrorDetail(body) || `Content-Type: ${contentType || "missing"}`,
      },
    };
  }

  return { code: 200, contentType: responseContentType, audio: Buffer.from(audioBuffer) };
}
