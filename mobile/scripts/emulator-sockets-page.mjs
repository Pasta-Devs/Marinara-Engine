// @ts-check
// What emulator-sockets.mjs runs in the socket probe's web view (SocketProbe.java): messages to and from a server of the
// app on 127.0.0.1 (SocketProbeServer.java says what it understands), timed as emulator-channels-page.mjs times the
// channels, a message every 20 ms. The page and its worker both load this one module and do the same jobs, which the
// script starts through `socketProbe` on the page. It imports nothing: the probe's web view serves no other file.

const EVERY_MS = 20;
const SMALL = 100;
const PIECE = 64 * 1024;
/** How long a request that nothing answers is waited for. */
const QUIET_MS = 3_000;
const encoder = new TextEncoder();
const decoder = new TextDecoder();
const scope = /** @type {any} */ (globalThis);
const inWorker = typeof scope.WorkerGlobalScope === "function" && scope instanceof scope.WorkerGlobalScope;
/** This script for a worker of a worker, at an address of its own, so the app's list of requests names it. */
const NESTED = "/probe.mjs?as=nested";
/** When this script began to run. */
const ran = Date.now();

/** @typedef {{ ws: string, http: string }} Server the probe's server: its two addresses, with the secret */
/** @typedef {number[][]} Times each message: when it was sent, and when it arrived */
/** @typedef {{ name: string, kind: "socket" | "fetch" | "image" | "worker", url?: string, tries?: Try[] }} Try `tries`: what a worker tries */

/** @param {number} ms */
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/** @param {string} url @returns {Promise<WebSocket>} */
const opened = (url) =>
  new Promise((resolve, reject) => {
    const socket = new WebSocket(url);
    socket.binaryType = "arraybuffer";
    socket.onopen = () => resolve(socket);
    socket.onclose = ({ code }) => reject(new Error(`The socket closed with ${code}`));
  });

/** The time a message starts with. @param {string | ArrayBuffer} data */
const timeOf = (data) =>
  Number(typeof data === "string" ? data.slice(0, 13) : decoder.decode(new Uint8Array(data, 0, 13)));

/**
 * Times a socket's messages of `size` bytes until stopped: one every `every` ms from here, which the app echoes with the
 * time it had it, and one every `every` ms from the app, for `ms`.
 * @param {WebSocket} socket @param {number} size @param {number} ms @param {number} every
 */
function timeSocket(socket, size, ms, every) {
  /** @type {{ up: Times, down: Times, sent: number, closed: { at: number, code: number } | null }} */
  const times = { up: [], down: [], sent: 0, closed: null };
  socket.onmessage = ({ data }) => {
    const now = Date.now();
    if (typeof data === "string" && data.startsWith("echo ")) times.up.push(data.split(" ").slice(1).map(Number));
    else times.down.push([timeOf(data), now]);
  };
  socket.onclose = ({ code }) => (times.closed = { at: Date.now(), code });
  socket.send(`push ${ms} ${size} ${every}`);
  const large = size > SMALL ? new Uint8Array(size) : null;
  const timer = setInterval(() => {
    if (socket.readyState !== WebSocket.OPEN) return;
    const now = String(Date.now());
    if (large) encoder.encodeInto(now, large);
    socket.send(large ?? now.padEnd(size));
    times.sent += 1;
  }, every);
  return { times, stop: () => clearInterval(timer) };
}

/** A POST whose answer comes in pieces, one every 20 ms. @param {string} http @param {number} ms */
async function timeStream(http, ms) {
  const { body } = await fetch(`${http}/stream?ms=${ms}`, { method: "POST" });
  /** @type {Times} */
  const pieces = [];
  let text = "";
  for (const reader = /** @type {ReadableStream<Uint8Array>} */ (body).getReader(); ;) {
    const { done, value } = await reader.read();
    if (done) return pieces;
    const now = Date.now();
    const times = (text + decoder.decode(value, { stream: true })).split(";");
    text = times.pop() ?? "";
    for (const sent of times) pieces.push([Number(sent), now]);
  }
}

/** Small POSTs, each 20 ms after the answer to the one before, there and back. @param {string} http @param {number} ms */
async function timeCalls(http, ms) {
  /** @type {Times} */
  const calls = [];
  for (const until = Date.now() + ms; Date.now() < until; await sleep(EVERY_MS)) {
    const asked = Date.now();
    await (await fetch(`${http}/call`, { method: "POST", body: String(asked).padEnd(SMALL) })).text();
    calls.push([asked, Date.now()]);
  }
  return calls;
}

/** The next text the app sends. @param {WebSocket} socket @returns {Promise<string>} */
const answered = (socket) =>
  new Promise((resolve, reject) => {
    socket.onmessage = ({ data }) => typeof data === "string" && resolve(data);
    socket.onclose = ({ code }) => reject(new Error(`The socket closed with ${code}`));
  });

/** The sockets that stay open from one part of the measurement to the next. @type {Map<string, WebSocket>} */
const kept = new Map();
/** The socket that was left running (`leave`). @type {(ReturnType<typeof timeSocket> & { socket: WebSocket }) | null} */
let left = null;

const jobs = {
  /** Everything there is to time here for `ms`, all at once. @param {Server} server @param {number} ms */
  async time({ ws, http }, ms) {
    const socket = async (/** @type {number} */ size) => {
      const name = `${ws} ${size}`;
      const one = kept.get(name) ?? (await opened(ws));
      kept.set(name, one);
      const { times, stop } = timeSocket(one, size, ms, EVERY_MS);
      await sleep(ms);
      stop();
      for (let waits = 0; times.up.length < times.sent && waits < 100; waits += 1) await sleep(50);
      return times;
    };
    const [small, large, stream, calls] = await Promise.all([
      socket(SMALL),
      socket(PIECE),
      inWorker ? timeStream(http, ms) : [],
      inWorker ? timeCalls(http, ms) : [],
    ]);
    return { small, large, stream, calls };
  },

  /** A new socket every 250 ms for `ms`: when it was asked for, and when it was open. @param {Server} server @param {number} ms */
  async openings({ ws }, ms) {
    /** @type {Array<Promise<number[]>>} */
    const all = [];
    for (const until = Date.now() + ms; Date.now() < until; await sleep(250)) {
      const asked = Date.now();
      all.push(opened(ws).then((socket) => (socket.close(), [asked, Date.now()])));
    }
    return Promise.all(all);
  },

  /** When this script ran and when its first socket was open. @param {Server} server */
  async first({ ws }) {
    const socket = await opened(ws);
    const open = Date.now();
    socket.close();
    return { ran, open };
  },

  /** How long `count` pieces of 64 KiB take, each way and by each means, in ms. @param {Server} server @param {number} count */
  async throughput({ ws, http }, count) {
    const bytes = count * PIECE;
    const whole = (/** @type {number} */ came) => {
      if (came !== bytes) throw new Error(`${came} bytes came in place of ${bytes}`);
    };
    const socket = await opened(ws);
    const piece = new Uint8Array(PIECE);
    let started = performance.now();
    const took = answered(socket);
    socket.send(`take ${count}`);
    for (let index = 0; index < count; index += 1) socket.send(piece);
    whole(Number((await took).split(" ")[1]));
    const socketUp = performance.now() - started;

    started = performance.now();
    await new Promise((resolve, reject) => {
      let came = 0;
      socket.onmessage = ({ data }) => (came += data.byteLength) >= bytes && resolve(came);
      socket.onclose = ({ code }) => reject(new Error(`The socket closed with ${code}`));
      socket.send(`send ${count}`);
    });
    const socketDown = performance.now() - started;
    socket.onclose = null;
    socket.close();

    const body = new Uint8Array(bytes);
    started = performance.now();
    whole(Number(await (await fetch(`${http}/take`, { method: "POST", body })).text()));
    const fetchUp = performance.now() - started;

    started = performance.now();
    const answer = await fetch(`${http}/send?bytes=${bytes}`, { method: "POST" });
    const reader = /** @type {ReadableStream<Uint8Array>} */ (answer.body).getReader();
    let came = 0;
    for (let next; !(next = await reader.read()).done;) came += next.value.byteLength;
    whole(came);
    return { socketUp, socketDown, fetchUp, fetchDown: performance.now() - started };
  },

  /** Leaves a socket running with a message each way every half second. @param {Server} server */
  async leave({ ws }) {
    const socket = await opened(ws);
    left = { ...timeSocket(socket, SMALL, 600_000, 500), socket };
  },
  /** What that socket did, with whether it still answers. Closes it. */
  async found() {
    if (!left) throw new Error("No socket was left running");
    const before = left.times.up.length;
    await sleep(2_000);
    const answers = left.times.up.length > before;
    left.stop();
    await sleep(500);
    const found = { ...left.times, answers };
    left.socket.close();
    return found;
  },

  /** Tries each request and says what became of it, or what in the content security policy refused it. @param {Try[]} tries */
  async reach(tries) {
    const from = inWorker ? scope : document;
    /** @type {Record<string, unknown>} */
    const found = {};
    for (const one of tries) {
      /** @type {(event: any) => void} */
      let refused = () => undefined;
      // The policy's refusal is told in an event of its own, and a socket it refused may never close.
      const refusal = new Promise((resolve) => {
        refused = ({ effectiveDirective }) => resolve(`refused by ${effectiveDirective}`);
        from.addEventListener("securitypolicyviolation", refused);
      });
      const outcome = attempt(one).then((answer) => Promise.race([refusal, sleep(50).then(() => answer)]));
      found[one.name] = await (one.kind === "worker"
        ? outcome
        : Promise.race([refusal, outcome, sleep(QUIET_MS).then(() => "no answer")]));
      from.removeEventListener("securitypolicyviolation", refused);
    }
    return found;
  },
};

/** @param {Try} one @returns {Promise<unknown>} */
function attempt({ kind, url = "", tries = [] }) {
  if (kind === "fetch") {
    return fetch(url, { method: "POST", body: "x" }).then(
      ({ status }) => `answered ${status}`,
      () => "failed",
    );
  }
  if (kind === "worker") {
    return startWorker(NESTED)
      .run("reach", tries)
      .catch(() => Object.fromEntries(tries.map(({ name }) => [name, "its script did not start"])));
  }
  return new Promise((resolve) => {
    if (kind === "image") {
      const image = new Image();
      image.onload = () => resolve("loaded");
      image.onerror = () => resolve("failed");
      image.src = url;
      return;
    }
    try {
      const socket = new WebSocket(url);
      socket.onopen = () => (socket.close(), resolve("open"));
      socket.onclose = () => resolve("failed");
    } catch (error) {
      resolve(`threw ${error instanceof Error ? error.name : error}`);
    }
  });
}

/** @typedef {keyof typeof jobs} Job */
/** This module as a worker, whose jobs are asked for by name. @param {string} url */
function startWorker(url) {
  const worker = new Worker(url, { type: "module" });
  /** @type {Array<(answer: { value?: any, error?: string }) => void>} */
  const waiting = [];
  worker.onmessage = ({ data }) => waiting.splice(data.id, 1, () => undefined)[0]?.(data);
  worker.onerror = (event) => {
    for (const settle of waiting) settle({ error: event.message || "The worker did not start" });
  };
  return {
    /** @param {Job} job @param {unknown[]} args @returns {Promise<any>} */
    run: (job, ...args) =>
      new Promise((resolve, reject) => {
        waiting.push(({ value, error }) => (error ? reject(new Error(error)) : resolve(value)));
        worker.postMessage({ id: waiting.length - 1, job, args });
      }),
    end: () => worker.terminate(),
  };
}

/** @type {Map<string, (...args: any[]) => Promise<unknown>>} */
const byName = new Map(Object.entries(jobs));
/** @param {string} job @param {any[]} args */
async function run(job, args) {
  const work = byName.get(job);
  if (typeof work !== "function") throw new Error(`There is no job named ${job}`);
  return work(...args);
}

if (inWorker) {
  scope.onmessage = async (/** @type {MessageEvent} */ { data }) => {
    try {
      scope.postMessage({ id: data.id, value: await run(data.job, data.args) });
    } catch (error) {
      scope.postMessage({ id: data.id, error: String(error) });
    }
  };
} else {
  const worker = startWorker(import.meta.url);
  scope.socketProbe = {
    page: (/** @type {Job} */ job, /** @type {any[]} */ ...args) => run(job, args),
    worker: worker.run,
    /** A new worker, from its start to its first open socket. @param {Server} server */
    async start(server) {
      const started = Date.now();
      const one = startWorker(import.meta.url);
      const { ran: running, open } = await one.run("first", server);
      one.end();
      return { ran: running - started, open: open - running };
    },
  };
}
