// File names as the host system reads them (#10605): Node's basename and extname, which on Windows also split at `\`
// and read a leading `C:` as a drive. For a name from a request or a stored path that may hold `\`; a name known to
// use `/` only takes utils/posix-path.ts.
export { basename, extname } from "node:path";
