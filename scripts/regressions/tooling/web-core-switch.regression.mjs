// The phone build's switch, scripts/web-core-switch.mjs (#11270): on a tiny server tree made in a temp folder, a build
// swaps an import for its web version, stand-in or stub and supplies the Node globals, gives a repository file's
// import.meta.url its place in the phone's tree, and stops with the full list of what is missing, which probe mode
// records and bundles past.
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { bundleWithSwitch } from "../../web-core-switch.mjs";
import { runNamedCases } from "../fixtures/named-cases.ts";

const SERVER = "packages/server/src/";
const FILES = {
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
  "platform-web/node/globals.ts": ['export const process = { env: {}, platform: "android" };'],
};
// Entry points: one with everything it needs, one with three things missing.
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

const root = mkdtempSync(join(tmpdir(), "web-core-switch-"));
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
      name: "a build stops with the full list of what is missing, which probe mode records and bundles past",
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
          `${SERVER}platform/files.ts -`,
        ]);
      },
    },
  ]);
} finally {
  rmSync(root, { recursive: true, force: true });
}
