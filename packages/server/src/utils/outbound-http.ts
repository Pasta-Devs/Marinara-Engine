// The rules every outbound request follows, on a computer and on a phone (#11270). A character card, a tool or a
// model's reply can name an address on the user's own network, so a request is checked before it is sent: its name is
// resolved, every address is checked against the caller's policy, the connection is pinned to a checked address, and
// each redirect is followed here and checked again. The rules live here once; how a request reaches the network is a
// transport: Node's DNS lookup and undici in platform/http-client.ts, the app's native HTTP in
// platform-web/http-client.ts.
import { APP_VERSION } from "@marinara-engine/shared";
import { logger } from "../lib/logger.js";
import { isLoopbackIp, isNonRoutableNetworkIp, isPrivateNetworkIp } from "../middleware/ip-allowlist.js";
import { ipToBytes, matchesCidr, parseCidr, type CidrEntry } from "./ip-cidr.js";
import { requestHeadersWithOpenRouterAttribution } from "./openrouter-attribution.js";
import { getOpenCodeSessionId, isOpenCodeApiUrl, requestHeadersWithOpenCodeSession } from "./opencode-session.js";

const MAX_REDIRECTS = 5;
export const DEFAULT_MAX_RESPONSE_BYTES = 10 * 1024 * 1024;
const LOCALHOST_NAMES = new Set(["localhost", "localhost.localdomain", "ip6-localhost", "ip6-loopback"]);
const RESERVED_HOST_SUFFIXES = [".localhost", ".local", ".internal"];
const RESERVED_IPV4_CIDRS = [
  "0.0.0.0/8",
  "192.0.0.0/24",
  "192.0.2.0/24",
  "198.18.0.0/15",
  "198.51.100.0/24",
  "203.0.113.0/24",
  "224.0.0.0/4",
  "240.0.0.0/4",
];
// ::/96 also covers deprecated IPv4-compatible forms such as ::7f00:1; ff00::/8 is multicast.
const RESERVED_IPV6_CIDRS = ["::/96", "::/128", "::1/128", "64:ff9b::/96", "100::/64", "2001:db8::/32", "ff00::/8"];

export interface OutboundUrlPolicy {
  allowLocal?: boolean;
  allowLoopback?: boolean;
  allowMdns?: boolean;
  allowedProtocols?: string[];
  /** Restrict every request and redirect hop to these exact hostnames. */
  allowedHostnames?: string[];
  /** Restrict every request and redirect hop to these exact scheme, hostname, and port origins. */
  allowedOrigins?: string[];
  maxRedirects?: number;
  /**
   * Optional name of the env var that, when set to true, would allow this
   * fetch. Surfaced verbatim in the rejection error so the user knows which
   * flag to flip (e.g. PROVIDER_LOCAL_URLS_ENABLED, IMAGE_LOCAL_URLS_ENABLED).
   */
  flagName?: string;
}

/** safeFetch's options that do not depend on the transport. */
export interface GuardedFetchOptions extends Omit<RequestInit, "dispatcher"> {
  policy?: OutboundUrlPolicy;
  maxResponseBytes?: number;
  allowedContentTypes?: readonly string[];
  /**
   * Permit a response with no Content-Type header while still rejecting any
   * present, disallowed type. Use only for fixed, trusted endpoints whose
   * bounded response body is parsed and validated by the caller.
   */
  allowMissingContentType?: boolean;
  bufferResponse?: boolean;
  decodeCompressedResponse?: boolean;
  /**
   * Return the first `maxResponseBytes` of an oversized body instead of failing the request.
   * Buffered responses only. Use it when the caller reads a prefix of the body anyway, such as a
   * page's readable text, and a truncated document is still useful.
   */
  truncateResponseBody?: boolean;
  /** Called when `truncateResponseBody` cut the body short, so the caller can say so. */
  onResponseTruncated?: () => void;
  /** Observe nonempty raw response chunks before buffering or decoding. */
  onResponseData?: () => void;
  /**
   * Called once with the address that produced the returned response, after any redirects. A
   * buffered Response is rebuilt from the body, so its own `url` is empty and cannot report this.
   */
  onFinalUrl?: (url: string) => void;
}

export interface ResolvedAddress {
  address: string;
  family: 4 | 6;
}

export type CompressionAlgorithm = "gzip" | "br" | "zstd";
/** Decodes a whole body, throwing when it is not valid, or with code ERR_BUFFER_TOO_LARGE past `maxBytes`. */
export type Decoders = Partial<Record<CompressionAlgorithm, (body: Buffer, maxBytes: number) => Buffer>>;

/** One request on its way out, before it is sent. */
export interface OutboundConnection {
  /** Sends the request without following a redirect. */
  send(init: RequestInit): Promise<Response>;
  /** The address the request reached, or undefined when the transport cannot know it (a proxy chose it). */
  reachedAddress(): string | undefined;
  /** Lets the connection go, once the response is read, refused or abandoned. */
  close(): Promise<unknown>;
}

/** How the rules reach the network. */
export interface OutboundTransport {
  /** The name's addresses, in the system resolver's order. Rejects when the name does not resolve. */
  resolve(hostname: string): Promise<ResolvedAddress[]>;
  /** Whether a redirect target that does not resolve here may still be sent, to a proxy that looks names up itself. */
  sendsUnresolvedNames(): boolean;
  /**
   * A connection for one request to `url`. With `addresses`, checked by the rules, it connects to the first, which
   * comes first in the order the rules prefer; an empty list means the name did not resolve here and is only for a
   * proxy, so a direct connection fails with the refusal for `original`. With null, nothing is pinned: an IP literal,
   * or a local URL whose name did not resolve here, connects as the transport would without the rules.
   */
  open(url: URL, addresses: ResolvedAddress[] | null, original: string): OutboundConnection;
  decoders: Decoders;
}

const RESERVED_CIDRS = [...RESERVED_IPV4_CIDRS, ...RESERVED_IPV6_CIDRS]
  .map(parseCidr)
  .filter((entry): entry is CidrEntry => Boolean(entry));

function isReservedIp(ip: string): boolean {
  // The built-in private ranges stay blocked even when TRUSTED_PRIVATE_NETWORKS
  // narrows the login trust list; that setting is about who may sign in.
  if (isLoopbackIp(ip) || isPrivateNetworkIp(ip) || isNonRoutableNetworkIp(ip)) return true;
  const bytes = ipToBytes(ip);
  if (!bytes) return true;
  return RESERVED_CIDRS.some((cidr) => matchesCidr(bytes, cidr));
}

export function normalizeHostnameForAddress(hostname: string): string {
  const trimmed = hostname.trim();
  const bracketMatch = trimmed.match(/^\[(.*)]$/);
  return bracketMatch?.[1] ?? trimmed;
}

export function isIpLiteral(hostname: string): boolean {
  return Boolean(ipToBytes(normalizeHostnameForAddress(hostname)));
}

function isLocalHostname(hostname: string): boolean {
  const lower = normalizeHostnameForAddress(hostname).replace(/\.$/, "").toLowerCase();
  return LOCALHOST_NAMES.has(lower) || RESERVED_HOST_SUFFIXES.some((suffix) => lower.endsWith(suffix));
}

export function isLoopbackHostname(hostname: string): boolean {
  const normalized = normalizeHostnameForAddress(hostname).replace(/\.$/, "").toLowerCase();
  return LOCALHOST_NAMES.has(normalized) || isLoopbackIp(normalized);
}

function isMdnsHostname(hostname: string): boolean {
  return normalizeHostnameForAddress(hostname).replace(/\.$/, "").toLowerCase().endsWith(".local");
}

export function isLocalhostName(hostname: string): boolean {
  return LOCALHOST_NAMES.has(normalizeHostnameForAddress(hostname).replace(/\.$/, "").toLowerCase());
}

export function normalizeLoopbackUrl(url: string | URL): string {
  const parsed = typeof url === "string" ? new URL(url) : new URL(url.toString());
  if (isLocalhostName(parsed.hostname)) {
    parsed.hostname = "127.0.0.1";
  }
  return parsed.toString();
}

async function resolveHostname(
  resolve: OutboundTransport["resolve"],
  hostname: string,
): Promise<Array<{ address: string; family: 4 | 6 }>> {
  const normalized = normalizeHostnameForAddress(hostname);
  // `localhost` always means this machine (RFC 6761), so do not ask the resolver: some hosts map it
  // to `::1` only, while llama.cpp and KoboldCPP listen on 127.0.0.1 by default (#7513).
  if (isLocalhostName(normalized)) {
    return [
      { address: "127.0.0.1", family: 4 },
      { address: "::1", family: 6 },
    ];
  }
  if (isIpLiteral(normalized)) {
    return [{ address: normalized, family: normalized.includes(":") ? 6 : 4 }];
  }
  return resolve(normalized);
}

function isBlockedResolvedAddress(address: string, policy: OutboundUrlPolicy): boolean {
  if (!isReservedIp(address)) return false;
  return !(policy.allowLoopback && isLoopbackIp(address));
}

// Dialling the unspecified address reaches this machine, so a server configured as http://0.0.0.0:port is local.
const UNSPECIFIED_CIDRS = [parseCidr("0.0.0.0/32")!, parseCidr("::/128")!];

/**
 * A hop is local when the server it reached is on this machine or the local network. A name is judged by the address
 * its pinned connection used, never by its spelling or a fresh lookup: `localhost` is always pinned to loopback, while
 * DNS or mDNS may answer `.local`, `.internal` and `.localhost` names with any address. It counts as remote when that
 * address is unknown: sent through a caller's own dispatcher or an env proxy, or not resolved here.
 *
 * Only the built-in loopback, private, link-local, ULA and CGNAT ranges count. isReservedIp is a deny-list that leans
 * toward "reserved" and honors TRUSTED_PRIVATE_NETWORKS, so it would trust remote hops such as VPN fake-IP
 * (198.18.0.0/15), NAT64, TEST-NET or an operator-trusted public range.
 */
function isLocalHop(url: URL, connectedAddress: string | undefined): boolean {
  const address = isIpLiteral(url.hostname) ? normalizeHostnameForAddress(url.hostname) : connectedAddress;
  const bytes = address ? ipToBytes(address) : null;
  return (
    bytes !== null &&
    (isLoopbackIp(address!) ||
      isNonRoutableNetworkIp(address!) ||
      UNSPECIFIED_CIDRS.some((cidr) => matchesCidr(bytes, cidr)))
  );
}

// A remote hop's redirect target is refused on the same built-in ranges, and on more than a hop is trusted on, none of
// which a remote service answers from: all of 0.0.0.0/8, the IPv4-compatible ::/96 forms such as ::7f00:1, and
// 192.0.0.0/24, which holds addresses on this device or its router (464XLAT CLAT, DS-Lite) and a cloud metadata
// endpoint (192.0.0.192). A NAT64 address is judged by the IPv4 address it embeds, so a remote service behind DNS64
// still counts as remote.
const NON_REMOTE_CIDRS = [parseCidr("0.0.0.0/8")!, parseCidr("::/96")!, parseCidr("192.0.0.0/24")!];
const NAT64_CIDR = parseCidr("64:ff9b::/96")!;

function isLocalTargetAddress(address: string): boolean {
  const bytes = ipToBytes(address);
  if (!bytes) return true;
  if (matchesCidr(bytes, NAT64_CIDR)) return isLocalTargetAddress(bytes.slice(12).join("."));
  return (
    isLoopbackIp(address) ||
    isNonRoutableNetworkIp(address) ||
    NON_REMOTE_CIDRS.some((cidr) => matchesCidr(bytes, cidr))
  );
}

function preferIpv4Records(
  records: Array<{ address: string; family: 4 | 6 }>,
): Array<{ address: string; family: 4 | 6 }> {
  return [...records].sort((a, b) => a.family - b.family);
}

/** A malformed or disallowed URL, distinct from a failed DNS lookup or connection. */
export class OutboundUrlPolicyError extends Error {
  declare flagName?: string;
}

function parseOutboundUrl(url: string | URL, base?: URL): URL {
  try {
    return new URL(url, base);
  } catch (error) {
    if (error instanceof TypeError) throw new OutboundUrlPolicyError(error.message, { cause: error });
    throw error;
  }
}

function flagHint(policy: OutboundUrlPolicy): string {
  if (!policy.flagName) return "";
  return ` Set ${policy.flagName}=true in your .env file to allow this (changes take effect within ~2s without a restart).`;
}

function localUrlBlockedError(message: string, policy: OutboundUrlPolicy): OutboundUrlPolicyError {
  const error = new OutboundUrlPolicyError(message);
  if (policy.flagName) error.flagName = policy.flagName;
  return error;
}

function describeBlockedAddresses(addresses: Array<{ address: string }>, policy: OutboundUrlPolicy): string {
  const blocked = addresses
    .filter((record) => isBlockedResolvedAddress(record.address, policy))
    .map((record) => record.address);
  if (blocked.length === 0) return "";
  return ` (resolved to ${blocked.join(", ")})`;
}

async function validateResolvedAddresses(
  resolve: OutboundTransport["resolve"],
  hostname: string,
  policy: OutboundUrlPolicy,
  originalUrl?: string,
): Promise<Array<{ address: string; family: 4 | 6 }>> {
  const resolvedAddresses = await resolveHostname(resolve, hostname);
  // Some local inference servers expose an IPv4-only proxy on their public
  // port even when their ordinary server is dual-stack (KoboldCPP Router Mode
  // is one example). Prefer IPv4 for ambiguous loopback names such as
  // `localhost`; explicit IPv6 loopback URLs remain IPv6.
  const addresses = isLoopbackHostname(hostname) ? preferIpv4Records(resolvedAddresses) : resolvedAddresses;
  if (policy.allowMdns && isMdnsHostname(hostname)) {
    const preferred = preferIpv4Records(addresses);
    if (preferred.length === 0) {
      const target = originalUrl ?? hostname;
      throw new Error(`Refused to fetch ${target}: hostname '${hostname}' did not resolve to any address.`);
    }
    return preferred;
  }

  if (!policy.allowLocal && addresses.length === 0) {
    // DNS failure (NXDOMAIN, SRV mismatch, etc.). Setting the local-URLs flag
    // wouldn't help here, so don't tell the operator to flip it.
    const target = originalUrl ?? hostname;
    throw new Error(`Refused to fetch ${target}: hostname '${hostname}' did not resolve to any address.`);
  }
  if (!policy.allowLocal && addresses.some((record) => isBlockedResolvedAddress(record.address, policy))) {
    // Genuine policy.allowLocal-driven rejection — naming the flag is useful.
    const target = originalUrl ?? hostname;
    throw localUrlBlockedError(
      `Refused to fetch ${target}: '${hostname}'${describeBlockedAddresses(addresses, policy)} is in a private, loopback, metadata, or reserved IP range.${flagHint(policy)}`,
      policy,
    );
  }
  return addresses;
}

/** validateOutboundUrl, with names resolved by `resolve`. */
export async function validateOutboundUrlWith(
  resolve: OutboundTransport["resolve"],
  url: string | URL,
  policy: OutboundUrlPolicy = {},
): Promise<URL> {
  const parsed = parseOutboundUrl(url);
  const original = typeof url === "string" ? url : parsed.toString();
  const allowedProtocols = policy.allowedProtocols ?? ["https:"];
  if (!allowedProtocols.includes(parsed.protocol)) {
    // Protocol gate is independent of policy.allowLocal — flipping
    // PROVIDER_LOCAL_URLS_ENABLED won't allow gopher://, ftp://, etc.
    // Don't append the flag hint to this rejection.
    throw new OutboundUrlPolicyError(
      `Refused to fetch ${original}: protocol '${parsed.protocol.replace(/:$/, "")}' is not allowed (allowed: ${allowedProtocols.map((proto) => proto.replace(/:$/, "")).join(", ")}).`,
    );
  }

  if (
    policy.allowedOrigins?.length &&
    !policy.allowedOrigins.some((origin) => {
      try {
        return new URL(origin).origin === parsed.origin;
      } catch {
        return false;
      }
    })
  ) {
    throw new OutboundUrlPolicyError(`Refused to fetch ${original}: origin '${parsed.origin}' is not allowed.`);
  }

  if (
    policy.allowedHostnames?.length &&
    !policy.allowedHostnames.some((hostname) => hostname.toLowerCase() === parsed.hostname.toLowerCase())
  ) {
    throw new OutboundUrlPolicyError(`Refused to fetch ${original}: hostname '${parsed.hostname}' is not allowed.`);
  }

  if (!policy.allowLocal) {
    if (
      isLocalHostname(parsed.hostname) &&
      !(policy.allowLoopback && isLoopbackHostname(parsed.hostname)) &&
      !(policy.allowMdns && isMdnsHostname(parsed.hostname))
    ) {
      // Genuine policy.allowLocal-driven rejection — naming the flag is useful.
      throw localUrlBlockedError(
        `Refused to fetch ${original}: hostname '${parsed.hostname}' is local or reserved.${flagHint(policy)}`,
        policy,
      );
    }

    await validateResolvedAddresses(resolve, parsed.hostname, policy, original);
  }

  return parsed;
}

/**
 * A remote hop's redirect keeps the caller's local-URL allowance minus local trust (see guardedFetch). A local name,
 * or a name or IP whose address is on this machine or the local network, is refused. Other reserved ranges that remote
 * services answer from, such as VPN fake-IP (198.18.0.0/15) or NAT64, stay allowed, as they are for the hop itself.
 *
 * A name that does not resolve here is left to an env proxy, which looks it up itself as it does every proxied name.
 * Connected directly (no proxy, a NO_PROXY host, or the caller's own dispatcher), its address would be unknown, so it
 * is refused: here, or by the pinned connection at connect time.
 */
async function validateRemoteHopTarget(
  transport: OutboundTransport,
  hostname: string,
  original: string,
): Promise<Array<{ address: string; family: 4 | 6 }>> {
  if (isLocalHostname(hostname)) {
    throw new OutboundUrlPolicyError(
      `Refused to fetch ${original}: hostname '${hostname}' is local, and a remote server redirected here.`,
    );
  }
  const addresses = await resolveHostname(transport.resolve, hostname).catch(() => []);
  const local = addresses.filter((record) => isLocalTargetAddress(record.address)).map((record) => record.address);
  if (local.length > 0) {
    throw new OutboundUrlPolicyError(
      `Refused to fetch ${original}: '${hostname}' (resolved to ${local.join(", ")}) is on this machine or the local network, and a remote server redirected here.`,
    );
  }
  if (addresses.length === 0 && !transport.sendsUnresolvedNames()) {
    throw new Error(`Refused to fetch ${original}: hostname '${hostname}' did not resolve to any address.`);
  }
  return addresses;
}

async function openCheckedConnection(
  transport: OutboundTransport,
  url: string | URL,
  policy: OutboundUrlPolicy = {},
  /** Set when a remote hop redirected here (see guardedFetch). */
  fromRemoteHop = false,
): Promise<{ url: URL; connection: OutboundConnection }> {
  const parsed = await validateOutboundUrlWith(transport.resolve, url, policy);
  const original = typeof url === "string" ? url : parsed.toString();
  let addresses: Array<{ address: string; family: 4 | 6 }>;
  if (policy.allowLocal && fromRemoteHop) {
    addresses = await validateRemoteHopTarget(transport, parsed.hostname, original);
  } else if (policy.allowLocal && !isLocalhostName(parsed.hostname)) {
    // Local URLs skip the address checks, but `localhost` still goes through the pinned connection below
    // so it reaches 127.0.0.1 even where the resolver only answers `::1`.
    // Other names, `.local` ones included, are pinned too, IPv4 first like other local servers, so a redirect from
    // this hop is judged by the address it reached (see isLocalHop). IP literals and names that do not resolve here
    // (an env proxy may still reach them) are not pinned.
    addresses = isIpLiteral(parsed.hostname)
      ? []
      : preferIpv4Records(await resolveHostname(transport.resolve, parsed.hostname).catch(() => []));
    if (addresses.length === 0) return { url: parsed, connection: transport.open(parsed, null, original) };
  } else {
    addresses = await validateResolvedAddresses(transport.resolve, parsed.hostname, policy, original);
  }
  return { url: parsed, connection: transport.open(parsed, addresses, original) };
}

/** The host answered, but the body could not be read or failed a content or size check. */
export class OutboundResponseError extends Error {
  constructor(
    readonly responseStatus: number,
    message: string,
    options?: ErrorOptions,
  ) {
    super(message, options);
    // Translation and speech requests recognize timeouts by name.
    const cause = options?.cause;
    if (cause instanceof Error || cause instanceof DOMException) this.name = cause.name;
  }
}

async function readCappedResponse(
  response: Response,
  maxBytes: number,
  connection: OutboundConnection,
  decoders: Decoders | undefined,
  onResponseData?: () => void,
  truncate = false,
  onTruncated?: () => void,
): Promise<Response> {
  if (!response.body) {
    await connection.close().catch(() => undefined);
    return response;
  }
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (value.byteLength) onResponseData?.();
      const nextTotal = total + value.byteLength;
      if (nextTotal > maxBytes) {
        if (!truncate) {
          await reader.cancel().catch(() => undefined);
          throw new OutboundResponseError(response.status, `Outbound response exceeded ${maxBytes} bytes`);
        }
        const room = maxBytes - total;
        if (room > 0) chunks.push(value.subarray(0, room));
        total = maxBytes;
        onTruncated?.();
        await reader.cancel().catch(() => undefined);
        break;
      }
      total = nextTotal;
      chunks.push(value);
    }
  } catch (error) {
    if (response.ok || error instanceof OutboundResponseError) throw error;
    const message = error instanceof Error ? error.message : "Could not read the response body";
    throw new OutboundResponseError(response.status, message, { cause: error });
  } finally {
    await connection.close().catch(() => undefined);
  }
  const rawBody = Buffer.concat(chunks);
  let normalized;
  try {
    normalized = decoders
      ? normalizeCompressedBody(decoders, rawBody, response.headers, maxBytes)
      : { body: rawBody, headers: response.headers };
  } catch (error) {
    if (error instanceof Error) throw new OutboundResponseError(response.status, error.message, { cause: error });
    throw error;
  }
  return new Response(normalized.body, {
    status: response.status,
    statusText: response.statusText,
    headers: normalized.headers,
  });
}

function normalizeCompressedBody(
  decoders: Decoders,
  body: Buffer,
  headers: Headers,
  maxBytes: number,
): { body: Buffer; headers: Headers } {
  const encoding = headers.get("content-encoding");
  const normalized = decodePossiblyCompressedBodyWith(decoders, body, maxBytes);
  const shouldStripCompressionHeaders = normalized !== body || encoding != null;
  if (normalized !== body) {
    logger.debug(
      "Decoded compressed outbound response body; contentEncoding=%s compressedBytes=%d decodedBytes=%d maxBytes=%d",
      encoding?.trim() || "sniffed",
      body.length,
      normalized.length,
      maxBytes,
    );
  }
  if (shouldStripCompressionHeaders) {
    const normalizedHeaders = new Headers(headers);
    normalizedHeaders.delete("content-encoding");
    normalizedHeaders.delete("content-length");
    return { body: normalized, headers: normalizedHeaders };
  }
  return { body, headers };
}

function capStreamingResponse(
  response: Response,
  maxBytes: number,
  connection: OutboundConnection,
  onResponseData?: () => void,
): Response {
  if (!response.body) {
    void connection.close().catch(() => undefined);
    return response;
  }
  let total = 0;
  const reader = response.body.getReader();
  const closeConnection = () => connection.close().catch(() => undefined);
  const stream = new ReadableStream<Uint8Array>(
    {
      async pull(controller) {
        try {
          const { done, value } = await reader.read();
          if (done) {
            controller.close();
            await closeConnection();
            return;
          }
          if (value.byteLength) onResponseData?.();
          total += value.byteLength;
          if (total > maxBytes) throw new Error(`Outbound response exceeded ${maxBytes} bytes`);
          controller.enqueue(value);
        } catch (err) {
          controller.error(err);
          await reader.cancel(err).catch(() => undefined);
          await closeConnection();
        }
      },
      async cancel(reason) {
        await reader.cancel(reason).catch(() => undefined);
        await closeConnection();
      },
    },
    { highWaterMark: 0 },
  );
  return new Response(stream, {
    status: response.status,
    statusText: response.statusText,
    headers: response.headers,
  });
}

/** decodePossiblyCompressedBody, with the decoders the platform has. */
export function decodePossiblyCompressedBodyWith(
  decoders: Decoders,
  buffer: Buffer,
  maxBytes = DEFAULT_MAX_RESPONSE_BYTES,
): Buffer {
  let current = buffer;
  let decoded = false;

  for (let i = 0; i < 2; i += 1) {
    const next = decodeByMagicBytes(decoders, current, maxBytes);
    if (!next) break;
    current = next;
    decoded = true;
  }

  return decoded ? current : buffer;
}

function decodeByMagicBytes(decoders: Decoders, buffer: Buffer, maxBytes: number): Buffer | null {
  if (buffer.length >= 2 && buffer[0] === 0x1f && buffer[1] === 0x8b) {
    return tryDecodeCompressedBody(decoders, buffer, "gzip", maxBytes);
  }
  if (buffer.length >= 4 && buffer[0] === 0x28 && buffer[1] === 0xb5 && buffer[2] === 0x2f && buffer[3] === 0xfd) {
    return tryDecodeCompressedBody(decoders, buffer, "zstd", maxBytes);
  }
  if (!looksLikeProviderJsonOrSseBody(buffer)) {
    const brotli = tryDecodeCompressedBody(decoders, buffer, "br", maxBytes);
    if (brotli && looksLikeProviderJsonOrSseBody(brotli)) {
      return brotli;
    }
  }
  return null;
}

function looksLikeProviderJsonOrSseBody(buffer: Buffer): boolean {
  const preview = buffer.subarray(0, 32).toString("utf8").trimStart();
  return preview.startsWith("{") || preview.startsWith("[") || preview.startsWith("data:");
}

function tryDecodeCompressedBody(
  decoders: Decoders,
  buffer: Buffer,
  algorithm: CompressionAlgorithm,
  maxBytes: number,
): Buffer | null {
  const decode = decoders[algorithm];
  if (!decode) return null;
  try {
    return decode(buffer, maxBytes);
  } catch (err) {
    if (err instanceof Error && "code" in err && err.code === "ERR_BUFFER_TOO_LARGE") {
      throw new Error(`Outbound response exceeded ${maxBytes} bytes`);
    }
    return null;
  }
}

export function requestHeadersWithIdentityEncoding(headersInit: RequestInit["headers"] | undefined): Headers {
  const headers = new Headers(headersInit);
  if (!headers.has("accept-encoding")) {
    headers.set("accept-encoding", "identity");
  }
  return headers;
}

/** Node's fetch sends `User-Agent: node`, which some provider edges (e.g. Featherless) reject with 404. */
export function requestHeadersWithDefaultUserAgent(headersInit: RequestInit["headers"] | undefined): Headers {
  const headers = new Headers(headersInit);
  if (!headers.has("user-agent")) {
    headers.set("user-agent", `MarinaraEngine/${APP_VERSION}`);
  }
  return headers;
}

export function isAllowedResponseContentType(
  contentType: string | null,
  allowedContentTypes: readonly string[],
  allowMissingContentType = false,
): boolean {
  const normalized = contentType?.trim().toLowerCase() ?? "";
  if (!normalized) return allowMissingContentType;
  return allowedContentTypes.some((allowed) => normalized.includes(allowed.toLowerCase()));
}

const CROSS_ORIGIN_REDIRECT_STRIPPED_HEADERS = [
  "authorization",
  "proxy-authorization",
  "cookie",
  "xi-api-key",
  "x-api-key",
  "api-key",
  "x-opencode-session",
  "content-type",
  "content-length",
];

function stripCrossOriginRedirectHeaders(headersInit: RequestInit["headers"] | undefined): Headers | undefined {
  if (!headersInit) return undefined;
  const headers = new Headers(headersInit);
  for (const name of CROSS_ORIGIN_REDIRECT_STRIPPED_HEADERS) {
    headers.delete(name);
  }
  return headers;
}

/** safeFetch over `transport`: the checks, the redirects and the size, type and encoding of the response. */
export async function guardedFetch(
  transport: OutboundTransport,
  url: string | URL,
  options: GuardedFetchOptions = {},
): Promise<Response> {
  const {
    policy,
    maxResponseBytes = DEFAULT_MAX_RESPONSE_BYTES,
    allowedContentTypes,
    allowMissingContentType = false,
    bufferResponse = true,
    decodeCompressedResponse = false,
    truncateResponseBody = false,
    onResponseTruncated,
    onResponseData,
    onFinalUrl,
    headers,
    ...init
  } = options;

  let current = await openCheckedConnection(transport, url, policy);
  const redirects = policy?.maxRedirects ?? MAX_REDIRECTS;
  const sessionId = getOpenCodeSessionId();
  let currentHeaders = headers;
  let currentInit = { ...init };

  for (let i = 0; i <= redirects; i += 1) {
    const { connection } = current;
    const attributedHeaders = requestHeadersWithOpenCodeSession(
      current.url,
      requestHeadersWithOpenRouterAttribution(current.url, currentHeaders),
      sessionId,
    );
    const requestHeaders = decodeCompressedResponse
      ? requestHeadersWithIdentityEncoding(attributedHeaders)
      : attributedHeaders;
    const response = await connection
      .send({
        ...currentInit,
        ...(requestHeaders ? { headers: requestHeaders } : {}),
        redirect: "manual",
      })
      .catch((error: unknown) => {
        void connection.close().catch(() => undefined);
        throw error;
      });
    if (response.status >= 300 && response.status < 400 && response.headers.has("location")) {
      await response.body?.cancel().catch(() => undefined);
      await connection.close().catch(() => undefined);
      if (i === redirects) throw new OutboundUrlPolicyError("Outbound request exceeded redirect limit");
      const previousUrl = current.url;
      const nextUrl = parseOutboundUrl(response.headers.get("location")!, previousUrl);
      if (nextUrl.origin !== previousUrl.origin) {
        currentHeaders = stripCrossOriginRedirectHeaders(currentHeaders);
        currentInit = { ...currentInit };
        delete (currentInit as { body?: unknown }).body;
      } else if (isOpenCodeApiUrl(previousUrl) && !isOpenCodeApiUrl(nextUrl)) {
        currentHeaders = new Headers(currentHeaders);
        currentHeaders.delete("x-opencode-session");
      }
      // Local trust covers the server the caller chose. A remote server cannot pass it on by redirecting,
      // so only a hop on this machine or the local network may redirect into them. A remote hop keeps the
      // caller's other allowances: without local URLs the deny-list applies in full, and with them only local
      // targets are refused (see validateRemoteHopTarget). A hop whose address the transport cannot know (a caller's
      // own dispatcher, a proxy) keeps its trust only when its URL is an IP literal.
      const remoteHop =
        Boolean(policy?.allowLocal || policy?.allowLoopback || policy?.allowMdns) &&
        !isLocalHop(previousUrl, connection.reachedAddress());
      current = await openCheckedConnection(
        transport,
        nextUrl,
        remoteHop ? { ...policy, allowLoopback: false, allowMdns: false, flagName: undefined } : policy,
        remoteHop,
      );
      continue;
    }

    if (allowedContentTypes?.length) {
      const contentType = response.headers.get("content-type");
      if (!isAllowedResponseContentType(contentType, allowedContentTypes, allowMissingContentType)) {
        await connection.close().catch(() => undefined);
        await response.body?.cancel().catch(() => undefined);
        throw new OutboundResponseError(
          response.status,
          `Outbound response content type is not allowed: ${contentType?.toLowerCase() || "(missing)"}`,
        );
      }
    }

    onFinalUrl?.(current.url.toString());
    return bufferResponse
      ? readCappedResponse(
          response,
          maxResponseBytes,
          connection,
          decodeCompressedResponse ? transport.decoders : undefined,
          onResponseData,
          truncateResponseBody,
          onResponseTruncated,
        )
      : capStreamingResponse(response, maxResponseBytes, connection, onResponseData);
  }

  throw new OutboundUrlPolicyError("Outbound request exceeded redirect limit");
}

/** Public HTTPS addresses only: no plain HTTP, and no private, loopback or `.local` hosts. */
export const PUBLIC_HTTPS_ONLY: Readonly<OutboundUrlPolicy> = {
  allowLocal: false,
  allowLoopback: false,
  allowMdns: false,
  allowedProtocols: ["https:"],
};
