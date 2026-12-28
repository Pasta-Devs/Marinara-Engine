// What the phone apps' "Report a problem" form sends, and how (components/modals/ReportProblemModal.tsx). A report goes
// straight from the page to the receiver, which posts it to the team's channel. It holds the fields below and nothing
// else: no chat, name, key, address or anything that tells one person or phone from another.
//
// Both apps let their pages do that: connect-src allows https: with the Engine on the phone and elsewhere (the server's
// security-headers.ts), the iPhone's own fetch (mobile/core/ios-interface.js) leaves other origins alone, and Android's
// web view refuses loopback addresses only. The browser names the page's origin to the receiver, which is the address of
// an Engine that is not on the phone, and the form says so.
import { APP_VERSION, PROVIDERS, type APIProvider } from "@marinara-engine/shared";
import { requestTimeoutSignal } from "./api-client";
import { RUNS_ON_PHONE } from "./build-flags";
import { isInPhoneApp } from "./phone-app";

/** Where the receiver is: an https address without a slash at its end. While it is empty, no entry shows. */
const REPORT_RECEIVER: string = "https://report-receiver.marinara-engine.workers.dev";
/** The receiver deletes a report from the channel after this many days, and the form says so. Keep the two the same. */
export const REPORT_KEPT_DAYS = 90;
/** The receiver answers once Discord has the report, which can take it 15 seconds. */
const REPORT_TIMEOUT_MS = 30_000;

export type ReportKind = "bug" | "ai-reply" | "other";
/** Version 1 of the format, as the receiver takes it: it refuses a report with any other field, whole. */
export interface ProblemReport {
  v: 1;
  kind: ReportKind;
  text: string;
  /** This and the next two go only with the kind "ai-reply". */
  reply?: string;
  service?: string;
  model?: string;
  app: string;
  system: string;
}
/** The most characters of each field, counted as Unicode code points. */
export const REPORT_LIMITS = { text: 1500, reply: 3000, service: 60, model: 120, app: 40, system: 60 } as const;

/** In the phone apps alone, whether the Engine is on this phone or elsewhere, once the receiver has an address. */
export function canReportProblem(): boolean {
  return REPORT_RECEIVER !== "" && (RUNS_ON_PHONE || isInPhoneApp());
}

export function characterCount(text: string): number {
  return [...text].length;
}

function cut(text: string, most: number): string {
  return [...text].slice(0, most).join("");
}

/**
 * The app's version and the phone's system. An iPhone's web view names an old iOS in its User-Agent, whatever the phone
 * has, and an iPad's says it is a Mac, so there it is "iOS" alone and the person can add the version.
 */
export function reportedDevice(): Pick<ProblemReport, "app" | "system"> {
  const agent = navigator.userAgent;
  // "Android 10; K" is what a web view says that keeps its real version to itself.
  const android = /Android 10; K\b/u.test(agent) ? null : /Android (\d+(?:\.\d+)*)/u.exec(agent);
  const system = android ? `Android ${android[1]}` : /Android/u.test(agent) ? "Android" : "iOS";
  return { app: cut(APP_VERSION, REPORT_LIMITS.app), system: cut(system, REPORT_LIMITS.system) };
}

/** A path, or a file's name at the end of one. A service's own name for a model, such as org/model, is neither. */
const FILE_PATH = /^(?:[a-z]:|[a-z][a-z+.-]*:\/|~|\.{1,2})?[\\/]|\\|\.(?:gguf|ggml|safetensors|bin|pth?|onnx)$/iu;

/**
 * The kind of service and the model that a chat runs on, never its connection's name or address. A local server can call
 * a model by the path of its file, which can hold a person's name, so of a path only the file is left.
 */
export function reportedModel(provider?: string | null, name?: string | null): { service: string; model: string } {
  const model = name?.trim() ?? "";
  const isPath = FILE_PATH.test(model);
  return {
    service: cut(PROVIDERS[provider as APIProvider]?.name ?? "", REPORT_LIMITS.service),
    model: cut(isPath ? (model.split(/[\\/]+/u).findLast(Boolean) ?? "") : model, REPORT_LIMITS.model),
  };
}

/** `no-answer`: nothing came back in time, or no connection was made, so the report may have arrived or not. */
export type ReportFailure = "offline" | "refused" | "busy" | "unavailable" | "no-answer";

/** Sends the report. Null once the receiver says that it is in the channel. */
export async function sendProblemReport(report: ProblemReport, signal: AbortSignal): Promise<ReportFailure | null> {
  try {
    const answer = await fetch(`${REPORT_RECEIVER}/report`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(report),
      credentials: "omit",
      referrerPolicy: "no-referrer",
      redirect: "error",
      signal: requestTimeoutSignal(REPORT_TIMEOUT_MS, signal),
    });
    if (answer.status === 429) return "busy";
    if (answer.status === 400) return "refused";
    const said = answer.ok ? ((await answer.json()) as { ok?: unknown } | null) : null;
    return said?.ok === true ? null : "unavailable";
  } catch (error) {
    // An answer that isn't JSON came from something else, such as a hotel's sign-in page.
    // Compared by name: WebKit throws a DOMException here, not a SyntaxError.
    if ((error as Error).name === "SyntaxError") return "unavailable";
    return navigator.onLine ? "no-answer" : "offline";
  }
}
