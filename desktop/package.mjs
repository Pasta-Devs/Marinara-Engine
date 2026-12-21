// @ts-check
// Packages the desktop app for this system as a folder (electron-builder's dir target), and with --installers also
// as this system's installers. The shell's own code goes into app.asar. Beside it, in the resources folder, the Engine
// keeps the checkout's layout as plain files, because the server reads its files by path and starts helper processes:
// the built server and client, the server's production dependencies (with the built shared package among them), the
// two scripts main.mjs imports, and the guides the in-app documentation serves. Needs the root build (pnpm build).
//
// Usage: node package.mjs [--installers] [--out <folder>] [-- <extra pnpm deploy options>]
// --installers also builds this system's installers from the same folder, for this machine's architecture (no
// cross-builds: the server's native modules are installed for it): an NSIS installer on Windows, a dmg and a zip on
// macOS, an AppImage and a deb on Linux, named Marinara-Engine-<version>-<system>-<arch>.<ext>. They are unsigned and
// nothing is published. --out puts the packaged folder and the installers somewhere other than desktop/dist. Options
// after -- go to the pnpm deploy that installs the server's dependencies, for example --offline or --store-dir. It
// prints the folder's size and its ten largest parts, and the installers' sizes.
import { spawnSync } from "node:child_process";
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
} from "node:fs";
import { tmpdir } from "node:os";
import { basename, join, relative, resolve, sep } from "node:path";
import { build } from "electron-builder";

const desktop = import.meta.dirname;
const root = join(desktop, "..");
const args = process.argv.slice(2);
const passThrough = args.includes("--") ? args.splice(args.indexOf("--")).slice(1) : [];
const outIndex = args.indexOf("--out");
const out = resolve(outIndex === -1 ? join(desktop, "dist") : (args[outIndex + 1] ?? ""));
const installers = args.includes("--installers");
// The app carries the Engine's version (the root package.json), not the desktop project's placeholder.
const { version } = JSON.parse(readFileSync(join(root, "package.json"), "utf8"));
/**
 * Plain, stable installer names: the website will link them and the updater read them.
 * @param {"windows" | "macos" | "linux"} system
 */
const artifactName = (system) => `Marinara-Engine-${version}-${system}-${process.arch}.\${ext}`;

for (const file of [
  "packages/server/dist/index.js",
  "packages/client/dist/index.html",
  "packages/shared/dist/index.js",
]) {
  if (!existsSync(join(root, file))) {
    process.stderr.write(`Missing ${file}. Build Marinara Engine first: pnpm build (in ${root})\n`);
    process.exit(1);
  }
}

const stage = mkdtempSync(join(tmpdir(), "marinara-desktop-stage-"));
try {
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
  const modules = join(stage, "server", "node_modules");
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

  /** @type {string | null} */
  let appOutDir = null;
  const artifacts = await build({
    projectDir: desktop,
    // The folder alone (electron-builder's dir target), or the folder and the installers made from it.
    dir: !installers,
    publish: "never",
    config: {
      // The uninstall entry and the data folder follow from these two: they never change once people have installed.
      appId: "net.marinaraengine.desktop",
      productName: "Marinara Engine",
      extraMetadata: { version },
      directories: { output: out },
      // electron-builder makes each system's icon from it: an icns needs at least 512 px, an ico 256 px.
      icon: join(root, "packages/client/public/icon-512.png"),
      // No update metadata and no release lookup. Without this, electron-builder takes the GitHub repository from git,
      // and in CI on a tag it would look for a release to publish to.
      publish: null,
      // The Electron binary that `pnpm --dir desktop install` downloaded and checked, not a second download.
      electronDist: join(desktop, "node_modules/electron/dist"),
      files: ["main.mjs"],
      extraResources: [
        { from: join(root, "packages/server/package.json"), to: "packages/server/package.json" },
        { from: join(root, "packages/server/dist"), to: "packages/server/dist" },
        { from: modules, to: "packages/server/node_modules" },
        { from: join(root, "packages/client/dist"), to: "packages/client/dist" },
        { from: join(root, "scripts/server-supervisor.mjs"), to: "scripts/server-supervisor.mjs" },
        { from: join(root, "scripts/read-launcher-env.mjs"), to: "scripts/read-launcher-env.mjs" },
        // The guides the in-app documentation and Professor Mari read; the README's screenshots stay out, as in Docker.
        { from: join(root, "README.md"), to: "README.md" },
        { from: join(root, "docs"), to: "docs", filter: ["**/*", "!screenshots/**"] },
      ],
      // The shell has no dependencies of its own to rebuild, and the server's native packages are N-API builds.
      npmRebuild: false,
      nodeGypRebuild: false,
      electronFuses: {
        // main.mjs forks the server on Electron's own Node (ELECTRON_RUN_AS_NODE).
        runAsNode: true,
        // NODE_OPTIONS can carry the server's heap size (scripts/server-supervisor.mjs) and NODE_EXTRA_CA_CERTS a
        // company's certificate, so both stay.
        enableNodeOptionsEnvironmentVariable: true,
        // Playwright drives the packaged smoke test through --inspect; turn this off with signing (#11270).
        enableNodeCliInspectArguments: true,
        onlyLoadAppFromAsar: true,
        // The window only loads the server's http(s) address.
        grantFileProtocolExtraPrivileges: false,
        // Unsigned until the signing slice: flipping the fuses breaks Electron's ad-hoc signature, which Apple
        // Silicon needs to run the binary at all.
        resetAdHocDarwinSignature: process.platform === "darwin",
      },
      mac: { identity: null, target: ["dmg", "zip"], artifactName: artifactName("macos") },
      win: { target: "nsis", artifactName: artifactName("windows") },
      // One click for the current user: no administrator prompt and no questions. The uninstaller removes the program
      // and keeps the data folder (%APPDATA%\Marinara Engine).
      nsis: { oneClick: true, perMachine: false, deleteAppDataOnUninstall: false },
      linux: {
        executableName: "marinara-engine",
        // The deb installs an AppArmor profile that lets Chromium's sandbox start on Ubuntu 24.04. An AppImage cannot
        // install one, so there its launcher turns the sandbox off (desktop/README.md).
        target: ["AppImage", "deb"],
        artifactName: artifactName("linux"),
        maintainer: "Pasta-Devs",
      },
      // The static AppImage runtime, which needs no libfuse2 (Ubuntu 22.04 and later do not install it).
      toolsets: { appimage: "1.0.3" },
      afterPack: async (context) => {
        appOutDir = context.appOutDir;
      },
    },
  });
  // Not the update block maps electron-builder writes beside some installers.
  const installerFiles = artifacts.filter((file) =>
    /^Marinara-Engine-.+\.(exe|dmg|zip|AppImage|deb)$/u.test(basename(file)),
  );
  if (appOutDir) reportSize(appOutDir, installerFiles);
} finally {
  rmSync(stage, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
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
  const bundle = readdirSync(folder).find((name) => name.endsWith(".app"));
  const resources = bundle ? join(folder, bundle, "Contents", "Resources") : join(folder, "resources");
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
