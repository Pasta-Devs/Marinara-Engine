import { timingSafeEqual } from "node:crypto";
import { sha256Base64Url } from "./sha256.js";
import { basename, extname, join, relative, resolve, sep, win32 } from "node:path";
import { CSRF_HEADER, CSRF_HEADER_VALUE } from "@marinara-engine/shared";

export { CSRF_HEADER, CSRF_HEADER_VALUE };
// The outbound fetch lives in platform/http-client.ts and image sniffing in image-sniffing.ts. Their names are
// exported here as well, for the server files and Marinara-Agents packages that import them from this path.
export {
  PUBLIC_HTTPS_ONLY,
  createDispatcher,
  decodePossiblyCompressedBody,
  isAllowedResponseContentType,
  normalizeLoopbackUrl,
  publicHttpsFetch,
  requestHeadersWithDefaultUserAgent,
  requestHeadersWithIdentityEncoding,
  safeFetch,
  validateOutboundUrl,
  type OutboundUrlPolicy,
  type OutboundUrlPolicyError,
  type SafeFetchOptions,
} from "../platform/http-client.js";
export {
  extensionFromImageMime,
  isAllowedImageBuffer,
  parseImageDataUrl,
  resolveValidatedImage,
} from "./image-sniffing.js";

export function parseBoolean(value: unknown): boolean {
  return typeof value === "string" ? /^(1|true|yes|on)$/i.test(value.trim()) : value === true;
}

export function assertInsideDir(rootDir: string, candidatePath: string): string {
  const pathApi = /^[A-Za-z]:[\\/]|^\\\\/.test(rootDir) || /^[A-Za-z]:[\\/]|^\\\\/.test(candidatePath) ? win32 : null;
  const root = pathApi ? pathApi.resolve(rootDir) : resolve(rootDir);
  const candidate = pathApi ? pathApi.resolve(candidatePath) : resolve(candidatePath);
  const relativePath = pathApi ? pathApi.relative(root, candidate) : relative(root, candidate);
  const separator = pathApi ? pathApi.sep : sep;
  const isAbsoluteRelativePath = pathApi ? pathApi.isAbsolute(relativePath) : false;
  if (
    relativePath === "" ||
    (relativePath !== ".." && !relativePath.startsWith(`..${separator}`) && !isAbsoluteRelativePath)
  ) {
    return candidate;
  }
  throw new Error("Path escapes the allowed directory");
}

/** `join(root, ...segments)`, or a throw when the result leaves `root`. */
export function resolveInside(root: string, ...segments: string[]): string {
  return assertInsideDir(root, join(root, ...segments));
}

/** A download/export file name without characters Windows, macOS or Linux reject. */
export function toSafeExportName(name: string, fallback: string): string {
  const sanitized = name
    .replace(/[<>:"/\\|?*\u0000-\u001f]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  return sanitized || fallback;
}

export function safeBasename(value: string, fallback = "file"): string {
  const name = basename(value)
    .replace(/[\u0000-\u001f<>:"|?*]/g, "")
    .trim();
  return name || fallback;
}

export function tokenForPath(pathValue: string): string {
  return sha256Base64Url(resolve(pathValue)).slice(0, 32);
}

export function safeCompareString(left: string, right: string): boolean {
  const a = Buffer.from(left);
  const b = Buffer.from(right);
  return a.length === b.length && timingSafeEqual(a, b);
}

export function sanitizePathFilename(filename: string, allowedExts?: Set<string>): string {
  const safe = safeBasename(filename);
  const ext = extname(safe).toLowerCase();
  if (allowedExts && !allowedExts.has(ext)) throw new Error(`Unsupported file type: ${ext}`);
  return safe;
}
