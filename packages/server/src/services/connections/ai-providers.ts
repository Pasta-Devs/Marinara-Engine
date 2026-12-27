// The AI providers a phone asks about (#11270): every host the saved connections and voice settings send to, and the
// translation services once a translation was asked for. One that cannot send now (its Connection is off, under review
// or without its key) is left out until it can.
import {
  AI_PROVIDER_USES,
  TTS_SOURCES,
  TTS_SOURCE_DEFAULTS,
  ttsSourceProfileOf,
  ttsSourceSpeaksOnItsOwn,
  type AiProvider,
  type AiProviderUse,
} from "@marinara-engine/shared";
import type { DB } from "../../db/connection.js";
import { apiConnections, connectionAccounts } from "../../db/schema/index.js";
import { providerPermissions } from "../../platform/provider-permissions.js";
import { loadConfig } from "../audio/tts-settings.js";
import { loadSpeechToTextConfig } from "../speech-to-text.service.js";
import { createAppSettingsStorage } from "../storage/app-settings.storage.js";
import { accountBlocksRows, requestEndpoint, type ConnectionRow } from "../storage/connection-accounts.storage.js";
import { heldBackTranslators, providerHostOf } from "./provider-permission.js";

const USE_OF_CONNECTION: Record<string, AiProviderUse> = {
  image_generation: "images",
  video_generation: "video",
  audio: "speech",
  audio_generation: "music",
  decision: "decisions",
};

export async function listAiProviders(db: DB): Promise<AiProvider[]> {
  const providers = new Map<string, AiProvider>();
  const add = (address: string, use: AiProviderUse, row?: ConnectionRow) => {
    const host = providerHostOf(address);
    if (!host) return;
    let provider = providers.get(host);
    if (!provider) {
      const allowed = providerPermissions?.answerFor(host) ?? null;
      providers.set(host, (provider = { host, uses: [], allowed, accountIds: [], connectionIds: [] }));
    }
    if (!provider.uses.includes(use)) provider.uses.push(use);
    if (!row) return;
    provider.connectionIds.push(row.id);
    if (row.accountId && !provider.accountIds.includes(row.accountId)) provider.accountIds.push(row.accountId);
  };

  const blocked = new Set(
    (await db.select().from(connectionAccounts)).filter(accountBlocksRows).map((account) => account.id),
  );
  for (const row of await db.select().from(apiConnections)) {
    if (row.profileImportReviewRequired === "true" || (row.accountId && blocked.has(row.accountId))) continue;
    add(requestEndpoint(row), USE_OF_CONNECTION[row.provider] ?? "chat", row);
    if (row.embeddingBaseUrl) add(row.embeddingBaseUrl, "embeddings", row);
  }

  // The voice settings can speak and listen with an address of their own, without a connection.
  const voice = await loadConfig(createAppSettingsStorage(db));
  for (const source of TTS_SOURCES) {
    if (!ttsSourceSpeaksOnItsOwn(voice, source, false)) continue;
    add(ttsSourceProfileOf(voice, source)?.baseUrl || TTS_SOURCE_DEFAULTS[source].baseUrl, "speech");
  }
  const listening = await loadSpeechToTextConfig(db);
  if (listening.enabled) add(listening.baseUrl, "transcription");

  // No connection names a translation service: one is known by a text that was held back, and later by its answer.
  for (const host of heldBackTranslators) add(`https://${host}`, "translation");
  for (const host of providerPermissions?.answeredHosts() ?? []) {
    if (!providers.has(host)) add(`https://${host}`, "translation");
  }

  for (const provider of providers.values()) {
    provider.uses = AI_PROVIDER_USES.filter((use) => provider.uses.includes(use));
  }
  return [...providers.values()];
}
