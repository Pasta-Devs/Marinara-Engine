#!/usr/bin/env node
// Builds the phone bundle (#11270): the server's core for a phone app's web view, from packages/server/src/core-entry.ts
// through the phone build's switch (scripts/web-core-switch.mjs), so the build fails with the full list
// when anything is left that a page cannot load. One ES module in one folder, for the app's page to import, with the
// files the Engine ships with that the core reads (SHIPPED_FILES) beside it in shipped/ and their list in shipped.json,
// and the worker a custom tool's script runs in (SCRIPT_WORKER_FILE) with its interpreter's WebAssembly file:
//   node scripts/build-web-core.mjs [--out <folder>] [--iphone]     (default: packages/server/dist/web-core)
// --iphone, for the iPhone app, leaves out GUIDES_NOT_ON_IPHONE and the cipher (CIPHERS): iOS encrypts there.
// modules.json lists the files the bundle and that worker hold, for the app's third-party notices (scripts/third-party-notices.mjs).
import { execFileSync } from "node:child_process";
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { createRequire } from "node:module";
import { dirname, join, posix, relative, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { gzipSync } from "node:zlib";
import { build } from "esbuild";
import { resolveCommit } from "../packages/server/scripts/write-build-meta.mjs";
import { gameAssetsBundleHash } from "../packages/server/src/platform/game-assets-bundle-hash.ts";
import { isExcludedDevelopmentDoc } from "../packages/server/src/services/professor-mari/documentation-text.ts";
import { interruptibleWasm } from "./interruptible-wasm.mjs";
import { bundleWithSwitch, NODE_ONLY_STUB, PLATFORM_WEB } from "./web-core-switch.mjs";

const repositoryRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");
export const WEB_CORE_ENTRY = "packages/server/src/core-entry.ts";
export const WEB_CORE_FILE = "core-entry.js";
/** The worker a custom tool's script runs in, and the interpreter's file, which it loads by this name from beside it. */
export const SCRIPT_WORKER_ENTRY = `${PLATFORM_WEB}custom-tool-script.worker.ts`;
export const SCRIPT_WORKER_FILE = "custom-tool-script-worker.js";
export const SCRIPT_WASM_FILE = "emscripten-module.wasm";
/** The folder beside the bundle that holds the shipped files at their repository paths, and their list. */
export const SHIPPED_FOLDER = "shipped";
export const SHIPPED_MANIFEST = "shipped.json";
/** The list of the bundle's files beside it. */
export const MODULES_FILE = "modules.json";
export const ASSETS = "packages/server/src/assets";
export const DEFAULT_PRESET = "packages/server/src/db/default-preset.json";
/** The default game assets. shipped.json carries their hash (folderHashes), which a phone's seed takes from there. */
export const GAME_ASSETS_BUNDLE = `${ASSETS}/default-game-assets`;

/** The docs' top-level folders the guides leave out: platform/docs-files.ts's EXCLUDED_DIRS. */
export const DOCS_UNREAD_FOLDERS = ["evidence", "pr-evidence", "screenshots", "examples", "i18n"];

/**
 * What the guides (platform/docs-files.ts) and Professor Mari (platform/mari-documentation-files.ts) read under docs/,
 * by path inside it: Markdown outside DOCS_UNREAD_FOLDERS, but the development notes they never serve; and the ruleset
 * schema, which routes/game-rulesets.routes.ts serves.
 */
function isReadDoc(path) {
  if (path === "extending/ruleset.schema.json") return true;
  const parts = path.split("/");
  if (DOCS_UNREAD_FOLDERS.includes(parts[0]) || !path.toLowerCase().endsWith(".md")) return false;
  return !isExcludedDevelopmentDoc(parts.slice(0, -1).join("/"), parts.at(-1));
}

/**
 * The files the Engine ships with that the phone build's core reads, by their path from the repository's root, with
 * the code that reads each. A folder ships whole, or the files `only` picks by their path inside it; names that start
 * with "." never ship. The phone build writes them at those paths in shipped/, with the build's facts (BUILD_META), and
 * lists them in shipped.json, which the app hands to the core with a way to read them (platform-web/shipped-files.ts).
 */
export const SHIPPED_FILES = [
  {
    path: DEFAULT_PRESET,
    readBy: "db/seed.ts: the default preset, without which no start",
  },
  {
    path: GAME_ASSETS_BUNDLE,
    readBy: "platform/seed-game-assets.ts copies them into the data folder; services/game/native-game-assets.ts",
  },
  { path: `${ASSETS}/default-backgrounds`, readBy: "platform/seed-backgrounds.ts copies them into a new data folder" },
  {
    path: `${ASSETS}/overworld-tiles`,
    readBy: "routes/game-tile-packs.routes.ts: the built-in tile packs, <family>.json",
    only: (path) => path.endsWith(".json"),
  },
  {
    path: `${ASSETS}/board-packs`,
    readBy: "routes/game-board-packs.routes.ts: the built-in board packs, <name>.json (none yet)",
    only: (path) => path.endsWith(".json"),
  },
  { path: `${ASSETS}/mari-skills`, readBy: "platform/mari-skill-files.ts: Professor Mari's built-in skills" },
  { path: "README.md", readBy: "platform/mari-documentation-files.ts: Professor Mari searches and quotes it" },
  {
    path: "docs",
    readBy: "platform/docs-files.ts (the guides), platform/mari-documentation-files.ts, routes/game-rulesets.routes.ts",
    only: isReadDoc,
  },
];

/** The module that encrypts, and what stands in for it on the iPhone, where the app does that with iOS's own code. */
const CIPHERS = { "@noble/ciphers/aes.js": `./${PLATFORM_WEB}no-cipher.ts` };

/** The guides the iPhone app leaves out: for the Android app, Termux and the web app on the Home Screen. */
export const GUIDES_NOT_ON_IPHONE = ["android-app", "android-termux", "ios-pwa"].map(
  (name) => `docs/installation/${name}.md`,
);

/**
 * The Markdown `text` of the shipped file at `path`, with its links to those guides going to GitHub, as of `commit`.
 * Without one, as in an exported source tree, they go to `staging`, which always has all of them.
 */
function linkGuidesOnGitHub(text, path, commit) {
  return text.replace(/(?<=\]\()[^()\s#]+\.md(?=[#)])/gu, (target) => {
    const guide = posix.join(posix.dirname(path), target);
    if (!GUIDES_NOT_ON_IPHONE.includes(guide)) return target;
    return `https://github.com/Pasta-Devs/Marinara-Engine/blob/${commit ?? "staging"}/${guide}`;
  });
}

/**
 * The default preset's `json` for the phone apps, which come without its Guidelines section and the NSFW or SFW choice
 * that fills it: the section, its place in the order, the choice with its default, and the one condition that asks for
 * the choice. Everything else stays word for word. Throws when the preset no longer has them this way, so nobody
 * changes the choice without seeing what phones get.
 */
export function phoneDefaultPreset(json) {
  const envelope = JSON.parse(json);
  const { preset, sections, choiceBlocks } = envelope.data;
  const only = (rows, wanted) => {
    const found = rows.filter(wanted);
    if (found.length !== 1) throw new Error(`${DEFAULT_PRESET}: expected one Guidelines section and one choice for it`);
    return found[0];
  };
  const section = only(sections, (row) => row.content === "{{guidelines}}");
  const choice = only(choiceBlocks, (row) => row.variableName === "guidelines");
  envelope.data.sections = sections
    .filter((row) => row !== section)
    .map((row) => ({
      ...row,
      content: row.content.replace(/\{\{#if guidelines contains "[^"]*"\}\}.*?\{\{\/if\}\}/gu, ""),
    }));
  envelope.data.choiceBlocks = choiceBlocks.filter((row) => row !== choice);
  preset.sectionOrder = JSON.stringify(JSON.parse(preset.sectionOrder).filter((id) => id !== section.id));
  const { guidelines: _left, ...defaultChoices } = JSON.parse(preset.defaultChoices);
  preset.defaultChoices = JSON.stringify(defaultChoices);
  const phone = `${JSON.stringify(envelope, null, 2)}\n`;
  if (phone.includes("guidelines"))
    throw new Error(`${DEFAULT_PRESET}: something else in it reads the guidelines choice`);
  return phone;
}

/** The README's `text` for the phone apps, which have no link to Ko-fi: without the line that has it. */
const withoutKofi = (text) => text.replace(/^.*\bko-fi\.com\b.*\n/gimu, "");

/** The build's facts, which config/build-info.ts reads, written for the phone build as the Node build writes its own. */
export const BUILD_META = "packages/server/src/config/build-meta.json";

/**
 * What the core names but the phone build does not ship, with why: only a feature that is off on a phone reads it, or
 * it is not the server's to ship. On a phone a read of one answers that there is no such file (ENOENT), as a computer
 * without it does. Every entry of packages/server/src/assets/ is in SHIPPED_FILES or here.
 */
export const LEFT_OUT_FILES = {
  [`${ASSETS}/claude-code-plugin`]:
    "the Claude (Subscription) provider's plug-in for Claude Code, which a phone cannot run (its SDK is left out)",
  [`${ASSETS}/decision`]: "the local decision model's server, off on a phone (platform-web/local-models/)",
  [`${ASSETS}/decision-runtime-requirements.in`]: "the source of the lock beside it; no code reads it",
  [`${ASSETS}/decision-runtime-requirements.lock`]: "the local decision model's Python install, off on a phone",
  [`${ASSETS}/mlx-runtime-requirements.in`]: "the source of the lock beside it; no code reads it",
  [`${ASSETS}/mlx-runtime-requirements.lock`]: "the MLX runtime's Python install, off on a phone",
  [`${ASSETS}/personal-extension-runner.mjs`]:
    "runs an extension's server code in a child process, off on a phone (platform-web/personal-extension-sandbox.ts)",
  [`${ASSETS}/tts`]: "the built-in voice's word list, read by its worker; local voices are off on a phone",
  "packages/server/src/config/claude-code-integrity.json":
    "the hashes for downloading Claude Code, off on a phone (platform-web/claude-code-download.ts)",
  "packages/client/public/sprites":
    "the client's own sprites (services/sprites/sprite-files.ts reads them for /sprites/ links): the app's page ships the client",
  "packages/client/dist": "the client's build (multiplayer's guest page, the sprites): the app's page ships it",
  ...Object.fromEntries(
    DOCS_UNREAD_FOLDERS.map((folder) => [`docs/${folder}`, "not a guide: the guides and Professor Mari skip it"]),
  ),
};

/** The entries of packages/server/src/assets/ at `root` that neither SHIPPED_FILES nor LEFT_OUT_FILES names. */
export function undecidedAssets(root = repositoryRoot) {
  const decided = new Set([...SHIPPED_FILES.map((file) => file.path), ...Object.keys(LEFT_OUT_FILES)]);
  return readdirSync(join(root, ASSETS))
    .map((name) => `${ASSETS}/${name}`)
    .filter((path) => !decided.has(path))
    .sort();
}

/** Every file SHIPPED_FILES ships from `root`: its repository path and where it is on disk. */
function shippedSources(root) {
  const files = [];
  const walk = (path, inside, only) => {
    const source = join(root, path);
    if (statSync(source).isFile()) {
      if (!only || only(inside)) files.push({ path, source });
      return;
    }
    for (const name of readdirSync(source).sort()) {
      if (!name.startsWith(".")) walk(`${path}/${name}`, inside ? `${inside}/${name}` : name, only);
    }
  };
  for (const { path, only } of SHIPPED_FILES) {
    if (!existsSync(join(root, path)))
      throw new Error(`SHIPPED_FILES in scripts/build-web-core.mjs names ${path}, which is not there`);
    walk(path, "", only);
  }
  return files;
}

/** The branch a build records, as config/build-info.ts reads it: MARINARA_GIT_BRANCH, GITHUB_REF_NAME or the checkout's. */
function resolveBranch() {
  const named = (process.env.MARINARA_GIT_BRANCH ?? process.env.GITHUB_REF_NAME)?.trim();
  if (named) return named.replace(/^refs\/heads\//u, "");
  try {
    const current = execFileSync("git", ["branch", "--show-current"], {
      cwd: repositoryRoot,
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
    }).trim();
    return current || null;
  } catch {
    return null;
  }
}

/**
 * Writes the shipped files from `root` under `out`/shipped/ at their repository paths, with the build's facts (its
 * commit, branch and time), and their list to `out`/shipped.json with the default game assets' hash, taken from the
 * copy in shipped/ with the seed's own function, and returns the list. `iphone` leaves out GUIDES_NOT_ON_IPHONE. Rejects,
 * saying what to do, when an entry of packages/server/src/assets/ has no decision.
 */
export async function writeShippedFiles({ root = repositoryRoot, out, iphone = false }) {
  const undecided = undecidedAssets(root);
  if (undecided.length > 0) {
    throw new Error(
      `${undecided.join(", ")}: no decision for the phone build. Name each in scripts/build-web-core.mjs, in ` +
        "SHIPPED_FILES with the code that reads it when a phone's core reads it, or in LEFT_OUT_FILES with why a " +
        "phone never does.",
    );
  }
  const folder = join(out, SHIPPED_FOLDER);
  rmSync(folder, { recursive: true, force: true });
  const commit = resolveCommit();
  const files = [];
  for (const { path, source } of shippedSources(root)) {
    if (iphone && GUIDES_NOT_ON_IPHONE.includes(path)) continue;
    const target = join(folder, path);
    mkdirSync(dirname(target), { recursive: true });
    if (path === DEFAULT_PRESET) {
      writeFileSync(target, phoneDefaultPreset(readFileSync(source, "utf8")));
    } else if (path.endsWith(".md")) {
      const whole = readFileSync(source, "utf8");
      const text = path === "README.md" ? withoutKofi(whole) : whole;
      writeFileSync(target, iphone ? linkGuidesOnGitHub(text, path, commit) : text);
    } else {
      copyFileSync(source, target);
    }
    files.push({ path, size: statSync(target).size });
  }
  const builtAt = new Date().toISOString();
  const meta = `${JSON.stringify({ commit, branch: resolveBranch(), builtAt }, null, 2)}\n`;
  mkdirSync(dirname(join(folder, BUILD_META)), { recursive: true });
  writeFileSync(join(folder, BUILD_META), meta);
  files.push({ path: BUILD_META, size: Buffer.byteLength(meta) });
  files.sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0));
  const folderHashes = { [GAME_ASSETS_BUNDLE]: await gameAssetsBundleHash(join(folder, GAME_ASSETS_BUNDLE)) };
  const manifest = { builtAt, folderHashes, files };
  writeFileSync(join(out, SHIPPED_MANIFEST), `${JSON.stringify(manifest, null, 2)}\n`);
  return manifest;
}

/** The bytes the list ships for each SHIPPED_FILES entry and the build's facts, largest first. */
export function shippedParts(manifest) {
  const parts = new Map();
  for (const { path, size } of manifest.files) {
    const part = SHIPPED_FILES.find((file) => path === file.path || path.startsWith(`${file.path}/`))?.path ?? path;
    parts.set(part, (parts.get(part) ?? 0) + size);
  }
  return [...parts].map(([path, bytes]) => ({ path, bytes })).sort((a, b) => b.bytes - a.bytes);
}

/**
 * The phone bundle's text, built from the repository at `root`, and `modules`: every file esbuild read for it, relative
 * to `root`, with "<runtime>" for esbuild's own helper functions. `minify` is for the app; the regressions read it unminified.
 * `plugins` go after the switch. `iphone` leaves the cipher out.
 */
export async function buildWebCore({ root = repositoryRoot, minify = true, plugins = [], iphone = false } = {}) {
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
      metafile: true,
      logLevel: "silent",
      // A web view has no environment: the build fixes the one name packages branch on.
      define: { "process.env.NODE_ENV": '"production"' },
      alias: iphone ? CIPHERS : {},
      plugins,
    },
    { root },
  );
  const modules = new Set();
  for (const [path, { imports }] of Object.entries(result.metafile.inputs)) {
    if (!path.startsWith(`${NODE_ONLY_STUB}:`)) modules.add(path);
    if (imports.some((edge) => edge.path === "<runtime>")) modules.add("<runtime>");
  }
  return { text: result.outputFiles[0].text, found, modules: [...modules].sort() };
}

/**
 * The text of the worker a custom tool's script runs in on a phone (platform-web/custom-tool-script.worker.ts), built from
 * the repository at `root`, with `modules`, the files it holds, and `wasm`, the interpreter's file, with loops that the
 * worker can end. It uses nothing of Node's and nothing of the core, so the switch has no part in it.
 */
export async function buildScriptWorker({ root = repositoryRoot, minify = true, plugins = [] } = {}) {
  const result = await build({
    absWorkingDir: root,
    entryPoints: [join(root, SCRIPT_WORKER_ENTRY)],
    bundle: true,
    write: false,
    format: "esm",
    platform: "browser",
    target: "es2022",
    minify,
    legalComments: "none",
    metafile: true,
    logLevel: "silent",
    plugins,
  });
  const [{ inputs }] = Object.values(result.metafile.outputs);
  const quickJs = createRequire(join(root, "packages/server/package.json")).resolve("quickjs-emscripten");
  const interpreter = createRequire(quickJs).resolve("@jitl/quickjs-wasmfile-release-sync/wasm");
  return {
    text: result.outputFiles[0].text,
    // Only what is in the file: the interpreter's package names other builds of it that this one never loads.
    modules: Object.keys(inputs)
      .filter((path) => inputs[path].bytesInOutput > 0)
      .sort(),
    wasm: interruptibleWasm(readFileSync(interpreter)),
  };
}

async function main() {
  const at = process.argv.indexOf("--out");
  const out = resolve(at >= 0 ? process.argv[at + 1] : join(repositoryRoot, "packages/server/dist/web-core"));
  const iphone = process.argv.includes("--iphone");
  const { text, modules } = await buildWebCore({ iphone });
  const worker = await buildScriptWorker();
  rmSync(out, { recursive: true, force: true });
  mkdirSync(out, { recursive: true });
  const file = join(out, WEB_CORE_FILE);
  writeFileSync(file, text);
  writeFileSync(join(out, SCRIPT_WORKER_FILE), worker.text);
  writeFileSync(join(out, SCRIPT_WASM_FILE), worker.wasm);
  const held = [...new Set([...modules, ...worker.modules])].sort();
  writeFileSync(join(out, MODULES_FILE), `${JSON.stringify(held, null, 1)}\n`);
  const bytes = statSync(file).size;
  const gzip = gzipSync(text).byteLength;
  const mb = (value) => (value / 1024 / 1024).toFixed(2);
  console.log(`${relative(process.cwd(), file) || file}: ${mb(bytes)} MB, ${mb(gzip)} MB gzipped`);
  console.log(
    `A custom tool's script: ${SCRIPT_WORKER_FILE} ${mb(Buffer.byteLength(worker.text))} MB, ${SCRIPT_WASM_FILE} ` +
      `${mb(worker.wasm.byteLength)} MB, ${mb(gzipSync(worker.text).byteLength + gzipSync(worker.wasm).byteLength)} MB gzipped`,
  );
  const manifest = await writeShippedFiles({ out, iphone });
  const parts = shippedParts(manifest);
  const total = parts.reduce((sum, part) => sum + part.bytes, 0);
  const largest = parts.slice(0, 3).map((part) => `${part.path} ${mb(part.bytes)} MB`);
  console.log(
    `${relative(process.cwd(), join(out, SHIPPED_FOLDER)) || out}: ${manifest.files.length} files, ${mb(total)} MB; ` +
      `largest: ${largest.join(", ")}`,
  );
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  main().catch((error) => {
    console.error(error.errors?.length ? error.errors.map((message) => message.text).join("\n") : error);
    process.exitCode = 1;
  });
}
