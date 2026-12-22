// Temporary (#11346), removed before the pull request is ready. Times the packaged server's image work and samples its
// memory: node bench.mjs <runtime> <resources folder> <pictures folder> <label>. The runtime starts the server the way
// main.mjs forks it (ELECTRON_RUN_AS_NODE, the data folder as its working directory); it can also be a plain node.
import { spawn } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync, mkdirSync, existsSync } from "node:fs";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import { execFileSync } from "node:child_process";

const [runtime, resources, pictures, label = ""] = process.argv.slice(2);
const port = await new Promise((done) => {
  const probe = createServer().listen(0, "127.0.0.1", () => {
    const { port: free } = /** @type {any} */ (probe.address());
    probe.close(() => done(free));
  });
});
const origin = `http://127.0.0.1:${port}`;
const scratch = mkdtempSync(join(tmpdir(), "marinara-sharp-bench-"));
const data = join(scratch, "profile", "data");
mkdirSync(data, { recursive: true });
writeFileSync(join(data, ".env"), `PORT=${port}\n`);
const app = spawn(runtime, [join(resources, "packages/server/dist/index.js")], {
  cwd: data,
  env: {
    ...process.env,
    ELECTRON_RUN_AS_NODE: "1",
    NODE_ENV: "production",
    MARINARA_PACKAGED_APP: "true",
    DATA_DIR: data,
    MARINARA_ENV_FILE: join(data, ".env"),
    HOST: "127.0.0.1",
    MARINARA_NOTICES_ENABLED: "false",
    AUTO_CREATE_DEFAULT_CONNECTION: "false",
  },
  stdio: ["ignore", "pipe", "pipe", "ipc"],
});
let output = "";
app.stdout.on("data", (chunk) => (output += chunk));
app.stderr.on("data", (chunk) => (output += chunk));
const headers = { "content-type": "application/json", "x-marinara-csrf": "1" };
const api = async (path, method = "GET", body) => {
  const response = await fetch(`${origin}/api${path}`, { method, headers, body: body && JSON.stringify(body) });
  if (!response.ok) throw new Error(`${method} ${path}: ${response.status} ${await response.text()}`);
  return response.json();
};
const rss = (pid) => {
  try {
    if (process.platform === "linux") {
      return Number(/VmRSS:\s+(\d+)/u.exec(readFileSync(`/proc/${pid}/status`, "utf8"))?.[1] ?? 0) * 1024;
    }
    return Number(execFileSync("ps", ["-o", "rss=", "-p", String(pid)], { encoding: "utf8" }).trim()) * 1024;
  } catch {
    return 0;
  }
};
let sampling = true;
const mib = (bytes) => (bytes / 2 ** 20).toFixed(0);
try {
  for (let waited = 0; ; waited += 250) {
    const ok = await fetch(`${origin}/api/health`).then(
      (r) => r.ok,
      () => false,
    );
    if (ok) break;
    if (waited > 120_000 || app.exitCode !== null) throw new Error(`no server:\n${output}`);
    await sleep(250);
  }
  const serverPid = app.pid;
  let peak = 0;
  void (async () => {
    while (sampling) {
      peak = Math.max(peak, rss(serverPid));
      await sleep(20);
    }
  })();
  await sleep(8000);
  const idleStart = rss(serverPid);
  const avatarPng = readFileSync(join(pictures, "avatar.png"));
  const avatarJpg = readFileSync(join(pictures, "avatar.jpg"));
  const backgroundJpg = readFileSync(join(pictures, "background.jpg"));
  const avatarUrls = [];
  for (let i = 0; i < 14; i++) {
    const character = await api("/characters", "POST", { data: { name: `Bench ${i}` } });
    const updated = await api(`/characters/${character.id}/avatar`, "POST", {
      avatar: `data:image/png;base64,${avatarPng.toString("base64")}`,
    });
    avatarUrls.push(updated.avatarPath);
  }
  const jpegCharacter = await api("/characters", "POST", { data: { name: "Bench JPEG" } });
  await api(`/characters/${jpegCharacter.id}/avatar`, "POST", {
    avatar: `data:image/jpeg;base64,${avatarJpg.toString("base64")}`,
  });
  const backgroundUrls = [];
  for (let i = 0; i < 14; i++) {
    const form = new FormData();
    form.append("file", new Blob([backgroundJpg]), `bench-${i}.jpg`);
    const response = await fetch(`${origin}/api/backgrounds/upload`, {
      method: "POST",
      headers: { "x-marinara-csrf": "1" },
      body: form,
    });
    backgroundUrls.push((await response.json()).url);
  }
  const get = async (url, type) => {
    const started = performance.now();
    const response = await fetch(`${origin}${url}`);
    const body = Buffer.from(await response.arrayBuffer());
    const took = performance.now() - started;
    if (!response.ok || !(response.headers.get("content-type") ?? "").startsWith(type)) {
      throw new Error(`${url}: ${response.status} ${response.headers.get("content-type")}`);
    }
    return { took, bytes: body.length };
  };
  const kinds = {
    "avatar preview (PNG 1024x1024, 2.9 MB, ?w=320)": (i) => get(`${avatarUrls[i]}?w=320`, "image/webp"),
    "background preview (JPEG 2560x1440, 2.3 MB, ?w=320)": (i) => get(`${backgroundUrls[i]}?w=320`, "image/webp"),
    "conversion (JPEG avatar 1200x1600 to a PNG card)": () =>
      get(`/api/characters/${jpegCharacter.id}/export-png`, "image/png"),
  };
  const rows = [];
  // The first request loads sharp.
  const first = await get(`${backgroundUrls[13]}?w=1024`, "image/webp");
  rows.push(
    `| ${label} | first request (loads sharp; background ?w=1024) | ${first.took.toFixed(0)} ms | | ${mib(peak)} MiB |`,
  );
  for (const [name, run] of Object.entries(kinds)) {
    peak = rss(serverPid);
    const times = [];
    for (let i = 0; i < 10; i++) times.push((await run(i)).took);
    times.sort((a, b) => a - b);
    const total = times.reduce((a, b) => a + b, 0);
    rows.push(
      `| ${label} | ${name}, 10 in a row | median ${times[5].toFixed(0)} ms | total ${total.toFixed(0)} ms | ${mib(peak)} MiB |`,
    );
  }
  for (const [name, run] of Object.entries(kinds)) {
    peak = rss(serverPid);
    const started = performance.now();
    await Promise.all([10, 11, 12, 13].map((i) => run(i)));
    rows.push(
      `| ${label} | ${name}, 4 at once | | all four ${(performance.now() - started).toFixed(0)} ms | ${mib(peak)} MiB |`,
    );
  }
  if (process.env.BENCH_OUT) {
    mkdirSync(process.env.BENCH_OUT, { recursive: true });
    for (const [name, url] of [
      ["avatar-320.webp", `${avatarUrls[0]}?w=320`],
      ["background-320.webp", `${backgroundUrls[0]}?w=320`],
      ["background-1024.webp", `${backgroundUrls[13]}?w=1024`],
      ["card.png", `/api/characters/${jpegCharacter.id}/export-png`],
    ]) {
      writeFileSync(
        join(process.env.BENCH_OUT, name),
        Buffer.from(await (await fetch(`${origin}${url}`)).arrayBuffer()),
      );
    }
  }
  await sleep(10_000);
  const idleAfter = rss(serverPid);
  sampling = false;
  console.log(`| ${label} | server idle after start | | | ${mib(idleStart)} MiB |`);
  for (const row of rows) console.log(row);
  console.log(`| ${label} | server idle 10 s after the image work | | | ${mib(idleAfter)} MiB |`);
  if (process.platform === "linux") {
    const hwm = /VmHWM:\s+(\d+)/u.exec(readFileSync(`/proc/${serverPid}/status`, "utf8"))?.[1];
    console.log(`| ${label} | server peak over the whole run (VmHWM) | | | ${mib(Number(hwm) * 1024)} MiB |`);
  }
  if (/GLib-GObject-CRITICAL/u.test(output))
    console.log(`(${label}: ${output.match(/GLib-GObject-CRITICAL/gu).length} GLib criticals in the app's output)`);
} catch (error) {
  await Promise.race([new Promise((done) => app.once("exit", done)), sleep(5_000)]);
  console.log(`${label} FAILED (server exit code ${app.exitCode}, signal ${app.signalCode}): ${error}`);
  console.log(
    output
      .split("\n")
      .filter((l) => !l.startsWith('{"level":30'))
      .slice(-10)
      .join("\n"),
  );
  process.exitCode = 1;
} finally {
  sampling = false;
  if (app.connected) app.send({ type: "marinara:stop" });
  else app.kill("SIGTERM");
  await Promise.race([new Promise((done) => app.once("exit", done)), sleep(20_000)]);
  if (app.exitCode === null) app.kill("SIGKILL");
  rmSync(scratch, { recursive: true, force: true, maxRetries: 5 });
}
