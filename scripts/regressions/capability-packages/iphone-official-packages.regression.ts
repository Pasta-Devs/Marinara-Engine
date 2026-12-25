// The iPhone app's rule that package code comes only from the official catalog (#11634). The whole core runs as the
// phone app gets it (scripts/build-web-core.mjs), with the app's side played here: the settings the app hands over, an
// in-memory data folder and an HTTP that answers for GitHub and for one other host, or for neither.
//
// With OFFICIAL_PACKAGES_KEY handed over, as the iPhone's embedder does (mobile/core/ios-embedder.mjs):
// - the core reads the official catalog whatever MARINARA_AGENT_CATALOG_URL names, and asks no other host for anything;
// - a package from it installs, starts offline, updates, and rolls back to the version before when an update fails, and
//   its code finds no key in its environment;
// - the same data folder on another iPhone, which has a key of its own, runs none of its packages' code and serves none
//   of it, says so in the installed list, keeps the packages' own files and runs a package again once it is downloaded
//   there; an update that fails there goes back to no version the other iPhone downloaded, and a refused package can be
//   uninstalled;
// - with this iPhone's own key too, a package folder it did not download does not start, nor does one whose code was
//   changed together with its record, and packages without code are not held to the rule;
// - an empty key, which the app hands over when the keychain does not answer, runs nothing, refuses an install and
//   changes nothing, so the packages run again with the key;
// - a profile import and its undo write nothing under the package store.
// Without the setting, as on Android, the configured catalog counts and a package folder starts however it came.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { buildWebCore, SHIPPED_FOLDER, writeShippedFiles } from "../../build-web-core.mjs";
import { APP_VERSION } from "../../../packages/shared/src/constants/defaults.ts";
import { MemoryBackend } from "../fixtures/device-files-backend.ts";
import { runNamedCases } from "../fixtures/named-cases.ts";
import { loadPhoneBundle } from "../fixtures/phone-bundle.ts";
import { installedPackageFiles, PHONE_PACKAGE_ID } from "../fixtures/phone-package.ts";

type Any = any;
type Entry = typeof import("../../../packages/server/src/core-entry.ts");
type Core = Awaited<ReturnType<Entry["startCore"]>>;

const root = fileURLToPath(new URL("../../../", import.meta.url));
const AdmZip = createRequire(join(root, "packages/server/package.json"))("adm-zip") as new (data?: Buffer) => {
  addFile(name: string, data: Buffer): void;
  toBuffer(): Buffer;
};
const scratch = mkdtempSync(join(tmpdir(), "iphone-official-packages-"));
process.on("exit", () => rmSync(scratch, { recursive: true, force: true }));

const { text } = await buildWebCore({ root, minify: false });
const manifest = await writeShippedFiles({ root, out: scratch });
const shipped = {
  manifest,
  read: async (path: string) => new Uint8Array(readFileSync(join(scratch, SHIPPED_FOLDER, ...path.split("/")))),
};

const THIS_IPHONE = "11".repeat(32);
const OTHER_IPHONE = "22".repeat(32);
const GITHUB = "raw.githubusercontent.com";
const ELSEWHERE = "packages.example";
const ELSEWHERE_CATALOG = `https://${ELSEWHERE}/catalog.json`;
const STORE = "capability-packages/";

// ── The hosts ──

/** What each host serves, by its address without the branch of Marinara-Agents; nothing while the phone is offline. */
const served = new Map<string, Uint8Array>();
let offline = false;
/** Every host the core asked for. */
const asked = new Set<string>();
const http = {
  async resolve(hostname: string) {
    asked.add(hostname);
    if (offline || ![GITHUB, ELSEWHERE].includes(hostname)) {
      throw Object.assign(new Error(`getaddrinfo EAI_AGAIN ${hostname}`), { code: "EAI_AGAIN" });
    }
    return [{ address: "185.199.108.133", family: 4 as const }];
  },
  async request(request: Any) {
    const { hostname, pathname } = new URL(request.url);
    const body = served.get(
      `${hostname}/${pathname
        .split("/")
        .slice(hostname === GITHUB ? 4 : 1)
        .join("/")}`,
    );
    return {
      status: body ? 200 : 404,
      headers: [["content-type", pathname.endsWith(".json") ? "text/plain" : "application/octet-stream"]],
      reachedAddress: request.connectTo,
      body: new Response(body && new Uint8Array(body)).body,
    };
  },
};

type Published = { id: string; version: string; phoneServer?: string; restartRequired?: boolean };
const sha256 = (bytes: Uint8Array | string) => createHash("sha256").update(bytes).digest("hex");
/** Says that the package's code ran, and which key its environment shows. */
const REPORTS = (id: string, version: string) =>
  `exports.activate = () => { globalThis.packageRuns.push(["${id}@${version}", process.env.OFFICIAL_PACKAGES_KEY]); };`;
const packageRuns: Array<[string, string | undefined]> = ((globalThis as Any).packageRuns = []);
/** The versions whose code ran since the last call. */
const takeRuns = () => packageRuns.splice(0).map(([version]) => version);

/** Puts a catalog on `host` with these packages, each with code for the core and the interface, and goes online. */
function publish(host: typeof GITHUB | typeof ELSEWHERE, packages: Published[]) {
  offline = false;
  for (const address of [...served.keys()]) if (address.startsWith(`${host}/`)) served.delete(address);
  const base = host === GITHUB ? `https://${GITHUB}/Pasta-Devs/Marinara-Agents/main` : `https://${ELSEWHERE}`;
  const entries = packages.map(({ id, version, phoneServer = REPORTS(id, version), restartRequired = true }) => {
    const files = new Map([
      ["server.mjs", "export const activate = () => {};"],
      ["phone-server.js", phoneServer],
      ["client.js", `export const from = "${host}";`],
    ]);
    const listed = {
      schemaVersion: 2,
      capabilityApi: { major: 1, minor: 877 },
      builtAgainst: { engineVersion: "2.5.4", engineCommit: "0".repeat(40) },
      id,
      name: `Test package ${id}`,
      version,
      description: "Made for the phone tests.",
      engine: { min: "2.3.0", maxExclusive: "99.0.0" },
      kind: ["agent"],
      entrypoints: { server: "server.mjs", phoneServer: "phone-server.js", client: "client.js" },
      permissions: ["routes", "storage"],
      restartRequired,
      files: [...files].map(([path, code]) => ({ path, bytes: Buffer.byteLength(code), sha256: sha256(code) })),
    };
    const zip = new AdmZip();
    zip.addFile("manifest.json", Buffer.from(JSON.stringify(listed)));
    for (const [path, code] of files) zip.addFile(path, Buffer.from(code));
    const bytes = zip.toBuffer();
    const file = `artifacts/${id}-${version}.zip`;
    served.set(`${host}/${file}`, bytes);
    return {
      manifest: listed,
      artifact: { url: `${base}/${file}`, sha256: sha256(bytes), bytes: bytes.byteLength },
    };
  });
  const catalog = { schemaVersion: 1, generatedAt: "2026-12-25T00:00:00.000Z", packages: entries };
  const at = host === GITHUB ? `catalog/v${APP_VERSION.split(".")[0]}/catalog.json` : "catalog.json";
  served.set(`${host}/${at}`, Buffer.from(JSON.stringify(catalog)));
}

// ── The phone ──

/** The core on `files`, as the app starts it, with `settings` handed over. Run through withPhone, which closes it. */
async function withPhone(files: MemoryBackend, settings: Record<string, string>, use: (core: Core) => Promise<void>) {
  const entry = await loadPhoneBundle<Entry>(text);
  entry.provideHostSettings({ LOG_LEVEL: "silent", ...settings });
  entry.provideHostHttp(http as Any);
  entry.provideShippedFiles(shipped);
  await entry.openDeviceFiles(files, "/packages/server/data");
  const core = await entry.startCore();
  try {
    await use(core);
  } finally {
    await core.close();
  }
}
const iPhone = (key: string) => ({ OFFICIAL_PACKAGES_KEY: key });

async function ask(core: Core, method: string, path: string, body?: unknown, headers: Record<string, string> = {}) {
  const form = body instanceof FormData;
  const response = await core.handle(
    new Request(`http://localhost${path}`, {
      method,
      headers: body === undefined || form ? headers : { "content-type": "application/json", ...headers },
      body: body === undefined ? undefined : form ? body : JSON.stringify(body),
    }),
  );
  const answer = await response.text();
  let json: Any;
  try {
    json = JSON.parse(answer);
  } catch {
    json = undefined;
  }
  return { status: response.status, text: answer, json };
}

/** Installs the version of `id` the catalog lists. */
async function install(core: Core, id: string) {
  const catalog = await ask(core, "GET", "/api/capability-packages/catalog");
  const entry = (catalog.json?.packages as Any[] | undefined)?.find((item) => item.manifest.id === id);
  assert.ok(entry, `the catalog lists ${id}: ${catalog.text.slice(0, 300)}`);
  return ask(core, "POST", `/api/capability-packages/${id}/install`, {
    expectedVersion: entry.manifest.version,
    expectedArtifactSha256: entry.artifact.sha256,
  });
}

/** Each installed package as "id version readiness", with "not downloaded here" when the list says so. */
const installed = async (core: Core) =>
  ((await ask(core, "GET", "/api/capability-packages/installed")).json as Any[])
    .map(
      ({ id, version, readiness, notDownloadedHere }) =>
        `${id} ${version} ${readiness}${notDownloadedHere ? ", not downloaded here" : ""}`,
    )
    .sort();
const clientBundle = (core: Core, id: string) => ask(core, "GET", `/api/capability-packages/${id}/client`);

/** The data folder as a backup brings it to another device: every file, each a copy. */
function copyOf(files: MemoryBackend) {
  const copy = new MemoryBackend();
  for (const folder of files.folders) copy.folders.add(folder);
  for (const [path, bytes] of files.files) copy.files.set(path, bytes.slice());
  return copy;
}
/** A data folder that holds `written` and nothing else. */
function folderWith(written: Map<string, Uint8Array>) {
  const files = new MemoryBackend();
  for (const [path, bytes] of written) {
    for (let at = path.indexOf("/"); at > 0; at = path.indexOf("/", at + 1)) files.folders.add(path.slice(0, at));
    files.files.set(path, bytes);
  }
  return files;
}
/** Every file of the package store and what it holds. */
const storeOf = (files: MemoryBackend) =>
  [...files.files]
    .filter(([path]) => path.startsWith(STORE))
    .map(([path, bytes]) => `${path} ${sha256(bytes)}`)
    .sort();

/** This iPhone's data folder, with "lantern" 1.1.0 (and 1.0.0 kept) and "compass" 1.0.0 downloaded on it. */
const own = new MemoryBackend();
const LANTERN_DATA = "package-data/lantern/notes.json";

await runNamedCases([
  {
    name: "on an iPhone the official catalog counts, whatever address is configured",
    run: async () => {
      publish(GITHUB, [
        { id: "lantern", version: "1.0.0" },
        { id: "compass", version: "1.0.0" },
      ]);
      publish(ELSEWHERE, [{ id: "stranger", version: "1.0.0" }]);
      const settings = { ...iPhone(THIS_IPHONE), MARINARA_AGENT_CATALOG_URL: ELSEWHERE_CATALOG };
      await withPhone(own, settings, async (core) => {
        const catalog = await ask(core, "GET", "/api/capability-packages/catalog");
        assert.deepEqual((catalog.json.packages as Any[]).map((entry) => entry.manifest.id).sort(), [
          "compass",
          "lantern",
        ]);
        for (const id of ["lantern", "compass"]) {
          const taken = await install(core, id);
          assert.equal(taken.status, 200, taken.text);
        }
        const stranger = await ask(core, "POST", "/api/capability-packages/stranger/install", {
          expectedVersion: "1.0.0",
          expectedArtifactSha256: sha256(served.get(`${ELSEWHERE}/artifacts/stranger-1.0.0.zip`)!),
        });
        assert.notEqual(stranger.status, 200, "a package of the other catalog does not install");
      });
      assert.ok(asked.has(GITHUB));
      assert.ok(!asked.has(ELSEWHERE), "nothing is asked of the configured address");
    },
  },
  {
    name: "a package this iPhone downloaded starts offline, updates, and rolls back when an update fails",
    run: async () => {
      takeRuns();
      offline = true;
      await withPhone(own, iPhone(THIS_IPHONE), async (core) => {
        assert.deepEqual(await installed(core), ["compass 1.0.0 ready", "lantern 1.0.0 ready"]);
        assert.deepEqual(packageRuns, [
          ["lantern@1.0.0", undefined],
          ["compass@1.0.0", undefined],
        ]);
        const client = await clientBundle(core, "lantern");
        assert.equal(client.status, 200, client.text);
        assert.match(client.text, /raw\.githubusercontent\.com/u);
        publish(GITHUB, [{ id: "lantern", version: "1.1.0" }]);
        const updated = await install(core, "lantern");
        assert.equal(updated.status, 200, updated.text);
        assert.equal(updated.json.previousVersion, "1.0.0");
        assert.equal((await clientBundle(core, "lantern")).status, 200, "the version before serves until the restart");
      });
      takeRuns();
      await withPhone(own, iPhone(THIS_IPHONE), async (core) => {
        assert.deepEqual(takeRuns().sort(), ["compass@1.0.0", "lantern@1.1.0"]);
        publish(GITHUB, [
          { id: "lantern", version: "1.2.0", phoneServer: 'exports.activate = () => { throw new Error("broken"); };' },
        ]);
        // Storage that fails to read the running version's mark during the update costs no version to go back to.
        let refused = 0;
        own.refuse = (call) => call === `read ${STORE}versions/lantern/1.1.0/.downloaded-here` && ++refused > 0;
        const broken = await install(core, "lantern");
        own.refuse = null;
        assert.equal(broken.status, 200, broken.text);
        assert.ok(refused > 0, "the mark was asked for");
      });
      takeRuns();
      offline = true;
      await withPhone(own, iPhone(THIS_IPHONE), async (core) => {
        assert.deepEqual(await installed(core), ["compass 1.0.0 ready", "lantern 1.1.0 ready"]);
        assert.deepEqual(takeRuns().sort(), ["compass@1.0.0", "lantern@1.1.0"], "the version before runs again");
      });
      own.folders.add("package-data").add("package-data/lantern");
      own.files.set(LANTERN_DATA, Buffer.from('{"kept":true}'));
    },
  },
  {
    name: "the same data folder on another iPhone runs no package until that iPhone downloads it",
    run: async () => {
      const restored = copyOf(own);
      takeRuns();
      await withPhone(restored, iPhone(OTHER_IPHONE), async (core) => {
        assert.deepEqual(takeRuns(), [], "no package code ran");
        assert.deepEqual(await installed(core), [
          "compass 1.0.0 pending, not downloaded here",
          "lantern 1.1.0 pending, not downloaded here",
        ]);
        assert.equal((await clientBundle(core, "lantern")).status, 404, "nor is its code served to the interface");
        assert.ok(restored.files.has(LANTERN_DATA), "the package's own files stay");
        // An update that fails to start has no version of the other iPhone to go back to.
        publish(GITHUB, [
          { id: "lantern", version: "1.1.0" },
          { id: "compass", version: "1.1.0", phoneServer: 'exports.activate = () => { throw new Error("broken"); };' },
        ]);
        const again = await install(core, "lantern");
        assert.equal(again.status, 200, again.text);
        const update = await install(core, "compass");
        assert.equal(update.status, 200, update.text);
        assert.equal(update.json.previousVersion, undefined);
      });
      assert.deepEqual(takeRuns(), []);
      await withPhone(restored, iPhone(OTHER_IPHONE), async (core) => {
        assert.deepEqual(takeRuns(), ["lantern@1.1.0"], "the package it downloaded runs");
        assert.deepEqual(await installed(core), ["compass 1.1.0 error", "lantern 1.1.0 ready"]);
        assert.equal((await clientBundle(core, "lantern")).status, 200);
      });
      assert.ok(restored.files.has(LANTERN_DATA));

      const other = copyOf(own);
      await withPhone(other, iPhone(OTHER_IPHONE), async (core) => {
        const removed = await ask(core, "DELETE", "/api/capability-packages/lantern");
        assert.equal(removed.status, 200, removed.text);
        assert.deepEqual(await installed(core), ["compass 1.0.0 pending, not downloaded here"]);
      });
      assert.ok(other.files.has(LANTERN_DATA), "uninstalling it leaves its own files, as for any package");
    },
  },
  {
    name: "a package folder this iPhone did not download, or whose code was changed with its record, does not start",
    run: async () => {
      const code = `globalThis.packageRuns.push(["changed", undefined]); exports.activate = () => {};`;
      const files = folderWith(installedPackageFiles([{ phoneServer: code }]));
      takeRuns();
      await withPhone(files, iPhone(THIS_IPHONE), async (core) => {
        assert.deepEqual(await installed(core), [`${PHONE_PACKAGE_ID} 1.0.0 pending, not downloaded here`]);
      });
      assert.deepEqual(takeRuns(), []);

      // Files a person cannot reach on an iPhone, but a package's own code can.
      const changed = copyOf(own);
      const registry = JSON.parse(Buffer.from(changed.files.get(`${STORE}installed.json`)!).toString("utf8"));
      const { manifest: record, version } = registry.packages.find((item: Any) => item.id === "lantern");
      const folder = `${STORE}versions/lantern/${version}`;
      const file = record.files.find((item: Any) => item.path === "phone-server.js");
      Object.assign(file, { bytes: Buffer.byteLength(code), sha256: sha256(code) });
      changed.files.set(`${folder}/phone-server.js`, Buffer.from(code));
      changed.files.set(`${folder}/manifest.json`, Buffer.from(JSON.stringify(record)));
      changed.files.set(`${STORE}installed.json`, Buffer.from(JSON.stringify(registry)));
      await withPhone(changed, iPhone(THIS_IPHONE), async (core) => {
        assert.deepEqual(takeRuns(), ["compass@1.0.0"]);
        assert.deepEqual(await installed(core), [
          "compass 1.0.0 ready",
          `lantern ${version} pending, not downloaded here`,
        ]);
      });

      // A package without code is content, however it came.
      const content = folderWith(installedPackageFiles([{ id: "notes-only", phoneServer: null }]));
      const list = JSON.parse(Buffer.from(content.files.get(`${STORE}installed.json`)!).toString("utf8"));
      list.packages[0].manifest.entrypoints = {};
      content.files.set(`${STORE}installed.json`, Buffer.from(JSON.stringify(list)));
      await withPhone(content, iPhone(THIS_IPHONE), async (core) => {
        assert.deepEqual(await installed(core), ["notes-only 1.0.0 pending"]);
      });
    },
  },
  {
    name: "when the keychain does not answer, no package code runs, nothing installs, and nothing is lost",
    run: async () => {
      const files = copyOf(own);
      publish(GITHUB, [{ id: "compass", version: "1.1.0" }]);
      takeRuns();
      await withPhone(files, iPhone(""), async (core) => {
        assert.equal((await clientBundle(core, "compass")).status, 404);
        const refused = await install(core, "compass");
        assert.equal(refused.status, 501, refused.text);
        assert.match(refused.json.error, /^Test package compass can't be installed now, because .*keychain/u);
      });
      assert.deepEqual(takeRuns(), []);
      offline = true;
      await withPhone(files, iPhone(THIS_IPHONE), async (core) => {
        assert.deepEqual(await installed(core), ["compass 1.0.0 ready", "lantern 1.1.0 ready"]);
      });
      assert.deepEqual(takeRuns().sort(), ["compass@1.0.0", "lantern@1.1.0"]);
    },
  },
  {
    name: "a profile import and its undo write nothing under the package store",
    run: async () => {
      const files = copyOf(own);
      const code = Buffer.from("exports.activate = () => {};");
      const picture = Buffer.from(
        "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M/wHwAF/gL+XxY4WQAAAABJRU5ErkJggg==",
        "base64",
      );
      const taken = (kind: string) => `gallery/global/taken-from-${kind}.png`;
      /** A package and a changed file of an installed one, other spellings of the store's path, and a file imports take. */
      const assetsOf = (kind: string): Array<readonly [string, Uint8Array]> => [
        ...installedPackageFiles([{ id: "planted", phoneServer: String(code) }]),
        [`${STORE}versions/lantern/1.1.0/phone-server.js`, code],
        ...["./", "gallery/../", "/", "Gallery/../"].map((way) => [`${way}${STORE}installed.json`, code] as const),
        ["CAPABILITY-PACKAGES/installed.json", code],
        [taken(kind), picture],
      ];
      const profile = (kind: string, inline: boolean) => ({
        type: "marinara_profile",
        version: 1,
        exportedAt: "2026-12-25T00:00:00.000Z",
        data: {
          fileStorage: {
            version: 1,
            tables: {},
            files: assetsOf(kind).map(([path, bytes]) => ({
              path,
              size: bytes.byteLength,
              ...(inline ? { data: Buffer.from(bytes).toString("base64") } : {}),
            })),
          },
        },
      });
      const zip = new AdmZip();
      zip.addFile("marinara-profile.json", Buffer.from(JSON.stringify(profile("zip", false))));
      for (const [path, bytes] of assetsOf("zip")) zip.addFile(path, Buffer.from(bytes));
      const form = new FormData();
      form.append("file", new Blob([new Uint8Array(zip.toBuffer())], { type: "application/zip" }), "profile.zip");
      await withPhone(files, iPhone(THIS_IPHONE), async (core) => {
        await core.flush();
        const before = storeOf(files);
        assert.ok(before.length > 5);
        for (const [kind, body] of [
          ["zip", form],
          ["json", profile("json", true)],
        ] as const) {
          const imported = await ask(core, "POST", "/api/backup/import-profile", body);
          assert.equal(imported.status, 200, `${kind}: ${imported.text.slice(0, 600)}`);
          await core.flush();
          assert.ok(files.files.has(taken(kind)), `the ${kind} profile's own file arrived`);
          assert.deepEqual(storeOf(files), before, `the ${kind} profile changed nothing in the package store`);
          const offer = await ask(core, "GET", "/api/backup/import-profile/undo");
          assert.ok(offer.json?.copy, offer.text);
          const undone = await ask(
            core,
            "POST",
            `/api/backup/import-profile/undo?copy=${encodeURIComponent(offer.json.copy)}`,
          );
          assert.equal(undone.status, 200, undone.text.slice(0, 600));
          await core.flush();
          assert.deepEqual(storeOf(files), before, `nor did its undo`);
        }
        assert.deepEqual(
          [...files.files.keys()].filter((path) => /^capability-packages\//iu.test(path) && !path.startsWith(STORE)),
          [],
        );
      });
    },
  },
  {
    name: "without the setting the configured catalog counts and a package folder starts however it came",
    run: async () => {
      publish(ELSEWHERE, [{ id: "stranger", version: "1.0.0" }]);
      const files = folderWith(
        installedPackageFiles([
          { phoneServer: 'exports.activate = () => globalThis.packageRuns.push(["came", undefined]);' },
        ]),
      );
      const settings = { MARINARA_AGENT_CATALOG_URL: ELSEWHERE_CATALOG };
      takeRuns();
      await withPhone(files, settings, async (core) => {
        assert.deepEqual(takeRuns(), ["came"]);
        const taken = await install(core, "stranger");
        assert.equal(taken.status, 200, taken.text);
        const { files: declared } = taken.json.manifest;
        assert.deepEqual(
          [...files.files.keys()].filter((path) => path.startsWith(`${STORE}versions/stranger/`)).sort(),
          ["manifest.json", ...declared.map((file: Any) => file.path)]
            .map((name) => `${STORE}versions/stranger/1.0.0/${name}`)
            .sort(),
          "an install writes the package's files and nothing beside them",
        );
      });
      await withPhone(files, settings, async (core) => {
        assert.deepEqual(takeRuns().sort(), ["came", "stranger@1.0.0"]);
        assert.deepEqual(await installed(core), [`${PHONE_PACKAGE_ID} 1.0.0 ready`, "stranger 1.0.0 ready"]);
        assert.equal((await clientBundle(core, "stranger")).status, 200);
      });
      // A folder an iPhone marked runs here too: the mark is read only under the rule.
      await withPhone(copyOf(own), {}, async (core) => {
        assert.deepEqual(await installed(core), ["compass 1.0.0 ready", "lantern 1.1.0 ready"]);
      });
    },
  },
]);
