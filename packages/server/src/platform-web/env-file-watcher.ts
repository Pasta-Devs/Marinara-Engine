// platform/env-file-watcher.ts for the phone build (#11270). The app has no .env file to watch.
import type * as Platform from "../platform/env-file-watcher.js";
import type { WebVersionOf } from "./shape.js";
import type * as Web from "./env-file-watcher.js";

export type Shape = WebVersionOf<typeof Web, typeof Platform>;

/**
 * index.ts starts the watcher at start-up and stops it at shutdown. It watches nothing. A reload answers null, as it
 * does on a computer when the .env file is missing.
 */
export const startEnvWatcher: typeof Platform.startEnvWatcher = () => ({
  stop() {},
  reloadNow: () => null,
});
