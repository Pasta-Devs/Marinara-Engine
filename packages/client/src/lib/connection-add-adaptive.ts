import { GENERATIVE_AUDIO_DEFAULTS, type GenerativeAudioSource } from "@marinara-engine/shared";
import { filterAudioGenerationConnections, isConnectionFlagTrue } from "./connection-filters";

/**
 * The Music & Sound Effects Model a music service's account starts with: music and sound effects on, and the default
 * when no Music & Sound Effects Model is one yet, so "Use the default Music & Sound Effects account" finds it.
 * SunoAPI's music waits for its callback URL, which its editor asks for.
 */
export const musicRowFields = (
  source: GenerativeAudioSource,
  rows: readonly { provider?: unknown; profileImportReviewRequired?: unknown; [key: string]: unknown }[],
) => ({
  provider: "audio_generation" as const,
  audioGenerationSource: source,
  model: GENERATIVE_AUDIO_DEFAULTS[source].model,
  audioSoundEffectsModel: GENERATIVE_AUDIO_DEFAULTS[source].soundEffectsModel || null,
  audioMusic: source !== "sunoapi",
  audioSoundEffects: true,
  ...(filterAudioGenerationConnections(rows).some(
    (row) => isConnectionFlagTrue(row.defaultForAgents) || isConnectionFlagTrue(row.fallbackForAgents),
  )
    ? {}
    : { defaultForAgents: true }),
});
