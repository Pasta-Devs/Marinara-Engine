// The phone apps' third-party notices (scripts/third-party-notices.mjs): the Engine's own terms come first, every package
// a bundle holds gets an entry with its licence, nothing else does, and a package or ported file whose terms are not
// known ends the build with its name.
import assert from "node:assert/strict";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { checkPortedComments, collectNotices, noticesText, PORTED_SOURCES } from "../../third-party-notices.mjs";
import { runNamedCases } from "../fixtures/named-cases.js";

const repository = fileURLToPath(new URL("../../..", import.meta.url));
const root = mkdtempSync(join(tmpdir(), "marinara-notices-"));

/** Writes files into the made-up repository, by their "/" paths. */
function write(files: Record<string, string | object>) {
  for (const [path, content] of Object.entries(files)) {
    const file = join(root, path);
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, typeof content === "string" ? content : JSON.stringify(content), "utf8");
  }
}

const mit = (who: string) => `MIT License\n\nCopyright (c) 2024 ${who}\n\nPermission is hereby granted, to ${who}.\n`;
write({
  "package.json": { name: "made-up-app", version: "1.0.0" },
  "node_modules/zebra/package.json": { name: "zebra", version: "2.0.0", license: "MIT" },
  "node_modules/zebra/LICENCE.md": mit("Zoe"),
  "node_modules/zebra/index.js": "export {};\n",
  "node_modules/zebra/lib/more.js": "/*! Copyright (c) 2019 Someone Else */\nexport {};\n",
  "node_modules/@maker/apple/package.json": { name: "@maker/apple", version: "1.2.3", license: "Apache-2.0" },
  "node_modules/@maker/apple/copying": "Apache License\r\nof the apple\r\n",
  "node_modules/@maker/apple/NOTICE": "Apple\nCopyright 2020 The Apple Authors\n",
  "node_modules/@maker/apple/index.js": "export {};\n",
  // A folder with a package.json of its own that names no package, as many packages have for their module format.
  "node_modules/@maker/apple/esm/package.json": { type: "module" },
  "node_modules/@maker/apple/esm/index.js": "export {};\n",
  "node_modules/unused/package.json": { name: "unused", version: "1.0.0", license: "MIT" },
  "node_modules/unused/LICENSE": mit("Nobody"),
  "node_modules/unused/index.js": "export {};\n",
  "node_modules/bare/package.json": { name: "bare", version: "3.0.0", license: "ISC", author: { name: "Bea" } },
  "node_modules/bare/index.js": "export {};\n",
  "node_modules/bare-readme/package.json": { name: "bare-readme", version: "1.0.0", license: "MIT" },
  "node_modules/bare-readme/README.md": "# It\n\n## License\n\nMIT, Copyright 2018 no\n\n(c) 2018 Rea Dme\n\n## More\n",
  "node_modules/bare-readme/index.js": "export {};\n",
  "node_modules/nameless/package.json": { name: "nameless", version: "4.0.0", license: "MIT" },
  "node_modules/nameless/index.js": "export {};\n",
  "node_modules/strange/package.json": { name: "strange", version: "5.0.0", license: "WTFPL", author: "Sam" },
  "node_modules/strange/index.js": "export {};\n",
  "src/own.ts": "export {};\n",
});

const bundled = [
  "src/own.ts",
  "node_modules/zebra/index.js",
  "node_modules/zebra/lib/more.js",
  "node_modules/@maker/apple/index.js",
  "node_modules/@maker/apple/esm/index.js",
];
type Sources = typeof PORTED_SOURCES;
const collect = (modules: string[], sources: Sources = [], libraries: object[] = []) =>
  collectNotices({ root, parts: [{ name: "the core", modules }], libraries, sources });
const names = (entries: ReturnType<typeof collect>) => entries.map(({ name }) => name);

try {
  await runNamedCases([
    {
      name: "each package in the bundle gets one entry, and one that is only installed gets none",
      run() {
        const entries = collect(bundled);
        assert.deepEqual(names(entries), ["@maker/apple", "zebra"]);
        const text = noticesText(entries, "Android");
        assert.match(text, /^zebra 2\.0\.0\nLicence: MIT\nIn: the core\nCopyright \(c\) 2024 Zoe$/mu);
        assert.ok(text.includes(mit("Zoe").trim()), "the licence file's whole text is there");
        assert.ok(text.includes("Copyright (c) 2019 Someone Else"), "and a notice in a bundled source file");
        assert.ok(!text.includes("Nobody"));
      },
    },
    {
      name: "the file opens with the Engine's own licence, its source and the commit, and holds that licence once",
      run() {
        const ported = { name: "Kin", licence: "AGPL-3.0", licenceFile: "LICENSE", covers: ["src/own.ts"] };
        const text = noticesText(collect(bundled, [ported]), "Android", "abc123def456");
        const [opening, engine, ...others] = text.split(`\n${"=".repeat(72)}\n`);
        assert.match(opening!, /licensed under the GNU Affero General Public License, version 3\./u);
        assert.ok(opening!.includes("https://github.com/Pasta-Devs/Marinara-Engine, and"));
        assert.ok(opening!.includes("built from commit abc123def456."));
        assert.match(engine!, /^Marinara Engine \d+\.\d+\.\d+\S*\nLicence: AGPL-3\.0\n/u);
        assert.ok(engine!.includes("GNU AFFERO GENERAL PUBLIC LICENSE") && engine!.includes("END OF TERMS"));
        assert.ok(!others.join().includes("GNU AFFERO GENERAL PUBLIC LICENSE"), "a part under it points to that entry");
        assert.match(
          others[0]!,
          /^Kin\nLicence: AGPL-3\.0\nIn: the core\n\nIts licence is .* entry for Marinara Engine\./u,
        );
        assert.ok(!noticesText([], "iPhone", null).includes("built from"), "a build that knows no commit names none");
      },
    },
    {
      name: "a NOTICE file's text is kept beside the licence",
      run() {
        const text = noticesText(collect(bundled), "Android");
        assert.ok(text.includes("Apache License\nof the apple"), "with the same line ends on every system");
        assert.ok(text.includes("NOTICE:\n\nApple\nCopyright 2020 The Apple Authors"));
      },
    },
    {
      name: "the same bundle gives the same text whatever the order of its files",
      run() {
        const text = noticesText(collect(bundled), "Android");
        assert.equal(noticesText(collect(bundled.toReversed()), "Android"), text);
      },
    },
    {
      name: "a package without a licence file gets the standard text of its licence, with the copyright it names",
      run() {
        const [bare, readme] = collect(["node_modules/bare/index.js", "node_modules/bare-readme/index.js"]);
        assert.ok(bare && readme);
        assert.deepEqual([bare.name, bare.copyright], ["bare", ["Copyright (c) Bea"]]);
        assert.match(bare.texts[0].text, /^ISC License\n\nCopyright \(c\) Bea\n\nPermission to use, copy, modify/u);
        assert.deepEqual([readme.name, readme.copyright], ["bare-readme", ["(c) 2018 Rea Dme"]]);
      },
    },
    {
      name: "a package with neither a licence file nor a standard licence and copyright ends the build with its name",
      run() {
        assert.throws(() => collect([...bundled, "node_modules/strange/index.js"]), /strange 5\.0\.0.*"WTFPL"/su);
        assert.throws(
          () => collect([...bundled, "node_modules/nameless/index.js"]),
          /nameless 4\.0\.0.*names an author/su,
        );
        assert.throws(() => collect(["\0some-tool/helper.js"]), /some-tool\/helper\.js/u);
        assert.throws(() => collect(["node_modules/gone/index.js"]), /node_modules\/gone\/index\.js/u);
      },
    },
    {
      name: "Android's Apache libraries share one entry, and one under other terms needs a licence file inside it",
      run() {
        const apache = { licences: [{ name: "The Apache License, Version 2.0" }], notices: [] };
        const [shared, ...rest] = collect(
          [],
          [],
          [
            { group: "androidx.core", name: "core", version: "1.0", ...apache },
            { group: "androidx.activity", name: "activity", version: "2.0", ...apache },
          ],
        );
        assert.ok(shared?.about?.endsWith("androidx.activity:activity 2.0\nandroidx.core:core 1.0"));
        assert.match(shared.texts[0].text, /Apache License\s+Version 2\.0/u);
        assert.deepEqual(rest, []);
        const other = { group: "org.other", name: "lib", version: "1.0", licences: [{ name: "EPL" }], notices: [] };
        assert.throws(() => collect([], [], [other]), /org\.other:lib 1\.0.*EPL/su);
      },
    },
    {
      name: "code ported from a source that the list does not name for that file ends the build",
      run() {
        const file = "packages/server/src/platform-web/ported.ts";
        write({ [file]: "// Ported code: Elsewhere (see scripts/ported-sources.json)\nexport {};\n" });
        const source = { name: "Elsewhere", licence: "MIT", copyright: ["Copyright (c) 2001 Else"], covers: [file] };
        assert.throws(() => collect(bundled), /platform-web\/ported\.ts.*Elsewhere/su);
        assert.throws(() => collect(bundled, [{ ...source, covers: ["src/own.ts"] }]), /platform-web\/ported\.ts/u);
        assert.deepEqual(names(collect(bundled, [source])), ["@maker/apple", "zebra"], "it is not in this bundle");
        const [entry] = collect([file], [source]);
        assert.ok(entry?.texts[0].text.includes("Copyright (c) 2001 Else\n\nPermission is hereby granted"));
      },
    },
    {
      name: "the Engine's own list names every ported source under platform-web, and only files that exist",
      run() {
        const folder = "packages/server/src/platform-web";
        const files = readdirSync(join(repository, folder), { recursive: true, withFileTypes: true })
          .filter((entry) => entry.isFile())
          .map((entry) => join(entry.parentPath, entry.name).slice(repository.length).split(sep).join("/"));
        assert.ok(files.includes(`${folder}/node/stream.ts`), files[0]);
        checkPortedComments({ root: repository, files });
        const covered = PORTED_SOURCES.flatMap((source: { covers: string[] }) => source.covers);
        const own = covered.filter((path: string) => path.startsWith("packages/") && !path.endsWith("*"));
        assert.ok(own.length > 0);
        assert.deepEqual(
          own.filter((path: string) => !existsSync(join(repository, path))),
          [],
        );
      },
    },
  ]);
} finally {
  rmSync(root, { recursive: true, force: true });
}
