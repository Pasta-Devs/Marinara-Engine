// platform/local-models/sidecar-process.service.ts for the phone build (#11270). The built-in chat model runs as a
// llama.cpp server beside the Engine, which a phone cannot start, so nothing runs and nothing can be started.
import type * as Platform from "../../platform/local-models/sidecar-process.service.js";
import { LocalModelTurns } from "../../services/sidecar/local-model-priority.js";
import { refuse } from "../not-available.js";
import type { PublicPart, WebVersionOf } from "../shape.js";
import type * as Web from "./sidecar-process.service.js";

export type Shape = WebVersionOf<typeof Web, typeof Platform>;

const FEATURE = "The built-in chat model";

const service: PublicPart<typeof Platform.sidecarProcessService> = {
  /** The same queue as on a computer, one request at a time. Nothing reaches it, since nothing can start. */
  turns: new LocalModelTurns(() => 1),
  getGpuMemory: () => null,
  isReady: () => false,
  getProcessId: () => null,
  getStartupError: () => null,
  getFailedRuntimeVariant: () => null,
  ensureReady: async () => refuse(FEATURE),
  /** Refuses: every caller catches it, and app.ts calls it at start-up only when the host has local models. */
  syncForCurrentConfig: async () => refuse(FEATURE),
  restart: async () => refuse(FEATURE),
  installRuntime: async () => refuse(FEATURE),
  reinstallRuntime: async () => refuse(FEATURE),
  // Nothing is loaded, so there is nothing to unload or stop; app.ts stops it at shutdown.
  unload: async () => {},
  unloadToFreeMemory: async () => {},
  stop: async () => {},
  /** index.ts calls it on the way out; there is no child process to end. */
  killCurrentChildForProcessExit: () => {},
  isIdleUnloaded: () => false,
  getEffectiveParallelJobs: () => 1,
  /** The answer services/sidecar/sidecar-parallel.ts gives on a phone. */
  resolveParallel: () => ({ jobs: 1, reason: "One at a time on a phone or tablet" }),
  placement: () => "cpu",
  footprintBytes: () => null,
};

export const sidecarProcessService = service as typeof Platform.sidecarProcessService;
