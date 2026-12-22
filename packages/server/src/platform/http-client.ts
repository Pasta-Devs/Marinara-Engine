// The outbound requests' Node transport (#11270): Node's DNS lookup, undici's agents with a lookup pinned to the
// checked address, Node's env proxy and Node's fetch. The rules they follow are in utils/outbound-http.ts, shared with
// the phone build's transport (platform-web/http-client.ts).
import { promises as dns } from "node:dns";
import { brotliDecompressSync, gunzipSync, zstdDecompressSync } from "node:zlib";
import { Agent, Dispatcher1Wrapper, EnvHttpProxyAgent, WebSocket, type Dispatcher } from "undici";
import { createNoticesHostLookup } from "./notices-host-lookup.js";
import {
  DEFAULT_MAX_RESPONSE_BYTES,
  PUBLIC_HTTPS_ONLY,
  decodePossiblyCompressedBodyWith,
  guardedFetch,
  isLocalhostName,
  isLoopbackHostname,
  validateOutboundUrlWith,
  type Decoders,
  type GuardedFetchOptions,
  type OutboundTransport,
  type OutboundUrlPolicy,
  type ResolvedAddress,
} from "../utils/outbound-http.js";

export {
  PUBLIC_HTTPS_ONLY,
  isAllowedResponseContentType,
  normalizeLoopbackUrl,
  requestHeadersWithDefaultUserAgent,
  requestHeadersWithIdentityEncoding,
  type OutboundUrlPolicy,
  type OutboundUrlPolicyError,
} from "../utils/outbound-http.js";

type AgentOptions = ConstructorParameters<typeof Agent>[0];

export interface SafeFetchOptions extends GuardedFetchOptions {
  agentOptions?: Omit<AgentOptions, "connect">;
  /** Start TCP keepalive probes after this many idle milliseconds without exposing custom DNS/connect hooks. */
  keepAliveInitialDelayMs?: number;
  dispatcher?: unknown;
}

async function lookupAddresses(hostname: string): Promise<ResolvedAddress[]> {
  const records = await dns.lookup(hostname, { all: true, verbatim: true });
  return records.flatMap((record) =>
    record.family === 4 || record.family === 6 ? [{ address: record.address, family: record.family }] : [],
  );
}

const DECODERS: Decoders = {
  gzip: (body, maxBytes) => gunzipSync(body, { maxOutputLength: maxBytes }),
  br: (body, maxBytes) => brotliDecompressSync(body, { maxOutputLength: maxBytes }),
  zstd: (body, maxBytes) => zstdDecompressSync(body, { maxOutputLength: maxBytes }),
};

export async function validateOutboundUrl(url: string | URL, policy: OutboundUrlPolicy = {}): Promise<URL> {
  return validateOutboundUrlWith(lookupAddresses, url, policy);
}

/**
 * Node sends its own fetch through HTTP(S)_PROXY when NODE_USE_ENV_PROXY=1 or --use-env-proxy is set, but a
 * dispatcher passed to fetch replaces that global one, so provider calls skipped the proxy (#7652). Follow the same
 * switch. NO_PROXY hosts and this machine's own addresses keep the plain agent, with its pinned address.
 */
function usesEnvProxy(): boolean {
  return (
    (process.env.NODE_USE_ENV_PROXY === "1" ||
      [...process.execArgv, ...(process.env.NODE_OPTIONS ?? "").split(/\s+/)].includes("--use-env-proxy")) &&
    Boolean(process.env.HTTPS_PROXY || process.env.https_proxy || process.env.HTTP_PROXY || process.env.http_proxy)
  );
}

/**
 * An Agent for `hostname`, or an EnvHttpProxyAgent when Node's env proxy is on (see usesEnvProxy). `proxyTls` is used
 * only for the connection to the proxy. Throws when the env proxy URL is malformed.
 */
export function createDispatcher(
  hostname: string,
  options: AgentOptions & Pick<EnvHttpProxyAgent.Options, "proxyTls">,
): Dispatcher {
  if (!usesEnvProxy() || isLoopbackHostname(hostname)) return new Agent(options);
  // A proxied request tunnels through the proxy, which looks up the name itself, so `connect` only reaches NO_PROXY
  // hosts. The address check still runs first, but cannot pin what the proxy connects to (the same as Node's own
  // fetch), because local DNS behind a proxy may be filtered. Keep the keepalive on the socket to the proxy.
  const keepAliveInitialDelay =
    typeof options?.connect === "object" ? options.connect.keepAliveInitialDelay : undefined;
  return new EnvHttpProxyAgent({
    ...options,
    // Preserve CONNECT tunnels for HTTP providers rather than Undici 8's forward-proxy default.
    proxyTunnel: true,
    ...(keepAliveInitialDelay ? { proxyTls: { ...options.proxyTls, keepAliveInitialDelay } } : {}),
  });
}

/** Keep the dispatcher alive until the route finishes reading the response body. */
export async function withNoticesResponse(
  url: string,
  timeoutMs: number,
  read: (response: Response) => Promise<void>,
): Promise<void> {
  const hostLookup = createNoticesHostLookup();
  let dispatcher: Dispatcher | undefined;
  try {
    const { lookup } = hostLookup;
    // Direct and NO_PROXY requests use connect. For a tunnel, proxyTls resolves the proxy's own name.
    dispatcher = createDispatcher(URL.parse(url)?.hostname ?? "", { connect: { lookup }, proxyTls: { lookup } });
    const res = await fetch(url, {
      redirect: "error",
      signal: AbortSignal.timeout(timeoutMs),
      // Node's bundled fetch still uses legacy handlers (see safeFetch).
      dispatcher: new Dispatcher1Wrapper(dispatcher),
    } as unknown as RequestInit);
    await read(res);
  } finally {
    hostLookup.cancel();
    void dispatcher?.destroy().catch(() => undefined);
  }
}

export function openWebSocketWithHeaders(url: URL, headers: Record<string, string>): WebSocket {
  return new WebSocket(url, { headers });
}

/**
 * The transport for one safeFetch call: undici agents with `agentOptions` and the TCP keepalive delay, or the caller's
 * own `dispatcher`, which resolves names itself, so the address its hop reached is unknown.
 */
function nodeTransport(
  agentOptions: Omit<AgentOptions, "connect"> | undefined,
  keepAliveInitialDelayMs: number | undefined,
  callerDispatcher: unknown,
): OutboundTransport {
  const send = (url: URL, init: RequestInit, dispatcher: unknown) =>
    fetch(url, { ...init, dispatcher } as unknown as RequestInit);
  return {
    resolve: lookupAddresses,
    decoders: DECODERS,
    // A remote hop's unresolved name is left to an env proxy, which looks names up itself; never through a caller's
    // own dispatcher (see validateRemoteHopTarget).
    sendsUnresolvedNames: () => !callerDispatcher && usesEnvProxy(),
    open(url, addresses, original) {
      if (callerDispatcher) {
        return {
          send: (init) => send(url, init, callerDispatcher),
          reachedAddress: () => undefined,
          close: async () => undefined,
        };
      }
      if (!addresses) {
        // Not pinned: an IP literal, or a local URL whose name did not resolve here (an env proxy may still reach it).
        const dispatcher =
          agentOptions || keepAliveInitialDelayMs
            ? createDispatcher(url.hostname, {
                ...(agentOptions ?? {}),
                ...(keepAliveInitialDelayMs ? { connect: { keepAliveInitialDelay: keepAliveInitialDelayMs } } : {}),
              })
            : undefined;
        return {
          // Node's bundled fetch still uses legacy handlers.
          send: (init) => send(url, init, dispatcher ? new Dispatcher1Wrapper(dispatcher) : undefined),
          reachedAddress: () => undefined,
          close: async () => dispatcher?.close(),
        };
      }
      const connected: { address?: string } = {};
      let used = false;
      const dispatcher = createDispatcher(url.hostname, {
        ...(agentOptions ?? {}),
        connect: {
          ...(keepAliveInitialDelayMs ? { keepAliveInitialDelay: keepAliveInitialDelayMs } : {}),
          lookup(_hostname, options, callback) {
            if (used) {
              callback(new Error("Outbound URL resolver was reused unexpectedly"), "", 4);
              return;
            }
            used = true;
            const family = options.family === 4 || options.family === 6 ? options.family : undefined;
            const selected = addresses.find((record) => !family || record.family === family) ?? addresses[0];
            if (!selected) {
              // A remote hop's unresolved name is only for the env proxy (see validateRemoteHopTarget).
              const error = `Refused to fetch ${original}: hostname '${url.hostname}' did not resolve to any address.`;
              callback(new Error(error), "", 4);
              return;
            }
            connected.address = selected.address;
            // `localhost` lists both loopback addresses, IPv4 first, so a server on either one answers.
            if (options.all)
              callback(
                null,
                isLocalhostName(url.hostname)
                  ? addresses.filter((record) => !family || record.family === family)
                  : [selected],
              );
            else callback(null, selected.address, selected.family);
          },
        },
      });
      // A direct connection dials the first record, and the lookup above records the one it hands out. An env proxy
      // resolves the name itself, so a proxied hop's address stays unknown.
      if (!(dispatcher instanceof EnvHttpProxyAgent)) connected.address = addresses[0]?.address;
      return {
        send: (init) => send(url, init, new Dispatcher1Wrapper(dispatcher)),
        reachedAddress: () => connected.address,
        close: () => dispatcher.close(),
      };
    },
  };
}

export async function safeFetch(url: string | URL, options: SafeFetchOptions = {}): Promise<Response> {
  const { agentOptions, keepAliveInitialDelayMs, dispatcher, ...rest } = options;
  if (dispatcher && !rest.policy?.allowLocal) {
    throw new Error("Custom fetch dispatchers are only allowed for explicit local-provider requests");
  }
  if (
    keepAliveInitialDelayMs !== undefined &&
    (!Number.isSafeInteger(keepAliveInitialDelayMs) || keepAliveInitialDelayMs <= 0)
  ) {
    throw new Error("TCP keepalive initial delay must be a positive integer");
  }
  if (dispatcher && keepAliveInitialDelayMs !== undefined) {
    throw new Error("TCP keepalive initial delay cannot be combined with a custom fetch dispatcher");
  }
  return guardedFetch(nodeTransport(agentOptions, keepAliveInitialDelayMs, dispatcher), url, rest);
}

export function decodePossiblyCompressedBody(buffer: Buffer, maxBytes = DEFAULT_MAX_RESPONSE_BYTES): Buffer {
  return decodePossiblyCompressedBodyWith(DECODERS, buffer, maxBytes);
}

/** A request to a hosted API at a public HTTPS address, with a compressed reply decoded. */
export function publicHttpsFetch(url: string | URL, init: RequestInit, maxResponseBytes: number): Promise<Response> {
  return safeFetch(url, { ...init, policy: PUBLIC_HTTPS_ONLY, maxResponseBytes, decodeCompressedResponse: true });
}
