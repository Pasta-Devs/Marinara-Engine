// platform/http-client.ts for the phone build (#11270): the same address rules (utils/outbound-http.ts) on the app's
// native HTTP (host-http.ts). The app resolves names and makes one exchange at a time; the rules check every address,
// pin each request to a checked one and follow redirects here, as on a computer.
//
// What differs from the computer, by design:
// - agentOptions' headersTimeout and bodyTimeout become the app's two time limits (host-http.ts), with undici's five
//   minutes when they are not set. undici's other options (connections, TLS, pipelining) have no equivalent and are
//   ignored, as is keepAliveInitialDelayMs: neither phone's app sends TCP keepalive probes, so a server that goes
//   away without closing the connection is noticed only when one of those two time limits passes;
// - there is no env proxy, so a remote hop's redirect to a name that does not resolve here is always refused;
// - `localhost` connects to 127.0.0.1 only, where llama.cpp and KoboldCPP listen by default (#7513). A computer also
//   tries ::1 when 127.0.0.1 refuses, so a server that listens on ::1 alone answers there and not here;
// - a caller's own undici dispatcher, createDispatcher() and the WebSocket with headers (SwarmUI) refuse with the
//   build's not-available error;
// - the notices fetch is a plain fetch through the app, with redirects refused and its time limit. On a computer it
//   resolves the name with c-ares so a stalled getaddrinfo cannot hold process.exit() (notices-host-lookup.ts); a
//   phone app has no process exit to hold, and the app's resolver runs off the web view's thread;
// - a compressed body is decoded here for gzip only.
// ponytail: Brotli and Zstandard bodies stay as they came, as on a computer when decoding fails. A web view's
// DecompressionStream reads "brotli" on Safari and iOS 18.4 and later and "zstd" nowhere, per MDN's compatibility data
// read on 2026-12-22, and it answers later where these callers need the bytes at once. The core asks for identity
// encoding when it decodes, and the app decodes what it asks for itself, so only a server that ignores both is left.
// Upgrade path: a decoder package, or an async decode where DecompressionStream has the format.
import type * as Platform from "../platform/http-client.js";
import { crc32Buffer } from "../utils/crc32.js";
import { ipToBytes } from "../utils/ip-cidr.js";
import {
  DEFAULT_MAX_RESPONSE_BYTES,
  PUBLIC_HTTPS_ONLY,
  decodePossiblyCompressedBodyWith,
  guardedFetch,
  isIpLiteral,
  normalizeHostnameForAddress,
  validateOutboundUrlWith,
  type Decoders,
  type OutboundTransport,
  type ResolvedAddress,
} from "../utils/outbound-http.js";
import { NODE_FETCH_TIME_LIMIT_MS, hostFetch, readHostHttp, requestParts, sendThroughHost } from "./host-http.js";
import { refuse } from "./not-available.js";
import type { WebVersionOf } from "./shape.js";
import type * as Web from "./http-client.js";
import { inflateRawSync } from "./zlib.js";

export type Shape = WebVersionOf<typeof Web, typeof Platform>;

export {
  PUBLIC_HTTPS_ONLY,
  isAllowedResponseContentType,
  normalizeLoopbackUrl,
  requestHeadersWithDefaultUserAgent,
  requestHeadersWithIdentityEncoding,
} from "../utils/outbound-http.js";

/** The name's addresses from the app, as Node's lookup gives them: a name with none fails as getaddrinfo fails. */
async function lookupAddresses(hostname: string): Promise<ResolvedAddress[]> {
  const records = (await readHostHttp().resolve(hostname)).flatMap(({ address }) => {
    const bytes = typeof address === "string" ? ipToBytes(address) : null;
    return bytes ? [{ address, family: (address.includes(":") ? 6 : 4) as 4 | 6 }] : [];
  });
  if (records.length > 0) return records;
  throw Object.assign(new Error(`getaddrinfo ENOTFOUND ${hostname}`), { code: "ENOTFOUND", hostname });
}

const endOfData = () => Object.assign(new Error("unexpected end of file"), { code: "Z_BUF_ERROR" });

/**
 * A gzip member (RFC 1952) inflated by the zlib stand-in and checked as Node checks it: its header, the CRC-32 and the
 * length of what comes out.
 * ponytail: one member only; Node also reads members joined one after another, which servers do not send.
 */
function gunzip(data: Buffer, maxBytes: number): Buffer {
  if (data.length < 18 || data[2] !== 8) throw endOfData();
  const flags = data[3]!;
  let at = 10;
  const afterText = (from: number) => {
    const end = data.indexOf(0, from);
    if (end < 0) throw endOfData();
    return end + 1;
  };
  if (flags & 4) at += 2 + (data[at]! | (data[at + 1]! << 8));
  if (flags & 8) at = afterText(at);
  if (flags & 16) at = afterText(at);
  if (flags & 2) at += 2;
  if (at > data.length - 8) throw endOfData();
  const output = inflateRawSync(data.subarray(at, data.length - 8), maxBytes);
  const view = new DataView(data.buffer, data.byteOffset, data.byteLength);
  if (
    view.getUint32(data.length - 8, true) !== crc32Buffer(output) ||
    view.getUint32(data.length - 4, true) !== output.length
  ) {
    throw Object.assign(new Error("incorrect data check"), { code: "Z_DATA_ERROR" });
  }
  return output;
}

const DECODERS: Decoders = { gzip: gunzip };

/** The app's HTTP as safeFetch's transport, with the two time limits for this call. */
function appTransport(headersTimeoutMs: number, idleTimeoutMs: number): OutboundTransport {
  return {
    resolve: lookupAddresses,
    decoders: DECODERS,
    sendsUnresolvedNames: () => false,
    open(url, addresses, original) {
      // A checked request goes to the first allowed address; an IP literal to itself. A local URL whose name did not
      // resolve here is left to the app, as Node leaves it to its own lookup, and its address counts as unknown.
      const literal = isIpLiteral(url.hostname) ? normalizeHostnameForAddress(url.hostname) : null;
      const connectTo = addresses ? (addresses[0]?.address ?? null) : literal;
      return {
        async send(init) {
          if (addresses && connectTo === null) {
            throw new Error(`Refused to fetch ${original}: hostname '${url.hostname}' did not resolve to any address.`);
          }
          const parts = await requestParts(url, init);
          const { response } = await sendThroughHost({
            url,
            parts,
            connectTo,
            headersTimeoutMs,
            idleTimeoutMs,
            signal: init.signal,
          });
          return response;
        },
        reachedAddress: () => (addresses ? (connectTo ?? undefined) : undefined),
        close: async () => undefined,
      };
    },
  };
}

/** undici's reading of a time limit: unset is its default, 0 is none. */
const timeLimit = (value: number | null | undefined) => (value == null ? NODE_FETCH_TIME_LIMIT_MS : value);

export const validateOutboundUrl: typeof Platform.validateOutboundUrl = (url, policy = {}) =>
  validateOutboundUrlWith(lookupAddresses, url, policy);

export const safeFetch: typeof Platform.safeFetch = async (url, options = {}) => {
  const { agentOptions, keepAliveInitialDelayMs: _keptAliveByThePhone, dispatcher, ...rest } = options;
  if (dispatcher) refuse("A custom HTTP dispatcher");
  const limits = agentOptions as { headersTimeout?: number | null; bodyTimeout?: number | null } | undefined;
  const transport = appTransport(timeLimit(limits?.headersTimeout), timeLimit(limits?.bodyTimeout));
  return guardedFetch(transport, url, rest);
};

export const decodePossiblyCompressedBody: typeof Platform.decodePossiblyCompressedBody = (
  buffer,
  maxBytes = DEFAULT_MAX_RESPONSE_BYTES,
) => decodePossiblyCompressedBodyWith(DECODERS, buffer, maxBytes);

export const publicHttpsFetch: typeof Platform.publicHttpsFetch = (url, init, maxResponseBytes) =>
  safeFetch(url, { ...init, policy: PUBLIC_HTTPS_ONLY, maxResponseBytes, decodeCompressedResponse: true });

export const withNoticesResponse: typeof Platform.withNoticesResponse = async (url, timeoutMs, read) => {
  const response = await hostFetch(url, { redirect: "error", signal: AbortSignal.timeout(timeoutMs) });
  await read(response);
};

export const createDispatcher: typeof Platform.createDispatcher = () => refuse("A custom HTTP dispatcher");

export const openWebSocketWithHeaders: typeof Platform.openWebSocketWithHeaders = () =>
  refuse("A WebSocket with custom headers");
