#!/usr/bin/env node
// Lists what keeps the server's core from running inside a phone app's web view, with no Node (#11270, phase 2).
// It bundles the core for the browser with esbuild, starting from the route table and the start-up work that app.ts and
// index.ts do apart from Fastify and listening, through the phone build's switch (scripts/web-core-switch.mjs) in probe
// mode: an import into packages/server/src/platform/ follows the module's web version in platform-web/ when there is
// one, or the module itself when platform-web/runs-unchanged.txt lists it, and is recorded otherwise; a Node built-in
// goes to its stand-in, and the packages a phone never loads to a stub.
// It reports the platform modules the core reaches, which have a web version or run unchanged and what a phone needs of
// each, Node
// built-ins without a stand-in and Node globals the switch does not supply, every npm package and whether it runs in a
// browser, code the page cannot load as is, and the bundle's size.
// It reports and never fails a build: node scripts/probe-web-core.mjs [--json] [--out <file.json>]
// ponytail: the groups in PLATFORM_NEEDS and the capabilities in OFF_ON_PHONE are judged by hand from the code on
// 2026-12-21, and a module or folder the tables do not name is reported as unclassified. Node globals are found in
// the syntax tree by name, so a local variable that shadows one in the same file hides it. Upgrade path: a gate that
// fails when a count in the report grows (see the pull request that added this script).
import { existsSync, readFileSync, readdirSync, realpathSync, writeFileSync } from "node:fs";
import { builtinModules } from "node:module";
import { dirname, isAbsolute, join, posix, relative, resolve, sep } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { gzipSync } from "node:zlib";
import ts from "typescript";
import { bundleWithSwitch } from "./web-core-switch.mjs";

const repositoryRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const SERVER = "packages/server/src/";
const PLATFORM = `${SERVER}platform/`;
const PLATFORM_WEB = `${SERVER}platform-web/`;
const SHARED = "packages/shared/src/";
const SHARED_ENTRY = `${SHARED}index.ts`;
const ROUTE_TABLE = `${SERVER}routes/index.ts`;
const START_FILES = [`${SERVER}app.ts`, `${SERVER}index.ts`];
const CODE_FILE = /\.[cm]?[jt]sx?$/u;
const SOURCE_EXTENSIONS = [".ts", ".tsx", ".mts", ".js", ".mjs", ".cjs"];
const NODE_GLOBALS = ["process", "Buffer", "__dirname", "__filename", "setImmediate", "global", "require"];
// Methods of Node's timer handles. In a page a timer is a number, so such a call throws unless the switch supplies
// setTimeout and setInterval with Node's handles.
const TIMER_HANDLE_METHODS = new Set(["unref", "ref", "hasRef", "refresh"]);
const BUILTINS = new Set(builtinModules.flatMap((name) => [name, `node:${name}`]));
const isBuiltin = (specifier) => specifier.startsWith("node:") || BUILTINS.has(specifier);
const toPosix = (path) => path.split(sep).join("/");
const compare = (a, b) => (a < b ? -1 : a > b ? 1 : 0);
const sorted = (values) => [...values].sort(compare);
// The bundle's own entry, a module that re-exports every entry point.
const STDIN = "<web-core-entry>";
// Node built-ins that load or run code: a page has no child processes, worker threads, vm contexts or require.
const CODE_LOADING_BUILTINS = new Set(["child_process", "worker_threads", "vm", "module"]);
const bareBuiltin = (specifier) => specifier.replace(/^node:/u, "").split("/")[0];
// What a package's text mentions that a browser lacks, counted to point at what needs a closer look.
const PACKAGE_HINTS = [
  ["Buffer", /\bBuffer\./gu],
  ["process", /\bprocess\.(?!env\.NODE_ENV)/gu],
  ["__dirname", /\b__dirname\b/gu],
  ["setImmediate", /\bsetImmediate\(/gu],
  ["new Function", /\bnew Function\(/gu],
  ["eval(", /(?<![.\w])eval\(/gu],
];

/**
 * Imports of app.ts and index.ts that an on-device host does not run: Fastify, the HTTP server's own plumbing and the
 * Node process around it. Every other import of those two files is start-up or background work, and a probe entry.
 * Paths are relative to packages/server/src/.
 */
export const LEFT_TO_HOST = [
  {
    modules: ["app.ts"],
    reason: "index.ts builds the Fastify app with it. Its imports are read as start-up work instead.",
  },
  {
    modules: ["fastify", "@fastify/cors", "@fastify/multipart", "@fastify/static"],
    reason:
      "Fastify and its HTTP plugins. The host router (#11270) calls the route modules from a web Request instead.",
  },
  {
    modules: ["lib/fastify-inject-gate.ts", "lib/request-logging.ts"],
    reason: "Fastify plumbing: it holds inject() until the routes are registered and logs each HTTP request.",
  },
  {
    modules: [
      "config/cors-config.ts",
      "middleware/android-local-auth.ts",
      "middleware/basic-auth.ts",
      "middleware/csrf-protection.ts",
      "middleware/host-validation.ts",
      "middleware/ip-allowlist.ts",
      "middleware/rate-limit.ts",
      "middleware/security-headers.ts",
    ],
    reason:
      "Checks on requests that arrive over the network. The page calls the core directly and nothing else can reach " +
      "it. The login and Android sign-in routes are still reached through the route table.",
  },
  {
    modules: ["platform/client-static-config.ts", "platform/compress-json.ts", "platform/storage-blocked-server.ts"],
    reason:
      "Serving over HTTP: the client build, compressed JSON replies and the page that explains blocked storage. The " +
      "app ships the client and shows its own screens.",
  },
  {
    modules: ["platform/shutdown-signals.ts", "platform/shutdown-deadline.ts"],
    reason:
      "Process signals and a forced exit. A phone app has a lifecycle instead: the host flushes storage when it is " +
      "paused.",
  },
  {
    modules: ["platform/compromised-certificate-authorities.ts"],
    reason: "Edits Node's TLS trust store. The phone's own network stack checks certificates.",
  },
  {
    modules: ["node:*"],
    reason: "app.ts and index.ts find the client build and the install folder on disk. That stays in the Node host.",
  },
];

/**
 * What a phone needs of each platform module: a web version that does the same job ("web"), an off switch because the
 * capability does not exist on a phone ("off": its web version only says so), or nothing ("none": only the Node host
 * runs it, or a pass-through does). Paths are relative to packages/server/src/platform/; a folder ends in "/". `unsure`
 * marks a call the planner should check. A reached module that no group names is reported as unclassified.
 */
export const PLATFORM_NEEDS = [
  {
    group: "Tables and data files",
    need: "web",
    modules: [
      "atomic-write.ts",
      "background-library-organization-file.ts",
      "clear-data-files.ts",
      "data-layout.ts",
      "durable-file.ts",
      "file-table-disk.ts",
      "files.ts",
      "folder-file-store.ts",
      "gzip-text-file.ts",
      "message-index-cache.ts",
      "package-documentation-cache.ts",
      "parameter-refusals-file.ts",
      "shard-file-names.ts",
      "toapis-task-receipts.ts",
      "writer-boot-id-cache.ts",
      "writer-lease.ts",
    ],
    reason:
      "The table store and the plain files in the data folder. A phone keeps them in the app's own storage behind the " +
      "same calls. The writer lease keeps a second server process off the data folder; a phone app has one process, so " +
      "its version can always grant the lease.",
  },
  {
    group: "Media and card files",
    need: "web",
    modules: [
      "capability-gallery-reference-image.ts",
      "card-folder-moves.ts",
      "card-media-files.ts",
      "game-asset-folder.ts",
      "game-assets-bundle-hash.ts",
      "game-illustration-files.ts",
      "game-scene-video-files.ts",
      "generated-image-staging.ts",
      "lorebook-image-files.ts",
      "mari-image-files.ts",
      "media-files.ts",
      "media-store.ts",
      "seed-backgrounds.ts",
      "seed-game-assets.ts",
    ],
    reason:
      "Pictures, videos, sounds and the folders that hold them, on the same device storage as the tables. The seeds " +
      "copy files that the app ships in its own assets.",
  },
  {
    group: "Image previews",
    need: "web",
    modules: ["image-preview.ts"],
    reason:
      "The small copies that galleries ask for. sharp makes them on a computer; on a phone the web view's own decoder " +
      "and canvas do, in the core's worker.",
  },
  {
    group: "Backups and imports",
    need: "web",
    modules: ["backup/", "import-files.ts", "profile-import-staging.ts", "zip-stream.ts"],
    reason:
      "Profile export and import, full backups and the importers' file writes. The tracking issue pairs backup export " +
      "and import with device storage. A SillyTavern folder import reads a folder on a computer, which a phone does not " +
      "have.",
    unsure: true,
  },
  {
    group: "Package files",
    need: "web",
    modules: ["capability-package-folders.ts", "package-file-store.ts"],
    reason:
      "Installed packages' verified files and each package's own data. Running a package's server code is a separate " +
      "group below; packages on phones are phase 4 of the tracking issue.",
    unsure: true,
  },
  {
    group: "Configuration and host facts",
    need: "web",
    modules: ["env.ts", "host-machine.ts", "host-path.ts", "host.ts"],
    reason:
      "Settings from .env, what the host can do, facts about the machine and path rules. A phone has no .env: its " +
      "version supplies settings from the app's storage, answers host.ts with local models off and spells paths with /.",
  },
  {
    group: "Crypto",
    need: "web",
    modules: ["encryption-key-file.ts", "key-file-permissions.ts", "safe-compare.ts"],
    reason:
      "The key that encrypts saved secrets, and a constant-time compare. Web Crypto covers the cryptography. Where the " +
      "key lives on a phone (a file in app storage, or the system keychain) is a decision.",
    unsure: true,
  },
  {
    group: "Network",
    need: "web",
    modules: ["http-client.ts", "notices-host-lookup.ts"],
    reason:
      "Provider and web requests through undici, with DNS lookups behind the private-address checks. A phone sends " +
      "them through the app's native HTTP (platform-web/host-http.ts), on the same address rules " +
      "(utils/outbound-http.ts): the app resolves names and connects to the checked address.",
  },
  {
    group: "Runtime helpers",
    need: "web",
    modules: ["abort-listener.ts", "async-context.ts", "deep-equal.ts", "regex-vm.ts", "zlib.ts"],
    reason:
      "Small Node helpers: AsyncLocalStorage, addAbortListener, isDeepStrictEqual, zlib and a regex run under a vm " +
      "timeout. Most have a short web version; the standalone Otome Hearth app has one for AsyncLocalStorage. A page " +
      "cannot stop a running regex on time without a worker, so regex-vm needs a decision.",
    unsure: true,
  },
  {
    group: "Custom tool scripts",
    need: "web",
    modules: ["custom-tool-script.ts", "custom-tool-script.worker.ts"],
    reason:
      "A custom tool's script runs in a worker thread with memory limits. A web worker can run it, without the memory " +
      "limit; it could also stay off on phones.",
    unsure: true,
  },
  {
    group: "Docs and Professor Mari's files",
    need: "web",
    modules: ["docs-files.ts", "mari-documentation-files.ts", "mari-pending-files.ts", "mari-skill-files.ts"],
    reason:
      "The guides, downloaded language packs, Professor Mari's skills and her message queue. The app ships the English " +
      "guides and the built-in skills in its assets; the packs and the queue go to device storage.",
    unsure: true,
  },
  {
    group: "Logging",
    need: "web",
    modules: ["terminal.ts"],
    reason: "The logger's check for a closed terminal. A page logs to the console, so its version reports no terminal.",
  },
  {
    group: "Local models",
    need: "off",
    modules: ["local-models/"],
    reason:
      "llama.cpp servers, Python runtimes and ONNX Runtime for Node run as child processes, worker threads or native " +
      "code. host.ts already switches them off for the Lite build.",
  },
  {
    group: "Command-line providers",
    need: "off",
    modules: ["claude-code-cli.ts", "claude-code-download.ts", "codex-auth-file.ts", "grok-cli.ts"],
    reason: "Claude Code, the Codex sign-in file and the Grok CLI are programs and files on a computer.",
  },
  {
    group: "Professor Mari's workspace",
    need: "off",
    modules: [
      "bubblewrap-runtime.ts",
      "mari-db-files.ts",
      "mari-transform-sandbox.ts",
      "workspace-change-files.ts",
      "workspace-paths.ts",
      "workspace-shell-sandbox.ts",
    ],
    reason:
      "Her shell, git, pnpm and her data transforms run as sandboxed child processes. mari-db-files.ts also keeps her " +
      "change journal, which a phone could keep in storage if her database tools stay on.",
  },
  {
    group: "Personal extensions' server code",
    need: "off",
    modules: ["personal-extension-sandbox.ts"],
    reason: "Each extension's server code runs in a sandboxed child process.",
  },
  {
    group: "Packages' server code",
    need: "off",
    modules: ["capability-native-dependencies.service.ts", "capability-runtime-snapshots.ts"],
    reason:
      "A package's server code is imported from a copy on disk and linked to the server's node_modules. Packages on " +
      "phones are phase 4 of the tracking issue (with Pasta-Devs/Marinara-Agents#2740).",
    unsure: true,
  },
  {
    group: "Updater",
    need: "off",
    modules: ["checkout-git-head.ts", "update-checkout.ts"],
    reason:
      "The git checkout and pnpm build of an in-app update, and the checkout's commit. A phone app updates through its " +
      "store and is no checkout.",
  },
  {
    group: "Computer integration",
    need: "off",
    modules: [
      "import-folders.ts",
      "local-music-folder.ts",
      "open-folder-in-file-manager.ts",
      "taskbar-shortcut-migration.ts",
    ],
    reason: "The computer's folder picker and file manager, a music folder on disk, and Windows taskbar shortcuts.",
  },
  {
    group: "Helper programs",
    need: "off",
    modules: ["archive.ts", "background-remover.ts", "ffmpeg-gif.ts", "process.ts"],
    reason:
      "tar, Python's backgroundremover, ffmpeg and git, run as child processes, and a free port for a child server.",
  },
  {
    group: "Multiplayer rooms",
    need: "off",
    modules: ["multiplayer/"],
    reason:
      "A room's host listens on a TLS port and its guests call it with a pinned certificate. A page can do neither; " +
      "joining a room from a phone would need another transport.",
    unsure: true,
  },
  {
    group: "Server process",
    need: "off",
    modules: ["env-file-watcher.ts", "runtime-memory.ts", "server-restart.ts", "session-postmortem.ts"],
    reason:
      "The .env watcher, the memory monitor, how the last session ended and the in-app restart. A phone app has no " +
      "server process to watch or restart.",
  },
  {
    group: "HTTP serving and process exit",
    need: "none",
    modules: [
      "client-static-config.ts",
      "compress-json.ts",
      "compromised-certificate-authorities.ts",
      "shutdown-deadline.ts",
      "shutdown-signals.ts",
      "storage-blocked-server.ts",
    ],
    reason:
      "Left to the Node host (see the entry points). Where a route still calls one, the phone build passes the value " +
      "through (compress-json.ts) or never runs that route.",
  },
];

/**
 * Capabilities a phone switches off, by the first-party files that make them up, relative to packages/server/src/ (a
 * folder ends in "/"). A file or package reached only through them leaves a phone build when they are off, and each
 * import from a core file into one is a place the off switch goes.
 */
export const OFF_ON_PHONE = [
  {
    id: "local-models",
    label: "Local models",
    files: [
      "platform/local-models/",
      "routes/builtin-embedding.routes.ts",
      "routes/builtin-tts.routes.ts",
      "routes/local-models.routes.ts",
      "routes/sidecar.routes.ts",
      "routes/utility-sidecar.routes.ts",
      "services/llm/providers/local-sidecar.provider.ts",
      "services/sidecar/",
      "services/utility-sidecar/",
    ],
  },
  {
    id: "cli-providers",
    label: "Command-line providers",
    files: [
      "platform/claude-code-cli.ts",
      "platform/claude-code-download.ts",
      "platform/codex-auth-file.ts",
      "platform/grok-cli.ts",
      "services/llm/openai-chatgpt-auth.ts",
      "services/llm/providers/claude-subscription.provider.ts",
      "services/llm/providers/claude-subscription/",
      "services/llm/providers/grok-cli-format.ts",
      "services/llm/providers/grok-subscription.provider.ts",
    ],
  },
  {
    id: "mari-workspace",
    label: "Professor Mari's workspace",
    files: [
      "platform/bubblewrap-runtime.ts",
      "platform/mari-db-files.ts",
      "platform/mari-transform-sandbox.ts",
      "platform/workspace-change-files.ts",
      "platform/workspace-paths.ts",
      "platform/workspace-shell-sandbox.ts",
      "routes/professor-mari-workspace.routes.ts",
      "services/professor-mari/pi-runtime.ts",
      "services/professor-mari/workspace-*",
    ],
  },
  {
    id: "personal-extension-server-code",
    label: "Personal extensions' server code",
    files: ["platform/personal-extension-sandbox.ts", "services/extensions/personal-server-extension-runtime.ts"],
  },
  {
    id: "package-server-code",
    label: "Packages' server code",
    files: [
      "platform/capability-native-dependencies.service.ts",
      "platform/capability-runtime-snapshots.ts",
      "services/capability-packages/capability-module-runtime.service.ts",
    ],
  },
  {
    id: "updater",
    label: "Updater",
    files: ["platform/update-checkout.ts", "routes/updates.routes.ts", "services/updates/"],
  },
  {
    id: "computer-integration",
    label: "Computer integration",
    files: [
      "platform/import-folders.ts",
      "platform/local-music-folder.ts",
      "platform/open-folder-in-file-manager.ts",
      "platform/taskbar-shortcut-migration.ts",
      "services/import/st-bulk.importer.ts",
    ],
  },
  {
    id: "helper-programs",
    label: "Helper programs",
    files: ["platform/archive.ts", "platform/background-remover.ts", "platform/ffmpeg-gif.ts", "platform/process.ts"],
  },
  {
    id: "multiplayer",
    label: "Multiplayer rooms",
    // The room service and its transport. The rest of services/multiplayer/ is game logic that core files share.
    files: ["platform/multiplayer/", "routes/multiplayer.routes.ts", "services/multiplayer/service.ts"],
  },
  {
    id: "server-process",
    label: "Server process",
    files: [
      "lib/freeze-detector.ts",
      "platform/env-file-watcher.ts",
      "platform/runtime-memory.ts",
      "platform/server-restart.ts",
      "platform/session-postmortem.ts",
    ],
  },
];

/**
 * A path relative to `base` matches a list entry: the file itself, a folder that ends in "/", or a name that starts
 * with what comes before a final "*".
 */
function inList(path, list, base) {
  if (!path.startsWith(base)) return false;
  const rest = path.slice(base.length);
  return list.some((entry) => {
    if (entry.endsWith("/")) return rest.startsWith(entry);
    if (entry.endsWith("*")) return rest.startsWith(entry.slice(0, -1));
    return rest === entry;
  });
}

/** The source file a relative import names, tried with the extensions TypeScript accepts, or null. */
function resolveSourceFile(root, fromFile, specifier) {
  const base = posix.join(posix.dirname(fromFile), specifier);
  const stem = base.replace(/\.[cm]?[jt]sx?$/u, "");
  const candidates = [
    base,
    ...SOURCE_EXTENSIONS.map((extension) => stem + extension),
    ...SOURCE_EXTENSIONS.map((extension) => `${base}/index${extension}`),
  ];
  return candidates.find((candidate) => CODE_FILE.test(candidate) && existsSync(join(root, candidate))) ?? null;
}

/**
 * What the probe reads from one source file's syntax tree: its value imports with the names they bring in (type-only
 * imports are erased and left out), the Node globals it reads, its calls of a timer handle's methods (any call of
 * unref(), ref(), hasRef() or refresh() without arguments; `timer.unref?.()` is left out, since it copes with a number),
 * and the code loading a page cannot do as is.
 */
export function readSourceFacts(text, path) {
  const source = ts.createSourceFile(path, text, ts.ScriptTarget.Latest, true);
  const imports = [];
  const globals = {};
  const guarded = {};
  const loading = [];
  let timerHandleCalls = 0;
  const declared = new Set();
  const lineOf = (node) => source.getLineAndCharacterOfPosition(node.getStart(source)).line + 1;
  const snippet = (node) => node.getText(source).replace(/\s+/gu, " ").slice(0, 120);
  const load = (kind, node, shown = node) => loading.push({ kind, line: lineOf(node), text: snippet(shown) });

  // A name read as a value: not a property name, a declaration, an import or export name, or part of a type.
  const isGlobalReference = (node) => {
    const parent = node.parent;
    if (ts.isPropertyAccessExpression(parent) && parent.name === node) {
      return ts.isIdentifier(parent.expression) && parent.expression.text === "globalThis";
    }
    if (ts.isShorthandPropertyAssignment(parent)) return true;
    return !(
      (ts.isPropertyAssignment(parent) && parent.name === node) ||
      ts.isPropertyDeclaration(parent) ||
      ts.isPropertySignature(parent) ||
      ts.isMethodDeclaration(parent) ||
      ts.isVariableDeclaration(parent) ||
      ts.isParameter(parent) ||
      ts.isFunctionDeclaration(parent) ||
      ts.isImportSpecifier(parent) ||
      ts.isImportClause(parent) ||
      ts.isNamespaceImport(parent) ||
      ts.isExportSpecifier(parent) ||
      ts.isBindingElement(parent) ||
      ts.isTypeReferenceNode(parent) ||
      ts.isQualifiedName(parent) ||
      ts.isTypeQueryNode(parent) ||
      ts.isLabeledStatement(parent) ||
      ts.isBreakOrContinueStatement(parent)
    );
  };

  const visit = (node) => {
    if (ts.isImportDeclaration(node) && ts.isStringLiteralLike(node.moduleSpecifier)) {
      const clause = node.importClause;
      if (!clause?.isTypeOnly) {
        const names = [];
        if (clause?.name) names.push("default");
        const bindings = clause?.namedBindings;
        if (bindings && ts.isNamespaceImport(bindings)) names.push("*");
        if (bindings && ts.isNamedImports(bindings)) {
          for (const element of bindings.elements) {
            if (!element.isTypeOnly) names.push((element.propertyName ?? element.name).text);
          }
        }
        // `import "x"` runs x; an import whose every name is a type does not.
        if (!clause || names.length > 0) imports.push({ specifier: node.moduleSpecifier.text, names, kind: "import" });
      }
    } else if (ts.isExportDeclaration(node) && node.moduleSpecifier && ts.isStringLiteralLike(node.moduleSpecifier)) {
      if (!node.isTypeOnly) {
        const names =
          node.exportClause && ts.isNamedExports(node.exportClause)
            ? node.exportClause.elements.filter((e) => !e.isTypeOnly).map((e) => (e.propertyName ?? e.name).text)
            : ["*"];
        if (names.length > 0) imports.push({ specifier: node.moduleSpecifier.text, names, kind: "re-export" });
      }
    } else if (ts.isCallExpression(node) && node.expression.kind === ts.SyntaxKind.ImportKeyword) {
      const [argument] = node.arguments;
      if (argument && ts.isStringLiteralLike(argument)) {
        imports.push({ specifier: argument.text, names: ["import()"], kind: "dynamic" });
      } else {
        load("computed import()", node);
      }
    } else if (ts.isCallExpression(node) && ts.isIdentifier(node.expression)) {
      const callee = node.expression.text;
      if (callee === "eval" || callee === "createRequire") load(callee, node);
      if (callee === "Function") load("new Function", node);
    } else if (ts.isNewExpression(node) && ts.isIdentifier(node.expression) && node.expression.text === "Function") {
      load("new Function", node);
    } else if (
      ts.isPropertyAccessExpression(node) &&
      ts.isMetaProperty(node.expression) &&
      node.expression.keywordToken === ts.SyntaxKind.ImportKeyword &&
      ["dirname", "filename", "resolve"].includes(node.name.text)
    ) {
      // The module's own place on disk, which a bundle does not have. The switch gives import.meta.url its place.
      load(`import.meta.${node.name.text}`, node, node.parent ?? node);
    }

    if (
      ts.isCallExpression(node) &&
      !node.questionDotToken &&
      node.arguments.length === 0 &&
      ts.isPropertyAccessExpression(node.expression) &&
      TIMER_HANDLE_METHODS.has(node.expression.name.text)
    ) {
      timerHandleCalls += 1;
    }

    if (ts.isIdentifier(node) && NODE_GLOBALS.includes(node.text) && node.parent) {
      const parent = node.parent;
      const declaresName =
        (ts.isVariableDeclaration(parent) ||
          ts.isParameter(parent) ||
          ts.isFunctionDeclaration(parent) ||
          ts.isImportSpecifier(parent) ||
          ts.isImportClause(parent) ||
          ts.isNamespaceImport(parent) ||
          ts.isBindingElement(parent)) &&
        parent.name === node;
      if (declaresName) declared.add(node.text);
      else if (isGlobalReference(node)) {
        const counts = ts.isTypeOfExpression(parent) ? guarded : globals;
        counts[node.text] = (counts[node.text] ?? 0) + 1;
        if (node.text === "require" && ts.isCallExpression(parent) && parent.expression === node) {
          load("require()", parent);
        }
      }
    }
    ts.forEachChild(node, visit);
  };

  visit(source);
  // A file that declares one of the names (a parameter called process, say) uses its own.
  for (const name of declared) {
    delete globals[name];
    delete guarded[name];
  }
  return { imports, globals, guarded, loading, timerHandleCalls };
}

/**
 * Where the probe starts, read from the code: the route table, and every module that app.ts and index.ts import for
 * start-up or background work, which is all of their imports but LEFT_TO_HOST. Paths are repository-relative; a
 * package enters by its name.
 */
export function findEntryPoints(root = repositoryRoot) {
  const entries = new Map([[ROUTE_TABLE, new Set(["route table"])]]);
  const leftToHost = [];
  const startImports = [];
  for (const startFile of START_FILES) {
    if (!existsSync(join(root, startFile))) continue;
    const { imports } = readSourceFacts(readFileSync(join(root, startFile), "utf8"), startFile);
    for (const { specifier, names } of imports) {
      const resolved = specifier.startsWith(".") ? resolveSourceFile(root, startFile, specifier) : null;
      const local = resolved?.slice(SERVER.length) ?? specifier;
      const rule = LEFT_TO_HOST.find((group) =>
        group.modules.some((name) => name === local || (name === "node:*" && isBuiltin(specifier))),
      );
      if (rule) {
        leftToHost.push({ module: resolved ?? specifier, importedBy: startFile, reason: rule.reason });
        continue;
      }
      const module = resolved ?? specifier;
      if (!entries.has(module)) entries.set(module, new Set());
      entries.get(module).add(startFile.slice(SERVER.length));
      startImports.push({ file: startFile, names, module });
    }
  }
  return {
    entries: [...entries].map(([module, from]) => ({ module, from: [...from] })),
    leftToHost,
    startImports,
  };
}

/** The npm package a bundled file belongs to, read from its path through node_modules, with the package's folder. */
function packageOf(path) {
  const at = path.lastIndexOf("node_modules/");
  if (at < 0) return null;
  const parts = path.slice(at + "node_modules/".length).split("/");
  const name = parts[0].startsWith("@") ? `${parts[0]}/${parts[1]}` : parts[0];
  return { name, folder: path.slice(0, at + "node_modules/".length) + name };
}

/** Whether a package.json offers a bundler a browser build: a "browser" field or a "browser" export condition. */
function hasBrowserBuild(manifest) {
  const walk = (value) =>
    Boolean(value) &&
    typeof value === "object" &&
    Object.entries(value).some(([key, inner]) => key === "browser" || walk(inner));
  return Boolean(manifest.browser) || walk(manifest.exports);
}

/**
 * esbuild reads import(`./x/${name}.js`) as a glob and fails when nothing matches. The probe reports computed imports
 * from the syntax tree instead, so in first-party TypeScript a tag keeps esbuild from expanding them. The switch runs
 * it as it reads each file.
 */
function tagComputedImports(text, path) {
  if (!/\.[cm]?tsx?$/u.test(path) || path.includes("node_modules")) return text;
  return /\b(?:import|require)\(\s*`/u.test(text) ? text.replace(/\b(import|require)\(\s*`/gu, "$1(String.raw`") : text;
}

/**
 * Bundles the entries for a browser with esbuild and the switch in probe mode. A package that is not installed and a
 * native file become externals the analysis reads back.
 */
async function bundleCore(root, entries, aliases) {
  const unresolved = [];
  const skip = { probeSkip: true };
  const rel = (path) => (isAbsolute(path) ? toPosix(relative(root, path)) : STDIN);
  const plugin = {
    name: "web-core-probe",
    setup(probe) {
      // bundleWithSwitch may bundle again, which runs setup again: only the last bundle's list counts.
      unresolved.length = 0;
      probe.onResolve({ filter: /\.(?:node|wasm)$/ }, (args) => ({ path: `native:${args.path}`, external: true }));
      probe.onResolve({ filter: /^[^./]/ }, async (args) => {
        // The switch decides Node built-ins.
        if (args.pluginData?.probeSkip || args.kind === "entry-point" || isBuiltin(args.path)) return undefined;
        if (/^[A-Za-z]:[\\/]/u.test(args.path)) return undefined;
        if (aliases[args.path]) return { path: join(root, aliases[args.path]) };
        // Ask esbuild's own resolver first, so a package's browser field and export conditions still decide; only
        // what it cannot find becomes an external.
        const { errors } = await probe.resolve(args.path, {
          kind: args.kind,
          importer: args.importer,
          resolveDir: args.resolveDir,
          pluginData: skip,
        });
        if (errors.length === 0) return undefined;
        unresolved.push({ specifier: args.path, importer: rel(args.importer) });
        return { path: `unresolved:${args.path}`, external: true };
      });
    },
  };
  const contents = entries.map((entry, index) => {
    const specifier = entry.startsWith("packages/") ? `./${entry}` : entry;
    return `export * as m${index} from ${JSON.stringify(specifier)};`;
  });
  const { result, found } = await bundleWithSwitch(
    {
      stdin: { contents: contents.join("\n"), resolveDir: root, sourcefile: STDIN, loader: "ts" },
      bundle: true,
      write: false,
      outfile: "web-core.js",
      platform: "browser",
      format: "esm",
      target: "es2022",
      minify: true,
      metafile: true,
      logLevel: "silent",
      define: { "process.env.NODE_ENV": '"production"' },
      plugins: [plugin],
    },
    { root, mode: "probe", rewrite: tagComputedImports },
  );
  return { result, unresolved, found };
}

/** The group a platform module falls in, or null. */
const platformGroupOf = (module) => PLATFORM_NEEDS.find((group) => inList(module, group.modules, PLATFORM)) ?? null;

/** The capability a phone switches off that a first-party file belongs to, or null for core. */
const capabilityOf = (file) => OFF_ON_PHONE.find((capability) => inList(file, capability.files, SERVER)) ?? null;

/** Every file reachable from the entry over bundled imports without passing `blocked`, mapped to the file before it. */
function reach(inputs, blocked = () => false) {
  const parent = new Map([[STDIN, null]]);
  const queue = [STDIN];
  for (let index = 0; index < queue.length; index += 1) {
    for (const edge of inputs[queue[index]]?.imports ?? []) {
      if (edge.external || parent.has(edge.path) || blocked(edge.path)) continue;
      parent.set(edge.path, queue[index]);
      queue.push(edge.path);
    }
  }
  return parent;
}

/** The import chain from an entry point to `file`, entry first. */
function chainTo(parent, file) {
  const chain = [];
  for (let at = file; at && at !== STDIN; at = parent.get(at)) chain.unshift(at);
  return chain;
}

/** How often a package's bundled files mention what a browser lacks. A text count: comments and guards included. */
function packageHints(root, files) {
  const hints = {};
  for (const file of files) {
    const text = readFileSync(join(root, file), "utf8");
    for (const [name, pattern] of PACKAGE_HINTS) {
      const count = text.match(pattern)?.length ?? 0;
      if (count > 0) hints[name] = (hints[name] ?? 0) + count;
    }
  }
  return hints;
}

/** Turns esbuild's bundle and metafile into the report. */
function analyze({ root, result, unresolved, found, entryPoints }) {
  const { inputs, outputs } = result.metafile;
  const output = Object.values(outputs)[0];
  const bytesIn = (file) => output.inputs[file]?.bytesInOutput ?? 0;
  const isFirstParty = (file) => file.startsWith("packages/");
  const parent = reach(inputs);
  // What a phone still reaches once every capability in OFF_ON_PHONE is off.
  const core = reach(inputs, (file) => isFirstParty(file) && capabilityOf(file) !== null);
  const firstParty = sorted([...parent.keys()].filter((file) => isFirstParty(file)));
  const read = (file) => readSourceFacts(readFileSync(join(root, file), "utf8"), file);
  const facts = new Map(firstParty.map((file) => [file, read(file)]));

  // a. Every platform module reached, the names used from it, the first-party files that import it and its web version.
  const platform = new Map();
  const recordPlatformUse = (module, importer, names, fromCore) => {
    if (!platform.has(module)) {
      platform.set(module, {
        names: new Set(),
        importers: new Set(),
        fromCore: false,
        webVersion: null,
        runsUnchanged: false,
        lacks: [],
      });
    }
    const use = platform.get(module);
    for (const name of names) use.names.add(name);
    use.importers.add(importer);
    use.fromCore ||= fromCore;
  };
  const platformEdges = [
    ...found.webVersions,
    ...found.unchanged.map((entry) => ({ ...entry, webVersion: null, runsUnchanged: true })),
    ...found.missing
      .filter((entry) => entry.kind === "platform")
      .map((entry) => ({ ...entry, webVersion: entry.file })),
  ];
  for (const { importer, specifier, module, webVersion, runsUnchanged, names: lacks } of platformEdges) {
    const names = (facts.get(importer)?.imports ?? [])
      .filter((imported) => imported.specifier === specifier)
      .flatMap((imported) => imported.names);
    if (importer !== STDIN) recordPlatformUse(module, importer, names, core.has(importer));
    else if (!platform.has(module)) recordPlatformUse(module, importer, [], false);
    const use = platform.get(module);
    use.webVersion ??= webVersion ?? null;
    use.runsUnchanged ||= runsUnchanged === true;
    use.lacks = sorted(new Set([...use.lacks, ...(lacks ?? [])]));
  }
  for (const start of entryPoints.startImports) {
    if (start.module.startsWith(PLATFORM)) {
      recordPlatformUse(start.module, start.file, start.names, capabilityOf(start.module) === null);
    }
  }
  for (const use of platform.values()) use.importers.delete(STDIN);
  const platformModules = [...platform]
    .map(([module, use]) => {
      const group = platformGroupOf(module);
      const own = read(module);
      return {
        module,
        need: group?.need ?? "unclassified",
        group: group?.group ?? null,
        unsure: group?.unsure ?? false,
        offCapability: capabilityOf(module)?.id ?? null,
        reachedFromCore: use.fromCore,
        webVersion: use.webVersion,
        runsUnchanged: use.runsUnchanged,
        webVersionLacks: use.lacks,
        names: sorted(use.names),
        importers: sorted(use.importers),
        ownNodeImports: sorted(new Set(own.imports.map((i) => i.specifier).filter(isBuiltin))),
        ownNodeGlobals: own.globals,
      };
    })
    .sort((a, b) => compare(a.module, b.module));
  const platformTotal = readdirSync(join(root, PLATFORM), { recursive: true }).filter((name) =>
    CODE_FILE.test(String(name)),
  ).length;
  const platformGroups = PLATFORM_NEEDS.map((group) => ({
    group: group.group,
    need: group.need,
    unsure: group.unsure ?? false,
    reason: group.reason,
    modules: platformModules.filter((module) => module.group === group.group).map((module) => module.module),
  })).filter((group) => group.modules.length > 0);

  // b. Every import of a Node built-in still without a stand-in, packages' imports included, and the stand-ins in use.
  const missingBuiltins = found.missing
    .filter((entry) => entry.kind === "builtin")
    .map((entry) => ({
      builtin: entry.module,
      importer: entry.importer,
      package: packageOf(entry.importer)?.name ?? null,
      standInLacks: entry.names ?? [],
      reachedFromCore: core.has(entry.importer),
    }));
  const standIns = new Map();
  for (const { builtin, standIn, importer } of found.standIns) {
    if (!standIns.has(builtin)) standIns.set(builtin, { standIn, firstParty: new Set(), packages: new Set() });
    const owner = packageOf(importer);
    if (owner) standIns.get(builtin).packages.add(owner.name);
    else standIns.get(builtin).firstParty.add(importer);
  }
  // The Node built-ins first-party files import outside platform/, read from their source, with the names used, the
  // ones still without a stand-in and one chain from an entry point. platform-web/ is the stand-ins' own folder, and
  // a platform module that runs unchanged is bundled with its own imports, which are the platform's business.
  const nodeImports = firstParty
    .filter((file) => !file.startsWith(PLATFORM_WEB) && !file.startsWith(PLATFORM))
    .map((file) => {
      const names = {};
      for (const imported of facts.get(file).imports) {
        if (!isBuiltin(imported.specifier)) continue;
        const key = `node:${imported.specifier.replace(/^node:/u, "")}`;
        names[key] = sorted(new Set([...(names[key] ?? []), ...imported.names]));
      }
      const builtins = sorted(Object.keys(names));
      const withoutStandIn = sorted(
        new Set(missingBuiltins.filter((entry) => entry.importer === file).map((entry) => entry.builtin)),
      );
      return {
        file,
        builtins,
        names,
        withoutStandIn,
        offCapability: capabilityOf(file)?.id ?? null,
        reachedFromCore: core.has(file),
        chain: chainTo(parent, file),
      };
    })
    .filter((entry) => entry.builtins.length > 0);
  const builtinUse = new Map();
  for (const entry of nodeImports) {
    for (const builtin of entry.builtins) {
      if (!builtinUse.has(builtin)) builtinUse.set(builtin, { names: new Set(), files: [] });
      builtinUse.get(builtin).files.push(entry.file);
      for (const name of entry.names[builtin] ?? []) builtinUse.get(builtin).names.add(name);
    }
  }

  // c. Every npm package in the bundle, whether it runs in a browser and which first-party files pull it in.
  const packages = new Map();
  const packageEntry = ({ name, folder }) => {
    if (!packages.has(name)) {
      const manifestPath = join(root, folder, "package.json");
      const manifest = existsSync(manifestPath) ? JSON.parse(readFileSync(manifestPath, "utf8")) : {};
      packages.set(name, {
        name,
        version: manifest.version ?? null,
        browserBuild: hasBrowserBuild(manifest),
        files: [],
        bytes: 0,
        nodeBuiltins: new Set(),
        nativeFiles: new Set(),
        firstPartyImporters: new Set(),
        viaPackages: new Set(),
        reachedFromCore: false,
      });
    }
    return packages.get(name);
  };
  for (const file of parent.keys()) {
    const owner = packageOf(file);
    if (owner) {
      const entry = packageEntry(owner);
      entry.files.push(file);
      entry.bytes += bytesIn(file);
      entry.reachedFromCore ||= core.has(file);
    }
    for (const edge of inputs[file]?.imports ?? []) {
      if (owner && edge.path.startsWith("node:")) packageEntry(owner).nodeBuiltins.add(edge.path);
      if (owner && edge.path.startsWith("native:")) packageEntry(owner).nativeFiles.add(edge.path.slice(7));
      const target = edge.external ? null : packageOf(edge.path);
      if (!target || target.name === owner?.name) continue;
      if (owner) packageEntry(target).viaPackages.add(owner.name);
      else if (file !== STDIN) packageEntry(target).firstPartyImporters.add(file);
    }
  }
  const pulledInBy = (name, seen = new Set()) => {
    if (seen.has(name)) return [];
    seen.add(name);
    const entry = packages.get(name);
    return [...entry.firstPartyImporters, ...[...entry.viaPackages].flatMap((via) => pulledInBy(via, seen))];
  };
  const packageList = [...packages.values()]
    .map((entry) => {
      const importers = sorted(new Set(pulledInBy(entry.name)));
      const nodeOnly = entry.nodeBuiltins.size > 0 || entry.nativeFiles.size > 0;
      return {
        name: entry.name,
        version: entry.version,
        runs: nodeOnly ? "node-only" : entry.browserBuild ? "browser-build" : "as-is",
        bytes: entry.bytes,
        files: entry.files.length,
        nodeBuiltins: sorted(entry.nodeBuiltins),
        nativeFiles: sorted(entry.nativeFiles),
        hints: packageHints(root, entry.files),
        viaPackages: sorted(entry.viaPackages),
        firstPartyImporters: importers,
        importerCapabilities: sorted(new Set(importers.map((file) => capabilityOf(file)?.id ?? "core"))),
        reachedFromCore: entry.reachedFromCore,
      };
    })
    .sort((a, b) => b.bytes - a.bytes || compare(a.name, b.name));

  // d. Node globals read outside platform/, and those the switch does not supply.
  const supplied = new Set(found.globals.names);
  const globalCounts = Object.fromEntries(NODE_GLOBALS.map((name) => [name, 0]));
  const guardedCounts = Object.fromEntries(NODE_GLOBALS.map((name) => [name, 0]));
  const globalFiles = [];
  for (const [file, { globals, guarded }] of facts) {
    if (file.startsWith(PLATFORM)) continue;
    for (const [name, count] of Object.entries(globals)) globalCounts[name] += count;
    for (const [name, count] of Object.entries(guarded)) guardedCounts[name] += count;
    const total = Object.values(globals).reduce((sum, count) => sum + count, 0);
    if (total > 0) {
      globalFiles.push({ file, total, counts: globals, offCapability: capabilityOf(file)?.id ?? null });
    }
  }
  globalFiles.sort((a, b) => b.total - a.total || compare(a.file, b.file));
  const notSupplied = Object.entries(globalCounts).filter(([name]) => !supplied.has(name));
  // The web versions in platform-web/ are left out: they are what answers these calls.
  const timerHandleFiles = [...facts]
    .filter(
      ([file, { timerHandleCalls }]) =>
        timerHandleCalls > 0 && !file.startsWith(PLATFORM_WEB) && !file.startsWith(PLATFORM),
    )
    .map(([file, { timerHandleCalls }]) => ({
      file,
      calls: timerHandleCalls,
      offCapability: capabilityOf(file)?.id ?? null,
    }))
    .sort((a, b) => b.calls - a.calls || compare(a.file, b.file));
  const timerHandleCalls = timerHandleFiles.reduce((sum, entry) => sum + entry.calls, 0);
  const timerHandlesSupplied = supplied.has("setTimeout") && supplied.has("setInterval");

  // e. Code loading a page cannot do as is.
  const codeLoading = [];
  for (const [file, { loading }] of facts) {
    for (const use of loading) codeLoading.push({ file, ...use, offCapability: capabilityOf(file)?.id ?? null });
  }
  for (const { file, builtins, offCapability } of nodeImports) {
    for (const builtin of builtins.filter((name) => CODE_LOADING_BUILTINS.has(bareBuiltin(name)))) {
      codeLoading.push({ file, kind: builtin, line: null, text: null, offCapability });
    }
  }
  const packageCodeLoading = packageList
    .map((entry) => ({
      package: entry.name,
      builtins: entry.nodeBuiltins.filter((builtin) => CODE_LOADING_BUILTINS.has(bareBuiltin(builtin))),
      newFunction: entry.hints["new Function"] ?? 0,
      eval: entry.hints["eval("] ?? 0,
      reachedFromCore: entry.reachedFromCore,
    }))
    .filter((entry) => entry.builtins.length > 0 || entry.newFunction > 0 || entry.eval > 0);
  const bundlerWarnings = result.warnings.map((warning) => ({
    file: warning.location?.file ?? null,
    text: warning.text,
  }));

  // f. The bundle's size and what takes the most of it.
  const contents = result.outputFiles[0].contents;
  const contributors = new Map();
  for (const [file, { bytesInOutput }] of Object.entries(output.inputs)) {
    const owner = packageOf(file);
    let name = owner?.name ?? file;
    if (!owner && file.startsWith(SERVER))
      name = `server/${file.slice(SERVER.length).split("/").slice(0, 2).join("/")}`;
    if (!owner && file.startsWith(SHARED))
      name = `shared/${file.slice(SHARED.length).split("/").slice(0, 2).join("/")}`;
    contributors.set(name, (contributors.get(name) ?? 0) + bytesInOutput);
  }
  const bundle = {
    minifiedBytes: contents.byteLength,
    gzipBytes: gzipSync(contents, { level: 9 }).byteLength,
    bytesOnlyThroughOffCapabilities: Object.entries(output.inputs)
      .filter(([file]) => !core.has(file))
      .reduce((sum, [, { bytesInOutput }]) => sum + bytesInOutput, 0),
    largest: [...contributors]
      .sort((a, b) => b[1] - a[1] || compare(a[0], b[0]))
      .slice(0, 10)
      .map(([name, bytes]) => ({ name, bytes })),
  };

  // Where each off switch goes: imports from core files into a capability a phone switches off. An entry point that
  // belongs to one counts as an import from the start files that named it.
  const startFilesOf = new Map(entryPoints.entries.map(({ module, from }) => [module, from.map((f) => SERVER + f)]));
  const offOnPhone = OFF_ON_PHONE.map((capability) => {
    const seams = [];
    for (const file of core.keys()) {
      if (!isFirstParty(file) && file !== STDIN) continue;
      for (const edge of inputs[file]?.imports ?? []) {
        const target = edge.path.startsWith("platform:") ? edge.path.slice("platform:".length) : edge.path;
        if (!isFirstParty(target) || capabilityOf(target)?.id !== capability.id) continue;
        for (const from of file === STDIN ? (startFilesOf.get(target) ?? [STDIN]) : [file]) {
          seams.push({ from, to: target });
        }
      }
    }
    const filesDropped = firstParty.filter((file) => !core.has(file) && capabilityOf(file)?.id === capability.id);
    // What switching this capability off on its own takes out of the bundle.
    const without = reach(inputs, (file) => isFirstParty(file) && capabilityOf(file)?.id === capability.id);
    const bytesSaved = Object.keys(output.inputs)
      .filter((file) => !without.has(file))
      .reduce((sum, file) => sum + bytesIn(file), 0);
    return { id: capability.id, label: capability.label, filesDropped: filesDropped.length, bytesSaved, seams };
  });

  const nodeOnly = packageList.filter((entry) => entry.runs === "node-only");
  const byNeed = (need) => platformModules.filter((module) => module.need === need).length;
  const hasWebVersion = (module) => module.webVersion !== null && module.webVersionLacks.length === 0;
  const ready = (module) => hasWebVersion(module) || module.runsUnchanged;
  const stubbed = new Map();
  for (const { package: name, importer, kind } of found.nodeOnlyPackages) {
    if (!stubbed.has(name)) stubbed.set(name, []);
    stubbed.get(name).push({ importer, kind });
  }
  return {
    entryPoints: { entries: entryPoints.entries, leftToHost: entryPoints.leftToHost },
    totals: {
      firstPartyFiles: firstParty.length,
      firstPartyFilesWithCapabilitiesOff: firstParty.filter((file) => core.has(file)).length,
      platformModulesReached: platformModules.length,
      platformModulesTotal: platformTotal,
      platformModulesByNeed: {
        web: byNeed("web"),
        off: byNeed("off"),
        none: byNeed("none"),
        unclassified: byNeed("unclassified"),
      },
      platformModulesWithWebVersion: platformModules.filter(hasWebVersion).length,
      platformModulesRunningUnchanged: platformModules.filter((module) => module.runsUnchanged).length,
      platformModulesWithoutWebVersion: platformModules.filter((module) => !ready(module)).length,
      nodeBuiltinsWithoutStandIn: new Set(missingBuiltins.map((entry) => entry.builtin)).size,
      nodeBuiltinsWithoutStandInWithCapabilitiesOff: new Set(
        missingBuiltins.filter((entry) => entry.reachedFromCore).map((entry) => entry.builtin),
      ).size,
      nodeImportsOutsidePlatform: nodeImports.reduce((sum, entry) => sum + entry.builtins.length, 0),
      nodeImportFilesOutsidePlatform: nodeImports.length,
      nodeImportsWithoutStandIn: nodeImports.reduce((sum, entry) => sum + entry.withoutStandIn.length, 0),
      packages: packageList.length,
      nodeOnlyPackages: nodeOnly.length,
      nodeOnlyPackagesWithCapabilitiesOff: nodeOnly.filter((entry) => entry.reachedFromCore).length,
      nodeGlobals: Object.values(globalCounts).reduce((sum, count) => sum + count, 0),
      nodeGlobalFiles: globalFiles.length,
      nodeGlobalsNotSupplied: notSupplied.reduce((sum, [, count]) => sum + count, 0),
      timerHandleCalls,
      timerHandleCallsNotSupplied: timerHandlesSupplied ? 0 : timerHandleCalls,
      stubbedPackages: stubbed.size,
      codeLoading: codeLoading.length,
      minifiedBytes: bundle.minifiedBytes,
      gzipBytes: bundle.gzipBytes,
    },
    platform: { groups: platformGroups, modules: platformModules },
    nodeImports: {
      byBuiltin: Object.fromEntries(
        [...builtinUse]
          .sort((a, b) => compare(a[0], b[0]))
          .map(([builtin, use]) => [
            builtin,
            { names: sorted(use.names), files: use.files, standIn: standIns.get(builtin)?.standIn ?? null },
          ]),
      ),
      files: nodeImports,
      standIns: Object.fromEntries(
        [...standIns]
          .sort((a, b) => compare(a[0], b[0]))
          .map(([builtin, use]) => [
            builtin,
            { standIn: use.standIn, firstParty: sorted(use.firstParty), packages: sorted(use.packages) },
          ]),
      ),
      withoutStandIn: missingBuiltins,
    },
    stubbedPackages: Object.fromEntries([...stubbed].sort((a, b) => compare(a[0], b[0]))),
    packages: packageList,
    unresolved,
    nodeGlobals: {
      counts: globalCounts,
      guardedByTypeof: guardedCounts,
      supplied: sorted(supplied),
      notSupplied: Object.fromEntries(notSupplied),
      files: globalFiles,
      timerHandles: { supplied: timerHandlesSupplied, files: timerHandleFiles },
    },
    codeLoading: { firstParty: codeLoading, packages: packageCodeLoading, bundlerWarnings },
    bundle,
    offOnPhone,
  };
}

/** Runs the probe on the repository at `root` and returns the report. */
export async function probeWebCore({ root: givenRoot = repositoryRoot, entryPoints, aliases } = {}) {
  // esbuild reports files by their real path, so a root behind a link (macOS's /var) or a short Windows name is
  // resolved first.
  const root = realpathSync.native(givenRoot);
  entryPoints ??= findEntryPoints(root);
  aliases ??= existsSync(join(root, SHARED_ENTRY)) ? { "@marinara-engine/shared": SHARED_ENTRY } : {};
  const started = performance.now();
  const modules = entryPoints.entries.map((entry) => entry.module);
  const { result, unresolved, found } = await bundleCore(root, modules, aliases);
  const report = analyze({ root, result, unresolved, found, entryPoints });
  report.elapsedMs = Math.round(performance.now() - started);
  return report;
}

const short = (file) => file.replace(SERVER, "").replace(SHARED, "shared/");
const megabytes = (bytes) => `${(bytes / 1_000_000).toFixed(2)} MB`;
const kilobytes = (bytes) => (bytes >= 100_000 ? megabytes(bytes) : `${(bytes / 1_000).toFixed(1)} kB`);
const counted = (count, word) => `${count} ${word}${count === 1 ? "" : "s"}`;
const countList = (counts) =>
  Object.entries(counts)
    .filter(([, count]) => count > 0)
    .sort((a, b) => b[1] - a[1] || compare(a[0], b[0]))
    .map(([name, count]) => `${name} ${count}`)
    .join(", ");
const listed = (values, limit) =>
  values.length > limit ? `${values.slice(0, limit).join(", ")} and ${values.length - limit} more` : values.join(", ");

/** The report as text a person can read. */
export function formatSummary(report) {
  const { totals } = report;
  const lines = [];
  const section = (title) => lines.push("", title, "-".repeat(title.length));
  const needs = totals.platformModulesByNeed;
  lines.push(
    "Web core probe (#11270): what keeps the server core from running in a phone's web view",
    "",
    `Entry points: ${report.entryPoints.entries.length} modules (the route table, and the start-up and background ` +
      `work in app.ts and index.ts); ${report.entryPoints.leftToHost.length} imports of app.ts and index.ts left ` +
      "to the Node host.",
    `First-party files reached: ${totals.firstPartyFiles}; with the capabilities a phone switches off: ` +
      `${totals.firstPartyFilesWithCapabilitiesOff}.`,
    `Platform modules reached: ${totals.platformModulesReached} of ${totals.platformModulesTotal} (web version ` +
      `${needs.web}, off switch ${needs.off}, nothing ${needs.none}, unclassified ${needs.unclassified}); ` +
      `${totals.platformModulesWithWebVersion} have their web version in platform-web/, ` +
      `${totals.platformModulesRunningUnchanged} run unchanged on the stand-ins (platform-web/runs-unchanged.txt), ` +
      `${totals.platformModulesWithoutWebVersion} still lack a web version.`,
    `Node built-in imports outside platform/: ${totals.nodeImportsOutsidePlatform} in ` +
      `${totals.nodeImportFilesOutsidePlatform} files; ${totals.nodeImportsWithoutStandIn} still without a stand-in.`,
    `Node built-ins the bundle imports without a stand-in, packages included: ${totals.nodeBuiltinsWithoutStandIn}; ` +
      `${totals.nodeBuiltinsWithoutStandInWithCapabilitiesOff} with the off capabilities switched off.`,
    `npm packages: ${totals.packages}; Node-only: ${totals.nodeOnlyPackages}, of which ` +
      `${totals.nodeOnlyPackagesWithCapabilitiesOff} stay with the off capabilities switched off; ` +
      `${totals.stubbedPackages} stubbed out (${Object.keys(report.stubbedPackages).join(", ") || "none"}).`,
    `Node globals outside platform/: ${totals.nodeGlobals} uses in ${totals.nodeGlobalFiles} files ` +
      `(${countList(report.nodeGlobals.counts)}); ${totals.nodeGlobalsNotSupplied} of the uses read a global the ` +
      `switch does not supply.`,
    `Calls of a timer handle's unref(), ref(), hasRef() or refresh() outside platform/: ${totals.timerHandleCalls} ` +
      `in ${report.nodeGlobals.timerHandles.files.length} files; ${totals.timerHandleCallsNotSupplied} on a timer ` +
      "the switch does not supply.",
    `Code loading a page cannot do as is: ${totals.codeLoading} in first-party files, ` +
      `${report.codeLoading.packages.length} packages.`,
    `Bundle: ${megabytes(totals.minifiedBytes)} minified, ${megabytes(totals.gzipBytes)} gzip; ` +
      `${megabytes(report.bundle.bytesOnlyThroughOffCapabilities)} of the minified bytes are reached only ` +
      "through capabilities a phone switches off.",
  );

  section("Left to the Node host");
  const hostByReason = new Map();
  for (const { module, reason } of report.entryPoints.leftToHost) {
    if (!hostByReason.has(reason)) hostByReason.set(reason, new Set());
    hostByReason.get(reason).add(short(module));
  }
  for (const [reason, modules] of hostByReason) lines.push(`- ${[...modules].join(", ")}: ${reason}`);

  section("a. Platform modules the core reaches, by what a phone needs");
  for (const group of report.platform.groups) {
    lines.push(`[${group.need}] ${group.group}${group.unsure ? " (unsure)" : ""}: ${group.reason}`);
    for (const module of report.platform.modules.filter((entry) => entry.group === group.group)) {
      const from = module.reachedFromCore ? "" : " (drops out with the off capabilities)";
      const lacks = module.webVersionLacks.length > 0 ? ` lacks ${module.webVersionLacks.join(", ")}` : "";
      const web = module.webVersion ? ` [web version${lacks}]` : module.runsUnchanged ? " [runs unchanged]" : "";
      lines.push(
        `    ${short(module.module)}${web}${from}: ${counted(module.importers.length, "importer")}; ` +
          `${listed(module.names, 8) || "side effects only"}`,
      );
    }
  }
  const unclassified = report.platform.modules.filter((module) => module.need === "unclassified");
  if (unclassified.length > 0) {
    lines.push(`[unclassified] add these to PLATFORM_NEEDS: ${unclassified.map((m) => short(m.module)).join(", ")}`);
  }

  section("b. Node built-ins outside platform/");
  for (const [builtin, use] of Object.entries(report.nodeImports.standIns)) {
    const packages = use.packages.length > 0 ? ` and ${counted(use.packages.length, "package")}` : "";
    lines.push(`${builtin}: stand-in ${short(use.standIn)}, for ${counted(use.firstParty.length, "file")}${packages}`);
  }
  const withoutStandIn = new Map();
  for (const entry of report.nodeImports.withoutStandIn) {
    const key = `${entry.builtin}${entry.standInLacks.length > 0 ? ` (its stand-in lacks ${entry.standInLacks.join(", ")})` : ""}`;
    if (!withoutStandIn.has(key)) withoutStandIn.set(key, new Set());
    withoutStandIn.get(key).add(entry.package ?? short(entry.importer));
  }
  for (const [builtin, importers] of [...withoutStandIn].sort((a, b) => compare(a[0], b[0]))) {
    lines.push(`${builtin} without a stand-in: ${listed([...importers], 6)}`);
  }
  lines.push("First-party imports, by built-in:");
  for (const [builtin, use] of Object.entries(report.nodeImports.byBuiltin)) {
    const standIn = use.standIn ? "" : " [no stand-in]";
    lines.push(`${builtin}${standIn} (${counted(use.files.length, "file")}): ${listed(use.names, 12)}`);
  }
  for (const entry of report.nodeImports.files) {
    const off = entry.offCapability ? ` [off: ${entry.offCapability}]` : "";
    const without = entry.withoutStandIn.length > 0 ? ` [no stand-in: ${entry.withoutStandIn.join(", ")}]` : "";
    lines.push(
      `    ${short(entry.file)}${off}${without}: ${entry.builtins.join(", ")} <- ${entry.chain.map(short).join(" > ")}`,
    );
  }

  section("c. npm packages in the bundle");
  for (const runs of ["node-only", "browser-build", "as-is"]) {
    const group = report.packages.filter((entry) => entry.runs === runs);
    // Small packages that run as they are share one line.
    const small = runs === "as-is" ? group.filter((entry) => entry.bytes < 20_000) : [];
    lines.push(`${runs} (${group.length}):`);
    for (const entry of group.filter((candidate) => !small.includes(candidate))) {
      const from = entry.firstPartyImporters.map(short);
      const where = entry.reachedFromCore ? "core" : `off only (${entry.importerCapabilities.join(", ")})`;
      const via = entry.viaPackages.length > 0 ? ` via ${listed(entry.viaPackages, 3)};` : "";
      const node = entry.nodeBuiltins.length > 0 ? ` needs ${listed(entry.nodeBuiltins, 6)};` : "";
      lines.push(
        `    ${entry.name}@${entry.version} ${kilobytes(entry.bytes)} [${where}];${node}${via} from ${listed(from, 3)}`,
      );
    }
    if (small.length > 0) {
      lines.push(`    and ${small.length} smaller packages: ${small.map((entry) => entry.name).join(", ")}`);
    }
  }
  if (report.unresolved.length > 0) {
    lines.push(
      `not installed: ${report.unresolved.map((entry) => `${entry.specifier} (from ${entry.importer})`).join(", ")}`,
    );
  }

  section("d. Node globals outside platform/");
  lines.push(
    `Uses: ${countList(report.nodeGlobals.counts)}; behind typeof: ${countList(report.nodeGlobals.guardedByTypeof) || "none"}.`,
    `Supplied by the switch: ${report.nodeGlobals.supplied.join(", ") || "none"}; uses of the others: ` +
      `${countList(report.nodeGlobals.notSupplied) || "none"}.`,
  );
  for (const entry of report.nodeGlobals.files.slice(0, 15)) {
    const off = entry.offCapability ? ` [off: ${entry.offCapability}]` : "";
    lines.push(`    ${entry.total} ${short(entry.file)}${off} (${countList(entry.counts)})`);
  }
  const { timerHandles } = report.nodeGlobals;
  lines.push(
    `Calls of a timer handle's unref(), ref(), hasRef() or refresh(): ${report.totals.timerHandleCalls}; ` +
      (timerHandles.supplied
        ? "the switch supplies setTimeout and setInterval with Node's handles."
        : "a timer in a page is a number, so each throws."),
  );
  for (const entry of timerHandles.files.slice(0, 15)) {
    const off = entry.offCapability ? ` [off: ${entry.offCapability}]` : "";
    lines.push(`    ${entry.calls} ${short(entry.file)}${off}`);
  }

  section("e. Code loading a page cannot do as is");
  for (const entry of report.codeLoading.firstParty) {
    const off = entry.offCapability ? ` [off: ${entry.offCapability}]` : "";
    const where = entry.line ? `:${entry.line}` : "";
    lines.push(`    ${short(entry.file)}${where}${off}: ${entry.kind}${entry.text ? ` (${entry.text})` : ""}`);
  }
  for (const entry of report.codeLoading.packages) {
    const parts = [...entry.builtins];
    if (entry.newFunction > 0) parts.push(`new Function x${entry.newFunction}`);
    if (entry.eval > 0) parts.push(`eval( x${entry.eval}`);
    lines.push(`    package ${entry.package}${entry.reachedFromCore ? "" : " [off only]"}: ${parts.join(", ")}`);
  }
  for (const warning of report.codeLoading.bundlerWarnings) lines.push(`    esbuild: ${warning.file}: ${warning.text}`);

  section("f. Bundle size");
  lines.push(
    `${megabytes(report.bundle.minifiedBytes)} minified, ${megabytes(report.bundle.gzipBytes)} gzip. Largest:`,
  );
  for (const { name, bytes } of report.bundle.largest) lines.push(`    ${kilobytes(bytes)} ${name}`);

  section("Capabilities a phone switches off");
  for (const capability of report.offOnPhone) {
    const from = sorted(new Set(capability.seams.map((seam) => short(seam.from))));
    lines.push(
      `${capability.label} (${capability.id}): switching it off alone saves ${megabytes(capability.bytesSaved)}; ` +
        `with every capability off, the bundle loses ${capability.filesDropped} of its files; ` +
        `${counted(capability.seams.length, "import")} from core files: ${listed(from, 8) || "none"}`,
    );
  }
  lines.push("", `Probe took ${report.elapsedMs} ms.`);
  return lines.join("\n");
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  const args = process.argv.slice(2);
  const outAt = args.indexOf("--out");
  const report = await probeWebCore();
  if (outAt >= 0 && args[outAt + 1]) writeFileSync(args[outAt + 1], `${JSON.stringify(report, null, 2)}\n`, "utf8");
  console.log(args.includes("--json") ? JSON.stringify(report, null, 2) : formatSummary(report));
}
