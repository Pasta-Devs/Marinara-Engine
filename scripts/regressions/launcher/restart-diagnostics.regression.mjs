import assert from "node:assert/strict";
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import { startRestartDiagnostics } from "../fixtures/restart-diagnostics.mjs";

// Preserve already-written evidence on cancellation as well as failure. This
// evaluates the actual upload gates without cancelling shared hosted CI runs.
for (const [workflow, step] of [
  ["platform-artifacts.yml", "Retain restart diagnostic evidence"],
  ["pull-request-checks.yml", "Retain Windows restart diagnostic evidence"],
]) {
  const source = readFileSync(new URL(`../../../.github/workflows/${workflow}`, import.meta.url), "utf8");
  const condition = source.match(new RegExp(`- name: ${step}\\r?\\n\\s+if: ([^\\r\\n]+)`, "u"))?.[1];
  assert.equal(condition, "failure() || cancelled()", `${workflow} must retain both failure and cancellation evidence`);
  for (const conclusion of ["success", "failure", "cancelled"]) {
    const uploads = condition.split(" || ").some((status) => status === `${conclusion}()`);
    assert.equal(uploads, conclusion !== "success", `${workflow}: ${conclusion}`);
  }
}

const directory = mkdtempSync(join(tmpdir(), "marinara-restart-diagnostics-"));
const keys = ["MARINARA_RESTART_DIAGNOSTICS_DIR", "MARINARA_DIAGNOSTIC_SECRET_CANARY", "ImageVersion"];
const previous = keys.map((key) => process.env[key]);
const { getReport } = process.report;
let reports = 0;
try {
  // Ordinary local runs do not write diagnostics or keep a timer alive.
  delete process.env.MARINARA_RESTART_DIAGNOSTICS_DIR;
  startRestartDiagnostics("source", 1).ready();
  assert.deepEqual(readdirSync(directory), []);

  process.env.MARINARA_RESTART_DIAGNOSTICS_DIR = directory;
  process.env.MARINARA_DIAGNOSTIC_SECRET_CANARY = "restart-report-secret-must-stay-out";
  process.env.ImageVersion = "fixture-windows-image";
  const prefix = join(directory, `source-${process.pid}`);

  // A report crashes Node on Windows now and then (#9940), so neither a normal nor a slow start may take one.
  process.report.getReport = () => {
    reports += 1;
    return {};
  };

  // A normal boot retains its phases.
  const normal = startRestartDiagnostics("source", 20);
  normal.phase("build");
  normal.phase("listen");
  normal.ready();
  await sleep(40);
  assert.equal(JSON.parse(readFileSync(`${prefix}-state.json`, "utf8")).phase, "ready");

  // A pending phase is recorded again once the start counts as slow, without
  // waiting for or relaxing the restart fixture's 60-second deadline.
  const readState = () => JSON.parse(readFileSync(`${prefix}-state.json`, "utf8"));
  // The first record is removed, so the file is there again only after a second one, however long the timer took.
  const slow = startRestartDiagnostics("source", 10);
  rmSync(`${prefix}-state.json`);
  const deadline = Date.now() + 5_000;
  while (!existsSync(`${prefix}-state.json`) && Date.now() < deadline) await sleep(10);
  assert.ok(existsSync(`${prefix}-state.json`), "a pending import must be recorded again");
  const state = readState();
  assert.equal(state.phase, "import");
  assert.equal(state.mode, "source");
  assert.equal(state.node, process.version);
  assert.equal(state.runner.ImageVersion, "fixture-windows-image");
  assert.ok(Array.isArray(state.resources), "retain native resource evidence");
  assert.deepEqual(readdirSync(directory), [`source-${process.pid}-state.json`]);
  assert.equal(reports, 0, "no start may take a diagnostic report");
  assert.ok(!JSON.stringify(state).includes(process.env.MARINARA_DIAGNOSTIC_SECRET_CANARY));
  slow.ready();
} finally {
  process.report.getReport = getReport;
  keys.forEach((key, index) => {
    if (previous[index] === undefined) delete process.env[key];
    else process.env[key] = previous[index];
  });
  rmSync(directory, { recursive: true, force: true });
}
console.log("Restart diagnostics retain slow-phase evidence without environment secrets or a diagnostic report.");
