#!/usr/bin/env node
// The third-party notices of a phone app (#11270): one text file with the Engine's own licence, the address of its source
// and the commit, then every package in the app, with its version, its licence and the text the licence asks to keep.
// The app's builds minify that text away. mobile/build-notices.mjs runs this script at the end of each app's build, so
// the file is written from what the app holds, never by hand:
//   node scripts/third-party-notices.mjs --app <Android|iPhone> --out <file> [--core <list>] [--interface <list>]
//     [--connect <list>] [--native <file>]
// - a list is JSON: the files a bundle holds, relative to the repository. scripts/build-web-core.mjs writes the core's
//   from esbuild's metafile (MODULES_FILE), the client's build writes the interface's from Rollup's output
//   (packages/client/scripts/list-modules.mjs), scripts/build-qr-decoder.mjs that of the connect screen's QR decoder;
// - the native file names what the app links beside them: { "projects": folders of npm packages, "libraries": the
//   Android libraries from Maven, as mobile/android/app/build.gradle lists them }.
// An entry's text is the package's own licence and NOTICE files. A package without a licence file gets the standard
// text (licence-texts.json) when its licence is one of those and its copyright line can be read. Code that is no
// package of its own (ported into the Engine, held inside a package, added by a build tool) comes from
// ported-sources.json. Whatever is left ends the build with its name: nothing is left out quietly.
// Only Node's own modules are imported: the iPhone app's build runs this without the root's packages.
import { existsSync, readdirSync, readFileSync, realpathSync, statSync, writeFileSync } from "node:fs";
import { dirname, join, relative, resolve, sep } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { parseArgs } from "node:util";
import { resolveCommit } from "../packages/server/scripts/write-build-meta.mjs";

const repositoryRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const readJson = (file) => JSON.parse(readFileSync(file, "utf8"));
const STANDARD_TEXTS = readJson(join(repositoryRoot, "scripts/licence-texts.json"));
/** Code in the apps that is no package of its own; `covers` says where it is, with "*" at the end for a prefix. */
export const PORTED_SOURCES = readJson(join(repositoryRoot, "scripts/ported-sources.json"));
/** The build fails when a file under this folder names a source in this comment that PORTED_SOURCES does not have. */
const PORTED_COMMENT = /Ported code: (.+?) \(see scripts\/ported-sources\.json\)/gu;
const PORTED_FOLDER = "packages/server/src/platform-web";
/** The Engine's own licence is in the file once, in the Engine's entry, and others under the same one point to it. */
const ENGINE_LICENCE_FILE = "LICENSE";
const AS_THE_ENGINE =
  "Its licence is the GNU Affero General Public License, version 3, whose text is in the entry for Marinara Engine.";

const LICENCE_FILE = /^(?:licen[sc]e|copying)(?:[-_. ][^/]*)?$/iu;
const NOTICE_FILE = /^(?:notice|third[-_ ]?party[-_ ]?(?:notices?|licen[sc]es?))(?:[-_. ][^/]*)?$/iu;
const CODE_FILE = /\.(?:[cm]?[jt]sx?|json|html|class)$/iu;
/** A comment that tools which strip comments are asked to keep, or one with a copyright line. */
const LEGAL_COMMENT =
  /^\/[*/]!|@(?:licen[sc]e|preserve|licstart)\b|copyright\s*(?:\(c\)|©|[12]\d{3})|\(c\)\s*[12]\d{3}/iu;
const COMMENTS = /\/\*[\s\S]*?\*\/|(?:^[ \t]*\/\/.*(?:\n|$))+/gmu;
const COPYRIGHT_LINE = /^[\s#>*/-]*(?:copyright\b.*(?:\(c\)|©|\d{4})|\(c\)\s*\d{4}|©\s*\d{4})/iu;
/** The Apache licence's own form to fill in, and the licence texts' own copyright. */
const NOT_THE_PACKAGES = /\[yyyy\]|\{yyyy\}|<year>|Free Software Foundation/u;

const NATIVE_SOURCE = /\.(?:java|kt|swift|m|h|js)$/u;
/** Where a notice belongs, as its "In:" line says it: the bundles, and what the app links beside them. */
const CORE = "the Engine's core";
const INTERFACE = "the interface";
const CONNECT = "the connect screen";
const NATIVE = "the native part";

const toPosix = (path) => path.split(sep).join("/");
const compare = (a, b) => (a < b ? -1 : a > b ? 1 : 0);
const readText = (file) =>
  readFileSync(file, "utf8")
    .replace(/^\uFEFF/u, "")
    .replace(/\r\n?/gu, "\n");
const tidy = (text) => text.replace(/^(?:[ \t]*\n)+|\s+$/gu, "");
const oneLine = (text) => text.replace(/\s+/gu, " ").trim();
const copyrightLines = (text) =>
  text
    .split("\n")
    .filter((line) => COPYRIGHT_LINE.test(line) && !NOT_THE_PACKAGES.test(line))
    .map((line) => line.replace(/^[\s#>*/-]+|[\s*/]+$/gu, ""));

/** The nearest folder at or above `path` whose package.json has a name and a version, or null. */
function packageAt(path) {
  for (let folder = path; ; folder = dirname(folder)) {
    const file = join(folder, "package.json");
    if (existsSync(file)) {
      const manifest = readJson(file);
      if (manifest.name && manifest.version) return { folder, manifest };
    }
    if (folder === dirname(folder)) return null;
  }
}

/** The folder of the installed package `name` as code in `folder` would find it. */
function installed(name, folder) {
  for (let at = realpathSync(folder); at !== dirname(at); at = dirname(at)) {
    const found = join(at, "node_modules", name);
    if (existsSync(join(found, "package.json"))) return realpathSync(found);
  }
  throw new Error(`${name}, which scripts/ported-sources.json names, is not installed for ${folder}`);
}

/** The licence a package.json names: an SPDX identifier or expression, or "". */
function licenceNamed({ license, licenses }) {
  const names = [license ?? licenses ?? []].flat().map((one) => (typeof one === "string" ? one : (one?.type ?? "")));
  return names.join(" OR ").trim();
}

/** The copyright line of a package without a licence file: its README's, from the part on the licence, or its author. */
function copyrightOf({ folder, manifest }) {
  const readme = readdirSync(folder).find((name) => /^readme(?:\.|$)/iu.test(name));
  const part =
    readme && /^#+[^\n]*licen[sc]e[^\n]*\n([\s\S]*?)(?=^#|$(?![\s\S]))/imu.exec(readText(join(folder, readme)))?.[1];
  const line = copyrightLines(part ?? "")[0];
  if (line) return line;
  const author = typeof manifest.author === "string" ? manifest.author : manifest.author?.name;
  return author ? `Copyright (c) ${author.trim()}` : null;
}

const standardText = (licence, copyright) =>
  STANDARD_TEXTS[licence].flatMap((line) => (line === "{copyright}" ? copyright : [line])).join("\n");

/** One package's name, version, licence and texts. Throws, naming it, when its terms cannot be told. */
export function packageNotice({ folder, manifest }) {
  const called = `${manifest.name} ${manifest.version}`;
  const licence = licenceNamed(manifest);
  const files = readdirSync(folder)
    .filter((name) => !CODE_FILE.test(name) && statSync(join(folder, name)).isFile())
    .sort(compare);
  const texts = (pattern) =>
    files
      .filter((name) => pattern.test(name))
      .map((name) => ({ file: name, text: tidy(readText(join(folder, name))) }))
      .filter(({ text }) => text);
  const own = texts(LICENCE_FILE);
  const notices = texts(NOTICE_FILE);
  const entry = { name: manifest.name, version: manifest.version, licence: licence || "see the text below" };
  if (own.length > 0) {
    if (/^unlicen[sc]ed$/iu.test(licence)) throw new Error(`${called}: its package.json says it has no licence`);
    return { ...entry, copyright: own.flatMap(({ text }) => copyrightLines(text)), texts: [...own, ...notices] };
  }
  const copyright = Object.hasOwn(STANDARD_TEXTS, licence) ? copyrightOf({ folder, manifest }) : null;
  if (!copyright) {
    throw new Error(
      `${called}: it has no licence file, and ` +
        (Object.hasOwn(STANDARD_TEXTS, licence)
          ? "neither its README nor its package.json names an author"
          : `its licence, ${licence ? `"${licence}"` : "which its package.json does not name"}, has no standard text here`) +
        ". Find out what its terms are before an app carries it.",
    );
  }
  const standard = { text: standardText(licence, [copyright]) };
  return { ...entry, standard: true, copyright: [copyright], texts: [standard, ...notices] };
}

/** The legal comments of source files, each once. */
export function legalComments(files) {
  const found = new Map();
  for (const file of files) {
    for (const [comment] of readText(file).matchAll(COMMENTS)) {
      if (LEGAL_COMMENT.test(comment) && !found.has(oneLine(comment))) found.set(oneLine(comment), tidy(comment));
    }
  }
  return [...found].sort((a, b) => compare(a[0], b[0])).map(([, comment]) => comment);
}

/** Every file under `folder`, sorted. */
const filesUnder = (folder) =>
  readdirSync(folder, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) => join(entry.parentPath, entry.name))
    .sort(compare);

/** The Android libraries: those under the Apache licence share one entry, any other needs a licence file inside it. */
function libraryEntries(libraries) {
  const apache = oneLine(STANDARD_TEXTS["Apache-2.0"].join("\n"));
  // The licence as some libraries carry it, without the appendix at its end.
  const isApacheText = (text) => apache.startsWith(oneLine(text)) && text.includes("Apache License");
  const shared = new Map();
  const entries = [];
  for (const { group, name, version, licences, notices } of libraries) {
    const id = `${group}:${name}`;
    const extra = notices
      .map(({ path, text }) => ({ file: path, text: tidy(text.replace(/\r\n?/gu, "\n")) }))
      .filter(({ text }) => text && !isApacheText(text));
    if (licences.length > 0 && licences.every((one) => /apache.*\b2\.0/iu.test(one.name))) {
      shared.set(`${id} ${version}`, extra);
      continue;
    }
    const named = licences.map((one) => [one.name, one.url].filter(Boolean).join(", ")).join("; ");
    if (!extra.some(({ file }) => LICENCE_FILE.test(file.split("/").at(-1)))) {
      throw new Error(`${id} ${version}: its POM names ${named || "no licence"}, and it carries no licence file`);
    }
    const copyright = extra.flatMap(({ text }) => copyrightLines(text));
    entries.push({ name: id, version, licence: named || "see the text below", copyright, texts: extra });
  }
  if (shared.size > 0) {
    const names = [...shared.keys()].sort(compare);
    const extra = names.flatMap((name) => shared.get(name).map((one) => ({ ...one, file: `${name}, ${one.file}` })));
    entries.push({
      name: "Android libraries (AndroidX, Kotlin, OkHttp and others)",
      licence: "Apache-2.0",
      copyright: [],
      about: `The ${names.length} libraries this licence covers:\n${names.join("\n")}`,
      texts: [{ text: tidy(STANDARD_TEXTS["Apache-2.0"].join("\n")) }, ...extra],
    });
  }
  return entries;
}

/** Fails for a "Ported code" comment in `files` whose source `sources` does not name for that file. */
export function checkPortedComments({ root, files, sources = PORTED_SOURCES }) {
  for (const file of new Set(files)) {
    for (const [, name] of readText(join(root, file)).matchAll(PORTED_COMMENT)) {
      const known = sources.some((source) => (source.name ?? source.package) === name && covers(source, [file]));
      if (!known) {
        throw new Error(
          `${file} says it holds code ported from ${name}, and scripts/ported-sources.json does not name that ` +
            "source for it. Add it there with the notice its licence asks for.",
        );
      }
    }
  }
}

const covers = (source, ids) =>
  source.covers.some((pattern) =>
    pattern.endsWith("*") ? ids.some((id) => id.startsWith(pattern.slice(0, -1))) : ids.includes(pattern),
  );

/** The entry of one of PORTED_SOURCES. */
function sourceEntry(source, root) {
  if (source.package) {
    const entry = packageNotice(packageAt(installed(source.package, join(root, source.from))));
    return { ...entry, about: source.about, copyright: [...(source.copyright ?? []), ...entry.copyright] };
  }
  const { name, version, licence, about, source: from, copyright = [], licenceFile, notice } = source;
  let text;
  if (licenceFile) text = licenceFile === ENGINE_LICENCE_FILE ? AS_THE_ENGINE : tidy(readText(join(root, licenceFile)));
  else text = notice ? notice.join("\n") : standardText(licence, copyright);
  const lines = copyright.length > 0 ? copyright : copyrightLines(text);
  return {
    name,
    version,
    licence,
    about: [about, from].filter(Boolean).join("\n"),
    copyright: lines,
    texts: [{ text }],
  };
}

/**
 * The entries of an app that holds `parts` ({ name, modules }: the core and the interface, as their builds list them),
 * links `projects` (folders of npm packages) and `libraries` (Android's). `root` is the repository.
 */
export function collectNotices({ root, parts = [], projects = [], libraries = [], sources = PORTED_SOURCES }) {
  const packages = new Map();
  const add = (path, part, files) => {
    const found = packageAt(path);
    if (!found) throw new Error(`${path} belongs to no package: no package.json with a name and a version is above it`);
    const key = `${found.manifest.name} ${found.manifest.version}`;
    const known = packages.get(key) ?? { ...found, parts: new Set(), files: new Set() };
    known.parts.add(part);
    for (const file of files) known.files.add(file);
    packages.set(key, known);
  };

  // What ported-sources.json can name, with the part it is in: our files, packages, libraries, build tools' helpers.
  const held = new Map();
  const ourFiles = [];
  const helpers = [];
  for (const { name: part, modules } of parts) {
    const ids = held.get(part) ?? held.set(part, []).get(part);
    for (const module of modules) {
      const path = join(root, module);
      if (module.includes("node_modules/")) {
        if (!existsSync(path)) throw new Error(`${module} is in ${part}, but not installed: build it again`);
        add(path, part, statSync(path).isFile() ? [path] : []);
      } else if (existsSync(path)) {
        // The shared package is bundled from its own build.
        const file = module.replace(/^(packages\/shared)\/dist\/(.*)\.js$/u, "$1/src/$2.ts");
        ids.push(file);
        if (existsSync(join(root, file))) ourFiles.push(file);
      } else {
        ids.push(module);
        helpers.push(module);
      }
    }
  }
  for (const folder of projects)
    add(
      folder,
      NATIVE,
      filesUnder(folder).filter((file) => NATIVE_SOURCE.test(file)),
    );
  for (const { manifest, parts: inside } of packages.values()) {
    for (const part of inside) held.set(part, [...(held.get(part) ?? []), manifest.name]);
  }
  held.set(NATIVE, [...(held.get(NATIVE) ?? []), ...libraries.map(({ group, name }) => `${group}:${name}`)]);

  for (const helper of helpers) {
    if (!sources.some((source) => covers(source, [helper]))) {
      throw new Error(`${helper} is in a bundle and is no file: name what adds it in scripts/ported-sources.json`);
    }
  }
  const portedFolder = join(root, PORTED_FOLDER);
  const webVersions = existsSync(portedFolder)
    ? filesUnder(portedFolder).map((file) => toPosix(relative(root, file)))
    : [];
  const read = [...ourFiles.filter((file) => /\.[cm]?[jt]sx?$/u.test(file)), ...webVersions];
  checkPortedComments({ root, files: read, sources });

  const entries = [...packages.values()].map(({ folder, manifest, parts: inside, files }) => {
    const entry = packageNotice({ folder, manifest });
    const known = entry.texts.map(({ text }) => oneLine(text)).join(" ");
    const comments = legalComments([...files].sort(compare)).filter((comment) => !known.includes(oneLine(comment)));
    return { ...entry, parts: [...inside], comments };
  });
  for (const source of sources) {
    const inside = [...held].filter(([, ids]) => covers(source, ids)).map(([part]) => part);
    if (inside.length > 0) entries.push({ ...sourceEntry(source, root), parts: inside });
  }
  entries.push(...libraryEntries(libraries).map((entry) => ({ ...entry, parts: [NATIVE] })));
  const order = (entry) => `${entry.name.replace(/^@/u, "").toLowerCase()}\0${entry.name}\0${entry.version ?? ""}`;
  return entries.sort((a, b) => compare(order(a), order(b)));
}

/** The heading of an entry, which mobile/scripts/ looks for in a release build. */
const heading = ({ name, version }) => (version ? `${name} ${version}` : name);

/** The file's text: the Engine's own terms first, then `entries`. */
export function noticesText(entries, app, commit = resolveCommit()) {
  const line = "=".repeat(72);
  const engine = { ...packageNotice(packageAt(repositoryRoot)), name: "Marinara Engine", parts: ["the whole app"] };
  const blocks = [engine, ...entries].map((entry) => {
    const head = [
      heading(entry),
      `Licence: ${entry.licence}`,
      `In: ${[...entry.parts].sort(compare).join(", ")}`,
      ...new Set(entry.copyright),
    ];
    const several = entry.texts.length > 1;
    return [
      head.join("\n"),
      entry.about,
      ...entry.texts.map(({ file, text }) => (several && file ? `${file}:\n\n${text}` : text)),
      entry.comments?.length ? `Notices in its source files:\n\n${entry.comments.join("\n\n")}` : "",
    ]
      .filter(Boolean)
      .join("\n\n");
  });
  const intro =
    `This is the ${app} app of Marinara Engine. Marinara Engine is licensed under the GNU Affero General Public ` +
    "License, version 3. Its source is at https://github.com/Pasta-Devs/Marinara-Engine" +
    `${commit ? `, and this app was built from commit ${commit}` : ""}.\n\n` +
    "The app also holds work by other people. After the Engine's own licence, each part below names one piece of it, " +
    "with its version, its licence and the notice that the licence asks to keep. The app's build wrote this file from " +
    "what is in the app.";
  return `${[intro, ...blocks].join(`\n\n${line}\n`)}\n`;
}

function main() {
  const options = Object.fromEntries(
    ["app", "out", "core", "interface", "connect", "native"].map((name) => [name, { type: "string" }]),
  );
  const { app, out, core, interface: client, connect, native } = parseArgs({ options }).values;
  if (!app || !out) throw new Error("Usage: third-party-notices.mjs --app <name> --out <file> (see the top of it)");
  const parts = [];
  if (core) parts.push({ name: CORE, modules: readJson(core) });
  if (client) parts.push({ name: INTERFACE, modules: readJson(client) });
  if (connect) parts.push({ name: CONNECT, modules: readJson(connect) });
  const entries = collectNotices({ root: repositoryRoot, parts, ...(native ? readJson(native) : {}) });
  const text = noticesText(entries, app);
  writeFileSync(out, text);
  const count = (part) => entries.filter((entry) => entry.parts.includes(part)).length;
  console.log(
    `${out}: ${entries.length} notices, ${(Buffer.byteLength(text) / 1e3).toFixed(0)} kB ` +
      `(${[...parts.map(({ name }) => name), NATIVE].map((name) => `${name}: ${count(name)}`).join(", ")})`,
  );
  const standard = entries.filter((entry) => entry.standard).map(heading);
  if (standard.length > 0) console.log(`Without a licence file, given its standard text: ${standard.join(", ")}`);
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  try {
    main();
  } catch (error) {
    console.error(`Third-party notices: ${error.message}`);
    process.exitCode = 1;
  }
}
