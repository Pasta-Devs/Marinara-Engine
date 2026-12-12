// ──────────────────────────────────────────────
// App error codes: failures the client knows how to explain
// ──────────────────────────────────────────────
// The server's error handler sends `{ error, code, params }` for these. `error` stays plain English for
// logs and older clients; the client turns `code` + `params` into a localized sentence (#10587).
import type { RequestTimeoutKey } from "../constants/request-timeouts.js";
import { REQUEST_TIMEOUTS } from "../constants/request-timeouts.js";

/** What was being generated when the time limit ran out; picks the sentence the user reads. */
export const GENERATION_TIMEOUT_TASKS = ["text", "imagePrompt", "image", "sprite", "video"] as const;
export type GenerationTimeoutTask = (typeof GENERATION_TIMEOUT_TASKS)[number];

export interface AppErrorParamsByCode {
  generation_timeout: {
    /** The limit that ran out, in whole seconds. */
    seconds: number;
    task: GenerationTimeoutTask;
    /** The Settings → Request timeouts row that raises this limit, when there is one. */
    setting?: RequestTimeoutKey;
  };
}

export type AppErrorCode = keyof AppErrorParamsByCode;

export type AppErrorInfo = {
  [C in AppErrorCode]: { code: C; params: AppErrorParamsByCode[C] };
}[AppErrorCode];

function isRecord(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === "object" && !Array.isArray(value);
}

/**
 * Read `{ code, params }` from an error response body. Returns null for anything this build doesn't know,
 * so a newer server's code falls back to the caller's own text instead of a half-filled sentence.
 */
export function readAppError(body: unknown): AppErrorInfo | null {
  if (!isRecord(body) || !isRecord(body.params)) return null;
  const params = body.params;
  if (body.code === "generation_timeout") {
    const { seconds, task, setting } = params;
    if (typeof seconds !== "number" || !Number.isFinite(seconds) || seconds <= 0) return null;
    if (typeof task !== "string" || !(GENERATION_TIMEOUT_TASKS as readonly string[]).includes(task)) return null;
    const validSetting = typeof setting === "string" && Object.hasOwn(REQUEST_TIMEOUTS, setting);
    return {
      code: "generation_timeout",
      params: {
        seconds: Math.round(seconds),
        task: task as GenerationTimeoutTask,
        ...(validSetting ? { setting: setting as RequestTimeoutKey } : {}),
      },
    };
  }
  return null;
}
