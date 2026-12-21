// platform/open-folder-in-file-manager.ts for the phone build (#11270). The app cannot open a folder in another app.
import type * as Platform from "../platform/open-folder-in-file-manager.js";
import { refuse } from "./not-available.js";
import type { WebVersionOf } from "./shape.js";
import type * as Web from "./open-folder-in-file-manager.js";

export type Shape = WebVersionOf<typeof Web, typeof Platform>;

export const openFolderInFileManager: typeof Platform.openFolderInFileManager = async () =>
  refuse("Opening a folder in the file manager");
