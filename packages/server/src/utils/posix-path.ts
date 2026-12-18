// node:path's posix functions without Node (#10605), for file names, store paths with "/" and archive entry names.
// Each returns what path.posix returns for the same string; scripts/regressions/server/shared-route-helpers.regression.ts
// compares them over every short string. "/" is the only separator. On Windows node:path also splits at "\" and reads
// a leading "C:" as a drive, so a Windows path, or a name a request sent, keeps node:path.

/** The last part, trailing "/" left out: "a/b.png/" gives "b.png", "/" gives "". */
export function basename(path: string): string {
  let end = path.length;
  while (end > 0 && path[end - 1] === "/") end -= 1;
  return path.slice(path.lastIndexOf("/", end - 1) + 1, end);
}

/** The last part's extension from its last ".", or "" when it has none: ".png" and ".." have none. */
export function extname(path: string): string {
  const name = basename(path);
  const dot = name.lastIndexOf(".");
  return dot <= 0 || name === ".." ? "" : name.slice(dot);
}

/** The path without its last part, Node's quirks included: "a//b" gives "a/", "//a" gives "//". */
export function dirname(path: string): string {
  if (path === "") return ".";
  const rooted = path[0] === "/";
  let end = -1;
  let inName = false;
  for (let index = path.length - 1; index >= 1; index -= 1) {
    if (path[index] !== "/") inName = true;
    else if (inName) {
      end = index;
      break;
    }
  }
  if (end === -1) return rooted ? "/" : ".";
  return rooted && end === 1 ? "//" : path.slice(0, end);
}

/** "." and ".." parts resolved and repeated "/" made one; a ".." above the start is kept unless the path is rooted. */
export function normalize(path: string): string {
  if (path === "") return ".";
  const rooted = path[0] === "/";
  const parts: string[] = [];
  for (const part of path.split("/")) {
    if (part === "" || part === ".") continue;
    if (part !== "..") parts.push(part);
    else if (parts.length > 0 && parts[parts.length - 1] !== "..") parts.pop();
    else if (!rooted) parts.push("..");
  }
  const trailing = path.endsWith("/") ? "/" : "";
  if (parts.length === 0) return rooted ? "/" : trailing ? "./" : ".";
  return `${rooted ? "/" : ""}${parts.join("/")}${trailing}`;
}

/** The parts joined with "/" and normalized; empty parts are skipped, and nothing at all gives ".". */
export function join(...parts: string[]): string {
  return normalize(parts.filter((part) => part !== "").join("/"));
}
