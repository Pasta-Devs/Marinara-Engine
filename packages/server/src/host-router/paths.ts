// Route paths as Fastify's router (find-my-way) reads them: fixed segments, `:name` segments and a trailing `*`.
// A fixed segment wins over a `:name`, which wins over `*`, deciding at the first segment where two routes differ.
import { unsupported } from "./errors.js";

type Segment = { kind: "static"; value: string } | { kind: "param"; name: string } | { kind: "wildcard" };

export type RouteEntry<T> = { method: string; path: string; segments: Segment[]; rank: number[]; value: T };

/** find-my-way's default: a longer `:name` value answers 414 when no other route matches. */
export const MAX_PARAM_LENGTH = 100;

export function compilePath(path: string): { segments: Segment[]; rank: number[] } {
  const parts = path.split("/");
  const segments = parts.map((part, index): Segment => {
    if (part === "*" && index === parts.length - 1) return { kind: "wildcard" };
    if (part.startsWith(":") && /^:[A-Za-z_$][\w$]*$/u.test(part)) return { kind: "param", name: part.slice(1) };
    if (/[:*(]/u.test(part))
      unsupported(`The route path "${path}"`, "only fixed segments, :name segments and a final * are");
    return { kind: "static", value: part };
  });
  return { segments, rank: segments.map((segment) => ({ static: 2, param: 1, wildcard: 0 })[segment.kind]) };
}

/** Two paths that would collide in find-my-way: the same segments with any parameter names. */
export function pathShape(segments: Segment[]): string {
  return segments
    .map((segment) => (segment.kind === "static" ? segment.value : segment.kind === "param" ? ":" : "*"))
    .join("/");
}

function outranks(a: number[], b: number[]): boolean {
  for (let index = 0; index < Math.min(a.length, b.length); index += 1) {
    if (a[index] !== b[index]) return a[index]! > b[index]!;
  }
  return a.length > b.length;
}

function decodeParam(value: string): string {
  if (!value.includes("%")) return value;
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

export type Match<T> = { entry: RouteEntry<T>; params: Record<string, string> } | { tooLong: true } | null;

/**
 * The route for `method` and a request path, decoded as find-my-way decodes it: everything but the reserved
 * characters (so "/api/%63hats" is "/api/chats"), with each parameter decoded in full afterwards.
 */
export function matchRoute<T>(entries: Iterable<RouteEntry<T>>, method: string, decodedPath: string): Match<T> {
  const parts = decodedPath.split("/");
  let best: { entry: RouteEntry<T>; values: string[] } | null = null;
  let tooLong = false;
  for (const entry of entries) {
    if (entry.method !== method) continue;
    const values: string[] = [];
    let matched = true;
    for (let index = 0; index < entry.segments.length && matched; index += 1) {
      const segment = entry.segments[index]!;
      if (segment.kind === "wildcard") {
        // "/file/*" takes "/file/" and anything below it, never "/file".
        if (index >= parts.length) matched = false;
        else values.push(parts.slice(index).join("/"));
        break;
      }
      const part = parts[index];
      if (part === undefined) matched = false;
      else if (segment.kind === "static") matched = part === segment.value;
      else if (decodeParam(part).length > MAX_PARAM_LENGTH) {
        tooLong = true;
        matched = false;
      } else values.push(part);
    }
    const last = entry.segments.at(-1);
    if (matched && last?.kind !== "wildcard" && parts.length !== entry.segments.length) matched = false;
    if (matched && (!best || outranks(entry.rank, best.entry.rank))) best = { entry, values };
  }
  if (!best) return tooLong ? { tooLong: true } : null;
  const params: Record<string, string> = {};
  let next = 0;
  for (const segment of best.entry.segments) {
    if (segment.kind === "param") params[segment.name] = decodeParam(best.values[next++]!);
    else if (segment.kind === "wildcard") params["*"] = decodeParam(best.values[next++]!);
  }
  return { entry: best.entry, params };
}

/** The path find-my-way matches: decodeURI keeps reserved characters such as %2F encoded, and %25 stays %25. */
export function decodePath(path: string): string | null {
  if (!path.includes("%")) return path;
  try {
    return decodeURI(path.replace(/%25/gu, "%2525"));
  } catch {
    return null;
  }
}
