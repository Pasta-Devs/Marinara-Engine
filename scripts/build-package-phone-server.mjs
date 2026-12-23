// Builds a capability package's phone server file (#11270): the file `entrypoints.phoneServer` names, made from the same
// source as `entrypoints.server`. A phone runs the Engine's core in a web view's worker with no Node, which cannot load
// a package's server.mjs: it has no node_modules, and code that awaits with the browser's own await loses the async
// context the Engine keeps (a chat lock the package holds, a storage transaction). As a command, or as a function a
// package repository's build imports from an Engine checkout:
//   node scripts/build-package-phone-server.mjs <server entry> [--out <file>]   (default: phone-server.js beside it)
// The file is one script with no import, run with new Function by platform-web/capability-runtime-snapshots.ts, which
// passes these names in: module, exports, require (Node's built-ins, from platform-web/node/), Promise and
// __webCorePromiseOf (platform-web/async-frame.ts), __webCorePackageUrl (what import.meta.url reads) and every export of
// platform-web/node/globals.ts. A file built today runs on later Engines, so a name may be added there and none removed.
// It is made with the phone bundle's own pieces (web-core-switch.mjs): the same lowering, the same promise calls and the
// same rule for Node's built-ins. Every other import is bundled in, from the package's own node_modules or, as on a
// computer, the Engine's.
import { realpathSync, writeFileSync } from "node:fs";
import { dirname, isAbsolute, join, relative, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { gzipSync } from "node:zlib";
import { build } from "esbuild";
import {
  BUILTIN_FILTER,
  carryPromiseCalls,
  describeMissing,
  exportedNames,
  GLOBALS,
  LOWERED,
  NODE_ONLY_FILTER,
  resolveBuiltin,
} from "./web-core-switch.mjs";

const repositoryRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const BUILTIN = "node-built-in";
/** What the loader calls the package's own address; import.meta.url reads it. */
const PACKAGE_URL = "__webCorePackageUrl";

// esbuild reports these at a level it hides, or not as errors, and each leaves code in the file that cannot run there.
const LEFT_IN = {
  "unsupported-dynamic-import": "an import() of something the build cannot see, so it is not bundled",
  "unsupported-require-call": "a require() of something the build cannot see, so it is not bundled",
  "indirect-require": "a require passed on as a value, so what it loads is not bundled",
  "require-resolve-not-external": "require.resolve(), which a phone cannot answer",
  "empty-import-meta": "import.meta, of which a phone has only import.meta.url",
};
const UNDEFINED_IMPORT = "import-is-undefined";
const UNRESOLVED = /^Could not resolve "(.+)"$/u;
const NAME_MISS = new RegExp(
  `^(?:No matching export in "${BUILTIN}:(.+)" for import "(.+)"|` +
    `Import "(.+)" will always be undefined because there is no matching export in "${BUILTIN}:(.+)")$`,
  "u",
);

/**
 * The phone server file for the package server at `entry`: `text`, and `builtins`, the Node built-ins it asks the phone
 * for. `options` go to esbuild (alias, nodePaths, plugins, define, minify, absWorkingDir), which the entry's own build
 * needs too. Throws an error whose `problems` name everything in the package a phone cannot run, each with the file
 * that has it.
 * ponytail: a name is checked against its stand-in when it is imported, not when it is read from a default import or
 * from what require() returns; there the phone answers undefined, or names it when the package runs. Upgrade path: read
 * those members from the syntax tree here too.
 */
export async function buildPackagePhoneServer({ entry, ...options }) {
  // esbuild names files by their real path, so a folder behind a link (macOS's /var) is resolved first.
  const cwd = realpathSync.native(options.absWorkingDir ?? process.cwd());
  const server = realpathSync.native(resolve(cwd, entry));
  const problems = new Set();
  const builtins = new Set();
  const shown = (path) => (isAbsolute(path) ? relative(cwd, path) : path).replaceAll("\\", "/");
  const at = (message) => (message.location ? `${message.location.file}:${message.location.line}: ` : "");
  const supplied = ["Promise", ...exportedNames(join(repositoryRoot, GLOBALS))];

  // What an earlier run found, set aside so that the next one goes on to what esbuild checks after it.
  const lackedNames = new Map();
  const unresolved = new Set(options.external);
  const reported = new Set();
  let lowered = true;

  const plugin = {
    name: "package-phone-server",
    setup(bundler) {
      bundler.onResolve({ filter: NODE_ONLY_FILTER }, (args) => {
        problems.add(`${args.path} (imported by ${shown(args.importer)}): a phone never loads this package`);
        return { path: args.path, external: true };
      });
      bundler.onResolve({ filter: BUILTIN_FILTER }, async (args) => {
        const target = await resolveBuiltin(bundler, repositoryRoot, args);
        if (!target || target.ownVersion) return undefined;
        const { builtin, standIn } = target;
        if (!standIn) {
          problems.add(describeMissing({ kind: "builtin", module: builtin, importer: shown(args.importer) }));
          return { path: builtin, external: true };
        }
        builtins.add(builtin);
        if (args.kind === "require-call") return { path: builtin, external: true };
        return { path: builtin, namespace: BUILTIN, pluginData: { standIn } };
      });
      // A module with the stand-in's own names, so that esbuild refuses an import of any other and names its file. A
      // phone with an older Engine may lack one: the package then fails as it loads, by that name, and not later on.
      bundler.onLoad({ filter: /.*/, namespace: BUILTIN }, (args) => {
        const names = new Set([...exportedNames(args.pluginData.standIn), ...(lackedNames.get(args.path) ?? [])]);
        const quoted = JSON.stringify(args.path);
        const lines = [...names].map((name) =>
          name === "default"
            ? "export default /* @__PURE__ */ read('default');"
            : `export const ${name} = /* @__PURE__ */ read("${name}");`,
        );
        return {
          contents:
            `const builtin = require(${quoted});\n` +
            `const read = (name) => { if (name in builtin) return builtin[name];\n` +
            `  throw new Error(${quoted} + " has no " + name + " in this version of the app"); };\n${lines.join("\n")}`,
          loader: "js",
        };
      });
    },
  };

  const run = () =>
    build({
      minify: true,
      ...options,
      absWorkingDir: cwd,
      entryPoints: [server],
      bundle: true,
      write: false,
      // With no output path esbuild refuses every option that would make a second file.
      outdir: undefined,
      outfile: undefined,
      metafile: true,
      sourcemap: false,
      format: lowered ? "cjs" : "esm",
      platform: "browser",
      target: "es2022",
      supported: lowered ? { ...options.supported, ...LOWERED } : options.supported,
      external: [...unresolved],
      nodePaths: [...(options.nodePaths ?? []), join(repositoryRoot, "packages/server/node_modules")],
      logLevel: "silent",
      logLimit: 0,
      logOverride: Object.fromEntries([...Object.keys(LEFT_IN), UNDEFINED_IMPORT].map((id) => [id, "warning"])),
      define: {
        "process.env.NODE_ENV": '"production"',
        ...options.define,
        "import.meta.url": PACKAGE_URL,
        // On a computer a package reads the same global either way; here only the free name is the core's.
        ...Object.fromEntries(supplied.map((name) => [`globalThis.${name}`, name])),
      },
      plugins: [plugin, ...(options.plugins ?? [])],
    }).catch((error) => {
      if (!error.errors) throw error;
      return error;
    });

  let result;
  for (let found = true; found;) {
    result = await run();
    found = false;
    for (const message of [...result.errors, ...result.warnings]) {
      const miss = NAME_MISS.exec(message.text);
      const missing = UNRESOLVED.exec(message.text)?.[1];
      if (miss) {
        const [module, name] = miss[1] ? [miss[1], miss[2]] : [miss[4], miss[3]];
        problems.add(
          describeMissing({ kind: "builtin", module, importer: shown(message.location.file), names: [name] }),
        );
        lackedNames.set(module, new Set([...(lackedNames.get(module) ?? []), name]));
        found = true;
      } else if (missing !== undefined && !unresolved.has(missing)) {
        problems.add(`${at(message)}${message.text}`);
        unresolved.add(missing);
        reported.add(missing);
        found = true;
      } else if (/^Top-level await/u.test(message.text)) {
        problems.add(`${at(message)}top-level await, which a file loaded as one script cannot have`);
        // Said again without the lowering, it is the options that refuse it, and another run would say the same.
        found ||= lowered;
        lowered = false;
      } else if (LEFT_IN[message.id]) {
        // An esbuild of another format reads import.meta itself.
        problems.add(`${at(message)}${LEFT_IN[message.id]}`);
      } else if (result.errors.includes(message)) {
        problems.add(`${at(message)}${message.text}`);
      }
    }
  }
  // What is still outside the file and was not named above: what `external` lists, and an import() esbuild leaves
  // because its failure is caught, which on a phone is the browser's own and loads nothing. A require() it leaves the
  // same way, for a dependency that may be missing, is fine: the phone's require throws, as Node's does.
  // The output says what is left; the inputs say which file asked for it, and also list an unused import esbuild dropped.
  const ours = (path) => path === "<runtime>" || BUILTIN_FILTER.test(path) || NODE_ONLY_FILTER.test(path);
  const { inputs = {}, outputs = {} } = result.metafile ?? {};
  const left = new Set(Object.values(outputs).flatMap(({ imports }) => imports.map(({ path }) => path)));
  for (const [importer, { imports }] of Object.entries(inputs)) {
    for (const { path, kind, external } of imports) {
      if (!external || !left.has(path) || ours(path) || reported.has(path)) continue;
      if (kind === "require-call" && !unresolved.has(path)) continue;
      problems.add(`${path} (imported by ${importer}): left out of the file`);
    }
  }
  if (problems.size > 0) {
    const list = [...problems].sort();
    const error = new Error(`A phone cannot run ${shown(server)}:\n${list.join("\n")}`);
    throw Object.assign(error, { problems: list });
  }

  // On the finished file, so that code a plugin made is carried too. The function around it keeps the package's own
  // names apart from the loader's, which it may use for something else ("const process = ...").
  const text = carryPromiseCalls(result.outputFiles[0].text, shown(server));
  return { text: `"use strict";(() => {\n${text}})();\n`, builtins: [...builtins].sort() };
}

async function main() {
  const args = process.argv.slice(2);
  const outAt = args.indexOf("--out");
  const [out] = outAt >= 0 ? args.splice(outAt, 2).slice(1) : [];
  const [entry] = args;
  if (!entry || args.length > 1 || (outAt >= 0 && !out)) {
    throw new Error("Usage: node scripts/build-package-phone-server.mjs <server entry> [--out <file>]");
  }
  const file = resolve(out ?? join(dirname(entry), "phone-server.js"));
  const { text, builtins } = await buildPackagePhoneServer({ entry: resolve(entry) });
  writeFileSync(file, text);
  const kb = (bytes) => (bytes / 1024).toFixed(1);
  console.log(
    `${relative(process.cwd(), file)}: ${kb(Buffer.byteLength(text))} KB, ${kb(gzipSync(text).byteLength)} KB gzipped`,
  );
  console.log(`Node built-ins it asks for: ${builtins.join(", ") || "none"}`);
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  main().catch((error) => {
    console.error(error.message);
    process.exitCode = 1;
  });
}
