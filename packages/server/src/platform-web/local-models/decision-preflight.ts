// platform/local-models/decision-preflight.ts for the phone build (#11270). A decision model needs a computer, so every
// model gets the "unsupported" verdict and cannot be installed.
import type * as Platform from "../../platform/local-models/decision-preflight.js";
import { NotAvailableOnDeviceError } from "../not-available.js";
import type { WebVersionOf } from "../shape.js";
import type * as Web from "./decision-preflight.js";

export type Shape = WebVersionOf<typeof Web, typeof Platform>;

/** Device 0, the index a computer uses when nothing else is chosen; there is no CUDA device on a phone. */
export const configuredCudaIndex: typeof Platform.configuredCudaIndex = () => 0;

export const preflightDecisionModel: typeof Platform.preflightDecisionModel = async (model) => {
  const reason = new NotAvailableOnDeviceError("Running decision models").message;
  return {
    modelId: model.id,
    assessment: { verdict: "unsupported", totalBytes: 0, capacityBytes: null, headroomBytes: null, reason },
    reason,
    installable: false,
  };
};
