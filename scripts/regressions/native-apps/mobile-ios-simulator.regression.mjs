import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { extractNamedStep } from "../../validate-pr-triage.mjs";

if (process.platform === "win32") {
  console.info("Skipping the iPhone simulator step on Windows. The Mac runs it in Bash.");
} else {
  const workflow = readFileSync(new URL("../../../.github/workflows/mobile-app.yml", import.meta.url), "utf8");
  const step = extractNamedStep(workflow, "Connect, sign in, save files and check the boundary on the iPhone");
  const script = step.split("        run: |\n")[1].replace(/^          /gmu, "");
  const stall =
    "AppUITests-Runner (15786) encountered an error (The test runner crashed while preparing to run tests: AppUITests-Runner at -[XCTWaiter(StallHandling) handleStalledWait:])";

  // Run the same Bash block as the developer's Mac, with a stand-in that produces a result bundle on each attempt.
  function check(firstLog, secondStatus, expectedAttempts, firstStatus = 65) {
    const dir = mkdtempSync(join(tmpdir(), "iphone startup-"));
    try {
      const result = spawnSync("bash", ["--noprofile", "--norc", "-eo", "pipefail"], {
        cwd: dir,
        timeout: 10_000,
        env: {
          PATH: process.env.PATH,
          RUNNER_TEMP: dir,
          FIRST_LOG: firstLog,
          FIRST_STATUS: String(firstStatus),
          SECOND_STATUS: String(secondStatus),
        },
        input: `
          xcrun() { :; }
          xcodebuild() {
            echo "$*" >> calls
            echo "attempt $(wc -l < calls | tr -d ' ')" > "\${!#}"
            echo "$FIRST_LOG" >&2
            if [ "$(wc -l < calls)" -eq 1 ]; then return "$FIRST_STATUS"; fi
            return "$SECOND_STATUS"
          }
          ${script}
        `,
        encoding: "utf8",
      });
      const calls = readFileSync(join(dir, "calls"), "utf8").trim().split("\n");
      assert.equal(calls.length, expectedAttempts, firstLog);
      for (const call of calls) assert.match(call, /-only-testing:AppUITests\/IPhoneTests\b/u);
      assert.equal(result.status, expectedAttempts === 2 ? secondStatus : firstStatus, result.stderr);
      const bundle = (name) => readFileSync(join(dir, name + ".xcresult"), "utf8").trim();
      assert.equal(bundle("iphone"), "attempt " + expectedAttempts);
      if (expectedAttempts === 2) {
        assert.equal(calls[0], calls[1]);
        assert.equal(bundle("iphone-startup"), "attempt 1");
      }
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  }

  check("Test Suite 'Selected tests' passed", 65, 1, 0);
  check(stall, 0, 2);
  check(stall, 65, 2);
  check(stall, 0, 1, 1);
  check("The test runner crashed while preparing to run tests: unrelated crash", 0, 1);
  check("Executed 1 test, with 1 failure\n" + stall, 0, 1);
  check("Test Suite 'Selected tests' started\n" + stall, 0, 1);
  check("Test Case '-[AppUITests.IPhoneTests test1ConnectSignInAndChangeServer]' failed\n" + stall, 0, 1);
}
