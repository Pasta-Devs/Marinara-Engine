// @ts-check
// What the emulator checks of the Android app share: adb, the app's install, the debug build's driver (CoreDriver.java),
// the app's pages through Chrome DevTools, and memory. What the iPhone's checks use too is in interface-cases.mjs. No npm
// dependencies.
import { execFileSync } from "node:child_process";
import { connect } from "node:net";
import { clickPastFirstStart } from "../../scripts/first-start-terms.mjs";
import {
  answerNo,
  click,
  clickThrough,
  homeWatch,
  MESSAGE_BOX,
  round,
  sleep,
  spread,
  startProvider,
  TICKER,
  waitFor,
} from "./interface-cases.mjs";

export { homeWatch, round, sleep, spread, startProvider, TICKER, waitFor };

export const PACKAGE = "net.marinaraengine.app";
export const ACTIVITY = `${PACKAGE}/.MainActivity`;
const DRIVER = "net.marinaraengine.app.core-driver";
export const DRIVER_PORT = 9341;
export const ADB = process.env.ADB ?? "adb";
/** The emulator's name for this machine. */
export const HOST = "10.0.2.2";
/** Where the interface on the phone's core is, unless another app holds the port (InterfaceServer.PORTS). */
export const INTERFACE = "http://127.0.0.1:27860";
/** The cookie that holds the secret of the interface's server (InterfaceServer.java). */
export const SECRET = "marinara_app_interface";

/** @param {string[]} args */
export const adb = (...args) => execFileSync(ADB, args, { encoding: "utf8", timeout: 120_000, maxBuffer: 64e6 }).trim();

/** The device's Android, by its API level. */
const SDK = Number(adb("shell", "getprop", "ro.build.version.sdk"));

/**
 * Whether the core's channels go over sockets on this device, as in a release build. A run with the debug build's switch
 * off (adb shell setprop debug.marinara.sockets off, CoreEntry.java) checks the listeners they fall back to.
 */
export const SOCKETS = adb("shell", "getprop", "debug.marinara.sockets") !== "off";
/** The road the driver's state then names for each channel. */
export const ROAD = SOCKETS ? "socket" : "listener";
export const ON_ROAD = { relay: ROAD, files: ROAD, http: ROAD };

// The driver

/**
 * One command to the app's driver; `body` follows the command's line. The answer is the whole of what the driver
 * wrote, once it closes the connection.
 * @param {Record<string, unknown>} command @param {Buffer} [body]
 * @returns {Promise<Buffer>}
 */
export function driverRaw(command, body, timeoutMs = 120_000) {
  return new Promise((resolve, reject) => {
    const socket = connect(DRIVER_PORT, "127.0.0.1");
    /** @type {Buffer[]} */
    const parts = [];
    // A request that never ends must not hold the run: the driver cancels it when its connection closes.
    const timer = setTimeout(() => {
      reject(new Error(`The driver's ${command.cmd} ${command.path ?? ""} did not end in ${timeoutMs} ms`));
      socket.destroy();
    }, timeoutMs);
    socket.on("data", (part) => parts.push(part));
    socket.on("error", (error) => (clearTimeout(timer), reject(error)));
    socket.on("close", () => (clearTimeout(timer), resolve(Buffer.concat(parts))));
    socket.write(`${JSON.stringify(command)}\n`);
    if (body) socket.write(body);
  });
}

/** A command that answers one line of JSON. @param {Record<string, unknown>} command @returns {Promise<any>} */
export async function driver(command) {
  const answer = (await driverRaw(command, undefined, 30_000)).toString("utf8").trim();
  if (!answer) throw new Error(`The driver gave no answer to ${command.cmd}`);
  return JSON.parse(answer);
}

export const state = () => driver({ cmd: "state" });
/** The device's clock (ms since it booted), which the driver's times use. */
export const deviceNow = async () => /** @type {number} */ ((await state()).now);
/**
 * Waits for a core started at `after` or later (the device's clock) to say ready, and answers the driver's state
 * then. The intent reaches a running activity after `am start` returns, so the last start's state may be read first.
 */
export const ready = (after = 0, timeoutMs = 120_000) =>
  waitFor(
    "the core to be ready",
    async () => {
      const now = await state();
      if (now.startedAt < after) return false;
      if (now.state === "failed") throw new Error(`The core failed: ${now.reason}`);
      return now.state === "ready" && now;
    },
    timeoutMs,
    100,
  );

/**
 * Waits for the core's page to say ready at `after` or later (the device's clock), and answers the driver's state then:
 * for a page loaded again. That is no new start of the core's, so ready() takes the old page's word: the relay keeps it
 * until the new page says how it is.
 */
export const readyAgain = (after = 0) =>
  waitFor(
    "the core's new page to be ready",
    async () => {
      const now = await state();
      if (now.state === "failed") throw new Error(`The core failed: ${now.reason}`);
      const said = now.events.some(
        (/** @type {{ at: number, event: string }} */ { at, event }) => event === "state ready" && at >= after,
      );
      return now.state === "ready" && said && now;
    },
    120_000,
    100,
  );

/** The device's wall clock minus this machine's, from the driver round trip that took least time. */
export async function clockOffset() {
  let best = { rtt: Infinity, offset: 0 };
  for (let sample = 0; sample < 9; sample += 1) {
    const before = Date.now();
    const { wall } = await driver({ cmd: "clock" });
    const after = Date.now();
    if (after - before < best.rtt) best = { rtt: after - before, offset: wall - (before + after) / 2 };
  }
  return best;
}

/**
 * A request through the app's relay. Answers the head, the body (unless `discard`) and the driver's trailer.
 * @param {{ method?: string, path: string, headers?: Array<[string, string]>, body?: Buffer | null, discard?: boolean,
 *   readSize?: number, readDelayMs?: number, cancelAfterReads?: number, statsEveryBytes?: number,
 *   stopAtHead?: boolean, timeoutMs?: number }} ask
 * @returns {Promise<{ head: any, body: Buffer, trailer: any, broke: any }>}
 */
export async function request(ask) {
  const { body = null, timeoutMs = 120_000, ...rest } = ask;
  const headers = [...(ask.headers ?? [])];
  if (body) headers.push(["content-length", String(body.length)]);
  const raw = await driverRaw(
    { cmd: "request", method: "GET", ...rest, headers, length: body ? body.length : -1 },
    body ?? undefined,
    timeoutMs,
  );
  let at = 0;
  const line = () => {
    const end = raw.indexOf(10, at);
    if (end < 0) throw new Error(`The driver's answer broke off: ${raw.subarray(at, at + 200).toString()}`);
    const text = raw.subarray(at, end).toString("utf8");
    at = end + 1;
    return JSON.parse(text);
  };
  const head = line();
  if (head.error) return { head, body: Buffer.alloc(0), trailer: null, broke: null };
  /** @type {Buffer[]} */
  const pieces = [];
  let broke = null;
  if (!ask.discard) {
    for (;;) {
      const length = raw.readUInt32BE(at);
      at += 4;
      if (length === 0) break;
      if (length === 0xffffffff) {
        broke = line();
        break;
      }
      pieces.push(raw.subarray(at, at + length));
      at += length;
    }
  }
  return { head, body: Buffer.concat(pieces), trailer: line(), broke };
}

const WEBVIEW_FLAGS = "/data/local/tmp/webview-command-line";

/**
 * Lets the emulator outlive what the app draws: the web view draws its tiles on the processor (its GPU rasterization
 * crashed the emulator's software GPU seconds after the interface's Home), and the screen is halved in each direction
 * with the same page size (a frame of Home took 0.6 s at full size). Call it before the app starts. Both are put back
 * when the script ends. Answers what it set.
 */
export function lightenDrawing() {
  process.on("exit", () => {
    try {
      const settings = `wm size reset; wm density reset; rm -f ${WEBVIEW_FLAGS}`;
      execFileSync(ADB, ["shell", settings], { timeout: 15_000, stdio: "ignore" });
    } catch {
      // The emulator has gone, and its settings with it.
    }
  });
  for (const signal of ["SIGINT", "SIGTERM"]) process.on(signal, () => process.exit(1));
  const [width, height] = (/(\d+)x(\d+)/.exec(adb("shell", "wm", "size")) ?? []).slice(1).map(Number);
  const density = Number(/(\d+)/.exec(adb("shell", "wm", "density"))?.[1]);
  if (!width || !height || !density) throw new Error("The emulator did not give its screen's size and density");
  adb("shell", "wm", "size", `${width / 2}x${height / 2}`);
  adb("shell", "wm", "density", String(density / 2));
  // Read by every web view of an Android made for testing. The app has no such switch.
  adb("shell", `echo 'webview --disable-gpu-rasterization' > ${WEBVIEW_FLAGS}; chmod 644 ${WEBVIEW_FLAGS}`);
  return `${width / 2}x${height / 2}, density ${density / 2}, no GPU rasterization`;
}

/** How many frames the app has drawn. */
export const frames = () =>
  Number(/Total frames rendered: (\d+)/.exec(adb("shell", "dumpsys", "gfxinfo", PACKAGE))?.[1]);

/**
 * Runs `work`, and answers how often the app drew a frame meanwhile, in ms, or null when it drew none.
 * @template T
 * @param {() => Promise<T>} work
 */
export async function whileDrawing(work) {
  const [before, started] = [frames(), Date.now()];
  const result = await work();
  const drawn = frames() - before;
  return { result, frameMs: drawn ? round((Date.now() - started) / drawn) : null };
}

/** Puts something small on a page that turns without end, as a button's spinner does, or takes it away. @param {{ run: (code: string) => Promise<any> }} page @param {boolean} on */
export async function turn(page, on) {
  await page.run(`(() => {
    document.getElementById("qc-turning")?.remove();
    if (!${on}) return true;
    const one = document.createElement("div");
    one.id = "qc-turning";
    Object.assign(one.style, { position: "fixed", top: "50%", left: "50%", width: "24px", height: "24px", zIndex: 9999,
      border: "3px solid #fff", borderTopColor: "transparent", borderRadius: "50%" });
    document.body.append(one);
    one.animate([{ transform: "rotate(0deg)" }, { transform: "rotate(360deg)" }], { duration: 1000, iterations: Infinity });
    return true;
  })()`);
  await sleep(1_000);
}

/**
 * Installs an APK as on a new phone, and waits until Android has finished with it. A new app gets the system's overlays
 * (the gesture bar's among them) a moment after the install, seconds later on a busy emulator, and an app that already
 * runs then has its screen started over again.
 * @param {string} apk
 */
export async function installApp(apk) {
  try {
    adb("uninstall", PACKAGE);
  } catch {
    // It was not installed.
  }
  adb("install", apk);
  await waitFor("Android's overlays for the app", () =>
    adb("shell", "dumpsys", "package", PACKAGE).includes("overlay paths:"),
  );
}

/**
 * Answers the very first screen of an app that was never opened, as an adult who accepts the terms of use.
 * @param {{ run: (code: string) => Promise<any> }} page the connect screen's
 */
export const passFirstStart = (page) =>
  waitFor("the first screen's button to accept", () => page.run(`(${clickPastFirstStart})()`), 30_000, 100);

/** From Android 17 on an app needs a permission to reach this machine. emulator-local-network.mjs has the app ask for it. */
export function allowLocalNetwork() {
  if (SDK >= 37) adb("shell", "pm", "grant", PACKAGE, "android.permission.ACCESS_LOCAL_NETWORK");
}

/** @param {string[]} extras */
export const startApp = (...extras) => adb("shell", "am", "start", "-W", "-n", ACTIVITY, ...extras);
/**
 * The id of the app's own process, or "" when the app does not run. When the app runs a program, a child of it has the
 * app's name for some milliseconds until the program takes over (the debug build's CoreEntry.sockets() runs getprop at
 * every start of the core). pidof then answers both ids, in either order, so this asks for the parents too.
 */
export function pidOf() {
  const found = adb("shell", "ps", "-A", "-o", "PID,PPID,NAME")
    .split("\n")
    .map((line) => line.trim().split(/\s+/))
    .filter(([, , name]) => name === PACKAGE);
  return found.find(([, parent]) => !found.some(([pid]) => pid === parent))?.[0] ?? "";
}
export const forwardDriver = () => adb("forward", `tcp:${DRIVER_PORT}`, `localabstract:${DRIVER}`);

/** The views on the screen now, as XML. A dump that fails leaves no file, rather than the last screen's. */
export function screenTree() {
  const file = "/data/local/tmp/ui.xml";
  const xml = adb("shell", `rm -f ${file}; uiautomator dump ${file} >/dev/null; cat ${file}`);
  if (!xml.includes("<hierarchy")) throw new Error("no screen dump");
  return xml;
}

/** Closes what the client shows a person once: the tutorial, the question after it, then a note about the version or the season. @param {Awaited<ReturnType<typeof openPage>>} page */
export async function closeWelcomes(page) {
  for (let round = 0; round < 3; round += 1) {
    await click(page, "Skip tutorial");
    await answerNo(page);
    await click(page, "Got it");
    await sleep(700);
  }
  await page.send("Input.dispatchKeyEvent", { type: "keyDown", key: "Escape", code: "Escape" });
  await page.send("Input.dispatchKeyEvent", { type: "keyUp", key: "Escape", code: "Escape" });
}

/**
 * Sends a message in the chat that the client shows, as a person does. Answers, once the provider has the call for the
 * reply, with what waits until the client has the whole reply and has told the app of it.
 * @param {Awaited<ReturnType<typeof openPage>>} page
 * @param {Awaited<ReturnType<typeof startProvider>>} provider
 * @param {string} text
 */
export async function sendMessage(page, provider, text) {
  const replies = await page.run(`(() => {
    if (!("qcReplies" in window)) {
      window.qcReplies = 0;
      addEventListener("marinara:generation-complete", () => (qcReplies += 1));
    }
    ${MESSAGE_BOX}.focus();
    return qcReplies;
  })()`);
  const calls = provider.calls.length;
  await page.send("Input.insertText", { text });
  await clickThrough(page, "Send");
  await waitFor("the provider's call", () => provider.calls.length > calls, 30_000, 50);
  return async () => {
    await waitFor("the whole reply in the client", () => page.run(`qcReplies > ${replies}`), 60_000);
    await sleep(2_000);
  };
}

// The app's notifications

/** Whether an app has to ask before it notifies: from Android 13 on. */
export const ASKS_TO_NOTIFY = SDK >= 33;
/** Whether one of Android's permission questions is on the screen. */
export const asked = () => /mCurrentFocus=.*GrantPermissionsActivity/.test(adb("shell", "dumpsys", "window"));
/** Answers Android's permission question by a tap. @param {boolean} yes */
export async function answerQuestion(yes) {
  const button = new RegExp(
    `resource-id="[^"]*:id/permission_${yes ? "allow" : "deny"}_button"[^>]*bounds="\\[(\\d+),(\\d+)\\]\\[(\\d+),(\\d+)\\]"`,
  );
  const bounds = await waitFor("Android's question", () => button.exec(screenTree()), 60_000, 1_000);
  const [left = 0, top = 0, right = 0, bottom = 0] = bounds.slice(1).map(Number);
  adb("shell", "input", "tap", String((left + right) >> 1), String((top + bottom) >> 1));
  await waitFor("Android's question to go", () => !asked(), 20_000);
}
/**
 * The notifications of finished replies that Android shows now, not the one of the work that goes on (WorkService.java),
 * and not the line that Android itself puts over several of an app's.
 */
export function replyNotifications() {
  const [, shown = ""] = adb("shell", "dumpsys", "notification", "--noredact").split(/^ {2}Notification List:$/m);
  return shown
    .split(/^ {4}NotificationRecord\(/m)
    .slice(1)
    .filter(
      (record) =>
        record.includes(`pkg=${PACKAGE} `) && /Notification\(channel=replies (?!.*GROUP_SUMMARY)/.test(record),
    )
    .map((record) => ({
      title: /android\.title=String \((.*)\)$/m.exec(record)?.[1],
      text: /android\.text=String \((.*)\)$/m.exec(record)?.[1],
      tag: / tag=(\S*) /.exec(record)?.[1],
    }));
}

// DevTools

/**
 * Whether `url` is at `place`: the same origin, and a path that starts with `place`'s path.
 * @param {string} url @param {string} place
 */
export function isAt(url, place) {
  if (!URL.canParse(url)) return false;
  const [here, there] = [new URL(url), new URL(place)];
  return here.origin === there.origin && here.pathname.startsWith(there.pathname);
}

/**
 * The page at an address starting with `origin` in the app's web views, through Chrome DevTools on its own local
 * port; not the page `notId`, one that is going. With several origins, the page at any of them: for an app that may go
 * from one to the next while this looks. What the page writes to its console, and its uncaught errors, go into `lines`.
 * @param {string | string[]} origin @param {number} port @param {string} [notId] @param {string[]} [lines]
 */
export async function openPage(origin, port, notId, lines) {
  const origins = [origin].flat();
  const pid = await waitFor("the app's process", pidOf);
  adb("forward", `tcp:${port}`, `localabstract:webview_devtools_remote_${pid}`);
  /** @type {{ id: string, url: string, webSocketDebuggerUrl: string }} */
  const target = await waitFor(
    `a page at ${origins.join(" or ")}`,
    async () => {
      const pages = await (await fetch(`http://127.0.0.1:${port}/json`)).json();
      return pages.find(
        (/** @type {{ id: string, type: string, url: string }} */ page) =>
          page.type === "page" && origins.some((one) => isAt(page.url, one)) && page.id !== notId,
      );
    },
    90_000,
    100,
  );
  const socket = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((resolve, reject) => {
    socket.onopen = resolve;
    socket.onerror = reject;
  });
  /** @type {Map<number, (message: any) => void>} */
  const pending = new Map();
  /** @type {Array<(message: any) => void>} */
  const listeners = [];
  /** Each frame's own script context, by frame id. @type {Map<string, number>} */
  const contexts = new Map();
  let nextId = 0;
  socket.onmessage = (event) => {
    const message = JSON.parse(String(event.data));
    if (message.method === "Runtime.executionContextCreated") {
      const { id, auxData } = message.params.context;
      if (auxData?.isDefault) contexts.set(auxData.frameId, id);
    }
    if (typeof message.id !== "number") {
      for (const listener of listeners) listener(message);
      return;
    }
    const settle = pending.get(message.id);
    pending.delete(message.id);
    if (typeof settle === "function") settle(message);
  };
  socket.onclose = () => {
    for (const settle of pending.values()) settle({ error: { message: "the page went away" } });
    pending.clear();
  };
  /**
   * A command to the page, or to a target attached to it (`sessionId`, such as the core's worker).
   * @param {string} method @param {object} [params] @param {number} [timeoutMs] @param {string} [sessionId]
   * @returns {Promise<any>}
   */
  const send = (method, params = {}, timeoutMs = 120_000, sessionId = undefined) =>
    new Promise((resolve, reject) => {
      const id = ++nextId;
      const timer = setTimeout(() => {
        pending.delete(id);
        reject(new Error(`${method} got no answer`));
      }, timeoutMs);
      pending.set(id, (message) => {
        clearTimeout(timer);
        if (message.error) reject(new Error(message.error.message));
        else resolve(message.result);
      });
      socket.send(JSON.stringify({ id, method, params, ...(sessionId ? { sessionId } : {}) }));
    });
  /** @param {string} expression @param {number} [contextId] @returns {Promise<any>} */
  const evaluate = async (expression, contextId, timeoutMs = 120_000) => {
    const { result, exceptionDetails } = await send(
      "Runtime.evaluate",
      // As if the user had tapped, so what a page may do only then (a second download, a history entry) works.
      { expression, contextId, returnByValue: true, awaitPromise: true, userGesture: true },
      timeoutMs,
    );
    if (exceptionDetails) throw new Error(exceptionDetails.exception?.description ?? exceptionDetails.text);
    return result.value;
  };
  if (lines) {
    listeners.push((message) => {
      const at = new Date().toISOString();
      if (message.method === "Runtime.consoleAPICalled") {
        const args = message.params.args.map((/** @type {any} */ arg) => arg.value ?? arg.description ?? "");
        lines.push(`${at} ${message.params.type} ${args.join(" ")}`.slice(0, 2_000));
      } else if (message.method === "Runtime.exceptionThrown") {
        const details = message.params.exceptionDetails;
        lines.push(`${at} uncaught ${details?.exception?.description ?? details?.text}`.slice(0, 2_000));
      }
    });
  }
  await send("Runtime.enable");
  return {
    id: target.id,
    url: target.url,
    send,
    /** Runs an expression in the main frame. @param {string} expression */
    run: (expression, timeoutMs = 120_000) => evaluate(expression, undefined, timeoutMs),
    /**
     * Runs an expression in the page's own context of the first child frame whose address starts with `start`, or
     * answers null when there is none.
     * @param {string} start @param {string} expression
     */
    async inFrame(start, expression) {
      const { frameTree } = await send("Page.getFrameTree");
      /** @type {Array<{ frame: { id: string, url: string } }>} */
      const children = frameTree.childFrames ?? [];
      const frame = children.map((child) => child.frame).find((child) => isAt(child.url, start));
      if (!frame) return null;
      const context = contexts.get(frame.id);
      if (context === undefined) throw new Error(`No script context for the frame at ${start}`);
      return evaluate(expression, context);
    },
    /** @param {(message: any) => void} listener */
    on: (listener) => listeners.push(listener),
    close() {
      socket.close();
      try {
        adb("forward", "--remove", `tcp:${port}`);
      } catch {
        // The app was stopped and adb dropped the forward with it.
      }
    },
  };
}

/**
 * Sends the connect form, with `address` in its field, or with what the field holds. The app can open the Engine before
 * DevTools has the answer. The question then goes to the page that opened, which must do nothing: an Engine's sign-in
 * page has a form too.
 * @param {{ run: (code: string) => Promise<any> }} page @param {string} [address]
 */
export const sendAddress = (page, address) =>
  waitFor("the connect form", () =>
    page.run(`(() => {
      if (location.origin !== "https://localhost") return true;
      const field = document.getElementById("address");
      if (!field || document.readyState !== "complete") return false;
      field.value = ${JSON.stringify(address)} ?? field.value;
      field.form.requestSubmit();
      return true;
    })()`),
  );

/** Whether a page at `origin` is open in the app's web views now. @param {string} origin @param {number} port */
export async function hasPage(origin, port) {
  const pid = pidOf();
  if (!pid) return false;
  adb("forward", `tcp:${port}`, `localabstract:webview_devtools_remote_${pid}`);
  const pages = await (await fetch(`http://127.0.0.1:${port}/json`)).json();
  return pages.some(
    (/** @type {{ type: string, url: string }} */ page) => page.type === "page" && isAt(page.url, origin),
  );
}

// Memory

/** A process's total PSS in MiB. @param {string} which a package or a pid */
export function pssMiB(which) {
  const dump = adb("shell", "dumpsys", "meminfo", which);
  const kib = Number(/TOTAL PSS:\s+(\d+)/.exec(dump)?.[1] ?? /\n\s*TOTAL\s+(\d+)/.exec(dump)?.[1]);
  return Math.round(kib / 1024);
}

/** The WebView renderer processes running now (the app's web views share one), by pid and name. */
export function renderers() {
  return adb("shell", "ps", "-A", "-o", "PID,NAME")
    .split("\n")
    .map((line) => line.trim().split(/\s+/))
    .filter(([, name]) => name?.includes("sandboxed_process"))
    .map(([pid, name]) => ({ pid, name }));
}

/** The app's process and its renderer, in MiB of total PSS. */
export function memory() {
  const app = pssMiB(PACKAGE);
  const found = renderers();
  const renderer = found.reduce((sum, process) => sum + pssMiB(process.pid), 0);
  return { app, renderer, total: app + renderer, renderers: found.length };
}
