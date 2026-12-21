// @ts-check
// Loads the native code that the server's production dependencies ship, the way a packaged app runs it: on Electron's
// own Node, from the packaged folder. smoke.mjs --packaged runs it with the app's executable and ELECTRON_RUN_AS_NODE=1
// and passes the app's resources folder. Every Node add-on built for this system loads, the packages that use one
// work through their own entry points, and the local models' runtimes run as the server loads them: ONNX Runtime
// through transformers.js, eSpeak NG and kuromoji's dictionary. Exits non-zero on any failure.
import { readdirSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join, relative, sep } from "node:path";
import { pathToFileURL } from "node:url";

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
  // The memory model, local Whisper, emotion detection and the Kokoro voice run their models through transformers.js,
  // which the server imports (its exports' node.import file); the Supertonic voice opens onnxruntime-node's sessions
  // itself. A matrix product is a small ONNX model that transformers.js runs as an inference session.
  await verify("transformers.js runs a model on onnxruntime-node", async () => {
    const entry = join(dirname(serverRequire.resolve("@huggingface/transformers")), "transformers.node.mjs");
    const { Tensor, env, matmul } = await import(pathToFileURL(entry).href);
    if (!env.backends.onnx.versions?.node) throw new Error("it does not use onnxruntime-node");
    const square = new Tensor("float32", new Float32Array([1, 2, 3, 4]), [2, 2]);
    const product = Array.from((await matmul(square, square)).data).join();
    if (product !== "7,10,15,22") throw new Error(`wrong product ${product}`);
  });
}
await verify("@napi-rs/canvas draws", () => {
  const canvas = serverRequire("@napi-rs/canvas").createCanvas(2, 2);
  canvas.getContext("2d").fillRect(0, 0, 2, 2);
  if (!canvas.toBuffer("image/png").length) throw new Error("empty image");
});
// The built-in Kokoro voice reads text through eSpeak NG, and Japanese through kuromoji and its dictionary
// (packages/server/src/platform/local-models/builtin-tts.worker.ts).
await verify("eSpeak NG reads English", async () => {
  const createEspeak = (await import(pathToFileURL(serverRequire.resolve("@echogarden/espeak-ng-emscripten")).href))
    .default;
  const espeak = new (await createEspeak()).eSpeakNGWorker();
  espeak.set_voice("en-us");
  if (!espeak.synthesize_ipa("hello", () => true).ipa.trim()) throw new Error("no phonemes");
});
await verify("kuromoji reads Japanese with its dictionary", async () => {
  const dicPath = join(dirname(serverRequire.resolve("kuromoji/package.json")), "dict");
  /** @type {{ tokenize(text: string): unknown[] }} */
  const tokenizer = await new Promise((done, fail) =>
    serverRequire("kuromoji")
      .builder({ dicPath })
      .build((/** @type {Error | null} */ error, /** @type {any} */ built) => (error ? fail(error) : done(built))),
  );
  if (tokenizer.tokenize("日本語").length === 0) throw new Error("no words");
});

process.exitCode = failures.length ? 1 : 0;
