// Professor Mari's workspace paths on this machine: where a path she names really lands (through links, in the data
// folder or in build output), the PATH entry for her command shims and the Windows shell check. These read the disk or
// process.platform, so they live apart from her service, which re-exports them.
import { existsSync, lstatSync, readlinkSync, realpathSync } from "node:fs";
import { delimiter, dirname, join, relative, resolve } from "node:path";
import { getDataDir, getFileStorageDir } from "../config/runtime-config.js";
import { getHostCapabilities } from "./host.js";
import {
  BUILD_OUTPUT_WRITE_REFUSAL,
  DATA_DIR_WRITE_REFUSAL,
  INSTALLED_APP_FILE_REFUSAL,
  isBuildOutputPath,
  isMariDataFolderPath,
  isPackageStorePath,
  isProtectedDataPath,
  PACKAGE_STORE_WRITE_REFUSAL,
  SOURCE_MODE_FILE_REFUSAL,
  workspacePathAccessPolicy,
} from "../services/professor-mari/workspace-change-review.service.js";

function getPathEnvKey(env: NodeJS.ProcessEnv) {
  return Object.keys(env).find((key) => key.toLowerCase() === "path") ?? "PATH";
}

function normalizePathEntry(entry: string) {
  const normalized = resolve(entry);
  return process.platform === "win32" ? normalized.toLowerCase() : normalized;
}

export function prependPathEntry(env: NodeJS.ProcessEnv, entry: string) {
  const pathKey = getPathEnvKey(env);
  const currentPath = env[pathKey] ?? "";
  const entries = currentPath.split(delimiter).filter(Boolean);
  const normalizedEntry = normalizePathEntry(entry);
  const alreadyPresent = entries.some((candidate) => normalizePathEntry(candidate) === normalizedEntry);
  if (!alreadyPresent) env[pathKey] = [entry, ...entries].join(delimiter);
  return env;
}

const WINDOWS_POSIX_COMMAND_PATTERNS: Array<{ label: string; pattern: RegExp }> = [
  { label: "here-documents", pattern: /<<\s*['"]?[A-Za-z_]/ },
  { label: "command substitution", pattern: /\$\(|`[^`]+`/ },
  { label: "POSIX env assignment/export", pattern: /(^|\s)(export\s+\w+=|\w+=\S+\s+\w+)/ },
  { label: "POSIX file utilities", pattern: /(^|[;&|]\s*)(cat|sed|awk|grep|xargs|rm|cp|mv|touch|chmod|chown|ln)\b/ },
];

export function windowsShellCompatibilityIssue(command: string): string | null {
  if (process.platform !== "win32") return null;
  const matches = WINDOWS_POSIX_COMMAND_PATTERNS.filter(({ pattern }) => pattern.test(command)).map(
    ({ label }) => label,
  );
  if (matches.length === 0) return null;
  return [
    `This Professor Mari shell is Windows cmd, not bash, and the command uses ${matches.join(", ")}.`,
    "Use read/grep/find/ls/edit/write for file work. For live app data, write payloads to a temp file and run a simple mari command with --json-file, --css-file, or the relevant file flag.",
  ].join(" ");
}

export function isWithin(parent: string, child: string): boolean {
  const normalizedParent = process.platform === "win32" ? parent.toLowerCase() : parent;
  const normalizedChild = process.platform === "win32" ? child.toLowerCase() : child;
  return (
    normalizedChild === normalizedParent ||
    normalizedChild.startsWith(`${normalizedParent}${process.platform === "win32" ? "\\" : "/"}`)
  );
}

/** The data dir as configured and, when it exists, its real path, for a DATA_DIR reached through a link. */
function dataDirPaths(): string[] {
  const dataDirs = [resolve(getDataDir())];
  if (existsSync(dataDirs[0]!)) dataDirs.push(realpathSync(dataDirs[0]!));
  return dataDirs;
}

/**
 * #11632: in source mode she has two places. Her workspace is the app's copy of the source, and the data folder's
 * folders that she adds files to are beside it. Those keep the names that they have with source mode off, `fonts/a.ttf`,
 * which the source itself does not use. Their absolute paths lead there as well, and so does the data folder's place in
 * a checkout, which the copy does not use. Null for a path of the copy, or of neither.
 */
function dataFolderPathInSourceMode(copy: string, absolute: string): string | null {
  const dataDir = resolve(getDataDir());
  const inCheckout = join(copy, "packages", "server", "data");
  if (isWithin(inCheckout, absolute)) return resolve(dataDir, relative(inCheckout, absolute));
  if (isMariDataFolderPath(copy, absolute)) return resolve(dataDir, relative(copy, absolute));
  return dataDirPaths().some((dir) => isMariDataFolderPath(dir, absolute)) ? absolute : null;
}

/** Which of her two places a path is in, which its rules and the path she is shown start from: elsewhere she has one. */
export function workspacePlaceOf(workspaceRoot: string, absolute: string): string {
  const { engineSource, sourceCheckout } = getHostCapabilities();
  const inData = engineSource && !sourceCheckout && !isWithin(workspaceRoot, absolute);
  return inData ? resolve(getDataDir()) : workspaceRoot;
}

/**
 * #5778: resolves a workspace path AND reports where a mutation would really
 * land. `sensitiveTarget` is non-null when either the requested path or the
 * file the OS would actually write (through any symlink, dangling ones
 * included) is supply-chain sensitive - callers must stage that target for
 * approval instead of writing directly. Build output and installed libraries
 * are refused unless the caller only reads (`readOnly`). Exported for the
 * regression lane.
 */
export function workspaceMutationTargetForPath(
  workspaceRootInput: string,
  inputPath: string,
  options: {
    allowMissing?: boolean;
    forbidStorageMutation?: boolean;
    requireOrdinaryMutationPath?: boolean;
    readOnly?: boolean;
  } = {},
): { absolute: string; sensitiveTarget: string | null } {
  const rawPath = inputPath.trim() || ".";
  let workspaceRoot = resolve(workspaceRootInput);
  let absolute = resolve(workspaceRoot, rawPath);
  const { engineSource, sourceCheckout } = getHostCapabilities();
  const sourceMode = engineSource && !sourceCheckout;
  const inData = sourceMode ? dataFolderPathInSourceMode(workspaceRoot, absolute) : null;
  if (inData) {
    workspaceRoot = resolve(getDataDir());
    absolute = inData;
  }
  // #11270: the installed app has no program files, so its data folder is her workspace, and her file tools reach only
  // the folders she adds files to there, for reads too. The real paths count below, as for every other rule. In source
  // mode the same holds for a path in the data folder.
  const installedApp = !engineSource || inData !== null;
  const fileRefusal = sourceMode ? SOURCE_MODE_FILE_REFUSAL : INSTALLED_APP_FILE_REFUSAL;
  const inMariDataFolder = (path: string) => dataDirPaths().some((dir) => isMariDataFolderPath(dir, path));
  if (installedApp && !inMariDataFolder(absolute)) throw new Error(fileRefusal);
  if (!isWithin(workspaceRoot, absolute)) {
    throw new Error(sourceMode ? fileRefusal : `Path escapes the workspace: ${inputPath}`);
  }
  const canonicalRoot = existsSync(workspaceRoot) ? realpathSync(workspaceRoot) : workspaceRoot;
  let existingAncestor = absolute;
  while (!existsSync(existingAncestor) && existingAncestor !== dirname(existingAncestor)) {
    existingAncestor = dirname(existingAncestor);
  }
  const canonicalAncestor = existsSync(existingAncestor) ? realpathSync(existingAncestor) : existingAncestor;
  if (!isWithin(canonicalRoot, canonicalAncestor)) {
    throw new Error(`Path escapes the workspace through a symbolic link: ${inputPath}`);
  }
  // Classify both the requested path and its canonical target: a symlink that
  // stays inside the workspace can still point at an environment-secret file
  // or Git internals, and reads would follow it.
  const canonicalTarget =
    existingAncestor === absolute ? canonicalAncestor : join(canonicalAncestor, relative(existingAncestor, absolute));
  // #5778: a DANGLING symlink leaf survives the realpath above (existsSync
  // follows links, so the walk skips to the parent), yet writeFile would
  // follow it and create its target. Chase the link chain by hand so the
  // real destination is what gets escape- and policy-checked. Each hop is
  // re-canonicalized through its existing ancestors, so a readlink target
  // routed through a symlinked DIRECTORY is judged by where the kernel would
  // really write, not by its innocent spelling - and if the chain is still
  // unresolved when the hop budget runs out, the path is refused (fail
  // closed) rather than judged by the unresolved link's own name.
  const canonicalizeThroughAncestors = (target: string): string => {
    let ancestor = target;
    while (!existsSync(ancestor) && ancestor !== dirname(ancestor)) {
      ancestor = dirname(ancestor);
    }
    const realAncestor = existsSync(ancestor) ? realpathSync(ancestor) : ancestor;
    return ancestor === target ? realAncestor : join(realAncestor, relative(ancestor, target));
  };
  let effectiveTarget = canonicalTarget;
  let chainResolved = false;
  for (let hop = 0; hop < 8; hop += 1) {
    const stats = lstatSync(effectiveTarget, { throwIfNoEntry: false });
    if (!stats?.isSymbolicLink()) {
      chainResolved = true;
      break;
    }
    const linkTarget = readlinkSync(effectiveTarget);
    effectiveTarget = canonicalizeThroughAncestors(resolve(dirname(effectiveTarget), linkTarget));
  }
  if (!chainResolved) {
    throw new Error(`The symbolic link chain is too deep to resolve safely: ${inputPath}`);
  }
  if (!isWithin(canonicalRoot, effectiveTarget)) {
    throw new Error(`Path escapes the workspace through a symbolic link: ${inputPath}`);
  }
  if (installedApp && (!inMariDataFolder(canonicalTarget) || !inMariDataFolder(effectiveTarget))) {
    throw new Error(fileRefusal);
  }
  const requestedPolicy = workspacePathAccessPolicy(workspaceRoot, absolute);
  const canonicalPolicy = workspacePathAccessPolicy(canonicalRoot, canonicalTarget);
  const effectivePolicy = workspacePathAccessPolicy(canonicalRoot, effectiveTarget);
  if (requestedPolicy === "forbidden" || canonicalPolicy === "forbidden" || effectivePolicy === "forbidden") {
    throw new Error("Professor Mari cannot access secret files (.env files and the encryption key) or Git internals.");
  }
  // #6984: refused unless the caller only reads, so a new write path cannot forget it. The real paths count:
  // a link elsewhere in the workspace, or node_modules/@marinara-engine/<pkg>, can lead into a dist folder.
  if (
    !options.readOnly &&
    (isBuildOutputPath(workspaceRoot, absolute) ||
      isBuildOutputPath(canonicalRoot, canonicalTarget) ||
      isBuildOutputPath(canonicalRoot, effectiveTarget))
  ) {
    throw new Error(BUILD_OUTPUT_WRITE_REFUSAL);
  }
  // The data dir is refused the same way, outside the folders she adds files to: the server runs the Agent packages,
  // runtimes and command shims kept there. Its real path counts too, for a DATA_DIR reached through a link.
  if (!options.readOnly) {
    const dataDirs = dataDirPaths();
    if (
      [absolute, canonicalTarget, effectiveTarget].some((path) =>
        dataDirs.some((dir) => isProtectedDataPath(dir, path)),
      )
    ) {
      throw new Error(DATA_DIR_WRITE_REFUSAL);
    }
    // Installed libraries too, by the same three paths: a link elsewhere can lead into them, and one of theirs out of
    // them. A package.json there is refused here as well, before it can wait for approval.
    if (
      isPackageStorePath(workspaceRoot, absolute) ||
      isPackageStorePath(canonicalRoot, canonicalTarget) ||
      isPackageStorePath(canonicalRoot, effectiveTarget)
    ) {
      throw new Error(PACKAGE_STORE_WRITE_REFUSAL);
    }
  }
  if (
    options.requireOrdinaryMutationPath &&
    (requestedPolicy !== "normal" || canonicalPolicy !== "normal" || effectivePolicy !== "normal")
  ) {
    throw new Error("This path requires a dedicated reviewed tool and cannot be changed directly.");
  }
  if (options.forbidStorageMutation) {
    const storageRoot = resolve(getFileStorageDir());
    if (
      isWithin(storageRoot, absolute) ||
      isWithin(storageRoot, canonicalTarget) ||
      isWithin(storageRoot, effectiveTarget)
    ) {
      throw new Error("DATA_DIR/storage is managed by Marinara. Use mari db for table edits instead of file writes.");
    }
  }
  if (!options.allowMissing && !existsSync(absolute))
    throw new Error(
      `Path not found: ${inputPath}. Paths resolve inside the workspace root; use ls or find to locate the file.`,
    );
  const sensitiveTarget =
    requestedPolicy === "sensitive"
      ? absolute
      : canonicalPolicy === "sensitive" || effectivePolicy === "sensitive"
        ? effectiveTarget
        : null;
  return { absolute, sensitiveTarget };
}
