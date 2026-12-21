// platform/local-models/local-emotion-model.ts for the phone build (#11270). The emotion model is a local model, so
// avatars keep the keyword tier, as in the Lite build. The constants are repeated, since the platform module cannot
// be imported without Node; scripts/regressions/server/web-core-off-switches.regression.ts keeps them equal.
import type * as Platform from "../../platform/local-models/local-emotion-model.js";
import { refuse } from "../not-available.js";
import type { WebVersionOf } from "../shape.js";
import type * as Web from "./local-emotion-model.js";

export type Shape = WebVersionOf<typeof Web, typeof Platform>;

const FEATURE = "The local emotion model";

export const AVATAR_EMOTION_MODEL_ID = "Horizon-Labs/multilingual-emotions-small";
export const AVATAR_EMOTION_MODEL_REVISION = "1bc9627f189e5aa08b00cf525c3c86052067b81e";
export const AVATAR_EMOTION_MODEL_BYTES = 3_155 + 46_440 + 34_363_286 + 268_449_278;
export const AVATAR_EMOTION_MODEL_MIN_MEMORY_BYTES = 3 * 1024 ** 3;

export const localEmotionModelUnsupportedReason: typeof Platform.localEmotionModelUnsupportedReason = () => "lite";
export const isLocalEmotionModelDownloaded: typeof Platform.isLocalEmotionModelDownloaded = () => false;
/** Nothing was downloaded, so there is nothing to remove. */
export const removeLocalEmotionModel: typeof Platform.removeLocalEmotionModel = () => {};
export const downloadLocalEmotionModel: typeof Platform.downloadLocalEmotionModel = async () => refuse(FEATURE);
export const startLocalEmotionModel: typeof Platform.startLocalEmotionModel = async () => refuse(FEATURE);
