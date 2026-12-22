// platform/local-models/decision-process.service.ts for the phone build (#11270). A decision model runs as a server
// program beside the Engine, which a phone cannot start, so nothing runs and gated agents fail open.
import type * as Platform from "../../platform/local-models/decision-process.service.js";
import { dataPath } from "../../platform/data-layout.js";
import { getDataDir } from "../../utils/data-dir.js";
import { refuse } from "../not-available.js";
import type { PublicPart, WebVersionOf } from "../shape.js";
import type * as Web from "./decision-process.service.js";

export type Shape = WebVersionOf<typeof Web, typeof Platform>;

const FEATURE = "Running decision models";

/** No speed was measured on this device. */
export const measuredDecisionSpeed: typeof Platform.measuredDecisionSpeed = () => null;
/** No model file is on this device. */
export const decisionModelFilePath: typeof Platform.decisionModelFilePath = () => null;
export const decisionProjectorFilePath: typeof Platform.decisionProjectorFilePath = () => null;
// How a model is placed, started and diagnosed. Only the process service and its regressions use these, so they are
// not repeated.
export const decisionPlacement: typeof Platform.decisionPlacement = () => refuse(FEATURE);
export const ggufLaunch: typeof Platform.ggufLaunch = () => refuse(FEATURE);
export const describeEarlyExit: typeof Platform.describeEarlyExit = () => refuse(FEATURE);

const service: PublicPart<typeof Platform.decisionProcessService> = {
  getStatus: () => ({ running: false, baseUrl: null, modelId: null, error: null, pid: null }),
  /** Where the server's log would be; routes/decision.routes.ts shows it with the status. */
  getLogPath: () => dataPath(getDataDir(), "decisionRuntime", "server.log"),
  /** Null, as when the model cannot serve: services/decision/decision-slots.ts then lets the agent run. */
  ensureRunning: async () => null,
  measuredMsPerToken: () => null,
  /** The placement a computer reports before any model has started. */
  placement: () => "gpu",
  isLoaded: () => false,
  footprintBytes: () => null,
  /** Nothing runs, so there is nothing to stop; app.ts stops it at shutdown. */
  stop: async () => {},
};

export const decisionProcessService = service as typeof Platform.decisionProcessService;
