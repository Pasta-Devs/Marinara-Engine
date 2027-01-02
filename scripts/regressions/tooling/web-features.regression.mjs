// scripts/check-web-features.mjs (#11270): on a tiny server tree made in a temp folder, the web features the phone
// bundle's own files use are found with their file and line by the type checker, a feature outside the table fails
// the check and one inside passes, an Engine method with a built-in's name is not one, a table with problems gets no
// floor report, a feature above the table's floor fails with every place unless the phone build covers it, the command
// runs when its path goes through a linked folder and refuses a floor flag without a version, the apps' own scripts are
// held to their floors (mobile/core/ to the phone build's, the connect screen to its own, where syntax and older
// built-ins count, and syntax without a name fails by esbuild's word), and on the repository the checked-in table is
// what the scan finds and its floors have every feature or the phone build covers it. What the bundle's own files ask
// of Node by name is found with its place too: a Node global the phone build does not supply, code that loads code, and
// a module's place on disk. The repository has none but the one place the check names. A bundled package that compiles
// code fails until its entry says so.
// regression-layout: source-path the fixture tree uses the server's paths, and the last case bundles and type-checks
// the real phone build (a build check), which is what the checked-in table must match.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, unlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { SCRIPT_WORKER_ENTRY } from "../../build-web-core.mjs";
import {
  byFeature,
  checkFloor,
  checkFloors,
  checkNodeOnly,
  checkSyntax,
  checkTable,
  everyUse,
  findWebFeatures,
  floorReports,
  formatLacking,
  lacking,
  phoneBuildFiles,
  regexFeatures,
  scanWebFeatures,
  TABLE_FILE,
} from "../../check-web-features.mjs";
import { runNamedCases } from "../fixtures/named-cases.ts";

const repositoryRoot = join(dirname(fileURLToPath(import.meta.url)), "..", "..", "..");
const SERVER = "packages/server/src/";
const FILES = {
  "core-entry.ts": [
    'import { drain, drainEither, join, lastEven, pause, ping, sentences, wrap, wrapByKey } from "./uses-features.js";',
    'import { Own } from "./own.js";',
    'import * as needsNode from "./needs-node.js";',
    "export const run = () => [lastEven([1, 2, 3]), join, sentences, drain, drainEither, ping, pause, wrap, wrapByKey, new Own().any(), Own.parse('x'), needsNode];",
  ],
  "uses-features.ts": [
    "export const lastEven = (values: number[]) => values.findLast((value) => value % 2 === 0);",
    "export const join = (a: AbortSignal, b: AbortSignal) => AbortSignal.any([a, b]);",
    "export const sentences = (text: string) => text.split(/(?<=[.!?])\\s+/u);",
    "export async function drain(stream: ReadableStream<Uint8Array>) {",
    "  for await (const chunk of stream) void chunk;",
    "}",
    // fetch is the phone build's own (platform-web/node/globals.ts), not the web view's.
    'export const ping = () => fetch("http://localhost/");',
    // Older than ES2023, but a page has it only when it is cross-origin isolated, and Atomics' members are static.
    "export const pause = () => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 1);",
    // TypeScript's library leaves ReadableStream.from out, as Chrome lacks it.
    "export const wrap = (chunks: AsyncIterable<Uint8Array>) => ReadableStream.from(chunks);",
    // A union has no symbol of its own, but iterating it may still use the stream's iterator.
    "export async function drainEither(stream: ReadableStream<Uint8Array> | Uint8Array[]) {",
    "  for await (const chunk of stream) void chunk;",
    "}",
    // The same member as ReadableStream.from, read by a written key.
    'export const wrapByKey = (chunks: AsyncIterable<Uint8Array>) => ReadableStream["from"](chunks);',
  ],
  // The Engine's own any() and parse(), named like AbortSignal.any and URL.parse.
  "own.ts": ["export class Own {", "  any() { return 1; }", "  static parse(text: string) { return text; }", "}"],
  "needs-node.ts": [
    'import { createRequire } from "node:module";',
    "export const folder = () => __dirname;",
    "export const file = () => ({ __filename });",
    'export const all = () => [global, globalThis.global, globalThis["require"]];',
    "export const pull = (name: string) => require(name);",
    "export const load = (name: string) => import(name);",
    "export const run = (code: string) => eval(code);",
    "export const runLater = (code: string) => (0, eval)(code);",
    'export const make = (code: string) => [new Function(code), (Function)(code), new globalThis["Function"](code)];',
    "export const requireHere = () => createRequire(import.meta.url);",
    'export const place = () => [import.meta.dirname, import.meta["filename"], import.meta.resolve("./own.js")];',
    // globals.ts supplies Buffer, by that name alone, and not process.
    'export const bytes = () => Buffer.from("c");',
    'export const pageBytes = () => globalThis.Buffer.from("c");',
    "export const folders = () => process.cwd();",
    // Only asks, loads by a written name, or reads what the code itself calls by one of these names.
    "export const asks = (it: unknown) => [typeof require, typeof globalThis.global, it instanceof Function, Function.prototype];",
    'export const loadOwn = () => [import("./own.js"), (globalThis as { process?: object }).process];',
    "export const own = (process: { cwd(): string }, it: any) => [process.cwd(), it.require(it.global), { require: 1 }];",
    "export const taken = ({ require: pulled, global }: any) => [pulled, global, import.meta.url];",
    // A cast is gone at run time.
    "export const cast = (code: string) => [(Function as any)(code), new (Function!)(code), (<any>Function)(code)];",
    "export const castMore = () => [(createRequire satisfies object)(import.meta.url), (globalThis as any).require, (import.meta as any).dirname];",
  ],
  // Nothing imports it, so the bundle does not load it.
  "not-loaded.ts": ['export const parsed = [URL.parse("http://localhost/"), __dirname];'],
  "platform-web/node/globals.ts": [
    "export const fetch = async (input: string) => input;",
    "export const Buffer = { from: (text: string) => text };",
  ],
  // Without a stand-in for it, the build stops at the import.
  "platform-web/node/module.ts": ["export const createRequire = (from: string) => () => from;"],
};
const FOUND = [
  "AbortSignal",
  "AbortSignal.any",
  "Array.prototype.findLast",
  "Atomics",
  "Atomics.wait",
  "ReadableStream",
  "ReadableStream.from",
  "ReadableStream.prototype[Symbol.asyncIterator]",
  "RegExp lookbehind assertion (literal)",
  "SharedArrayBuffer",
];
const at = (file) => `${SERVER}${file}`;
// The apps' own scripts, by their paths in the repository.
const APP_FILES = {
  "mobile/core/core-page.mjs": [
    'import { half } from "../connect/host-half.mjs";',
    "export const address = (/** @type {string} */ text) => URL.parse(text);",
    "export const later = (/** @type {Atomics} */ cells, /** @type {Int32Array} */ at) => cells.wait(at, 0, 0, half());",
    // Partial in iOS before 27, by MDN, though esbuild allows it from iOS 15.
    "await later;",
  ],
  // Both pages load it, so it keeps to both floors.
  "mobile/core/shared.mjs": ["export const size = (it) => it?.size;"],
  "mobile/core/relay.mjs": [
    "export function relay(open) {",
    "  // The port closes itself.",
    "  using port = open();",
    "}",
  ],
  // The core's page loads it, not the connect screen, so ??= is not above its floor.
  "mobile/connect/host-half.mjs": ["let made;", "export const half = () => (made ??= 1);"],
  "mobile/connect/index.html": [
    "<head>",
    '  <script type="module" src="screen.mjs"></script>',
    '  <SCRIPT TYPE="module"',
    '    SRC="../core/shared.mjs"></SCRIPT>',
    "</head>",
  ],
  "mobile/connect/screen.mjs": [
    'import { title } from "./strings.mjs";',
    "document.title = title;",
    "export const flat = (/** @type {number[][]} */ rows) => rows.flat();",
    "export const shared = globalThis;",
    "export const year = (/** @type {string} */ text) => /(?<year>\\d+)/s.exec(text);",
    "export async function* steps(from) {",
    "  for await (const step of from) yield step;",
    "}",
    "export class Panel {",
    "  open = 1_000;",
    "  #rows = 10n;",
    "  static {}",
    "  #read() { return this.#rows; }",
    "  static owns(it) { return #rows in it && it.#read(); }",
    "}",
    "export const said = (it) => it?.text ?? import.meta.url;",
    "export function keep(it) { it.kept ||= 1; try { return import(it.name); } catch { return null; } }",
    "await steps([]);",
    'export const letters = [new RegExp("\\\\p{L}", "u"), new RegExp("\\\\p{L}", "s"), RegExp("(?<letter>x)")];',
  ],
  "mobile/connect/strings.mjs": [
    'export * as more from "./more.json" with { type: "json" };',
    'export const title = "x";',
  ],
  // Nothing loads it, so it keeps to the lower floor; syntaxOf() has no name for an export under a string.
  "mobile/connect/stray.mjs": ["const stray = 1;", 'export { stray as "a stray" };'],
};
const tableOf = (features, packages = {}) => ({
  features: Object.fromEntries(features.map((feature) => [feature, { mdn: "x", ios: "17.4", webview: "116" }])),
  packages,
});

const nothing = { files: [], uses: [] };
const write = (path, lines) => {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, `${lines.join("\n")}\n`, "utf8");
};

const root = mkdtempSync(join(tmpdir(), "web-features-"));
try {
  for (const [file, lines] of [
    ...Object.entries(FILES).map(([name, code]) => [at(name), code]),
    ...Object.entries(APP_FILES),
  ])
    write(join(root, file), lines);
  const { uses, nodeOnly, files, packages, core, connect } = await findWebFeatures(root);
  const checkedIn = JSON.parse(readFileSync(join(repositoryRoot, TABLE_FILE), "utf8"));

  await runNamedCases([
    {
      name: "the files are the ones the bundle loads, and each use is found with its file and line",
      run: () => {
        assert.deepEqual(files, [
          at("core-entry.ts"),
          at("needs-node.ts"),
          at("own.ts"),
          at("platform-web/node/globals.ts"),
          at("platform-web/node/module.ts"),
          at("uses-features.ts"),
        ]);
        assert.deepEqual([...byFeature(uses).keys()], FOUND);
        assert.deepEqual(
          uses.map((use) => `${use.file}:${use.line} ${use.feature}`),
          [
            `${at("uses-features.ts")}:2 AbortSignal`,
            `${at("uses-features.ts")}:2 AbortSignal.any`,
            `${at("uses-features.ts")}:1 Array.prototype.findLast`,
            `${at("uses-features.ts")}:8 Atomics`,
            `${at("uses-features.ts")}:8 Atomics.wait`,
            `${at("uses-features.ts")}:9 ReadableStream`,
            `${at("uses-features.ts")}:13 ReadableStream`,
            `${at("uses-features.ts")}:9 ReadableStream.from`,
            `${at("uses-features.ts")}:13 ReadableStream.from`,
            `${at("uses-features.ts")}:5 ReadableStream.prototype[Symbol.asyncIterator]`,
            `${at("uses-features.ts")}:11 ReadableStream.prototype[Symbol.asyncIterator]`,
            `${at("uses-features.ts")}:3 RegExp lookbehind assertion (literal)`,
            `${at("uses-features.ts")}:8 SharedArrayBuffer`,
          ],
        );
      },
    },
    {
      name: "a built-in outside the table fails the check with its file, line and name",
      run: () => {
        const problems = checkTable(
          uses,
          tableOf(FOUND.filter((feature) => feature !== "Array.prototype.findLast")),
          packages,
        );
        assert.equal(problems.length, 1, problems.join("\n"));
        assert.match(
          problems[0],
          new RegExp(`^${at("uses-features.ts")}:1: Array\\.prototype\\.findLast is not in `, "u"),
        );
      },
    },
    {
      name: "the features inside the table pass, and an entry no file uses or a package the bundle lacks fails",
      run: () => {
        assert.deepEqual(checkTable(uses, tableOf(FOUND), packages), []);
        const extra = checkTable(uses, tableOf([...FOUND, "URL.parse"], { zod: { version: "4" } }), packages);
        assert.deepEqual(extra, [
          `${TABLE_FILE}: no file the phone build loads uses URL.parse any more; remove its entry.`,
          `${TABLE_FILE}: the phone bundle no longer holds zod; remove its entry.`,
        ]);
      },
    },
    {
      name: "a package's needs take a version or null, as a feature's do, so a floor cannot drop one",
      run: () => {
        const held = new Map([["pdf-parse", "2.4.5"]]);
        const needs = (ios) => ({ "pdf-parse": { needs: { "pdf.js legacy build": { ios, webview: "110" } } } });
        assert.deepEqual(checkTable(uses, tableOf(FOUND, needs("16.4")), held), []);
        assert.deepEqual(checkTable(uses, tableOf(FOUND, needs("16.x")), held), [
          `${TABLE_FILE}: pdf-parse's pdf.js legacy build needs "ios": the first version that has it, or null for none.`,
        ]);
      },
    },
    {
      name: "the Engine's own any() and parse() are not AbortSignal.any or URL.parse, and a supplied global is left out",
      run: () => {
        assert.deepEqual(
          uses.filter((use) => use.file !== at("uses-features.ts")),
          [],
          "the other files use no web feature",
        );
        assert.equal(
          uses.some((use) => use.feature === "URL.parse" || use.feature === "fetch"),
          false,
        );
      },
    },
    {
      name: "a Node global the phone build does not supply, code that loads code and a module's place on disk are found",
      run: () => {
        assert.deepEqual(
          nodeOnly.map((use) => `${use.file.slice(SERVER.length)}:${use.line} ${use.what}`),
          [
            "needs-node.ts:2 __dirname",
            "needs-node.ts:3 __filename",
            "needs-node.ts:4 global",
            "needs-node.ts:4 global",
            "needs-node.ts:4 require",
            "needs-node.ts:5 require",
            "needs-node.ts:6 a computed import()",
            "needs-node.ts:7 eval",
            "needs-node.ts:8 eval",
            "needs-node.ts:9 new Function",
            "needs-node.ts:9 new Function",
            "needs-node.ts:9 new Function",
            "needs-node.ts:10 createRequire",
            "needs-node.ts:11 import.meta.dirname",
            "needs-node.ts:11 import.meta.filename",
            "needs-node.ts:11 import.meta.resolve",
            "needs-node.ts:13 Buffer",
            "needs-node.ts:14 process",
            "needs-node.ts:19 new Function",
            "needs-node.ts:19 new Function",
            "needs-node.ts:19 new Function",
            "needs-node.ts:20 createRequire",
            "needs-node.ts:20 require",
            "needs-node.ts:20 import.meta.dirname",
          ],
        );
      },
    },
    {
      name: "the worker a custom tool's script runs in is given none of what globals.ts supplies, so its use counts there",
      run: () => {
        const file = at("needs-node.ts");
        const bytes = (workerFiles) =>
          scanWebFeatures({ root, files: [file], supplied: ["Buffer"], workerFiles })
            .nodeOnly.filter((use) => use.what === "Buffer")
            .map((use) => use.line);
        assert.deepEqual(bytes(new Set()), [13]);
        assert.deepEqual(bytes(new Set([file])), [12, 13]);
        const web = at("uses-features.ts");
        const supplied = ["fetch", "ReadableStream"];
        const read = (workerFiles) =>
          scanWebFeatures({ root, files: [web], supplied, workerFiles })
            .uses.filter((use) => ["fetch", "ReadableStream", "ReadableStream.from"].includes(use.feature))
            .map((use) => `${use.line} ${use.feature}`);
        assert.deepEqual(read(new Set()), []);
        assert.deepEqual(read(new Set([web])), [
          "9 ReadableStream",
          "13 ReadableStream",
          "9 ReadableStream.from",
          "13 ReadableStream.from",
          "7 fetch",
        ]);
      },
    },
    {
      name: "each of those places fails the check, but for one that an entry names, and an entry without a place fails",
      run: async () => {
        const file = at("needs-node.ts");
        const problems = checkNodeOnly(nodeOnly, []);
        assert.equal(problems.length, nodeOnly.length);
        assert.match(
          problems[0],
          new RegExp(
            `^${file}:2: __dirname does not work in the phone build as it does on Node\\. .*globals\\.ts supplies, `,
            "u",
          ),
        );
        // An entry stands for one place, and line 9 has three.
        const one = checkNodeOnly(nodeOnly, [{ file, what: "new Function" }]);
        assert.equal(one.length, nodeOnly.length - 1);
        assert.equal(one.filter((problem) => problem.startsWith(`${file}:9: new Function `)).length, 2);
        assert.deepEqual(checkNodeOnly([], [{ file, what: "eval" }]), [
          `scripts/check-web-features.mjs: ${file} no longer has eval; remove its LOADS_CODE_ON_PURPOSE entry.`,
        ]);
        // What the command runs after the table's own check.
        const found = { root, uses: [], nodeOnly, compiling: new Map(), core: nothing, connect: nothing };
        const all = await checkFloors(found, checkedIn);
        assert.equal(all.filter((problem) => problem.startsWith(`${file}:`)).length, nodeOnly.length);
      },
    },
    {
      name: "a bundled package that compiles code fails until its entry says so, and so does an entry that need not",
      run: async () => {
        const holder = join(root, "holds-packages");
        const packageFiles = {
          compiles: "export const make = (code) => new Function(code);",
          evals: "export const run = (code) => eval(code);",
          // Its own eval(), and a constructor nobody calls.
          reads: "export const read = (it) => [it.eval(), it instanceof Function];",
        };
        for (const [name, code] of Object.entries(packageFiles)) {
          write(join(holder, "node_modules", name, "package.json"), [JSON.stringify({ name, version: "1.0.0" })]);
          write(join(holder, "node_modules", name, "index.js"), [code]);
        }
        write(
          join(holder, at("core-entry.ts")),
          Object.keys(packageFiles).map((name) => `export * from "${name}";`),
        );
        const { compiling } = await phoneBuildFiles(holder);
        // What the command runs after the table's own check.
        const problems = (said) => {
          const entries = Object.keys(packageFiles).map((name) => [
            name,
            said.includes(name) ? { loadsCode: "x" } : {},
          ]);
          const found = { root, uses: [], nodeOnly: [], compiling, core: nothing, connect: nothing };
          return checkFloors(found, { ...checkedIn, packages: Object.fromEntries(entries) });
        };
        const about = (name) => (problem) => problem.startsWith(`${TABLE_FILE}: the bundled package ${name} has `);
        const unsaid = await problems([]);
        assert.equal(unsaid.filter(about("compiles")).length, 1);
        assert.equal(unsaid.filter(about("evals")).length, 1);
        assert.equal(unsaid.some(about("reads")), false);
        const said = await problems(["compiles", "evals"]);
        assert.equal(said.length, unsaid.length - 2, "an entry that says so answers it");
        const more = await problems(["compiles", "evals", "reads"]);
        assert.deepEqual(
          more.filter((problem) => !said.includes(problem)),
          [`${TABLE_FILE}: reads no longer has new Function( or eval(; remove the "loadsCode" of its entry.`],
        );
      },
    },
    {
      name: "a regular expression's lookbehind is found, but not inside a character class or after an escape",
      run: () => {
        assert.deepEqual(regexFeatures("(?<=a)b"), ["RegExp lookbehind assertion"]);
        assert.deepEqual(regexFeatures("[(?<=]\\(?<!x"), []);
        assert.deepEqual(regexFeatures("(?<y>a)|(?<y>b)", "v"), ["RegExp duplicate named groups", "RegExp v flag"]);
        assert.deepEqual(regexFeatures("(?i:a)(?:b)(?=c)"), ["RegExp modifiers"]);
      },
    },
    {
      name: "a floor lists what it lacks, with the places, and chooses nothing",
      run: () => {
        const table = tableOf(FOUND, {
          "pdf-parse": { needs: { "pdf.js legacy build": { ios: "16.4", webview: "110" } } },
        });
        table.features["AbortSignal"] = { mdn: "x", ios: "11.3", webview: "66" };
        const lacks = lacking(table, uses, "ios", "16.4");
        assert.deepEqual(
          lacks.features.map((entry) => entry.feature),
          FOUND.filter((feature) => feature !== "AbortSignal"),
        );
        assert.deepEqual(lacks.packages, []);
        assert.deepEqual(lacking(table, uses, "ios", "17.4").features, []);
        assert.deepEqual(lacking(table, uses, "webview", "100").packages, [
          { package: "pdf-parse", feature: "pdf.js legacy build", needs: "110" },
        ]);
        assert.match(
          formatLacking("ios", "16.4", lacks),
          /AbortSignal\.any \(iOS 17\.4\): 1 place: .*uses-features\.ts:2\./u,
        );
      },
    },
    {
      name: "a table with problems gets no floor report, so a misread version cannot leave a need out of one",
      run: () => {
        const held = new Map([["pdf-parse", "2.4.5"]]);
        const needs = (ios) => ({ "pdf-parse": { needs: { "pdf.js legacy build": { ios, webview: "110" } } } });
        const valid = floorReports(tableOf(FOUND, needs("16.4")), uses, held, [["ios", "16.0"]]);
        assert.deepEqual(valid.problems, []);
        assert.equal(valid.reports.length, 1);
        assert.match(valid.reports[0], /pdf-parse: pdf\.js legacy build \(iOS 16\.4\)/u);
        const misread = floorReports(tableOf(FOUND, needs("16.x")), uses, held, [["ios", "16.0"]]);
        assert.equal(misread.problems.length, 1, misread.problems.join("\n"));
        assert.deepEqual(misread.reports, []);
      },
    },
    {
      name: "a feature above the table's floor fails, naming its first versions, the floor and every place",
      run: () => {
        const table = { ...tableOf(FOUND), floor: { ios: "17.4", webview: "116" } };
        assert.deepEqual(checkFloor(uses, table), [], "the floor has the rest");
        table.features["ReadableStream.from"] = { mdn: "x", ios: "27", webview: null };
        table.features["Atomics.wait"] = { mdn: "x", ios: null, webview: null };
        const problems = checkFloor(uses, table);
        assert.equal(problems.length, 2, problems.join("\n"));
        const floor = `iOS 17\\.4 and Android WebView 116 \\("floor" in ${TABLE_FILE.replaceAll(".", "\\.")}\\)`;
        assert.match(problems[0], new RegExp(`^Atomics\\.wait is above the phone build's floor, ${floor}\\. `, "u"));
        assert.match(
          problems[0],
          /\. Neither iOS nor Android WebView has it yet\. 1 place: [^ ]+uses-features\.ts:8\. /u,
        );
        assert.match(
          problems[1],
          new RegExp(`^ReadableStream\\.from is above the phone build's floor, ${floor}\\. `, "u"),
        );
        assert.match(
          problems[1],
          /\. It first comes in iOS 27; no Android WebView has it yet\. 2 places: [^ ]+uses-features\.ts:9, [^ ]+uses-features\.ts:13\. /u,
        );
        assert.match(
          problems[1],
          /Rewrite each place .*platform-web\/node\/globals\.ts, and say how in the entry's "covered"\.$/u,
        );
        const lifted = { ...table, packages: { "pdf-parse": { needs: { "pdf.js": { ios: "18", webview: "110" } } } } };
        lifted.features = { ...table.features, "Atomics.wait": { ...table.features["Atomics.wait"], covered: "x" } };
        lifted.features["ReadableStream.from"] = { ...table.features["ReadableStream.from"], covered: "x" };
        assert.deepEqual(checkFloor(uses, lifted), [
          `${TABLE_FILE}: the bundled package pdf-parse needs pdf.js, which is above the phone build's floor, iOS 17.4 ` +
            "and Android WebView 116. It first comes in iOS 18 and Android WebView 110. Use another version or build of " +
            'the package, or say how the phone build copes in that need\'s "covered".',
        ]);
      },
    },
    {
      name: "a feature above the floor that the phone build covers passes, and a report of what a version lacks says how",
      run: () => {
        const table = { ...tableOf(FOUND), floor: { ios: "17.4", webview: "116" } };
        table.features["ReadableStream.from"] = {
          mdn: "x",
          ios: "27",
          webview: null,
          covered: "a reader loop's stand-in",
        };
        assert.deepEqual(checkFloor(uses, table), []);
        assert.match(
          formatLacking("webview", "124", lacking(table, uses, "webview", "124")),
          /ReadableStream\.from \(no version yet\): 2 places: .*\. Covered: a reader loop's stand-in\./u,
        );
        table.features["ReadableStream.from"].covered = " ";
        assert.equal(checkFloor(uses, table).length, 1, "a blank reason covers nothing");
      },
    },
    {
      name: "the floor is the table's own: another floor gives another answer, and a table without one fails",
      run: () => {
        const table = tableOf(FOUND);
        table.features["AbortSignal.any"] = { mdn: "x", ios: "17.4", webview: "116" };
        const at = (ios, webview) => checkFloor(uses, { ...table, floor: { ios, webview } });
        assert.deepEqual(at("17.4", "116"), []);
        assert.deepEqual(at("26", "140"), []);
        assert.deepEqual(
          at("17", "116").map((problem) => problem.split(" is above")[0]),
          FOUND,
          "iOS 17 lacks every feature the table gives 17.4",
        );
        assert.deepEqual(
          at("17.4", "115").map((problem) => problem.split(" is above")[0]),
          FOUND,
        );
        assert.deepEqual(checkFloor(uses, table), [
          `${TABLE_FILE}: "floor" needs "ios": the oldest version the phone build runs on.`,
          `${TABLE_FILE}: "floor" needs "webview": the oldest version the phone build runs on.`,
        ]);
        assert.equal(checkFloor(uses, { ...table, floor: { ios: "17.x", webview: "124" } }).length, 1);
      },
    },
    {
      name: "a feature the table does not list still fails, under a floor that has every listed one",
      run: () => {
        const listed = FOUND.filter((feature) => feature !== "AbortSignal");
        const table = { ...tableOf(listed), floor: { ios: "27", webview: "140" } };
        assert.deepEqual(checkFloor(uses, table), []);
        assert.deepEqual(
          checkTable(uses, table, packages).map((problem) => problem.split(" is not in ")[0]),
          [`${at("uses-features.ts")}:2: AbortSignal`],
        );
      },
    },
    {
      name: "the apps' own scripts are read: what the core's page loads, and the connect screen with any script of its own",
      run: () => {
        assert.deepEqual(core.files, [
          "mobile/connect/host-half.mjs",
          "mobile/core/core-page.mjs",
          "mobile/core/relay.mjs",
          "mobile/core/shared.mjs",
        ]);
        assert.deepEqual(connect.files, [
          "mobile/connect/screen.mjs",
          "mobile/connect/stray.mjs",
          "mobile/connect/strings.mjs",
          "mobile/core/shared.mjs",
        ]);
        assert.deepEqual(
          core.uses.map((use) => `${use.file}:${use.line} ${use.feature}`),
          [
            "mobile/core/core-page.mjs:3 Atomics.wait",
            "mobile/core/core-page.mjs:2 URL",
            "mobile/core/core-page.mjs:2 URL.parse",
            "mobile/connect/host-half.mjs:2 logical assignment (??=, ||=, &&=)",
            "mobile/core/shared.mjs:1 optional chaining (?.)",
            "mobile/core/core-page.mjs:4 top-level await",
          ],
        );
      },
    },
    {
      name: "a feature above the floor in mobile/core/ fails with its place, though the phone bundle's use is covered",
      run: async () => {
        const table = { ...checkedIn, features: { ...checkedIn.features } };
        table.features["URL.parse"] = { mdn: "x", ios: "18", webview: "126", covered: "globals.ts defines it" };
        const problems = checkFloor(core.uses, table);
        assert.deepEqual(
          problems.map((problem) => problem.split(" is above the phone build's floor, ")[0]),
          ["Atomics.wait", "URL.parse", "top-level await"],
        );
        assert.match(
          problems[1],
          /iOS 17\.4 and Android WebView 124 .* 1 place: mobile\/core\/core-page\.mjs:2\. .* nothing lowers or covers/u,
        );
        // syntaxOf() has no name for `using`; esbuild knows that no engine at the floor has it.
        const syntax = await checkSyntax(root, core, table);
        assert.equal(syntax.length, 1, syntax.join("\n"));
        assert.match(
          syntax[0],
          /^mobile\/core\/relay\.mjs:3: the phone build's floor, .*: esbuild rewrites using port/u,
        );
      },
    },
    {
      name: "syntax and older built-ins above the connect screen's floor fail with their places",
      run: () => {
        const screen = "mobile/connect/screen.mjs";
        const found = connect.uses
          .filter((use) => Object.hasOwn(checkedIn.syntax, use.feature))
          .map((use) => `${use.feature} ${use.file.replace("mobile/connect/", "")}:${use.line}`);
        assert.deepEqual(found.sort(), [
          "#name in screen.mjs:14",
          "BigInt literal screen.mjs:11",
          "async generator screen.mjs:6",
          "catch without a binding screen.mjs:17",
          "class field screen.mjs:10",
          "class static block screen.mjs:12",
          "export * as strings.mjs:1",
          "for await screen.mjs:7",
          "import attributes strings.mjs:1",
          "import() screen.mjs:17",
          "import.meta screen.mjs:16",
          "logical assignment (??=, ||=, &&=) screen.mjs:17",
          "module script index.html:2",
          "module script index.html:3",
          "nullish coalescing (??) screen.mjs:16",
          "numeric separator screen.mjs:10",
          "optional chaining (?.) mobile/core/shared.mjs:1",
          "optional chaining (?.) screen.mjs:16",
          "private class field screen.mjs:11",
          "private class method screen.mjs:13",
          "top-level await screen.mjs:18",
        ]);
        assert.deepEqual(
          Object.keys(checkedIn.syntax).filter((name) => !connect.uses.some((use) => use.feature === name)),
          [],
          "every syntax the table names is found",
        );
        // An engine at the floor runs module scripts and no other of these.
        const problems = checkFloor(connect.uses, checkedIn, "connectFloor");
        assert.equal(problems.length, Object.keys(checkedIn.syntax).length - 1, problems.join("\n"));
        const chaining = problems.find((problem) => problem.startsWith("optional chaining (?.) "));
        assert.match(
          chaining,
          /^optional chaining \(\?\.\) is above the connect screen's floor, iOS 16 and Android WebView 61 \("connectFloor" in .* 2 places: mobile\/connect\/screen\.mjs:16, mobile\/core\/shared\.mjs:1\. /u,
        );
        // Built-ins newer than ES2017 and older regular expression syntax are asked about there, not in mobile/core/.
        assert.deepEqual(
          checkTable(connect.uses, { syntax: checkedIn.syntax }, new Map())
            .map((problem) => problem.split(" is not in ")[0])
            .filter((problem) => !/document|Document/u.test(problem)),
          [
            `${screen}:3: Array.prototype.flat`,
            `${screen}:19: RegExp Unicode property escape`,
            `${screen}:19: RegExp named group`,
            `${screen}:5: RegExp named group (literal)`,
            `${screen}:19: RegExp s flag`,
            `${screen}:5: RegExp s flag (literal)`,
            `${screen}:4: globalThis`,
          ],
        );
      },
    },
    {
      name: "syntax the scan has no name for fails by esbuild's word, and a floor that has it all passes",
      run: async () => {
        const problems = await checkSyntax(root, connect, checkedIn, "connectFloor");
        assert.equal(problems.length, 1, problems.join("\n"));
        assert.match(
          problems[0],
          /^mobile\/connect\/stray\.mjs:2: the connect screen's floor, .*: Using the string "a stray" as an export name/u,
        );
        const plain = { files: ["mobile/connect/host-half.mjs"], uses: [] };
        const floors = { ...checkedIn, connectFloor: { ios: "16", webview: "85" } };
        assert.deepEqual(await checkSyntax(root, plain, floors, "connectFloor"), []);
        assert.equal((await checkSyntax(root, plain, checkedIn, "connectFloor")).length, 1);
      },
    },
    {
      name: "run by a path through a linked folder, the check still runs instead of passing with nothing checked",
      run: () => {
        // The whole repository is linked, so its packages resolve from the linked path too.
        const linked = join(root, "linked-repository");
        symlinkSync(repositoryRoot, linked, process.platform === "win32" ? "junction" : "dir");
        try {
          // Node runs the script by its real path, or by the linked one with --preserve-symlinks-main. A bad --ios
          // fails before the scan; a run that skipped the check would exit 0 and print nothing.
          for (const flags of [[], ["--preserve-symlinks-main"]]) {
            const script = join(linked, "scripts", "check-web-features.mjs");
            const run = spawnSync(process.execPath, [...flags, script, "--ios", "x"], {
              encoding: "utf8",
              timeout: 60_000,
            });
            assert.equal(run.status, 1, `${flags.join(" ")}\nstdout: ${run.stdout}\nstderr: ${run.stderr}`);
            assert.match(run.stderr, /--ios takes a version such as 16\.4, not x/u, flags.join(" "));
          }
        } finally {
          // The link alone goes, never the repository behind it.
          unlinkSync(linked);
        }
      },
    },
    {
      name: "a floor flag without a version fails before the scan instead of passing with no report",
      run: () => {
        const script = join(repositoryRoot, "scripts", "check-web-features.mjs");
        for (const [args, flag] of [
          [["--ios"], "--ios"],
          [["--ios", "17.4", "--webview", ""], "--webview"],
        ]) {
          const run = spawnSync(process.execPath, [script, ...args], { encoding: "utf8", timeout: 60_000 });
          assert.equal(run.status, 1, `${args.join(" ")}\nstdout: ${run.stdout}\nstderr: ${run.stderr}`);
          assert.match(run.stderr, new RegExp(`${flag} takes a version such as 16\\.4\\n`, "u"), args.join(" "));
          assert.equal(run.stdout, "", args.join(" "));
        }
      },
    },
    {
      name: "the checked-in table is what the scan finds on the repository",
      run: async () => {
        const found = await findWebFeatures(repositoryRoot);
        const every = everyUse(found);
        assert.deepEqual(checkTable(every, checkedIn, found.packages), []);
        assert.deepEqual(await checkFloors(found, checkedIn), []);
        assert.ok(found.workerFiles.has(SCRIPT_WORKER_ENTRY), "the worker's own files are known");
        for (const script of [
          "mobile/core/core-worker.mjs",
          "mobile/connect/connect.mjs",
          "mobile/connect/host-http.mjs",
        ])
          assert.ok(
            every.some((use) => use.file === script),
            script,
          );
      },
    },
  ]);
} finally {
  rmSync(root, { recursive: true, force: true });
}
