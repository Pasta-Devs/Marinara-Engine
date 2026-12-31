// What the hosted video services share: their addresses, headers, error texts, waiting and clip downloads.
import { getVideoGenMaxResponseBytes } from "../../config/runtime-config.js";
import { publicHttpsFetch } from "../../utils/security.js";

import type { VideoGenerationResult } from "@marinara-engine/shared";

export const MAX_VIDEO_RESPONSE_BYTES = getVideoGenMaxResponseBytes();
/** A hosted or local video API's job and status replies. */
export const MAX_VIDEO_API_RESPONSE_BYTES = 2 * 1024 * 1024;

/** Joins `path` to a hosted video API's base URL, first dropping an `endpoint` path pasted with it. */
export function joinHostedVideoUrl(baseUrl: string, fallback: string, endpoint: RegExp, path: string): string {
  const raw = (baseUrl || fallback).trim().replace(/\/+$/, "") || fallback;
  try {
    const url = new URL(raw);
    const root = url.pathname.replace(/\/+$/, "").replace(endpoint, "");
    url.pathname = `${root}/${path.replace(/^\/+/, "")}`;
    url.search = "";
    url.hash = "";
    return url.toString();
  } catch {
    return `${fallback}/${path.replace(/^\/+/, "")}`;
  }
}

/** JSON request headers for a hosted video API, with the key in the header that API reads. */
export function hostedVideoJsonHeaders(
  keyHeader: "Authorization" | "x-api-key" | "x-goog-api-key",
  apiKey: string,
): Record<string, string> {
  return {
    "Content-Type": "application/json",
    Accept: "application/json",
    [keyHeader]: keyHeader === "Authorization" ? `Bearer ${apiKey}` : apiKey,
  };
}

/** A finished clip that its address did not hand over, with the HTTP status of the answer. */
export class HostedVideoDownloadError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
    this.name = "HostedVideoDownloadError";
  }
}

/** Downloads a finished clip from a hosted provider. `auth` holds the key headers, when the address may receive them. */
export async function downloadHostedVideo(
  url: string | URL,
  provider: string,
  signal: AbortSignal | undefined,
  auth: Record<string, string> = {},
): Promise<VideoGenerationResult> {
  const res = await publicHttpsFetch(
    url,
    { method: "GET", headers: { Accept: "video/mp4,video/*;q=0.9,*/*;q=0.1", ...auth }, signal },
    MAX_VIDEO_RESPONSE_BYTES,
  );
  if (!res.ok) {
    const text = await res.text().catch(() => "");
    throw new HostedVideoDownloadError(
      `Failed to download ${provider} video (${res.status}): ${formatProviderError(text)}`,
      res.status,
    );
  }
  return mp4Result(Buffer.from(await res.arrayBuffer()), `${provider} returned a non-MP4 video payload`);
}

export function isMp4Buffer(buffer: Buffer): boolean {
  return buffer.length >= 12 && buffer.subarray(4, 8).toString("ascii") === "ftyp";
}

export function mp4Result(buffer: Buffer, nonMp4Message: string): VideoGenerationResult {
  if (!isMp4Buffer(buffer)) throw new Error(nonMp4Message);
  return { base64: buffer.toString("base64"), mimeType: "video/mp4", ext: "mp4" };
}

export function stripDataUrl(value: string): string {
  const comma = value.indexOf(",");
  return value.startsWith("data:") && comma >= 0 ? value.slice(comma + 1) : value;
}

export function delayWithSignal(ms: number, signal: AbortSignal | undefined): Promise<void> {
  if (signal?.aborted) return Promise.reject(signal.reason ?? new Error("Video generation aborted"));
  return new Promise((resolve, reject) => {
    let timeout: ReturnType<typeof setTimeout>;
    const onAbort = () => {
      clearTimeout(timeout);
      signal?.removeEventListener("abort", onAbort);
      reject(signal?.reason ?? new Error("Video generation aborted"));
    };
    timeout = setTimeout(() => {
      signal?.removeEventListener("abort", onAbort);
      resolve();
    }, ms);
    signal?.addEventListener("abort", onAbort, { once: true });
  });
}

export function formatProviderError(text: string): string {
  const trimmed = text.trim();
  if (!trimmed) return "No response body";
  try {
    const json = JSON.parse(trimmed) as { error?: { message?: unknown } | string; message?: unknown };
    const nested = json.error;
    if (nested && typeof nested === "object" && typeof nested.message === "string") return nested.message.slice(0, 500);
    if (typeof nested === "string") return nested.slice(0, 500);
    if (typeof json.message === "string") return json.message.slice(0, 500);
  } catch {
    /* use raw text */
  }
  return trimmed
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .slice(0, 500);
}
