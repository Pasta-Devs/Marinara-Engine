// @ts-check
// The app's HTTP on the iPhone, for the Engine's core (#11270): the HostHttp object that
// packages/server/src/platform-web/host-http.ts describes, over the app's scheme (ios-app.mjs) and answered by
// ios/App/EngineCore/Sources/EngineCore/HostHttpPlugin.swift, which describes each call and its answer. The embedder of
// the core's page hands it over before the core loads:
//
//   provideHostHttp(openAppHttp(callApp));       callApp: takeApp() in ios-app.mjs
//
// A request is one call that stays open while its reply is read. Each piece of the reply is a call of its own, made
// when the core wants it, and the app reads the network only then.

/** @typedef {(address: string, options?: { body?: Uint8Array, signal?: AbortSignal }) => Promise<Response>} CallApp */
/** @typedef {{ address: string, family: 4 | 6 }} HostAddress */
/**
 * @typedef {object} HostHttpRequest
 * @property {string} url
 * @property {string} method
 * @property {Array<[string, string]>} headers
 * @property {Uint8Array | null} body
 * @property {string | null} connectTo
 * @property {number} headersTimeoutMs The core keeps it: the app has no time limit but connecting's.
 * @property {number} idleTimeoutMs The core keeps it too.
 * @property {AbortSignal} signal
 */
/**
 * @typedef {object} HostHttpResponse
 * @property {number} status
 * @property {string} statusText
 * @property {Array<[string, string]>} headers
 * @property {string | null} reachedAddress
 * @property {ReadableStream<Uint8Array> | null} body
 */
/**
 * @typedef {object} HostHttp
 * @property {(hostname: string) => Promise<HostAddress[]>} resolve
 * @property {(request: HostHttpRequest) => Promise<HostHttpResponse>} request
 */

/** The error of a call the app did not do. @param {Response} answer */
async function failure(answer) {
  if (answer.status !== 400) return new Error(`The app refused the call (${answer.status})`);
  const { code, message } = await answer.json();
  return Object.assign(new Error(message), code ? { code } : {});
}

/** @param {Record<string, string | number>} fields */
const query = (fields) =>
  Object.entries(fields)
    .map(([name, value]) => `${name}=${encodeURIComponent(value)}`)
    .join("&");

/**
 * The app's HTTP for this page.
 * @param {CallApp} callApp
 * @returns {HostHttp}
 */
export function openAppHttp(callApp) {
  return {
    async resolve(hostname) {
      const answer = await callApp(`http/resolve?${query({ name: hostname })}`);
      if (answer.status !== 200) throw await failure(answer);
      return answer.json();
    },

    async request({ url, method, headers, body, connectTo, signal }) {
      signal.throwIfAborted();
      const id = crypto.randomUUID();
      /** Aborting it stops the call that stands for the request, and with it the app's connection. */
      const call = new AbortController();
      /** @type {ReadableStreamDefaultController<Uint8Array> | undefined} */
      let stream;
      const onAbort = () => {
        call.abort(signal.reason);
        stream?.error(signal.reason);
      };
      const release = () => signal.removeEventListener("abort", onAbort);
      signal.addEventListener("abort", onAbort, { once: true });
      try {
        const fields = {
          id,
          url,
          method,
          headers: JSON.stringify(headers),
          ...(connectTo === null ? {} : { connectTo }),
          ...(body ? { length: body.byteLength } : {}),
        };
        const answer = await callApp(`http/request?${query(fields)}`, { body: body ?? undefined, signal: call.signal });
        if (answer.status !== 200) throw await failure(answer);
        const head = JSON.parse(decodeURIComponent(answer.headers.get("X-Marinara-Answer") ?? ""));
        if (!head.body) {
          release();
          return { ...head, body: null };
        }
        return {
          ...head,
          body: new ReadableStream(
            {
              start(controller) {
                stream = controller;
              },
              async pull(controller) {
                const piece = await callApp(`http/read?${query({ id })}`, { signal: call.signal });
                if (piece.status === 200) return controller.enqueue(new Uint8Array(await piece.arrayBuffer()));
                release();
                if (piece.status !== 204) throw await failure(piece);
                controller.close();
              },
              cancel(reason) {
                release();
                call.abort(reason);
              },
            },
            { highWaterMark: 1 },
          ),
        };
      } catch (error) {
        release();
        throw error;
      }
    },
  };
}
