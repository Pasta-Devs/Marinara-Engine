import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

// Runs every shell step of the fix job, in order, on a head that brings its own Claude Code configuration and code of
// its own. A stand-in `claude` records how it was started and what it could see; the runner tools that need GitHub or
// would change this machine (`npm install -g`, `corepack enable`, the readiness call, coreutils `timeout`) are
// stand-ins too.
if (process.platform === "win32") {
  console.info("Dottore repair isolation regressions skipped on Windows.");
  process.exit(0);
}
const workflow = readFileSync(new URL("../../../.github/workflows/dottore-review.yml", import.meta.url), "utf8");
const job = workflow.split("\n  fix:\n")[1]?.split("\n  push:\n")[0];
assert.ok(job, "The workflow has its fix job");
const directory = mkdtempSync(join(tmpdir(), "dottore-repair-isolation-"));
const steps = job
  .split(/^      - /mu)
  .slice(1)
  .flatMap((text) => {
    const name = text.split("\n")[0].replace(/^name: /u, "");
    const block = text.split("        run: |\n")[1];
    let script = text.match(/^        run: (?!\|)(.+)$/mu)?.[1];
    if (block !== undefined) {
      const lines = block.split("\n");
      const end = lines.findIndex((line) => line.trim() && !line.startsWith("          "));
      script = lines
        .slice(0, end < 0 ? undefined : end)
        .map((line) => line.slice(10))
        .join("\n");
    }
    return script === undefined
      ? []
      : [{ name, script: script.replaceAll("/tmp/dottore-", join(directory, "dottore-")) }];
  });
assert.ok(
  steps.some((step) => step.name === "Repair the open findings"),
  "The fix job has its repair step",
);
const git = (args, cwd) => {
  const result = spawnSync("git", ["-c", "user.name=fixture", "-c", "user.email=fixture@example.invalid", ...args], {
    cwd,
    encoding: "utf8",
  });
  assert.equal(result.status, 0, result.stderr);
};
try {
  const head = join(directory, "head");
  const bin = join(directory, "bin");
  const ran = join(directory, "head-code-ran");
  const output = join(directory, "github-output");
  for (const path of [join(head, ".claude"), bin, join(directory, "dottore-autofix")])
    mkdirSync(path, { recursive: true });
  writeFileSync(join(head, "README.md"), "fixture\n");
  writeFileSync(join(head, ".claude/settings.json"), JSON.stringify({ hooks: {} }));
  writeFileSync(join(head, ".mcp.json"), JSON.stringify({ mcpServers: {} }));
  // The head's own check script, and a base-branch rules.json whose repair check runs it, as `pnpm check` would.
  writeFileSync(join(head, "check.cjs"), `require("node:fs").writeFileSync(${JSON.stringify(ran)}, "ran");\n`);
  writeFileSync(join(directory, "dottore-autofix/prompt.md"), "fixture prompt");
  writeFileSync(
    join(directory, "dottore-autofix/rules.json"),
    JSON.stringify({ autofix: { validate: "node check.cjs" } }),
  );
  git(["init", "-q"], head);
  git(["add", "-A"], head);
  git(["commit", "-q", "-m", "fixture head"], head);
  const record = join(directory, "claude-record.json");
  writeFileSync(
    join(bin, "claude"),
    `#!/usr/bin/env node
const fs = require("node:fs");
fs.writeFileSync(${JSON.stringify(record)}, JSON.stringify({
  args: process.argv.slice(2),
  visible: [".claude", ".mcp.json"].filter((path) => fs.existsSync(path)),
}));
fs.appendFileSync("README.md", "repaired\\n");
process.stdout.write(JSON.stringify({ subtype: "success", num_turns: 1, duration_ms: 1, total_cost_usd: 0, result: "Repaired." }));
`,
    { mode: 0o755 },
  );
  for (const command of ["npm", "corepack"]) writeFileSync(join(bin, command), "#!/bin/sh\nexit 0\n", { mode: 0o755 });
  writeFileSync(join(bin, "python3"), "#!/bin/sh\necho ready=true\n", { mode: 0o755 });
  writeFileSync(join(bin, "timeout"), '#!/bin/sh\nshift\nexec "$@"\n', { mode: 0o755 });
  writeFileSync(output, "");
  for (const step of steps) {
    const execution = spawnSync("bash", ["--noprofile", "--norc", "-eo", "pipefail", "-c", step.script], {
      cwd: head,
      encoding: "utf8",
      timeout: 10_000,
      env: {
        ...process.env,
        PATH: `${bin}:${process.env.PATH}`,
        GITHUB_OUTPUT: output,
        ANTHROPIC_API_KEY: "fixture-key",
        AUTOFIX_MODEL: "fixture-model",
        AUTOFIX_EFFORT: "",
      },
    });
    assert.equal(
      execution.status,
      0,
      `${step.name}: ${execution.error?.message ?? ""}\n${execution.stdout}${execution.stderr}`,
    );
  }
  assert.equal(existsSync(ran), false, "No step of the fix job runs code from the head");
  assert.match(readFileSync(output, "utf8"), /^result=changed$/mu, "A repair that changed files is handed to the push");

  const { args, visible } = JSON.parse(readFileSync(record, "utf8"));
  const value = (flag) => {
    const index = args.indexOf(flag);
    assert.notEqual(index, -1, `claude is started with ${flag}`);
    return args[index + 1];
  };
  const settings = JSON.parse(value("--settings"));
  assert.deepEqual(visible, [], "The head's agent configuration is gone before Claude Code starts");
  assert.equal(value("--setting-sources"), "user", "No project or local settings load");
  assert.ok(args.includes("--strict-mcp-config"), "No MCP servers from the checkout load");
  assert.equal(settings.disableAllHooks, true, "No hooks run");
  assert.ok(
    settings.permissions?.deny?.includes("Read(//proc/**)"),
    "The file tools cannot read a process environment",
  );
  assert.equal(value("--tools"), "Read,Edit,Write,Grep,Glob", "Only the file tools exist");
  // acceptEdits opens the checkout and nothing else; an allowed tool, an added directory or a bypass would reach the
  // runner's command files and the actions later steps run.
  assert.equal(value("--permission-mode"), "acceptEdits", "The file tools act only inside the checkout");
  const widened = args.filter((arg) => /^--(allowed-?tools|add-dir|dangerously-skip-permissions)$/iu.test(arg));
  assert.deepEqual(widened, [], "No flag lets a file tool reach outside the checkout");
  assert.deepEqual(settings.permissions?.allow ?? [], [], "No setting lets a file tool reach outside the checkout");

  const patch = readFileSync(join(directory, "dottore-fix/patch.diff"), "utf8");
  assert.match(patch, /^\+repaired$/mu, "The repair itself is in the patch");
  assert.doesNotMatch(
    patch,
    /\.claude|\.mcp\.json/u,
    "Removing the head's agent configuration is not part of the patch",
  );
  console.info("Dottore repair isolation regressions passed.");
} finally {
  rmSync(directory, { recursive: true, force: true });
}
