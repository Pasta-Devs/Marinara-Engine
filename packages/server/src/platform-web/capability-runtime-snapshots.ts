// platform/capability-runtime-snapshots.ts for the phone build (#11270). A package's server code is loaded from a copy
// of its files on disk, which a page cannot import, so a phone makes no copy and loads none.
import type * as Platform from "../platform/capability-runtime-snapshots.js";
import { refuse } from "./not-available.js";
import type { WebVersionOf } from "./shape.js";
import type * as Web from "./capability-runtime-snapshots.js";

export type Shape = WebVersionOf<typeof Web, typeof Platform>;

const FEATURE = "Running a package's server code";

/** The package runtime sweeps at start-up. No copy was ever made, so it removes nothing, as for a missing folder. */
export const sweepCapabilityRuntimeSnapshots: typeof Platform.sweepCapabilityRuntimeSnapshots = async () => ({
  removed: 0,
  bytes: 0,
});
/** The package runtime links at start-up, and the computer's version never throws. There is nothing to link. */
export const linkCapabilityRuntimeDependencies: typeof Platform.linkCapabilityRuntimeDependencies = async () => {};
export const createVerifiedRuntimeSnapshot: typeof Platform.createVerifiedRuntimeSnapshot = async () => refuse(FEATURE);
export const importRuntimeEntrypoint: typeof Platform.importRuntimeEntrypoint = async () => refuse(FEATURE);
