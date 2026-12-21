// platform/local-models/sidecar-download.ts for the phone build (#11270). Local models need a computer, so nothing is
// downloaded for them. The fetch helpers need no Node and come from the same file as on a computer.
import type * as Platform from "../../platform/local-models/sidecar-download.js";
import { refuse } from "../not-available.js";
import type { WebVersionOf } from "../shape.js";
import type * as Web from "./sidecar-download.js";

export type Shape = WebVersionOf<typeof Web, typeof Platform>;

export { fetchJson, isAbortError, retry } from "../../services/sidecar/sidecar-fetch.js";

export const downloadFileWithProgress: typeof Platform.downloadFileWithProgress = async () =>
  refuse("Downloading local models");
