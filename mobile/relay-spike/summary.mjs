// MEASUREMENT ONLY (relay spike, #11270; not for merge). Prints run.mjs's results as Markdown for the step summary.
//   node mobile/relay-spike/summary.mjs <results-*.json>...
import { readFileSync } from "node:fs";

/** @param {any} value */
const cell = (value) => {
  if (value === undefined || value === null) return "";
  if (typeof value === "object" && "median" in value)
    return `${value.median} / ${value.p95} (max ${value.max}, n ${value.n})`;
  if (typeof value === "object" && "failed" in value) return `failed: ${value.failed}`;
  const text = typeof value === "string" ? value : JSON.stringify(value);
  return text.replaceAll("|", "\\|").replaceAll("\n", " ").slice(0, 300);
};

for (const file of process.argv.slice(2)) {
  const results = JSON.parse(readFileSync(file, "utf8"));
  const device = results.device ?? {};
  console.log(
    `\n## ${file.split("/").pop()}: Android ${device.release} (API ${device.sdk}), WebView ${device.webView}\n`,
  );
  if (results.stopped) console.log(`Stopped early: ${results.stopped}\n`);
  if (results.part === "client") {
    const run = results.client ?? {};
    console.log("| | |\n|---|---|");
    for (const key of [
      "home",
      "networkAtHome",
      "coreAtHome",
      "pendingAtHome",
      "coreBodiesAfterHome",
      "memoryAtHome",
      "lightPage",
      "createPersona",
      "networkAfterPersona",
      "coreAfterPersona",
      "memoryAfterPersona",
      "stillUp",
    ]) {
      console.log(`| ${key} | ${cell(run[key])} |`);
    }
    continue;
  }
  const rows = [
    ["first paint: activity created to FCP (ms)", (/** @type {any} */ r) => r.firstPaint?.createToFcp],
    ["first paint: interface load to FCP (ms)", (/** @type {any} */ r) => r.firstPaint?.uiLoadToFcp],
    [
      "500 one at a time (ms per request)",
      (/** @type {any} */ r) => r.sequential500?.perRequest ?? r.engineSequential500?.perRequest,
    ],
    [
      "50 at once (ms per request)",
      (/** @type {any} */ r) => r.concurrent50?.perRequest ?? r.engineConcurrent50?.perRequest,
    ],
    ["100 at once (ms per request)", (/** @type {any} */ r) => r.hundredAtOnce?.perRequest],
    ["same answer made in the core page (ms)", (/** @type {any} */ r) => r.inCore500],
    ["through the core's worker (ms per request)", (/** @type {any} */ r) => r.worker500?.perRequest],
    ["20 MiB up (ms)", (/** @type {any} */ r) => r.upDown20x3?.up],
    ["20 MiB down (ms)", (/** @type {any} */ r) => r.upDown20x3?.down],
    ["stream piece delay, fetch (ms)", (/** @type {any} */ r) => r.streamFetch?.delay],
    ["stream piece delay, fetch, again (ms)", (/** @type {any} */ r) => r.streamAgain?.delay],
    ["stream piece delay, A plain stream (ms)", (/** @type {any} */ r) => r.streamFetchPlain?.delay],
    ["stream piece delay, EventSource (ms)", (/** @type {any} */ r) => r.sse?.delay],
    [
      "multipart 20 MiB",
      (/** @type {any} */ r) => r.multipart20 && { ms: Math.round(r.multipart20.ms), same: r.multipart20.same },
    ],
    ["XHR upload 20 MiB", (/** @type {any} */ r) => r.xhrUpload20],
    ["abort", (/** @type {any} */ r) => r.abort],
    [
      "slow reader 300 MiB",
      (/** @type {any} */ r) =>
        r.slowReader && {
          read: r.slowReader.interfaceReadMiB,
          wrote: r.slowReader.coreWroteMiB,
          ahead: r.slowReader.aheadMiB,
        },
    ],
    ["media", (/** @type {any} */ r) => r.media],
    ["cookies", (/** @type {any} */ r) => r.cookies],
    ["statuses", (/** @type {any} */ r) => r.statuses],
    ["assets", (/** @type {any} */ r) => r.assets],
    ["service worker", (/** @type {any} */ r) => r.serviceWorker],
    ["beacon and form", (/** @type {any} */ r) => r.beaconAndForm],
    ["WebSocket", (/** @type {any} */ r) => r.websocket],
    ["state after restart", (/** @type {any} */ r) => r.stateAfterRestart],
    [
      "threads",
      (/** @type {any} */ r) =>
        r.threads?.trials?.map(
          (/** @type {any} */ t) => `${t.where} ${t.ms}: gap ${t.longestGapDuring}, tap ${t.tap?.[0]?.delay}`,
        ),
    ],
    ["covered", (/** @type {any} */ r) => r.covered],
    ["core view gone", (/** @type {any} */ r) => r.coreGone],
    ["background 35 s", (/** @type {any} */ r) => r.background35],
    ["background 35 s after Settings", (/** @type {any} */ r) => r.background35AfterSettings],
    ["background 5 min", (/** @type {any} */ r) => r.background300],
    ["screen off", (/** @type {any} */ r) => r.screenOff30],
    ["other-origin frame", (/** @type {any} */ r) => r.otherOriginFrame],
    ["other loopback port", (/** @type {any} */ r) => r.otherLoopbackPort],
    ["other processes (B)", (/** @type {any} */ r) => r.otherProcesses],
    ["Chrome (B)", (/** @type {any} */ r) => r.chrome],
    ["server gone, port squatted (B)", (/** @type {any} */ r) => r.serverGoneThenSquatted],
    [
      "memory idle (PSS MiB)",
      (/** @type {any} */ r) =>
        r.memoryIdle?.map?.((/** @type {any} */ p) => `${p.name.split(":")[1] ?? "app"} ${p.pssMiB}`),
    ],
  ];
  console.log("| | D (direct) | A (interception) | B (loopback) |\n|---|---|---|---|");
  for (const [name, pick] of /** @type {Array<[string, (r: any) => any]>} */ (rows)) {
    const values = ["D", "A", "B"].map((mode) => {
      try {
        return cell(pick(results[mode] ?? {}));
      } catch {
        return "";
      }
    });
    if (values.some(Boolean)) console.log(`| ${name} | ${values.join(" | ")} |`);
  }
  if (results.Bport) console.log(`\nB's ports: ${cell(results.Bport)}`);
  if (results.reboot) console.log(`\nAfter a phone restart: ${cell(results.reboot.after)}`);
}
