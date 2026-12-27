// The question a phone's own Engine asks before anything a person wrote goes to an AI provider (#11270)
import { z } from "zod";

/** What a provider is used for: the sheet names what is sent for each. */
export const AI_PROVIDER_USES = [
  "chat",
  "decisions",
  "images",
  "video",
  "speech",
  "transcription",
  "music",
  "embeddings",
  "translation",
] as const;
export type AiProviderUse = (typeof AI_PROVIDER_USES)[number];

/** A host the saved connections send to, and what the person answered; null while nobody has. */
export interface AiProvider {
  host: string;
  uses: AiProviderUse[];
  allowed: boolean | null;
  /** The Connections and Models that send there. */
  accountIds: string[];
  connectionIds: string[];
}

export const providerPermissionAnswerSchema = z.object({ host: z.string(), allowed: z.boolean() }).strict();
export type ProviderPermissionAnswer = z.infer<typeof providerPermissionAnswerSchema>;
