// node:os for the phone build (#11270): tmpdir() only, which the backup and profile archives build in. It is the phone
// file layer's temporary folder (../device-files.ts), inside the data folder, since the app's storage serves nothing
// else; the layer empties it when it opens.
import type * as NodeOs from "node:os";
import { temporaryFolder } from "../device-files.js";
import type { StandsInFor } from "../shape.js";
import type * as Web from "./os.js";

export type Shape = StandsInFor<typeof Web, typeof NodeOs>;

export function tmpdir(): string {
  return temporaryFolder();
}
