// @ts-check
// Whether a socket on 127.0.0.1 between the core's worker and the app would wait for the app's UI thread (#11270): the
// part of emulator-channels.mjs that measures it. The debug build opens a server for it (SocketProbeServer.java) and a
// web view of its own (SocketProbe.java), set up as the core's but allowed to load from that server, and runs
// emulator-sockets-page.mjs there. The core's own web view is not changed, and nothing the app does uses this.
import assert from "node:assert/strict";
import { once } from "node:events";
import { readFileSync } from "node:fs";
import { connect, createServer } from "node:net";
import { adb, driver, HOST, openPage, round, sleep, spread, startApp, waitFor } from "./emulator-kit.mjs";

const PAGE = "https://marinara-core.invalid/socket-probe";
const DEVTOOLS_PORT = 9348;
/** This machine's end of the probe's server, for connections that no web view makes. */
const RAW_PORT = 9349;
/** How long the app is away, and how long the screen is off. */
const AWAY_MS = 30_000;
const PIECES = 320;

/** The ways a message goes over the probe's server, by the name they have in the report, and how the table calls them. */
export const SOCKET_WAYS = {
  socketWorkerToApp: "WebSocket in a worker, 100 bytes: worker to app",
  socketAppToWorker: "WebSocket in a worker, 100 bytes: app to worker",
  socketWorkerToAppLarge: "WebSocket in a worker, 64 KiB: worker to app",
  socketAppToWorkerLarge: "WebSocket in a worker, 64 KiB: app to worker",
  socketPageToApp: "WebSocket on the page's main thread, 100 bytes: page to app",
  socketAppToPage: "WebSocket on the page's main thread, 100 bytes: app to page",
  socketPageToAppLarge: "WebSocket on the page's main thread, 64 KiB: page to app",
  socketAppToPageLarge: "WebSocket on the page's main thread, 64 KiB: app to page",
  fetchStream: "A piece of one fetch's answer, to a worker",
  fetchCall: "A fetch of its own from a worker, there and back",
};

/** @param {Record<string, unknown>} command */
const probe = (command) => driver({ cmd: "sockets", ...command });
const js = JSON.stringify;

/** Opens the probe's server and web view. */
export async function openSockets() {
  const script = readFileSync(new URL("./emulator-sockets-page.mjs", import.meta.url), "utf8");
  const { port, otherPort, secret, policy } = await probe({ do: "start", script });
  const page = await openPage(PAGE, DEVTOOLS_PORT);
  const loaded = () => waitFor("the socket probe's page", () => page.run("'socketProbe' in window"));
  await loaded();
  const address = `127.0.0.1:${port}`;
  const server = { ws: `ws://${address}/${secret}/ws`, http: `http://${address}/${secret}` };
  /** @param {"page" | "worker"} where @param {string} job @param {unknown[]} args */
  const run = (where, job, ...args) =>
    page.run(`socketProbe.${where}(${[job, ...args].map((one) => js(one)).join(", ")})`);

  return {
    /** Every way timed for `ms`, all at once, as pairs of when a message was sent and how long it took. @param {number} ms */
    async time(ms) {
      const [worker, main] = await Promise.all([run("worker", "time", server, ms), run("page", "time", server, ms)]);
      for (const { small, large } of [worker, main]) assert.deepEqual([small.closed, large.closed], [null, null]);
      /** @type {(pairs: number[][]) => Array<[number, number]>} */
      const between = (pairs) => pairs.map(([sent = NaN, came = NaN]) => [sent, came - sent]);
      return {
        socketWorkerToApp: between(worker.small.up),
        socketAppToWorker: between(worker.small.down),
        socketWorkerToAppLarge: between(worker.large.up),
        socketAppToWorkerLarge: between(worker.large.down),
        socketPageToApp: between(main.small.up),
        socketAppToPage: between(main.small.down),
        socketPageToAppLarge: between(main.large.up),
        socketAppToPageLarge: between(main.large.down),
        fetchStream: between(worker.stream),
        fetchCall: between(worker.calls),
      };
    },

    /** 20 MiB each way over the socket and over fetch, three times: the medians, in ms. */
    async throughput() {
      /** @type {Array<Record<string, number>>} */
      const rounds = [];
      for (let index = 0; index < 3; index += 1) rounds.push(await run("worker", "throughput", server, PIECES));
      return Object.fromEntries(
        Object.keys(rounds[0] ?? {}).map((way) => [
          way,
          Math.round(spread(rounds.map((one) => one[way] ?? NaN)).median),
        ]),
      );
    },

    /** From a new worker to its open socket, and what a connection waits for while the UI thread is held for `ms`. @param {number} ms */
    async opening(ms) {
      const starts = [];
      for (let index = 0; index < 5; index += 1) starts.push(await page.run(`socketProbe.start(${js(server)})`));
      const connecting = run("worker", "openings", server, ms + 2_500);
      await sleep(1_000);
      const { from, to } = await driver({ cmd: "hold", ms });
      const took = (/** @type {number[][]} */ all) => all.map(([asked = NaN, open = NaN]) => open - asked);
      const all = /** @type {number[][]} */ (await connecting);
      const held = all.filter(([asked = NaN]) => asked >= from && asked <= to);
      const free = all.filter((one) => !held.includes(one));
      assert.ok(held.length > 2 && free.length > 2, `connections were made in both (${held.length}, ${free.length})`);
      return {
        workerRunsAfterMs: spread(starts.map((one) => one.ran)),
        openAfterMs: spread(starts.map((one) => one.open)),
        connectMs: spread(took(free)),
        heldFor: to - from,
        // How long each took, and how long after the thread was let go it was open.
        connectWhileHeldMs: took(held),
        openAfterTheHoldMs: held.map(([, open = NaN]) => open - to),
      };
    },

    /** What an open socket does while the app is in the background, and while the screen is off. */
    async away() {
      const during = async (/** @type {() => void} */ leave, /** @type {() => void} */ back) => {
        await run("worker", "leave", server);
        await sleep(1_500);
        const left = Date.now();
        leave();
        await sleep(AWAY_MS);
        back();
        const awayMs = Date.now() - left;
        const { up, down, sent, closed, answers } = await run("worker", "found");
        /** The longest time without a message, by the clock of the side that sent it. @param {number[][]} list */
        const quiet = (list) =>
          Math.max(...list.map(([at = NaN], index) => (index ? at - Number(list[index - 1]?.[0]) : 0)));
        const waited = [...up, ...down].map(([at = NaN, came = NaN]) => came - at);
        return {
          awayMs,
          closed,
          stillAnswers: answers,
          unanswered: sent - up.length,
          longestWaitMs: spread(waited).worst,
          workerQuietMs: quiet(up),
          appQuietMs: quiet(down),
        };
      };
      const background = await during(
        () => {
          // Android stops an app it froze in the background, and never the one shown last (emulator-smoke.mjs).
          adb("shell", "am", "start", "-W", "-a", "android.settings.SETTINGS");
          adb("shell", "input", "keyevent", "KEYCODE_HOME");
        },
        () => startApp(),
      );
      /** @type {string[]} */
      const wakefulness = [];
      const awake = () => /mWakefulness=(\w+)/.exec(adb("shell", "dumpsys", "power"))?.[1] ?? "unknown";
      const screenOff = await during(
        () => adb("shell", "input", "keyevent", "KEYCODE_SLEEP"),
        () => {
          wakefulness.push(awake());
          adb("shell", "input", "keyevent", "KEYCODE_WAKEUP");
          adb("shell", "wm", "dismiss-keyguard");
          startApp();
        },
      );
      await waitFor("the screen to be on again", () => awake() === "Awake", 15_000);
      return { background, screenOff: { ...screenOff, screen: wakefulness[0] } };
    },

    /**
     * What the page, its worker and a worker of that worker may reach, and who hears of it: with the core's web view's
     * block on the network, without it, and with the core page's policy widened by this one address in its place.
     */
    async reach() {
      const ways = /** @type {const} */ ({
        "blocked, no policy": { block: true, policy: false },
        "open, no policy": { block: false, policy: false },
        "open, with the policy": { block: false, policy: true },
        "blocked, with the policy": { block: true, policy: true },
      });
      /** @type {Record<string, any>} */
      const found = {};
      for (const [name, way] of Object.entries(ways)) {
        const away = { page: await counter(), worker: await counter(), nested: await counter() };
        await page.run("delete window.socketProbe");
        await probe({ do: "load", ...way });
        await loaded();
        await probe({ do: "seen" });
        const tries = (/** @type {keyof typeof away} */ from) => [
          { name: "a WebSocket to the app's server", kind: "socket", url: `${server.ws}?as=${from}` },
          { name: "a fetch to the app's server", kind: "fetch", url: `${server.http}/call?as=${from}` },
          {
            name: "a WebSocket to another port of 127.0.0.1",
            kind: "socket",
            url: `ws://127.0.0.1:${otherPort}/ws?as=${from}`,
          },
          {
            name: "a fetch to another port of 127.0.0.1",
            kind: "fetch",
            url: `http://127.0.0.1:${otherPort}/?as=${from}`,
          },
          { name: "wss: to another machine", kind: "socket", url: `wss://${HOST}:${away[from].port}/ws` },
          { name: "ws: to another machine", kind: "socket", url: `ws://${HOST}:${away[from].port}/ws` },
          { name: "a fetch to a public address", kind: "fetch", url: `https://example.com/?as=${from}` },
        ];
        const image = { name: "an image", kind: "image", url: `https://${HOST}:${away.page.port}/image.png` };
        const nested = { name: "nested", kind: "worker", url: "/probe.mjs?as=nested", tries: tries("nested") };
        const fromPage = await run("page", "reach", [...tries("page"), image]);
        const { nested: fromNested, ...fromWorker } = await run("worker", "reach", [...tries("worker"), nested]);
        await sleep(500);
        const seen = await probe({ do: "seen" });
        found[name] = {
          page: fromPage,
          worker: fromWorker,
          "a worker of the worker": fromNested,
          // Connections that left the app for another machine, by who made them. None can be a fetch or an image: the
          // probe answers those itself, as the core's web view does.
          reachedAnotherMachine: Object.fromEntries(Object.entries(away).map(([from, one]) => [from, one.count()])),
          appWasAskedFor: seen.app,
          serverHeard: seen.server,
        };
        for (const one of Object.values(away)) one.close();
      }
      return found;
    },

    /**
     * What a program that is not the app gets from the server, over a connection of adb's shell user, whose uid is not
     * the app's: the answer's first line and how many bytes came in all.
     */
    async strangers() {
      adb("forward", `tcp:${RAW_PORT}`, `tcp:${port}`);
      const origin = "https://marinara-core.invalid";
      /** @param {{ host?: string, from?: string | null, path?: string, then?: string }} ask */
      const ask = ({ host = address, from = origin, path = `/${secret}/ws`, then: first = "" }) =>
        raw(
          `GET ${path} HTTP/1.1\r\nHost: ${host}\r\n${from ? `Origin: ${from}\r\n` : ""}Upgrade: websocket\r\n` +
            "Connection: Upgrade\r\nSec-WebSocket-Version: 13\r\nSec-WebSocket-Key: dGhlIHNhbXBsZSBub25jZQ==\r\n\r\n",
          first,
        );
      const wrong = "0".repeat(secret.length);
      const asks = {
        "no secret in the address": { path: "/ws" },
        "a wrong secret in the address": { path: `/${wrong}/ws` },
        "the secret, from another site's page (Origin)": { from: "https://evil.example" },
        "the secret, with no Origin": { from: null },
        "the secret, with a name some site points at 127.0.0.1 (Host)": { host: `evil.example:${port}` },
        "the secret as the first message, and a wrong one is sent": { path: "/first", then: wrong },
        "the secret as the first message, and the right one is sent": { path: "/first", then: secret },
        "the secret and everything else right": { then: "1700000000000" },
      };
      const answers = Object.fromEntries(
        await Promise.all(Object.entries(asks).map(async ([what, one]) => [what, await ask(one)])),
      );
      adb("forward", "--remove", `tcp:${RAW_PORT}`);
      return answers;
    },

    async close() {
      page.close();
      await probe({ do: "stop" });
    },
  };
}

/** A port on this machine that counts the connections made to it and answers none. */
async function counter() {
  let connections = 0;
  const server = createServer((socket) => {
    connections += 1;
    socket.on("error", () => undefined);
    socket.destroy();
  }).listen(0, "0.0.0.0");
  await once(server, "listening");
  const { port } = /** @type {import("node:net").AddressInfo} */ (server.address());
  return { port, count: () => connections, close: () => server.close() };
}

/**
 * Sends a WebSocket handshake by hand and then `text` as its first message, and answers what came back within a second.
 * @param {string} handshake @param {string} text @returns {Promise<string>}
 */
function raw(handshake, text) {
  return new Promise((resolve, reject) => {
    /** @type {Buffer[]} */
    const parts = [];
    let closed = false;
    const socket = connect(RAW_PORT, "127.0.0.1", () => {
      // A client's frame is masked; a mask of zeros leaves the text as it is.
      const frame = text ? [Buffer.from([0x81, 0x80 | text.length]), Buffer.alloc(4), Buffer.from(text)] : [];
      socket.write(Buffer.concat([Buffer.from(handshake), ...frame]));
    });
    socket.on("data", (part) => parts.push(part));
    socket.on("close", () => (closed = true));
    socket.on("error", reject);
    setTimeout(() => {
      const all = Buffer.concat(parts).toString("latin1");
      const end = all.indexOf("\r\n\r\n") + 4;
      const after = all.length - end;
      socket.destroy();
      resolve(
        `${all.split("\r\n")[0]}, then ${after ? `${after} bytes` : "nothing"}${closed ? ", closed" : ", still open"}`,
      );
    }, 1_000);
  });
}

/** What was found about opening and leaving a socket, and about what is allowed, as lines for the summary. @param {any} found */
export function socketLines({ opening, away, reach, strangers }) {
  const lines = [
    `a new worker's script runs after ${opening.workerRunsAfterMs.median} ms (longest ${opening.workerRunsAfterMs.worst}), ` +
      `and its socket is open ${opening.openAfterMs.median} ms later (longest ${opening.openAfterMs.worst})`,
    `a connection with nothing else going on: ${opening.connectMs.median} ms (longest ${opening.connectMs.worst}); ` +
      `asked for while the UI thread was held for ${opening.heldFor}: ${opening.connectWhileHeldMs.join(", ")}, ` +
      `open ${opening.openAfterTheHoldMs.join(", ")} after it was let go`,
  ];
  for (const [what, one] of [
    ["the app in the background", away.background],
    [`the screen off (${away.screenOff.screen})`, away.screenOff],
  ]) {
    lines.push(
      `${what} for ${round(one.awayMs / 1000)} s: the socket ${one.closed ? `closed with ${one.closed.code}` : "stayed open"} and ` +
        `${one.stillAnswers ? "still answers" : "answers no more"}, ${one.unanswered} messages without an answer; longest wait of ` +
        `a message ${one.longestWaitMs} ms; longest time without a new one, from the worker ${one.workerQuietMs} ms, from the app ${one.appQuietMs}`,
    );
  }
  const ways = Object.keys(reach);
  lines.push("", `| From | Request | ${ways.join(" | ")} |`, `| --- | --- | ${ways.map(() => "---").join(" | ")} |`);
  for (const from of ["page", "worker", "a worker of the worker"]) {
    for (const name of Object.keys(reach[ways[0] ?? ""][from])) {
      lines.push(`| ${from} | ${name} | ${ways.map((way) => reach[way][from][name]).join(" | ")} |`);
    }
  }
  lines.push("");
  for (const [way, one] of Object.entries(reach)) {
    lines.push(
      `${way}: connections to another machine: ${js(one.reachedAnotherMachine)}`,
      `  the app was asked for: ${one.appWasAskedFor.join(", ") || "nothing"}`,
      `  the server heard: ${one.serverHeard.join("; ") || "nothing"}`,
    );
  }
  for (const [what, answer] of Object.entries(strangers))
    lines.push(`another program on the device, ${what}: ${answer}`);
  return lines;
}
