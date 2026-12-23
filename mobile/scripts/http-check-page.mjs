// @ts-check
// The page's half of the check of the app's HTTP (http-check-cases.mjs has the cases): what the core's page does with
// the HostHttp object under test, and what it reports of it. It imports nothing and uses nothing outside itself, so a
// check can load it as a module or run its text in a page.

/** @typedef {import("../core/ios-http.mjs").HostHttp} HostHttp */
/** @typedef {import("../core/ios-http.mjs").HostHttpResponse} HostHttpResponse */
/**
 * @typedef {object} Ask a request the page makes
 * @property {string} url
 * @property {string} [method]
 * @property {Array<[string, string]>} [headers]
 * @property {string | null} [connectTo]
 * @property {string} [body] its text
 * @property {number} [bodySize] or a body of this many bytes of the pattern
 */

/** @param {HostHttp} http */
export function httpPage(http) {
  /** @param {Uint8Array<ArrayBuffer>} bytes */
  const hash = async (bytes) =>
    [...new Uint8Array(await crypto.subtle.digest("SHA-256", bytes))]
      .map((byte) => byte.toString(16).padStart(2, "0"))
      .join("");
  /** The server's pattern (http-check-server.mjs). @param {number} size */
  const pattern = (size) => Uint8Array.from({ length: size }, (_, index) => (index * 7 + 3) & 255);
  /** @param {any} error */
  const failed = (error) => ({
    error: { name: error?.name, message: String(error?.message), code: error?.code ?? null },
  });

  /**
   * @typedef {object} Running
   * @property {AbortController} controller
   * @property {Promise<unknown>} [settled] ends when the request answers or fails
   * @property {ReadableStreamDefaultReader<Uint8Array>} [reader]
   * @property {number} read bytes of the body read so far
   * @property {ReturnType<typeof failed>} [outcome]
   */
  /** @type {Map<string, Running>} */
  const running = new Map();
  /** @param {string} name */
  const readerOf = (name) => {
    const entry = running.get(name);
    if (!entry?.reader) throw new Error(`${name} has no body`);
    return { entry, reader: entry.reader };
  };

  /** @param {Ask} ask @param {AbortSignal} signal */
  const send = async (ask, signal) => {
    const body =
      ask.bodySize !== undefined ? pattern(ask.bodySize) : ask.body ? new TextEncoder().encode(ask.body) : null;
    const sentSha256 = body && (await hash(body));
    const askedAt = Date.now();
    const response = await http.request({
      url: ask.url,
      method: ask.method ?? "GET",
      headers: ask.headers ?? [],
      body,
      connectTo: ask.connectTo ?? null,
      headersTimeoutMs: 0,
      idleTimeoutMs: 0,
      signal,
    });
    return { response, sentSha256, askedAt, headMs: Date.now() - askedAt };
  };
  /** @param {HostHttpResponse} response */
  const head = ({ body, ...rest }) => ({ ...rest, hasBody: body !== null });

  return {
    /** The page's clock. */
    now: () => Date.now(),

    /** One request, read to its end: its head, its body's size and hash, and when each short piece came. @param {Ask} ask */
    async fetch(ask) {
      const started = Date.now();
      /** @type {Record<string, unknown>} */
      let result = {};
      /** @type {Uint8Array[]} */
      const pieces = [];
      let size = 0;
      try {
        const { response, sentSha256, askedAt, headMs } = await send(ask, new AbortController().signal);
        result = { ...head(response), sentSha256, askedAt, headMs };
        const arrivals = [];
        const reader = response.body?.getReader();
        while (reader) {
          const { done, value } = await reader.read();
          if (done) break;
          pieces.push(value);
          size += value.byteLength;
          if (value.byteLength < 4096) arrivals.push({ at: Date.now(), text: new TextDecoder().decode(value) });
        }
        const ms = Date.now() - askedAt;
        const all = new Uint8Array(size);
        let at = 0;
        for (const piece of pieces) {
          all.set(piece, at);
          at += piece.byteLength;
        }
        return {
          ...result,
          ms,
          size,
          sha256: await hash(all),
          text: size < 200_000 ? new TextDecoder().decode(all) : null,
          pieces: pieces.length,
          largest: Math.max(0, ...pieces.map((piece) => piece.byteLength)),
          arrivals: ask.url.includes("/stream") ? arrivals : undefined,
        };
      } catch (error) {
        return { ...result, ...failed(error), size, pieces: pieces.length, ms: Date.now() - started };
      }
    },

    /** The time to the headers of `count` requests, one after another, in milliseconds. @param {Ask} ask @param {number} count */
    async times(ask, count) {
      const times = [];
      for (let index = 0; index < count; index += 1) {
        const start = performance.now();
        const { response } = await send(ask, new AbortController().signal);
        times.push(performance.now() - start);
        await response.body?.cancel();
      }
      return times;
    },

    /** Starts a request and keeps it under `name`. Resolves once it answers or fails, or at once with `wait` false. @param {string} name @param {Ask} ask */
    async start(name, ask, wait = true) {
      /** @type {Running} */
      const entry = { controller: new AbortController(), read: 0 };
      running.set(name, entry);
      const answer = send(ask, entry.controller.signal).then(
        ({ response }) => {
          entry.reader = response.body?.getReader();
          return head(response);
        },
        (error) => (entry.outcome = failed(error)),
      );
      entry.settled = answer;
      return wait ? answer : true;
    },

    /** How a started request failed, once it has. @param {string} name */
    async outcome(name) {
      await running.get(name)?.settled;
      return running.get(name)?.outcome ?? null;
    },

    /** @param {string} name */
    abort(name) {
      running.get(name)?.controller.abort();
      return true;
    },

    /** Reads pieces of a started request's body. @param {string} name @param {number} count */
    async read(name, count) {
      const { entry, reader } = readerOf(name);
      const texts = [];
      for (let index = 0; index < count; index += 1) {
        const { done, value } = await reader.read();
        if (done) break;
        entry.read += value.byteLength;
        texts.push(new TextDecoder().decode(value));
      }
      return texts;
    },

    /** @param {string} name */
    async cancel(name) {
      await readerOf(name).reader.cancel();
      return true;
    },

    /** Reads the rest of a started body; resolves with the error that ends it, if one does. @param {string} name */
    async readToEnd(name) {
      const { entry, reader } = readerOf(name);
      try {
        for (;;) {
          const { done, value } = await reader.read();
          if (done) return { read: entry.read };
          entry.read += value.byteLength;
        }
      } catch (error) {
        return { read: entry.read, ...failed(error) };
      }
    },

    /** Reads a started body one piece at a time with a wait after each, then cancels it. @param {string} name @param {number} seconds @param {number} gapMs */
    async slowRead(name, seconds, gapMs) {
      const { entry, reader } = readerOf(name);
      const end = Date.now() + seconds * 1000;
      let pieces = 0;
      let largest = 0;
      while (Date.now() < end) {
        const { done, value } = await reader.read();
        if (done) break;
        pieces += 1;
        largest = Math.max(largest, value.byteLength);
        entry.read += value.byteLength;
        await new Promise((resolve) => setTimeout(resolve, gapMs));
      }
      await reader.cancel();
      return { read: entry.read, pieces, largest };
    },

    /** @param {string} name */
    async resolve(name) {
      try {
        return { addresses: await http.resolve(name) };
      } catch (error) {
        return failed(error);
      }
    },
  };
}
