import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";

// Fixture-only evidence for a slow start (#8081). It takes no Node diagnostic report: on Windows,
// process.report.getReport() crashed 3 of 100 cold starts with 0xC0000374 (#9940).
export function startRestartDiagnostics(mode, delayMs = 15_000) {
  const directory = process.env.MARINARA_RESTART_DIAGNOSTICS_DIR;
  if (!directory) return { phase() {}, ready() {} };
  const started = Date.now();
  let phase = "import";
  const prefix = join(directory, `${mode}-${process.pid}`);
  const record = () => {
    try {
      mkdirSync(directory, { recursive: true });
      writeFileSync(
        `${prefix}-state.json`,
        JSON.stringify(
          {
            mode,
            phase,
            pid: process.pid,
            parent: process.ppid,
            node: process.version,
            platform: process.platform,
            arch: process.arch,
            elapsedMs: Date.now() - started,
            resources: process.getActiveResourcesInfo(),
            memory: process.memoryUsage(),
            runner: Object.fromEntries(
              [
                "ImageOS",
                "ImageVersion",
                "RUNNER_OS",
                "RUNNER_ARCH",
                "GITHUB_RUN_ID",
                "GITHUB_RUN_ATTEMPT",
                "GITHUB_SHA",
              ]
                .map((key) => [key, process.env[key]])
                .filter(([, value]) => value !== undefined),
            ),
          },
          null,
          2,
        ),
      );
    } catch (error) {
      console.warn("[restart-fixture] Could not save diagnostic state:", error);
    }
  };
  record();
  const timer = setTimeout(() => {
    record();
    console.info(`[restart-fixture] Still in ${phase} after ${Date.now() - started}ms; diagnostic state saved`);
  }, delayMs);
  timer.unref();
  return {
    phase(next) {
      phase = next;
      record();
    },
    ready() {
      clearTimeout(timer);
      phase = "ready";
      record();
    },
  };
}
