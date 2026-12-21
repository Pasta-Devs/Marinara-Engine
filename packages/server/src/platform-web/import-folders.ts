// platform/import-folders.ts for the phone build (#11270). An import from a folder on the computer has no folder to
// start from on a phone: no folder picker, no home folder and no folders to browse.
import type * as Platform from "../platform/import-folders.js";
import { refuse } from "./not-available.js";
import type { WebVersionOf } from "./shape.js";
import type * as Web from "./import-folders.js";

export type Shape = WebVersionOf<typeof Web, typeof Platform>;

const FEATURE = "Importing from a folder on the computer";

/** There is no home folder to name, and a made-up one would pass the import routes' folder checks, so this refuses. */
export const homeFolder: typeof Platform.homeFolder = () => refuse(FEATURE);
/** The path as given, as on a computer when it cannot be resolved. */
export const realPathOrSelf: typeof Platform.realPathOrSelf = (pathValue) => pathValue;
/** These throw when the folder cannot be read, as on a computer. */
export const isFolder: typeof Platform.isFolder = async () => refuse(FEATURE);
export const subfolderNames: typeof Platform.subfolderNames = async () => refuse(FEATURE);
export const pickFolder: typeof Platform.pickFolder = async () => refuse(FEATURE);
