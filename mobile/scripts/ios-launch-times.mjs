// @ts-check
// How long the iPhone app takes from its start to a Home that answers a tap, on a first start and on later ones, for each
// of the two ways it opens: an Engine on another device, and the Engine on this phone. No npm dependencies.
//
//   node mobile/scripts/ios-launch-times.mjs --device <a booted simulator> --app <a debug App.app>
//     --engine <the address of an Engine that wants no login> [--starts 1, the later starts]
//
// It ends and starts the app with simctl, and no UI test runs meanwhile: reading the screen through iOS's accessibility
// slows a start down several times over. Every time is the app's or a page's own: when iOS started the app's process
// (launchedAt of DebugDriver.swift), and what the pages note. It prints the times as a table and fails only when a start
// takes longer than LIMIT_MS. It deletes the app at its end.
import { parseArgs } from "node:util";
import { homeWatch } from "./interface-cases.mjs";
import { freePort, launchApp, sh, sleep, waitFor } from "./ios-core-app.mjs";

const BUNDLE = "net.marinaraengine.app";
const PORT = await freePort();
/**
 * How long a start may take to a Home that answers a tap. A Mac's simulator takes 2 seconds and GitHub's took up to 12,
 * so this is for an app that is broken, not for a runner that is busy.
 */
const LIMIT_MS = 45_000;

const { values } = parseArgs({
  options: {
    device: { type: "string" },
    app: { type: "string" },
    engine: { type: "string" },
    starts: { type: "string", default: "1" },
  },
});
const { device, app, engine } = values;
const starts = Number(values.starts);
if (!device || !app || !engine || !Number.isInteger(starts) || starts < 1) {
  throw new Error(
    "Usage: ios-launch-times.mjs --device <udid> --app <App.app> --engine <address> [--starts <1 or more>]",
  );
}

/** @param {string} path @param {object} [body] @returns {Promise<any>} */
async function driver(path, body) {
  const response = await fetch(`http://127.0.0.1:${PORT}${path}`, {
    method: body ? "POST" : "GET",
    headers: { "Content-Type": "application/json", Connection: "close" },
    body: body && JSON.stringify(body),
    signal: AbortSignal.timeout(120_000),
  });
  const answer = await response.json();
  if (answer.error) throw new Error(answer.error);
  return answer;
}
/** @param {"engine" | "connect" | "core"} target @param {string} script a function body @returns {Promise<any>} */
const run = async (target, script) => (await driver("/js", { target, script })).value;

/**
 * In the page, once Home has drawn: presses what a person would press then, the button that ends the tutorial, the
 * question after it or a note on a first start and the bar's menu later, and resolves with when the page had shown the
 * answer.
 */
const TAP = `
  const named = (name) => [...document.querySelectorAll("button")].find((one) =>
    [one.getAttribute("aria-label"), one.innerText.trim()].includes(name) && one.offsetParent);
  const inReach = (one) => {
    const { x, y, width, height } = one.getBoundingClientRect();
    return one.contains(document.elementFromPoint(x + width / 2, y + height / 2));
  };
  const answered = (name) => name === "More" ? named(name)?.getAttribute("aria-expanded") === "true" : !named(name);
  const frame = () => new Promise((resolve) => requestAnimationFrame(resolve));
  for (const end = Date.now() + 60_000; Date.now() < end; await frame()) {
    const name = ["Skip tutorial", "No", "Got it", "Keep it", "More"].find((one) => named(one) && inReach(named(one)));
    if (!name) continue;
    named(name).click();
    for (let frames = 0; frames < 60 && !answered(name); frames += 1) await frame();
    if (!answered(name)) continue;
    await frame();
    return Date.now();
  }
  throw new Error("Home answers no tap")`;

/** When the interface's page asked for its first file, got its answer, had loaded and showed Home. */
const PAGE = `
  const [page] = performance.getEntriesByType("navigation");
  const at = (time) => performance.timeOrigin + time;
  return [at(page.requestStart || page.fetchStart), at(page.responseStart), at(page.loadEventEnd), window.qcHome]`;

/** When the core of this phone was ready: its page says how long after its opening that was. */
const coreReadyAt = () =>
  waitFor("the core to be ready", () =>
    run(
      "core",
      `const ready = /is ready \\((\\d+) ms/.exec(document.getElementById("state").textContent);
       return ready && performance.timeOrigin + Number(ready[1])`,
    ),
  );

const COLUMNS = ["core ready", "first request", "first answer", "load event", "Home", "Home answers a tap"];
/** @param {string} start @param {(number | undefined)[]} times ms, one for each of COLUMNS */
const row = (start, times) =>
  console.log(`| ${start} | ${times.map((time) => (time === undefined ? "" : Math.round(time))).join(" | ")} |`);

/**
 * Waits until Home answers a tap in the page that the app opened, and prints and gives each step's time since `from()`.
 * @param {string} name @param {boolean} onPhone @param {() => Promise<number>} from
 */
async function untilHome(name, onPhone, from) {
  const opened = async () => {
    // The page says where it is: the app follows an address that redirects to another port or to https.
    const origin = await run("engine", "return location.origin");
    return origin !== "null" && run("engine", `${homeWatch(origin)}; return "qcHome" in window`);
  };
  await waitFor("the interface's page", opened, 180_000);
  await waitFor("Home", () => run("engine", "return window.qcHome"), 180_000);
  const answersTap = await run("engine", TAP);
  await waitFor("the load event", () =>
    run("engine", "return performance.getEntriesByType('navigation')[0].loadEventEnd"),
  );
  const steps = [onPhone ? await coreReadyAt() : undefined, ...(await run("engine", PAGE)), answersTap];
  const since = await from();
  const times = steps.map((step) => (step === undefined ? undefined : step - since));
  row(name, times);
  return times;
}

/** Starts the app and waits for its test driver. */
async function start() {
  await launchApp(String(device), PORT);
  await waitFor("the app's test driver", () => driver("/state"));
}
const launchedAt = async () => (await driver("/state")).launchedAt;

/**
 * One way of the two: a first start after an install, with the choice made on the connect screen, and later starts. Gives
 * the slowest time to a Home that answers a tap.
 * @param {string} way @param {boolean} onPhone @param {string} choose what picks it on the connect screen
 */
async function measure(way, onPhone, choose) {
  await sh("xcrun", ["simctl", "uninstall", String(device), BUNDLE]).catch(() => "");
  await sh("xcrun", ["simctl", "install", String(device), String(app)]);
  await start();
  const shown = await waitFor("the connect screen", () =>
    run("connect", "return document.readyState === 'complete' && document.documentElement.dataset.view && Date.now()"),
  );
  const connectScreen = Math.round(shown - (await launchedAt()));
  const tappedAt = await run("connect", `${choose}; return Date.now()`);
  const first = await untilHome(
    `${way}: first start, from the tap on the connect screen, which showed after ${connectScreen}`,
    onPhone,
    async () => tappedAt,
  );
  /** @type {(number | undefined)[][]} */
  const later = [];
  for (let index = 1; index <= starts; index += 1) {
    // What a start leaves to write is on disk by then.
    await sleep(5_000);
    await sh("xcrun", ["simctl", "terminate", String(device), BUNDLE]);
    await sleep(1_000);
    await start();
    later.push(await untilHome(`${way}: later start ${index}, from the app's launch`, onPhone, launchedAt));
  }
  if (later.length > 2) {
    for (const [name, place] of /** @type {const} */ ([
      ["median", Math.floor((later.length - 1) / 2)],
      ["slowest", later.length - 1],
    ])) {
      const ranked = COLUMNS.map(
        (_, column) => later.map((times) => times[column]).sort((a = 0, b = 0) => a - b)[place],
      );
      row(`${way}: later starts, ${name}`, ranked);
    }
  }
  return Math.max(...[first, ...later].map((times) => times.at(-1) ?? 0));
}

console.log(`\n| ms to each step | ${COLUMNS.join(" | ")} |\n|${" --- |".repeat(COLUMNS.length + 1)}`);
try {
  const other = await measure(
    "an Engine on another device",
    false,
    `document.getElementById("address").value = ${JSON.stringify(engine)};
     document.querySelector("form").requestSubmit()`,
  );
  const phone = await measure("the Engine on this phone", true, `document.getElementById("start").click()`);
  const slowest = Math.round(Math.max(other, phone));
  console.log(`\n[ios-launch-times] the slowest start took ${slowest} ms, and the most it may take is ${LIMIT_MS}`);
  if (slowest > LIMIT_MS) process.exitCode = 1;
} finally {
  await sh("xcrun", ["simctl", "uninstall", device, BUNDLE]).catch(() => "");
}
