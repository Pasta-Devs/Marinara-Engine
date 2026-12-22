// node:url for the phone build (#11270): file URLs with POSIX paths, which are the only paths a phone has.
import type * as NodeUrl from "node:url";
import type { StandsInFor } from "../shape.js";
import { process } from "./globals.js";
import { resolve } from "./path.js";
import type * as Web from "./url.js";

export type Shape = StandsInFor<typeof Web, typeof NodeUrl>;

const failure = (code: string, message: string) => Object.assign(new TypeError(message), { code });
const noWindowsPaths = (name: string) =>
  new Error(`node:url ${name} with windows: true is not available in the phone build`);

export function fileURLToPath(url: string | URL, options?: NodeUrl.FileUrlToPathOptions): string {
  if (options?.windows) throw noWindowsPaths("fileURLToPath");
  const parsed = typeof url === "string" ? new URL(url) : url;
  if (parsed.protocol !== "file:") throw failure("ERR_INVALID_URL_SCHEME", "The URL must be of scheme file");
  if (parsed.hostname !== "") {
    throw failure("ERR_INVALID_FILE_URL_HOST", `File URL host must be "localhost" or empty on ${process.platform}`);
  }
  if (/%2f/iu.test(parsed.pathname)) {
    throw failure("ERR_INVALID_FILE_URL_PATH", "File URL path must not include encoded / characters");
  }
  return decodeURIComponent(parsed.pathname);
}

export function pathToFileURL(path: string, options?: NodeUrl.PathToFileUrlOptions): URL {
  if (options?.windows) throw noWindowsPaths("pathToFileURL");
  // resolve() drops a trailing "/", which names a folder, so it comes back. The URL parser encodes the rest, but it
  // keeps "%", reads "\" as a separator and drops line breaks and tabs, so those are encoded first, as Node does.
  const resolved = resolve(path) + (path.endsWith("/") && resolve(path) !== "/" ? "/" : "");
  const url = new URL("file://");
  url.pathname = resolved
    .replace(/%/gu, "%25")
    .replace(/\\/gu, "%5C")
    .replace(/\n/gu, "%0A")
    .replace(/\r/gu, "%0D")
    .replace(/\t/gu, "%09");
  return url;
}
