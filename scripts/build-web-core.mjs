#!/usr/bin/env node
// Builds the phone bundle (#11270): the server's core for a phone app's web view, from packages/server/src/core-entry.ts
// through the phone build's switch (scripts/web-core-switch.mjs) in build mode, so the build fails with the full list
// when anything is left that a page cannot load. One ES module in one folder, for the app's page to import:
//   node scripts/build-web-core.mjs [--out <folder>]     (default: packages/server/dist/web-core)
// No workflow builds or ships it yet. The bundled files the core reads (packages/server/src/assets/) are not in it.
import { mkdirSync, rmSync, statSync, writeFileSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { gzipSync } from "node:zlib";
import { bundleWithSwitch } from "./web-core-switch.mjs";

const repositoryRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");
export const WEB_CORE_ENTRY = "packages/server/src/core-entry.ts";
export const WEB_CORE_FILE = "core-entry.js";

/**
 * Platform modules the phone bundle leaves out for now, relative to packages/server/src/platform/, with why: each
 * needs Node streams, zlib, a temporary folder, a child process or a worker thread, which the phone build has no
 * stand-in for yet. Every export of one throws, naming it, when anything uses it, so the core loads and a feature that
 * needs one fails loudly. scripts/probe-web-core.mjs still reports them as lacking a web version.
 * ponytail: a list instead of web versions. Its ceiling is that these features fail on a phone; each entry leaves the
 * list when its web version, or the stand-in it needs, lands.
 */
export const LEFT_OUT_OF_PHONE_BUILD = {
  "backup/automatic-backup-write.ts": "a temporary folder from node:os",
  "backup/backup-route-files.ts": "file streams, node:stream and a temporary folder",
  "backup/profile-archive.ts": "file streams, node:zlib and node:string_decoder",
  "backup/safety-copy-files.ts": "a temporary folder from node:os",
  "backup/stored-zip.ts": "file streams",
  "card-media-files.ts": "a file write stream and node:stream",
  "custom-tool-script.ts": "a worker thread",
  "docs-files.ts": "a child process",
  "package-file-store.ts": "a file read stream and utimes",
  "profile-import-staging.ts": "a file write stream and node:stream",
  "zip-stream.ts": "node:stream and node:zlib",
};

/**
 * The phone bundle's text, built from the repository at `root`. `minify` is for the app; the regressions read it
 * unminified. `plugins` go after the switch.
 */
export async function buildWebCore({ root = repositoryRoot, minify = true, plugins = [] } = {}) {
  const { result, found } = await bundleWithSwitch(
    {
      entryPoints: [join(root, WEB_CORE_ENTRY)],
      bundle: true,
      write: false,
      format: "esm",
      platform: "browser",
      target: "es2022",
      minify,
      legalComments: "none",
      logLevel: "silent",
      // A web view has no environment: the build fixes the one name packages branch on.
      define: { "process.env.NODE_ENV": '"production"' },
      plugins,
    },
    { root, mode: "build", leftOut: LEFT_OUT_OF_PHONE_BUILD },
  );
  return { text: result.outputFiles[0].text, found };
}

async function main() {
  const at = process.argv.indexOf("--out");
  const out = resolve(at >= 0 ? process.argv[at + 1] : join(repositoryRoot, "packages/server/dist/web-core"));
  const { text, found } = await buildWebCore();
  rmSync(out, { recursive: true, force: true });
  mkdirSync(out, { recursive: true });
  const file = join(out, WEB_CORE_FILE);
  writeFileSync(file, text);
  const bytes = statSync(file).size;
  const gzip = gzipSync(text).byteLength;
  const mb = (value) => (value / 1024 / 1024).toFixed(2);
  console.log(`${relative(process.cwd(), file) || file}: ${mb(bytes)} MB, ${mb(gzip)} MB gzipped`);
  const leftOut = [...new Set(found.leftOut.map((use) => use.module))].sort();
  console.log(`Left out for now (every use throws): ${leftOut.length ? leftOut.join(", ") : "nothing"}`);
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  main().catch((error) => {
    console.error(error.errors?.length ? error.errors.map((message) => message.text).join("\n") : error);
    process.exitCode = 1;
  });
}
