// Temporary (#11747): what a build started behind a junction does on Windows. Removed before review.
import { spawn, spawnSync } from "node:child_process";
import { existsSync, realpathSync, writeFileSync } from "node:fs";
import { basename, dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { checkClientBuild } from "./scripts/check-client-build.mjs";

const root = dirname(fileURLToPath(import.meta.url));
const [, started = "", mode, detail] = process.argv;
const say = (text) => console.log(`[probe] ${text}`);

if (basename(started) !== "junction-probe.mjs") {
  // Preloaded through NODE_OPTIONS: says where the build's own scripts were started.
  const watched = ["pnpm-runner.mjs", "tsc-build.mjs", "build-multiplayer-guest.mjs", "build.mjs"];
  if (watched.includes(basename(started)))
    say(`${basename(started)}: cwd ${process.cwd()} | argv[1] ${started} | real ${realpathSync(started)}`);
} else if (mode === "report") {
  say(`${detail}: cwd ${process.cwd()}`);
  for (const file of [
    "packages/shared/dist/constants/defaults.js",
    "packages/server/dist/index.js",
    "packages/client/dist/index.html",
    "packages/client/dist/multiplayer/guest.js",
  ])
    say(`  ${file}: ${existsSync(join(root, file)) ? "there" : "MISSING"}`);
  let client = "complete";
  try {
    checkClientBuild(join(root, "packages/client/dist"));
  } catch (error) {
    client = `incomplete, ${error.message.split("\n")[0]}`;
  }
  say(`  client build: ${client}`);
} else if (mode === "server") {
  // A server file damaged after its build: run-server.mjs should rebuild it before it starts the server.
  writeFileSync(join(root, "packages/server/dist/index.js"), 'console.log("DAMAGED SERVER FILE STARTED");\n');
  const child = spawn(process.execPath, ["../../scripts/run-server.mjs", "dist/index.js"], {
    cwd: join(detail, "packages/server"),
    stdio: ["ignore", "pipe", "pipe"],
  });
  const stop = () => spawnSync("taskkill.exe", ["/pid", String(child.pid), "/T", "/F"], { stdio: "ignore" });
  const timer = setTimeout(stop, 60_000);
  let output = "";
  for (const stream of [child.stdout, child.stderr])
    stream.setEncoding("utf8").on("data", (text) => {
      output += text;
      if (output.includes("Rebuilding the server")) stop();
    });
  child.once("close", (code) => {
    clearTimeout(timer);
    say(`run-server.mjs from ${detail} ended with ${code}: ${JSON.stringify(output.slice(0, 600))}`);
  });
}
