// What the "Report a problem" form sends, and how (components/modals/ReportProblemModal.tsx). A report goes straight from
// the page to the receiver, which posts it to the team's channel. It holds the fields below and nothing else: no chat,
// name, key, address or anything that tells one person or device from another.
//
// The page may do that wherever Marinara runs: connect-src allows https: (the server's security-headers.ts), the iPhone
// app's own fetch (mobile/core/ios-interface.js) leaves other origins alone, and the Android app's web view refuses
// loopback addresses only. The browser names the page's origin to the receiver, which is the address Marinara is opened
// at unless it runs on this phone, and the form says so.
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

/** Wherever Marinara runs, once the receiver has an address. */
export function canReportProblem(): boolean {
  return REPORT_RECEIVER !== "";
}

export function characterCount(text: string): number {
  return [...text].length;
}

function cut(text: string, most: number): string {
  return [...text].slice(0, most).join("");
}

/** The page shows in one of the phone apps, with the Engine on this phone or elsewhere. */
export const IN_PHONE_APP = RUNS_ON_PHONE || isInPhoneApp();

/** Android, with its version when the User-Agent tells it, or null. */
function androidName(agent: string): string | null {
  // "Android 10; K" is what a browser says that keeps its real version to itself.
  const version = /Android 10; K\b/u.test(agent) ? null : /Android (\d+(?:\.\d+)*)/u.exec(agent);
  return version ? `Android ${version[1]}` : /Android/u.test(agent) ? "Android" : null;
}

/** The other systems, and their marks in a User-Agent. */
const SYSTEMS: [name: string, mark: RegExp][] = [
  ["iOS", /\b(?:iPhone|iPad|iPod)\b/u],
  ["Windows", /\bWindows\b/u],
  ["macOS", /\bMacintosh\b/u],
  ["ChromeOS", /\bCrOS\b/u],
  ["Linux", /\bLinux\b/u],
];
/** Each browser's name and its mark in a User-Agent. Most also name Chrome or Safari there, so those two come last. */
const BROWSERS: [name: string, mark: RegExp][] = [
  ["Edge", /\bEdg(?:A|iOS)?\/(\d+)/u],
  ["Opera", /\bOP[RT]\/(\d+)/u],
  ["Samsung Internet", /\bSamsungBrowser\/(\d+)/u],
  ["Firefox", /\b(?:Firefox|FxiOS)\/(\d+)/u],
  ["Chrome", /\b(?:Chrome|CriOS)\/(\d+)/u],
  ["Safari", /\bVersion\/(\d+)\b.* Safari\//u],
];
/** The ways of installing Marinara that its server names (GET /api/updates/channel), as a report says them. */
const INSTALLS = { docker: "Docker", "desktop-app": "desktop app" };
export type ReportedInstall = keyof typeof INSTALLS;

/**
 * The system, the browser and the way Marinara is installed, such as "Windows, Chrome 143, Docker", without what isn't
 * known. Browsers name an old or made-up version of Windows, macOS and iOS, so those come without one. An iPad's Safari
 * says it is a Mac, and only its touch screen tells them apart. The desktop app's own window (Electron) names no browser.
 */
export function reportedSystem(agent: string, touchPoints: number, install?: ReportedInstall): string {
  const isIPad = /\bMacintosh\b/u.test(agent) && touchPoints > 1;
  const system = androidName(agent) ?? (isIPad ? "iOS" : SYSTEMS.find(([, mark]) => mark.test(agent))?.[0]);
  const browser = /\bElectron\//u.test(agent) ? undefined : BROWSERS.find(([, mark]) => mark.test(agent));
  return [system, browser && `${browser[0]} ${browser[1].exec(agent)![1]}`, install && INSTALLS[install]]
    .filter(Boolean)
    .join(", ");
}

/**
 * The app's version and what it runs on. An iPhone's web view names an old iOS in its User-Agent, whatever the phone
 * has, and an iPad's says it is a Mac, so in the phone app it is "iOS" alone and the person can add the version.
 */
export function reportedDevice(install?: ReportedInstall): Pick<ProblemReport, "app" | "system"> {
  const { userAgent, maxTouchPoints } = navigator;
  const system = IN_PHONE_APP ? (androidName(userAgent) ?? "iOS") : reportedSystem(userAgent, maxTouchPoints, install);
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
