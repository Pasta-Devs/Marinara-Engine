// platform/capability-native-dependencies.service.ts for the phone build (#11270). A computer runs a package's server
// code from a copy on disk linked to the server's node_modules. The file a phone runs (capability-runtime-snapshots.ts)
// brings what it imports, and a phone has no node_modules, so there is nothing to link. The error class is the
// computer's own, from a Node-free file, so services/capability-packages/capability-module-runtime.service.ts can still
// test for it.
import type * as Platform from "../platform/capability-native-dependencies.service.js";
import { refuse } from "./not-available.js";
import type { WebVersionOf } from "./shape.js";
import type * as Web from "./capability-native-dependencies.service.js";

export type Shape = WebVersionOf<typeof Web, typeof Platform>;

export { CapabilityHostDependencyError } from "../services/capability-packages/capability-host-dependency-error.js";

const FEATURE = "Running a package's server code";

export const linkCapabilityNativeDependencies: typeof Platform.linkCapabilityNativeDependencies = async () =>
  refuse(FEATURE);
/** It never throws on a computer either: a package without shared imports still activates. There is nothing to link. */
export const linkCapabilityPackageDependencies: typeof Platform.linkCapabilityPackageDependencies = async () => {};
export const linkCapabilitySnapshotDependencies: typeof Platform.linkCapabilitySnapshotDependencies = async () =>
  refuse(FEATURE);
