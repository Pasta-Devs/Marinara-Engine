// A gzip-compressed text file read whole (#10605): the Japanese voice reader's word list, ja-words.txt.gz.
import { readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";

/** The file at `path`, unzipped and read as UTF-8. Throws when it is missing or not gzip. */
export function readGzipTextFileSync(path: string): string {
  return gunzipSync(readFileSync(path)).toString("utf-8");
}
