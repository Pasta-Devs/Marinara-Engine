import { withBackgroundWorkContext } from "../background-work.js";
import { reportAddOnCall, reportAddOnStream } from "./capability-background-work.js";
import { buildChatImageGenerationRecord } from "@marinara-engine/shared";
import type {
  CapabilityChatGalleryImageInput,
  CapabilityEntityGalleryImageInput,
  CapabilityIntegrationHost,
  CapabilityGalleryImageAnimationInput,
  CapabilityIntegrationProvider,
  CapabilitySpeechTranscribeOptions,
  ConnectionAdmissionMode,
  HapticDeviceCommand,
} from "@marinara-engine/shared";
import type { DB } from "../../db/connection.js";
import { logger } from "../../lib/logger.js";
import { pathExists } from "../../platform/files.js";
import type { BaseLLMProvider } from "../llm/base-provider.js";
import { getLocalSidecarProvider } from "../llm/local-sidecar.js";
import { createLLMProvider } from "../llm/provider-registry.js";
import { withConnectionFallbackProvider } from "../llm/connection-fallback-provider.js";
import {
  isConnectionAdmissionFailure,
  tryBackgroundConnection,
  withConnectionAdmission,
  withConnectionAdmissionProvider,
} from "../generation/connection-admission.js";
import { hapticService } from "../haptic/buttplug-service.js";
import { resolveSpotifyCredentials, spotifyHasScope } from "../spotify/spotify.service.js";
import {
  ConversationSpotifyCommandError,
  playConversationSpotifyCommand,
} from "../spotify/conversation-spotify-command.service.js";
import { localModels } from "../sidecar/local-models.js";
import { createAgentsStorage } from "../storage/agents.storage.js";
import { createGalleryStorage } from "../storage/gallery.storage.js";
import { createCharacterGalleryStorage } from "../storage/character-gallery.storage.js";
import { createPersonaGalleryStorage } from "../storage/persona-gallery.storage.js";
import { persistGeneratedImageToEntityGalleries } from "../image/generated-image-entity-gallery.js";
import { readStoredGalleryImageDimensions, resolveStoredGalleryFile } from "../image/gallery-file-lifecycle.js";
import {
  generateImage,
  saveImageToDisk,
  removeSavedImageFromDisk,
  stageImageToDisk,
  sweepStagedImages,
  resolveNovelAiRequestSize,
} from "../image/image-generation.js";
import {
  generateVideo,
  saveVideoToDisk,
  removeSavedVideoFromDisk,
  resolveVideoRequestDuration,
  resolveVideoReferencePublicUploadOptions,
} from "../video/video-generation.js";
import { transcribeWithSavedSpeechToTextServer } from "../speech-to-text.service.js";
import {
  animateCapabilityGalleryImage,
  describeCapabilityVideoConnection,
} from "./capability-gallery-animation.service.js";

/** Bind each package to the live host services, including their queues, security checks and logging. */
export function createCapabilityIntegrationHost(
  permissions: readonly string[],
  db?: DB | null,
  /** The add-on's name: its model calls, pictures and videos are listed under it in the top bar's Working list. */
  workLabel?: string,
): CapabilityIntegrationHost {
  const granted = new Set(permissions);
  const underAddOn = <Args extends unknown[], Result>(operation: (...args: Args) => Result) =>
    workLabel
      ? (...args: Args): Result => withBackgroundWorkContext({ label: workLabel }, () => operation(...args))
      : operation;
  const guarded =
    <Args extends unknown[], Result>(permission: "network" | "storage", operation: (...args: Args) => Result) =>
    (...args: Args): Result => {
      if (!granted.has(permission)) throw new Error(`Package integrations require ${permission} permission.`);
      return operation(...args);
    };
  const providers = new WeakMap<CapabilityIntegrationProvider, BaseLLMProvider>();
  const expose = (provider: BaseLLMProvider): CapabilityIntegrationProvider => {
    const facade = Object.freeze({
      get maxContextValue() {
        return provider.maxContextValue;
      },
      get maxTokensOverrideValue() {
        return provider.maxTokensOverrideValue;
      },
      chat: workLabel ? reportAddOnStream(workLabel, provider.chat.bind(provider)) : provider.chat.bind(provider),
      chatComplete: workLabel
        ? reportAddOnCall(workLabel, provider.chatComplete.bind(provider))
        : provider.chatComplete.bind(provider),
      embed: provider.embed.bind(provider),
    });
    providers.set(facade, provider);
    return facade;
  };
  const requireDb = (): DB => {
    if (!db) throw new Error("Package integrations need the Engine database.");
    return db;
  };
  return Object.freeze({
    llm: Object.freeze({
      createProvider: guarded("network", (...args: Parameters<typeof createLLMProvider>) =>
        expose(createLLMProvider(...args)),
      ),
      localSidecar: guarded("network", () => expose(getLocalSidecarProvider())),
      withFallback(options: Parameters<CapabilityIntegrationHost["llm"]["withFallback"]>[0]) {
        const primary = providers.get(options.primary);
        if (!primary) throw new Error("Fallback requires a provider created by this package's host integrations.");
        return expose(withConnectionFallbackProvider({ ...options, primary }));
      },
    }),
    images: Object.freeze({
      generate: guarded(
        "network",
        underAddOn(
          (
            ...[source, baseUrl, apiKey, serviceHint, request]: Parameters<
              CapabilityIntegrationHost["images"]["generate"]
            >
          ) =>
            generateImage(source, baseUrl, apiKey, serviceHint, {
              ...request,
              allowLocalUrls: undefined,
              privateImageResultOrigin: undefined,
            }),
        ),
      ),
      save: guarded("storage", saveImageToDisk),
      remove: guarded("storage", removeSavedImageFromDisk),
      stage: guarded("storage", stageImageToDisk),
      sweepStaged: guarded("storage", sweepStagedImages),
      resolveNovelAiRequestSize,
      addToChatGallery: guarded("storage", async (input: CapabilityChatGalleryImageInput) => {
        // Only a file images.save wrote inside the gallery folder becomes a gallery row.
        const file = resolveStoredGalleryFile(input.filePath);
        if (!file || !pathExists(file.absolutePath)) throw new Error("Gallery images must be saved with images.save.");
        const dimensions = await readStoredGalleryImageDimensions(file);
        const row = await createGalleryStorage(requireDb()).create({
          chatId: input.chatId,
          filePath: input.filePath,
          prompt: input.prompt,
          provider: input.provider,
          model: input.model,
          ...dimensions,
          generation: buildChatImageGenerationRecord({
            prompt: input.prompt,
            requestSize: { width: input.width, height: input.height },
          }),
        });
        if (!row) throw new Error("The chat gallery image was not saved.");
        return { id: row.id };
      }),
      persistToEntityGalleries: guarded("storage", async (input: CapabilityEntityGalleryImageInput) => {
        const database = requireDb();
        const sourceImage = input.sourceChatImageId
          ? await createGalleryStorage(database).getById(input.sourceChatImageId)
          : null;
        // Named fields only: the host function's test-only gallery folder override stays out of package reach.
        return persistGeneratedImageToEntityGalleries({
          enabled: input.enabled,
          sourceFilePath: input.sourceFilePath,
          sourceChatImageId: input.sourceChatImageId,
          generation:
            sourceImage?.generation ??
            buildChatImageGenerationRecord({
              prompt: input.prompt,
              requestSize: { width: input.width, height: input.height },
            }),
          characterIds: input.characterIds,
          personaIds: input.personaIds,
          characterGallery: createCharacterGalleryStorage(database),
          personaGallery: createPersonaGalleryStorage(database),
          prompt: input.prompt,
          provider: input.provider,
          model: input.model,
          signal: input.signal,
        });
      }),
    }),
    videos: Object.freeze({
      animateGalleryImage: guarded(
        "network",
        guarded(
          "storage",
          underAddOn((input: CapabilityGalleryImageAnimationInput) =>
            animateCapabilityGalleryImage(requireDb(), input),
          ),
        ),
      ),
      describe: guarded("network", (connectionId: string) =>
        describeCapabilityVideoConnection(requireDb(), connectionId),
      ),
      generate: guarded("network", underAddOn(generateVideo)),
      save: guarded("storage", saveVideoToDisk),
      remove: guarded("storage", removeSavedVideoFromDisk),
      resolveDuration: resolveVideoRequestDuration,
      resolveReferenceUpload: resolveVideoReferencePublicUploadOptions,
    }),
    speech: Object.freeze({
      transcribe: guarded("network", async (audio: Uint8Array, options?: CapabilitySpeechTranscribeOptions) =>
        db ? transcribeWithSavedSpeechToTextServer(db, audio, options) : null,
      ),
      transcribeLocal: guarded("network", (wav: Uint8Array) =>
        localModels.speech.transcribeWav(Buffer.from(wav.buffer, wav.byteOffset, wav.byteLength)),
      ),
    }),
    // Books slots only; every provider it wraps was created under `network`.
    admission: Object.freeze({
      withProvider(provider: CapabilityIntegrationProvider, connectionId: string, mode?: ConnectionAdmissionMode) {
        const inner = providers.get(provider);
        if (!inner) throw new Error("Admission requires a provider created by this package's host integrations.");
        return expose(withConnectionAdmissionProvider(inner, connectionId, mode));
      },
      run: <T>(connectionId: string, mode: ConnectionAdmissionMode, operation: () => Promise<T>) =>
        withConnectionAdmission(connectionId, mode, operation),
      tryBackground: (connectionId: string, at?: Date) => tryBackgroundConnection(connectionId, at ?? new Date()),
      isFailure: isConnectionAdmissionFailure,
    }),
    haptics: Object.freeze({
      status: guarded("network", () => hapticService.status()),
      connect: guarded("network", (url?: string) => hapticService.connect(url)),
      executeCommand: guarded("network", (command: HapticDeviceCommand) => hapticService.executeCommand(command)),
    }),
    spotify: Object.freeze({
      commandsAvailable: guarded("network", async () => {
        if (!db) return false;
        try {
          const credentials = await resolveSpotifyCredentials(createAgentsStorage(db), { refreshSkewMs: 60_000 });
          return "accessToken" in credentials && spotifyHasScope(credentials.scopes, "user-modify-playback-state");
        } catch (error) {
          logger.debug(error, "[spotify/package] Failed to check Spotify command availability");
          return false;
        }
      }),
      playSong: guarded("network", async (input: { title: string; artist: string }) => {
        if (!db) throw new ConversationSpotifyCommandError(503, "Spotify is not available.", "spotify_unavailable");
        return playConversationSpotifyCommand({
          storage: createAgentsStorage(db),
          title: input.title,
          artist: input.artist,
        });
      }),
    }),
  });
}
