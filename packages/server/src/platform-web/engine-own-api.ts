// The Engine's own API for a package's phone file (#11270). Some packages reach routes that have no host function (image
// generation by connection id, connections, lorebooks) the way any program on a computer does: with fetch, at
// http://127.0.0.1:<PORT>. On a phone nothing listens there, so the fetch a phone file gets (capability-runtime-
// snapshots.ts hands it packageFetch) answers a request to that address inside the core, through the same function that
// answers the app's relay (core-entry.ts's handleRelayed()). Every other request goes out through the app's HTTP, and
// the Engine's own code never gets this fetch.
//
// The request has the trust of a computer's request from 127.0.0.1 and no more. It arrives from 127.0.0.1, with the
// headers the package gave, what Node's fetch adds to them and the Host of its URL, and passes the checks a computer
// runs on its port: the Host, the address allowlist, the login, the cross-site check and a route's own privileged gate.
// It starts outside the package's async context, as a request over a socket does: a route it calls does not hold the
// chat lock or the storage transaction the package is in. Before the core answers requests, and once it closes, it
// fails as on a computer whose Engine does not listen.
//
// ponytail: it matches an address. A package that reaches the Engine another way is not covered: a WebSocket, a
// redirect from another server, the phone's address on its network. Upgrade path: host functions for those routes, as
// api.runtime has them for others.
import { getPort } from "../config/runtime-config.js";
import type { Core } from "../core-entry.js";
import { runOutsideFrames } from "./async-frame.js";
import { fetchAsNode, type HostHttpResponse, type OwnServer } from "./host-http.js";

const LOOPBACK_HOSTS = new Set(["127.0.0.1", "localhost", "[::1]"]);
/** What Node's fetch sets itself, whatever the caller gave. */
const SET_BY_FETCH = new Set(["host", "content-length", "transfer-encoding"]);

const streamOf = (bytes: Uint8Array | null) =>
  bytes &&
  new ReadableStream<Uint8Array>({
    start(controller) {
      controller.enqueue(bytes);
      controller.close();
    },
  });

let handleRelayed: Core["handleRelayed"] | undefined;

/** Hands over what answers a request, once the core answers them, and takes it back as the core stops. */
export function provideEngineApi(answer: Core["handleRelayed"] | undefined): void {
  handleRelayed = answer;
}

const engine: OwnServer = {
  // https as well: with a certificate set, a computer's Engine answers there and packages ask there (SSL_CERT, SSL_KEY).
  // Nothing here travels, and the route sees a plain local request whichever was written.
  answers: ({ protocol, hostname, port }) =>
    (protocol === "http:" || protocol === "https:") &&
    LOOPBACK_HOSTS.has(hostname) &&
    Number(port || (protocol === "https:" ? 443 : 80)) === getPort(),
  async request({ url, method, headers: given, body, signal }) {
    const { host, pathname, search } = new URL(url);
    const answerRequest = handleRelayed;
    if (!answerRequest) {
      throw Object.assign(new Error(`connect ECONNREFUSED ${host}`), { code: "ECONNREFUSED" });
    }
    const headers = given.filter(([name]) => !SET_BY_FETCH.has(name));
    headers.push(["host", host]);
    if (body || ["POST", "PUT", "PATCH"].includes(method)) {
      headers.push(["content-length", String(body?.byteLength ?? 0)]);
    }
    const sent = { method, path: pathname + search, headers, body: streamOf(body), signal };
    return runOutsideFrames(async (): Promise<HostHttpResponse> => {
      const answer = await answerRequest(sent);
      // An answer of a known length is read here, so one the package looks at the status of and never reads is over. A
      // streamed one arrives as the route sends it.
      const whole = answer.body && answer.headers.some(([name]) => name === "content-length");
      const read = whole ? streamOf(new Uint8Array(await new Response(answer.body).arrayBuffer())) : answer.body;
      return { ...answer, body: read, reachedAddress: null };
    });
  },
};

/** The fetch a package's phone file gets: the Engine itself for its own address, the app's HTTP for every other. */
export const packageFetch: typeof globalThis.fetch = (input, init) => fetchAsNode(input, init, engine);
