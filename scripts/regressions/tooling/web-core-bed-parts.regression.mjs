// The On-device Core workflow runs the test bed (e2e/web-core-bed/) in parts, each on a runner of its own. Playwright's
// own listing of each part's command, as the workflow gives it, names every test of the bed once for each engine.
import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import { runNamedCases } from "../fixtures/named-cases.ts";

const WORKFLOW = ".github/workflows/web-core-bed.yml";
const root = fileURLToPath(new URL("../../../", import.meta.url));
const workflow = readFileSync(join(root, WORKFLOW), "utf8").replace(/\r\n/gu, "\n");

/** The tests `playwright test` would run with `args`, as "<engine> <file> › <title>", without running any. */
async function listTests(args) {
  const env = { ...process.env };
  // Set, it would take the JSON off stdout.
  delete env.PLAYWRIGHT_JSON_OUTPUT_FILE;
  const { stdout } = await promisify(execFile)(
    process.execPath,
    [join(root, "node_modules/@playwright/test/cli.js"), "test", ...args, "--list", "--reporter=json"],
    { cwd: root, env, encoding: "utf8", maxBuffer: 64 * 1024 * 1024 },
  );
  const tests = [];
  const visit = (suite, titles) => {
    for (const spec of suite.specs ?? []) {
      for (const { projectName } of spec.tests) tests.push(`${projectName} ${[...titles, spec.title].join(" › ")}`);
    }
    for (const child of suite.suites ?? []) visit(child, [...titles, child.title]);
  };
  for (const file of JSON.parse(stdout).suites) visit(file, [file.title]);
  return tests.sort();
}

await runNamedCases([
  {
    name: "the parts of the On-device Core workflow run every test of the bed once in each engine",
    run: async () => {
      const command = /^ +run: pnpm exec playwright test (.+)$/mu.exec(workflow)?.[1];
      const engines = /^ +project: \[(.+)\]$/mu.exec(workflow)?.[1].split(", ");
      const parts = [...workflow.matchAll(/^ +- name: (.+)\n +tests: (.+)$/gmu)].map(([, name, tests]) => ({
        name,
        tests,
      }));
      assert.ok(command && engines && parts.length > 0, `${WORKFLOW} lists its engines and parts, and runs them`);
      // Any other key would change what runs without this check seeing it: `exclude`, `include`, or a third axis.
      const matrix = /^( +)matrix:\n((?:(?:\1 .*)?\n)+)/mu.exec(workflow)?.[2] ?? "";
      const keys = [...matrix.matchAll(/^ {8}([^\s#][^:]*):/gmu)].map(([, key]) => key);
      assert.deepEqual(keys, ["project", "part"], `${WORKFLOW} runs each part in each engine, with no exceptions`);
      assert.equal(new Set(parts.map(({ name }) => name)).size, parts.length, "each part's artifact has its own name");

      const config = command.slice(0, command.indexOf(" --project="));
      // First and alone: it fills Playwright's cache of compiled files, which the parts' listings then read.
      const bed = await listTests(config.split(" "));
      assert.ok(bed.length > 0, "the bed has tests");
      const both = engines.map((engine) => `--project=${engine}`).join(" ");
      const runs = parts.map(({ tests }) =>
        command.replace("--project=${{ matrix.project }}", both).replace("${{ matrix.part.tests }}", tests),
      );
      const listed = (await Promise.all(runs.map((run) => listTests(run.split(" "))))).flat();
      const missing = bed.filter((test) => !listed.includes(test));
      const twice = listed.filter((test, index) => listed.indexOf(test) !== index);
      assert.deepEqual(missing, [], `no part of ${WORKFLOW} runs these tests: name them under matrix.part`);
      assert.deepEqual(twice, [], `two parts of ${WORKFLOW} run these tests`);
      assert.equal(listed.length, bed.length);
    },
  },
]);
