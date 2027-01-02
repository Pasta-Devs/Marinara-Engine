// Packages' server code on the on-device core (#11270): a package made for the test, installed with its hashes as a real
// one is and its phone file built by the tool package repositories use (scripts/build-package-phone-server.mjs), runs in
// the core's worker, in Chromium and in WebKit. Asked for through the bed's relay, as the interface asks:
// - its routes answer, with Node's built-ins, a file beside its server and the zod it bundles;
// - a chat's lock and the package's own AsyncLocalStorage last across its awaits, one request's never in another's;
// - a package with no phone file stays installed and off, and one whose phone file asks for a built-in a phone lacks
//   fails by that name;
// - a request's body reaches a route whole, sent as text or in pieces;
// - its fetch to the Engine's own address, http://127.0.0.1:7860, is answered inside the core with a local caller's
//   trust, and to any other address by the app's HTTP;
// - a queued job runs with the values of the caller that queued it, zlib data goes both ways between it and Node, and
//   the home folder holds no file;
// - it adds to a file and a table of its own, and starts again with both once the app was closed and opened.
// scripts/regressions/capability-packages/package-files-and-web-routes.regression.ts has the cases that need no browser.
import { createHash } from "node:crypto";
import { deflateSync, inflateSync } from "node:zlib";
import { expect, test, type BrowserContext, type Page } from "@playwright/test";
import {
  builtPhoneServer,
  installedPackageFiles,
  PHONE_PACKAGE_ID,
  PHONE_SERVER_FILE,
} from "../../scripts/regressions/fixtures/phone-package.ts";
import { startBed, type Bed } from "./bed.ts";

let bed: Bed;
let context: BrowserContext;
let core: Page;

async function ask<T>(method: string, path: string, body?: unknown): Promise<T> {
  const raw = body instanceof FormData || body instanceof Uint8Array;
  const response = await fetch(new URL(path, bed.interfaceUrl), {
    method,
    headers: {
      "x-marinara-csrf": "1",
      ...(body === undefined || body instanceof FormData
        ? {}
        : { "content-type": raw ? "application/zip" : "application/json" }),
    },
    body: (raw || body === undefined ? body : JSON.stringify(body)) as BodyInit,
  });
  const text = await response.text();
  expect(response.status, `${method} ${path}: ${text.slice(0, 300)}`).toBe(200);
  return JSON.parse(text) as T;
}
const askPackage = <T>(method: string, path: string, body?: unknown) =>
  ask<T>(method, `/api/${PHONE_PACKAGE_ID}${path}`, body);

test.beforeAll(async ({ browser }) => {
  bed = await startBed();
  const packages = installedPackageFiles([
    { phoneServer: await builtPhoneServer() },
    { id: "no-phone-version", phoneServer: null },
    { id: "needs-net", phoneServer: 'const { connect } = require("node:net");\nexports.activate = () => connect;' },
  ]);
  for (const [path, bytes] of packages) {
    const folders = path.split("/").slice(0, -1);
    folders.forEach((_, index) => bed.files.folders.add(folders.slice(0, index + 1).join("/")));
    bed.files.files.set(path, new Uint8Array(bytes));
  }
  context = await browser.newContext();
  core = await context.newPage();
  await core.goto(bed.coreUrl);
  await expect(core.locator("#state")).toHaveText(/^The Engine's core is ready /u);
});

test.afterAll(async () => {
  await context?.close();
  await bed?.close();
});

test("a package with a phone file runs, and one without it, or whose file cannot load, does not", async () => {
  type Installed = { id: string; version: string; status: string; readiness: string; error: string | null };
  const installed = await ask<Installed[]>("GET", "/api/capability-packages/installed");
  const states = installed.map(({ id, version, status, readiness, error }) => ({
    id,
    version,
    status,
    readiness,
    error,
  }));
  expect(states).toEqual([
    { id: PHONE_PACKAGE_ID, version: "1.0.0", status: "active", readiness: "ready", error: null },
    { id: "no-phone-version", version: "1.0.0", status: "active", readiness: "pending", error: null },
    {
      id: "needs-net",
      version: "1.0.0",
      status: "error",
      readiness: "error",
      error: "needs-net@1.0.0 needs node:net, which this device does not have",
    },
  ]);
  const { capabilityPackages } = await ask<{
    capabilityPackages: { packages: Array<{ id: string; error: string | null }> };
  }>("GET", "/api/admin/runtime-diagnostics");
  expect(capabilityPackages.packages.find(({ id }) => id === "no-phone-version")?.error).toBe(
    "Test package no-phone-version has no phone version yet, so its server code is not available on this device.",
  );
});

test("its route answers with Node's built-ins, a file beside its server and the packages it bundles", async ({
  browserName,
}, info) => {
  const { uuid, nanoid, stack, ...facts } = await askPackage<Record<string, unknown>>("GET", "/facts");
  expect(facts).toEqual({
    version: "1.0.0",
    address: `file:///packages/server/data/capability-packages/versions/${PHONE_PACKAGE_ID}/1.0.0/server.mjs`,
    beside: ["manifest.json", "note.txt", PHONE_SERVER_FILE, "server.mjs"],
    note: "Read beside the server.\n",
    sha256: createHash("sha256").update("phone").digest("hex"),
    parsed: { chatId: "a", label: "b" },
    refused: ["chatId", "label"],
    outside: "nobody",
  });
  expect(uuid).toMatch(/^[\da-f]{8}-[\da-f]{4}-4[\da-f]{3}-[89ab][\da-f]{3}-[\da-f]{12}$/u);
  expect(nanoid).toMatch(/^[\w-]{21}$/u);
  await info.attach("an error's stack in package code", { body: String(stack), contentType: "text/plain" });
  // WebKit's stack gives code from new Function no address at all.
  const address = `marinara-package/${PHONE_PACKAGE_ID}@1.0.0/${PHONE_SERVER_FILE}`;
  if (browserName === "chromium") expect(stack).toContain(address);
});

test("a chat's lock and the package's own context last across its awaits, and no request sees another's", async () => {
  const newChat = () => ask<{ id: string }>("POST", "/api/chats/", { name: "Locked", mode: "conversation" });
  const [one, two] = [await newChat(), await newChat()];
  const url = `${bed.provider.origin}/v1/models`;
  const lock = (chatId: string, label: string) =>
    askPackage<{ read: string[] }>("POST", "/lock", { chatId, label, url });
  // Two requests for one chat and one for another, all at once.
  const answers = await Promise.all([lock(one.id, "first"), lock(one.id, "second"), lock(two.id, "third")]);
  for (const [index, label] of ["first", "second", "third"].entries()) {
    const { read } = answers[index]!;
    // As it starts, after a timer, a request, a file, three turns of a for await, two in Promise.all and the write,
    // then outside its run.
    expect(read, label).toEqual([...Array.from({ length: 10 }, () => label), "nobody"]);
  }
  const events = await askPackage<string[]>("GET", "/events");
  // On one chat each request has the lock to itself, though it awaits; the other chat's does not wait for it.
  const onOne = events.filter((event) => event.endsWith(one.id));
  const order = onOne[0]!.startsWith("first") ? ["first", "second"] : ["second", "first"];
  expect(onOne).toEqual(
    order.flatMap((label) => [`${label} has the lock of ${one.id}`, `${label} gives back the lock of ${one.id}`]),
  );
  const firstBack = events.findIndex((event) => event.includes("gives back"));
  expect(events.slice(0, firstBack)).toContain(`third has the lock of ${two.id}`);
  expect(events.slice(0, firstBack).some((event) => event.endsWith(one.id))).toBe(true);
  // The write made while it held the lock went through, once for each.
  const { metadata } = await ask<{ metadata: string | { phonePackage: string[] } }>("GET", `/api/chats/${one.id}`);
  const kept = typeof metadata === "string" ? JSON.parse(metadata) : metadata;
  expect(kept.phonePackage).toEqual(order);
});

test("a body sent in pieces reaches its route whole", async () => {
  const bytes = new Uint8Array(3 * 1024 * 1024 + 17).map((_, index) => index % 251);
  expect(await askPackage("POST", "/upload", bytes)).toEqual({ bytes: bytes.byteLength });
  const form = new FormData();
  form.set("file", new File([bytes.slice(0, 200_000)], "picture.bin"));
  expect(await askPackage("POST", "/upload", form)).toEqual({ name: "picture.bin", bytes: 200_000 });
});

test("its fetch reaches the Engine at the Engine's own address, and the app's HTTP at any other", async () => {
  type Answer = { status: number; body: Record<string, unknown>; after: string };
  const askFrom = (asked: { url?: string; init?: RequestInit; inject?: object }) =>
    askPackage<Answer>("POST", "/ask", asked);
  const engine = "http://127.0.0.1:7860";
  const after = "the asker";
  // The whole answer, which a caller the Engine does not trust gets without its version.
  const health = await askFrom({ url: `${engine}/api/health` });
  expect(health).toMatchObject({ status: 200, body: { status: "ok", version: expect.any(String) }, after });
  // Only this device may ask for it: a request a proxy forwards for somebody else is refused, as on a computer.
  const refusals = "/api/access/refusals";
  expect(await askFrom({ url: engine + refusals })).toEqual({ status: 200, body: { refusals: [] }, after });
  expect(await askFrom({ inject: { url: refusals } })).toEqual({ status: 200, body: { refusals: [] }, after });
  const forwarded = await askFrom({ url: engine + refusals, init: { headers: { "x-forwarded-for": "203.0.113.9" } } });
  expect(forwarded).toMatchObject({ status: 403, after });
  // A page on another site gets no write through, whatever the address it names.
  const write = { method: "POST", body: JSON.stringify({ name: "From a package" }) };
  const headers = { "content-type": "application/json", "x-marinara-csrf": "1" };
  const lorebooks = `${engine}/api/lorebooks`;
  const crossSite = { ...write, headers: { ...headers, origin: "https://evil.example" } };
  expect(await askFrom({ url: lorebooks, init: crossSite })).toMatchObject({ status: 403 });
  expect(await askFrom({ url: lorebooks, init: { ...write, headers } })).toMatchObject({
    status: 200,
    body: { name: "From a package" },
  });
  expect((await ask<Array<{ name: string }>>("GET", "/api/lorebooks")).map(({ name }) => name)).toEqual([
    "From a package",
  ]);
  // The route it calls runs outside the package's own context, as one called over a socket does.
  expect(await askFrom({ url: `${engine}/api/${PHONE_PACKAGE_ID}/facts` })).toMatchObject({
    status: 200,
    body: { outside: "nobody" },
    after,
  });
  // Any other address, another port of this device among them, goes out through the app.
  const asked = bed.provider.calls.length;
  expect(await askFrom({ url: `${bed.provider.origin}/v1/models` })).toMatchObject({
    status: 200,
    body: { data: [{ id: "bed-model" }] },
    after,
  });
  expect(bed.provider.calls.slice(asked).map(({ path }) => path)).toEqual(["/v1/models"]);
});

test("a queued job keeps its caller's values, zlib data opens on both sides, and the home folder is empty", async () => {
  expect(await askPackage("GET", "/queue")).toEqual({
    bound: "the one who queued it",
    job: "the one who queued it",
    atActivation: "nobody",
    after: "the one who runs it",
  });
  const text = "Kept on both sides, ключ 🔑. ".repeat(500);
  const { deflated, ...facts } = await askPackage<{ deflated: string }>("POST", "/node", {
    text,
    deflated: deflateSync(text).toString("base64"),
  });
  expect(facts).toEqual({ inflated: text, home: "/", secret: "ENOENT" });
  expect(inflateSync(Buffer.from(deflated, "base64")).toString("utf8")).toBe(text);
});

test("it adds to a file and a table of its own, and starts again with both once the app was closed and opened", async () => {
  const [one, two] = [
    { id: "one", body: "Written before the app closed" },
    { id: "two", body: "Written after" },
  ];
  expect(await askPackage("POST", "/journal", { line: "first" })).toEqual(["first"]);
  expect(await askPackage("POST", "/notes", one)).toEqual([one]);
  await bed.relay.flush();
  await core.close();
  core = await context.newPage();
  await core.goto(bed.coreUrl);
  await expect(core.locator("#state")).toHaveText(/^The Engine's core is ready /u);
  expect(await askPackage("POST", "/journal", { line: "second" })).toEqual(["first", "second"]);
  expect(await askPackage("POST", "/notes", two)).toEqual([one, two]);
  // The row from before is still in storage after the save that wrote the new one.
  await bed.relay.flush();
  const stored = [...bed.files.files.keys()].filter((path) => /\/phone_package_notes\/[^/]+\.json$/u.test(path));
  expect(stored.sort()).toEqual(["one", "two"].map((id) => `storage/tables/phone_package_notes/${id}.json`));
});
