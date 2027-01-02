// platform/mari-db-files.ts for the phone build (#11270). Professor Mari's `mari db` and `mari code` commands run git
// and pnpm and read files a command names. A phone runs no programs and has no files a command could name, so each of
// them refuses. The journal, history and pending reviews of her changes are platform/mari-journal-files.ts, which a
// phone runs unchanged.
import type * as Platform from "../platform/mari-db-files.js";
import { refuse } from "./not-available.js";
import type { WebVersionOf } from "./shape.js";
import type * as Web from "./mari-db-files.js";

export type Shape = WebVersionOf<typeof Web, typeof Platform>;

const FEATURE = "Professor Mari's workspace";

export const runProcess: typeof Platform.runProcess = async () => refuse(FEATURE);
export const runGit: typeof Platform.runGit = async () => refuse(FEATURE);
/** Null, as when the folder has no readable package.json. */
export const readPackageVersion: typeof Platform.readPackageVersion = async () => null;
// The folders a command runs in. There is no checkout or working folder to name, so these refuse rather than make one
// up; only the commands above use them.
export const mariCodeCwd: typeof Platform.mariCodeCwd = () => refuse(FEATURE);
export const mariCommandCwd: typeof Platform.mariCommandCwd = () => refuse(FEATURE);
export const resolveMariCommandPath: typeof Platform.resolveMariCommandPath = () => refuse(FEATURE);
export const readMariCommandFile: typeof Platform.readMariCommandFile = async () => refuse(FEATURE);
