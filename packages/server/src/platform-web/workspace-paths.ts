// platform/workspace-paths.ts for the phone build (#11270). These read Professor Mari's workspace on disk: where a path
// she names really lands, through links, and which files a `mari` command names. A phone has no workspace for her
// tools, so they refuse; only her own commands use them.
import type * as Platform from "../platform/workspace-paths.js";
import { refuse } from "./not-available.js";
import type { WebVersionOf } from "./shape.js";
import type * as Web from "./workspace-paths.js";

export type Shape = WebVersionOf<typeof Web, typeof Platform>;

const FEATURE = "Professor Mari's workspace";

export const prependPathEntry: typeof Platform.prependPathEntry = () => refuse(FEATURE);
/** Null: a phone is not Windows, whose cmd shell is the only one the check is for. */
export const windowsShellCompatibilityIssue: typeof Platform.windowsShellCompatibilityIssue = () => null;
export const isWithin: typeof Platform.isWithin = () => refuse(FEATURE);
export const parseDirectMariArgv: typeof Platform.parseDirectMariArgv = () => refuse(FEATURE);
export const workspaceMutationTargetForPath: typeof Platform.workspaceMutationTargetForPath = () => refuse(FEATURE);
