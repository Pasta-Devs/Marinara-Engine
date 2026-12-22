// platform/taskbar-shortcut-migration.ts for the phone build (#11270). Only Windows has the shortcuts it moves.
import type * as Platform from "../platform/taskbar-shortcut-migration.js";
import type { WebVersionOf } from "./shape.js";
import type * as Web from "./taskbar-shortcut-migration.js";

export type Shape = WebVersionOf<typeof Web, typeof Platform>;

/** index.ts runs it once a second after start-up in a source checkout. Off Windows it returns at once, as here. */
export const migrateTaskbarShortcuts: typeof Platform.migrateTaskbarShortcuts = async () => {};
