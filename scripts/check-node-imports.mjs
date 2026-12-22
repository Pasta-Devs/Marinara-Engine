#!/usr/bin/env node
// Keeps Node's built-in modules where they are known (#10605): the native app is planned to run without Node on phones.
// packages/client/src and packages/shared/src may import none. Under packages/server/src only the files named in
// scripts/server-node-imports.txt may, with the node: prefix, and a file that stops importing them leaves the list,
// so the list names every server file that needs Node and is meant to shrink. packages/server/src/platform-web/ is the
// phone build's (#11270), which has no Node: its files may name a Node module only with `import type`, to state the
// shape they keep. Only config/runtime-config.ts may import platform/env.ts at run time, which loads .env when it is
// imported (#10684).
// ponytail: covers import and export statements, import() and require(). The client and shared compile without Node's
// types, so a Node global (process, Buffer) there fails their type check; in server files Node globals and
// createRequire are not covered. Upgrade path: ESLint's no-restricted-imports once the server has an ESLint config.
import { readdirSync, readFileSync } from "node:fs";
import { isBuiltin } from "node:module";
import { dirname, join, posix, relative, resolve, sep } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import ts from "typescript";

const repositoryRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const LIST_FILE = "scripts/server-node-imports.txt";
const SERVER = "packages/server/src/";
const NO_NODE = ["packages/client/src/", "packages/shared/src/"];
const PLATFORM_WEB = `${SERVER}platform-web/`;
const ENV_MODULE = `${SERVER}platform/env`;
const ENV_IMPORTER = `${SERVER}config/runtime-config.ts`;
const isNodeBuiltin = (specifier) => specifier.startsWith("node:") || isBuiltin(specifier);

/**
 * The modules the source file `text` imports or re-exports, spelled as written. `path` tells TypeScript how to parse it
 * (.tsx and .jsx read JSX). Imports are read from the syntax tree, type-only ones included: a comment, string, regular
 * expression or JSX text that mentions an import is not one, and none hides one. With `valuesOnly`, `import type`,
 * `export type` and `typeof import()` are left out, since they are gone at run time.
 */
function moduleSpecifiers(text, path, valuesOnly = false) {
  const specifiers = [];
  const add = (node, typeOnly = false) => {
    if (node && ts.isStringLiteralLike(node) && !(valuesOnly && typeOnly)) specifiers.push(node.text);
  };
  const visit = (node) => {
    if (ts.isImportDeclaration(node)) add(node.moduleSpecifier, node.importClause?.isTypeOnly);
    else if (ts.isExportDeclaration(node)) add(node.moduleSpecifier, node.isTypeOnly);
    else if (ts.isImportEqualsDeclaration(node) && ts.isExternalModuleReference(node.moduleReference))
      add(node.moduleReference.expression, node.isTypeOnly);
    else if (ts.isImportTypeNode(node) && ts.isLiteralTypeNode(node.argument)) add(node.argument.literal, true);
    else if (
      ts.isCallExpression(node) &&
      (node.expression.kind === ts.SyntaxKind.ImportKeyword ||
        (ts.isIdentifier(node.expression) && node.expression.text === "require"))
    )
      add(node.arguments[0]);
    ts.forEachChild(node, visit);
  };
  visit(ts.createSourceFile(path, text, ts.ScriptTarget.Latest));
  return [...new Set(specifiers)];
}

/** The Node built-ins the source file `text` imports, spelled as written, so "fs" and "node:fs" stay apart. */
export function nodeImports(text, path = "source.ts") {
  return moduleSpecifiers(text, path).filter(isNodeBuiltin);
}

/**
 * The problems with a set of source files. `files` holds `{ path, text }` with repository-relative `/` paths; `listed`
 * is the lines of scripts/server-node-imports.txt. Returns readable messages; none means every Node import is known.
 */
export function checkNodeImports(files, listed) {
  const problems = [];
  const known = new Set(listed);
  const importing = new Set();
  for (const { path, text } of files) {
    const specifiers = moduleSpecifiers(text, path);
    if (
      !path.startsWith(`${SERVER}platform/`) &&
      specifiers.some((name) => name === "undici" || name.startsWith("undici/"))
    ) {
      problems.push(`${path}: imports undici. Move the import into a helper under ${SERVER}platform/.`);
    }
    // A type-only import loads nothing, so it may name platform/env.ts: the phone build's version states its shape so.
    const importsEnv = moduleSpecifiers(text, path, true).some(
      (specifier) =>
        specifier.startsWith(".") &&
        posix.join(posix.dirname(path), specifier).replace(/\.[cm]?[jt]sx?$/u, "") === ENV_MODULE,
    );
    if (importsEnv && path !== ENV_IMPORTER) {
      problems.push(
        `${path}: imports platform/env.ts. Import the name from config/runtime-config.ts, which re-exports it. ` +
          `platform/env.ts loads .env when it is imported; imported first from anywhere else, it lets the logger and ` +
          `runtime-config.ts read their settings before .env is loaded.`,
      );
    }
    const imports = specifiers.filter(isNodeBuiltin);
    if (imports.length === 0) continue;
    if (!path.startsWith(SERVER)) {
      problems.push(
        `${path}: imports ${imports.join(", ")}. Client and shared code runs in the browser, where Node does not ` +
          `exist. Use a web-standard API, or move the Node part to the server.`,
      );
      continue;
    }
    const bare = imports.filter((specifier) => !specifier.startsWith("node:"));
    if (bare.length > 0) {
      problems.push(
        `${path}: write ${bare.map((specifier) => `"node:${specifier}"`).join(", ")}, with the node: prefix, so a ` +
          `search for "node:" finds every use of Node.`,
      );
    }
    if (path.startsWith(PLATFORM_WEB)) {
      const values = moduleSpecifiers(text, path, true).filter(isNodeBuiltin);
      if (values.length > 0) {
        problems.push(
          `${path}: imports ${values.join(", ")} at run time. platform-web/ is the phone build's, which has no Node: ` +
            `import the stand-in in platform-web/node/ instead. A file there may name a Node module with ` +
            `\`import type\`, to state the shape it keeps.`,
        );
      }
      continue;
    }
    importing.add(path);
    if (!known.has(path)) {
      problems.push(
        `${path}: imports ${imports.join(", ")} but is not in ${LIST_FILE}. The list names every server file that ` +
          `needs Node and is meant to shrink, because the native app will run without Node on phones. Call a helper ` +
          `in a file that is already listed. If this file has to use Node itself (it was split from a listed file, ` +
          `say), add its path to the list and give the reason in the pull request.`,
      );
    }
  }
  for (const path of known) {
    if (!importing.has(path)) {
      problems.push(`${LIST_FILE}: "${path}" is gone or no longer imports a Node built-in; remove its line.`);
    }
  }
  if (listed.join("\n") !== [...known].sort().join("\n")) {
    problems.push(`${LIST_FILE}: keep the lines sorted, one path each.`);
  }
  return problems;
}

/** The source files the check covers, with their text. */
export function readSourceFiles(root = repositoryRoot) {
  return [SERVER, ...NO_NODE].flatMap((folder) =>
    readdirSync(join(root, folder), { recursive: true, withFileTypes: true })
      .filter((entry) => entry.isFile() && /\.[cm]?[jt]sx?$/u.test(entry.name))
      .map((entry) => {
        const file = join(entry.parentPath, entry.name);
        return { path: relative(root, file).split(sep).join("/"), text: readFileSync(file, "utf8") };
      }),
  );
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  const listed = readFileSync(join(repositoryRoot, LIST_FILE), "utf8").split(/\r?\n/u).filter(Boolean);
  const problems = checkNodeImports(readSourceFiles(), listed);
  if (problems.length > 0) {
    console.error(problems.join("\n"));
    process.exit(1);
  }
  console.log(`Node imports OK: ${listed.length} server files import Node built-ins, the client and shared none.`);
}
