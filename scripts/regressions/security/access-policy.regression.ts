// The server's access decision lives in one pure policy. Pin what it says for each
// kind of peer so the owner-facing summary and the hooks can never disagree.
import assert from "node:assert/strict";
import { once } from "node:events";
import { connect, type AddressInfo, type Socket } from "node:net";
import os from "node:os";
import type { FastifyRequest } from "fastify";
import Fastify from "../../../packages/server/node_modules/fastify/fastify.js";
import {
  androidLocalAuthHook,
  isAndroidDeviceRequest,
} from "../../../packages/server/src/middleware/android-local-auth.js";
import { basicAuthHook } from "../../../packages/server/src/middleware/basic-auth.js";
import { csrfProtectionHook } from "../../../packages/server/src/middleware/csrf-protection.js";
import {
  getAccessPolicy,
  getRequestAccess,
  ipAllowlistHook,
  isDockerIp,
  isDockerRuntimeNetworkIp,
  isInIpAllowlist,
  isLoopbackIp,
  isNonRoutableNetworkIp,
  isPrivateNetworkIp,
  isTailscaleIp,
  isTrustedAuthProxyIp,
} from "../../../packages/server/src/middleware/ip-allowlist.js";
import { rateLimitHook } from "../../../packages/server/src/middleware/rate-limit.js";

const ENV_KEYS = [
  "ADMIN_SECRET",
  "ALLOW_UNAUTHENTICATED_PRIVATE_NETWORK",
  "ALLOW_UNAUTHENTICATED_REMOTE",
  "BASIC_AUTH_PASS",
  "BASIC_AUTH_USER",
  "BYPASS_AUTH_DOCKER",
  "BYPASS_AUTH_TAILSCALE",
  "CORS_ORIGINS",
  "CSRF_TRUSTED_ORIGINS",
  "HOST",
  "IP_ALLOWLIST",
  "IP_ALLOWLIST_ENABLED",
  "MARINARA_ANDROID_SECRET",
  "MARINARA_DOCKER",
  "REQUIRE_AUTH_FOR_DOCKER_PROXY",
  "REQUIRE_AUTH_FOR_LOOPBACK_PROXY",
  "TRUSTED_AUTH_PROXY",
  "TRUSTED_HOSTS",
  "TRUSTED_PRIVATE_NETWORKS",
] as const;
const originalEnv = Object.fromEntries(ENV_KEYS.map((key) => [key, process.env[key]]));

const containerAddress = {
  address: "192.168.215.2",
  netmask: "255.255.255.0",
  family: "IPv4" as const,
  mac: "00:00:00:00:00:00",
  internal: false,
  cidr: "192.168.215.2/24",
};
const network = {
  interfaces: { eth0: [containerAddress] },
  gatewayIp: "192.168.215.1",
  containerInterfaceNames: new Set(["eth0"]),
};

function request(ip: string | undefined, headers: Record<string, string> = {}) {
  return {
    headers: { host: "127.0.0.1:7860", ...headers },
    ip,
    raw: { socket: { localAddress: "127.0.0.1" } },
  } as unknown as FastifyRequest;
}

function reset() {
  for (const key of ENV_KEYS) delete process.env[key];
}

try {
  reset();

  const plain = getAccessPolicy(request("127.0.0.1"));
  assert.equal(plain.local, true);
  assert.equal(plain.trustedPeer, true);
  assert.equal(plain.authRequired, false);
  assert.equal(plain.reason, "loopback");

  for (const headers of [{ "x-forwarded-for": "203.0.113.66" }, { host: "marinara.example.com" }]) {
    const relayed = getAccessPolicy(request("127.0.0.1", headers));
    assert.equal(relayed.forwardedLoopback, true, "a relayed loopback peer counts as remote");
    assert.equal(relayed.trustedPeer, false);
    assert.equal(relayed.ipAllowed, false);
    assert.equal(relayed.lockedDown, true);
    assert.equal(relayed.reason, "forwarded-loopback-locked");
  }

  process.env.REQUIRE_AUTH_FOR_LOOPBACK_PROXY = "false";
  assert.equal(getAccessPolicy(request("127.0.0.1", { "x-forwarded-for": "203.0.113.66" })).local, true);
  delete process.env.REQUIRE_AUTH_FOR_LOOPBACK_PROXY;

  assert.equal(getAccessPolicy(request("127.0.0.1", { host: `${os.hostname()}:7860` })).local, true, "own hostname");

  const http10 = (ip: string) =>
    ({
      ...request(ip),
      raw: { httpVersion: "1.0", socket: { localAddress: "127.0.0.1" } },
    }) as unknown as FastifyRequest;
  const nginx = getAccessPolicy(http10("127.0.0.1"));
  assert.equal(nginx.forwardedLoopback, true, "an HTTP/1.0 loopback request is a proxy relay");
  assert.equal(nginx.reason, "forwarded-loopback-locked");

  const lan = getAccessPolicy(request("192.168.1.50"));
  assert.equal(lan.trustedPeer, false);
  assert.equal(lan.lockedDown, true);
  assert.equal(lan.reason, "locked-down");
  process.env.ALLOW_UNAUTHENTICATED_PRIVATE_NETWORK = "true";
  const optIn = getAccessPolicy(request("192.168.1.50"));
  assert.equal(optIn.lockedDown, false);
  assert.equal(optIn.authRequired, false);
  assert.equal(optIn.reason, "private-network-optin");
  // An ISP's CGNAT peer is not a private-network peer unless the operator lists the range.
  assert.equal(getAccessPolicy(request("100.64.1.2")).lockedDown, true);
  // It still counts as non-routable, which CSRF literal-host trust and isReservedIp rely on.
  assert.equal(isNonRoutableNetworkIp("100.64.1.2"), true);
  process.env.TRUSTED_PRIVATE_NETWORKS = "100.64.0.0/10";
  assert.equal(getAccessPolicy(request("100.64.1.2")).reason, "private-network-optin");
  delete process.env.TRUSTED_PRIVATE_NETWORKS;
  delete process.env.ALLOW_UNAUTHENTICATED_PRIVATE_NETWORK;

  process.env.ALLOW_UNAUTHENTICATED_REMOTE = "true";
  const remoteOptIn = getAccessPolicy(request("198.51.100.1"));
  assert.equal(remoteOptIn.lockedDown, false);
  assert.equal(remoteOptIn.reason, "remote-optin");
  delete process.env.ALLOW_UNAUTHENTICATED_REMOTE;

  const tailnetAddress = {
    ...containerAddress,
    address: "100.100.10.20",
    netmask: "255.192.0.0",
    cidr: "100.100.10.20/10",
  };
  const tailnet = { interfaces: { tailscale0: [tailnetAddress] }, platform: "linux" as const };
  const tailscaleRequest = { ...request("100.64.0.42"), raw: { socket: { localAddress: "100.100.10.20" } } } as never;
  const tailscale = getAccessPolicy(tailscaleRequest, tailnet);
  assert.equal(tailscale.trustedInterface, true, "auto mode trusts a Tailscale peer on a Tailscale local address");
  assert.equal(tailscale.reason, "tailscale");
  // Mobile carriers hand out the same range, so the local address must sit on a Tailscale interface.
  const carrier = getAccessPolicy(tailscaleRequest, { interfaces: { rmnet0: [tailnetAddress] }, platform: "android" });
  assert.equal(carrier.trustedInterface, false, "a 100.64.0.0/10 address on mobile data is not a tailnet");
  assert.equal(carrier.reason, "locked-down");
  // macOS and Android give every VPN the same interface name, so Tailscale's IPv6 range has to be there too.
  const tailnetV6 = {
    ...containerAddress,
    address: "fd7a:115c:a1e0::1",
    netmask: "ffff:ffff:ffff::",
    family: "IPv6" as const,
    cidr: "fd7a:115c:a1e0::1/48",
    scopeid: 0,
  };
  for (const [platform, name, addresses, trusted] of [
    ["darwin", "utun4", [tailnetAddress, tailnetV6], true],
    ["darwin", "utun4", [tailnetAddress], false],
    ["darwin", "tailscale0", [tailnetAddress, tailnetV6], false],
    ["android", "tun0", [tailnetAddress, tailnetV6], true],
    ["android", "tun0", [tailnetAddress], false],
  ] as const) {
    const policy = getAccessPolicy(tailscaleRequest, { interfaces: { [name]: [...addresses] }, platform });
    assert.equal(policy.trustedInterface, trusted, `${platform} ${name} with ${addresses.length} address(es)`);
  }

  process.env.BASIC_AUTH_USER = "mari";
  process.env.BASIC_AUTH_PASS = "secret";
  process.env.ADMIN_SECRET = "admin";
  const authed = getAccessPolicy(request("192.168.1.50"));
  assert.equal(authed.authRequired, true);
  assert.equal(authed.basicAuthConfigured, true);
  assert.equal(authed.adminSecretConfigured, true);
  assert.equal(authed.lockedDown, false);
  assert.equal(authed.reason, "password-required");
  reset();

  process.env.IP_ALLOWLIST = "203.0.113.0/24";
  const listed = getAccessPolicy(request("203.0.113.9"));
  assert.equal(listed.allowlisted, true);
  assert.equal(listed.trustedPeer, true);
  assert.equal(listed.ipAllowed, true);
  assert.equal(listed.reason, "allowlisted");
  const unlisted = getAccessPolicy(request("198.51.100.1"));
  assert.equal(unlisted.ipAllowed, false);
  assert.equal(unlisted.trustedPeer, false);
  reset();

  // Any device on the network can answer for a local-network name (mDNS, LLMNR), so a page on one may have
  // been rebound to this server: an address trusts the device, not such a name.
  process.env.IP_ALLOWLIST = "192.168.1.50";
  const ownName = os.hostname().toLowerCase().split(".")[0];
  for (const [host, trusted] of [
    ["192.168.1.5:7860", true],
    ["[fd00::5]:7860", true],
    ["localhost:7860", true],
    [`${ownName}:7860`, true],
    [`${ownName}.local:7860`, true],
    ["rebound.local:7860", false],
    ["rebound:7860", false],
    ["printer.home.arpa:7860", false],
  ] as const) {
    assert.equal(
      getAccessPolicy(request("192.168.1.50", { host })).trustedPeer,
      trusted,
      `allowlisted peer at ${host}`,
    );
  }
  process.env.TRUSTED_HOSTS = "nas.local";
  assert.equal(
    getAccessPolicy(request("192.168.1.50", { host: "nas.local:7860" })).trustedPeer,
    true,
    "a name in TRUSTED_HOSTS keeps the address trust",
  );
  delete process.env.TRUSTED_HOSTS;
  process.env.BASIC_AUTH_USER = "mari";
  process.env.BASIC_AUTH_PASS = "secret";
  const rebound = getAccessPolicy(request("192.168.1.50", { host: "rebound.local:7860" }));
  assert.equal(rebound.authRequired, true, "an allowlisted device on such a name signs in");
  assert.equal(rebound.ipAllowed, true, "it still passes the allowlist, so it gets the login, not 403");
  assert.equal(rebound.rebindableHostWithheld, true);
  assert.equal(rebound.reason, "password-required");
  reset();
  // The open-network opt-ins trust whoever reaches the port; a rebound page reaches it through a visitor's tunnel.
  for (const flag of ["ALLOW_UNAUTHENTICATED_PRIVATE_NETWORK", "ALLOW_UNAUTHENTICATED_REMOTE"] as const) {
    process.env[flag] = "true";
    const reboundOptIn = getAccessPolicy(request("10.8.0.2", { host: "rebound.local:7860" }));
    assert.equal(reboundOptIn.lockedDown, true, `${flag} gives a rebindable name no open access`);
    assert.equal(reboundOptIn.rebindableHostWithheld, true, `${flag}: the log names the name`);
    const ipOptIn = getAccessPolicy(request("10.8.0.2", { host: "10.8.0.1:7860" }));
    assert.equal(ipOptIn.lockedDown, false, `${flag} still opens an IP address`);
    assert.equal(ipOptIn.rebindableHostWithheld, false);
    process.env.TRUSTED_HOSTS = "rebound.local";
    assert.equal(
      getAccessPolicy(request("10.8.0.2", { host: "rebound.local:7860" })).lockedDown,
      false,
      `${flag} keeps a name in TRUSTED_HOSTS open`,
    );
    reset();
  }

  // An IPv4 prefix above /32 is invalid, not an allow-everything entry.
  process.env.IP_ALLOWLIST = "0.0.0.0/33";
  assert.equal(getAccessPolicy(request("198.51.100.1")).ipAllowed, false);
  reset();

  process.env.MARINARA_DOCKER = "true";
  const gateway = getAccessPolicy(request("192.168.215.1"), network);
  assert.equal(gateway.trustedInterface, true);
  assert.equal(gateway.reason, "docker");
  const forwarded = getAccessPolicy(request("192.168.215.1", { "x-forwarded-for": "203.0.113.66" }), network);
  assert.equal(forwarded.trustedInterface, false, "a Docker proxy that forwards a client needs normal auth");
  assert.equal(forwarded.dockerProxyForwarded, true);
  const relayedHost = getAccessPolicy(request("192.168.215.1", { host: "marinara:7860" }), network);
  assert.equal(relayedHost.trustedInterface, false, "a gateway request with a relayed Host needs auth");
  assert.equal(relayedHost.dockerProxyForwarded, true);
  assert.equal(
    getAccessPolicy(http10("192.168.215.1"), network).trustedInterface,
    false,
    "an HTTP/1.0 gateway request needs auth",
  );

  process.env.REQUIRE_AUTH_FOR_DOCKER_PROXY = "false";
  assert.equal(
    getAccessPolicy(request("192.168.215.1", { "x-forwarded-for": "203.0.113.66" }), network).trustedInterface,
    true,
  );
  delete process.env.REQUIRE_AUTH_FOR_DOCKER_PROXY;
  process.env.BASIC_AUTH_USER = "mari";
  process.env.BASIC_AUTH_PASS = "secret";
  const tsRaw = { socket: { localAddress: "100.100.10.20" } };
  const tsPeer = (headers: Record<string, string>) =>
    getAccessPolicy({ ...request("100.64.0.42", headers), raw: tsRaw } as unknown as FastifyRequest, tailnet);
  assert.equal(tsPeer({}).trustedInterface, true, "a direct Tailscale peer stays passwordless");
  assert.equal(
    tsPeer({ "x-forwarded-for": "203.0.113.66" }).trustedInterface,
    false,
    "a forwarded Tailscale peer needs auth",
  );
  assert.equal(
    tsPeer({ host: "box.tail1234.ts.net:7860" }).trustedInterface,
    true,
    "a Host name alone does not end direct Tailscale trust",
  );
  assert.equal(tsPeer({ host: "100.100.10.20:7860" }).trustedPeer, true, "a tailnet address stays passwordless");
  assert.equal(tsPeer({ host: "rebound.local:7860" }).trustedPeer, false, "a rebindable name needs the login");
  process.env.REQUIRE_AUTH_FOR_DOCKER_PROXY = "false";
  assert.equal(
    tsPeer({ "x-forwarded-for": "203.0.113.66" }).trustedInterface,
    false,
    "REQUIRE_AUTH_FOR_DOCKER_PROXY=false does not restore trust for a forwarded Tailscale peer",
  );
  delete process.env.REQUIRE_AUTH_FOR_DOCKER_PROXY;

  const withheld = getAccessPolicy(request("192.168.215.1"), network);
  assert.equal(withheld.trustedInterface, false, "automatic Docker trust stands down once a password is set");
  assert.equal(withheld.dockerAutoWithheld, true);
  assert.equal(withheld.authRequired, true);

  // A forward-auth proxy is trusted by its socket address only, past the login and IP_ALLOWLIST.
  // Broad and invalid entries are dropped, so 0.0.0.0/0 opens nothing.
  process.env.TRUSTED_AUTH_PROXY = "192.168.1.5, 0.0.0.0/0, not-an-ip";
  process.env.IP_ALLOWLIST = "203.0.113.0/24";
  const viaProxy = getAccessPolicy(request("192.168.1.5", { "x-forwarded-for": "198.51.100.1" }));
  assert.equal(viaProxy.trustedPeer, true);
  assert.equal(viaProxy.authRequired, false);
  assert.equal(viaProxy.ipAllowed, true, "the proxy passes IP_ALLOWLIST like a BYPASS_AUTH_* peer");
  assert.equal(viaProxy.local, false);
  assert.equal(viaProxy.reason, "trusted-auth-proxy");
  const spoofed = getAccessPolicy(request("192.168.1.6", { "x-forwarded-for": "192.168.1.5" }));
  assert.equal(spoofed.trustedPeer, false, "a forwarded header never names the proxy");
  assert.equal(spoofed.ipAllowed, false);
  assert.equal(getAccessPolicy(request("198.51.100.1")).trustedPeer, false, "0.0.0.0/0 is refused");
  assert.equal(getAccessPolicy(request("::ffff:192.168.1.5")).trustedPeer, true, "an IPv4-mapped peer matches");
  for (const entry of ["::ffff:0:0/96", "::/0", "2001:4860::/32", "198.51.100.0/24"]) {
    process.env.TRUSTED_AUTH_PROXY = entry;
    assert.equal(getAccessPolicy(request("2001:4860::1")).trustedPeer, false, `${entry} is refused`);
    assert.equal(getAccessPolicy(request("198.51.100.9")).trustedPeer, false, `${entry} is refused`);
  }
  process.env.TRUSTED_AUTH_PROXY = "2001:4860::1";
  assert.equal(getAccessPolicy(request("2001:4860::1")).trustedPeer, true, "a single public address is allowed");
  reset();

  // A proxy on this computer: its visitors skip the login but never get local trust.
  process.env.TRUSTED_AUTH_PROXY = "127.0.0.1";
  const localProxy = getAccessPolicy(request("127.0.0.1", { "x-forwarded-for": "203.0.113.66" }));
  assert.equal(localProxy.trustedPeer, true);
  assert.equal(localProxy.lockedDown, false);
  assert.equal(localProxy.forwardedLoopback, true);
  assert.equal(localProxy.local, false);
  process.env.MARINARA_DOCKER = "true";
  assert.equal(
    getAccessPolicy(request("192.168.215.1"), network).trustedInterface,
    false,
    "a trusted auth proxy withholds automatic Docker trust like a login does",
  );
  reset();

  // request.ip is undefined when the client's connection ended before anything read its address. That is an unknown
  // address: no predicate holds for it, not even where the settings name every address there is.
  Object.assign(process.env, {
    IP_ALLOWLIST: "0.0.0.0/0,::/0",
    TRUSTED_PRIVATE_NETWORKS: "0.0.0.0/0,::/0",
    TRUSTED_AUTH_PROXY: "127.0.0.1,192.168.0.0/16",
    MARINARA_ANDROID_SECRET: "a".repeat(64),
  });
  for (const [name, holds] of Object.entries({
    isLoopbackIp,
    isNonRoutableNetworkIp,
    isPrivateNetworkIp,
    isInIpAllowlist,
    isTailscaleIp,
    isDockerIp,
    isTrustedAuthProxyIp,
    isDockerRuntimeNetworkIp: (ip: string | undefined) =>
      isDockerRuntimeNetworkIp(ip, network.interfaces, network.gatewayIp, network.containerInterfaceNames),
    isAndroidDeviceRequest: (ip: string | undefined) => isAndroidDeviceRequest({ ip }),
  })) {
    assert.equal(holds(undefined), false, `${name} is false without an address`);
  }
  reset();

  // Its policy is the one of a stranger on the internet, whatever the settings trust.
  const login = { BASIC_AUTH_USER: "mari", BASIC_AUTH_PASS: "secret" };
  for (const [env, reason] of [
    [{}, "locked-down"],
    [login, "password-required"],
    [{ IP_ALLOWLIST: "203.0.113.0/24", TRUSTED_AUTH_PROXY: "192.168.1.5" }, "locked-down"],
    [{ ALLOW_UNAUTHENTICATED_PRIVATE_NETWORK: "true" }, "locked-down"],
    [{ MARINARA_DOCKER: "true" }, "locked-down"],
    [
      { MARINARA_DOCKER: "true", BYPASS_AUTH_DOCKER: "true", BYPASS_AUTH_TAILSCALE: "true", ...login },
      "password-required",
    ],
  ] as const) {
    Object.assign(process.env, env);
    const unknown = getAccessPolicy(request(undefined), network);
    const label = `no address with ${Object.keys(env).join(", ") || "nothing set"}`;
    assert.equal(unknown.reason, reason, label);
    assert.equal(unknown.trustedPeer, false, label);
    assert.equal(unknown.ipAllowed, false, label);
    assert.deepEqual(unknown, getAccessPolicy(request("198.51.100.1"), network), label);
    assert.deepEqual(getRequestAccess(request(undefined)), getRequestAccess(request("198.51.100.1")), label);
    reset();
  }

  // The same through a real server, with app.ts's checks in its order. The open-server opt-in and a right password let
  // a stranger in, so the route would run for a client that has gone if only the policy decided.
  const logged: { level: number; msg: string }[] = [];
  const unhandled: unknown[] = [];
  const onUnhandled = (error: unknown) => unhandled.push(error);
  process.on("unhandledRejection", onUnhandled);
  const app = Fastify({
    logger: { level: "warn", stream: { write: (line: string) => logged.push(JSON.parse(line)) } },
  });
  let waitForClose = false;
  const addresses: unknown[] = [];
  const answers: number[] = [];
  let handled = 0;
  app.addHook("onRequest", async ({ raw }) => {
    if (waitForClose && !raw.socket.destroyed) await new Promise((done) => raw.socket.once("close", done));
  });
  app.addHook("onRequest", async ({ ip }) => void addresses.push(ip));
  app.addHook("onSend", async (_request, reply) => void answers.push(reply.statusCode));
  for (const hook of [ipAllowlistHook, rateLimitHook, basicAuthHook, csrfProtectionHook, androidLocalAuthHook]) {
    app.addHook("onRequest", hook);
  }
  app.get("/api/thing", async () => ({ handled: ++handled }));
  try {
    await app.listen({ host: "127.0.0.1", port: 0 });
    const { port } = app.server.address() as AddressInfo;
    const leave = async (goAway: (client: Socket) => void) => {
      const accepted = once(app.server, "connection");
      const client = connect(port, "127.0.0.1").on("error", () => {});
      const [[peer]] = (await Promise.all([accepted, once(client, "connect")])) as [[Socket], unknown];
      const closed = new Promise((done) => peer.once("close", done));
      const authorization = `Basic ${Buffer.from("mari:secret").toString("base64")}`;
      client.write(`GET /api/thing HTTP/1.1\r\nHost: 127.0.0.1:${port}\r\nAuthorization: ${authorization}\r\n\r\n`);
      goAway(client);
      await closed;
      // Every hook and the reply are promise steps after the close, so they are over by the next turn.
      await new Promise((done) => setImmediate(done));
    };
    for (const env of [{ ALLOW_UNAUTHENTICATED_REMOTE: "true" }, login, { IP_ALLOWLIST: "0.0.0.0/0" }]) {
      Object.assign(process.env, env);
      const label = `client gone with ${Object.keys(env).join(", ")}`;

      // The connection closes while an earlier hook waits, before anything has read the address.
      waitForClose = true;
      await leave((client) => client.destroy());
      waitForClose = false;
      assert.deepEqual(addresses.splice(0), [undefined], label);
      assert.deepEqual(answers.splice(0), [403], label);

      // The client resets the connection before the server reads the request, as the iOS web view did (#11546). A system
      // that drops the unread request with the connection has nothing to answer.
      await leave((client) => client.resetAndDestroy());
      assert.deepEqual(
        answers.splice(0),
        addresses.splice(0).map(() => 403),
        label,
      );

      assert.equal(handled, 0, `${label}: the route never runs`);
      assert.deepEqual(logged, [], `${label}: nothing is logged`);
      assert.deepEqual(unhandled, [], `${label}: no unhandled rejection`);

      const next = await fetch(`http://127.0.0.1:${port}/api/thing`);
      assert.equal(next.status, 200, `${label}: the next client is answered as before`);
      assert.deepEqual(await next.json(), { handled: 1 });
      handled = 0;
      addresses.length = answers.length = 0;
      reset();
    }
  } finally {
    await app.close();
    process.off("unhandledRejection", onUnhandled);
  }
} finally {
  for (const key of ENV_KEYS) {
    if (originalEnv[key] === undefined) delete process.env[key];
    else process.env[key] = originalEnv[key];
  }
}

console.log("access-policy regression passed");
