// scripts/check-web-features.mjs (#11270): on a tiny server tree made in a temp folder, the web features the phone
// bundle's own files use are found with their file and line by the type checker, a feature outside the table fails
// the check and one inside passes, an Engine method with a built-in's name is not one, a table with problems gets no
// floor report, a feature above the table's floor fails with every place unless the phone build covers it, the command
// runs when its path goes through a linked folder and refuses a floor flag without a version, and on the repository
// the checked-in table is what the scan finds and its floor has every feature or the phone build covers it.
// regression-layout: source-path the fixture tree uses the server's paths, and the last case bundles and type-checks
// the real phone build (a build check), which is what the checked-in table must match.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, unlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import {
  byFeature,
  checkFloor,
  checkTable,
  findWebFeatures,
  floorReports,
  formatLacking,
  lacking,
  regexFeatures,
  TABLE_FILE,
} from "../../check-web-features.mjs";
import { runNamedCases } from "../fixtures/named-cases.ts";

const repositoryRoot = join(dirname(fileURLToPath(import.meta.url)), "..", "..", "..");
const SERVER = "packages/server/src/";
const FILES = {
  "core-entry.ts": [
    'import { drain, drainEither, join, lastEven, pause, ping, sentences, wrap, wrapByKey } from "./uses-features.js";',
    'import { Own } from "./own.js";',
    "export const run = () => [lastEven([1, 2, 3]), join, sentences, drain, drainEither, ping, pause, wrap, wrapByKey, new Own().any(), Own.parse('x')];",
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
  // Nothing imports it, so the bundle does not load it.
  "not-loaded.ts": ['export const parsed = URL.parse("http://localhost/");'],
  "platform-web/node/globals.ts": ["export const fetch = async (input: string) => input;"],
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
const tableOf = (features, packages = {}) => ({
  features: Object.fromEntries(features.map((feature) => [feature, { mdn: "x", ios: "17.4", webview: "116" }])),
  packages,
});

const root = mkdtempSync(join(tmpdir(), "web-features-"));
try {
  for (const [file, lines] of Object.entries(FILES)) {
    const path = join(root, SERVER, file);
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, `${lines.join("\n")}\n`, "utf8");
  }
  const { uses, files, packages } = await findWebFeatures(root);

  await runNamedCases([
    {
      name: "the files are the ones the bundle loads, and each use is found with its file and line",
      run: () => {
        assert.deepEqual(files, [
          at("core-entry.ts"),
          at("own.ts"),
          at("platform-web/node/globals.ts"),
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
          "own.ts, core-entry.ts and globals.ts use no web feature",
        );
        assert.equal(
          uses.some((use) => use.feature === "URL.parse" || use.feature === "fetch"),
          false,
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
        const table = JSON.parse(readFileSync(join(repositoryRoot, TABLE_FILE), "utf8"));
        assert.deepEqual(checkTable(found.uses, table, found.packages), []);
        assert.deepEqual(checkFloor(found.uses, table), []);
      },
    },
  ]);
} finally {
  rmSync(root, { recursive: true, force: true });
}
