#!/usr/bin/env node
// Lists the web features the phone build's own code uses, and keeps the list true (#11270). On a phone the server's
// core runs in the app's web view, which has the JavaScript built-ins and web APIs of its engine's version and no more,
// and a feature it lacks throws only on the code path that calls it. The check takes the first-party files the phone
// bundle loads from esbuild's own record of that build (scripts/build-web-core.mjs), so the two cannot drift, and reads
// each use with the TypeScript type checker, against the web's library and without Node's types, so a method called on
// a typed value is found and an Engine method of the same name is not. It counts:
// - JavaScript built-ins newer than ES2022 (TypeScript's lib.es2023 and later), and every Intl piece;
// - shared memory (SharedArrayBuffer and Atomics), which is older but which a page has only when it is cross-origin
//   isolated, and which the Android WebView does not have at all;
// - web APIs: globals, their members, the iteration of a web object (for await over a ReadableStream, say) and each
//   option written into a web API's options object;
// - a member that TypeScript's library does not declare, read from a built-in (ReadableStream.from, which the library
//   leaves out because Chrome lacks it): only Node's types allowed it;
// - regular expressions with a lookbehind, the v flag or modifiers, which older engines refuse;
// and leaves out what the phone build supplies itself: the Node globals of platform-web/node/globals.ts (fetch, the
// timers, queueMicrotask) in place of the web's, and import.meta.url, which the switch writes.
// Each feature must be in scripts/web-core-features.json with the first iOS and the first Android WebView that have it,
// from MDN's browser compatibility data, and a feature no file uses any more must leave it. The table also names the
// packages the bundle holds, with what a search of their code found them to need: a package that enters or leaves the
// bundle fails the check until its entry changes. The table's "floor" is the oldest iOS and Android WebView the phone
// build runs on, which the maintainer chose (#11270). A feature or a package's need that the floor lacks fails the
// check, with every place, unless its entry's "covered" says how the phone build copes without it: a stand-in in
// platform-web/node/globals.ts, or the test that shows the place works without it. Given other versions, the check
// prints what they lack, with the places:
//   node scripts/check-web-features.mjs [--ios <version>] [--webview <version>] [--list]
// --list prints every feature with every place that uses it, and how the phone build covers it.
// ponytail: what the type checker cannot see is missed: a member read on an `any` value, a name looked up by a key the
// code computes, an object iterated by a call (Array.from, new Map) rather than by for-of or spread, a member the
// library does not declare under any name, read from a value rather than from a global's name, and an option written
// into an object with no declared type that reaches the web API through a variable or a spread. A feature the code
// tests for before it uses it still counts, and so does regex text in a string that never becomes a RegExp. Packages
// are judged once, by a search of their code, and only their names are checked. Upgrade path: boot the bundle in the
// oldest engines a chosen floor names (see the pull request that added this script).
import { existsSync, readFileSync, realpathSync } from "node:fs";
import { isBuiltin } from "node:module";
import { basename, dirname, join, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import ts from "typescript";
import { buildWebCore } from "./build-web-core.mjs";
import { exportedNames, GLOBALS } from "./web-core-switch.mjs";

const repositoryRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");
export const TABLE_FILE = "scripts/web-core-features.json";
const CODE_FILE = /\.[cm]?[jt]sx?$/u;
// The web's library as TypeScript ships it (lib.dom.d.ts holds the iterables too), with every JavaScript year.
const LIBRARY = ["lib.esnext.d.ts", "lib.dom.d.ts"];
// TypeScript's library files for JavaScript newer than ES2022.
const NEWER_THAN_ES2022 = /^lib\.es(?:20(?:2[3-9]|[3-9]\d)|next)\./u;
// TypeScript's library files for shared memory, of any year.
const SHARED_MEMORY = /^lib\.es20\d\d\.sharedmemory\./u;
const counts = (library) =>
  library === "lib.dom.d.ts" || NEWER_THAN_ES2022.test(library) || SHARED_MEMORY.test(library);
const toPosix = (path) => path.split(sep).join("/");
const compare = (a, b) => (a < b ? -1 : a > b ? 1 : 0);

/** The npm package a bundled file belongs to, read from its path through node_modules, with the package's folder. */
function packageOf(path) {
  const at = path.lastIndexOf("node_modules/");
  if (at < 0) return null;
  const parts = path.slice(at + "node_modules/".length).split("/");
  const name = parts[0].startsWith("@") ? `${parts[0]}/${parts[1]}` : parts[0];
  return { name, folder: path.slice(0, at + "node_modules/".length) + name };
}

/**
 * What the phone bundle loads, read from esbuild's record of the build scripts/build-web-core.mjs makes from the
 * repository at `root`: its first-party code files (repository paths), what each of their imports resolved to, and
 * the npm packages it holds, by name, with their versions.
 */
export async function phoneBuildFiles(givenRoot = repositoryRoot) {
  // esbuild names files by their real path, so a root behind a link (macOS's /var) is resolved first.
  const root = realpathSync.native(givenRoot);
  let metafile;
  const record = {
    name: "web-features-record",
    setup(build) {
      build.initialOptions.metafile = true;
      build.onEnd((result) => {
        metafile = result.metafile;
      });
    },
  };
  await buildWebCore({ root, minify: false, plugins: [record] });
  const files = [];
  const imports = new Map();
  const packages = new Map();
  for (const [path, input] of Object.entries(metafile.inputs)) {
    const owner = packageOf(path);
    if (owner) {
      if (!packages.has(owner.name)) {
        const manifest = join(root, owner.folder, "package.json");
        packages.set(owner.name, existsSync(manifest) ? JSON.parse(readFileSync(manifest, "utf8")).version : null);
      }
    } else if (path.startsWith("packages/") && CODE_FILE.test(path)) {
      files.push(path);
      imports.set(path, new Map(input.imports.filter((edge) => edge.original).map((e) => [e.original, e.path])));
    }
  }
  return {
    root,
    files: files.sort(compare),
    imports,
    packages: new Map([...packages].sort((a, b) => compare(a[0], b[0]))),
  };
}

/** The source a bundled file was built from: packages/<name>/src/<path>.ts for packages/<name>/dist/<path>.js. */
function sourceOf(root, path) {
  const built = /^packages\/([^/]+)\/dist\/(.+)\.js$/u.exec(path);
  const source = built && `packages/${built[1]}/src/${built[2]}.ts`;
  return source && existsSync(join(root, source)) ? source : path;
}

/** The names of an interface's members, of a global's and of a namespace's, in a library file. */
function declaredNames(source, names) {
  const visit = (node) => {
    if (
      (ts.isPropertySignature(node) || ts.isMethodSignature(node) || ts.isVariableDeclaration(node)) &&
      ts.isIdentifier(node.name)
    ) {
      names.add(node.name.text);
    } else if ((ts.isFunctionDeclaration(node) || ts.isModuleDeclaration(node)) && node.name) {
      names.add(node.name.text);
    }
    ts.forEachChild(node, visit);
  };
  visit(source);
}

/** "Intl." for a declaration inside `declare namespace Intl`, and so on. */
function namespaceOf(node) {
  const names = [];
  for (let at = node.parent; at; at = at.parent) if (ts.isModuleDeclaration(at)) names.unshift(at.name.text);
  return names.map((name) => `${name}.`).join("");
}

/** Characters of a regular expression's pattern outside escapes and character classes, as [index, character]. */
function* patternSyntax(pattern) {
  let inClass = false;
  for (let index = 0; index < pattern.length; index += 1) {
    const char = pattern[index];
    if (char === "\\") index += 1;
    else if (inClass) inClass = char !== "]";
    else if (char === "[") inClass = true;
    else yield [index, char];
  }
}

/** The features of a regular expression an older engine refuses, from its pattern and its flags. */
export function regexFeatures(pattern, flags = "") {
  const found = new Set();
  const groups = [];
  for (const [index, char] of patternSyntax(pattern)) {
    if (char !== "(" || pattern[index + 1] !== "?") continue;
    const rest = pattern.slice(index + 2);
    if (/^<[=!]/u.test(rest)) found.add("RegExp lookbehind assertion");
    else if (/^[ims]*-?[ims]*:/u.test(rest) && !rest.startsWith(":")) found.add("RegExp modifiers");
    const group = /^<([^>=!]+)>/u.exec(rest)?.[1];
    if (group && groups.includes(group)) found.add("RegExp duplicate named groups");
    if (group) groups.push(group);
  }
  if (flags.includes("v")) found.add("RegExp v flag");
  return [...found];
}

/**
 * The text of a string or template literal, its substitutions left out; null for anything else. A tagged template
 * (String.raw) gets its text as written, escapes and all.
 */
function literalText(node, raw = false) {
  const text = (part) => (raw ? part.rawText : part.text);
  if (ts.isStringLiteral(node)) return node.text;
  if (ts.isNoSubstitutionTemplateLiteral(node)) return text(node);
  if (ts.isTemplateExpression(node))
    return [node.head, ...node.templateSpans.map((span) => span.literal)].map(text).join("");
  if (ts.isTaggedTemplateExpression(node)) return literalText(node.template, true);
  return null;
}

/**
 * Every use of a web feature in `files` (repository paths under `root`, as the bundle has them), read with the type
 * checker: { feature, file, line }, sorted. `imports` maps each file to what its imports resolved to in the bundle, so
 * the checker follows the phone build's switch; `supplied` names the globals the phone build supplies itself.
 */
export function scanWebFeatures({ root, files, imports, supplied = [] }) {
  const sources = files.map((file) => sourceOf(root, file));
  const resolvedIn = new Map(files.map((file, index) => [sources[index], imports.get(file) ?? new Map()]));
  const options = {
    target: ts.ScriptTarget.ESNext,
    module: ts.ModuleKind.ESNext,
    moduleResolution: ts.ModuleResolutionKind.Bundler,
    lib: LIBRARY,
    types: [],
    strict: true,
    noEmit: true,
    skipLibCheck: true,
    allowJs: true,
    resolveJsonModule: true,
    allowImportingTsExtensions: true,
  };
  const host = ts.createCompilerHost(options, true);
  // An import resolves as the bundle resolved it: a platform module to its web version, a Node built-in to its stand-in.
  // A Node built-in the bundle did not load (a type-only import) and Node's own types, which a package's types may ask
  // for, resolve to nothing, so no built-in is read from them.
  host.resolveModuleNameLiterals = (literals, containingFile, redirected, compilerOptions) =>
    literals.map(({ text }) => {
      const bundled = resolvedIn.get(toPosix(relative(root, containingFile)))?.get(text);
      if (bundled?.startsWith("packages/") && CODE_FILE.test(bundled)) {
        const resolvedFileName = join(root, sourceOf(root, bundled));
        return { resolvedModule: { resolvedFileName, extension: ts.extensionFromPath(resolvedFileName) } };
      }
      if (text.startsWith("node:") || isBuiltin(text)) return { resolvedModule: undefined };
      return ts.resolveModuleName(text, containingFile, compilerOptions, host, undefined, redirected);
    });
  host.resolveTypeReferenceDirectiveReferences = (references, containingFile, redirected, compilerOptions, file) =>
    references.map((reference) => {
      const name = typeof reference === "string" ? reference : reference.fileName.toLowerCase();
      if (name === "node") return { resolvedTypeReferenceDirective: undefined };
      const mode =
        typeof reference === "string" ? undefined : ts.getModeForFileReference(reference, file?.impliedNodeFormat);
      return ts.resolveTypeReferenceDirective(name, containingFile, compilerOptions, host, redirected, undefined, mode);
    });
  const program = ts.createProgram({ rootNames: sources.map((source) => join(root, source)), options, host });
  const checker = program.getTypeChecker();

  // What the library declares: the names worth asking the checker about; the interfaces that have a global of their
  // own (Response, Intl.Segmenter); and the web's interfaces those build on (Body), which a value reaches members of.
  // Any other interface of the web or of Intl is the shape of a plain object: options a call takes, or a result.
  const libraryOf = (node) => {
    const source = node.getSourceFile();
    return program.isSourceFileDefaultLibrary(source) ? basename(source.fileName) : null;
  };
  const candidates = new Set();
  const globalInterfaces = new Set();
  const mixins = new Set();
  // Globals whose value is an object of their own interface's type (Atomics, Math): their members are static.
  const namespaceObjects = new Set();
  for (const source of program.getSourceFiles()) {
    const library = libraryOf(source);
    if (!library) continue;
    if (counts(library)) declaredNames(source, candidates);
    else
      for (const statement of source.statements)
        if (ts.isModuleDeclaration(statement)) declaredNames(statement, candidates);
    const globals = (node) => {
      if (ts.isVariableDeclaration(node) && ts.isIdentifier(node.name)) {
        globalInterfaces.add(namespaceOf(node) + node.name.text);
        const type = node.type && ts.isTypeReferenceNode(node.type) ? node.type.typeName : null;
        if (type && ts.isIdentifier(type) && type.text === node.name.text)
          namespaceObjects.add(namespaceOf(node) + type.text);
      }
      if (
        ts.isSourceFile(node) ||
        ts.isModuleDeclaration(node) ||
        ts.isModuleBlock(node) ||
        ts.isVariableStatement(node) ||
        ts.isVariableDeclarationList(node)
      ) {
        ts.forEachChild(node, globals);
      }
    };
    globals(source);
  }
  for (const source of program.getSourceFiles()) {
    if (libraryOf(source) !== "lib.dom.d.ts") continue;
    for (const statement of source.statements) {
      if (!ts.isInterfaceDeclaration(statement) || !globalInterfaces.has(statement.name.text)) continue;
      for (const clause of statement.heritageClauses ?? []) {
        for (const type of clause.types) if (ts.isIdentifier(type.expression)) mixins.add(type.expression.text);
      }
    }
  }
  for (const name of globalInterfaces) mixins.delete(name);
  const qualifiedName = (symbol) => {
    const declaration = symbol?.declarations?.find((node) => libraryOf(node));
    return declaration ? namespaceOf(declaration) + symbol.name : null;
  };

  // A built-in's name, as MDN writes it: AbortSignal.any, Response.prototype.json, Intl.Segmenter, structuredClone.
  // Null for what predates ES2023 (but Intl and shared memory) and for a member read from a plain options or result
  // object.
  const featureName = (symbol, declaration, receiverType) => {
    const library = libraryOf(declaration);
    const keep = (name) => (counts(library) || name.startsWith("Intl.") ? name : null);
    const parent = declaration.parent;
    if (ts.isVariableDeclaration(declaration) || ts.isFunctionDeclaration(declaration)) {
      return keep(namespaceOf(declaration) + symbol.name);
    }
    if (ts.isTypeLiteralNode(parent) && ts.isVariableDeclaration(parent.parent)) {
      return keep(`${namespaceOf(parent.parent)}${parent.parent.name.text}.${symbol.name}`);
    }
    if (!ts.isInterfaceDeclaration(parent)) return null;
    const owner = namespaceOf(parent) + parent.name.text;
    if (owner.endsWith("Constructor")) return keep(`${owner.slice(0, -"Constructor".length)}.${symbol.name}`);
    if (namespaceObjects.has(owner)) return keep(`${owner}.${symbol.name}`);
    if (library !== "lib.dom.d.ts" && !owner.startsWith("Intl.")) return keep(`${owner}.prototype.${symbol.name}`);
    // A member of the web or of Intl, named after the value's own interface when it has one (a Response's json(),
    // which the library declares on Body).
    const receiver = receiverType && qualifiedName(checker.getNonNullableType(receiverType).getSymbol());
    if (receiver && globalInterfaces.has(receiver)) return `${receiver}.prototype.${symbol.name}`;
    if (globalInterfaces.has(owner) || mixins.has(owner)) return `${owner}.prototype.${symbol.name}`;
    return null;
  };

  const uses = [];
  for (const path of sources) {
    const source = program.getSourceFile(join(root, path));
    const record = (feature, node) => {
      const line = source.getLineAndCharacterOfPosition(node.getStart(source)).line + 1;
      uses.push({ feature, file: path, line });
    };
    // The built-in a name or a string key names, if it is one.
    const recordName = (nameNode, receiverExpression, free) => {
      let symbol = checker.getSymbolAtLocation(nameNode);
      if (symbol && symbol.flags & ts.SymbolFlags.Alias) symbol = checker.getAliasedSymbol(symbol);
      // A name that is a type and a value (Response) is read here as the value.
      const value = symbol?.valueDeclaration;
      const declaration = value && libraryOf(value) ? value : symbol?.declarations?.find((node) => libraryOf(node));
      if (!declaration) {
        if (!symbol && receiverExpression) recordUndeclared(receiverExpression, nameNode);
        return;
      }
      // The bundle's own global of that name takes its place.
      if (free && supplied.includes(nameNode.text)) return;
      const member =
        ts.isInterfaceDeclaration(declaration.parent) && !declaration.parent.name.text.endsWith("Constructor");
      const receiverType = member && receiverExpression ? checker.getTypeAtLocation(receiverExpression) : undefined;
      const feature = featureName(symbol, declaration, receiverType);
      if (feature) record(feature, nameNode);
    };
    // Each option written into an options object a web API or Intl reads: RequestInit.duplex. An option the library
    // does not know is still one.
    const recordOptions = (literal) => {
      const contextual = checker.getContextualType(literal);
      for (const type of contextual?.isUnion() ? contextual.types : contextual ? [contextual] : []) {
        const owner = type.aliasSymbol ?? type.getSymbol();
        const declaration = owner?.declarations?.[0];
        if (!declaration || !ts.isInterfaceDeclaration(declaration) || !libraryOf(declaration)) continue;
        const name = namespaceOf(declaration) + owner.name;
        const ours = libraryOf(declaration) === "lib.dom.d.ts" || name.startsWith("Intl.");
        if (!ours || globalInterfaces.has(name) || mixins.has(name)) continue;
        for (const property of literal.properties) {
          if (!property.name || !(ts.isIdentifier(property.name) || ts.isStringLiteralLike(property.name))) continue;
          record(`${name}.${property.name.text}`, property.name);
        }
      }
    };
    // A member that TypeScript's library does not declare, read from a built-in's global or from a value of a built-in's
    // type: ReadableStream.from, which Chrome lacks, so the library leaves it out. Without Node's types it is the code's
    // own guess at the web, and it counts like any other. `name` is the member's name or its written key.
    const recordUndeclared = (expression, name) => {
      const receiver = checker.getSymbolAtLocation(expression);
      const global = receiver?.valueDeclaration;
      if (global && ts.isVariableDeclaration(global) && libraryOf(global)) {
        if (!ts.isIdentifier(expression) || !supplied.includes(expression.text))
          record(`${namespaceOf(global)}${receiver.name}.${name.text}`, name);
        return;
      }
      const owner = qualifiedName(checker.getNonNullableType(checker.getTypeAtLocation(expression)).getSymbol());
      if (owner && globalInterfaces.has(owner)) record(`${owner}.prototype.${name.text}`, name);
    };
    // Iterating a web object asks for its iterator: for await over a ReadableStream needs ReadableStream's, and so
    // does iterating a ReadableStream | Uint8Array[], whose union has no symbol of its own.
    const recordIteration = (expression, asynchronous) => {
      const type = checker.getNonNullableType(checker.getTypeAtLocation(expression));
      const fromWeb = (node) => libraryOf(node) === "lib.dom.d.ts";
      const wanted = asynchronous ? ["__@asyncIterator", "__@iterator"] : ["__@iterator"];
      const found = new Set();
      for (const member of type.isUnion() ? type.types : [type]) {
        const owner = member.getSymbol();
        // An iterator a call returned (headers.entries()) is that call's, which counts already.
        if (!owner?.declarations?.some(fromWeb) || owner.name.endsWith("Iterator")) continue;
        const prefix = wanted.find((start) =>
          member
            .getProperties()
            .find((property) => String(property.escapedName).startsWith(start))
            ?.declarations?.some(fromWeb),
        );
        if (!prefix) continue;
        const key = prefix === "__@asyncIterator" ? "Symbol.asyncIterator" : "Symbol.iterator";
        found.add(`${owner.name}.prototype[${key}]`);
      }
      for (const feature of found) record(feature, expression);
    };

    const visit = (node) => {
      // Types are gone at run time, and so is what `declare` and `import type` name.
      if (ts.isTypeNode(node) && !ts.isExpressionWithTypeArguments(node)) return;
      if (ts.isInterfaceDeclaration(node) || ts.isTypeAliasDeclaration(node) || ts.isImportDeclaration(node)) return;
      if (ts.isHeritageClause(node) && node.token === ts.SyntaxKind.ImplementsKeyword) return;
      if (ts.canHaveModifiers(node) && ts.getModifiers(node)?.some((m) => m.kind === ts.SyntaxKind.DeclareKeyword))
        return;
      // The switch writes import.meta.url.
      if (ts.isPropertyAccessExpression(node) && ts.isMetaProperty(node.expression)) return;
      // A name the library declares nowhere is asked about only when read, by a dot or a written key, from a global's
      // own name.
      const key = ts.isPropertyAccessExpression(node)
        ? node.name
        : ts.isElementAccessExpression(node) && ts.isStringLiteralLike(node.argumentExpression)
          ? node.argumentExpression
          : null;
      if (
        key &&
        !candidates.has(key.text) &&
        ts.isIdentifier(node.expression) &&
        globalInterfaces.has(node.expression.text) &&
        !checker.getSymbolAtLocation(key)
      ) {
        recordUndeclared(node.expression, key);
      }

      if (ts.isIdentifier(node) && candidates.has(node.text)) {
        const parent = node.parent;
        const accessed = ts.isPropertyAccessExpression(parent) && parent.name === node;
        const bound =
          ts.isBindingElement(parent) &&
          (parent.propertyName ?? parent.name) === node &&
          ts.isObjectBindingPattern(parent.parent);
        if (bound) {
          // const { signal } = request reads request.signal.
          const property = checker.getTypeAtLocation(parent.parent).getProperty(node.text);
          const declaration = property?.declarations?.find((declared) => libraryOf(declared));
          const feature = declaration && featureName(property, declaration, checker.getTypeAtLocation(parent.parent));
          if (feature) record(feature, node);
        } else {
          recordName(node, accessed ? parent.expression : undefined, !accessed);
        }
      } else if (ts.isElementAccessExpression(node) && ts.isStringLiteralLike(node.argumentExpression)) {
        if (candidates.has(node.argumentExpression.text)) recordName(node.argumentExpression, node.expression, false);
      } else if (ts.isObjectLiteralExpression(node) && node.properties.length > 0) {
        recordOptions(node);
      } else if (ts.isForOfStatement(node)) {
        recordIteration(node.expression, Boolean(node.awaitModifier));
      } else if (ts.isSpreadElement(node)) {
        recordIteration(node.expression, false);
      } else if (ts.isYieldExpression(node) && node.asteriskToken && node.expression) {
        recordIteration(
          node.expression,
          Boolean(ts.getContainingFunction(node)?.modifiers?.some((m) => m.kind === ts.SyntaxKind.AsyncKeyword)),
        );
      } else if (ts.isRegularExpressionLiteral(node)) {
        const [, pattern, flags] = /^\/(.*)\/([a-z]*)$/su.exec(node.text);
        // A literal an engine cannot read stops the whole bundle from loading, not only the line.
        for (const feature of regexFeatures(pattern, flags)) record(`${feature} (literal)`, node);
      } else if (
        literalText(node) !== null &&
        !ts.isTaggedTemplateExpression(node.parent) &&
        !ts.isImportDeclaration(node.parent) &&
        !ts.isExternalModuleReference(node.parent)
      ) {
        // Text a RegExp is built from at run time: throws where it runs.
        const text = literalText(node);
        if (text.includes("(?")) for (const feature of regexFeatures(text)) record(feature, node);
        const call = node.parent;
        if (
          (ts.isNewExpression(call) || ts.isCallExpression(call)) &&
          call.arguments?.[1] === node &&
          ts.isIdentifier(call.expression) &&
          call.expression.text === "RegExp" &&
          text.includes("v")
        ) {
          record("RegExp v flag", node);
        }
      }
      ts.forEachChild(node, visit);
    };
    visit(source);
  }
  return uses.sort((a, b) => compare(a.feature, b.feature) || compare(a.file, b.file) || a.line - b.line);
}

/** Every web feature the phone build's own code uses, with what the bundle holds, from the repository at `root`. */
export async function findWebFeatures(givenRoot = repositoryRoot) {
  const { root, files, imports, packages } = await phoneBuildFiles(givenRoot);
  const supplied = existsSync(join(root, GLOBALS)) ? exportedNames(join(root, GLOBALS)) : [];
  return { files, packages, supplied, uses: scanWebFeatures({ root, files, imports, supplied }) };
}

/** Uses grouped by feature, in order. */
export function byFeature(uses) {
  const groups = new Map();
  for (const use of uses) {
    if (!groups.has(use.feature)) groups.set(use.feature, []);
    groups.get(use.feature).push(use);
  }
  return groups;
}

const counted = (count, word) => `${count} ${word}${count === 1 ? "" : "s"}`;
const places = (uses, limit) => {
  const shown = uses.slice(0, limit).map((use) => `${use.file}:${use.line}`);
  return uses.length > limit ? `${shown.join(", ")} and ${uses.length - limit} more` : shown.join(", ");
};
const VERSION = /^\d+(?:\.\d+)*$/u;

/**
 * The problems with `table` (scripts/web-core-features.json) for what the scan found: readable messages, none when the
 * table holds every feature the code uses, with a version for both engines or null for none, and nothing else, and
 * names every package the bundle holds and no other.
 */
export function checkTable(uses, table, packages) {
  const problems = [];
  const features = table.features ?? {};
  const used = byFeature(uses);
  for (const [feature, found] of used) {
    if (Object.hasOwn(features, feature)) continue;
    for (const use of found) {
      problems.push(
        `${use.file}:${use.line}: ${feature} is not in ${TABLE_FILE}, which lists every web feature the phone ` +
          "build's code uses, so that an older web view's lack of one is not found on a phone. Add its entry: its " +
          'key in MDN\'s browser compatibility data and the first iOS and Android WebView that have it ("mdn", "ios", ' +
          '"webview"; null for none).',
      );
    }
  }
  // A version that is not one would compare as NaN, and a floor would drop what it names.
  const checkVersions = (what, entry) => {
    for (const engine of ["ios", "webview"]) {
      if (entry?.[engine] !== null && !VERSION.test(String(entry?.[engine]))) {
        problems.push(`${TABLE_FILE}: ${what} needs "${engine}": the first version that has it, or null for none.`);
      }
    }
  };
  for (const [feature, entry] of Object.entries(features)) {
    if (!used.has(feature))
      problems.push(`${TABLE_FILE}: no file the phone build loads uses ${feature} any more; remove its entry.`);
    checkVersions(feature, entry);
  }
  const listed = table.packages ?? {};
  for (const [name, entry] of Object.entries(listed)) {
    for (const [feature, needs] of Object.entries(entry?.needs ?? {})) checkVersions(`${name}'s ${feature}`, needs);
  }
  for (const [name, version] of packages) {
    if (!Object.hasOwn(listed, name)) {
      problems.push(
        `${TABLE_FILE}: the phone bundle holds ${name}@${version}, which "packages" does not name. Search its bundled ` +
          "code for the web features it needs, as for the others, and add its entry.",
      );
    }
  }
  for (const name of Object.keys(listed)) {
    if (!packages.has(name))
      problems.push(`${TABLE_FILE}: the phone bundle no longer holds ${name}; remove its entry.`);
  }
  if (Object.keys(features).join("\n") !== Object.keys(features).sort(compare).join("\n")) {
    problems.push(`${TABLE_FILE}: keep the features sorted.`);
  }
  return problems;
}

/** -1, 0 or 1 as version `a` ("17.4") is older than, the same as or newer than `b` ("17"). */
export function compareVersions(a, b) {
  const left = String(a).split(".").map(Number);
  const right = String(b).split(".").map(Number);
  for (let index = 0; index < Math.max(left.length, right.length); index += 1) {
    const difference = (left[index] ?? 0) - (right[index] ?? 0);
    if (difference !== 0) return Math.sign(difference);
  }
  return 0;
}

const ENGINES = { ios: "iOS", webview: "Android WebView" };
const STAND_INS_FILE = "packages/server/src/platform-web/node/globals.ts";
/** The floor as words: "iOS 17.4 and Android WebView 124". */
const floorText = (floor) => `${ENGINES.ios} ${floor.ios} and ${ENGINES.webview} ${floor.webview}`;
const isCovered = (entry) => typeof entry?.covered === "string" && entry.covered.trim() !== "";
/** Which versions first have a feature, as a sentence. */
function firstHave(entry) {
  const named = Object.keys(ENGINES).filter((engine) => entry[engine] !== null);
  if (named.length === 0) return "Neither iOS nor Android WebView has it yet.";
  const missing = Object.keys(ENGINES).find((engine) => entry[engine] === null);
  const first = named.map((engine) => `${ENGINES[engine]} ${entry[engine]}`).join(" and ");
  return `It first comes in ${first}${missing ? `; no ${ENGINES[missing]} has it yet` : ""}.`;
}

/**
 * What the table's floor (its oldest iOS and Android WebView) lacks and the phone build does not cover: readable
 * messages, one for each feature the code uses with every place, and one for each need of a bundled package. None when
 * the floor has all of it, or an entry's "covered" says how the phone build copes without it.
 */
export function checkFloor(uses, table) {
  const floor = table.floor ?? {};
  const unread = Object.keys(ENGINES).filter((engine) => !VERSION.test(String(floor[engine])));
  if (unread.length > 0) {
    return unread.map(
      (engine) => `${TABLE_FILE}: "floor" needs "${engine}": the oldest version the phone build runs on.`,
    );
  }
  const above = (entry) =>
    Object.keys(ENGINES).some((engine) => entry[engine] === null || compareVersions(entry[engine], floor[engine]) > 0);
  const used = byFeature(uses);
  const problems = [];
  for (const [feature, entry] of Object.entries(table.features ?? {})) {
    if (!above(entry) || isCovered(entry)) continue;
    const found = used.get(feature) ?? [];
    problems.push(
      `${feature} is above the phone build's floor, ${floorText(floor)} ("floor" in ${TABLE_FILE}). ` +
        `${firstHave(entry)} ${counted(found.length, "place")}: ${places(found, Infinity)}. Rewrite each place ` +
        `with what the floor has. If only the phone build needs it, cover it there instead, with a stand-in in ` +
        `${STAND_INS_FILE}, and say how in the entry's "covered".`,
    );
  }
  for (const [name, entry] of Object.entries(table.packages ?? {})) {
    for (const [feature, needs] of Object.entries(entry?.needs ?? {})) {
      if (!above(needs) || isCovered(needs)) continue;
      problems.push(
        `${TABLE_FILE}: the bundled package ${name} needs ${feature}, which is above the phone build's floor, ` +
          `${floorText(floor)}. ${firstHave(needs)} Use another version or build of the package, or say how the ` +
          `phone build copes in that need's "covered".`,
      );
    }
  }
  return problems;
}

/**
 * What an engine at `version` lacks of the table's features: the features the code uses with their places, then
 * what the table says the bundled packages need. `engine` is "ios" or "webview".
 */
export function lacking(table, uses, engine, version) {
  const lacks = (needs) => needs === null || compareVersions(needs, version) > 0;
  const used = byFeature(uses);
  const features = Object.entries(table.features ?? {})
    .filter(([, entry]) => lacks(entry[engine]))
    .map(([feature, entry]) => ({
      feature,
      needs: entry[engine],
      note: entry.note,
      covered: entry.covered,
      uses: used.get(feature) ?? [],
    }));
  const packages = Object.entries(table.packages ?? {}).flatMap(([name, entry]) =>
    Object.entries(entry.needs ?? {})
      .filter(([, needs]) => lacks(needs[engine]))
      .map(([feature, needs]) => ({ package: name, feature, needs: needs[engine] })),
  );
  return { features, packages };
}

/** What `lacking` found, as lines a person reads. */
export function formatLacking(engine, version, { features, packages }) {
  const placeCount = features.reduce((sum, entry) => sum + entry.uses.length, 0);
  const fileCount = new Set(features.flatMap((entry) => entry.uses.map((use) => use.file))).size;
  const lines = [
    `${ENGINES[engine]} ${version} lacks ${counted(features.length, "feature")} the phone build's code uses, in ` +
      `${counted(placeCount, "place")} in ${counted(fileCount, "file")}${features.length ? ":" : "."}`,
  ];
  for (const entry of features) {
    const needs = entry.needs === null ? "no version yet" : `${ENGINES[engine]} ${entry.needs}`;
    const note = (entry.note ? ` Note: ${entry.note}.` : "") + (entry.covered ? ` Covered: ${entry.covered}.` : "");
    lines.push(
      `  ${entry.feature} (${needs}): ${counted(entry.uses.length, "place")}: ${places(entry.uses, 5)}.${note}`,
    );
  }
  if (packages.length > 0) {
    lines.push(`and the bundled packages, as a search of their code found (see "packages" in ${TABLE_FILE}):`);
    for (const entry of packages) {
      lines.push(
        `  ${entry.package}: ${entry.feature} (${entry.needs === null ? "no version yet" : `${ENGINES[engine]} ${entry.needs}`})`,
      );
    }
  }
  return lines.join("\n");
}

/**
 * The table's problems and each floor's report (`floors` holds [engine, version] pairs). A table with problems gets
 * no report: a feature it misses or a version it misreads would be left out of the report, not named in it.
 */
export function floorReports(table, uses, packages, floors) {
  const problems = checkTable(uses, table, packages);
  const reports =
    problems.length > 0
      ? []
      : floors.map(([engine, version]) => formatLacking(engine, version, lacking(table, uses, engine, version)));
  return { problems, reports };
}

async function main(args) {
  const started = performance.now();
  // A flag given without a version fails, rather than being dropped from a run that then passes with no report.
  const floors = Object.keys(ENGINES)
    .filter((engine) => args.includes(`--${engine}`))
    .map((engine) => [engine, args[args.indexOf(`--${engine}`) + 1]]);
  for (const [engine, version] of floors) {
    if (!VERSION.test(version ?? ""))
      throw new Error(`--${engine} takes a version such as 16.4${version ? `, not ${version}` : ""}`);
  }
  const table = JSON.parse(readFileSync(join(repositoryRoot, TABLE_FILE), "utf8"));
  const { files, packages, uses } = await findWebFeatures();
  const { problems, reports } = floorReports(table, uses, packages, floors);
  const seconds = ((performance.now() - started) / 1000).toFixed(1);
  if (args.includes("--list")) {
    for (const [feature, found] of byFeature(uses)) {
      const entry = table.features?.[feature];
      const needs = entry ? ` (iOS ${entry.ios ?? "none"}, WebView ${entry.webview ?? "none"})` : "";
      const covered = isCovered(entry) ? ` Covered: ${entry.covered}.` : "";
      console.log(`${feature}${needs}: ${counted(found.length, "place")}: ${places(found, Infinity)}.${covered}`);
    }
  }
  if (problems.length > 0) {
    console.error(problems.join("\n"));
    process.exitCode = 1;
    return;
  }
  for (const report of reports) console.log(report);
  const aboveFloor = checkFloor(uses, table);
  if (aboveFloor.length > 0) {
    console.error(aboveFloor.join("\n"));
    process.exitCode = 1;
    return;
  }
  const fileCount = new Set(uses.map((use) => use.file)).size;
  const covered = Object.values(table.features).filter(isCovered).length;
  console.log(
    `Web features OK: the ${files.length} first-party files the phone build loads use ` +
      `${counted(byFeature(uses).size, "web feature")} in ${counted(uses.length, "place")} in ` +
      `${counted(fileCount, "file")}, and the bundle holds ${counted(packages.size, "package")}, all in ${TABLE_FILE}; ` +
      `the floor, ${floorText(table.floor)}, has them, but for ${counted(covered, "feature")} the phone build covers ` +
      `(${seconds} s).`,
  );
}

// Node runs a script by its real path (by the linked one with --preserve-symlinks-main), so both sides are resolved:
// compared as given, a path through a linked folder would skip the check and exit 0.
if (
  process.argv[1] &&
  existsSync(process.argv[1]) &&
  realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url))
) {
  main(process.argv.slice(2)).catch((error) => {
    console.error(error);
    process.exitCode = 1;
  });
}
