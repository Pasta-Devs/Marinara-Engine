#!/usr/bin/env node
// Keeps Node's built-in modules where they are known (#10605): the native app is planned to run without Node on phones.
// packages/client/src and packages/shared/src may import none. Under packages/server/src only the files named in
// scripts/server-node-imports.txt may, with the node: prefix, and a file that stops importing them leaves the list,
// so the list names every server file that needs Node and is meant to shrink.
// ponytail: covers import and export statements, import() and require(). Node globals (process, Buffer) and
// createRequire are not covered. Upgrade path: ESLint's no-restricted-imports once the server has an ESLint config.
import { readdirSync, readFileSync } from "node:fs";
import { isBuiltin } from "node:module";
import { dirname, join, relative, resolve, sep } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import ts from "typescript";

const repositoryRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const LIST_FILE = "scripts/server-node-imports.txt";
const SERVER = "packages/server/src/";
const NO_NODE = ["packages/client/src/", "packages/shared/src/"];

/** The Node built-ins `text` imports, spelled as written, so "fs" and "node:fs" stay apart. */
export function nodeImports(text) {
  // TypeScript's import scanner reads tokens, so a comment inside an import does not hide it, and a comment or a
  // string that only mentions one is not an import.
  const specifiers = ts.preProcessFile(text, true, true).importedFiles.map((file) => file.fileName);
  return [...new Set(specifiers)].filter((specifier) => specifier.startsWith("node:") || isBuiltin(specifier));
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
    const imports = nodeImports(text);
    if (imports.length === 0) continue;
    if (!path.startsWith(SERVER)) {
      problems.push(
        `${path}: imports ${imports.join(", ")}. Client and shared code runs in the browser, where Node does not ` +
          `exist. Use a web-standard API, or move the Node part to the server.`,
      );
      continue;
    }
    importing.add(path);
    const bare = imports.filter((specifier) => !specifier.startsWith("node:"));
    if (bare.length > 0) {
      problems.push(
        `${path}: write ${bare.map((specifier) => `"node:${specifier}"`).join(", ")}, with the node: prefix, so a ` +
          `search for "node:" finds every use of Node.`,
      );
    }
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
