// platform/local-models/decision-runtime.service.ts for the phone build (#11270). The Open-Jev decision runtime is a
// Python install on Linux, so it is not supported here, as on any computer that is not Linux x64.
import type * as Platform from "../../platform/local-models/decision-runtime.service.js";
import { refuse } from "../not-available.js";
import type { PublicPart, WebVersionOf } from "../shape.js";
import type * as Web from "./decision-runtime.service.js";

export type Shape = WebVersionOf<typeof Web, typeof Platform>;

const FEATURE = "The decision model runtime";

export const isDecisionRuntimeSupported: typeof Platform.isDecisionRuntimeSupported = () => false;
export const decisionRuntimeInstalled: typeof Platform.decisionRuntimeInstalled = () => false;
export const decisionRuntimeNeedsUpdate: typeof Platform.decisionRuntimeNeedsUpdate = () => false;
// The install's own environment and paths. Only the runtime and its regression use them, so they are not repeated.
export const inheritedEnv: typeof Platform.inheritedEnv = () => refuse(FEATURE);
export const artifactSnapshotPath: typeof Platform.artifactSnapshotPath = () => refuse(FEATURE);

class OffDecisionRuntimeService implements PublicPart<Platform.DecisionRuntimeService> {
  getPaths(): never {
    return refuse(FEATURE);
  }
  /** Nothing is installing, so there is nothing to cancel. */
  cancel() {}
  /** Nothing was installed, so there is nothing to remove. */
  async remove() {}
  /** No model files were downloaded, so there are none to remove. */
  removeModelFiles() {}
  async ensureInstalled(): Promise<never> {
    return refuse(FEATURE);
  }
  async downloadModel() {
    refuse(FEATURE);
  }
  modelDownloaded() {
    return false;
  }
}

/** Constructing one gives another switched-off service. */
export const DecisionRuntimeService =
  OffDecisionRuntimeService as new () => PublicPart<Platform.DecisionRuntimeService> as typeof Platform.DecisionRuntimeService;
export const decisionRuntimeService = new DecisionRuntimeService();
