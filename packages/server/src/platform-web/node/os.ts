// node:os for the phone build (#11270).
// - tmpdir(), which the backup and profile archives build in, is the phone file layer's temporary folder
//   (../device-files.ts), inside the data folder, since the app's storage serves nothing else; the layer empties it when
//   it opens.
// - homedir() is "/", the top of the phone's own tree and its working folder (process.cwd()). Only a package's server
//   asks for it: several look for ~/.marinara-engine/android-secret, which only the Termux app's install writes. "/" is
//   a folder, as a home is, that holds no file and takes none: what a package looks for there is missing (ENOENT), as on
//   a computer, and a write there fails (EROFS) before it can leave a file the app would never show or back up.
import type * as NodeOs from "node:os";
import { temporaryFolder } from "../device-files.js";
import type { StandsInFor } from "../shape.js";
import type * as Web from "./os.js";

export type Shape = StandsInFor<typeof Web, typeof NodeOs>;

export function tmpdir(): string {
  return temporaryFolder();
}

export function homedir(): string {
  return "/";
}
