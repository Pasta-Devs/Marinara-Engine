// platform/local-models/utility-sidecar.service.ts for the phone build (#11270). The utility model runs as a llama.cpp
// server beside the Engine, which a phone cannot start, so none is configured and none runs.
import { UTILITY_SIDECAR_DEFAULT_CONFIG } from "@marinara-engine/shared";
import type * as Platform from "../../platform/local-models/utility-sidecar.service.js";
import { refuse } from "../not-available.js";
import type { PublicPart, WebVersionOf } from "../shape.js";
import type * as Web from "./utility-sidecar.service.js";

export type Shape = WebVersionOf<typeof Web, typeof Platform>;

const FEATURE = "The utility model";

// Status checks of the slot. Only the service and its regression use them, so they are not repeated.
export const utilitySlotServesAgent: typeof Platform.utilitySlotServesAgent = () => refuse(FEATURE);
export const compareModelVersions: typeof Platform.compareModelVersions = () => refuse(FEATURE);

class OffUtilitySidecarService implements PublicPart<Platform.UtilitySidecarService> {
  /** The defaults, with no model installed. */
  getConfig() {
    return { ...UTILITY_SIDECAR_DEFAULT_CONFIG, models: {} };
  }
  isLoaded() {
    return false;
  }
  placement() {
    return "cpu" as const;
  }
  footprintBytes() {
    return null;
  }
  getProcessId() {
    return null;
  }
  getStatus(): ReturnType<Platform.UtilitySidecarService["getStatus"]> {
    const { contextSize, gpuLayers, maxParallelJobs, decisionThinking } = UTILITY_SIDECAR_DEFAULT_CONFIG;
    return {
      configured: false,
      activeModelId: null,
      models: {},
      ready: false,
      baseUrl: null,
      error: null,
      runtimeInstalled: false,
      settings: { contextSize, gpuLayers, maxParallelJobs },
      decisionThinking,
    };
  }
  servesAgent() {
    return false;
  }
  async installModel(): Promise<never> {
    return refuse(FEATURE);
  }
  async checkForUpdate(): Promise<never> {
    return refuse(FEATURE);
  }
  /** Nothing was installed, so there is nothing to remove. */
  async removeModel() {}
  async updateSettings(): Promise<never> {
    return refuse(FEATURE);
  }
  setDecisionThinking(): void {
    refuse(FEATURE);
  }
  async setActiveModel(): Promise<never> {
    return refuse(FEATURE);
  }
  async ensureRunning(): Promise<never> {
    return refuse(FEATURE);
  }
  /** Nothing runs, so there is nothing to stop; app.ts stops it at shutdown. */
  async stop() {}
}

/** Constructing one gives another switched-off service. */
export const UtilitySidecarService =
  OffUtilitySidecarService as new () => PublicPart<Platform.UtilitySidecarService> as typeof Platform.UtilitySidecarService;
export const utilitySidecarService = new UtilitySidecarService();
