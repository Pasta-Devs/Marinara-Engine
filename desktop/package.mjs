// @ts-check
// Packages the desktop app for this system as a folder (electron-builder's dir target), and with --installers also
// as this system's installers. The shell's own code goes into app.asar, with its English text alone from the client's
// catalog (language.mjs). Beside it, in the resources folder, the Engine
// keeps the checkout's layout as plain files, because the server reads its files by path and starts helper processes:
// the built server and client, the server's production dependencies (with the built shared package among them), the
// two scripts main.mjs imports, and the guides the in-app documentation serves. Needs the root build (pnpm build). On
// Windows and Linux the spelling dictionaries for the Engine's languages lie there too (fetchDictionaries).
// What the app cannot use on this system stays out (dependenciesLeftOut, electronLanguages and afterPack below): the
// Claude Code build, which the server downloads when someone first needs it, other systems' ONNX Runtime, source maps,
// type declarations, test folders, builds of a package that the server never loads, Electron's default app and
// Chromium's language files for languages the Engine does not show.
//
// The app also carries the list of the source files it was made from, for source mode (writeSourceList below).
//
// Usage: node package.mjs [--installers] [--release-signed] [--out <folder>] [-- <extra pnpm deploy options>]
//        node package.mjs --sign <certificate> [--trial] [--engine <folder>] [--out <folder>]
//        node package.mjs --installers --app <finished macOS app> [--out <folder>]
// --installers also builds this system's installers from the same folder, for this machine's architecture (no
// cross-builds: the server's native modules are installed for it): an NSIS installer on Windows, a dmg and a zip on
// macOS, an AppImage and a deb on Linux, named Marinara-Engine-<version>-<system>-<arch>.<ext>. They are unsigned and
// nothing is published. Beside them it writes what the installed app's updater reads from a release (README,
// "Updates"): this system's update file (latest.yml, latest-<arch>-mac.yml or latest-linux.yml) and the block maps.
// --release-signed is for a Windows installer that SignPath signs with the release certificate afterwards: the installed
// app then refuses an update that this publisher did not sign. --sign signs the macOS app with hardened runtime and
// entitlements.mac.plist, by the SHA-1 hash of a certificate in the keychain CSC_KEYCHAIN names; --trial is for a self-signed one (macos-signing.mjs makes both
// keychains). --engine takes the Engine's files from a copy of a packaged app's resources folder instead of the build,
// so the job that signs runs no code of the Engine or its packages. --app makes the macOS installers from an app that is
// finished already, signed and notarized, and changes nothing in it. --out puts the packaged folder and the installers somewhere other than desktop/dist. Options
// after -- go to the pnpm deploy that installs the server's dependencies, for example --offline or --store-dir. It
// prints the folder's size and its ten largest parts, and the installers' sizes.
import { spawn, spawnSync } from "node:child_process";
import {
  appendFileSync,
  cpSync,
  existsSync,
  lstatSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { basename, join, relative, resolve, sep } from "node:path";
import { pathToFileURL } from "node:url";
import { build } from "electron-builder";
import { ENGLISH } from "./language.mjs";
import { LIST_FILE, listSource } from "./source-copy.mjs";
import { dictionariesFor, dictionaryRegion, dictionarySource } from "./spelling.mjs";
import { installerName, RELEASE_PUBLISHER, RELEASES, updateChannel } from "./updates.mjs";

const desktop = import.meta.dirname;
const root = join(desktop, "..");
const args = process.argv.slice(2);
const passThrough = args.includes("--") ? args.splice(args.indexOf("--")).slice(1) : [];
/** @param {string} name */
const option = (name) => (args.includes(name) ? (args[args.indexOf(name) + 1] ?? "") : null);
const out = resolve(option("--out") ?? join(desktop, "dist"));
const installers = args.includes("--installers");
const releaseSigned = args.includes("--release-signed");
const engineOption = option("--engine");
const engine = engineOption === null ? null : resolve(engineOption);
const certificate = option("--sign");
if (certificate !== null && !/^[0-9A-F]{40}$/u.test(certificate)) {
  throw new Error("--sign takes the SHA-1 hash of a certificate, as security find-identity prints it.");
}
// The app carries the Engine's version (the root package.json), not the desktop project's placeholder.
const { version } = JSON.parse(readFileSync(join(root, "package.json"), "utf8"));
/** What the app is, in one sentence: Windows shows it with the shortcuts, Linux in the menu and with the deb. */
const { description } = JSON.parse(readFileSync(join(desktop, "package.json"), "utf8"));
/** Plain, stable installer names; electron-builder fills in the extension. */
const artifactName = installerName(version, "${ext}");
/**
 * What makes electron-builder write the update files and app-update.yml, which holds this for the installed app. It names
 * the place the files will be. electron-builder uploads nothing: "generic" has no upload, and every build() here says
 * publish: "never".
 */
const updates = {
  provider: /** @type {const} */ ("generic"),
  url: `${RELEASES}latest/download/`,
  channel: updateChannel(),
  ...(releaseSigned ? { publisherName: [RELEASE_PUBLISHER] } : {}),
};

/** What the packaged folder and the installers share. */
const product = {
  // The uninstall entry and the data folder follow from these two: they never change once people have installed.
  appId: "net.marinaraengine.desktop",
  productName: "Marinara Engine",
  // A signed macOS app can change itself to a new version; the unsigned one offers the download page (updates.mjs).
  extraMetadata: { version, ...(certificate === null ? {} : { marinaraSigned: true }) },
  directories: { output: out },
  publish: updates,
  // The channel is the one above, not one named after a pre-release version.
  detectUpdateChannel: false,
};
/** @type {import("electron-builder").MacConfiguration} */
const mac = {
  identity: null,
  target: ["dmg", "zip"],
  artifactName,
  // An icns, from the 1024 px file that scripts/art/build-app-icons.mjs writes with the margin macOS icons have.
  icon: join(desktop, "icons/mac.png"),
};
// The updater takes the zip. The dmg would be out of date in the update file: it is signed after that is written.
const dmg = { writeUpdateInfo: false };
/** @param {string[]} artifacts */
const installersOf = (artifacts) =>
  // Not the update block maps electron-builder writes beside some installers.
  artifacts.filter((file) => /^Marinara-Engine-.+\.(exe|dmg|zip|AppImage|deb)$/u.test(basename(file)));

const finishedApp = option("--app");
if (finishedApp !== null) {
  const prepackaged = resolve(finishedApp);
  if (!installers || !existsSync(join(prepackaged, "Contents/Info.plist"))) {
    throw new Error("--app takes a macOS app and goes with --installers.");
  }
  const artifacts = await build({
    projectDir: desktop,
    prepackaged,
    publish: "never",
    config: { ...product, mac, dmg },
  });
  reportSize(prepackaged, installersOf(artifacts));
  process.exit();
}

// Not with --app or --engine: the job that signs has no build in its checkout.
for (const file of [
  "packages/server/dist/index.js",
  "packages/client/dist/index.html",
  "packages/shared/dist/index.js",
]) {
  if (engine === null && !existsSync(join(root, file))) {
    process.stderr.write(`Missing ${file}. Build Marinara Engine first: pnpm build (in ${root})\n`);
    process.exit(1);
  }
}

/**
 * What stays out of the server's dependencies, as electron-builder filter patterns from their node_modules folder.
 * Each one has a check that fails if it was needed after all (desktop/README.md).
 */
const tests = "{test,tests,__tests__}{,/**}";
const dependenciesLeftOut = [
  // The Claude Code build the Agent SDK brings for this system (about 400 MiB). The server uses the computer's own
  // Claude Code, or downloads this build the first time someone needs it (#11285). The SDK itself stays.
  "!**/@anthropic-ai/claude-agent-sdk-*{,/**}",
  // ONNX Runtime for other systems and processors, and on macOS the second copy of the library under its full
  // version, which the add-on does not load (it links libonnxruntime.1.dylib). On Windows, the DirectML and WebGPU
  // libraries: the server runs every ONNX model on the processor (transformers.js's default device in Node, and the
  // Supertonic voice asks for "cpu"), and ONNX Runtime loads them only for those execution providers.
  `!onnxruntime-node/bin/napi-v6/!(${process.platform}){,/**}`,
  `!onnxruntime-node/bin/napi-v6/${process.platform}/!(${process.arch}){,/**}`,
  "!onnxruntime-node/bin/napi-v6/darwin/*/libonnxruntime.*.*.*.dylib",
  "!onnxruntime-node/bin/napi-v6/win32/*/{DirectML,dxcompiler,dxil}.dll",
  // The same for the add-ons of Professor Mari's agent runtime.
  `!@earendil-works/pi-tui/native/!(${process.platform}){,/**}`,
  `!@earendil-works/pi-tui/native/${process.platform}/prebuilds/!(${process.platform}-${process.arch}){,/**}`,
  // Nothing turns source maps on (no --enable-source-maps). TypeScript files are type declarations for editors and the
  // sources the maps point to: Node does not run TypeScript inside node_modules, a package names one as an entry point
  // only under a condition nothing sets ("source", "@zod/source"), and Professor Mari loads no pi extensions.
  "!**/*.map",
  "!**/*.{ts,mts,cts,tsx}",
  // Test folders at a package's root. [!@]* skips a scope's folder, so a scoped package named "test" stays.
  `![!@]*/${tests}`,
  `!@*/*/${tests}`,
  `!**/node_modules/[!@]*/${tests}`,
  `!**/node_modules/@*/*/${tests}`,
  // The PDF reader's builds the server does not load. Its import() of pdf-parse loads the ES module build, which runs
  // pdfjs-dist's legacy build and its worker. pdf-parse's browser, CommonJS and worker builds stay out, and so do
  // pdfjs-dist's modern build, viewer and image decoders, the minified copies and the sandbox for scripts in a PDF.
  "!pdf-parse/dist/pdf-parse/{web,cjs}{,/**}",
  "!pdf-parse/dist/worker{,/**}",
  "!pdfjs-dist/{build,web,image_decoders}{,/**}",
  "!pdfjs-dist/legacy/{web,image_decoders}{,/**}",
  "!pdfjs-dist/legacy/build/{pdf.sandbox,*.min}.mjs",
  // transformers.js builds other than the one the server's import() loads, and its sources, which its exports keep
  // out of reach.
  "!@huggingface/transformers/src{,/**}",
  "!@huggingface/transformers/dist/!(transformers.node.mjs)",
  // The bundled pi command and its RPC entry. Professor Mari imports the package's main build, which never loads
  // the bundle.
  "!@earendil-works/pi-coding-agent/dist/bundle{,/**}",
  // Google's SDK for browsers and for programs that are neither. Its exports give Node dist/node.
  "!@google/genai/dist/web{,/**}",
  "!@google/genai/dist/index.{mjs,cjs}",
  // QuickJS, which runs custom tools' scripts: the build for a page's script tag, and three of its four WebAssembly
  // builds, each loaded when someone asks for it. The server asks for release-sync (getQuickJS).
  "!quickjs-emscripten/dist/index.global.js",
  "!@jitl/quickjs-wasmfile-{debug-sync,debug-asyncify,release-asyncify}/dist/emscripten-module.*",
  // kuromoji's build for browsers, and the gunzip package only that one uses. In Node it reads its dictionary with zlib.
  "!kuromoji/{build,demo}{,/**}",
  "!zlibjs{,/**}",
  // fetch-blob loads this one only where Node has no streams of its own.
  "!web-streams-polyfill{,/**}",
  // One of sharp's two builds, which sharp looks for in this order: its native one, then @img/sharp-wasm32. On macOS and
  // Windows the native one loads, so the WebAssembly one stays out, with the runtime that nothing else uses.
  // On Linux the native one stays out, its add-on and its libvips (desktop/README.md, "Pictures on Linux"). Electron
  // loads the system's GLib, and the dynamic linker then sends GLib calls of that add-on and libvips to it instead of to
  // the GLib inside libvips, which crashed the server (#11346, electron/electron#46323). The WebAssembly build has its
  // GLib inside the WebAssembly module.
  ...(process.platform === "linux"
    ? ["!**/@img/sharp-{,libvips-}linux*{,/**}"]
    : ["!**/@img/sharp-wasm32{,/**}", "!@emnapi/runtime{,/**}"]),
];
// Chromium's language files for the languages the Engine shows, each with its regional variants: electron-builder
// keeps en-US and en-GB for "en", and zh-CN and zh-TW for "zh". On a system in another language Chromium falls back to
// English, and main.mjs keeps the spell-checker on the system's language.
const { UI_LANGUAGE_CODES } = await import(pathToFileURL(join(root, "packages/shared/src/utils/ui-locales.ts")).href);
const electronLanguages = [...new Set(UI_LANGUAGE_CODES.map((/** @type {string} */ code) => code.split("-")[0]))];

const stage = mkdtempSync(join(tmpdir(), "marinara-desktop-stage-"));
try {
  const modules = join(stage, "server", "node_modules");
  if (engine === null) {
    // The server's production dependencies as plain folders (no links, which an installer cannot carry), from the
    // workspace lockfile with its patches, the way the Docker image installs them for production. Install scripts stay
    // off: the native packages ship their binaries prebuilt.
    const deploy = spawnSync(
      process.execPath,
      [
        join(root, "scripts/pnpm-runner.mjs"),
        "--filter",
        "@marinara-engine/server",
        "deploy",
        "--prod",
        "--node-linker",
        "hoisted",
        "--ignore-scripts",
        ...passThrough,
        join(stage, "server"),
      ],
      { cwd: root, stdio: "inherit" },
    );
    if (deploy.status !== 0) throw new Error(`pnpm deploy of the server failed (exit code ${deploy.status}).`);
    // pnpm's own state, and the browser build of ONNX Runtime, which the Docker image drops too: the server runs the
    // native one.
    for (const name of [".bin", ".modules.yaml", ".pnpm-workspace-state-v1.json", "onnxruntime-web"]) {
      rmSync(join(modules, name), { recursive: true, force: true });
    }
    // The deploy copies the whole shared package; the server needs its manifest and build.
    const shared = join(modules, "@marinara-engine", "shared");
    rmSync(shared, { recursive: true, force: true });
    mkdirSync(shared, { recursive: true });
    cpSync(join(root, "packages/shared/package.json"), join(shared, "package.json"));
    cpSync(join(root, "packages/shared/dist"), join(shared, "dist"), { recursive: true });

    // Without the Claude Code build, the server checks a download against the hash its build wrote for this system
    // (packages/server/scripts/build.mjs). With no hash there, the app could never get Claude Code.
    const claudeCode = `@anthropic-ai/claude-agent-sdk-${process.platform}-${process.arch}`;
    const sdk = JSON.parse(readFileSync(join(modules, "@anthropic-ai/claude-agent-sdk/package.json"), "utf8"));
    const pinned = `${claudeCode}@${sdk.optionalDependencies?.[claudeCode]}`;
    const integrityFile = join(root, "packages/server/dist/config/claude-code-integrity.json");
    if (!existsSync(integrityFile) || !JSON.parse(readFileSync(integrityFile, "utf8"))[pinned]) {
      throw new Error(`${integrityFile} has no hash for ${pinned}, so the app could not download Claude Code.`);
    }
    if (process.platform !== "darwin") await fetchDictionaries(join(stage, "dictionaries"));
  }
  writeFileSync(join(stage, "text.json"), JSON.stringify(ENGLISH.text));
  await writeSourceList(join(stage, LIST_FILE));
  // The Engine's files, and where the app's resources folder has them.
  const engineFiles = [
    { from: join(root, "packages/server/package.json"), to: "packages/server/package.json" },
    {
      from: join(root, "packages/server/dist"),
      to: "packages/server/dist",
      filter: ["**/*", "!**/*.map", "!**/*.d.ts"],
    },
    { from: modules, to: "packages/server/node_modules", filter: ["**/*", ...dependenciesLeftOut] },
    { from: join(root, "packages/client/dist"), to: "packages/client/dist" },
    { from: join(root, "scripts/server-supervisor.mjs"), to: "scripts/server-supervisor.mjs" },
    { from: join(root, "scripts/read-launcher-env.mjs"), to: "scripts/read-launcher-env.mjs" },
    // The storage format this build reads: the first run refuses to copy data in a newer one (take-over.mjs).
    { from: join(root, "storage-format.json"), to: "storage-format.json" },
    // The guides the in-app documentation and Professor Mari read; the README's screenshots stay out, as in Docker.
    { from: join(root, "README.md"), to: "README.md" },
    { from: join(root, "docs"), to: "docs", filter: ["**/*", "!screenshots/**"] },
    // macOS has a spell-checker of its own.
    ...(process.platform === "darwin" ? [] : [{ from: join(stage, "dictionaries"), to: "dictionaries" }]),
  ];
  // With --engine they lie there already, without what stays out.
  const extraResources = engine === null ? engineFiles : engineFiles.map(({ to }) => ({ from: join(engine, to), to }));
  const missing = extraResources.find(({ from }) => !existsSync(from));
  if (missing) throw new Error(`${missing.from} is missing.`);

  /** @type {string | null} */
  let appOutDir = null;
  const artifacts = await build({
    projectDir: desktop,
    // The folder alone (electron-builder's dir target), or the folder and the installers made from it.
    dir: !installers,
    publish: "never",
    config: {
      ...product,
      // The Electron binary that `pnpm --dir desktop install` downloaded and checked, not a second download.
      electronDist: join(desktop, "node_modules/electron/dist"),
      electronLanguages,
      // main.mjs shows one of the two icons: the menu bar's on macOS, the app's in the tray and on Linux's window.
      files: [
        "language.mjs",
        "main.mjs",
        "move-data.mjs",
        "preload.cjs",
        "source-changes.mjs",
        "source-copy.mjs",
        "source-mode.mjs",
        "source-requests.mjs",
        "spelling.mjs",
        "take-over.mjs",
        "updates.mjs",
        "window-secret.mjs",
        process.platform === "darwin" ? "icons/menu-bar.png" : "icons/icon.png",
        // Of electron-updater and its packages, which electron-builder adds, only what runs.
        "!**/*.{map,ts}",
        // The shell's English text and the list of the source files. Last: electron-builder adds package.json to the
        // first folder it is given.
        { from: stage, to: ".", filter: ["text.json", LIST_FILE] },
      ],
      extraResources,
      // The shell has no dependencies of its own to rebuild, and the server's native packages are N-API builds.
      npmRebuild: false,
      nodeGypRebuild: false,
      electronFuses: {
        // main.mjs forks the server on Electron's own Node (ELECTRON_RUN_AS_NODE).
        runAsNode: true,
        // NODE_OPTIONS can carry the server's heap size (scripts/server-supervisor.mjs) and NODE_EXTRA_CA_CERTS a
        // company's certificate, so both stay.
        enableNodeOptionsEnvironmentVariable: true,
        // Playwright drives the packaged smoke tests through --inspect, on the signed app too (#11270).
        enableNodeCliInspectArguments: true,
        onlyLoadAppFromAsar: true,
        // The window only loads the server's http(s) address.
        grantFileProtocolExtraPrivileges: false,
        // Flipping the fuses breaks Electron's ad-hoc signature, which Apple Silicon needs to run the binary at all.
        resetAdHocDarwinSignature: process.platform === "darwin" && certificate === null,
      },
      // With --sign, a certificate electron-builder cannot use fails the build instead of leaving the app unsigned.
      forceCodeSigning: certificate !== null,
      mac: certificate === null ? mac : { ...mac, ...signing(certificate) },
      dmg,
      // An ico, from the 1024 px file that scripts/art/build-app-icons.mjs writes.
      win: { target: "nsis", artifactName, icon: join(desktop, "icons/icon.png") },
      // One click for the current user: no administrator prompt and no questions. The uninstaller removes the program
      // and the updater's downloads (uninstall.nsh). It keeps the user-data folder (%APPDATA%\Marinara Engine), which
      // holds the data folder unless the person moved it.
      nsis: {
        oneClick: true,
        perMachine: false,
        deleteAppDataOnUninstall: false,
        include: join(desktop, "uninstall.nsh"),
      },
      linux: {
        executableName: "marinara-engine",
        // The deb's summary, which apt and software centers show. electron-builder leaves it empty otherwise and puts
        // the description only in the longer text below it.
        synopsis: description,
        // The folder, not icon.png in it: from a folder with an icon.png electron-builder makes the sizes from 16 to 512
        // px. It would install a single file as it is, at 1024 px, a size Linux's hicolor icon theme does not list.
        icon: join(desktop, "icons"),
        // The deb installs an AppArmor profile that lets Chromium's sandbox start on Ubuntu 24.04. An AppImage cannot
        // install one, so there its launcher turns the sandbox off (desktop/README.md).
        target: ["AppImage", "deb"],
        artifactName,
        maintainer: "Pasta-Devs",
      },
      // The static AppImage runtime, which needs no libfuse2 (Ubuntu 22.04 and later do not install it).
      toolsets: { appimage: "1.0.3" },
      afterPack: async (context) => {
        appOutDir = context.appOutDir;
        // Electron's default app, which runs when Electron starts without one. electron-builder keeps it when it
        // copies an electronDist folder.
        rmSync(join(resourcesOf(appOutDir), "default_app.asar"), { force: true });
        // electron-builder writes this file only when it also makes the installers, and the signed macOS app gets those
        // later, from the finished app. JSON is YAML too.
        if (!installers) {
          const { updaterCacheDirName } = context.packager.appInfo;
          writeFileSync(
            join(resourcesOf(appOutDir), "app-update.yml"),
            `${JSON.stringify({ ...updates, updaterCacheDirName }, null, 2)}\n`,
          );
        }
      },
    },
  });
  if (appOutDir) reportSize(appOutDir, installersOf(artifacts));
} finally {
  rmSync(stage, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
}

/**
 * Writes the list of every tracked file of the commit that is checked out, with its size and hash, for source mode
 * (README). It reads an archive of the commit made here, in which .gitattributes gives the files the same bytes as in
 * GitHub's archive, whatever the system and git's own settings.
 * @param {string} file
 */
async function writeSourceList(file) {
  const settings = ["-c", "core.autocrlf=false", "-c", "core.eol=lf"];
  const commit = spawnSync("git", ["rev-parse", "HEAD"], { cwd: root, encoding: "utf8" }).stdout?.trim();
  if (!commit) {
    // A copy of the source without git's data. A release is never made from one.
    if (process.env.CI) throw new Error("git names no commit here, so the app would have no source mode.");
    process.stderr.write(
      "git names no commit here, so this app carries no list of its source and has no source mode.\n",
    );
    return;
  }
  const archive = (/** @type {string} */ format) =>
    spawn("git", [...settings, "archive", `--format=${format}`, "--prefix=source/", commit], {
      cwd: root,
      stdio: ["ignore", "pipe", "inherit"],
    }).stdout;
  const list = await listSource(archive("tar"), version, commit);
  if (!list.storageFormat) throw new Error("The source names no storage format (storage-format.json).");
  // The same bytes packed as GitHub packs them, for the size that the question about source mode names.
  let download = 0;
  for await (const chunk of archive("tar.gz")) download += chunk.length;
  list.download = download;
  const text = JSON.stringify(list);
  writeFileSync(file, text);
  process.stdout.write(
    `Source list of ${commit}: ${Object.keys(list.files).length} files, ${(list.bytes / 1024 / 1024).toFixed(1)} MiB. ` +
      `The list takes ${(text.length / 1024).toFixed(0)} KiB.\n`,
  );
}

/**
 * Fills a folder with Chromium's spelling dictionaries for the Engine's languages, each with its licence (README,
 * "Spelling"). They come from the hunspell_dictionaries.zip that Electron publishes with each version. Electron's own
 * downloader fetches it and checks it against the checksums in the locked electron package, as at its install.
 * @param {string} folder
 */
async function fetchDictionaries(folder) {
  const ofElectron = createRequire(createRequire(import.meta.url).resolve("electron/package.json"));
  const { version: electronVersion } = ofElectron("./package.json");
  if (!dictionarySource(readFileSync(join(desktop, "spelling-licenses", "README.txt"), "utf8"), electronVersion)) {
    throw new Error(
      `desktop/spelling-licenses/README.txt does not name the source of the spelling dictionaries for Electron ` +
        `${electronVersion}. desktop/README.md, "Spelling", says where to find it.`,
    );
  }
  const unpacked = join(stage, "hunspell");
  mkdirSync(unpacked);
  try {
    const zip = await ofElectron("@electron/get").downloadArtifact({
      isGeneric: true,
      version: electronVersion,
      artifactName: "hunspell_dictionaries.zip",
      cacheRoot: process.env.electron_config_cache,
      checksums: ofElectron("./checksums.json"),
    });
    await ofElectron("@electron-internal/extract-zip").extract(zip, { dir: unpacked });
  } catch (cause) {
    const reason = cause instanceof Error ? cause.message : cause;
    throw new Error(
      `The spelling dictionaries for Electron ${electronVersion} could not be fetched and checked: ${reason}`,
      { cause },
    );
  }
  const names = readdirSync(unpacked);
  const licenses = join(folder, "licenses");
  cpSync(join(desktop, "spelling-licenses"), licenses, { recursive: true });
  // The archive's other files are the licences' own texts.
  for (const name of names) {
    if (!name.endsWith(".bdic")) cpSync(join(unpacked, name), join(licenses, name));
  }
  for (const name of electronLanguages.flatMap((language) => dictionariesFor(language, names))) {
    const license = `README_${dictionaryRegion(name).replaceAll("-", "_")}.txt`;
    if (!existsSync(join(licenses, license))) {
      throw new Error(`The spelling dictionary ${name} has no licence text (desktop/spelling-licenses/${license}).`);
    }
    cpSync(join(unpacked, name), join(folder, name));
  }
  rmSync(unpacked, { recursive: true, force: true });
}

/**
 * How electron-builder signs the macOS app with --sign. macos-signing.mjs checks the result, every Mach-O file included.
 * @param {string} hash
 * @returns {import("electron-builder").MacConfiguration}
 */
function signing(hash) {
  // On a user's Mac the hardened runtime refuses an app what it has no entitlement for. GitHub's macOS runners do not
  // (System Integrity Protection is off there), so smoke tests on them would pass whatever the entitlements are. A
  // trial also asks for the rule by name, which the runners do follow: no executable memory without its entitlement,
  // and the end of a program that runs unsigned code. Apple does not document "enforcement", so only a trial has it.
  const trialFlags = ["--options", "runtime,enforcement,kill,hard"];
  return {
    identity: hash,
    hardenedRuntime: true,
    entitlements: join(desktop, "entitlements.mac.plist"),
    entitlementsInherit: join(desktop, "entitlements.mac.plist"),
    sign: signWithPluginHelper,
    additionalArguments: args.includes("--trial") ? trialFlags : [],
    // Only programs, libraries and bundles. electron-builder would also sign every other binary file, thousands of
    // pictures among them, each with a request to Apple's timestamp server; the app's seal covers those.
    signIgnore: ["\\.(?!(?:node|dylib|framework|app)$)[^./]+$"],
    // macos-signing.mjs sends the app to Apple, in a step of its own that holds the API key.
    notarize: false,
  };
}

/**
 * Signs the app as electron-builder does, but gives Electron's helper for plug-ins entitlements of its own: source mode
 * runs a copy's server and build with it, and their native modules carry no signature of the app's developer
 * (README, "Signing on macOS"). electron-builder has one file of entitlements for every helper.
 * @param {Parameters<Exclude<NonNullable<import("electron-builder").MacConfiguration["sign"]>, string>>[0]} options
 */
async function signWithPluginHelper(options) {
  const ofBuilder = createRequire(createRequire(import.meta.url).resolve("electron-builder"));
  const { sign } = ofBuilder("app-builder-lib/out/codeSign/macCodeSign.js");
  const forFile = options.optionsForFile;
  await sign({
    ...options,
    optionsForFile: (/** @type {string} */ file) => ({
      ...forFile?.(file),
      ...(file.includes(" Helper (Plugin).app")
        ? { entitlements: join(desktop, "entitlements.mac.plugin.plist") }
        : {}),
    }),
  });
}

/**
 * The resources folder of a packaged folder, which holds the Engine: inside the app bundle on macOS. It takes the bundle
 * itself too.
 * @param {string} folder
 */
function resourcesOf(folder) {
  if (folder.endsWith(".app")) return join(folder, "Contents", "Resources");
  const bundle = readdirSync(folder).find((name) => name.endsWith(".app"));
  return bundle ? join(folder, bundle, "Contents", "Resources") : join(folder, "resources");
}

/**
 * Every file below a folder. Links count as files, so a macOS framework's linked folders are not counted twice, as a
 * recursive readdirSync, which follows them, would.
 * @param {string} folder
 * @returns {Generator<string>}
 */
function* filesIn(folder) {
  for (const entry of readdirSync(folder, { withFileTypes: true })) {
    const path = join(folder, entry.name);
    if (entry.isDirectory()) yield* filesIn(path);
    else yield path;
  }
}

/**
 * Prints the packaged folder's size and its ten largest parts: each dependency of the server, every other item in
 * the resources folder, and Electron's own files as one part. Then the installers' sizes: installed, the app takes the
 * folder's size. In GitHub Actions it also goes to the job summary.
 * @param {string} folder
 * @param {string[]} installerFiles
 */
function reportSize(folder, installerFiles) {
  const resources = resourcesOf(folder);
  /** @type {Map<string, number>} */
  const parts = new Map();
  let total = 0;
  for (const path of filesIn(folder)) {
    const size = lstatSync(path).size;
    total += size;
    const segments = relative(resources, path).split(sep);
    const modulesAt = segments.indexOf("node_modules");
    const name = segments.slice(modulesAt + 1, modulesAt + (segments[modulesAt + 1]?.startsWith("@") ? 3 : 2));
    const part =
      segments[0] === ".."
        ? "Electron"
        : modulesAt !== -1
          ? `dependency ${name.join("/")}`
          : segments.slice(0, segments[0] === "packages" ? 3 : 1).join("/");
    parts.set(part, (parts.get(part) ?? 0) + size);
  }
  const mib = (/** @type {number} */ bytes) => `${(bytes / 1024 / 1024).toFixed(1)} MiB`;
  const largest = [...parts]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 10)
    .map(([part, size]) => `  ${mib(size).padStart(10)}  ${part}`);
  const installed = installerFiles.map((file) => `  ${mib(lstatSync(file).size).padStart(10)}  ${basename(file)}`);
  const installedHeading = `Installers (installed, the app takes ${mib(total)}):`;
  process.stdout.write(
    `${[`Packaged folder ${folder}: ${mib(total)}`, ...largest, ...(installed.length > 0 ? [installedHeading, ...installed] : [])].join("\n")}\n`,
  );
  if (process.env.GITHUB_STEP_SUMMARY) {
    /** @param {string[]} lines */
    const rows = (lines) => lines.map((line) => `| ${line.trim().replace(/ {2,}/u, " | ")} |`).join("\n");
    const installerTable =
      installed.length > 0
        ? `| Size | Installer |\n| --- | --- |\n${rows(installed)}\n\nInstalled, the app takes ${mib(total)}.\n\n`
        : "";
    appendFileSync(
      process.env.GITHUB_STEP_SUMMARY,
      `### Packaged app on ${process.platform}-${process.arch}: ${mib(total)}\n\n| Size | Part |\n| --- | --- |\n${rows(largest)}\n\n${installerTable}`,
    );
  }
}
