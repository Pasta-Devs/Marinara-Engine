// platform/deep-equal.ts for the phone build (#11270), from the node:util stand-in.
import type * as Platform from "../platform/deep-equal.js";
import type * as Web from "./deep-equal.js";
import type { WebVersionOf } from "./shape.js";

export type Shape = WebVersionOf<typeof Web, typeof Platform>;

export { isDeepStrictEqual } from "./node/util.js";
