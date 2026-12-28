// TEMPORARY (#9940): start the source server many times, with and without the diagnostic report, and count crashes.
import { spawn, spawnSync } from "node:child_process";
import { mkdtempSync, readdirSync, rmSync } from "node:fs";
import { createRequire } from "node:module";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import { pathToFileURL } from "node:url";

const root = resolve(import.meta.dirname, "../../..");
const tsx = pathToFileURL(createRequire(join(root, "packages/server/package.json")).resolve("tsx/esm")).href;
const rounds = Number(process.env.PROBE_ROUNDS ?? 10);
// Cold starts, as in the crashes: without the transpiler's cache the import alone takes several seconds.
const delays = [2500, 4000, 5500, 6500, 7500];
const result = { report: { starts: 0, saved: 0, crashes: 0 }, none: { starts: 0, saved: 0, crashes: 0 } };

async function start(arm, delay) {
  for (const name of readdirSync(tmpdir()))
    if (name.startsWith("tsx")) rmSync(join(tmpdir(), name), { recursive: true, force: true, maxRetries: 5 });
  const dir = mkdtempSync(join(tmpdir(), "marinara-report-probe-"));
  const probe = createServer();
  await new Promise((done) => probe.listen(0, "127.0.0.1", done));
  const { port } = probe.address();
  await new Promise((done) => probe.close(done));
  const child = spawn(
    process.execPath,
    [
      "--report-exclude-env",
      "--report-exclude-network",
      "--import",
      tsx,
      join(root, "scripts/regressions/fixtures/restart-server.mjs"),
    ],
    {
      env: {
        ...process.env,
        PORT: String(port),
        DATA_DIR: dir,
        FILE_STORAGE_DIR: join(dir, "storage"),
        NODE_ENV: "test",
        MARINARA_LITE: "true",
        LOG_LEVEL: "info",
        LOG_DISABLE_REQUEST_LOGGING: "true",
        AUTO_CREATE_DEFAULT_CONNECTION: "false",
        MARINARA_NOTICES_ENABLED: "false",
        MARINARA_RESTART_DIAGNOSTICS_DIR: join(dir, "diagnostics"),
        PROBE_DELAY: String(delay),
        PROBE_NO_REPORT: arm === "none" ? "1" : "",
      },
      stdio: ["ignore", "pipe", "pipe"],
    },
  );
  let output = "";
  child.stdout.on("data", (chunk) => (output += chunk));
  child.stderr.on("data", (chunk) => (output += chunk));
  const exited = new Promise((done) => child.once("exit", (code, signal) => done({ code, signal })));
  const until = Date.now() + 60_000;
  let ready = false;
  const began = Date.now();
  while (!ready && Date.now() < until && child.exitCode === null) {
    ready = await fetch(`http://127.0.0.1:${port}/__restart-pid`, { signal: AbortSignal.timeout(500) }).then(
      (response) => response.ok,
      () => false,
    );
    if (!ready) await sleep(50);
  }
  const took = Date.now() - began;
  if (ready) await sleep(1_500);
  const { starts, saved, crashes } = result[arm];
  const crashed = child.exitCode !== null;
  const reported = output.includes("report saved");
  result[arm] = { starts: starts + 1, saved: saved + (reported ? 1 : 0), crashes: crashes + (crashed ? 1 : 0) };
  console.log(`${arm} delay=${delay} took=${took} saved=${reported} phase=${/Still in (\w+)/.exec(output)?.[1]}`);
  if (crashed) console.log(`CRASH ${arm} delay=${delay} code=${child.exitCode} saved=${reported}\n${output.slice(-900)}`);
  else if (process.platform === "win32") spawnSync("taskkill.exe", ["/pid", String(child.pid), "/T", "/F"], { stdio: "ignore" });
  else child.kill("SIGKILL");
  await exited;
  rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
}

for (let round = 0; round < rounds; round += 1)
  await start("report", delays[round % delays.length]);
console.log(`PROBE ${JSON.stringify(result)}`);
