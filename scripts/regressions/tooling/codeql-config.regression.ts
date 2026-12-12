// codeql.yml's init step: the CodeQL bundle stays pinned (#9793), the scan leaves exactly one query to the
// weekly run (#10605), and paths-ignore skips only the test suites.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { type RegressionCase, runNamedCases } from "../fixtures/named-cases.js";

const workflow = readFileSync(new URL("../../../.github/workflows/codeql.yml", import.meta.url), "utf8").replace(
  /\r\n/gu,
  "\n",
);
const init = workflow.split("      - name: Initialize CodeQL\n")[1]?.split("\n      - name: ")[0] ?? "";

/** The lines of the init step's `config: |` block, without their YAML indentation. */
function configLines() {
  const lines = init.split("config: |\n")[1]?.split("\n") ?? [];
  const block: string[] = [];
  for (const line of lines) {
    if (line.trim() && !line.startsWith("            ")) break;
    if (line.trim()) block.push(line.slice(12));
  }
  return block;
}

/** A `  - ` list item as CodeQL reads it: without a trailing comment or surrounding quotes. */
function pathEntry(line: string) {
  const value = line
    .slice(4)
    .replace(/\s+#.*$/u, "")
    .trim();
  return /^(["'])(.*)\1$/u.exec(value)?.[2] ?? value;
}

const config = configLines();
const listed = config.slice(config.indexOf("paths-ignore:") + 1);
// Comment-only and blank lines sit inside the list in YAML: skip them and read on to the list's real end.
const inList = (line: string) => line.startsWith("  - ") || /^\s*(#.*)?$/u.test(line);
const listEnd = listed.findIndex((line) => !inList(line));
const pathsIgnoreLines = listed
  .slice(0, listEnd === -1 ? undefined : listEnd)
  .filter((line) => line.startsWith("  - "));

const cases: RegressionCase[] = [
  {
    name: "the CodeQL bundle is pinned to one release, so GitHub moving its default CLI cannot change the scan",
    run: () => {
      const tools = /^ {10}tools: (\S+)$/mu.exec(init)?.[1];
      assert.match(
        tools ?? "",
        /^https:\/\/github\.com\/github\/codeql-action\/releases\/download\/codeql-bundle-v\d+\.\d+\.\d+\/codeql-bundle-linux64\.tar\.zst$/u,
      );
    },
  },
  {
    name: "the scan keeps the default query suite, apart from the one query the weekly scan runs alone",
    run: () => {
      // The action merges these inputs into the config, so queries or packs here would change the suite too.
      assert.doesNotMatch(init, /^ {10}(?:queries|packs|config-file):/mu);
      const keys = config
        .filter((line) => !line.startsWith(" ") && !line.startsWith("#"))
        .map((line) => line.split(":")[0]);
      assert.deepEqual(keys, ["paths-ignore", "query-filters"]);
      // One filter: left out of pull request and push scans, and the only query of the weekly one.
      assert.deepEqual(config.slice(config.indexOf("query-filters:") + 1), [
        "  - ${{ env.CODEQL_SCAN == 'weekly' && 'include' || 'exclude' }}:",
        "      id: js/prototype-polluting-assignment",
      ]);
      assert.match(
        workflow,
        /^ {6}CODEQL_SCAN: \$\{\{ \(github\.event_name == 'schedule' \|\| inputs\.scan == 'weekly'\) && 'weekly' \|\| 'pull-request' \}\}$/mu,
      );
    },
  },
  {
    name: "paths-ignore skips the test suites and nothing else",
    run: () => {
      // Nothing under these two folders ships. Any other entry needs its own review that it drops no shipped code.
      assert.deepEqual(pathsIgnoreLines.map(pathEntry), ["scripts/regressions", "e2e"]);
    },
  },
];

await runNamedCases(cases);
