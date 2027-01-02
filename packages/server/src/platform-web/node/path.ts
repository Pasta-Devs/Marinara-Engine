// node:path for the phone build (#11270): POSIX paths, with "/" the only separator and "/" the working folder, as
// process.cwd() reports there. utils/posix-path.ts already gives node:path's answers for most calls; this adds the rest
// the code makes. No path on a phone is a Windows path, so win32 refuses every use: the checks that turn to it for a
// path that looks like one (utils/security.ts, utils/app-folder.ts) then refuse that path, as they do when it escapes.
// Ported code: Node.js (see scripts/ported-sources.json)
import type * as NodePath from "node:path";
import { basename as lastPart, dirname, extname, join, normalize } from "../../utils/posix-path.js";
import type { StandsInFor } from "../shape.js";
import { process } from "./globals.js";
import type * as Web from "./path.js";

export type Shape = StandsInFor<typeof Web, typeof NodePath>;

export { dirname, extname, join, normalize };
export const sep: typeof NodePath.sep = "/";
export const delimiter: typeof NodePath.delimiter = ":";

export function isAbsolute(path: string): boolean {
  return path.startsWith("/");
}

/**
 * The last part, without `suffix` when it ends with it. With a suffix this is Node's own walk from the end, whose
 * answers for a path of slashes or a suffix as long as the part ("/" for basename("/", "a")) no shorter rule gives.
 */
export function basename(path: string, suffix?: string): string {
  if (!suffix || suffix.length > path.length) return lastPart(path);
  if (suffix === path) return "";
  let start = 0;
  let end = -1;
  let partEnd = -1;
  let suffixAt = suffix.length - 1;
  for (let index = path.length - 1; index >= 0; index -= 1) {
    if (path[index] === "/") {
      if (partEnd !== -1) {
        start = index + 1;
        break;
      }
      continue;
    }
    if (partEnd === -1) partEnd = index + 1;
    if (suffixAt < 0) continue;
    if (path[index] === suffix[suffixAt]) {
      suffixAt -= 1;
      if (suffixAt === -1) end = index;
    } else {
      suffixAt = -1;
      end = partEnd;
    }
  }
  if (start === end) end = partEnd;
  else if (end === -1) end = path.length;
  return path.slice(start, end);
}

/** An absolute path: the parts from the right until one starts with "/", after the working folder, normalized. */
export function resolve(...paths: string[]): string {
  let resolved = "";
  for (let index = paths.length - 1; index >= 0 && !resolved.startsWith("/"); index -= 1) {
    if (paths[index]) resolved = resolved ? `${paths[index]}/${resolved}` : paths[index]!;
  }
  const absolute = normalize(resolved.startsWith("/") ? resolved : `${process.cwd()}/${resolved}`);
  return absolute.length > 1 && absolute.endsWith("/") ? absolute.slice(0, -1) : absolute;
}

/** The way from `from` to `to`, both resolved first. */
export function relative(from: string, to: string): string {
  const parts = (path: string) => resolve(path).split("/").filter(Boolean);
  const fromParts = parts(from);
  const toParts = parts(to);
  let shared = 0;
  while (shared < fromParts.length && shared < toParts.length && fromParts[shared] === toParts[shared]) shared += 1;
  return [...fromParts.slice(shared).map(() => ".."), ...toParts.slice(shared)].join("/");
}

/** Node's own walk from the end, whose answer for "/.." (name ".", ext ".") extname() does not give. */
export function parse(path: string): NodePath.ParsedPath {
  const parsed = { root: "", dir: "", base: "", ext: "", name: "" };
  if (path === "") return parsed;
  const absolute = path.startsWith("/");
  if (absolute) parsed.root = "/";
  let partStart = 0;
  let end = -1;
  let dot = -1;
  // 0: no dot seen yet or only the last one; 1: more dots before it; -1: another character before it.
  let beforeDot = 0;
  for (let index = path.length - 1; index >= (absolute ? 1 : 0); index -= 1) {
    if (path[index] === "/") {
      if (end !== -1) {
        partStart = index + 1;
        break;
      }
      continue;
    }
    if (end === -1) end = index + 1;
    if (path[index] === ".") {
      if (dot === -1) dot = index;
      else if (beforeDot !== 1) beforeDot = 1;
    } else if (dot !== -1) {
      beforeDot = -1;
    }
  }
  if (end !== -1) {
    const start = partStart === 0 && absolute ? 1 : partStart;
    parsed.base = path.slice(start, end);
    const wholeName = dot === -1 || beforeDot === 0 || (beforeDot === 1 && dot === end - 1 && dot === partStart + 1);
    parsed.name = wholeName ? parsed.base : path.slice(start, dot);
    parsed.ext = wholeName ? "" : path.slice(dot, end);
  }
  if (partStart > 0) parsed.dir = path.slice(0, partStart - 1);
  else if (absolute) parsed.dir = "/";
  return parsed;
}

/** Every path on the phone is a POSIX one, so posix is this module's own functions. */
export const posix = {
  sep,
  delimiter,
  basename,
  dirname,
  extname,
  isAbsolute,
  join,
  normalize,
  parse,
  relative,
  resolve,
} as unknown as typeof NodePath.posix;

export const win32: typeof NodePath.win32 = new Proxy({} as typeof NodePath.win32, {
  get(_target, name) {
    throw new Error(
      `node:path win32.${String(name)} is not available in the phone build: no path there is a Windows path`,
    );
  },
});
