// platform/local-models/sidecar-model-files.ts for the phone build (#11270). A GGUF on the device cannot be checked
// without the computer's files. The name rules are repeated, since services/sidecar/sidecar-model.service.ts uses them
// and the platform module cannot be imported without Node; scripts/regressions/server/web-core-off-switches.regression.ts
// keeps them equal.
import type * as Platform from "../../platform/local-models/sidecar-model-files.js";
import { basename } from "../host-path.js";
import { refuse } from "../not-available.js";
import type { WebVersionOf } from "../shape.js";
import type * as Web from "./sidecar-model-files.js";

export type Shape = WebVersionOf<typeof Web, typeof Platform>;

export const validateLocalGgufPath: typeof Platform.validateLocalGgufPath = () => refuse("Running local models");

export const isLikelyMmprojModelPath: typeof Platform.isLikelyMmprojModelPath = (modelPath) => {
  const filename = basename(modelPath).toLowerCase();
  return (
    filename.includes("mmproj") || /(?:^|[-_.])mm-?proj(?:[-_.]|$)/i.test(filename) || filename.includes("projector")
  );
};

export const isSupportedLlamaCppModelFilename: typeof Platform.isSupportedLlamaCppModelFilename = (modelPath) =>
  modelPath.toLowerCase().endsWith(".gguf") && !isLikelyMmprojModelPath(modelPath);

export const assertSupportedLlamaCppModelPath: typeof Platform.assertSupportedLlamaCppModelPath = (modelPath) => {
  if (isLikelyMmprojModelPath(modelPath)) {
    throw new Error(
      "The selected GGUF is a multimodal projector (mmproj), not a chat model. Select the main model GGUF instead.",
    );
  }
};
