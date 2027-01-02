// @ts-check
// The contract of the app's HTTP (packages/server/src/platform-web/host-http.ts) as cases that run against any app: each
// asks the page to make requests to the test server (http-check-server.mjs) and compares what the page got with what the
// server recorded. Nothing here knows how the page is reached or how the app sends: ios-http.mjs runs them against the
// iPhone app, and Android's check (emulator-http.mjs) can move onto them.
//
//   const { passed, failed } = await runHttpCases({ ask, server, host, second, ... });
//
// Times and memory are printed and never pass or fail, except where a case is about them: pieces that come apart, a
// connection that closes soon, a time limit, and memory that stays flat.
import assert from "node:assert/strict";
import { createServer } from "node:net";
import { GZIP_TEXT, pattern, sha256 } from "./http-check-server.mjs";

const MIB = 1 << 20;
/** An address of the documentation's range, where nothing answers. */
const NOWHERE = "192.0.2.1";

/** @typedef {import("./http-check-page.mjs").Ask} Ask */
/** @typedef {Array<[string, string]>} Headers */
/**
 * @typedef {object} HttpCaseOptions
 * @property {(name: string, ...args: unknown[]) => Promise<any>} ask runs one of the page's functions (httpPage in
 *   http-check-page.mjs) and gives its result
 * @property {Awaited<ReturnType<typeof import("./http-check-server.mjs").startCheckServer>>} server
 * @property {string} host an address the device reaches the server at
 * @property {string} second another one
 * @property {{ name: string, port: number, tls12: number, stranger: number }} tls https ports that lead to the server,
 *   with a certificate for `name`: one the app trusts, the same with TLS 1.2 at most, and one from an authority nobody
 *   knows
 * @property {boolean} decodesGzip whether the app asks for gzip and decodes it when the core named no encoding
 * @property {() => Promise<Record<string, number | null>>} memory the memory of the app's processes in MiB, by name
 * @property {(line: string) => void} say
 * @property {Case[]} [more] cases of this app's own, which run after these
 */
/** @typedef {[string, (context: Context) => Promise<void>]} Case */

/** @param {number} ms */
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
/** @param {number[]} values */
const median = (values) => [...values].sort((a, b) => a - b)[values.length >> 1] ?? 0;
const round = (/** @type {number} */ value) => Math.round(value * 10) / 10;

/** @template T @param {string} what @param {() => T | Promise<T>} test @returns {Promise<NonNullable<T>>} */
export async function waitFor(what, test, timeoutMs = 20_000) {
  const end = Date.now() + timeoutMs;
  for (;;) {
    const value = await test();
    if (value) return /** @type {NonNullable<T>} */ (value);
    if (Date.now() > end) throw new Error(`Timed out waiting for ${what}`);
    await sleep(20);
  }
}

/** A port of this machine where nothing listens. */
export async function deadPort() {
  const probe = createServer();
  await new Promise((resolve) => probe.listen(0, "127.0.0.1", () => resolve(undefined)));
  const { port } = /** @type {import("node:net").AddressInfo} */ (probe.address());
  await new Promise((resolve) => probe.close(() => resolve(undefined)));
  return port;
}

/** @param {Headers} headers @param {string} name */
export const valueOf = (headers, name) => headers.find(([other]) => other.toLowerCase() === name)?.[1];

/** What the server got beside the headers the page sent, which must all have come as they were. @param {Headers} sent @param {Headers} received */
function added(sent, received) {
  for (const [name, value] of sent) {
    const arrived = received.filter(([other]) => other.toLowerCase() === name).map(([, text]) => text);
    assert.deepEqual(arrived, [value], `the server received ${name} as sent`);
  }
  return received.filter(([name]) => !sent.some(([other]) => other === name.toLowerCase()));
}

/** @typedef {HttpCaseOptions & { origin: string, get: (ask: Ask) => Promise<any>, offset: () => Promise<number> }} Context */

/** 20 records 100 ms apart, each with the time it left the server. @param {Context} context @param {number} split */
async function stream({ get, origin, offset, say }, split) {
  const clock = await offset();
  const result = await get({ url: `${origin}/stream?n=20&gap=100&split=${split}` });
  assert.equal(result.status, 200, JSON.stringify(result));
  /** @type {number[]} */
  const delays = [];
  let first = 0;
  let last = 0;
  // A read may end inside a record: the record is there with the piece that ends its line.
  let rest = "";
  for (const { at, text } of result.arrivals) {
    const lines = (rest + text).split("\n");
    rest = lines.pop() ?? "";
    for (const line of lines) {
      const [index, sentAt] = line.split(" ").map(Number);
      assert.equal(index, delays.length, "the records are whole and in order");
      delays.push(Math.round(at - clock - sentAt));
      first ||= at;
      last = at;
    }
  }
  assert.equal(delays.length, 20, "every record arrived");
  assert.equal(rest, "", "the reply ended with a whole record");
  say(
    `${split ? `each record in two writes ${split} ms apart` : "20 pieces 100 ms apart"}: ${result.pieces} reads, ` +
      `${last - first} ms from first to last; ms from the server to the page: ${delays.join(" ")} ` +
      `(median ${median(delays)}, most ${Math.max(...delays)})`,
  );
  assert.ok(last - first >= 1000, "the pieces came as they left, not together");
  assert.ok(median(delays) < 250, "a piece reached the page soon after it left the server");
  return result;
}

/** @type {Case[]} */
const CASES = [
  [
    "headers reach the server as sent, plus only what HTTP needs",
    async ({ get, origin, host, server, decodesGzip, say }) => {
      /** @type {Headers} */
      const sent = [
        ["accept", "*/*"],
        ["authorization", "Bearer check-only"],
        ["cookie", "sent=by-the-core"],
        ["user-agent", "marinara-check"],
        ["accept-encoding", "identity"],
        ["x-check", "one"],
      ];
      const full = await get({ url: `${origin}/echo`, headers: sent });
      assert.equal(full.status, 200, JSON.stringify(full));
      const extra = added(sent, JSON.parse(full.text).headers);
      say(`with ${sent.length} headers sent, the server also got ${JSON.stringify(extra)}`);
      const names = (/** @type {Headers} */ headers) => headers.map(([name]) => name.toLowerCase()).sort();
      assert.deepEqual(names(extra), ["connection", "host"]);
      assert.equal(valueOf(extra, "host"), `${host}:${server.port}`);

      /** @type {Headers} */
      const few = [["x-check", "two"]];
      const bare = await get({ url: `${origin}/echo`, headers: few, method: "POST", body: "hello" });
      const more = added(few, JSON.parse(bare.text).headers);
      say(`with one header and a body, it also got ${JSON.stringify(more)}`);
      assert.deepEqual(names(more), [
        ...(decodesGzip ? ["accept-encoding"] : []),
        "connection",
        "content-length",
        "host",
      ]);
      assert.equal(valueOf(more, "content-length"), "5");
    },
  ],
  [
    "bodies of 1 byte, 1 MiB and 20 MiB go up whole, and 20 MiB come down whole",
    async ({ get, origin, say }) => {
      for (const size of [1, MIB, 20 * MIB]) {
        const result = await get({ url: `${origin}/echo`, method: "POST", bodySize: size });
        assert.equal(result.status, 200, JSON.stringify(result));
        const { bodyLength, bodySha256 } = JSON.parse(result.text);
        assert.equal(bodyLength, size);
        assert.equal(bodySha256, result.sentSha256, `the ${size} bytes arrived as sent`);
        say(`${size} bytes up in ${result.ms} ms, same SHA-256`);
      }
      const down = await get({ url: `${origin}/bytes?size=${20 * MIB}` });
      assert.equal(down.sha256, sha256(pattern(20 * MIB)), "the reply arrived as the server sent it");
      say(`20 MiB down in ${down.ms} ms, ${down.pieces} pieces of at most ${down.largest} bytes, same SHA-256`);
      assert.ok(down.largest <= 65_536, "no piece is larger than 64 KiB");
    },
  ],
  ["a reply streams: 20 pieces 100 ms apart", async (context) => void (await stream(context, 0))],
  [
    "a record written in two halves comes in two pieces and is whole",
    async (context) => {
      const { pieces } = await stream(context, 20);
      assert.ok(pieces > 20, `some records came in two pieces (${pieces} reads)`);
    },
  ],
  [
    "the answers to HEAD and with 204, 205 and 304 have no body",
    async ({ get, origin }) => {
      const head = await get({ url: `${origin}/echo`, method: "HEAD" });
      assert.deepEqual([head.status, head.hasBody], [200, false], JSON.stringify(head));
      for (const code of [204, 205, 304]) {
        const answer = await get({ url: `${origin}/status?code=${code}` });
        assert.deepEqual([answer.status, answer.hasBody], [code, false], JSON.stringify(answer));
      }
    },
  ],
  [
    "gzip comes back as the server sent it when the core asked for it",
    async ({ get, origin, decodesGzip, say }) => {
      const packed = await get({ url: `${origin}/gzip`, headers: [["accept-encoding", "gzip"]] });
      assert.equal(packed.sha256, valueOf(packed.headers, "x-sha256"), "the compressed bytes are the server's");
      assert.equal(valueOf(packed.headers, "content-encoding"), "gzip");
      const plain = await get({ url: `${origin}/gzip` });
      assert.equal(plain.text, GZIP_TEXT);
      assert.equal(valueOf(plain.headers, "content-encoding"), undefined);
      say(
        `${packed.size} compressed bytes; without Accept-Encoding ${plain.size} bytes, ` +
          (decodesGzip ? "decoded by the app" : "which the server sent uncompressed: the app asks for nothing"),
      );
    },
  ],
  [
    "one exchange: no redirect is followed and no request repeated",
    async ({ get, origin, server, say }) => {
      const moved = await get({ url: `${origin}/redirect` });
      assert.deepEqual([moved.status, valueOf(moved.headers, "location")], [302, "/never"], JSON.stringify(moved));
      const busy = await get({ url: `${origin}/unavailable` });
      assert.deepEqual([busy.status, valueOf(busy.headers, "retry-after")], [503, "0"], JSON.stringify(busy));
      assert.equal((await get({ url: `${origin}/proxy-auth` })).status, 407);
      assert.equal((await get({ url: `${origin}/request-timeout`, method: "POST", body: "once" })).status, 408);
      const odd = await get({ url: `${origin}/status?code=600` });
      assert.ok(odd.error, "a status of 600 is no answer");
      await sleep(1000);
      const counts = ["/redirect", "/never", "/unavailable", "/proxy-auth", "/request-timeout"].map(
        (path) => `${path} ${server.hits(path).length}`,
      );
      say(`requests the server saw: ${counts.join(", ")}; a status of 600: ${odd.error.code}, "${odd.error.message}"`);
      assert.deepEqual(counts, ["/redirect 1", "/never 0", "/unavailable 1", "/proxy-auth 1", "/request-timeout 1"]);
    },
  ],
  [
    "a repeated header comes back as separate pairs, and no cookie is kept",
    async ({ get, origin }) => {
      const { headers } = await get({ url: `${origin}/repeat` });
      const pairs = headers.filter((/** @type {[string, string]} */ [name]) =>
        ["x-repeat", "set-cookie"].includes(name),
      );
      assert.deepEqual(pairs, [
        ["x-repeat", "one"],
        ["x-repeat", "two"],
        ["set-cookie", "check-a=1; Path=/"],
        ["set-cookie", "check-b=2; Path=/"],
      ]);
      const next = JSON.parse((await get({ url: `${origin}/echo` })).text);
      assert.equal(valueOf(next.headers, "cookie"), undefined, "the next request carries no cookie");
    },
  ],
  [
    "connectTo takes a made-up name to the address given, and to no other",
    async ({ get, server, host, second, say }) => {
      const name = `pinned.marinara-check.test:${server.port}`;
      const ways = [];
      for (const address of [host, second, host]) {
        const answer = await get({ url: `http://${name}/echo`, connectTo: address });
        assert.equal(answer.status, 200, JSON.stringify(answer));
        assert.equal(answer.reachedAddress, address);
        const { headers, connection, local } = JSON.parse(answer.text);
        assert.equal(valueOf(headers, "host"), name);
        ways.push({ connection, local });
      }
      const [one, two, three] = ways;
      assert.notEqual(two?.connection, one?.connection, "the second address has a connection of its own");
      assert.notEqual(three?.connection, two?.connection, "no connection carries a request for another address");
      const refused = await get({ url: `http://pinned.marinara-check.test:${await deadPort()}/echo`, connectTo: host });
      assert.equal(refused.error?.code, "ECONNREFUSED", JSON.stringify(refused));
      say(
        `the server got them on ${ways.map(({ local, connection }) => `${local} (connection ${connection})`).join(", ")}; ` +
          `a port where nothing listens: ${refused.error.code}, "${refused.error.message}" after ${refused.ms} ms`,
      );
    },
  ],
  [
    "TLS: the certificate is checked against the URL's name, for every connection",
    async ({ get, host, tls, say }) => {
      const other = "other-name.marinara-check.test";
      const before = await get({ url: `https://${other}:${tls.port}/echo`, connectTo: host });
      const good = await get({ url: `https://${tls.name}:${tls.port}/echo`, connectTo: host });
      assert.deepEqual([good.status, good.reachedAddress], [200, host], JSON.stringify(good));
      assert.equal(valueOf(JSON.parse(good.text).headers, "host"), `${tls.name}:${tls.port}`);
      const after = await get({ url: `https://${other}:${tls.port}/echo`, connectTo: host });
      const address = await get({ url: `https://${host}:${tls.port}/echo`, connectTo: host });
      const stranger = await get({ url: `https://${tls.name}:${tls.stranger}/echo`, connectTo: host });
      // A session the server takes up again carries no certificate, so it may only serve the name it was made for.
      for (let turn = 0; turn < 2; turn += 1) {
        const old = await get({ url: `https://${tls.name}:${tls.tls12}/echo`, connectTo: host });
        assert.equal(old.status, 200, JSON.stringify(old));
      }
      const session = await get({ url: `https://${other}:${tls.tls12}/echo`, connectTo: host });
      const refused = {
        "another name": before,
        "another name after the right one": after,
        "the bare address": address,
        "an unknown authority": stranger,
        "another name after two TLS 1.2 sessions": session,
      };
      for (const [what, answer] of Object.entries(refused)) {
        assert.ok(answer.error, `${what} is refused: ${JSON.stringify(answer)}`);
        say(`${what}: "${answer.error.message.split("\n")[0]}"`);
      }
    },
  ],
  [
    "stopping closes the connection, at every stage",
    async ({ ask, origin, server, say }) => {
      /** The connection of the last request for a path. @param {string} path */
      const connectionOf = (path) => waitFor(`the server to get ${path}`, () => server.hits(path).at(-1)?.connection);
      /** @param {import("./http-check-server.mjs").ConnectionRecord} connection @param {number} since */
      const closed = async (connection, since) => {
        await waitFor("the connection to close", () => connection.closedAt !== null);
        return Number(connection.closedAt) - since;
      };
      await ask("start", "nowhere", { url: "http://nowhere.marinara-check.test/", connectTo: NOWHERE }, false);
      await sleep(300);
      let since = Date.now();
      await ask("abort", "nowhere");
      const { error } = await ask("outcome", "nowhere");
      const connecting = Date.now() - since;
      say(`abort while connecting: the request failed with ${error.name} ${connecting} ms later`);
      // The driver's own time is in it. A request that goes on past the abort fails after the 10 seconds for connecting.
      assert.ok(connecting < 5000, `stopping a request that connects took ${connecting} ms`);

      await ask("start", "hang", { url: `${origin}/hang` }, false);
      const hanging = await connectionOf("/hang");
      await sleep(300);
      since = Date.now();
      await ask("abort", "hang");
      const times = { "abort before the headers": await closed(hanging, since) };
      assert.ok((await ask("outcome", "hang")).error, "the request failed");
      for (const how of ["cancel", "abort"]) {
        const answer = await ask("start", how, { url: `${origin}/slow` });
        assert.equal(answer.status, 200, JSON.stringify(answer));
        const slow = await connectionOf("/slow");
        await ask("read", how, 2);
        since = Date.now();
        await ask(how, how);
        Object.assign(times, { [`${how} after two pieces`]: await closed(slow, since) });
      }
      say(
        Object.entries(times)
          .map(([what, ms]) => `${what}: closed after ${ms} ms`)
          .join("; "),
      );
      assert.ok(Math.max(...Object.values(times)) < 2000);
    },
  ],
  [
    "a 300 MiB reply read slowly waits in the server, and memory stays flat",
    async ({ ask, origin, server, memory, say }) => {
      const before = await memory();
      const answer = await ask("start", "big", { url: `${origin}/big?size=${300 * MIB}` });
      assert.equal(answer.status, 200, JSON.stringify(answer));
      const reading = ask("slowRead", "big", 10, 50);
      const samples = [];
      for (let sample = 0; sample < 3; sample += 1) {
        await sleep(3000);
        samples.push({ written: round(server.big.written / MIB), ...(await memory()) });
      }
      const { read, pieces, largest } = await reading;
      say(`memory in MiB before: ${JSON.stringify(before)}; every 3 s: ${JSON.stringify(samples)}`);
      say(
        `the page read ${round(read / MIB)} MiB in ${pieces} pieces of at most ${largest} bytes, the server wrote ` +
          `${round(server.big.written / MIB)} MiB of 300`,
      );
      assert.ok(server.big.written - read < 64 * MIB, "the server could not write far ahead of the page");
      for (const [name, start] of Object.entries(before)) {
        const most = Math.max(...samples.map((sample) => /** @type {Record<string, number>} */ (sample)[name] ?? 0));
        if (start !== null) assert.ok(most - start < 64, `the memory of ${name} stayed flat (${start} to ${most} MiB)`);
      }
      await waitFor("the server to see the reply stopped", () => server.big.closed);
    },
  ],
  [
    "a reply that breaks off fails with a code",
    async ({ ask, origin, say }) => {
      await ask("start", "truncated", { url: `${origin}/truncate` });
      const { read, error } = await ask("readToEnd", "truncated");
      say(`read ${read} of 100000 bytes, then ${error?.code}: "${error?.message}"`);
      assert.deepEqual([read, typeof error?.code], [1000, "string"]);
    },
  ],
  [
    "a reply may pause for 30 seconds, and an address that never answers fails after 10",
    async ({ get, origin, say }) => {
      const [paused, nowhere] = await Promise.all([
        get({ url: `${origin}/pause?ms=30000` }),
        get({ url: "http://nowhere.marinara-check.test/", connectTo: NOWHERE }),
      ]);
      assert.equal(paused.text, "first\nsecond\n", JSON.stringify(paused));
      assert.ok(paused.ms >= 30_000);
      say(
        `the paused reply was whole after ${paused.ms} ms; ${NOWHERE}: ${nowhere.error?.code} after ${nowhere.ms} ms, ` +
          `"${nowhere.error?.message}"`,
      );
      // Some networks refuse the address at once, and then nothing waits for the limit.
      if (nowhere.ms < 5000) assert.match(String(nowhere.error?.code), /^(ENETUNREACH|EHOSTUNREACH|ECONNREFUSED)$/);
      else {
        assert.equal(nowhere.error?.code, "UND_ERR_CONNECT_TIMEOUT");
        assert.ok(nowhere.ms >= 9500 && nowhere.ms < 15_000, "the app gave up after its 10 seconds");
      }
    },
  ],
  [
    "resolve gives a real name's addresses, and none for a name that does not exist",
    async ({ ask, say }) => {
      const real = await ask("resolve", "example.com");
      assert.ok(real.addresses?.length > 0, JSON.stringify(real));
      for (const { address, family } of real.addresses) assert.equal(family, address.includes(":") ? 6 : 4);
      assert.deepEqual(await ask("resolve", `nx-${Date.now()}.example.com`), { addresses: [] });
      say(`example.com: ${real.addresses.map((/** @type {{ address: string }} */ { address }) => address).join(", ")}`);
    },
  ],
  [
    "forty requests at once each get their own answer",
    async ({ ask, get, origin, server }) => {
      const names = Array.from({ length: 40 }, (_, index) => `many-${index}`);
      const before = server.hits("/hang").length;
      await Promise.all(names.map((name) => ask("start", name, { url: `${origin}/hang` }, false)));
      await waitFor("the server to get all forty", () => server.hits("/hang").length === before + 40);
      assert.equal((await get({ url: `${origin}/echo` })).status, 200, "one more request goes through beside them");
      await Promise.all(names.map((name) => ask("abort", name)));
      await waitFor("every connection to close", () => server.connections.every(({ closedAt }) => closedAt !== null));
    },
  ],
  [
    "the time to the headers of a small request, ten in a row",
    async ({ ask, origin, host, tls, say }) => {
      for (const [scheme, request] of /** @type {Array<[string, Ask]>} */ ([
        ["http", { url: `${origin}/echo` }],
        ["https", { url: `https://${tls.name}:${tls.port}/echo`, connectTo: host }],
      ])) {
        const times = await ask("times", request, 10);
        const total = times.reduce((/** @type {number} */ sum, /** @type {number} */ ms) => sum + ms, 0);
        say(`${scheme}: ${round(total / 10)} ms on average (${times.map(round).join(" ")})`);
      }
    },
  ],
];

/**
 * Runs every case, also after one that failed.
 * @param {HttpCaseOptions} options
 */
export async function runHttpCases(options) {
  const { ask, server, host, say, more = [] } = options;
  /** @type {Context} */
  const context = {
    ...options,
    origin: `http://${host}:${server.port}`,
    get: (request) => ask("fetch", request),
    /** The page's clock minus this machine's, from the quickest of a few questions. */
    async offset() {
      let best = { trip: Infinity, offset: 0 };
      for (let sample = 0; sample < 7; sample += 1) {
        const before = Date.now();
        const now = await ask("now");
        const trip = Date.now() - before;
        if (trip < best.trip) best = { trip, offset: now - before - trip / 2 };
      }
      return best.offset;
    },
    say: (line) => say(`  ${line}`),
  };
  /** @type {string[]} */
  const passed = [];
  /** @type {string[]} */
  const failed = [];
  for (const [name, run] of [...CASES, ...more]) {
    const started = Date.now();
    say(name);
    try {
      await run(context);
      passed.push(name);
      say(`  passed (${Date.now() - started} ms)`);
    } catch (error) {
      failed.push(name);
      say(`  FAILED: ${error instanceof Error ? error.message : error}`);
    }
  }
  return { passed, failed };
}
