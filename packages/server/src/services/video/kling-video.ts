// Clips from Kling's own API (https://kling.ai/document-api), with the player's own API key.
import {
  DEFAULT_KLING_VIDEO_BASE_URL,
  DEFAULT_KLING_VIDEO_DEFAULTS,
  DEFAULT_KLING_VIDEO_MODEL,
  getKlingVideoModelLimits,
  recordOrEmpty as asRecord,
  resolveKlingVideoModelDefaults,
  type VideoGenerationRequest,
  type VideoGenerationResult,
  type VideoReferenceImage,
} from "@marinara-engine/shared";
import { isDebugAgentsEnabled, readPositiveIntervalEnv } from "../../config/runtime-config.js";
import { debugJson, logDebugOverride, logger } from "../../lib/logger.js";
import { trimmedStringOrNull as readString } from "../../utils/large-json.js";
import { publicHttpsFetch } from "../../utils/security.js";
import { getSharp } from "../../utils/sharp.js";
import {
  delayWithSignal,
  downloadHostedVideo,
  formatProviderError,
  HostedVideoDownloadError,
  hostedVideoJsonHeaders,
  joinHostedVideoUrl,
  MAX_VIDEO_API_RESPONSE_BYTES,
  stripDataUrl,
} from "./hosted-video-request.js";
import { characterPictureNote, limitSceneVideoPromptForProvider, withPictureNote } from "./prompt-context.js";

const KLING_POLL_INTERVAL_MS = readPositiveIntervalEnv("KLING_VIDEO_POLL_INTERVAL_MS", 10_000);
/** How many times Marinara asks about a clip, or for it, before a failure that could pass by itself counts. */
const KLING_ATTEMPTS = 6;
const DAY_MS = 24 * 60 * 60 * 1000;
/** Kling takes only pictures of at least this many pixels a side, and at most this much longer than they are wide. */
const SHORTEST_PICTURE_SIDE = 300;
const LONGEST_PICTURE_SHAPE = 2.5;

/** What Kling's error numbers mean for the player, as first number, last number and sentence. */
const KLING_ERROR_MEANINGS: Array<[number, number, string]> = [
  [1000, 1004, "Kling did not accept this API key."],
  [1100, 1100, "There is a problem with this Kling account."],
  [1101, 1101, "This Kling account has an unpaid bill."],
  [1102, 1102, "The units on this Kling account are used up or expired."],
  [1103, 1103, "This Kling account has no access to this model."],
  [1200, 1202, "Kling could not use this request."],
  [1203, 1203, "Kling does not know this model."],
  [1300, 1301, "Kling's content rules blocked this clip."],
  [1302, 1302, "Kling got too many requests from this account at once."],
  [1303, 1303, "Kling is already making as many clips as this account allows."],
  [1304, 1305, "This API key does not accept requests from this IP address."],
  [5000, 5999, "Something went wrong on Kling's side."],
];

export class KlingApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly code: number | null,
  ) {
    super(message);
    this.name = "KlingApiError";
  }
}

function klingUrl(baseUrl: string, path: string): string {
  return joinHostedVideoUrl(
    baseUrl,
    DEFAULT_KLING_VIDEO_BASE_URL,
    /\/(?:(?:text|image)-to-video|omni-video|tasks|account)(?:\/.*)?$/i,
    path,
  );
}

function klingError(status: number, code: number | null, body: string): KlingApiError {
  const known = KLING_ERROR_MEANINGS.find(([first, last]) => code !== null && code >= first && code <= last);
  const meaning = known?.[2] ?? `Kling returned an error (${status}).`;
  return new KlingApiError(
    `${meaning} Kling says: ${formatProviderError(body)}${code === null ? "" : ` (${code})`}`,
    status,
    code,
  );
}

/** Whether a failure can pass by itself: too many requests at once, trouble on Kling's side or a lost connection. */
function passesByItself(err: unknown): boolean {
  if (err instanceof KlingApiError || err instanceof HostedVideoDownloadError) {
    const code = err instanceof KlingApiError ? (err.code ?? 0) : 0;
    return err.status === 429 || err.status >= 500 || code === 1302 || code === 1303 || code >= 5000;
  }
  return err instanceof TypeError || (err instanceof Error && typeof (err as { code?: unknown }).code === "string");
}

/** Runs `ask` again while its failure can pass by itself. Only for a clip that is paid for, and calls that cost nothing. */
async function throughOutage<T>(ask: () => Promise<T>, signal: AbortSignal | undefined): Promise<T> {
  for (let attempt = 1; ; attempt += 1) {
    try {
      return await ask();
    } catch (err) {
      if (signal?.aborted || attempt === KLING_ATTEMPTS || !passesByItself(err)) throw err;
      logger.debug(err, "[video-gen/kling] trying again after attempt %d", attempt);
      await delayWithSignal(KLING_POLL_INTERVAL_MS, signal);
    }
  }
}

/** Sends one request to Kling and returns its `data`. Kling reports a problem by HTTP status, by `code`, or by both. */
async function klingRequest(
  url: string,
  apiKey: string,
  init: { method: "GET" | "POST"; body?: string },
  signal: AbortSignal | undefined,
): Promise<unknown> {
  const key = apiKey.trim();
  if (!key) throw new Error("Kling video generation requires a Kling API key");
  const res = await publicHttpsFetch(
    url,
    { ...init, headers: hostedVideoJsonHeaders("Authorization", key), signal },
    MAX_VIDEO_API_RESPONSE_BYTES,
  );
  const text = await res.text();
  let json: Record<string, unknown> | null = null;
  try {
    json = asRecord(JSON.parse(text));
  } catch {
    /* reported below */
  }
  const code = typeof json?.code === "number" ? json.code : null;
  // Before the text is cut short, so no part of the key is left at the cut.
  const shown = text.replaceAll(key, "[redacted]");
  if (!res.ok || code) throw klingError(res.status, code, shown);
  if (!json) throw new Error(`Kling returned a non-JSON response: ${shown.slice(0, 300)}`);
  return json.data;
}

/** Asks for the account's unit packs, which costs nothing, so a wrong key shows up without paying for a clip. */
export async function checkKlingKey(baseUrl: string, apiKey: string, signal?: AbortSignal): Promise<void> {
  const url = new URL(klingUrl(baseUrl, "account/costs"));
  const now = Date.now();
  url.searchParams.set("start_time", String(now - DAY_MS));
  url.searchParams.set("end_time", String(now));
  await klingRequest(url.toString(), apiKey, { method: "GET" }, signal);
}

/** A picture too narrow or too small for Kling's models, such as a cut-out of someone standing, set on a white card. */
export async function fitKlingPicture<T extends VideoReferenceImage>(image: T): Promise<T> {
  const sharpFn = await getSharp();
  if (!sharpFn) return image;
  try {
    const source = Buffer.from(stripDataUrl(image.base64), "base64");
    const { width, height } = (await sharpFn(source).metadata()).autoOrient;
    const cardWidth = Math.max(SHORTEST_PICTURE_SIDE, width, Math.ceil(height / LONGEST_PICTURE_SHAPE));
    const cardHeight = Math.max(SHORTEST_PICTURE_SIDE, height, Math.ceil(width / LONGEST_PICTURE_SHAPE));
    if (cardWidth === width && cardHeight === height) return image;
    const card = await sharpFn(source)
      .autoOrient()
      .flatten({ background: "#ffffff" })
      .resize(cardWidth, cardHeight, { fit: "contain", background: "#ffffff" })
      .png()
      .toBuffer();
    return { ...image, base64: card.toString("base64"), mimeType: "image/png" };
  } catch (err) {
    logger.warn(err, "[video-gen/kling] Could not fit a character picture to Kling's shapes, sending it as it is");
    return image;
  }
}

export async function generateKlingVideo(
  baseUrl: string,
  apiKey: string,
  request: VideoGenerationRequest,
): Promise<VideoGenerationResult> {
  const model = request.model?.trim() || DEFAULT_KLING_VIDEO_MODEL;
  const limits = getKlingVideoModelLimits(model);
  const people = request.characterImages ?? [];
  // None of the at most nine IDs is part of another one's, which Kling asks for.
  const personId = (index: number) => `person_${index + 1}`;
  const prompt = withPictureNote(
    limitSceneVideoPromptForProvider(request.prompt, limits?.promptMaxLength ?? null),
    characterPictureNote(people, (index) => `@${personId(index)}`),
  );
  const { durationSeconds, aspectRatio, resolution } = resolveKlingVideoModelDefaults(model, {
    durationSeconds: Math.max(1, Math.trunc(request.durationSeconds)),
    aspectRatio: request.aspectRatio,
    resolution: request.resolution ?? DEFAULT_KLING_VIDEO_DEFAULTS.resolution,
  });
  const firstFrame = request.referenceImage;
  const lastFrame = request.lastFrameImage;

  const settings = { duration: durationSeconds, resolution };
  const options = { watermark_info: { enabled: false } };
  // With a picture, the clip keeps that picture's shape and Kling takes no aspect ratio.
  const buildBody = (picture: (image: { base64: string }) => string) =>
    firstFrame
      ? {
          contents: [
            { type: "prompt", text: prompt },
            { type: "first_frame", url: picture(firstFrame) },
            ...people.map((image, index) => ({ type: "refer_image", url: picture(image), id: personId(index) })),
            ...(lastFrame ? [{ type: "last_frame", url: picture(lastFrame) }] : []),
          ],
          settings,
          options,
        }
      : { prompt, settings: { ...settings, aspect_ratio: aspectRatio }, options };
  const kind = people.length > 0 ? "omni-video" : firstFrame ? "image-to-video" : "text-to-video";
  const startUrl = klingUrl(baseUrl, `${kind}/${encodeURIComponent(model)}`);
  logDebugOverride(
    request.debugMode === true || isDebugAgentsEnabled(),
    "[video-gen/kling] final request to %s:\n%s",
    startUrl,
    debugJson(buildBody(() => "[redacted reference image]")),
  );

  const started = asRecord(
    await klingRequest(
      startUrl,
      apiKey,
      { method: "POST", body: JSON.stringify(buildBody((image) => stripDataUrl(image.base64))) },
      request.signal,
    ),
  );
  const taskId = readString(started.id);
  if (!taskId) throw new Error("Kling did not return a task id");

  const pollUrl = `${klingUrl(baseUrl, "tasks")}?task_ids=${encodeURIComponent(taskId)}`;
  while (true) {
    await delayWithSignal(KLING_POLL_INTERVAL_MS, request.signal);
    const data = await throughOutage(
      () => klingRequest(pollUrl, apiKey, { method: "GET" }, request.signal),
      request.signal,
    );
    const task = (Array.isArray(data) ? data : [data]).map(asRecord).find((entry) => entry.id === taskId) ?? {};
    if (task.status === "succeeded") {
      const outputs = (Array.isArray(task.outputs) ? task.outputs : []).map(asRecord);
      const url = readString(outputs.find((output) => output.type === "video")?.url);
      if (!url) throw new Error("Kling finished the clip without a video address");
      return throughOutage(() => downloadHostedVideo(url, "Kling", request.signal), request.signal);
    }
    if (task.status === "failed") {
      throw new Error(`Kling could not make this clip: ${readString(task.message) ?? "no reason given"}`);
    }
    if (task.status !== "submitted" && task.status !== "processing") {
      logger.debug("[video-gen/kling] continuing after unknown status: %s", task.status);
    }
  }
}
