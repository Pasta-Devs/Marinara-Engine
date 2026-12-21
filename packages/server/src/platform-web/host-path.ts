// platform/host-path.ts for the phone build (#11270): a phone's paths are POSIX, so its names come from the node:path
// and node:url stand-ins.
import type * as Platform from "../platform/host-path.js";
import type * as Web from "./host-path.js";
import type { WebVersionOf } from "./shape.js";

export type Shape = WebVersionOf<typeof Web, typeof Platform>;

export {
  basename,
  delimiter,
  dirname,
  extname,
  isAbsolute,
  join,
  parse,
  relative,
  resolve,
  sep,
  win32,
} from "./node/path.js";
export { fileURLToPath } from "./node/url.js";
