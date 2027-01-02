#!/usr/bin/env node
// The QR decoder of the phone apps' connect screen (#11270): the package "qr", which has no dependencies, as one plain
// script that sets window.decodeQR. mobile/connect/scan.mjs loads it with the first scan. Its syntax is lowered to the
// connect screen's floor (scripts/web-core-features.json), for the same phones. Each app's build runs this after
// `cap sync`, into the folder the screen is served from:
//   node scripts/build-qr-decoder.mjs <folder>
// Beside it goes the list of the files it holds, for the app's third-party notices (scripts/third-party-notices.mjs).
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { build } from "esbuild";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
export const DECODER_FILE = "qr-decoder.js";
export const DECODER_MODULES = "qr-decoder-modules.json";

/** The script's text, and the files it holds by their path in the repository. */
export async function buildQrDecoder() {
  const { ios, webview } = JSON.parse(readFileSync(join(root, "scripts/web-core-features.json"), "utf8")).connectFloor;
  const { outputFiles, metafile } = await build({
    stdin: { contents: 'import { decodeQR } from "qr/decode.js"; window.decodeQR = decodeQR;', resolveDir: root },
    absWorkingDir: root,
    bundle: true,
    minify: true,
    format: "iife",
    platform: "browser",
    target: [`ios${ios}`, `chrome${webview}`],
    legalComments: "none",
    metafile: true,
    write: false,
  });
  return { script: outputFiles[0].text, modules: Object.keys(metafile.inputs).filter((file) => file !== "<stdin>") };
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  const folder = process.argv[2];
  if (!folder) throw new Error("Usage: build-qr-decoder.mjs <folder>");
  const { script, modules } = await buildQrDecoder();
  writeFileSync(join(folder, DECODER_FILE), script);
  writeFileSync(join(folder, DECODER_MODULES), `${JSON.stringify(modules, null, 2)}\n`);
  console.log(`The QR decoder is in ${folder}: ${(script.length / 1e3).toFixed(0)} kB`);
}
