// platform/key-file-permissions.ts for the phone build (#11270). The key file is in the app's own storage, which no
// other app or account can read, and its mode is fixed there (device-files.ts), so there is nothing to tighten.
import type * as Platform from "../platform/key-file-permissions.js";
import type { WebVersionOf } from "./shape.js";
import type * as Web from "./key-file-permissions.js";

export type Shape = WebVersionOf<typeof Web, typeof Platform>;

export const restrictKeyFile: typeof Platform.restrictKeyFile = () => undefined;
