// @ts-check
// What the smoke tests share: the folders of their own that they give the app, how they start the packaged app with a stub
// in it, and how they end it.
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { createServer } from "node:net";
import { basename, join } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import { downloadsFolder } from "./updates.mjs";

/**
 * For a test that is not about updates: the app then looks for them on a port of this computer that Chromium never opens,
 * so it asks nobody.
 */
export const NO_UPDATES = { MARINARA_DESKTOP_UPDATE_FEED: "http://127.0.0.1:9" };

/**
 * A home folder of the run's own, with the folders for caches and for app data in it. --user-data-dir moves the app's
 * profile and data, but not the updater's folder for downloads, which the app finds from these and empties at a start.
 * Without them a run on a computer that has the app installed deletes the update which that app has ready.
 *
 * `env` goes into the environment of every start, and `downloads` is the updater's folder in there. `used` checks that a
 * packaged app that has started took these folders: it has deleted the file that lies there as an update leaves it.
 * @param {string} scratch The run's own folder.
 */
export function ownFolders(scratch) {
  const home = join(scratch, "home");
  const env = {
    HOME: home,
    // macOS's own code, such as its updater, finds the home folder by this one.
    CFFIXED_USER_HOME: home,
    XDG_CACHE_HOME: join(home, ".cache"),
    XDG_CONFIG_HOME: join(home, ".config"),
    USERPROFILE: home,
    LOCALAPPDATA: join(home, "AppData", "Local"),
    APPDATA: join(home, "AppData", "Roaming"),
  };
  for (const folder of Object.values(env)) mkdirSync(folder, { recursive: true });
  const caches =
    process.platform === "win32"
      ? env.LOCALAPPDATA
      : process.platform === "darwin"
        ? join(home, "Library", "Caches")
        : env.XDG_CACHE_HOME;
  const downloads = join(caches, basename(downloadsFolder()));
  const leftover = join(downloads, "pending", "left-by-an-update");
  mkdirSync(join(downloads, "pending"), { recursive: true });
  writeFileSync(leftover, "");
  const used = () => assert.ok(!existsSync(leftover), `the app's folder for downloads is the run's own, ${downloads}`);
  return { env, downloads, used };
}

/**
 * Runs in the window's page. After the age and the terms (scripts/first-start-terms.mjs) a new install asks for its
 * language: goes on in English, and answers whether it did. Called until then.
 */
export function clickPastLanguageScreen() {
  const screen = document.querySelector('[data-component="FirstStartLanguage"]');
  const english = /** @type {HTMLInputElement | null | undefined} */ (screen?.querySelector('input[value="en"]'));
  const goOn = /** @type {HTMLElement | null | undefined} */ (english?.checked && screen?.querySelector("button"));
  (goOn || english)?.click();
  return Boolean(goOn);
}

/** @returns {Promise<number>} */
export const freePort = () =>
  new Promise((done, fail) => {
    const probe = createServer();
    probe.once("error", fail);
    probe.listen(0, "127.0.0.1", () => {
      const address = probe.address();
      probe.close(() => done(typeof address === "object" && address ? address.port : 0));
    });
  });

/**
 * Starts the app with Node's inspector paused before its first line, which is where the stub goes in: a
 * packaged app ignores -r and most of NODE_OPTIONS, and the first question comes as soon as the app is ready. The
 * inspector stays connected, to quit the app the way the tray's Quit does.
 * @param {string} executable
 * @param {string[]} args
 * @param {{ stub: string, cwd: string, env: NodeJS.ProcessEnv }} options The stub is a CommonJS file.
 */
export async function launchApp(executable, args, { stub, cwd, env }) {
  const child = spawn(executable, ["--inspect-brk=0", ...args], { cwd, env });
  try {
    return await letStart(child, stub);
  } catch (error) {
    // The caller got no app that it could end.
    child.kill("SIGKILL");
    throw error;
  }
}

/** @param {import("node:child_process").ChildProcessWithoutNullStreams} child @param {string} stub */
async function letStart(child, stub) {
  let output = "";
  /** @type {Promise<number | null>} */
  const closed = new Promise((done) => child.once("close", (code) => done(code)));
  const inspector = await new Promise((done, fail) => {
    for (const stream of [child.stdout, child.stderr]) {
      stream.on("data", (chunk) => {
        output += chunk;
        const match = /Debugger listening on (ws:\/\/\S+)/u.exec(output);
        if (match) done(match[1]);
      });
    }
    void closed.then(() => fail(new Error(`the app exited before its inspector listened:\n${output}`)));
  });
  // Every wait for the app ends with it, or a test would wait for an app that is gone.
  let waitingFor = "the inspector's connection";
  const ended = closed.then((code) => {
    throw new Error(`the app ended (${code ?? child.signalCode}) before ${waitingFor}:\n${output}`);
  });
  ended.catch(() => {});
  const socket = new WebSocket(inspector);
  await Promise.race([once(socket, "open"), ended]);
  let next = 0;
  /** @type {Map<number, (message: any) => void>} */
  const pending = new Map();
  let paused = () => {};
  socket.addEventListener("message", (event) => {
    const message = JSON.parse(String(event.data));
    const answered = pending.get(message.id);
    if (typeof answered === "function") answered(message);
    else if (message.method === "Debugger.paused") paused();
  });
  /** @param {string} method @param {object} [params] @returns {Promise<any>} */
  const send = (method, params = {}) => {
    const id = ++next;
    waitingFor = `it answered ${method}`;
    const answer = new Promise((done) => pending.set(id, done));
    socket.send(JSON.stringify({ id, method, params }));
    return Promise.race([answer, ended]);
  };
  /**
   * Runs an expression in the app's main process, with require. With awaitPromise it waits for the promise the
   * expression gives, which never settles while the app is paused at its first line.
   * @param {string} expression
   */
  const evaluate = async (expression, awaitPromise = false) => {
    const { result, error } = await send("Runtime.evaluate", {
      expression,
      includeCommandLineAPI: true,
      returnByValue: true,
      awaitPromise,
    });
    if (error || result.exceptionDetails)
      throw new Error(`${expression}: ${JSON.stringify(error ?? result.exceptionDetails)}`);
    return result.result.value;
  };
  await send("Debugger.enable");
  const atStart = new Promise((done) => (paused = () => done(undefined)));
  await send("Runtime.runIfWaitingForDebugger");
  await Promise.race([atStart, ended]);
  await evaluate(`require(${JSON.stringify(stub)})`);
  // The debugger stays on: turning it off while the app reads its modules can end the app (SIGTRAP), and did each time
  // from an AppImage's slower mount.
  await send("Debugger.resume");
  return { child, output: () => output, closed, evaluate, socket };
}

/** Quits the app the way the tray's Quit does. @param {Awaited<ReturnType<typeof launchApp>>} run */
export async function quitApp(run) {
  await run.evaluate("void require('electron').app.quit()").catch(() => undefined);
  // An app with an inspector session waits for it to close before it exits.
  run.socket.close();
  if ((await Promise.race([run.closed, sleep(30_000, "still running")])) === "still running") {
    run.child.kill("SIGKILL");
    assert.fail(`the app did not quit:\n${run.output()}`);
  }
}
