// Professor Mari's change review without the files or processes: which file names are secret or sensitive, the data
// folders she may add files to, the shell-command checks for writes to sensitive paths and build output, package names
// and versions, the diff a review card shows, and what of a pending review the client sees. Nothing here reads a path
// from the disk; platform/workspace-change-files.ts does that, and workspace-change-review.service.ts re-exports these.
import type { MariDependencyInstallApproval, MariSensitiveFileApproval } from "@marinara-engine/shared";
import { escapeRegExp, utf8ByteLength } from "@marinara-engine/shared";

const MAX_REVIEW_DIFF_BYTES = 64_000;

export const PACKAGE_CONTROL_FILES = new Set([
  "package.json",
  "package-lock.json",
  "npm-shrinkwrap.json",
  "pnpm-lock.yaml",
  "pnpm-workspace.yaml",
  ".npmrc",
  ".pnpmfile.cjs",
  // pnpm 12 loads a project's .pnpmfile.mjs on its own, on install, add, fetch and run.
  ".pnpmfile.mjs",
  ".yarnrc",
  ".yarnrc.yml",
  "yarn.lock",
  "bun.lock",
  "bun.lockb",
  "deno.json",
  "deno.jsonc",
  "requirements.txt",
  "pyproject.toml",
  "poetry.lock",
  "uv.lock",
  "pipfile",
  "pipfile.lock",
  "gemfile",
  "gemfile.lock",
  "cargo.toml",
  "cargo.lock",
  "go.mod",
  "go.sum",
  "composer.json",
  "composer.lock",
]);

export const ROOT_LAUNCHER_FILES = new Set([
  "start.sh",
  "start.bat",
  "start-local.bat",
  "start-termux.sh",
  "marinaralauncher.exe",
  "dockerfile",
  "docker-compose.yml",
  "docker-compose.yaml",
  "compose.yml",
  "compose.yaml",
]);

/** The folders pnpm and npm install libraries into. Her shell and her file tools both keep them read-only. */
export const PACKAGE_STORE_DIR_NAMES = new Set(["node_modules", ".pnpm", ".pnpm-store"]);

export type FileReviewRecord = MariSensitiveFileApproval & {
  absolutePath: string;
  realTarget: string;
  beforeContent: string | null;
  afterContent: string;
  processing: boolean;
  timer: ReturnType<typeof setTimeout>;
};

export type DependencyReviewRecord = MariDependencyInstallApproval & {
  manifestHash: string;
  lockfileHash: string | null;
  processing: boolean;
  timer: ReturnType<typeof setTimeout>;
};

export type SecurityReviewRecord = FileReviewRecord | DependencyReviewRecord;

// Takes a name already folded by fileSystemName. The auto-generated encryption key (utils/crypto.ts) sits in
// DATA_DIR, inside the workspace by default, and unlocks every saved API key, so it is a secret like .env.
export function isServerSecretName(normalized: string) {
  if (normalized === ".env.example" || normalized === ".env.sample" || normalized === ".env.template") {
    return false;
  }
  return (
    normalized === ".env" ||
    normalized.startsWith(".env.") ||
    normalized === ".encryption-key" ||
    // Remote login, signed-in browsers and the app-made admin secret (config/login-credential.ts): changing one
    // would let someone sign in from another device. The Claude CLI keeps its sign-in in .credentials.json.
    normalized === ".remote-login.json" ||
    normalized === ".remote-sessions.json" ||
    normalized === ".admin-secret.json" ||
    normalized === ".credentials.json"
  );
}

/**
 * The data dir folders Professor Mari may add files to with her shell and file tools. Nothing else in the data dir
 * is hers to write: saved data and app media change only through mari db, mari images and the app, and it also holds
 * the installed Agent packages, runtimes, command shims and sign-in files the server runs or trusts. So a folder the
 * app adds there later stays protected without being listed.
 */
export const MARI_WRITABLE_DATA_FOLDERS = [
  "agents/images",
  "avatar-models",
  "connections/images",
  "custom-emojis",
  "custom-stickers",
  "fonts",
  "notification-sounds",
  "prompts/images",
];

/** What Professor Mari is told when a write would land in the data dir outside those folders. */
export const DATA_DIR_WRITE_REFUSAL = `The data folder is managed by Marinara. Files can be added only inside its ${MARI_WRITABLE_DATA_FOLDERS.join(", ")} folders. Use mari db for saved data and mari images for app images.`;

/**
 * #11270: what Professor Mari is told in the installed app, which has no program files, when a file tool names a path
 * outside those folders. Her workspace there is the data folder.
 */
export const INSTALLED_APP_FILE_REFUSAL = `The installed app has no program files to read or change, so your file tools reach only the data folder's ${MARI_WRITABLE_DATA_FOLDERS.join(", ")} folders: use app_data for saved data and docs_search or docs_read for the guides.`;

/** #11270: what she is told there when she runs a raw shell command or mari code, or asks for a library. */
export const INSTALLED_APP_COMMAND_REFUSAL =
  "The installed app has no program files to change, so raw shell commands, mari code and dependency are off: use app_data (Personal Extension drafts included) or a mari command sent alone instead.";

/** #11270: what a mari db transform is told there, where she has nowhere to keep its script. */
export const INSTALLED_APP_TRANSFORM_REFUSAL =
  "The installed app has no program files to change, so mari db transform is off: use mari db patch or app_data instead.";

/** #11632: in source mode, for a path outside both of her places there: the copy, and those folders of the data folder. */
export const SOURCE_MODE_FILE_REFUSAL = `In source mode your file tools reach the app's copy of the source and the data folder's ${MARI_WRITABLE_DATA_FOLDERS.join(", ")} folders, and nothing else: use app_data for saved data.`;

/** #11632: the copy's libraries are the ones that the app checked. */
export const SOURCE_MODE_DEPENDENCY_REFUSAL =
  "The dependency tool is off in source mode, so a change can't add a library: use what the Engine has already.";

/** #11632: `mari code check` runs pnpm and Git, and the copy has neither for her. */
export const SOURCE_MODE_CHECK_REFUSAL =
  "mari code check is off in source mode: the app's copy of the source has no Git history, and pnpm is not there for your commands. `mari source rebuild` builds every package and tells you what failed, but it does not check types, so read your change again first.";

/** #11632: what `mari code status` and `mari code diff` say in place of what Git would. */
export const SOURCE_MODE_NO_GIT =
  "The app's copy of the source has no Git history, so there is no branch, no list of changed files and no diff. Read the files you changed instead.";

/** #6984: what Professor Mari is told, to pass on, when a change would land in build output. */
export const BUILD_OUTPUT_WRITE_REFUSAL =
  "Build files are generated and must not be edited; change the source and rebuild instead.";

/** What Professor Mari is told when a change would land in an installed library. */
export const PACKAGE_STORE_WRITE_REFUSAL =
  "Installed libraries (node_modules, .pnpm, .pnpm-store) must not be changed by hand; use the dependency tool where it is on, and edit Marinara's own packages under packages/ instead.";

// Windows ignores trailing dots and spaces in a name and reads "name:stream" as the name itself, so
// "dist." and "dist::$INDEX_ALLOCATION" open dist there. Volumes that ignore case match more than toLowerCase
// does: APFS opens dist for "diſt" (long s) and "diﬆ" (ligature), which upper- then lower-casing folds, and HFS+
// skips zero-width and direction marks, all default-ignorable. Folding them everywhere costs nothing.
export const fileSystemName = (segment = "") =>
  segment
    .replace(/\p{Default_Ignorable_Code_Point}/gu, "")
    .toUpperCase()
    .toLowerCase()
    .replace(/:.*$/su, "")
    .replace(/[. ]+$/u, "");

export { escapeRegExp };
const PACKAGE_CONTROL_NAME_PATTERN = [...PACKAGE_CONTROL_FILES].map(escapeRegExp).join("|");
const ROOT_LAUNCHER_NAME_PATTERN = [...ROOT_LAUNCHER_FILES].map(escapeRegExp).join("|");
// Mirrors workspacePathAccessPolicy's scoping: package-control names are
// sensitive at ANY depth (they may take a path prefix), while launcher names
// and the workflow/installer/scripts/patches/win/gradle paths are sensitive only at the workspace
// root (no path prefix beyond an optional "./"). The left lookbehinds start a
// match only where a path starts, so ordinary names that merely END with a
// sensitive name (mypackage.json, new-start.sh) and a nested docs/start.sh
// never match, and a long path is read once rather than again after every "/".
const SENSITIVE_ROOT_SCOPED_PATTERN =
  `(?:${ROOT_LAUNCHER_NAME_PATTERN})(?![\\w.-])` +
  `|\\.github/workflows/|win/|scripts/|patches/|android/gradle/wrapper/` +
  `|android/(?:app/)?build\\.gradle(?![\\w.-])|android/settings\\.gradle(?![\\w.-])`;
const SENSITIVE_PATH_TARGET_PATTERN =
  `(?<![\\w./~-])(?:[\\w./~-]*/)?(?:${PACKAGE_CONTROL_NAME_PATTERN})(?![\\w.-])` +
  `|(?<![\\w./-])(?:\\./)?(?:${SENSITIVE_ROOT_SCOPED_PATTERN})`;

/**
 * #6984: whether a shell command writes a target. Each writer is a list of steps checked inside one simple command
 * (the text between ; & | and line breaks): every step must match after the previous one, and only its first match
 * is taken. A later match could only find what the first one does, so each step is one linear pass. A single regex
 * retried from every command word costs quadratic time or worse, minutes for a long one-line command, and these
 * checks run on the server's event loop.
 */
function commandWritesTarget(command: string, writers: RegExp[][]): boolean {
  return command
    .replace(/\\/gu, "/")
    .toLowerCase()
    .split(/[;&|\n]/u)
    .some((simpleCommand) =>
      writers.some((steps) => {
        let from = 0;
        for (const step of steps) {
          step.lastIndex = from;
          const match = step.exec(simpleCommand);
          if (!match) return false;
          from = match.index + match[0].length;
        }
        return true;
      }),
    );
}
const writer = (...steps: string[]) => steps.map((step) => new RegExp(step, "gu"));
const commandWord = (names: string) => String.raw`(?:^|\s)(?:${names})\b`;

const SENSITIVE_PATH_TARGET = `(?:${SENSITIVE_PATH_TARGET_PATTERN})`;
const SENSITIVE_PATH_WRITERS = [
  // cp/mv/rm/touch/truncate/tee with a sensitive path in the same segment
  writer(commandWord("cp|mv|rm|touch|truncate|tee"), SENSITIVE_PATH_TARGET),
  // in-place sed/perl on a sensitive path
  writer(commandWord("sed|perl"), String.raw`\s-i\b`, SENSITIVE_PATH_TARGET),
  // shell redirection into a sensitive path - quoted targets included, since
  // LLM-written redirects quote paths more often than not
  writer(String.raw`>>?\s*["']?${SENSITIVE_PATH_TARGET}`),
  // interpreter one-liners writing a sensitive path (node -e writeFileSync,
  // python open(...,'w')) and dd's of= target
  writer(commandWord("node|python(?:3)?"), String.raw`writefile|appendfile|\bopen\(`, SENSITIVE_PATH_TARGET),
  writer(commandWord("dd"), `of=["']?${SENSITIVE_PATH_TARGET}`),
  // git checkout/restore of a sensitive file rewrites it in place
  writer(String.raw`\bgit\s+(?:checkout|restore)\b`, SENSITIVE_PATH_TARGET),
];

/**
 * #5777: the shell sandbox denies writes to EXISTING supply-chain-sensitive
 * paths, but the denial is silent - an error-tolerant compound command
 * (`x; echo done`) exits 0 and the verification guard would count a write
 * that never happened. For sensitive files that do not exist yet (a new
 * package.json in a fresh directory) the sandbox has no deny rule at all, so
 * this check is the primary guard there, not just a nicety. It is still a
 * best-effort heuristic (like bashLooksMutating): it catches the common
 * shapes so the failure is loud and redirects to the write/edit staging flow.
 */
export function bashCommandTargetsSensitivePath(command: string): boolean {
  return commandWritesTarget(command, SENSITIVE_PATH_WRITERS);
}

// #6984: a path into build output (see isBuildOutputPath) inside a shell command, after any prefix. Like the
// sensitive paths above, it starts only where a word starts, so a long path is read once.
const BUILD_OUTPUT_TARGET = String.raw`(?<![^\s"'\x60=(<>;&|])(?:[^\s"'<>;&|]*/)?packages/[^/\s"'<>;&|]+/dist(?:-[^/\s"'<>;&|]*)?(?![^/\s"'<>;&|])`;
const BUILD_OUTPUT_WRITERS = [
  // Commands that change every path they name; a move empties its source too.
  writer(commandWord("mv|rm|rmdir|mkdir|touch|truncate|tee"), BUILD_OUTPUT_TARGET),
  // Copies and links write only their last path, so copying a build file out stays a read.
  writer(
    commandWord("cp|ln|install|rsync"),
    String.raw`\s["']?${BUILD_OUTPUT_TARGET}[^\s"';&|]*["']?\s*(?:\d*>[^;&|\n]*)?$`,
  ),
  writer(commandWord("sed|perl"), String.raw`\s-(?:[a-z]*i|-in-place)`, BUILD_OUTPUT_TARGET),
  writer(String.raw`>>?\s*["']?${BUILD_OUTPUT_TARGET}`),
  writer(
    commandWord("node|python(?:3)?"),
    String.raw`writefile|appendfile|rmsync|unlink|rename|mkdir|copyfile|cpsync|\bopen\(`,
    BUILD_OUTPUT_TARGET,
  ),
  writer(commandWord("dd"), String.raw`of=["']?${BUILD_OUTPUT_TARGET}`),
];

/**
 * #6984: the shell sandbox keeps build output read-only, but a refused write inside an error-tolerant compound
 * (`x; echo done`) still exits 0 and would read as done. Refusing the common write shapes before running makes
 * the refusal loud. Best effort, like bashCommandTargetsSensitivePath: the sandbox rule is what enforces it.
 */
export function bashCommandWritesBuildOutput(command: string): boolean {
  return commandWritesTarget(command, BUILD_OUTPUT_WRITERS);
}

export function isPackageManagerMutationCommand(command: string) {
  const normalized = command.toLowerCase();
  const patterns = [
    /\b(?:npm|pnpm|yarn|bun)\b[^\n;&|]{0,160}\b(?:add|install|i|update|up|upgrade|remove|rm|uninstall|link|import|rebuild|dedupe|dlx|create)\b/u,
    /\b(?:npx|pnpx)\b/u,
    /\b(?:python(?:3)?\s+-m\s+)?pip(?:3)?\b[^\n;&|]{0,120}\binstall\b/u,
    /\buv\s+(?:add|remove|sync|pip\s+install)\b/u,
    /\bpoetry\s+(?:add|remove|install|update)\b/u,
    /\b(?:bundle|bundler)\s+(?:add|install|update)\b/u,
    /\bgem\s+install\b/u,
    /\bcargo\s+(?:add|install|update)\b/u,
    /\bgo\s+(?:get|install|mod\s+(?:download|tidy))\b/u,
    /\bcomposer\s+(?:require|install|update)\b/u,
    /\bdotnet\s+(?:add\s+\S+\s+package|restore|tool\s+install)\b/u,
  ];
  return patterns.some((pattern) => pattern.test(normalized));
}

/** The only registry an approved dependency install resolves and fetches from. */
export const PUBLIC_NPM_REGISTRY = "https://registry.npmjs.org/";

export function packageNameIsValid(name: string) {
  return /^(?:@[a-z0-9][a-z0-9._-]*\/)?[a-z0-9][a-z0-9._-]*$/u.test(name);
}

export function exactVersionIsValid(version: string) {
  return /^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?(?:\+[0-9A-Za-z.-]+)?$/u.test(version);
}

export function filePreview(before: string | null, after: string) {
  if (before === after) throw new Error("The sensitive file proposal does not change the file.");
  if (before === null) {
    const preview = after
      .split(/\r?\n/u)
      .map((line) => `+ ${line}`)
      .join("\n");
    if (utf8ByteLength(preview) > MAX_REVIEW_DIFF_BYTES) {
      throw new Error("The proposed new sensitive file is too large for a complete in-chat review.");
    }
    return { preview, previewTruncated: false };
  }

  const beforeLines = before.split(/\r?\n/u);
  const afterLines = after.split(/\r?\n/u);
  let prefix = 0;
  while (prefix < beforeLines.length && prefix < afterLines.length && beforeLines[prefix] === afterLines[prefix]) {
    prefix += 1;
  }
  let beforeSuffix = beforeLines.length - 1;
  let afterSuffix = afterLines.length - 1;
  while (beforeSuffix >= prefix && afterSuffix >= prefix && beforeLines[beforeSuffix] === afterLines[afterSuffix]) {
    beforeSuffix -= 1;
    afterSuffix -= 1;
  }

  const contextStart = Math.max(0, prefix - 3);
  const contextEnd = Math.min(beforeLines.length, beforeSuffix + 4);
  const leadingContext = beforeLines.slice(contextStart, prefix).map((line) => `  ${line}`);
  const removed = beforeLines.slice(prefix, beforeSuffix + 1).map((line) => `- ${line}`);
  const added = afterLines.slice(prefix, afterSuffix + 1).map((line) => `+ ${line}`);
  const trailingContext = beforeLines.slice(beforeSuffix + 1, contextEnd).map((line) => `  ${line}`);
  const preview = [
    `@@ lines ${prefix + 1}-${Math.max(prefix + 1, beforeSuffix + 1)} @@`,
    ...leadingContext,
    ...removed,
    ...added,
    ...trailingContext,
  ].join("\n");
  if (utf8ByteLength(preview) > MAX_REVIEW_DIFF_BYTES) {
    throw new Error(
      "The sensitive file diff is too large for a complete in-chat review. Split it into smaller edits or use the dependency tool.",
    );
  }
  return { preview, previewTruncated: false };
}

export function publicApproval(
  record: SecurityReviewRecord,
): MariSensitiveFileApproval | MariDependencyInstallApproval {
  if (record.kind === "sensitive_file") {
    const {
      absolutePath: _absolutePath,
      realTarget: _realTarget,
      beforeContent: _beforeContent,
      afterContent: _afterContent,
      processing: _processing,
      timer: _timer,
      ...approval
    } = record;
    return approval;
  }
  const {
    manifestHash: _manifestHash,
    lockfileHash: _lockfileHash,
    processing: _processing,
    timer: _timer,
    ...approval
  } = record;
  return approval;
}
