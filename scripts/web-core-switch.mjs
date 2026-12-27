// The phone build's switch (#11270). A phone runs the server's core in a web view's worker, with no Node, and the build
// swaps code for it instead of editing the code. This esbuild plugin does the swapping, for
// scripts/build-web-core.mjs and for the regressions that bundle parts of the core:
// - an import that resolves to packages/server/src/platform/<path> goes to packages/server/src/platform-web/<path> when
//   that file exists. A web version may still import its own Node module, to build on its portable parts. A module
//   named in platform-web/runs-unchanged.txt is bundled as it is: its Node built-ins go to the stand-ins below;
// - a Node built-in, with or without the node: prefix, goes to platform-web/node/<name>.ts when that file exists.
//   Without one, a package may still bring its own browser version of a built-in it names without the prefix;
// - the packages a phone never loads (NODE_ONLY_PACKAGES) go to a stub that throws when it is loaded, the error a
//   missing optional package gives, so a caller that copes with a missing package copes on a phone;
// - the exports of platform-web/node/globals.ts take the place of the Node globals of the same names in every bundled
//   file, which esbuild calls injecting;
// - when platform-web/async-frame.ts exists, a value kept in an async context follows its call path as it does on
//   Node (see that file): every async function, async generator and for await in the bundle, packages included, is
//   lowered to generators, so no await is the engine's own; a banner at the top of the bundle declares the bundle's own
//   Promise, which async-frame.ts sets, so esbuild's helpers for the lowering use it too (they never see injected
//   names); and the receiver of every then(), catch() and finally() call is put through async-frame.ts's promiseOf, for
//   promises the browser made. The bundle must be one ES module, so that the banner's names are the module's own and
//   not the page's: the switch refuses another format and code splitting;
// - import.meta.url in a file of the repository (not in node_modules) reads as that file's place in the phone's own
//   tree, a file URL of its repository-relative path under "/" (file:///packages/server/src/db/seed.ts), where
//   platform-web/env.ts puts the repository and the data folder. In one bundle every file would otherwise read the
//   bundle's own address, which no stand-in turns into a path.
// Anything else from platform/ and Node is missing. In "probe" mode it is recorded and left out of the bundle, which
// goes on; in "build" mode the build fails with the full list, unless the build names the module as left out for now
// (`leftOut`), when every export of it throws on use. A web version or stand-in that lacks a name its importer
// asks for is missing too: esbuild refuses the bundle for it, and bundleWithSwitch records it in probe mode.
// A later slice adds a web version or a stand-in as a file in platform-web/ and changes nothing here.
import { existsSync, readFileSync, realpathSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { builtinModules } from "node:module";
import { extname, isAbsolute, join, relative, resolve, sep } from "node:path";
import { build } from "esbuild";
import ts from "typescript";

export const PLATFORM = "packages/server/src/platform/";
export const PLATFORM_WEB = "packages/server/src/platform-web/";
export const STAND_INS = `${PLATFORM_WEB}node/`;
export const GLOBALS = `${STAND_INS}globals.ts`;
export const ASYNC_FRAME = `${PLATFORM_WEB}async-frame.ts`;
export const RUNS_UNCHANGED = `${PLATFORM_WEB}runs-unchanged.txt`;

/**
 * The platform modules the phone build runs as they are, as paths relative to platform/ ("files.ts"), read from
 * platform-web/runs-unchanged.txt under `root`: one per line, "#" starts a comment. Throws for a listed module that is
 * missing or has a web version, since the list would then say something untrue.
 */
export function modulesRunningUnchanged(root) {
  const listFile = join(root, RUNS_UNCHANGED);
  if (!existsSync(listFile)) return [];
  const modules = readFileSync(listFile, "utf8")
    .split(/\r?\n/u)
    .map((line) => line.replace(/#.*$/u, "").trim())
    .filter(Boolean);
  for (const module of modules) {
    if (!existsSync(join(root, PLATFORM, module)))
      throw new Error(`${RUNS_UNCHANGED}: ${module} is not in ${PLATFORM}`);
    if (sourceFile(join(root, PLATFORM_WEB, module.replace(/\.[cm]?[jt]sx?$/u, "")))) {
      throw new Error(`${RUNS_UNCHANGED}: ${module} has a web version in ${PLATFORM_WEB}; take it off the list`);
    }
  }
  return modules;
}

/**
 * Packages a phone never loads, though the core reaches them through dynamic imports. Each caller already treats a
 * failed load as "not available": utils/sharp.ts returns null, as on Termux; the Claude (Subscription) provider and its
 * connection test report the error; Professor Mari's pi runtime fails the run, which her workspace agent catches.
 */
export const NODE_ONLY_PACKAGES = [
  "sharp",
  "@anthropic-ai/claude-agent-sdk",
  "@earendil-works/pi-coding-agent",
  "@earendil-works/pi-ai",
];

const SOURCE_EXTENSIONS = [".ts", ".tsx", ".mts", ".js", ".mjs"];
const escape = (text) => text.replace(/[.*+?^${}()|[\]\\/]/gu, "\\$&");
const BUILTIN_NAMES = builtinModules.map((name) => escape(name.replace(/^node:/u, "")));
// Some built-ins, node:test and node:sqlite among them, exist only with the prefix.
const BARE_BUILTINS = builtinModules.filter((name) => !name.startsWith("node:")).map(escape);
// esbuild runs plugin filters as Go regular expressions, which take no flags.
export const BUILTIN_FILTER = new RegExp(`^(?:node:(?:${BUILTIN_NAMES.join("|")})|${BARE_BUILTINS.join("|")})$`);
export const NODE_ONLY_FILTER = new RegExp(`^(?:${NODE_ONLY_PACKAGES.map(escape).join("|")})(?:/.*)?$`);
const STUB = "node-only-package";
const LEFT_OUT = "left-out-of-build";
/** What the switch writes itself in place of a module: esbuild names each "<namespace>:<what it stands for>". */
export const SWITCH_NAMESPACES = [STUB, LEFT_OUT];
const SKIP = "webCoreSwitchSkip";
const toPosix = (path) => path.split(sep).join("/");

// The bundle's own Promise and promiseOf, module names that async-frame.ts sets while it loads. Until then they are
// the page's Promise and nothing.
const ASYNC_CONTEXT_BANNER =
  "let Promise = globalThis.Promise, __webCorePromiseOf = (value) => value;\n" +
  "const __webCoreAsyncContext = (own, receiver) => { Promise = own; __webCorePromiseOf = receiver; };";
/** esbuild's `supported` entries that lower async functions, async generators and for await to generators. */
export const LOWERED = { "async-await": false, "async-generator": false, "for-await": false };
const PROMISE_METHODS = new Set(["then", "catch", "finally"]);
// A quick look for a call that may need promiseOf, before the file is parsed.
const PROMISE_CALL = /\.\s*(?:then|catch|finally)\b|\[\s*["'`](?:then|catch|finally)["'`]/u;
// The parse also reads such a call with comments before the name, or with an escape in the name or string key. In a
// file with a comment right after a "." or "[", a "\u" escape, or a string key with an escape, a second look takes the
// name or key after the end of a comment or at the start of a line, and an escaped one. Both run in linear time.
const MAY_BE_ODD = /[.[]\s*\/[*/]|\\u|\[\s*["'`][a-z]*\\/u;
const ODD_PROMISE_CALL =
  /(?:\*\/|^)[^\S\r\n\u2028\u2029]*(?:(?:then|catch|finally)\b|[a-z]*\\u|["'`](?:(?:then|catch|finally)["'`]|[a-z]*\\))|\.\s*[a-z]*\\u|\[\s*["'`][a-z]*\\/mu;
const LOADERS = { ".ts": "ts", ".mts": "ts", ".cts": "ts", ".tsx": "tsx", ".jsx": "jsx" };
const SCRIPT_KINDS = { ts: ts.ScriptKind.TS, tsx: ts.ScriptKind.TSX, jsx: ts.ScriptKind.JSX, js: ts.ScriptKind.JS };

/**
 * `text` with the receiver of every then(), catch() and finally() call put through __webCorePromiseOf, so a promise
 * the browser made carries the async context too (see platform-web/async-frame.ts): `p.then(f)` becomes
 * `__webCorePromiseOf(p).then(f)`, and `a?.b.then(f)` becomes `__webCorePromiseOf(a?.b)?.then(f)`, which still ends
 * the chain early when `a` is missing. That last form also answers undefined where the original would throw because
 * `a.b` itself is missing, which type-checked code cannot reach. `super.then()` is left alone. Throws when TypeScript
 * cannot parse the file, since a call it misses would lose the context without a sign.
 */
export function carryPromiseCalls(text, path, loader = "js") {
  if (!PROMISE_CALL.test(text) && !(MAY_BE_ODD.test(text) && ODD_PROMISE_CALL.test(text))) return text;
  const source = ts.createSourceFile(path, text, ts.ScriptTarget.Latest, false, SCRIPT_KINDS[loader]);
  if (source.parseDiagnostics.length > 0) {
    const [first] = source.parseDiagnostics;
    throw new Error(`${path}: TypeScript cannot parse it to carry the async context: ${first.messageText}`);
  }
  // Insertions in text order; at one position a ")" comes before a "?", and an opening call never shares one.
  const insertions = [];
  const visit = (node) => {
    if (ts.isCallExpression(node)) {
      const callee = node.expression;
      const method = ts.isPropertyAccessExpression(callee)
        ? callee.name.text
        : ts.isElementAccessExpression(callee) && ts.isStringLiteralLike(callee.argumentExpression)
          ? callee.argumentExpression.text
          : null;
      const receiver = method && PROMISE_METHODS.has(method) ? callee.expression : null;
      if (receiver && receiver.kind !== ts.SyntaxKind.SuperKeyword) {
        insertions.push({ at: receiver.getStart(source), order: 2, text: "__webCorePromiseOf(" });
        insertions.push({ at: receiver.end, order: 0, text: ")" });
        // Inside an optional chain that goes on through the call, the wrapped receiver keeps the chain's early end.
        if (callee.flags & ts.NodeFlags.OptionalChain && !callee.questionDotToken) {
          const dot = ts.skipTrivia(text, receiver.end);
          insertions.push({ at: dot, order: 1, text: ts.isPropertyAccessExpression(callee) ? "?" : "?." });
        }
      }
    }
    ts.forEachChild(node, visit);
  };
  visit(source);
  if (insertions.length === 0) return text;
  insertions.sort((a, b) => a.at - b.at || a.order - b.order);
  let carried = "";
  let from = 0;
  for (const { at, text: inserted } of insertions) {
    carried += text.slice(from, at) + inserted;
    from = at;
  }
  return carried + text.slice(from);
}

/**
 * `text` with each `import.meta.url` replaced by `url`, the file's own place in the phone's tree. Read from the syntax
 * tree, so a comment or a string that spells it is left alone, and so is `import.meta` used any other way.
 */
export function placeModuleUrl(text, path, url, loader = "js") {
  if (!text.includes("import.meta")) return text;
  const source = ts.createSourceFile(path, text, ts.ScriptTarget.Latest, false, SCRIPT_KINDS[loader]);
  const places = [];
  const visit = (node) => {
    const meta =
      (ts.isPropertyAccessExpression(node) && node.name.text === "url") ||
      (ts.isElementAccessExpression(node) &&
        ts.isStringLiteralLike(node.argumentExpression) &&
        node.argumentExpression.text === "url");
    if (meta && ts.isMetaProperty(node.expression) && node.expression.keywordToken === ts.SyntaxKind.ImportKeyword) {
      places.push([node.getStart(source), node.end]);
      return;
    }
    ts.forEachChild(node, visit);
  };
  visit(source);
  let placed = "";
  let from = 0;
  for (const [start, end] of places) {
    placed += `${text.slice(from, start)}${sourceString(url)}`;
    from = end;
  }
  return placed + text.slice(from);
}

const IDENTIFIER = /^[A-Za-z_$][\w$]*$/u;
const UNSAFE_IN_SOURCE = {
  "<": "\\u003C",
  ">": "\\u003E",
  "/": "\\u002F",
  "\u2028": "\\u2028",
  "\u2029": "\\u2029",
};

/** `value` as a JavaScript string literal for generated code: JSON's quoting, with what could end a script escaped. */
const sourceString = (value) =>
  JSON.stringify(String(value)).replace(/[<>/\u2028\u2029]/gu, (char) => UNSAFE_IN_SOURCE[char]);

/** A repository-relative "/" path as a file URL under the phone tree's root, "/". */
export const phoneFileUrl = (relativePath) => `file:///${relativePath.split("/").map(encodeURIComponent).join("/")}`;

/** The source file a path names without its extension, or a folder's index file, or null. */
function sourceFile(stem) {
  const candidates = [
    ...SOURCE_EXTENSIONS.map((extension) => stem + extension),
    ...SOURCE_EXTENSIONS.map((extension) => join(stem, `index${extension}`)),
  ];
  return candidates.find((candidate) => existsSync(candidate)) ?? null;
}

/** The names a module exports as values, read from its syntax tree: declarations and `export { ... }` lists. */
export function exportedNames(file) {
  const source = ts.createSourceFile(file, readFileSync(file, "utf8"), ts.ScriptTarget.Latest);
  const names = [];
  for (const statement of source.statements) {
    const exported = statement.modifiers?.some((modifier) => modifier.kind === ts.SyntaxKind.ExportKeyword);
    if (exported && ts.isVariableStatement(statement)) {
      for (const declaration of statement.declarationList.declarations) names.push(declaration.name.getText(source));
    } else if (exported && (ts.isFunctionDeclaration(statement) || ts.isClassDeclaration(statement))) {
      const isDefault = statement.modifiers.some((modifier) => modifier.kind === ts.SyntaxKind.DefaultKeyword);
      names.push(isDefault ? "default" : statement.name.text);
    } else if (ts.isExportAssignment(statement)) {
      names.push("default");
    } else if (ts.isExportDeclaration(statement) && !statement.isTypeOnly && statement.exportClause) {
      if (ts.isNamedExports(statement.exportClause)) {
        for (const element of statement.exportClause.elements) if (!element.isTypeOnly) names.push(element.name.text);
      }
    }
  }
  // An overloaded function declares its name once per signature.
  return [...new Set(names)].sort();
}

/**
 * Where phone code gets the Node built-in `args` (an esbuild onResolve call) names, or null for the call this rule
 * makes itself: `standIn`, the file that stands in for it, or `ownVersion`, when a package names it without the prefix
 * and brings its own browser version. With neither, a phone has none.
 */
export async function resolveBuiltin(bundler, root, args) {
  if (args.pluginData?.[SKIP]) return null;
  const name = args.path.replace(/^node:/u, "");
  const standIn = sourceFile(join(root, STAND_INS, name));
  let ownVersion = false;
  if (!standIn && !args.path.startsWith("node:")) {
    const { errors } = await bundler.resolve(args.path, {
      kind: args.kind,
      importer: args.importer,
      resolveDir: args.resolveDir,
      pluginData: { [SKIP]: true },
    });
    ownVersion = errors.length === 0;
  }
  return { builtin: `node:${name}`, standIn, ownVersion };
}

/**
 * The switch for a repository at `root`. `mode` is "probe" or "build" (see the top of this file). `cut` maps
 * "importer\0target" to the names `target` lacks, so that importer's import of it counts as missing; bundleWithSwitch
 * fills it. `rewrite(text, path)` changes a source file before the switch reads it, since a file has one loader.
 * `leftOut` maps a platform module with no web version yet ("backup/stored-zip.ts", relative to platform/) to why a
 * build leaves it out: its import goes to a module whose every export throws, naming the module and the reason, when it
 * is called, read or built on, so the bundle builds and any use fails loudly. Returns the plugin and what it found, with
 * repository-relative "/" paths:
 * - webVersions: { importer, specifier, module, webVersion }, platform imports swapped for their web version;
 * - unchanged: { importer, specifier, module }, imports of a platform module that runs as it is (runs-unchanged.txt);
 * - standIns: { importer, specifier, builtin, standIn }, Node built-ins swapped for their stand-in;
 * - nodeOnlyPackages: { importer, package, kind }, imports of a package a phone never loads, kind as esbuild names it;
 * - missing: { kind: "platform" | "builtin", module, importer, specifier }, and `names` and `file` when the web version
 *   or stand-in `file` exists but lacks those names;
 * - leftOut: { importer, specifier, module }, imports of a module `leftOut` names;
 * - globals: { file, names }, the Node globals supplied.
 */
export function webCoreSwitch({ root: givenRoot, mode = "build", cut = new Map(), rewrite, leftOut = {} }) {
  // esbuild names files by their real path, so a root behind a link (macOS's /var) is resolved first.
  const root = realpathSync.native(givenRoot);
  const platformDir = join(root, PLATFORM);
  const webDir = join(root, PLATFORM_WEB);
  const globalsFile = join(root, GLOBALS);
  const asyncFrameFile = join(root, ASYNC_FRAME);
  const carrying = existsSync(asyncFrameFile);
  const rel = (path) => (isAbsolute(path) ? toPosix(relative(root, path)) : path);
  const unchanged = new Set(modulesRunningUnchanged(root).map((module) => join(platformDir, module)));
  const found = {
    webVersions: [],
    unchanged: [],
    standIns: [],
    nodeOnlyPackages: [],
    missing: [],
    leftOut: [],
    globals: { file: GLOBALS, names: existsSync(globalsFile) ? exportedNames(globalsFile) : [] },
  };
  const seen = new Set();
  const missing = (kind, module, importer, specifier, target) => {
    const names = target ? cut.get(`${importer}\0${target}`) : undefined;
    if (!seen.has(`${module}\0${importer}\0${specifier}`)) {
      seen.add(`${module}\0${importer}\0${specifier}`);
      found.missing.push({ kind, module, importer, specifier, ...(names ? { names, file: target } : {}) });
    }
    return { path: kind === "platform" ? `platform:${module}` : module, external: true };
  };
  const isCut = (importer, target) => cut.has(`${importer}\0${rel(target)}`);

  const plugin = {
    name: "web-core-switch",
    setup(switcher) {
      const options = switcher.initialOptions;
      if (existsSync(globalsFile)) {
        options.inject = [...(options.inject ?? []), globalsFile];
      }
      if (carrying) {
        if (options.format !== "esm" || options.splitting) {
          throw new Error("The phone build's async context needs one ES module: format esm, without splitting.");
        }
        options.supported = { ...options.supported, ...LOWERED };
        options.banner = {
          ...options.banner,
          js: [ASYNC_CONTEXT_BANNER, options.banner?.js].filter(Boolean).join("\n"),
        };
        // Loaded first, so the bundle's Promise is set before any other file's code runs.
        options.inject = [asyncFrameFile, ...(options.inject ?? [])];
      }
      switcher.onLoad({ filter: /\.[cm]?[jt]sx?$/, namespace: "file" }, async (args) => {
        const original = await readFile(args.path, "utf8");
        const loader = options.loader?.[extname(args.path)] ?? LOADERS[extname(args.path)] ?? "js";
        let text = rewrite ? rewrite(original, args.path) : original;
        const ownFile = !relative(root, args.path).startsWith("..") && !args.path.split(sep).includes("node_modules");
        if (ownFile) text = placeModuleUrl(text, rel(args.path), phoneFileUrl(rel(args.path)), loader);
        if (carrying && args.path !== asyncFrameFile) text = carryPromiseCalls(text, rel(args.path), loader);
        return text === original ? undefined : { contents: text, loader };
      });

      switcher.onResolve({ filter: NODE_ONLY_FILTER }, (args) => {
        const name = NODE_ONLY_PACKAGES.find((entry) => args.path === entry || args.path.startsWith(`${entry}/`));
        found.nodeOnlyPackages.push({ importer: rel(args.importer), package: name, kind: args.kind });
        return { path: name, namespace: STUB };
      });
      // A CommonJS module, so a static import of a name from it still bundles and fails only when it runs.
      switcher.onLoad({ filter: /.*/, namespace: STUB }, (args) => ({
        contents:
          `throw Object.assign(new Error(${sourceString(`Cannot find package '${args.path}': the phone build leaves it out`)}), ` +
          `{ code: "ERR_MODULE_NOT_FOUND" });\nmodule.exports = {};\n`,
        loader: "js",
      }));

      switcher.onResolve({ filter: BUILTIN_FILTER }, async (args) => {
        const target = await resolveBuiltin(switcher, root, args);
        if (!target || target.ownVersion) return undefined;
        const { builtin, standIn } = target;
        const importer = rel(args.importer);
        if (standIn && !isCut(importer, standIn)) {
          found.standIns.push({ importer, specifier: args.path, builtin, standIn: rel(standIn) });
          return { path: standIn };
        }
        return missing("builtin", builtin, importer, args.path, standIn && rel(standIn));
      });

      switcher.onResolve({ filter: /^\.\.?\// }, (args) => {
        if (args.namespace === STUB || args.importer.split(sep).includes("node_modules")) return undefined;
        const target = resolve(args.resolveDir, args.path);
        if (!target.startsWith(platformDir)) return undefined;
        const stem = target.slice(platformDir.length).replace(/\.[cm]?[jt]sx?$/u, "");
        const module = sourceFile(join(platformDir, stem));
        if (!module) return undefined;
        const webVersion = sourceFile(join(webDir, stem));
        // A web version that builds on its own Node module gets that module.
        if (webVersion === args.importer) return undefined;
        const importer = rel(args.importer);
        if (unchanged.has(module)) {
          found.unchanged.push({ importer, specifier: args.path, module: rel(module) });
          return undefined;
        }
        if (webVersion && !isCut(importer, webVersion)) {
          found.webVersions.push({ importer, specifier: args.path, module: rel(module), webVersion: rel(webVersion) });
          return { path: webVersion };
        }
        const leftOutAs = toPosix(relative(platformDir, module));
        if (!webVersion && Object.hasOwn(leftOut, leftOutAs)) {
          found.leftOut.push({ importer, specifier: args.path, module: rel(module) });
          return { path: module, namespace: LEFT_OUT, pluginData: { reason: leftOut[leftOutAs] } };
        }
        return missing("platform", rel(module), importer, args.path, webVersion && rel(webVersion));
      });
      switcher.onLoad({ filter: /.*/, namespace: LEFT_OUT }, (args) => {
        const module = rel(args.path);
        const why = `is not in the phone build yet (${args.pluginData.reason})`;
        return {
          contents: [
            `const leftOut = (name) => { const refuse = () => { throw new Error(name + ${sourceString(` from ${module} ${why}`)}); };`,
            "  return new Proxy(function () {}, { apply: refuse, construct: refuse, get: refuse, has: refuse }); };",
            ...exportedNames(args.path).map((name) => {
              if (name === "default") return 'export default leftOut("default");';
              if (!IDENTIFIER.test(name))
                throw new Error(`${module} exports ${sourceString(name)}, which is no identifier`);
              return `export const ${name} = leftOut(${sourceString(name)});`;
            }),
          ].join("\n"),
          loader: "js",
        };
      });

      switcher.onEnd(() => {
        if (mode !== "build" || found.missing.length === 0) return undefined;
        return { errors: found.missing.map((entry) => ({ text: describeMissing(entry) })) };
      });
    },
  };
  return { plugin, found };
}

/** One line on what is missing for the phone build. */
export function describeMissing({ kind, module, importer, names }) {
  const what = kind === "platform" ? "no web version in platform-web/" : "no stand-in in platform-web/node/";
  const lacks = names ? `its web version or stand-in lacks ${names.join(", ")}` : what;
  return `${module} (imported by ${importer}): ${lacks}`;
}

// esbuild's words for an import of a name the module does not export.
const NAME_MISS = /^No matching export in "(.+)" for import "(.+)"$/u;

/**
 * esbuild's build() with the switch in front of `options.plugins`, run from `root`. In probe mode, an import of a name
 * a web version or stand-in lacks is recorded as missing and the bundle is made again without that import, until it
 * bundles. `rewrite` and `leftOut` go to the switch. Returns esbuild's result and what the switch found.
 */
export async function bundleWithSwitch(options, { root, mode = "build", rewrite, leftOut }) {
  const cut = new Map();
  for (let pass = 1; ; pass += 1) {
    const { plugin, found } = webCoreSwitch({ root, mode, cut, rewrite, leftOut });
    try {
      const result = await build({ ...options, absWorkingDir: root, plugins: [plugin, ...(options.plugins ?? [])] });
      return { result, found };
    } catch (error) {
      const misses = (error.errors ?? []).map((message) => ({ message, match: NAME_MISS.exec(message.text) }));
      const unexpected = misses.some(({ message, match }) => !match || !message.location);
      if (mode !== "probe" || pass > 10 || misses.length === 0 || unexpected) throw error;
      for (const { message, match } of misses) {
        const key = `${toPosix(message.location.file)}\0${toPosix(match[1])}`;
        cut.set(key, [...new Set([...(cut.get(key) ?? []), match[2]])].sort());
      }
    }
  }
}
