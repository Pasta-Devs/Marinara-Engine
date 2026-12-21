// platform/env-file-watcher.ts for the phone build (#11270). The app has no .env file to watch.
import type * as Platform from "../platform/env-file-watcher.js";
import type { WebVersionOf } from "./shape.js";
import type * as Web from "./env-file-watcher.js";

export type Shape = WebVersionOf<typeof Web, typeof Platform>;

/**
 * index.ts starts the watcher at start-up and stops it at shutdown. It watches nothing. A reload finds nothing to change,
 * as it does on a computer with no .env file (null would mean the reload failed).
 */
export const startEnvWatcher: typeof Platform.startEnvWatcher = () => ({
  stop() {},
  reloadNow: () => ({ added: [], updated: [], removed: [], unchanged: [] }),
});
