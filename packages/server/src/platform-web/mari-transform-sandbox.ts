// platform/mari-transform-sandbox.ts for the phone build (#11270). A `mari db transform` script runs in a sandboxed Node
// process, which a phone cannot start.
import type * as Platform from "../platform/mari-transform-sandbox.js";
import { refuse } from "./not-available.js";
import type { WebVersionOf } from "./shape.js";
import type * as Web from "./mari-transform-sandbox.js";

export type Shape = WebVersionOf<typeof Web, typeof Platform>;

export const runMariTransformSandbox: typeof Platform.runMariTransformSandbox = async () =>
  refuse("Running Professor Mari's data transforms");
