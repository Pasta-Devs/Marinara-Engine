// @ts-check
// Loads the native code that the server's production dependencies ship, the way a packaged app runs it: on Electron's
// own Node, from the packaged folder. smoke.mjs --packaged runs it with the app's executable and ELECTRON_RUN_AS_NODE=1
// and passes the app's resources folder. Every Node add-on built for this system loads, the packages that use one
// work through their own entry points, and the Claude Agent SDK's command-line binary starts. Exits non-zero on any
// failure.
import { spawnSync } from "node:child_process";
import { readdirSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join, relative, sep } from "node:path";

const resources = process.argv[2] ?? "";
const modules = join(resources, "packages/server/node_modules");
const serverRequire = createRequire(join(resources, "packages/server/package.json"));
/** @type {string[]} */
const failures = [];

/** @param {string} name @param {() => unknown} check */
async function verify(name, check) {
  try {
    await check();
    process.stdout.write(`[native] ok   ${name}\n`);
  } catch (error) {
    failures.push(name);
    process.stdout.write(`[native] FAIL ${name}: ${error instanceof Error ? error.message : error}\n`);
  }
}

// An add-on is for another system when its path names another platform or processor, as the prebuilt packages do
// (bin/napi-v6/linux/x64, prebuilds/win32-arm64, @img/sharp-darwin-arm64).
const PLATFORMS = ["darwin", "linux", "win32", "freebsd", "android"];
const ARCHES = ["x64", "arm64", "ia32", "arm"];
const musl =
  process.platform === "linux" && !(/** @type {any} */ (process.report?.getReport())?.header?.glibcVersionRuntime);
/** @param {string} path */
const forThisSystem = (path) => {
  const words = path.toLowerCase().split(/[\\/._-]+/u);
  return (
    !words.some((word) => PLATFORMS.includes(word) && word !== process.platform) &&
    !words.some((word) => ARCHES.includes(word) && word !== process.arch) &&
    (musl || !words.includes("musl"))
  );
};
const addons = readdirSync(modules, { recursive: true, withFileTypes: true })
  .filter((entry) => entry.isFile() && entry.name.endsWith(".node"))
  .map((entry) => relative(modules, join(entry.parentPath, entry.name)))
  .filter(forThisSystem)
  .sort();
// onnxruntime-node ships no add-on for Intel Macs (1.30.0 has darwin/arm64 only). The server turns its local models
// off when the add-on is missing, as on Termux.
const onnxruntime = !(process.platform === "darwin" && process.arch === "x64");
if (!onnxruntime) process.stdout.write("[native] skip onnxruntime-node, which ships no add-on for Intel Macs\n");
for (const addon of addons) await verify(addon.split(sep).join("/"), () => serverRequire(join(modules, addon)));
for (const expected of ["@img/sharp-", ...(onnxruntime ? ["onnxruntime-node/"] : []), "@napi-rs/canvas-"]) {
  await verify(`an add-on from ${expected}`, () => {
    if (!addons.some((addon) => addon.split(sep).join("/").startsWith(expected))) throw new Error("none was found");
  });
}

await verify("sharp converts an image", async () => {
  const sharp = serverRequire("sharp");
  const image = { create: { width: 2, height: 2, channels: 3, background: "#c0392b" } };
  if (!(await sharp(image).png().toBuffer()).length) throw new Error("empty image");
});
if (onnxruntime) {
  await verify("onnxruntime-node lists its CPU backend", () => {
    const backends = serverRequire("onnxruntime-node").listSupportedBackends();
    if (!backends.some((/** @type {{ name: string }} */ backend) => backend.name === "cpu")) throw new Error("no cpu");
  });
}
await verify("@napi-rs/canvas draws", () => {
  const canvas = serverRequire("@napi-rs/canvas").createCanvas(2, 2);
  canvas.getContext("2d").fillRect(0, 0, 2, 2);
  if (!canvas.toBuffer("image/png").length) throw new Error("empty image");
});
await verify("the Claude Agent SDK's binary starts", () => {
  // As the server finds it (packages/server/src/platform/capability-native-dependencies.service.ts).
  const sdkEntry = serverRequire.resolve("@anthropic-ai/claude-agent-sdk");
  const optional = JSON.parse(readFileSync(join(dirname(sdkEntry), "package.json"), "utf8")).optionalDependencies;
  const sdkRequire = createRequire(sdkEntry);
  const installed = Object.keys(optional ?? {})
    .filter((name) => name.startsWith("@anthropic-ai/claude-agent-sdk-") && forThisSystem(name))
    .flatMap((name) => {
      try {
        return [dirname(sdkRequire.resolve(`${name}/package.json`))];
      } catch {
        return [];
      }
    });
  if (installed.length === 0) throw new Error("no binary package for this system");
  const binary = join(installed[0] ?? "", process.platform === "win32" ? "claude.exe" : "claude");
  const run = spawnSync(binary, ["--version"], { encoding: "utf8", timeout: 60_000 });
  if (run.status !== 0) throw new Error(`exit ${run.status}: ${run.error?.message ?? run.stderr}`);
  process.stdout.write(`[native]      ${run.stdout.trim()}\n`);
});

process.exitCode = failures.length ? 1 : 0;
