// How the notices fetch (routes/notices.routes.ts) finds the notices host's addresses: the hosts file first, then
// c-ares DNS queries on the event loop, never getaddrinfo (#8948).
import { Resolver } from "node:dns/promises";
import { readFileSync } from "node:fs";
import { isIP, type LookupFunction } from "node:net";
import { join } from "node:path";
import { sleep } from "../utils/sleep.js";

const RESOLVE_GRACE_MS = 1_000;
const HOSTS_FILE =
  process.platform === "win32"
    ? join(process.env.SystemRoot ?? "C:\\Windows", "System32", "drivers", "etc", "hosts")
    : "/etc/hosts";

/** The hosts file's addresses for a lowercase `hostname`, which getaddrinfo answers before DNS. */
export function hostsFileAddresses(hostsFile: string, hostname: string) {
  return hostsFile.split("\n").flatMap((line) => {
    const [address = "", ...names] = line.replace(/#.*/, "").trim().split(/\s+/);
    const family = isIP(address);
    return family && names.some((name) => name.toLowerCase() === hostname) ? [{ address, family }] : [];
  });
}

/**
 * Looks the notices host up without getaddrinfo (#8948). getaddrinfo runs on the libuv threadpool and process.exit()
 * waits for it, so a stalled system resolver held Restart Server and shutdown for up to ~30 s. c-ares (dns.resolve*)
 * queries run on the event loop, and exit drops them. They skip the hosts file, so it is read first, as getaddrinfo
 * does: a hosts entry for raw.githubusercontent.com (a common workaround where its DNS is blocked) or Docker's
 * extra_hosts still applies.
 *
 * ponytail: c-ares asks only the DNS servers in the resolver config (on Termux, $PREFIX/etc/resolv.conf: 8.8.8.8 by
 * default) and knows no mDNS `.local` names, search domains or NetBIOS. That also applies to an env proxy's own name.
 * When it cannot answer, that refresh fails with a warning and the last notices stay; it never falls back to
 * getaddrinfo. Upgrade path: retry with getaddrinfo in a
 * child process, which process.exit() does not wait for.
 */
async function resolveNoticesHost(resolver: Resolver, hostname: string, family: number) {
  const name = hostname.replace(/\.$/, "").toLowerCase();
  const wanted = (record: { family: number }) => !family || record.family === family;
  // `localhost` is this machine (RFC 6761); Windows answers it without a hosts entry.
  if (name === "localhost") {
    return [
      { address: "127.0.0.1", family: 4 },
      { address: "::1", family: 6 },
    ].filter(wanted);
  }
  let hostsFile = "";
  try {
    hostsFile = readFileSync(HOSTS_FILE, "utf8");
  } catch {
    // No readable hosts file: DNS only.
  }
  const listed = hostsFileAddresses(hostsFile, name).filter(wanted);
  if (listed.length) return listed;
  // Both families, IPv4 first: Node's connect tries the other family too, so IPv6-only (NAT64) networks still connect.
  const addresses: Array<{ address: string; family: number }> = [];
  const queries = (family ? [family] : [4, 6]).map(async (queryFamily) => {
    const answer = await (queryFamily === 4 ? resolver.resolve4(name) : resolver.resolve6(name));
    addresses.push(...answer.map((address) => ({ address, family: queryFamily })));
  });
  try {
    await Promise.any(queries);
  } catch (err) {
    throw (err as AggregateError).errors[0];
  }
  // Some routers drop AAAA queries, and c-ares retries a dropped query for up to ~30 s, past the fetch timeout. Once
  // one family has answered, the other gets a short grace, as in Happy Eyeballs (RFC 8305).
  await Promise.race([Promise.allSettled(queries), sleep(RESOLVE_GRACE_MS)]);
  if (!addresses.length) throw new Error(`${name} has no addresses`);
  return [...addresses].sort((a, b) => a.family - b.family);
}

/** A `lookup` for one notices refresh's connections, and `cancel`, which drops its DNS queries when the refresh ends. */
export function createNoticesHostLookup() {
  const resolver = new Resolver();
  const lookup: LookupFunction = (hostname, options, callback) => {
    const family = options.family === 4 || options.family === 6 ? options.family : 0;
    resolveNoticesHost(resolver, hostname, family).then(
      (addresses) =>
        options.all ? callback(null, addresses) : callback(null, addresses[0]!.address, addresses[0]!.family),
      (err: NodeJS.ErrnoException) => callback(err, "", 4),
    );
  };
  return { lookup, cancel: () => resolver.cancel() };
}
