// Professor Mari's change review on this machine (#10605): where a path in her workspace really is and which access
// policy it gets, the pinned pnpm install an approved dependency runs, and the file reads and writes of an approved
// review. services/professor-mari/workspace-change-review.service.ts keeps the pending reviews and decides what to
// apply; workspace-change-policy.ts holds the rules that need no disk.
import { spawn } from "node:child_process";
import { existsSync, realpathSync } from "node:fs";
import { chmod, mkdir, mkdtemp, readFile, rename, rm, stat, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, isAbsolute, join, relative, resolve, sep } from "node:path";
import type { MariDependencyTarget } from "@marinara-engine/shared";
import { temporaryPathFor } from "./atomic-write.js";
import { getMariPendingDir } from "./mari-pending-files.js";
import {
  fileSystemName,
  isServerSecretName,
  MARI_WRITABLE_DATA_FOLDERS,
  PACKAGE_CONTROL_FILES,
  PACKAGE_STORE_DIR_NAMES,
  PUBLIC_NPM_REGISTRY,
  ROOT_LAUNCHER_FILES,
} from "../services/professor-mari/workspace-change-policy.js";
import { getDataDir } from "../utils/data-dir.js";

// The phone build's version of this module re-exports the same value (#11270).
export { PUBLIC_NPM_REGISTRY };

const INSTALL_TIMEOUT_MS = 10 * 60_000;
const MAX_PROCESS_OUTPUT = 32_000;

const TARGET_FILTERS: Partial<Record<MariDependencyTarget, string>> = {
  client: "@marinara-engine/client",
  server: "@marinara-engine/server",
  shared: "@marinara-engine/shared",
};

export async function readOptionalText(path: string) {
  try {
    return await readFile(path, "utf8");
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return null;
    throw error;
  }
}

export function normalizeRelativePath(path: string) {
  return path.split(sep).join("/").replace(/^\.\//, "");
}

// Folders under DATA_DIR (or set by the environment) that hold key material: backups carry a copy of the
// encryption key, and the Claude and Codex sign-ins live in their config folders (inside the workspace in Docker).
function protectedSecretDirs(): string[] {
  const dirs = [resolve(getDataDir(), "backups")];
  for (const value of [process.env.CLAUDE_CONFIG_DIR, process.env.CODEX_HOME]) {
    const trimmed = value?.trim();
    if (trimmed) dirs.push(resolve(trimmed));
  }
  return dirs;
}

// The policy runs for every file a sandbox walk visits, so the folded roots (with real paths) are kept briefly.
let protectedRootsCache: { at: number; key: string; roots: string[] } | null = null;
function protectedSecretRoots(): string[] {
  const now = Date.now();
  const dirs = protectedSecretDirs();
  const key = dirs.join("\0");
  if (protectedRootsCache && protectedRootsCache.key === key && now - protectedRootsCache.at < 5_000) {
    return protectedRootsCache.roots;
  }
  const roots = new Set<string>();
  for (const dir of dirs) {
    roots.add(dir.toLowerCase());
    try {
      roots.add(realpathSync(dir).toLowerCase());
    } catch {
      // Not created yet; the configured path is the one to guard.
    }
  }
  protectedRootsCache = { at: now, key, roots: [...roots] };
  return protectedRootsCache.roots;
}

function isInsideProtectedSecretDir(absolutePath: string): boolean {
  const target = resolve(absolutePath).toLowerCase();
  return protectedSecretRoots().some((root) => target === root || target.startsWith(root + sep));
}

// Messages the user queued for her sit under DATA_DIR/storage, which she may read; these she may not, and may not write.
// Compared case-folded, and through the real path when the folder exists, so a link or another spelling still counts.
function isInsideMariPendingDir(absolutePath: string): boolean {
  const folded = (path: string) => resolve(path).toLowerCase();
  // The policy runs for every file the sandbox walk visits, so skip the real-path lookup unless the name is there.
  if (!folded(absolutePath).split(sep).includes("mari-pending")) return false;
  const roots = [getMariPendingDir()];
  try {
    roots.push(realpathSync(roots[0]!));
  } catch {
    // The folder does not exist yet; its configured path is the only one to guard.
  }
  const target = folded(absolutePath);
  return roots.some((root) => target === folded(root) || target.startsWith(folded(root) + sep));
}

export function workspacePathAccessPolicy(
  workspaceRoot: string,
  absolutePath: string,
): "normal" | "sensitive" | "forbidden" {
  const root = resolve(workspaceRoot);
  const absolute = resolve(absolutePath);
  const rel = relative(root, absolute);
  if (rel === ".." || rel.startsWith(`..${sep}`) || resolve(root, rel) !== absolute) return "forbidden";
  const normalized = normalizeRelativePath(rel).toLowerCase();
  const parts = normalized.split("/").filter(Boolean);
  // Folded the way the file system reads names, so ".ENV", ".git." or ".encryption-key::$DATA" still match.
  const fileSystemParts = parts.map(fileSystemName);

  if (fileSystemParts.includes(".git") || isServerSecretName(fileSystemParts.at(-1) ?? "")) return "forbidden";
  if (isInsideMariPendingDir(absolute)) return "forbidden";
  if (isInsideProtectedSecretDir(absolute)) return "forbidden";
  // The sensitive checks use the same folded names, so "package.json." or "start.sh::$DATA" still count.
  const folded = fileSystemParts.join("/");
  const foldedName = fileSystemParts.at(-1) ?? "";
  if (PACKAGE_CONTROL_FILES.has(foldedName)) return "sensitive";
  if (fileSystemParts.length === 1 && ROOT_LAUNCHER_FILES.has(foldedName)) return "sensitive";
  if (folded === ".github/workflows" || folded.startsWith(".github/workflows/")) return "sensitive";
  if (folded === "win/installer" || folded.startsWith("win/installer/")) return "sensitive";
  // The launchers run these on every start (update check, data protection, build), outside her sandbox, so a
  // change here waits for the user's approval like a launcher change does.
  if (folded === "scripts" || folded.startsWith("scripts/")) return "sensitive";
  // pnpm-workspace.yaml's patchedDependencies apply these to the installed packages, and an approved dependency
  // install runs outside her sandbox and takes a changed patch into the lockfile, so these wait for approval too.
  if (folded === "patches" || folded.startsWith("patches/")) return "sensitive";
  if (folded === "win" || folded.startsWith("win/")) return "sensitive";
  if (
    folded === "android/app/build.gradle" ||
    folded === "android/build.gradle" ||
    folded === "android/settings.gradle" ||
    folded.startsWith("android/gradle/wrapper/")
  ) {
    return "sensitive";
  }
  return "normal";
}

/**
 * Whether a write to `absolutePath` would land in `dataDir` outside MARI_WRITABLE_DATA_FOLDERS (the writable folders
 * themselves count as protected, so they cannot be removed or replaced). Every name is folded the way the file system
 * reads it, so "DATA", "capability-packages." or a Windows drive letter in either case still counts.
 */
export function isProtectedDataPath(dataDir: string, absolutePath: string): boolean {
  const rest = dataDirRest(dataDir, absolutePath);
  return rest !== null && !MARI_WRITABLE_DATA_FOLDERS.some((folder) => rest.startsWith(`${folder}/`));
}

/**
 * #11270: whether `absolutePath` is one of MARI_WRITABLE_DATA_FOLDERS in `dataDir`, or inside one. Their names must
 * match exactly: on a case-sensitive volume "FONTS" or "fonts." is another folder, which the app never reads.
 */
export function isMariDataFolderPath(dataDir: string, absolutePath: string): boolean {
  const rest = dataDirRest(dataDir, absolutePath, true);
  return rest !== null && MARI_WRITABLE_DATA_FOLDERS.some((folder) => rest === folder || rest.startsWith(`${folder}/`));
}

/**
 * `absolutePath` below `dataDir`, with "/" between names; null outside it. Names are folded as the file system reads
 * them, except below `dataDir` when `exact` is set.
 */
function dataDirRest(dataDir: string, absolutePath: string, exact = false): string | null {
  const base = resolve(dataDir).split(sep).map(fileSystemName);
  const target = resolve(absolutePath).split(sep);
  if (target.length < base.length || base.some((part, index) => part !== fileSystemName(target[index]))) return null;
  const rest = target.slice(base.length);
  return (exact ? rest : rest.map(fileSystemName)).join("/");
}

/**
 * #6984: build output is every package's dist folder and the private server builds beside it, such as
 * dist-sandbox. A build writes those files, so Professor Mari may read them but never change them. Every write
 * path asks this about each path it would really touch: the requested one and, through links, the real one.
 */
export function isBuildOutputPath(workspaceRoot: string, absolutePath: string): boolean {
  const [top, , output] = namesBelowWorkspace(workspaceRoot, absolutePath);
  return top === "packages" && output !== undefined && /^dist(?:-|$)/u.test(output);
}

/**
 * Whether a path is a folder that libraries are installed into (PACKAGE_STORE_DIR_NAMES), at any depth, or inside one.
 * A file changed there by hand runs with the server, shows in no diff of the source and is lost with the next install.
 * Every write path asks this about the same paths as isBuildOutputPath.
 */
export function isPackageStorePath(workspaceRoot: string, absolutePath: string): boolean {
  return namesBelowWorkspace(workspaceRoot, absolutePath).some((name) => PACKAGE_STORE_DIR_NAMES.has(name));
}

/**
 * The names from the workspace down to `absolutePath`, folded as the file system reads them; none for a path outside
 * it. The workspace's own path is not in them: it may itself lie in a folder named node_modules.
 */
function namesBelowWorkspace(workspaceRoot: string, absolutePath: string): string[] {
  const rel = relative(resolve(workspaceRoot), resolve(absolutePath));
  if (rel === ".." || rel.startsWith(`..${sep}`) || isAbsolute(rel)) return [];
  return normalizeRelativePath(rel).split("/").map(fileSystemName);
}

// #6984: where a write to `path` lands: its folder's real path, through any links, then the rest. The file name
// itself is replaced by the write's rename, not followed.
export function realWriteTarget(path: string) {
  let folder = dirname(path);
  while (!existsSync(folder) && folder !== dirname(folder)) folder = dirname(folder);
  return join(realpathSync(folder), relative(folder, path));
}

type PnpmRunner = { command: string; prefixArgs: string[] };

async function runPnpmProcess(
  args: string[],
  cwd: string,
  env: NodeJS.ProcessEnv,
  runner: PnpmRunner = { command: "pnpm", prefixArgs: [] },
  timeoutMs = INSTALL_TIMEOUT_MS,
) {
  const parts = [runner.command, ...runner.prefixArgs, ...args];
  const windowsCommand = process.platform === "win32";
  if (windowsCommand && parts.some((part) => !/^[A-Za-z0-9@._/:=+-]+$/u.test(part))) {
    throw new Error("Unsupported character in the dependency package-manager command.");
  }
  return new Promise<{ ok: boolean; output: string; stdout: string }>((resolveRun) => {
    const child = spawn(
      windowsCommand ? (process.env.ComSpec ?? process.env.COMSPEC ?? "cmd.exe") : runner.command,
      windowsCommand ? ["/d", "/s", "/c", parts.join(" ")] : [...runner.prefixArgs, ...args],
      {
        cwd,
        env,
        shell: false,
        windowsHide: true,
        stdio: ["ignore", "pipe", "pipe"],
      },
    );
    let output = "";
    let stdout = "";
    let settled = false;
    let timer: ReturnType<typeof setTimeout>;
    const append = (chunk: unknown) => {
      output = `${output}${String(chunk)}`.slice(-MAX_PROCESS_OUTPUT);
    };
    const finish = (result: { ok: boolean; output: string }) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolveRun({ ...result, stdout });
    };
    child.stdout?.on("data", (chunk) => {
      stdout = `${stdout}${String(chunk)}`.slice(-MAX_PROCESS_OUTPUT);
      append(chunk);
    });
    child.stderr?.on("data", append);
    child.on("error", (error) => finish({ ok: false, output: error.message }));
    child.on("close", (code) =>
      finish({
        ok: code === 0,
        output: [parts.join(" "), `Exit code: ${code}`, output.trim()].filter(Boolean).join("\n"),
      }),
    );
    timer = setTimeout(() => {
      child.kill();
      finish({ ok: false, output: `Dependency installation timed out after ${timeoutMs / 1000}s.` });
    }, timeoutMs);
    timer.unref?.();
  });
}

async function resolveDependencyPnpmRunner(cwd: string, env: NodeJS.ProcessEnv): Promise<PnpmRunner> {
  const manifest = JSON.parse(await readFile(join(cwd, "package.json"), "utf8")) as { packageManager?: unknown };
  if (typeof manifest.packageManager !== "string" || !manifest.packageManager.startsWith("pnpm@")) {
    return { command: "pnpm", prefixArgs: [] };
  }
  const pin = /^pnpm@(\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?)(?:\+sha(?:224|256|384|512)\.[0-9a-fA-F]+)?$/u.exec(
    manifest.packageManager,
  );
  if (!pin) throw new Error("The workspace must pin an exact pnpm version before installing dependencies.");
  // Match the updater's pinned-manager fallbacks without reading user configs or
  // reusing an older global pnpm's incompatible native-version handoff.
  const candidates = [
    { command: "corepack", prefixArgs: [manifest.packageManager], timeout: 20_000 },
    { command: "pnpm", prefixArgs: [], timeout: 10_000 },
    { command: "npx", prefixArgs: ["--yes", `pnpm@${pin[1]}`], timeout: 60_000 },
  ];
  for (const runner of candidates) {
    const result = await runPnpmProcess(["--version"], cwd, env, runner, runner.timeout);
    if (result.ok && result.stdout.trim() === pin[1]) return runner;
  }
  throw new Error(`Could not start the workspace's pinned pnpm ${pin[1]}. Enable Corepack or install that version.`);
}

export async function runPnpmDependencyInstall(input: {
  workspaceRoot: string;
  target: MariDependencyTarget;
  packageName: string;
  version: string;
  integrity: string;
  dev: boolean;
}) {
  const sandboxHome = await mkdtemp(join(tmpdir(), "marinara-mari-dependency-"));
  const resolveArgs =
    input.target === "root" ? ["add", "--workspace-root"] : ["--filter", TARGET_FILTERS[input.target]!, "add"];
  // --ignore-pnpmfile on every step: pnpm runs a workspace .pnpmfile, which Professor Mari may have written, even
  // with --ignore-scripts, and this install runs outside her sandbox.
  resolveArgs.push(
    "--save-exact",
    "--ignore-scripts",
    "--ignore-pnpmfile",
    "--lockfile-only",
    `--registry=${PUBLIC_NPM_REGISTRY}`,
  );
  if (input.dev) resolveArgs.push("--save-dev");
  resolveArgs.push(`${input.packageName}@${input.version}`);

  const safeEnv: NodeJS.ProcessEnv = {
    PATH: process.env.PATH,
    LANG: process.env.LANG,
    LC_ALL: process.env.LC_ALL,
    HOME: sandboxHome,
    USERPROFILE: sandboxHome,
    APPDATA: sandboxHome,
    LOCALAPPDATA: sandboxHome,
    TMPDIR: sandboxHome,
    TMP: sandboxHome,
    TEMP: sandboxHome,
    XDG_CACHE_HOME: sandboxHome,
    XDG_CONFIG_HOME: sandboxHome,
    XDG_DATA_HOME: sandboxHome,
    COREPACK_HOME: join(sandboxHome, "corepack"),
    PNPM_HOME: join(sandboxHome, "pnpm"),
    npm_config_registry: PUBLIC_NPM_REGISTRY,
    npm_config_ignore_scripts: "true",
    npm_config_userconfig: join(sandboxHome, ".npmrc"),
  };

  try {
    const runner = await resolveDependencyPnpmRunner(input.workspaceRoot, safeEnv);
    const resolved = await runPnpmProcess(resolveArgs, input.workspaceRoot, safeEnv, runner);
    if (!resolved.ok) return resolved;
    const resolvedLockfile = (await readOptionalText(resolve(input.workspaceRoot, "pnpm-lock.yaml"))) ?? "";
    if (!resolvedLockfile.includes(input.integrity)) {
      return {
        ok: false,
        output: `${resolved.output}\nResolved lockfile integrity did not match the approved npm registry integrity.`,
      };
    }
    const fetched = await runPnpmProcess(
      ["fetch", "--ignore-pnpmfile", `--registry=${PUBLIC_NPM_REGISTRY}`],
      input.workspaceRoot,
      safeEnv,
      runner,
    );
    if (!fetched.ok) return { ok: false, output: `${resolved.output}\n${fetched.output}` };
    const installed = await runPnpmProcess(
      ["install", "--offline", "--frozen-lockfile", "--ignore-scripts", "--ignore-pnpmfile"],
      input.workspaceRoot,
      safeEnv,
      runner,
    );
    return {
      ok: installed.ok,
      output: [resolved.output, fetched.output, installed.output].join("\n\n").slice(-MAX_PROCESS_OUTPUT),
    };
  } finally {
    await rm(sandboxHome, { recursive: true, force: true });
  }
}

export function resolveWorkspacePath(...paths: string[]) {
  return resolve(...paths);
}

export function realWorkspacePath(path: string) {
  return realpathSync(path);
}

/** `absolutePath` relative to `workspaceRoot`, with "/" separators. */
export function workspaceRelativePath(workspaceRoot: string, absolutePath: string) {
  return normalizeRelativePath(relative(workspaceRoot, absolutePath));
}

export function readWorkspaceText(path: string) {
  return readFile(path, "utf8");
}

/** A new file gets `mode` (as the umask allows); an existing file keeps its own. */
export function writeWorkspaceText(path: string, text: string, mode?: number) {
  return writeFile(path, text, mode === undefined ? "utf8" : { encoding: "utf8", mode });
}

export function removeWorkspaceFile(path: string) {
  return rm(path, { force: true });
}

/** Writes an approved file through a temporary file beside it, keeping the mode of the file it replaces. */
export async function writeApprovedFile(absolutePath: string, reviewId: string, content: string) {
  await mkdir(dirname(absolutePath), { recursive: true });
  const temporaryPath = temporaryPathFor(`${absolutePath}.${reviewId}`);
  const existingMode = existsSync(absolutePath) ? (await stat(absolutePath)).mode : 0o644;
  await writeFile(temporaryPath, content, { encoding: "utf8", mode: existingMode });
  await chmod(temporaryPath, existingMode);
  await rename(temporaryPath, absolutePath);
}
