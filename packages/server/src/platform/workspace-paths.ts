// Professor Mari's workspace paths on this machine: where a path she names really lands (through links, in the data
// folder or in build output), mari arguments that name files, the PATH entry for her command shims and the Windows
// shell check. These read the disk or process.platform, so they live apart from her service, which re-exports them.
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
  isProtectedDataPath,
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

const DIRECT_MARI_PATH_FLAGS = new Set([
  "--json-file",
  "--file",
  "--css-file",
  "--image",
  "--image-file",
  "--avatar-file",
  "--path",
]);

function shellLikeSplit(command: string): string[] | null {
  const tokens: string[] = [];
  let current = "";
  let quote: "'" | '"' | null = null;
  let escaped = false;
  for (const char of command) {
    if (escaped) {
      current += char;
      escaped = false;
      continue;
    }
    if (char === "\\" && quote !== "'") {
      escaped = true;
      continue;
    }
    if (quote) {
      if (char === quote) quote = null;
      else current += char;
      continue;
    }
    if (char === "'" || char === '"') {
      quote = char;
      continue;
    }
    if (/\s/.test(char)) {
      if (current) {
        tokens.push(current);
        current = "";
      }
      continue;
    }
    current += char;
  }
  if (quote || escaped) return null;
  if (current) tokens.push(current);
  return tokens;
}

function commandHasShellOperators(command: string): boolean {
  return /(^|\s)(?:&&|\|\||[|;<>])/.test(command);
}

function normalizeMariPathFlagArgs(argv: string[], cwd: string): string[] {
  const out: string[] = [];
  for (let index = 0; index < argv.length; index += 1) {
    const token = argv[index]!;
    out.push(token);
    const equalsIndex = token.indexOf("=");
    const inlineFlag = equalsIndex > 0 ? token.slice(0, equalsIndex) : null;
    const inlineValue = equalsIndex > 0 ? token.slice(equalsIndex + 1) : null;
    if (inlineFlag && inlineValue !== null && DIRECT_MARI_PATH_FLAGS.has(inlineFlag)) {
      const candidates = [inlineValue];
      let consumed = 0;
      for (let cursor = index + 1; cursor < argv.length && !argv[cursor]!.startsWith("--"); cursor += 1) {
        candidates.push(argv[cursor]!);
        const joined = candidates.join(" ");
        if (existsSync(resolve(cwd, joined))) consumed = cursor - index;
      }
      if (consumed > 0) {
        out[out.length - 1] = `${inlineFlag}=${candidates.slice(0, consumed + 1).join(" ")}`;
        index += consumed;
      }
      continue;
    }
    if (!DIRECT_MARI_PATH_FLAGS.has(token) || index + 1 >= argv.length) continue;
    const candidates: string[] = [];
    let consumed = 0;
    for (let cursor = index + 1; cursor < argv.length && !argv[cursor]!.startsWith("--"); cursor += 1) {
      candidates.push(argv[cursor]!);
      const joined = candidates.join(" ");
      if (existsSync(resolve(cwd, joined))) consumed = cursor - index;
    }
    if (consumed > 0) {
      out.push(candidates.slice(0, consumed).join(" "));
      index += consumed;
    }
  }
  return out;
}

export function parseDirectMariArgv(command: string, cwd: string): string[] | null {
  const trimmed = command.trim();
  if (!/^mari(?:\s|$)/.test(trimmed) || commandHasShellOperators(trimmed)) return null;
  const tokens = shellLikeSplit(trimmed);
  if (!tokens || tokens[0] !== "mari") return null;
  return normalizeMariPathFlagArgs(tokens.slice(1), cwd);
}

/** The data dir as configured and, when it exists, its real path, for a DATA_DIR reached through a link. */
function dataDirPaths(): string[] {
  const dataDirs = [resolve(getDataDir())];
  if (existsSync(dataDirs[0]!)) dataDirs.push(realpathSync(dataDirs[0]!));
  return dataDirs;
}

/**
 * #5778: resolves a workspace path AND reports where a mutation would really
 * land. `sensitiveTarget` is non-null when either the requested path or the
 * file the OS would actually write (through any symlink, dangling ones
 * included) is supply-chain sensitive - callers must stage that target for
 * approval instead of writing directly. Build output is refused unless the
 * caller only reads (`readOnly`). Exported for the regression lane.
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
  const workspaceRoot = resolve(workspaceRootInput);
  const absolute = resolve(workspaceRoot, rawPath);
  // #11270: the installed app has no program files, so its data folder is her workspace, and her file tools reach only
  // the folders she adds files to there, for reads too. The real paths count below, as for every other rule.
  const installedApp = !getHostCapabilities().sourceCheckout;
  const inMariDataFolder = (path: string) => dataDirPaths().some((dir) => isMariDataFolderPath(dir, path));
  if (installedApp && !inMariDataFolder(absolute)) throw new Error(INSTALLED_APP_FILE_REFUSAL);
  if (!isWithin(workspaceRoot, absolute)) {
    throw new Error(`Path escapes the workspace: ${inputPath}`);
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
    throw new Error(INSTALLED_APP_FILE_REFUSAL);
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
