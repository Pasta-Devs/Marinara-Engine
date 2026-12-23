// scripts/probe-web-core.mjs and the phone build's switch, scripts/web-core-switch.mjs (#11270): on a tiny server
// tree made in a temp folder, each kind of finding is reported with the file it comes from, an import is swapped for
// its web version, stand-in or stub when there is one and recorded when there is none, and a real build stops with
// the full list of what is missing. Then the probe runs on the repository itself, and what it counts that a phone
// cannot run yet must match scripts/web-core-probe-counts.json, whose numbers may only fall.
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { LEFT_OUT_OF_PHONE_BUILD } from "../../build-web-core.mjs";
import { findEntryPoints, probeWebCore } from "../../probe-web-core.mjs";
import { bundleWithSwitch } from "../../web-core-switch.mjs";
import { runNamedCases } from "../fixtures/named-cases.ts";
import recordedCounts from "../../web-core-probe-counts.json" with { type: "json" };

const SERVER = "packages/server/src/";
const FILES = {
  "routes/index.ts": [
    'import { hashA } from "../services/uses-node.js";',
    'import { readB } from "../services/uses-platform.js";',
    'import { encodeC } from "../services/uses-buffer.js";',
    'import { runLocalModel } from "../services/sidecar/local-model.js";',
    'import { idD } from "../services/uses-uuid.js";',
    'import { resizeE } from "../services/uses-sharp.js";',
    // Not installed. The probe bundles twice, the second time without uses-uuid.ts's randomUUID, and finds it both times.
    'import "left-out-package";',
    "export const registerRoutes = () => [hashA(), readB(), encodeC(), runLocalModel(), idD(), resizeE()];",
  ],
  "services/uses-node.ts": [
    'import { createHash } from "node:crypto";',
    'import { join } from "../platform/host-path.js";',
    'export const hashA = () => join("a", createHash("sha256").update("a").digest("hex"));',
  ],
  "services/uses-platform.ts": [
    'import { readTextFile } from "../platform/files.js";',
    'import type { FileInfo } from "../platform/files.js";',
    'export const readB = (info?: FileInfo) => readTextFile(info?.path ?? "b");',
  ],
  "services/uses-buffer.ts": [
    'export const encodeC = () => Buffer.from("c").toString("base64") + process.platform;',
    "export const waitC = () => setTimeout(() => undefined, 1).unref();",
  ],
  "services/uses-uuid.ts": ['import { randomUUID } from "node:crypto";', "export const idD = () => randomUUID();"],
  "services/uses-sharp.ts": [
    "export async function resizeE() {",
    "  try {",
    '    await import("sharp");',
    '    return "loaded";',
    "  } catch (error) {",
    "    return (error as { code?: string }).code;",
    "  }",
    "}",
  ],
  "services/sidecar/local-model.ts": [
    'import { spawn } from "node:child_process";',
    'export const runLocalModel = () => spawn("llama-server");',
  ],
  "services/start-work.ts": [
    "export const loadPlugin = (name: string) => import(`./plugins/${name}.js`);",
    'export const seed = () => loadPlugin("x");',
  ],
  "platform/files.ts": [
    'import { statSync } from "node:fs";',
    "export interface FileInfo { path: string }",
    "export const readTextFile = (path: string) => String(statSync(path).size);",
  ],
  "platform/host-path.ts": ['export { join } from "node:path";'],
  "platform-web/host-path.ts": ['export const join = (...parts: string[]) => `web:${parts.join("/")}`;'],
  // Stands in for node:crypto with createHash alone, so an import of randomUUID has nothing to go to.
  "platform-web/node/crypto.ts": [
    "export const createHash = (algorithm: string) => {",
    "  let text = algorithm;",
    "  const hash = { update: (data: string) => ((text += `:${data}`), hash), digest: () => `stand-in ${text}` };",
    "  return hash;",
    "};",
  ],
  // Supplies process alone, so Buffer stays a Node global nothing supplies.
  "platform-web/node/globals.ts": ['export const process = { env: {}, platform: "android" };'],
  "app.ts": [
    'import Fastify from "fastify";',
    'import { join } from "node:path";',
    'import { seed } from "./services/start-work.js";',
    "export const buildApp = () => [Fastify, join, seed()];",
  ],
};
// Entry points for the switch on its own: one with everything it needs, one with three things missing.
const PHONE_ENTRY = [
  'import { hashA } from "./uses-node.js";',
  'import { resizeE } from "./uses-sharp.js";',
  "export const platformName = () => process.platform;",
  "export { hashA, resizeE };",
];
// Files that find their place from import.meta.url, and a package that reads its own.
const PLACE_ENTRY = [
  'import { ownPlace } from "place-package";',
  "// import.meta.url in a comment stays as it is.",
  'export const assets = () => new URL("../assets/board-packs/", import.meta.url).href;',
  'export const here = () => import.meta["url"];',
  'export const spelled = () => "import.meta.url";',
  "export { ownPlace };",
];
const BROKEN_ENTRY = [
  'import { readB } from "./uses-platform.js";',
  'import { runLocalModel } from "./sidecar/local-model.js";',
  'import { idD } from "./uses-uuid.js";',
  "export const all = () => [readB(), runLocalModel(), idD()];",
];

const COUNTS_FILE = "scripts/web-core-probe-counts.json";

/** What a phone cannot run yet, from the probe's report on the repository: each may only fall. */
function countsOf(report) {
  return {
    platformModulesWithoutWebVersion: report.totals.platformModulesWithoutWebVersion,
    leftOutOfPhoneBuild: Object.keys(LEFT_OUT_OF_PHONE_BUILD).length,
    unclassifiedPlatformModules: report.totals.platformModulesByNeed.unclassified,
    codeLoadingFirstParty: report.codeLoading.firstParty.length,
    codeLoadingPackages: report.codeLoading.packages.length,
    nodeBuiltinsWithoutStandIn: report.totals.nodeBuiltinsWithoutStandIn,
    nodeImportsWithoutStandIn: report.totals.nodeImportsWithoutStandIn,
    nodeGlobalsNotSupplied: report.totals.nodeGlobalsNotSupplied,
    timerHandleCallsNotSupplied: report.totals.timerHandleCallsNotSupplied,
    nodeOnlyPackages: report.totals.nodeOnlyPackages,
    unresolvedImports: report.unresolved.length,
  };
}

const root = mkdtempSync(join(tmpdir(), "web-core-probe-"));
try {
  for (const [file, lines] of Object.entries({
    ...FILES,
    "services/phone-entry.ts": PHONE_ENTRY,
    "services/broken-entry.ts": BROKEN_ENTRY,
    "routes/place-entry.ts": PLACE_ENTRY,
  })) {
    const path = join(root, SERVER, file);
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, `${lines.join("\n")}\n`, "utf8");
  }
  const placePackage = join(root, "node_modules", "place-package");
  mkdirSync(placePackage, { recursive: true });
  writeFileSync(
    join(placePackage, "package.json"),
    '{ "name": "place-package", "type": "module", "main": "index.js" }',
  );
  writeFileSync(join(placePackage, "index.js"), "export const ownPlace = () => import.meta.url;\n");
  const report = await probeWebCore({ root });
  const at = (file) => `${SERVER}${file}`;
  const bundle = (entry, mode) =>
    bundleWithSwitch(
      {
        entryPoints: [join(root, SERVER, entry)],
        bundle: true,
        write: false,
        format: "esm",
        platform: "browser",
        logLevel: "silent",
      },
      { root, mode },
    );

  await runNamedCases([
    {
      name: "the entry points are the route table and app.ts's start-up work, not Fastify or its Node imports",
      run: () => {
        const { entries, leftToHost } = findEntryPoints(root);
        assert.deepEqual(entries.map((entry) => entry.module).sort(), [
          at("routes/index.ts"),
          at("services/start-work.ts"),
        ]);
        assert.deepEqual(leftToHost.map((entry) => entry.module).sort(), ["fastify", "node:path"]);
      },
    },
    {
      name: "a core file's Node import is reported with the names it uses and a chain from an entry point",
      run: () => {
        const entry = report.nodeImports.files.find((file) => file.file === at("services/uses-node.ts"));
        assert.ok(entry, "uses-node.ts is reported");
        assert.deepEqual(entry.builtins, ["node:crypto"]);
        assert.deepEqual(entry.names, { "node:crypto": ["createHash"] });
        assert.deepEqual(entry.withoutStandIn, []);
        assert.deepEqual(entry.chain, [at("routes/index.ts"), at("services/uses-node.ts")]);
        assert.deepEqual(report.nodeImports.byBuiltin["node:crypto"].names, ["createHash", "randomUUID"]);
        assert.equal(report.nodeImports.byBuiltin["node:crypto"].standIn, at("platform-web/node/crypto.ts"));
      },
    },
    {
      name: "a Node built-in with a stand-in goes to it, and one without is recorded with its importer",
      run: () => {
        assert.deepEqual(report.nodeImports.standIns, {
          "node:crypto": {
            standIn: at("platform-web/node/crypto.ts"),
            firstParty: [at("services/uses-node.ts")],
            packages: [],
          },
        });
        const childProcess = report.nodeImports.withoutStandIn.find((entry) => entry.builtin === "node:child_process");
        assert.deepEqual(childProcess, {
          builtin: "node:child_process",
          importer: at("services/sidecar/local-model.ts"),
          package: null,
          standInLacks: [],
          reachedFromCore: false,
        });
      },
    },
    {
      name: "an import of a name the stand-in lacks is recorded with that name, and the bundle goes on",
      run: () => {
        const uuid = report.nodeImports.withoutStandIn.find((entry) => entry.importer === at("services/uses-uuid.ts"));
        assert.deepEqual(uuid?.standInLacks, ["randomUUID"]);
        assert.deepEqual(
          report.nodeImports.files.find((file) => file.file === at("services/uses-uuid.ts")).withoutStandIn,
          ["node:crypto"],
        );
        assert.equal(report.totals.nodeImportsWithoutStandIn, 2);
        assert.equal(report.totals.nodeBuiltinsWithoutStandIn, 2);
        assert.ok(report.bundle.minifiedBytes > 0);
      },
    },
    {
      name: "a platform import with a web version is swapped for it; one without is recorded with its value names",
      run: () => {
        const modules = Object.fromEntries(report.platform.modules.map((module) => [module.module, module]));
        assert.deepEqual(Object.keys(modules).sort(), [at("platform/files.ts"), at("platform/host-path.ts")]);
        const files = modules[at("platform/files.ts")];
        assert.deepEqual(files.names, ["readTextFile"]);
        assert.deepEqual(files.importers, [at("services/uses-platform.ts")]);
        assert.equal(files.need, "web");
        assert.equal(files.webVersion, null);
        assert.deepEqual(files.ownNodeImports, ["node:fs"]);
        assert.equal(modules[at("platform/host-path.ts")].webVersion, at("platform-web/host-path.ts"));
        assert.deepEqual(modules[at("platform/host-path.ts")].names, ["join"]);
        assert.equal(report.totals.platformModulesWithWebVersion, 1);
        assert.equal(report.totals.platformModulesWithoutWebVersion, 1);
        // platform/files.ts imports node:fs itself, which is the platform's business, not a finding outside it.
        assert.equal(report.nodeImports.byBuiltin["node:fs"], undefined);
        // The route table, six services and the three platform-web files bundled.
        assert.equal(report.totals.firstPartyFiles, 10);
      },
    },
    {
      name: "a package a phone never loads goes to the stub and is reported with its importer",
      run: () => {
        assert.deepEqual(report.stubbedPackages, {
          sharp: [{ importer: at("services/uses-sharp.ts"), kind: "dynamic-import" }],
        });
        assert.equal(report.totals.stubbedPackages, 1);
        assert.equal(
          report.unresolved.some((entry) => entry.specifier === "sharp"),
          false,
        );
      },
    },
    {
      name: "a package that is not installed is recorded once, though the probe bundles again",
      run: () => {
        assert.deepEqual(report.unresolved, [{ specifier: "left-out-package", importer: at("routes/index.ts") }]);
      },
    },
    {
      name: "a Node global or a timer handle's method is counted for the file that uses it, and apart when the switch does not supply it",
      run: () => {
        assert.deepEqual(report.nodeGlobals.files, [
          { file: at("services/uses-buffer.ts"), total: 2, counts: { Buffer: 1, process: 1 }, offCapability: null },
        ]);
        assert.deepEqual(report.nodeGlobals.supplied, ["process"]);
        assert.equal(report.nodeGlobals.notSupplied.Buffer, 1);
        assert.equal(report.totals.nodeGlobalsNotSupplied, 1);
        // The tree's globals.ts supplies no setTimeout, so its unref() would throw in a page.
        assert.deepEqual(report.nodeGlobals.timerHandles, {
          supplied: false,
          files: [{ file: at("services/uses-buffer.ts"), calls: 1, offCapability: null }],
        });
        assert.equal(report.totals.timerHandleCallsNotSupplied, 1);
      },
    },
    {
      name: "a computed import() and a child process are code the page cannot load",
      run: () => {
        const kinds = report.codeLoading.firstParty.map((use) => `${use.file} ${use.kind}`).sort();
        assert.deepEqual(kinds, [
          `${at("services/sidecar/local-model.ts")} node:child_process`,
          `${at("services/start-work.ts")} computed import()`,
        ]);
      },
    },
    {
      name: "a file in a capability a phone switches off is marked, and the core import into it is a seam",
      run: () => {
        const local = report.nodeImports.files.find((file) => file.file === at("services/sidecar/local-model.ts"));
        assert.equal(local.offCapability, "local-models");
        assert.equal(local.reachedFromCore, false);
        const capability = report.offOnPhone.find((entry) => entry.id === "local-models");
        assert.deepEqual(capability.seams, [
          { from: at("routes/index.ts"), to: at("services/sidecar/local-model.ts") },
        ]);
        assert.equal(capability.filesDropped, 1);
        assert.equal(report.totals.firstPartyFilesWithCapabilitiesOff, 9);
      },
    },
    {
      name: "the bundle is measured",
      run: () => {
        assert.ok(report.bundle.minifiedBytes > 0);
        assert.ok(report.bundle.gzipBytes > 0);
        assert.deepEqual(report.packages, []);
      },
    },
    {
      name: "a build runs the web version, the stand-in and the supplied globals, and the stub fails as a missing package",
      run: async () => {
        const { result, found } = await bundle("services/phone-entry.ts", "build");
        assert.deepEqual(found.missing, []);
        const url = `data:text/javascript;base64,${Buffer.from(result.outputFiles[0].text).toString("base64")}`;
        const phone = await import(url);
        assert.equal(phone.platformName(), "android");
        assert.equal(phone.hashA(), "web:a/stand-in sha256:a");
        assert.equal(await phone.resizeE(), "ERR_MODULE_NOT_FOUND");
      },
    },
    {
      name: "a repository file's import.meta.url reads as its place under the phone tree's root; a package's is its own",
      run: async () => {
        const { result } = await bundle("routes/place-entry.ts", "build");
        const url = `data:text/javascript;base64,${Buffer.from(result.outputFiles[0].text).toString("base64")}`;
        const phone = await import(url);
        assert.equal(phone.assets(), "file:///packages/server/src/assets/board-packs/");
        assert.equal(phone.here(), "file:///packages/server/src/routes/place-entry.ts");
        assert.equal(phone.spelled(), "import.meta.url");
        assert.match(
          phone.ownPlace(),
          /^data:text\/javascript;/u,
          "a package in node_modules keeps the bundle's address",
        );
      },
    },
    {
      name: "a build stops with the full list of what is missing, which a probe records and bundles past",
      run: async () => {
        await assert.rejects(bundle("services/broken-entry.ts", "build"), (error) => {
          const texts = error.errors.map((message) => message.text).join("\n");
          assert.match(texts, /platform\/files\.ts \(imported by .*uses-platform\.ts\): no web version/u);
          assert.match(texts, /node:child_process \(imported by .*local-model\.ts\): no stand-in/u);
          assert.match(texts, /No matching export in ".*crypto\.ts" for import "randomUUID"/u);
          return true;
        });
        const { found } = await bundle("services/broken-entry.ts", "probe");
        assert.deepEqual(found.missing.map((entry) => `${entry.module} ${entry.names?.join(",") ?? "-"}`).sort(), [
          "node:child_process -",
          "node:crypto randomUUID",
          `${at("platform/files.ts")} -`,
        ]);
      },
    },
    {
      name: "what the repository's core counts that a phone cannot run yet only falls (scripts/web-core-probe-counts.json)",
      run: async () => {
        const recorded = recordedCounts.counts;
        const counts = countsOf(await probeWebCore());
        const problems = [];
        for (const [name, count] of Object.entries(counts)) {
          const was = recorded[name];
          if (was === undefined) {
            problems.push(`${name} is not in ${COUNTS_FILE}: add it with ${count}.`);
          } else if (count > was) {
            problems.push(
              `${name} rose from ${was} to ${count}: the change adds something the phone build cannot run. ` +
                "Run node scripts/probe-web-core.mjs to see what, and give it a web version or a stand-in. If the " +
                `phone must go without it for now, raise ${name} to ${count} in ${COUNTS_FILE} and say why in ` +
                "the pull request.",
            );
          } else if (count < was) {
            problems.push(
              `${name} fell from ${was} to ${count}. Lower it to ${count} in ${COUNTS_FILE}, so that it cannot ` +
                "rise again unnoticed.",
            );
          }
        }
        for (const name of Object.keys(recorded)) {
          if (!(name in counts)) problems.push(`${name} in ${COUNTS_FILE} is no longer counted: remove it.`);
        }
        assert.deepEqual(problems, [], `\n${problems.join("\n")}\nThe counts now: ${JSON.stringify(counts)}`);
      },
    },
  ]);
} finally {
  rmSync(root, { recursive: true, force: true });
}
