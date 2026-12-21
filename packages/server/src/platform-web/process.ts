// platform/process.ts for the phone build (#11270). The app cannot start programs, so there is no child server to
// give a port, no git to ask and no Node program to start.
import type * as Platform from "../platform/process.js";
import { refuse } from "./not-available.js";
import type { WebVersionOf } from "./shape.js";
import type * as Web from "./process.js";

export type Shape = WebVersionOf<typeof Web, typeof Platform>;

const FEATURE = "Running other programs";

export const allocateLoopbackPort: typeof Platform.allocateLoopbackPort = async () => refuse(FEATURE);
/** Throws, as on a computer without git; config/build-info.ts then reports no commit and no branch. */
export const gitOutputSync: typeof Platform.gitOutputSync = () => refuse(FEATURE);
export const nodeProgram: typeof Platform.nodeProgram = () => refuse(FEATURE);
export const nodeProgramFiles: typeof Platform.nodeProgramFiles = () => refuse(FEATURE);
