// node:stream/promises for the phone build (#11270): pipeline(), over the streams in ../stream.ts. It takes a readable
// stream or an iterable (an upload's file among them) first, then the phone build's Transform and Writable streams, and
// refuses functions, web streams and options by name. finished() is not offered: nothing in the phone build calls it.
import type * as NodeStreamPromises from "node:stream/promises";
import type { StandsInFor } from "../../shape.js";
import { promises } from "../stream.js";
import type * as Web from "./promises.js";

export type Shape = StandsInFor<typeof Web, typeof NodeStreamPromises>;

export const pipeline = promises.pipeline;
