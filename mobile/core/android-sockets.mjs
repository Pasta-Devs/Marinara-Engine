// @ts-check
// The core's end of the Android app's sockets (#11270). The relay, the files and the HTTP each get a WebSocket from the
// core's worker to the app's own server on 127.0.0.1 (android/.../CoreSockets.java), which passes neither the app's UI
// thread nor the main thread that the app's web views share, so that a reply, a save or a picture does not wait for the
// screen. What a channel carries is the same as over the object the web view gives the page.
//
// The page asks the app for the server's port and a secret (askForSockets), over the files' object, which answers that
// page alone, and passes them to its worker (core-hop.mjs). The worker opens the three sockets before it loads the core
// (openSockets) and keeps them: opening one waits for the app's UI thread, a message on an open one does not. The first
// message on each is the secret; the app answers it with a word, and the channel begins after that. The secret goes in
// no address and in no log.
//
// A socket that does not open leaves its channel on the page's path, as before there were sockets: through the page and
// its object. A socket that closes later moves its channel there for good, and what was in flight ends like this:
// - the relay: every request in flight fails, as when a page goes away, and the core says hello again over the page's
//   port (core-hop.mjs). A change that the core had made stays made;
// - the HTTP: every request in flight fails as a dropped connection does (UND_ERR_SOCKET). None is sent again, since
//   the provider may have had it;
// - the files: the call in flight is not lost and not made twice. The app says whether it ran (`moved` in
//   device-files.mjs), and only one that did not run, or a read, is made again over the page's path. Later calls wait
//   for that, so they still take effect in the order they were made.
import { openAppFiles } from "./device-files.mjs";
import { createHostHttp } from "../connect/host-http.mjs";

/**
 * @typedef {import("./device-files.mjs").Channel} Channel
 * @typedef {import("./device-files.mjs").AppFiles} AppFiles
 * @typedef {import("./core-hop.mjs").HandOver} HandOver
 * @typedef {{ port: number, secret: string }} Invitation
 * @typedef {{ relay: Channel | null, files: Channel | null, http: Channel | null }} Sockets each is null when it did not open
 */

const NAMES = /** @type {const} */ (["relay", "files", "http"]);
/** How long a socket may take to open. The app's UI thread opens it, and may be busy as the app starts. */
const OPEN_MS = 10_000;
/** The id of the page's question, which no file call has (device-files.mjs counts from 1). */
const QUESTION = 0;
/** The file calls that change nothing, so that one which ran without an answer is made again for what it reads. */
const READS = new Set(["list", "read", "readPart"]);

/**
 * Asks the app for its sockets, on the page. Resolves with null when the app has no server for them. Asking ends the
 * sockets that an earlier page opened.
 * @param {Channel} files the files' object @returns {Promise<Invitation | null>}
 */
export function askForSockets(files) {
  return new Promise((resolve) => {
    let answered = false;
    files.addEventListener("message", ({ data }) => {
      if (answered || typeof data !== "string" || !data.startsWith("{")) return;
      const { id, port, secret } = JSON.parse(data);
      if (id !== QUESTION) return;
      answered = true;
      resolve(port ? { port, secret } : null);
    });
    files.postMessage(JSON.stringify({ id: QUESTION, op: "sockets" }));
  });
}

/** Opens the three sockets, all at once. Never rejects. @param {Invitation} invitation @returns {Promise<Sockets>} */
export async function openSockets({ port, secret }) {
  const opened = await Promise.all(
    NAMES.map((name) =>
      openSocket(`ws://127.0.0.1:${port}/${name}`, secret).catch((/** @type {Error} */ error) => {
        console.warn(`The core's ${name} goes through its page: ${error.message}`);
        return null;
      }),
    ),
  );
  const [relay = null, files = null, http = null] = opened;
  return { relay, files, http };
}

/**
 * One socket the app has let in, as the channel its messages travel on.
 * @param {string} address @param {string} secret @returns {Promise<Channel>}
 */
export function openSocket(address, secret) {
  return new Promise((resolve, reject) => {
    const socket = new WebSocket(address);
    socket.binaryType = "arraybuffer";
    const refuse = (/** @type {string} */ why) => {
      clearTimeout(timer);
      socket.close();
      reject(new Error(`its socket ${why}`));
    };
    const timer = setTimeout(() => refuse(`did not open in ${OPEN_MS / 1000} seconds`), OPEN_MS);
    socket.addEventListener("open", () => socket.send(secret));
    socket.addEventListener("close", ({ code }) => refuse(`closed with ${code}`));
    socket.addEventListener(
      "message",
      () => {
        clearTimeout(timer);
        resolve({
          postMessage: (message) => socket.send(message),
          addEventListener(type, listener) {
            // A listener that comes after the socket closed hears of it all the same.
            if (type === "close" && socket.readyState === WebSocket.CLOSED) queueMicrotask(() => listener({}));
            else socket.addEventListener(type, listener);
          },
        });
      },
      { once: true },
    );
  });
}

/**
 * The hand-over with the files and the HTTP over their sockets, and over the page's again once a socket has closed.
 * @param {HandOver} handOver what the page handed over @param {Sockets} sockets @returns {Promise<HandOver>}
 */
export async function overSockets(handOver, { files, http }) {
  return {
    ...handOver,
    files: files ? await filesOverSocket(files, /** @type {AppFiles} */ (handOver.files)) : handOver.files,
    http: http ? httpOverSocket(http, handOver.http) : handOver.http,
  };
}

/**
 * The app's files over a socket, and over `page` from its close on.
 * @param {Channel} socket @param {AppFiles} page @returns {Promise<import("./device-files.mjs").DeviceFileBackend>}
 */
export async function filesOverSocket(socket, page) {
  /** @type {any} */
  let over;
  try {
    over = await openAppFiles({ channel: socket });
  } catch {
    // It closed before its first call.
    return page;
  }
  /** The last call over the page, which the next one waits for. @type {Promise<unknown>} */
  let last = Promise.resolve();
  /** @param {() => Promise<any>} work */
  const inTurn = (work) => {
    const done = last.then(work);
    last = done.catch(() => undefined);
    return done;
  };
  /** @param {string} op @returns {(...args: any[]) => Promise<any>} */
  const call =
    (op) =>
    async (...args) => {
      const overPage = () => /** @type {any} */ (page)[op](...args);
      if (over === page) return inTurn(overPage);
      try {
        return await over[op](...args);
      } catch (error) {
        const { unanswered } = /** @type {{ unanswered?: number }} */ (error);
        if (unanswered === undefined) throw error;
        over = page;
        return inTurn(async () => {
          // Rejects as the call did, when it ran and was refused.
          if ((await page.moved(unanswered)) && !READS.has(op)) return;
          return overPage();
        });
      }
    };
  return {
    list: call("list"),
    read: call("read"),
    readPart: call("readPart"),
    write: call("write"),
    writePart: call("writePart"),
    setSize: call("setSize"),
    sync: call("sync"),
    remove: call("remove"),
    rename: call("rename"),
    copy: call("copy"),
    makeFolder: call("makeFolder"),
  };
}

/**
 * The app's HTTP over a socket, and over `page` from its close on.
 * @param {Channel} socket @param {HandOver["http"]} page @returns {HandOver["http"]}
 */
export function httpOverSocket(socket, page) {
  /** @type {HandOver["http"]} */
  let over = createHostHttp({ channel: socket });
  socket.addEventListener("close", () => (over = page));
  return {
    resolve: (hostname) => over.resolve(hostname),
    request: (request) => over.request(request),
  };
}
