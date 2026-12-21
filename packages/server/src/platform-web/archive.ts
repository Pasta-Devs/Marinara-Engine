// platform/archive.ts for the phone build (#11270). Unpacking uses the tar program and the computer's own files.
import type * as Platform from "../platform/archive.js";
import { refuse } from "./not-available.js";
import type { WebVersionOf } from "./shape.js";
import type * as Web from "./archive.js";

export type Shape = WebVersionOf<typeof Web, typeof Platform>;

const FEATURE = "Unpacking downloaded archives";

export const extractArchive: typeof Platform.extractArchive = async () => refuse(FEATURE);
export const extractNpmTarball: typeof Platform.extractNpmTarball = async () => refuse(FEATURE);
