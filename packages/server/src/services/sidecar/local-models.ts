/**
 * The local models as the rest of the server sees them (#10605). Files outside the local-model code import this
 * module, not the services, and use only what `LocalModels` lists: the calls made from outside today. A native build
 * can then supply its own `LocalModels`, or one without local models, by replacing this one file.
 *
 * Each member is the service itself, so a call does exactly what it did before. The local-model code keeps using
 * the services directly: everything under services/sidecar and services/utility-sidecar, the routes that install and
 * manage the models (sidecar, decision, local-models, utility-sidecar, builtin-embedding and builtin-tts), and
 * services/decision/decision-slots.ts, which services/sidecar imports back.
 *
 * ponytail: capability-packages/package-manager.service.ts still calls sidecarSpeechService once (removing Calls
 * deletes the voice input models), because over 600 regressions import that file and this module would load every
 * local-model service into each of them. Upgrade path: move that call here once those regressions import the
 * install gate on its own.
 */
import type { NamedShutdownStep } from "../../lib/shutdown-steps.js";
import { utilitySidecarService } from "../../platform/local-models/utility-sidecar.service.js";
import { builtinEmbeddingService } from "../../platform/local-models/builtin-embedding.service.js";
import { builtinTtsService } from "../../platform/local-models/builtin-tts.service.js";
import { decisionProcessService } from "../../platform/local-models/decision-process.service.js";
import { localModelManager } from "./local-model-manager.js";
import { sidecarModelService } from "./sidecar-model.service.js";
import { sidecarProcessService } from "../../platform/local-models/sidecar-process.service.js";
import { sidecarRuntimeService } from "../../platform/local-models/sidecar-runtime.service.js";
import { sidecarSpeechService } from "../../platform/local-models/sidecar-speech.service.js";

export interface LocalModels {
  /** The chat model's settings and state. */
  readonly chat: Pick<
    typeof sidecarModelService,
    "getConfig" | "getConfiguredModelRef" | "getResolvedBackend" | "getStatus" | "isEnabled" | "updateConfig"
  >;
  /** The chat model's llama-server. */
  readonly chatServer: Pick<typeof sidecarProcessService, "ensureReady" | "getEffectiveParallelJobs">;
  /** The utility model. */
  readonly utility: Pick<typeof utilitySidecarService, "servesAgent">;
  /** The built-in embedding model. */
  readonly embedding: Pick<
    typeof builtinEmbeddingService,
    "getActiveModel" | "embed" | "embedPictures" | "readsPictures"
  >;
  /** The built-in voices. */
  readonly voices: Pick<
    typeof builtinTtsService,
    "getActiveModel" | "getStatus" | "isDownloaded" | "speak" | "unsupportedText"
  >;
  /** Voice input. */
  readonly speech: Pick<typeof sidecarSpeechService, "transcribeWav">;
  /** Counts a model as in use while a piece of work runs, so it is not unloaded for being idle. */
  readonly manager: Pick<typeof localModelManager, "track">;
  /** Start-up on a host with local models: the runtime folder and the GPU probe the Local models page shows. */
  start(): void;
  /** Starts the chat model the saved settings ask for, without installing a runtime. */
  startChatModel(): Promise<void>;
  /** A named shutdown step for each local model's stop. */
  shutdownSteps(): NamedShutdownStep[];
  /** Kills the chat model's server as this process exits, without waiting. */
  killForProcessExit(): void;
}

export const localModels: LocalModels = {
  chat: sidecarModelService,
  chatServer: sidecarProcessService,
  utility: utilitySidecarService,
  embedding: builtinEmbeddingService,
  voices: builtinTtsService,
  speech: sidecarSpeechService,
  manager: localModelManager,
  start: () => sidecarRuntimeService.start(),
  startChatModel: () =>
    sidecarProcessService.syncForCurrentConfig({ suppressKnownFailure: true, allowRuntimeInstall: false }),
  shutdownSteps: () => [
    { name: "sidecar", run: () => sidecarProcessService.stop() },
    // Separate processes with their own stops: shutting down the main sidecar does
    // not end them, and a Python model loader left behind keeps its GPU memory.
    { name: "decisionSidecar", run: () => decisionProcessService.stop() },
    { name: "utilitySidecar", run: () => utilitySidecarService.stop() },
    { name: "builtinEmbedding", run: () => builtinEmbeddingService.stop() },
    { name: "builtinTts", run: () => builtinTtsService.unload() },
  ],
  killForProcessExit: () => sidecarProcessService.killCurrentChildForProcessExit(),
};
