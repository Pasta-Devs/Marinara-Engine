import { promises as dns } from "node:dns";
import { timingSafeEqual } from "node:crypto";
import { sha256Base64Url } from "./sha256.js";
import { basename, extname, join, relative, resolve, sep, win32 } from "node:path";
import { brotliDecompressSync, gunzipSync, zstdDecompressSync } from "node:zlib";
import { Agent, Dispatcher1Wrapper, EnvHttpProxyAgent, type Dispatcher } from "undici";
import { isLoopbackIp, isNonRoutableNetworkIp, isPrivateNetworkIp } from "../middleware/ip-allowlist.js";
import { logger } from "../lib/logger.js";
import { APP_VERSION, CSRF_HEADER, CSRF_HEADER_VALUE } from "@marinara-engine/shared";
import { requestHeadersWithOpenRouterAttribution } from "./openrouter-attribution.js";
import { getOpenCodeSessionId, isOpenCodeApiUrl, requestHeadersWithOpenCodeSession } from "./opencode-session.js";

export { CSRF_HEADER, CSRF_HEADER_VALUE };

const MAX_REDIRECTS = 5;
const DEFAULT_MAX_RESPONSE_BYTES = 10 * 1024 * 1024;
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

type CidrEntry = { bytes: number[]; prefixLen: number };
type AgentOptions = ConstructorParameters<typeof Agent>[0];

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

export interface SafeFetchOptions extends Omit<RequestInit, "dispatcher"> {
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
  agentOptions?: Omit<AgentOptions, "connect">;
  /** Start TCP keepalive probes after this many idle milliseconds without exposing custom DNS/connect hooks. */
  keepAliveInitialDelayMs?: number;
  dispatcher?: unknown;
}

export function parseBoolean(value: unknown): boolean {
  return typeof value === "string" ? /^(1|true|yes|on)$/i.test(value.trim()) : value === true;
}

export function assertInsideDir(rootDir: string, candidatePath: string): string {
  const pathApi = /^[A-Za-z]:[\\/]|^\\\\/.test(rootDir) || /^[A-Za-z]:[\\/]|^\\\\/.test(candidatePath) ? win32 : null;
  const root = pathApi ? pathApi.resolve(rootDir) : resolve(rootDir);
  const candidate = pathApi ? pathApi.resolve(candidatePath) : resolve(candidatePath);
  const relativePath = pathApi ? pathApi.relative(root, candidate) : relative(root, candidate);
  const separator = pathApi ? pathApi.sep : sep;
  const isAbsoluteRelativePath = pathApi ? pathApi.isAbsolute(relativePath) : false;
  if (
    relativePath === "" ||
    (relativePath !== ".." && !relativePath.startsWith(`..${separator}`) && !isAbsoluteRelativePath)
  ) {
    return candidate;
  }
  throw new Error("Path escapes the allowed directory");
}

/** `join(root, ...segments)`, or a throw when the result leaves `root`. */
export function resolveInside(root: string, ...segments: string[]): string {
  return assertInsideDir(root, join(root, ...segments));
}

/** A download/export file name without characters Windows, macOS or Linux reject. */
export function toSafeExportName(name: string, fallback: string): string {
  const sanitized = name
    .replace(/[<>:"/\\|?*\u0000-\u001f]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  return sanitized || fallback;
}

export function safeBasename(value: string, fallback = "file"): string {
  const name = basename(value)
    .replace(/[\u0000-\u001f<>:"|?*]/g, "")
    .trim();
  return name || fallback;
}

const IMAGE_DATA_URL_MIME_RE = /^image\/(?:png|jpe?g|webp|gif|avif|bmp)$/;

/**
 * A `data:` URL's image type and encoded body, or null when it is not one. The header is sliced, never matched over
 * the whole URL: V8's regexp interpreter recurses once per subject character, so a multi-megabyte inline image
 * exhausted the stack with "Maximum call stack size exceeded" in a server that had stopped tiering the pattern up
 * (#9060).
 */
export function parseImageDataUrl(value: string): { mimeType: string; encoded: string } | null {
  const trimmed = value.trim();
  const separator = trimmed.indexOf(",");
  if (separator < 0 || trimmed.slice(0, "data:".length).toLowerCase() !== "data:") return null;
  const header = trimmed.slice("data:".length, separator);
  if (!header.toLowerCase().endsWith(";base64")) return null;
  const mimeType = header.slice(0, -";base64".length).toLowerCase();
  if (!IMAGE_DATA_URL_MIME_RE.test(mimeType)) return null;
  const encoded = trimmed.slice(separator + 1);
  // No body is not an image, as the `([\s\S]+)` each parser used before required.
  return encoded ? { mimeType: mimeType.replace("image/jpg", "image/jpeg"), encoded } : null;
}

export function isAllowedImageBuffer(buffer: Buffer, _expectedExt?: string): { ext: string; mimeType: string } | null {
  if (
    buffer.length >= 8 &&
    buffer.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))
  ) {
    return { ext: "png", mimeType: "image/png" };
  }
  if (buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return { ext: "jpg", mimeType: "image/jpeg" };
  }
  if (
    buffer.length >= 12 &&
    buffer.subarray(0, 4).toString("ascii") === "RIFF" &&
    buffer.subarray(8, 12).toString("ascii") === "WEBP"
  ) {
    return { ext: "webp", mimeType: "image/webp" };
  }
  if (buffer.length >= 6) {
    const sig = buffer.subarray(0, 6).toString("ascii");
    if (sig === "GIF87a" || sig === "GIF89a") return { ext: "gif", mimeType: "image/gif" };
  }
  if (buffer.length >= 16 && buffer.subarray(4, 8).toString("ascii") === "ftyp") {
    const boxSize = buffer.readUInt32BE(0);
    const brandEnd = Math.min(buffer.length, boxSize > 0 ? boxSize : buffer.length);
    const acceptedBrands = new Set(["avif", "avis"]);
    if (acceptedBrands.has(buffer.subarray(8, 12).toString("ascii"))) {
      return { ext: "avif", mimeType: "image/avif" };
    }
    for (let offset = 16; offset + 4 <= brandEnd; offset += 4) {
      if (acceptedBrands.has(buffer.subarray(offset, offset + 4).toString("ascii"))) {
        return { ext: "avif", mimeType: "image/avif" };
      }
    }
  }
  return null;
}

export function extensionFromImageMime(mimeType: string): string {
  if (mimeType === "image/jpeg") return "jpg";
  if (mimeType === "image/webp") return "webp";
  if (mimeType === "image/gif") return "gif";
  if (mimeType === "image/avif") return "avif";
  return "png";
}

export function tokenForPath(pathValue: string): string {
  return sha256Base64Url(resolve(pathValue)).slice(0, 32);
}

export function safeCompareString(left: string, right: string): boolean {
  const a = Buffer.from(left);
  const b = Buffer.from(right);
  return a.length === b.length && timingSafeEqual(a, b);
}

function ipv4ToBytes(ip: string): number[] | null {
  const parts = ip.split(".");
  if (parts.length !== 4 || !parts.every((part) => /^\d{1,3}$/.test(part))) return null;
  const nums = parts.map(Number);
  if (!nums.every((num) => num >= 0 && num <= 255)) return null;
  return [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0xff, 0xff, ...nums];
}

function expandIPv6(addr: string): number[] | null {
  const parts = addr.split("::");
  if (parts.length > 2) return null;
  const left = parts[0] ? parts[0].split(":") : [];
  const right = parts.length === 2 ? (parts[1] ? parts[1].split(":") : []) : [];
  if (parts.length === 1 && left.length !== 8) return null;
  const missing = 8 - left.length - right.length;
  if (missing < 0) return null;
  const groups = [...left, ...Array(missing).fill("0"), ...right];
  if (groups.length !== 8) return null;
  const bytes: number[] = [];
  for (const group of groups) {
    const value = Number.parseInt(group, 16);
    if (Number.isNaN(value) || value < 0 || value > 0xffff) return null;
    bytes.push((value >> 8) & 0xff, value & 0xff);
  }
  return bytes;
}

function ipToBytes(ip: string): number[] | null {
  const withoutZone = ip.split("%")[0] ?? ip;
  if (withoutZone.toLowerCase().startsWith("::ffff:") && withoutZone.includes(".")) {
    return ipv4ToBytes(withoutZone.slice(7));
  }
  return ipv4ToBytes(withoutZone) ?? expandIPv6(withoutZone);
}

function parseCidr(entry: string): CidrEntry | null {
  const [ip, rawPrefix] = entry.split("/");
  const bytes = ipToBytes(ip ?? "");
  if (!bytes) return null;
  let prefixLen = rawPrefix === undefined ? 128 : Number.parseInt(rawPrefix, 10);
  if (!Number.isFinite(prefixLen) || prefixLen < 0 || prefixLen > 128) return null;
  if (ip?.includes(".") && !ip.includes(":") && prefixLen <= 32) prefixLen += 96;
  return { bytes, prefixLen };
}

function matchesCidr(ipBytes: number[], cidr: CidrEntry): boolean {
  const fullBytes = Math.floor(cidr.prefixLen / 8);
  const remainingBits = cidr.prefixLen % 8;
  for (let i = 0; i < fullBytes; i += 1) {
    if (ipBytes[i] !== cidr.bytes[i]) return false;
  }
  if (remainingBits > 0 && fullBytes < ipBytes.length) {
    const mask = 0xff << (8 - remainingBits);
    return (ipBytes[fullBytes]! & mask) === (cidr.bytes[fullBytes]! & mask);
  }
  return true;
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

function normalizeHostnameForAddress(hostname: string): string {
  const trimmed = hostname.trim();
  const bracketMatch = trimmed.match(/^\[(.*)]$/);
  return bracketMatch?.[1] ?? trimmed;
}

function isIpLiteral(hostname: string): boolean {
  return Boolean(ipToBytes(normalizeHostnameForAddress(hostname)));
}

function isLocalHostname(hostname: string): boolean {
  const lower = normalizeHostnameForAddress(hostname).replace(/\.$/, "").toLowerCase();
  return LOCALHOST_NAMES.has(lower) || RESERVED_HOST_SUFFIXES.some((suffix) => lower.endsWith(suffix));
}

function isLoopbackHostname(hostname: string): boolean {
  const normalized = normalizeHostnameForAddress(hostname).replace(/\.$/, "").toLowerCase();
  return LOCALHOST_NAMES.has(normalized) || isLoopbackIp(normalized);
}

function isMdnsHostname(hostname: string): boolean {
  return normalizeHostnameForAddress(hostname).replace(/\.$/, "").toLowerCase().endsWith(".local");
}

function isLocalhostName(hostname: string): boolean {
  return LOCALHOST_NAMES.has(normalizeHostnameForAddress(hostname).replace(/\.$/, "").toLowerCase());
}

export function normalizeLoopbackUrl(url: string | URL): string {
  const parsed = typeof url === "string" ? new URL(url) : new URL(url.toString());
  if (isLocalhostName(parsed.hostname)) {
    parsed.hostname = "127.0.0.1";
  }
  return parsed.toString();
}

async function resolveHostname(hostname: string): Promise<Array<{ address: string; family: 4 | 6 }>> {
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
  const records = await dns.lookup(normalized, { all: true, verbatim: true });
  return records.flatMap((record) =>
    record.family === 4 || record.family === 6 ? [{ address: record.address, family: record.family }] : [],
  );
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

export type OutboundUrlPolicyError = Error & { flagName?: string };

function flagHint(policy: OutboundUrlPolicy): string {
  if (!policy.flagName) return "";
  return ` Set ${policy.flagName}=true in your .env file to allow this (changes take effect within ~2s without a restart).`;
}

function localUrlBlockedError(message: string, policy: OutboundUrlPolicy): OutboundUrlPolicyError {
  const error: OutboundUrlPolicyError = new Error(message);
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
  hostname: string,
  policy: OutboundUrlPolicy,
  originalUrl?: string,
): Promise<Array<{ address: string; family: 4 | 6 }>> {
  const resolvedAddresses = await resolveHostname(hostname);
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

export async function validateOutboundUrl(url: string | URL, policy: OutboundUrlPolicy = {}): Promise<URL> {
  const parsed = typeof url === "string" ? new URL(url) : new URL(url.toString());
  const original = typeof url === "string" ? url : parsed.toString();
  const allowedProtocols = policy.allowedProtocols ?? ["https:"];
  if (!allowedProtocols.includes(parsed.protocol)) {
    // Protocol gate is independent of policy.allowLocal — flipping
    // PROVIDER_LOCAL_URLS_ENABLED won't allow gopher://, ftp://, etc.
    // Don't append the flag hint to this rejection.
    throw new Error(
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
    throw new Error(`Refused to fetch ${original}: origin '${parsed.origin}' is not allowed.`);
  }

  if (
    policy.allowedHostnames?.length &&
    !policy.allowedHostnames.some((hostname) => hostname.toLowerCase() === parsed.hostname.toLowerCase())
  ) {
    throw new Error(`Refused to fetch ${original}: hostname '${parsed.hostname}' is not allowed.`);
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

    await validateResolvedAddresses(parsed.hostname, policy, original);
  }

  return parsed;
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

/**
 * A remote hop's redirect keeps the caller's local-URL allowance minus local trust (see safeFetch). A local name, or a
 * name or IP whose address is on this machine or the local network, is refused. Other reserved ranges that remote
 * services answer from, such as VPN fake-IP (198.18.0.0/15) or NAT64, stay allowed, as they are for the hop itself.
 *
 * A name that does not resolve here is left to an env proxy, which looks it up itself as it does every proxied name.
 * Connected directly (no proxy, a NO_PROXY host, or the caller's own dispatcher), its address would be unknown, so it
 * is refused: here, or by the pinned lookup at connect time.
 */
async function validateRemoteHopTarget(
  hostname: string,
  original: string,
  dialledBy: "own-dispatcher" | "caller-dispatcher",
): Promise<Array<{ address: string; family: 4 | 6 }>> {
  if (isLocalHostname(hostname)) {
    throw new Error(
      `Refused to fetch ${original}: hostname '${hostname}' is local, and a remote server redirected here.`,
    );
  }
  const addresses = await resolveHostname(hostname).catch(() => []);
  const local = addresses.filter((record) => isLocalTargetAddress(record.address)).map((record) => record.address);
  if (local.length > 0) {
    throw new Error(
      `Refused to fetch ${original}: '${hostname}' (resolved to ${local.join(", ")}) is on this machine or the local network, and a remote server redirected here.`,
    );
  }
  if (addresses.length === 0 && (dialledBy === "caller-dispatcher" || !usesEnvProxy())) {
    throw new Error(`Refused to fetch ${original}: hostname '${hostname}' did not resolve to any address.`);
  }
  return addresses;
}

async function validateOutboundUrlForFetch(
  url: string | URL,
  policy: OutboundUrlPolicy = {},
  agentOptions?: Omit<AgentOptions, "connect">,
  keepAliveInitialDelayMs?: number,
  /** Set when a remote hop redirected here (see safeFetch), naming the dispatcher that will connect. */
  fromRemoteHop?: "own-dispatcher" | "caller-dispatcher",
): Promise<{ url: URL; dispatcher?: Dispatcher; connected?: { address?: string } }> {
  const parsed = await validateOutboundUrl(url, policy);
  const original = typeof url === "string" ? url : parsed.toString();
  let addresses: Array<{ address: string; family: 4 | 6 }>;
  if (policy.allowLocal && fromRemoteHop) {
    addresses = await validateRemoteHopTarget(parsed.hostname, original, fromRemoteHop);
  } else if (policy.allowLocal && !isLocalhostName(parsed.hostname)) {
    // Local URLs skip the address checks, but `localhost` still goes through the pinned lookup below
    // so it reaches 127.0.0.1 even where the resolver only answers `::1`.
    // Other names, `.local` ones included, are pinned too, IPv4 first like other local servers, so a redirect from
    // this hop is judged by the address it reached (see isLocalHop). IP literals and names that do not resolve here
    // (an env proxy may still reach them) keep the plain dispatcher.
    addresses = isIpLiteral(parsed.hostname)
      ? []
      : preferIpv4Records(await resolveHostname(parsed.hostname).catch(() => []));
    if (addresses.length === 0) {
      const dispatcher =
        agentOptions || keepAliveInitialDelayMs
          ? createDispatcher(parsed.hostname, {
              ...(agentOptions ?? {}),
              ...(keepAliveInitialDelayMs ? { connect: { keepAliveInitialDelay: keepAliveInitialDelayMs } } : {}),
            })
          : undefined;
      return { url: parsed, dispatcher };
    }
  } else {
    addresses = await validateResolvedAddresses(parsed.hostname, policy, original);
  }
  const connected: { address?: string } = {};
  let used = false;
  const dispatcher = createDispatcher(parsed.hostname, {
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
          const error = `Refused to fetch ${original}: hostname '${parsed.hostname}' did not resolve to any address.`;
          callback(new Error(error), "", 4);
          return;
        }
        connected.address = selected.address;
        // `localhost` lists both loopback addresses, IPv4 first, so a server on either one answers.
        if (options.all)
          callback(
            null,
            isLocalhostName(parsed.hostname)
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
  return { url: parsed, dispatcher, connected };
}

async function readCappedResponse(
  response: Response,
  maxBytes: number,
  dispatcher?: Dispatcher,
  decodeCompressedResponse = false,
  onResponseData?: () => void,
  truncate = false,
  onTruncated?: () => void,
): Promise<Response> {
  if (!response.body) {
    await dispatcher?.close().catch(() => undefined);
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
          throw new Error(`Outbound response exceeded ${maxBytes} bytes`);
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
  } finally {
    await dispatcher?.close().catch(() => undefined);
  }
  const rawBody = Buffer.concat(chunks);
  const normalized = decodeCompressedResponse
    ? normalizeCompressedBody(rawBody, response.headers, maxBytes)
    : { body: rawBody, headers: response.headers };
  return new Response(normalized.body, {
    status: response.status,
    statusText: response.statusText,
    headers: normalized.headers,
  });
}

function normalizeCompressedBody(body: Buffer, headers: Headers, maxBytes: number): { body: Buffer; headers: Headers } {
  const encoding = headers.get("content-encoding");
  const normalized = decodePossiblyCompressedBody(body, maxBytes);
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
  dispatcher?: Dispatcher,
  onResponseData?: () => void,
): Response {
  if (!response.body) {
    void dispatcher?.close().catch(() => undefined);
    return response;
  }
  let total = 0;
  const reader = response.body.getReader();
  const closeDispatcher = () => dispatcher?.close().catch(() => undefined);
  const stream = new ReadableStream<Uint8Array>(
    {
      async pull(controller) {
        try {
          const { done, value } = await reader.read();
          if (done) {
            controller.close();
            await closeDispatcher();
            return;
          }
          if (value.byteLength) onResponseData?.();
          total += value.byteLength;
          if (total > maxBytes) throw new Error(`Outbound response exceeded ${maxBytes} bytes`);
          controller.enqueue(value);
        } catch (err) {
          controller.error(err);
          await reader.cancel(err).catch(() => undefined);
          await closeDispatcher();
        }
      },
      async cancel(reason) {
        await reader.cancel(reason).catch(() => undefined);
        await closeDispatcher();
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

export function decodePossiblyCompressedBody(buffer: Buffer, maxBytes = DEFAULT_MAX_RESPONSE_BYTES): Buffer {
  let current = buffer;
  let decoded = false;

  for (let i = 0; i < 2; i += 1) {
    const next = decodeByMagicBytes(current, maxBytes);
    if (!next) break;
    current = next;
    decoded = true;
  }

  return decoded ? current : buffer;
}

function decodeByMagicBytes(buffer: Buffer, maxBytes: number): Buffer | null {
  if (buffer.length >= 2 && buffer[0] === 0x1f && buffer[1] === 0x8b) {
    return tryDecodeCompressedBody(buffer, "gzip", maxBytes);
  }
  if (buffer.length >= 4 && buffer[0] === 0x28 && buffer[1] === 0xb5 && buffer[2] === 0x2f && buffer[3] === 0xfd) {
    return tryDecodeCompressedBody(buffer, "zstd", maxBytes);
  }
  if (!looksLikeProviderJsonOrSseBody(buffer)) {
    const brotli = tryDecodeCompressedBody(buffer, "br", maxBytes);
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

function tryDecodeCompressedBody(buffer: Buffer, algorithm: "gzip" | "br" | "zstd", maxBytes: number): Buffer | null {
  try {
    switch (algorithm) {
      case "gzip":
        return gunzipSync(buffer, { maxOutputLength: maxBytes });
      case "br":
        return brotliDecompressSync(buffer, { maxOutputLength: maxBytes });
      case "zstd":
        return zstdDecompressSync(buffer, { maxOutputLength: maxBytes });
    }
    return null;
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

export async function safeFetch(url: string | URL, options: SafeFetchOptions = {}): Promise<Response> {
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
    agentOptions,
    keepAliveInitialDelayMs,
    dispatcher,
    headers,
    ...init
  } = options;
  if (dispatcher && !policy?.allowLocal) {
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

  let current = await validateOutboundUrlForFetch(
    url,
    policy,
    dispatcher ? undefined : agentOptions,
    dispatcher ? undefined : keepAliveInitialDelayMs,
  );
  const redirects = policy?.maxRedirects ?? MAX_REDIRECTS;
  const sessionId = getOpenCodeSessionId();
  let currentHeaders = headers;
  let currentInit = { ...init };

  for (let i = 0; i <= redirects; i += 1) {
    const internalDispatcher = dispatcher ? undefined : current.dispatcher;
    const attributedHeaders = requestHeadersWithOpenCodeSession(
      current.url,
      requestHeadersWithOpenRouterAttribution(current.url, currentHeaders),
      sessionId,
    );
    const requestHeaders = decodeCompressedResponse
      ? requestHeadersWithIdentityEncoding(attributedHeaders)
      : attributedHeaders;
    const response = await fetch(current.url, {
      ...currentInit,
      ...(requestHeaders ? { headers: requestHeaders } : {}),
      redirect: "manual",
      // Node's bundled fetch still uses legacy handlers; custom dispatchers retain their caller's contract.
      dispatcher: dispatcher ?? (internalDispatcher ? new Dispatcher1Wrapper(internalDispatcher) : undefined),
    } as unknown as RequestInit).catch((error: unknown) => {
      void internalDispatcher?.close().catch(() => undefined);
      throw error;
    });
    if (response.status >= 300 && response.status < 400 && response.headers.has("location")) {
      await response.body?.cancel().catch(() => undefined);
      await internalDispatcher?.close().catch(() => undefined);
      if (i === redirects) throw new Error("Outbound request exceeded redirect limit");
      const previousUrl = current.url;
      const nextUrl = new URL(response.headers.get("location")!, previousUrl);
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
      // targets are refused (see validateRemoteHopTarget). A caller's own dispatcher resolves names itself, so
      // the pinned address says nothing about where that hop went: only an IP literal hop keeps its trust there.
      const remoteHop =
        Boolean(policy?.allowLocal || policy?.allowLoopback || policy?.allowMdns) &&
        !isLocalHop(previousUrl, dispatcher ? undefined : current.connected?.address);
      current = await validateOutboundUrlForFetch(
        nextUrl,
        remoteHop ? { ...policy, allowLoopback: false, allowMdns: false, flagName: undefined } : policy,
        agentOptions,
        keepAliveInitialDelayMs,
        remoteHop ? (dispatcher ? "caller-dispatcher" : "own-dispatcher") : undefined,
      );
      continue;
    }

    if (allowedContentTypes?.length) {
      const contentType = response.headers.get("content-type");
      if (!isAllowedResponseContentType(contentType, allowedContentTypes, allowMissingContentType)) {
        await internalDispatcher?.close().catch(() => undefined);
        await response.body?.cancel().catch(() => undefined);
        throw new Error(`Outbound response content type is not allowed: ${contentType?.toLowerCase() || "(missing)"}`);
      }
    }

    onFinalUrl?.(current.url.toString());
    return bufferResponse
      ? readCappedResponse(
          response,
          maxResponseBytes,
          internalDispatcher,
          decodeCompressedResponse,
          onResponseData,
          truncateResponseBody,
          onResponseTruncated,
        )
      : capStreamingResponse(response, maxResponseBytes, internalDispatcher, onResponseData);
  }

  throw new Error("Outbound request exceeded redirect limit");
}

export function resolveValidatedImage(buf: Buffer): { mimeType: string } | null {
  const imageInfo = isAllowedImageBuffer(buf);
  if (!imageInfo) return null;
  return { mimeType: imageInfo.mimeType };
}

export function sanitizePathFilename(filename: string, allowedExts?: Set<string>): string {
  const safe = safeBasename(filename);
  const ext = extname(safe).toLowerCase();
  if (allowedExts && !allowedExts.has(ext)) throw new Error(`Unsupported file type: ${ext}`);
  return safe;
}
