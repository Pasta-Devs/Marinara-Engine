// platform/local-models/local-embedder.ts for the phone build (#11270). Local models need a computer, so there is no
// local embedder: the answers are the Lite build's, and callers fall back to their own embedding connection.
import type * as Platform from "../../platform/local-models/local-embedder.js";
import type { WebVersionOf } from "../shape.js";
import type * as Web from "./local-embedder.js";

export type Shape = WebVersionOf<typeof Web, typeof Platform>;

export const resolveOnnxRuntimeBindingPath: typeof Platform.resolveOnnxRuntimeBindingPath = () => null;
export const smallModelsUnsupportedReason: typeof Platform.smallModelsUnsupportedReason = () => "device";
export const smallModelsUnsupportedText: typeof Platform.smallModelsUnsupportedText = (instead) =>
  `This device can't run the local model for this. ${instead}`;
/** No texts need no model; otherwise null, which means "unavailable" to every caller. */
export const localEmbed: typeof Platform.localEmbed = async (texts) => (texts.length === 0 ? [] : null);
export const isLocalEmbedderAvailable: typeof Platform.isLocalEmbedderAvailable = () => false;
