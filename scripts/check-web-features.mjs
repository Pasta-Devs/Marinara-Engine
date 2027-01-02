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
// The build stops at an import a phone has nothing for, but not at code that asks Node for something by name, so the
// check fails on that too, with every place (checkNodeOnly()): a Node global that globals.ts does not supply, and code
// that loads more code or reads its own folder.
// Each feature must be in scripts/web-core-features.json with the first iOS and the first Android WebView that have it,
// from MDN's browser compatibility data, and a feature no file uses any more must leave it. The table also names the
// packages the bundle holds, with what a search of their code found them to need: a package that enters or leaves the
// bundle fails the check until its entry changes, and so does one that starts or stops compiling code (new Function,
// eval), which its "loadsCode" names. The table's "floor" is the oldest iOS and Android WebView the phone build runs
// on, which the maintainer chose (#11270). A feature or a package's need that the floor lacks fails the
// check, with every place, unless its entry's "covered" says how the phone build copes without it: a stand-in in
// platform-web/node/globals.ts, or the test that shows the place works without it. Given other versions, the check
// prints what they lack, with the places:
//   node scripts/check-web-features.mjs [--ios <version>] [--webview <version>] [--list]
// --list prints every feature with every place that uses it, and how the phone build covers it.
// The apps' own scripts in mobile/ are copied into the apps as they are, and the check reads them too (appScripts()):
// - mobile/core/, with what it imports: the page and the worker that load the bundle, held to the same floor and the same
//   table. They run outside the bundle, so no stand-in there covers a place in them.
// - the connect screen, mobile/connect/, which every phone the app installs on shows, so it has a lower floor of its
//   own, the table's "connectFloor". There the check also counts globalThis and built-ins newer than ES2017.
// No build lowers these scripts, so their syntax counts: "syntax" in the table lists what syntaxOf() names, which is what
// an engine with module scripts can still lack. esbuild, which knows the first engines of each syntax, reads them a
// second time (checkSyntax()), so syntax above a floor that syntaxOf() has no name for still fails. Neither sees a
// template literal with an escape that is not valid, U+2028 written in a string, or a #! line, and only syntaxOf() sees a
// numeric separator. Style sheets and attributes of index.html are not read.
// ponytail: what the type checker cannot see is missed: a member read on an `any` value, a name looked up by a key the
// code computes, an object iterated by a call (Array.from, new Map) rather than by for-of or spread, a member the
// library does not declare under any name, read from a value rather than from a global's name, a member of import.meta
// that NODE_PLACES does not name, and an option written into an object with no declared type that reaches the web API
// through a variable or a spread. A feature the code tests for before it uses it still counts, and so does regex text in
// a string that never becomes a RegExp. Packages are judged once, by a search of their code, and only their names are
// checked. Upgrade path: boot the bundle in the oldest engines a chosen floor names (see the pull request that added
// this script).
import { existsSync, readdirSync, readFileSync, realpathSync } from "node:fs";
import { isBuiltin, SourceMap } from "node:module";
import { basename, dirname, join, posix, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { transform } from "esbuild";
import ts from "typescript";
import { buildScriptWorker, buildWebCore, SCRIPT_WORKER_ENTRY } from "./build-web-core.mjs";
import { exportedNames, GLOBALS } from "./web-core-switch.mjs";

const repositoryRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");
export const TABLE_FILE = "scripts/web-core-features.json";
const CODE_FILE = /\.[cm]?[jt]sx?$/u;
// The web's library as TypeScript ships it (lib.dom.d.ts holds the iterables too), with every JavaScript year.
const LIBRARY = ["lib.esnext.d.ts", "lib.dom.d.ts"];
// The JavaScript year of a TypeScript library file: 2023 for lib.es2023.array.d.ts.
const LIBRARY_YEAR = /^lib\.es(\d+|next)\./u;
// TypeScript's library files for shared memory, of any year.
const SHARED_MEMORY = /^lib\.es20\d\d\.sharedmemory\./u;
/** Node's globals. A phone has the ones platform-web/node/globals.ts supplies. */
const NODE_GLOBALS = new Set(["process", "Buffer", "setImmediate", "global", "require", "__dirname", "__filename"]);
/** What import.meta says of a module's place on disk, which a file inside a bundle does not have. */
const NODE_PLACES = new Set(["dirname", "filename", "resolve"]);
/** The places that load code on purpose, one entry for each. */
const LOADS_CODE_ON_PURPOSE = [
  // Runs a package's phone server file, one script that gets everything it needs as parameters.
  { file: "packages/server/src/platform-web/capability-runtime-snapshots.ts", what: "new Function" },
];
/** What a package's text has when it compiles code at run time. A mention in a comment counts too. */
const COMPILES_CODE = /\bnew Function\(|(?<![.\w])eval\(/u;
/** The connect screen's folder: its page and its scripts. */
const CONNECT = "mobile/connect";
const toPosix = (path) => path.split(sep).join("/");
const compare = (a, b) => (a < b ? -1 : a > b ? 1 : 0);
/** Uses by feature, then by place. */
const byPlace = (a, b) => compare(a.feature, b.feature) || compare(a.file, b.file) || a.line - b.line;

/** The npm package a bundled file belongs to, read from its path through node_modules, with the package's folder. */
function packageOf(path) {
  const at = path.lastIndexOf("node_modules/");
  if (at < 0) return null;
  const parts = path.slice(at + "node_modules/".length).split("/");
  const name = parts[0].startsWith("@") ? `${parts[0]}/${parts[1]}` : parts[0];
  return { name, folder: path.slice(0, at + "node_modules/".length) + name };
}

/**
 * What the phone bundle loads, with the worker beside it that a custom tool's script runs in, read from esbuild's record
 * of the builds scripts/build-web-core.mjs makes from the repository at `root`: the first-party code files (repository
 * paths) and which of them the worker loads, what each of their imports resolved to, and the npm packages they hold, by
 * name, with their versions. `compiling` has those whose bundled code compiles code at run time, with a file that does.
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
  const inputs = { ...metafile.inputs };
  const workerFiles = new Set();
  if (existsSync(join(root, SCRIPT_WORKER_ENTRY))) {
    const { modules } = await buildScriptWorker({ root, minify: false, plugins: [record] });
    for (const path of modules) {
      inputs[path] = metafile.inputs[path];
      workerFiles.add(path);
    }
  }
  const files = [];
  const imports = new Map();
  const packages = new Map();
  const compiling = new Map();
  for (const [path, input] of Object.entries(inputs)) {
    const owner = packageOf(path);
    if (owner) {
      if (!packages.has(owner.name)) {
        const manifest = join(root, owner.folder, "package.json");
        packages.set(owner.name, existsSync(manifest) ? JSON.parse(readFileSync(manifest, "utf8")).version : null);
      }
      if (!compiling.has(owner.name) && COMPILES_CODE.test(readFileSync(join(root, path), "utf8")))
        compiling.set(owner.name, path.slice(owner.folder.length + 1));
    } else if (path.startsWith("packages/") && CODE_FILE.test(path)) {
      files.push(path);
      imports.set(path, new Map(input.imports.filter((edge) => edge.original).map((e) => [e.original, e.path])));
    }
  }
  return {
    root,
    files: files.sort(compare),
    workerFiles,
    imports,
    packages: new Map([...packages].sort((a, b) => compare(a[0], b[0]))),
    compiling,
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

/**
 * The features of a regular expression an older engine refuses, from its pattern and its flags; with `older`, those of
 * ES2018 and ES2022 as well.
 */
export function regexFeatures(pattern, flags = "", older = false) {
  const found = new Set();
  const groups = [];
  for (const [index, char] of patternSyntax(pattern)) {
    if (char !== "(" || pattern[index + 1] !== "?") continue;
    const rest = pattern.slice(index + 2);
    if (/^<[=!]/u.test(rest)) found.add("RegExp lookbehind assertion");
    else if (/^[ims]*-?[ims]*:/u.test(rest) && !rest.startsWith(":")) found.add("RegExp modifiers");
    const group = /^<([^>=!]+)>/u.exec(rest)?.[1];
    if (group && older) found.add("RegExp named group");
    if (group && groups.includes(group)) found.add("RegExp duplicate named groups");
    if (group) groups.push(group);
  }
  if (flags.includes("v")) found.add("RegExp v flag");
  if (older) {
    if (flags.includes("s")) found.add("RegExp s flag");
    if (flags.includes("d")) found.add("RegExp d flag");
    if (/[uv]/u.test(flags) && /(?<!\\)(?:\\\\)*\\p\{/iu.test(pattern)) found.add("RegExp Unicode property escape");
  }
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

/** The name node of a member read by a dot, or by a written key; null for anything else. */
const memberKey = (node) =>
  ts.isPropertyAccessExpression(node)
    ? node.name
    : ts.isElementAccessExpression(node) && ts.isStringLiteralLike(node.argumentExpression)
      ? node.argumentExpression
      : null;

const LOGICAL_ASSIGNMENT = "logical assignment (??=, ||=, &&=)";
/** Syntax that is a node of its own kind, by its name in the table's "syntax". */
const SYNTAX_KINDS = new Map([
  [ts.SyntaxKind.QuestionDotToken, "optional chaining (?.)"],
  [ts.SyntaxKind.QuestionQuestionToken, "nullish coalescing (??)"],
  [ts.SyntaxKind.QuestionQuestionEqualsToken, LOGICAL_ASSIGNMENT],
  [ts.SyntaxKind.BarBarEqualsToken, LOGICAL_ASSIGNMENT],
  [ts.SyntaxKind.AmpersandAmpersandEqualsToken, LOGICAL_ASSIGNMENT],
  [ts.SyntaxKind.BigIntLiteral, "BigInt literal"],
  [ts.SyntaxKind.ClassStaticBlockDeclaration, "class static block"],
  [ts.SyntaxKind.NamespaceExport, "export * as"],
  [ts.SyntaxKind.ImportAttributes, "import attributes"],
]);

const isAsync = (node) => Boolean(node?.modifiers?.some(({ kind }) => kind === ts.SyntaxKind.AsyncKeyword));

/** The table's name for the syntax `node` is, when an engine that runs a module script may lack it; or null. */
function syntaxOf(node, source) {
  // The scan does not go into an import declaration.
  if (ts.isImportDeclaration(node)) return node.attributes ? "import attributes" : null;
  if (ts.isAwaitExpression(node) || (ts.isForOfStatement(node) && node.awaitModifier)) {
    if (!ts.getContainingFunction(node)) return "top-level await";
    return ts.isForOfStatement(node) ? "for await" : null;
  }
  if (ts.isCatchClause(node)) return node.variableDeclaration ? null : "catch without a binding";
  if (ts.isNumericLiteral(node)) return node.getText(source).includes("_") ? "numeric separator" : null;
  if (ts.isMetaProperty(node)) return node.keywordToken === ts.SyntaxKind.ImportKeyword ? "import.meta" : null;
  if (ts.isCallExpression(node) && node.expression.kind === ts.SyntaxKind.ImportKeyword)
    return node.arguments.length > 1 ? "import attributes" : "import()";
  if (ts.isPropertyDeclaration(node)) return ts.isPrivateIdentifier(node.name) ? "private class field" : "class field";
  if (ts.isMethodDeclaration(node) || ts.isAccessor(node)) {
    if (ts.isPrivateIdentifier(node.name)) return "private class method";
  } else if (ts.isBinaryExpression(node) && ts.isPrivateIdentifier(node.left)) return "#name in";
  if (node.asteriskToken && isAsync(node)) return "async generator";
  return SYNTAX_KINDS.get(node.kind) ?? null;
}

/**
 * Every use of a web feature in `files` (repository paths under `root`, as the bundle has them), read with the type
 * checker: `uses`, each { feature, file, line }, sorted. `imports` maps each file to what its imports resolved to in the
 * bundle, so the checker follows the phone build's switch; `supplied` names the globals the phone build supplies itself.
 * JavaScript built-ins newer than the year `since` count, and with `syntax`, so does the syntax of files no build lowers.
 * Without `syntax`, `nodeOnly` holds what the files ask of Node by name, each { what, file, line }: a global that
 * `supplied` lacks, or any in `workerFiles`, whose bundle gets none; code that loads code; and a module's place on disk.
 */
export function scanWebFeatures({
  root,
  files,
  imports = new Map(),
  supplied = [],
  workerFiles = new Set(),
  since = 2022,
  syntax = false,
}) {
  const older = since < 2022;
  const counts = (library) => {
    const year = LIBRARY_YEAR.exec(library)?.[1];
    return library === "lib.dom.d.ts" || year === "next" || Number(year) > since || SHARED_MEMORY.test(library);
  };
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
  // Null for what is not newer than `since` (but Intl and shared memory) and for a member read from a plain options or result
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

  // Whether the bundle's own code declares a name, so that it is not the engine's global.
  const isDeclared = (symbol) =>
    Boolean(
      symbol?.declarations?.some(
        (node) =>
          !node.getSourceFile().isDeclarationFile && !(ts.getCombinedModifierFlags(node) & ts.ModifierFlags.Ambient),
      ),
    );
  // Parentheses, casts and `!` are gone at run time.
  const isWrapper = (node) =>
    ts.isParenthesizedExpression(node) ||
    ts.isAssertionExpression(node) ||
    ts.isSatisfiesExpression(node) ||
    ts.isNonNullExpression(node);
  // What `node` asks of Node by name, or null. `given` names the globals its bundle supplies.
  const nodeOnlyOf = (node, given) => {
    if (ts.isCallExpression(node) && node.expression.kind === ts.SyntaxKind.ImportKeyword)
      return node.arguments[0] && ts.isStringLiteralLike(node.arguments[0]) ? null : "a computed import()";
    const key = memberKey(node);
    if (!key && !ts.isIdentifier(node)) return null;
    const { text } = key ?? node;
    let owner = key && node.expression;
    while (owner && isWrapper(owner)) owner = owner.expression;
    if (owner && ts.isMetaProperty(owner)) return NODE_PLACES.has(text) ? `import.meta.${text}` : null;
    let whole = node;
    while (isWrapper(whole.parent)) whole = whole.parent;
    const { parent } = whole;
    const isCalled = (ts.isCallExpression(parent) || ts.isNewExpression(parent)) && parent.expression === whole;
    if (text === "createRequire") return isCalled ? text : null;
    const ofGlobalThis = owner && ts.isIdentifier(owner) && owner.text === "globalThis";
    // The bundle's own global takes the place of a bare name and adds nothing to globalThis. instanceof Function loads
    // nothing.
    const asks =
      text === "Function"
        ? isCalled
        : text === "eval" || (NODE_GLOBALS.has(text) && (ofGlobalThis || !given.includes(text)));
    // typeof only asks whether there is one.
    if (!asks || ts.isTypeOfExpression(parent)) return null;
    const what = text === "Function" ? "new Function" : text;
    // A type that has the member as optional, (globalThis as { process?: X }).process, makes the code work without it.
    if (key) return ofGlobalThis && !(checker.getSymbolAtLocation(key)?.flags & ts.SymbolFlags.Optional) ? what : null;
    // The name of a member: it.require, or const { require: load } = it.
    if ((ts.isPropertyAccessExpression(parent) && parent.name === node) || parent.propertyName === node) return null;
    const symbol = ts.isShorthandPropertyAssignment(parent)
      ? checker.getShorthandAssignmentValueSymbol(parent)
      : checker.getSymbolAtLocation(node);
    return isDeclared(symbol) ? null : what;
  };

  const uses = [];
  const nodeOnly = [];
  for (const [index, path] of sources.entries()) {
    const given = workerFiles.has(files[index]) ? [] : supplied;
    const source = program.getSourceFile(join(root, path));
    const lineOf = (node) => source.getLineAndCharacterOfPosition(node.getStart(source)).line + 1;
    const record = (feature, node) => uses.push({ feature, file: path, line: lineOf(node) });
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
      if (free && given.includes(nameNode.text)) return;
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
        if (!ts.isIdentifier(expression) || !given.includes(expression.text))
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
      const named = syntax && syntaxOf(node, source);
      if (named) record(named, node);
      // Types are gone at run time, and so is what `declare` and `import type` name.
      if (ts.isTypeNode(node) && !ts.isExpressionWithTypeArguments(node)) return;
      if (ts.isInterfaceDeclaration(node) || ts.isTypeAliasDeclaration(node) || ts.isImportDeclaration(node)) return;
      if (ts.isHeritageClause(node) && node.token === ts.SyntaxKind.ImplementsKeyword) return;
      if (ts.canHaveModifiers(node) && ts.getModifiers(node)?.some((m) => m.kind === ts.SyntaxKind.DeclareKeyword))
        return;
      const what = syntax ? null : nodeOnlyOf(node, given);
      if (what) nodeOnly.push({ what, file: path, line: lineOf(node) });
      // The switch writes import.meta.url in the bundle.
      if (!syntax && ts.isPropertyAccessExpression(node) && ts.isMetaProperty(node.expression)) return;
      // A name the library declares nowhere is asked about only when read, by a dot or a written key, from a global's
      // own name.
      const key = memberKey(node);
      if (
        key &&
        !candidates.has(key.text) &&
        ts.isIdentifier(node.expression) &&
        globalInterfaces.has(node.expression.text) &&
        !checker.getSymbolAtLocation(key)
      ) {
        recordUndeclared(node.expression, key);
      }

      if (older && ts.isIdentifier(node) && node.text === "globalThis") {
        // The checker's own symbol, which no library file declares.
        if (!checker.getSymbolAtLocation(node)?.declarations?.length) record("globalThis", node);
      } else if (ts.isIdentifier(node) && candidates.has(node.text)) {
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
        recordIteration(node.expression, isAsync(ts.getContainingFunction(node)));
      } else if (ts.isRegularExpressionLiteral(node)) {
        const [, pattern, flags] = /^\/(.*)\/([a-z]*)$/su.exec(node.text);
        // A literal an engine cannot read stops the whole bundle from loading, not only the line.
        for (const feature of regexFeatures(pattern, flags, older)) record(`${feature} (literal)`, node);
      } else if (
        literalText(node) !== null &&
        !ts.isTaggedTemplateExpression(node.parent) &&
        !ts.isImportDeclaration(node.parent) &&
        !ts.isExternalModuleReference(node.parent)
      ) {
        // Text a RegExp is built from at run time: throws where it runs.
        const text = literalText(node);
        const call = node.parent;
        const [pattern, flags] =
          (ts.isNewExpression(call) || ts.isCallExpression(call)) &&
          ts.isIdentifier(call.expression) &&
          call.expression.text === "RegExp"
            ? (call.arguments ?? [])
            : [];
        // \p is a property escape only beside the u or v flag, which is the other argument.
        const unicode = node === pattern && flags && /[uv]/u.test(literalText(flags) ?? "") ? "u" : "";
        const found = node === flags ? regexFeatures("", text, older) : regexFeatures(text, unicode, older);
        for (const feature of found) record(feature, node);
      }
      ts.forEachChild(node, visit);
    };
    visit(source);
  }
  return { uses: uses.sort(byPlace), nodeOnly };
}

/**
 * The scripts the apps carry as they are (mobile/build-core.mjs, build-ios-core.mjs and `cap sync` copy them), as
 * repository paths: `core`, every script in mobile/core/ with what those import, and `connect`, what the connect screen
 * loads, with any script in mobile/connect/ that neither page loads. A script both load is in both. `modules` holds the
 * screen's module script tags, as uses.
 */
export function appScripts(root) {
  const scriptsIn = (folder) =>
    existsSync(join(root, folder))
      ? readdirSync(join(root, folder), { recursive: true })
          .filter((name) => CODE_FILE.test(name))
          .map((name) => `${folder}/${toPosix(name)}`)
      : [];
  const withImports = (scripts) => {
    const found = new Set();
    const add = (file) => {
      if (found.has(file) || !existsSync(join(root, file))) return;
      found.add(file);
      const { importedFiles } = ts.preProcessFile(readFileSync(join(root, file), "utf8"), true, true);
      for (const { fileName } of importedFiles)
        if (fileName.startsWith(".")) add(posix.join(posix.dirname(file), fileName));
    };
    scripts.forEach(add);
    return [...found].sort(compare);
  };
  const page = `${CONNECT}/index.html`;
  const loaded = [];
  const modules = [];
  const html = existsSync(join(root, page)) ? readFileSync(join(root, page), "utf8") : "";
  // The page's policy lets no script run that is written in it.
  for (const { 0: tag, index } of html.matchAll(/<script\b[^>]*>/giu)) {
    const src = /\ssrc="([^"]+)"/iu.exec(tag)?.[1];
    if (src) loaded.push(posix.join(CONNECT, src));
    const line = html.slice(0, index).split("\n").length;
    if (/\stype="module"/iu.test(tag)) modules.push({ feature: "module script", file: page, line });
  }
  const core = withImports(scriptsIn("mobile/core"));
  const unclaimed = scriptsIn(CONNECT).filter((file) => !core.includes(file));
  return { core, connect: withImports([...loaded, ...unclaimed]), modules };
}

/**
 * Every web feature the phone build's own code uses and what it asks of Node (`nodeOnly`), with what the bundle holds,
 * and what the apps' own scripts use: `core` and `connect`, each with its files and uses. From the repository at `root`.
 */
export async function findWebFeatures(givenRoot = repositoryRoot) {
  const { root, files, workerFiles, imports, packages, compiling } = await phoneBuildFiles(givenRoot);
  const supplied = existsSync(join(root, GLOBALS)) ? exportedNames(join(root, GLOBALS)) : [];
  const { core, connect, modules } = appScripts(root);
  return {
    root,
    files,
    workerFiles,
    packages,
    compiling,
    supplied,
    ...scanWebFeatures({ root, files, imports, supplied, workerFiles }),
    core: { files: core, uses: scanWebFeatures({ root, files: core, syntax: true }).uses },
    connect: {
      files: connect,
      uses: [...modules, ...scanWebFeatures({ root, files: connect, since: 2017, syntax: true }).uses],
    },
  };
}

/** Every use findWebFeatures() found, the apps' own scripts' included. */
export const everyUse = ({ uses, core, connect }) => [...uses, ...core.uses, ...connect.uses].sort(byPlace);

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
  // Every syntax the check has a name for, used or not.
  const syntax = table.syntax ?? {};
  const used = byFeature(uses);
  for (const [feature, found] of used) {
    if (Object.hasOwn(features, feature) || Object.hasOwn(syntax, feature)) continue;
    for (const use of found) {
      problems.push(
        `${use.file}:${use.line}: ${feature} is not in ${TABLE_FILE}, which lists every web feature the phone ` +
          "apps' code uses, so that an older web view's lack of one is not found on a phone. Add its entry: its " +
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
  for (const [name, entry] of Object.entries(syntax)) checkVersions(name, entry);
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
  for (const [what, entries] of Object.entries({ features, syntax })) {
    if (Object.keys(entries).join("\n") !== Object.keys(entries).sort(compare).join("\n"))
      problems.push(`${TABLE_FILE}: keep the ${what} sorted.`);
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
/** What runs on each of the table's floors. */
const RUNS = { floor: "the phone build", connectFloor: "the connect screen" };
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

/** The engines `floor` gives no version for that can be read. */
const unreadIn = (floor) => Object.keys(ENGINES).filter((engine) => !VERSION.test(String(floor?.[engine])));
const isAbove = (entry, floor) =>
  Object.keys(ENGINES).some((engine) => entry[engine] === null || compareVersions(entry[engine], floor[engine]) > 0);
const isAppScript = (use) => use.file.startsWith("mobile/");

/**
 * What the table's floor (its oldest iOS and Android WebView) lacks and the phone build does not cover: readable
 * messages, one for each feature the code uses with every place, and one for each need of a bundled package. None when
 * the floor has all of it, or an entry's "covered" says how the phone build copes without it, which it does for the
 * bundle's own files alone. With "connectFloor" as `key`, the same for the connect screen's uses and its floor.
 */
export function checkFloor(uses, table, key = "floor") {
  const floor = table[key];
  const unread = unreadIn(floor);
  if (unread.length > 0) {
    return unread.map(
      (engine) => `${TABLE_FILE}: "${key}" needs "${engine}": the oldest version ${RUNS[key]} runs on.`,
    );
  }
  const used = byFeature(uses);
  const problems = [];
  for (const [feature, entry] of Object.entries({ ...table.features, ...table.syntax })) {
    if (!isAbove(entry, floor)) continue;
    const found = (used.get(feature) ?? []).filter((use) => isAppScript(use) || !isCovered(entry));
    if (found.length === 0) continue;
    problems.push(
      `${feature} is above ${RUNS[key]}'s floor, ${floorText(floor)} ("${key}" in ${TABLE_FILE}). ` +
        `${firstHave(entry)} ${counted(found.length, "place")}: ${places(found, Infinity)}. Rewrite each place ` +
        "with what the floor has." +
        (found.some(isAppScript)
          ? " The apps carry the scripts in mobile/ as they are, so nothing lowers or covers a place there."
          : "") +
        (found.every(isAppScript)
          ? ""
          : ` If only the phone build needs it, cover it there instead, with a stand-in in ${STAND_INS_FILE}, and say ` +
            `how in the entry's "covered".`),
    );
  }
  for (const [name, entry] of Object.entries(key === "floor" ? (table.packages ?? {}) : {})) {
    for (const [feature, needs] of Object.entries(entry?.needs ?? {})) {
      if (!isAbove(needs, floor) || isCovered(needs)) continue;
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
 * What esbuild finds in the apps' own scripts that their floor lacks and `uses` does not name: it writes each file as it
 * is and once more for the floor's engines, and syntax they lack comes out otherwise or is refused.
 */
export async function checkSyntax(root, { files, uses }, table, key = "floor") {
  const floor = table[key];
  if (unreadIn(floor).length > 0) return [];
  const target = [`ios${floor.ios}`, `chrome${floor.webview}`];
  // esbuild has WebViews before 62 lack every template literal, for how they treat a tagged one's object, and every
  // engine lack property escapes, for the newest Unicode's. syntaxOf() and regexFeatures() go by MDN there.
  const supported = { "template-literal": true, "regexp-unicode-property-escapes": true };
  const named = new Set(
    uses
      .filter((use) => table.syntax?.[use.feature] && isAbove(table.syntax[use.feature], floor))
      .map((use) => use.file),
  );
  const problems = [];
  for (const file of files.filter((name) => !named.has(name))) {
    const code = readFileSync(join(root, file), "utf8");
    const problem = (line, found) =>
      problems.push(
        `${file}:${line}: ${RUNS[key]}'s floor, ${floorText(floor)} ("${key}" in ${TABLE_FILE}), lacks syntax this ` +
          `line has: ${found}. Rewrite it with what the floor has: the apps carry the scripts in mobile/ as they are.`,
      );
    const asIs = await transform(code, { target: "esnext", sourcemap: "external" });
    try {
      const lowered = await transform(code, { target, supported, logLevel: "silent" });
      if (lowered.code === asIs.code) continue;
      const kept = new Set(lowered.code.split("\n"));
      const lines = asIs.code.split("\n");
      const at = Math.max(
        0,
        lines.findIndex((line) => !kept.has(line)),
      );
      const { originalLine } = new SourceMap(JSON.parse(asIs.map)).findEntry(at, 0);
      problem(originalLine + 1, `esbuild rewrites ${lines[at].trim()}`);
    } catch (error) {
      if (!error.errors?.[0]?.location) throw error;
      for (const { location, text } of error.errors) problem(location.line, text);
    }
  }
  return problems;
}

/**
 * What the phone build's code asks of Node (`nodeOnly`) that `allowed` does not name: readable messages, one for each
 * place. An entry of `allowed` stands for one place, and one that no place needs any more must go.
 */
export function checkNodeOnly(nodeOnly, allowed = LOADS_CODE_ON_PURPOSE) {
  const unused = [...allowed];
  const problems = [];
  for (const { what, file, line } of nodeOnly) {
    const entry = unused.findIndex((place) => place.file === file && place.what === what);
    if (entry >= 0) unused.splice(entry, 1);
    else
      problems.push(
        `${file}:${line}: ${what} does not work in the phone build as it does on Node. The phone build is one bundle in ` +
          "a web view: it has no other file to load and no folder of its own, its only Node globals are the ones " +
          `${STAND_INS_FILE} supplies, and what the build changes does not reach code compiled at run time. Write it ` +
          "another way, give the platform module a web version, or supply the global. If a phone can run this place, " +
          "name it in LOADS_CODE_ON_PURPOSE in scripts/check-web-features.mjs.",
      );
  }
  for (const { what, file } of unused)
    problems.push(
      `scripts/check-web-features.mjs: ${file} no longer has ${what}; remove its LOADS_CODE_ON_PURPOSE entry.`,
    );
  return problems;
}

/**
 * The bundled packages that compile code (`compiling`) without a "loadsCode" in their entry in `table`, and the entries
 * that have one for a package that does not.
 */
function checkPackageCode(compiling, { packages = {} }) {
  const problems = [];
  for (const [name, file] of compiling) {
    if (!packages[name]?.loadsCode)
      problems.push(
        `${TABLE_FILE}: the bundled package ${name} has new Function( or eval( in ${file}. The policy in ` +
          "mobile/core/index.html allows it, but what the build changes does not reach code compiled at run time. " +
          `Check that a phone can run it, and say in the "loadsCode" of its entry what it compiles.`,
      );
  }
  for (const [name, { loadsCode }] of Object.entries(packages)) {
    if (loadsCode && !compiling.has(name))
      problems.push(
        `${TABLE_FILE}: ${name} no longer has new Function( or eval(; remove the "loadsCode" of its entry.`,
      );
  }
  return problems;
}

/**
 * What the phone build's code asks of Node, the bundled packages that compile code, and what each floor, the phone
 * build's and the connect screen's, lacks of the features findWebFeatures() found.
 */
export async function checkFloors({ root, uses, nodeOnly, compiling, core, connect }, table) {
  return [
    ...checkNodeOnly(nodeOnly),
    ...checkPackageCode(compiling, table),
    ...checkFloor([...uses, ...core.uses], table),
    ...(await checkSyntax(root, core, table)),
    ...checkFloor(connect.uses, table, "connectFloor"),
    ...(await checkSyntax(root, connect, table, "connectFloor")),
  ];
}

/**
 * What an engine at `version` lacks of the table's features: the features the code uses with their places, then
 * what the table says the bundled packages need. `engine` is "ios" or "webview".
 */
export function lacking(table, uses, engine, version) {
  const lacks = (needs) => needs === null || compareVersions(needs, version) > 0;
  const used = byFeature(uses);
  const features = Object.entries({ ...table.features, ...table.syntax })
    .filter(([feature, entry]) => used.has(feature) && lacks(entry[engine]))
    .map(([feature, entry]) => ({
      feature,
      needs: entry[engine],
      note: entry.note,
      covered: entry.covered,
      uses: used.get(feature),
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
    `${ENGINES[engine]} ${version} lacks ${counted(features.length, "feature")} the phone apps' code uses, in ` +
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
  const found = await findWebFeatures();
  const { files, packages, uses, core, connect } = found;
  // A folder that moved would otherwise leave its scripts unread and the check green.
  if (core.files.length === 0 || connect.files.length === 0)
    throw new Error(`No scripts to read in mobile/core/ or ${CONNECT}/: tell appScripts() where they are`);
  const { problems, reports } = floorReports(table, everyUse(found), packages, floors);
  const aboveFloor = problems.length > 0 ? [] : await checkFloors(found, table);
  const seconds = ((performance.now() - started) / 1000).toFixed(1);
  if (args.includes("--list")) {
    for (const [feature, used] of byFeature(everyUse(found))) {
      const entry = table.features?.[feature] ?? table.syntax?.[feature];
      const needs = entry ? ` (iOS ${entry.ios ?? "none"}, WebView ${entry.webview ?? "none"})` : "";
      const covered = isCovered(entry) ? ` Covered: ${entry.covered}.` : "";
      console.log(`${feature}${needs}: ${counted(used.length, "place")}: ${places(used, Infinity)}.${covered}`);
    }
  }
  if (problems.length > 0) {
    console.error(problems.join("\n"));
    process.exitCode = 1;
    return;
  }
  for (const report of reports) console.log(report);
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
      `the floor, ${floorText(table.floor)}, has them, but for ${counted(covered, "feature")} the phone build covers. ` +
      `The ${counted(core.files.length, "script")} of the core's page keep to that floor, and the connect screen's ` +
      `${connect.files.length} to ${floorText(table.connectFloor)} (${seconds} s).`,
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
