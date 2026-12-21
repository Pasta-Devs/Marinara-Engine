// The phone build's switch (#11270). A phone runs the server's core in a web view's worker, with no Node, and the build
// swaps code for it instead of editing the code. This esbuild plugin does the swapping; the web core probe uses it now,
// and the phone build will:
// - an import that resolves to packages/server/src/platform/<path> goes to packages/server/src/platform-web/<path> when
//   that file exists. A web version may still import its own Node module, to build on its portable parts;
// - a Node built-in, with or without the node: prefix, goes to platform-web/node/<name>.ts when that file exists.
//   Without one, a package may still bring its own browser version of a built-in it names without the prefix;
// - the packages a phone never loads (NODE_ONLY_PACKAGES) go to a stub that throws when it is loaded, the error a
//   missing optional package gives, so a caller that copes with a missing package copes on a phone;
// - the exports of platform-web/node/globals.ts take the place of the Node globals of the same names in every bundled
//   file, which esbuild calls injecting.
// Anything else from platform/ and Node is missing. In "probe" mode it is recorded and left out of the bundle, which
// goes on; in "build" mode the build fails with the full list. A web version or stand-in that lacks a name its importer
// asks for is missing too: esbuild refuses the bundle for it, and bundleWithSwitch records it in probe mode.
// A later slice adds a web version or a stand-in as a file in platform-web/ and changes nothing here.
import { existsSync, readFileSync, realpathSync } from "node:fs";
import { builtinModules } from "node:module";
import { isAbsolute, join, relative, resolve, sep } from "node:path";
import { build } from "esbuild";
import ts from "typescript";

export const PLATFORM = "packages/server/src/platform/";
export const PLATFORM_WEB = "packages/server/src/platform-web/";
export const STAND_INS = `${PLATFORM_WEB}node/`;
export const GLOBALS = `${STAND_INS}globals.ts`;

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
const BUILTIN_FILTER = new RegExp(`^(?:node:(?:${BUILTIN_NAMES.join("|")})|${BARE_BUILTINS.join("|")})$`);
const NODE_ONLY_FILTER = new RegExp(`^(?:${NODE_ONLY_PACKAGES.map(escape).join("|")})(?:/.*)?$`);
const STUB = "node-only-package";
const SKIP = "webCoreSwitchSkip";
const toPosix = (path) => path.split(sep).join("/");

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
  return names.sort();
}

/**
 * The switch for a repository at `root`. `mode` is "probe" or "build" (see the top of this file). `cut` maps
 * "importer\0target" to the names `target` lacks, so that importer's import of it counts as missing; bundleWithSwitch
 * fills it. Returns the plugin and what it found, with repository-relative "/" paths:
 * - webVersions: { importer, specifier, module, webVersion }, platform imports swapped for their web version;
 * - standIns: { importer, specifier, builtin, standIn }, Node built-ins swapped for their stand-in;
 * - nodeOnlyPackages: { importer, package, kind }, imports of a package a phone never loads, kind as esbuild names it;
 * - missing: { kind: "platform" | "builtin", module, importer, specifier }, and `names` and `file` when the web version
 *   or stand-in `file` exists but lacks those names;
 * - globals: { file, names }, the Node globals supplied.
 */
export function webCoreSwitch({ root: givenRoot, mode = "build", cut = new Map() }) {
  // esbuild names files by their real path, so a root behind a link (macOS's /var) is resolved first.
  const root = realpathSync.native(givenRoot);
  const platformDir = join(root, PLATFORM);
  const webDir = join(root, PLATFORM_WEB);
  const globalsFile = join(root, GLOBALS);
  const rel = (path) => (isAbsolute(path) ? toPosix(relative(root, path)) : path);
  const found = {
    webVersions: [],
    standIns: [],
    nodeOnlyPackages: [],
    missing: [],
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
      if (existsSync(globalsFile)) {
        switcher.initialOptions.inject = [...(switcher.initialOptions.inject ?? []), globalsFile];
      }

      switcher.onResolve({ filter: NODE_ONLY_FILTER }, (args) => {
        const name = NODE_ONLY_PACKAGES.find((entry) => args.path === entry || args.path.startsWith(`${entry}/`));
        found.nodeOnlyPackages.push({ importer: rel(args.importer), package: name, kind: args.kind });
        return { path: name, namespace: STUB };
      });
      // A CommonJS module, so a static import of a name from it still bundles and fails only when it runs.
      switcher.onLoad({ filter: /.*/, namespace: STUB }, (args) => ({
        contents:
          `throw Object.assign(new Error(${JSON.stringify(`Cannot find package '${args.path}': the phone build leaves it out`)}), ` +
          `{ code: "ERR_MODULE_NOT_FOUND" });\nmodule.exports = {};\n`,
        loader: "js",
      }));

      switcher.onResolve({ filter: BUILTIN_FILTER }, async (args) => {
        if (args.pluginData?.[SKIP]) return undefined;
        const name = args.path.replace(/^node:/u, "");
        const builtin = `node:${name}`;
        const importer = rel(args.importer);
        const standIn = sourceFile(join(root, STAND_INS, name));
        if (standIn && !isCut(importer, standIn)) {
          found.standIns.push({ importer, specifier: args.path, builtin, standIn: rel(standIn) });
          return { path: standIn };
        }
        if (!standIn && !args.path.startsWith("node:")) {
          const { errors } = await switcher.resolve(args.path, {
            kind: args.kind,
            importer: args.importer,
            resolveDir: args.resolveDir,
            pluginData: { [SKIP]: true },
          });
          if (errors.length === 0) return undefined;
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
        if (webVersion && !isCut(importer, webVersion)) {
          found.webVersions.push({ importer, specifier: args.path, module: rel(module), webVersion: rel(webVersion) });
          return { path: webVersion };
        }
        return missing("platform", rel(module), importer, args.path, webVersion && rel(webVersion));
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
 * bundles. Returns esbuild's result and what the switch found.
 */
export async function bundleWithSwitch(options, { root, mode = "build" }) {
  const cut = new Map();
  for (let pass = 1; ; pass += 1) {
    const { plugin, found } = webCoreSwitch({ root, mode, cut });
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
