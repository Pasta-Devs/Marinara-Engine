// @ts-check
// Loads the native code that the server's production dependencies ship, the way a packaged app runs it: on Electron's
// own Node, from the packaged folder. smoke.mjs --packaged runs it with the app's executable and ELECTRON_RUN_AS_NODE=1
// and passes the app's resources folder. Every Node add-on built for this system loads, the packages that use one
// work through their own entry points, the local models' runtimes run as the server loads them (ONNX Runtime through
// transformers.js, eSpeak NG and kuromoji's dictionary), sharp makes previews of a photo and converts it with the
// build this system's package carries, which must be the only one in it, pdf-parse reads a PDF, QuickJS runs a script,
// Google's SDK and Professor Mari's agent runtime load. Exits non-zero on any failure.
import { readdirSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join, relative, sep } from "node:path";
import { pathToFileURL } from "node:url";
import { photo } from "./test-pictures.mjs";

const resources = process.argv[2] ?? "";
const modules = join(resources, "packages/server/node_modules");
const serverRequire = createRequire(join(resources, "packages/server/package.json"));
/**
 * Imports a file of a packaged dependency: the file its exports give the server's import().
 * @param {string} path
 */
const importDependency = (path) => import(pathToFileURL(join(modules, path)).href);
/** @type {string[]} */
const failures = [];

/**
 * A one-page PDF that shows `text` in Helvetica.
 * @param {string} text
 */
function onePagePdf(text) {
  const content = `BT /F1 24 Tf 10 15 Td (${text}) Tj ET`;
  const objects = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 200 50] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>",
    `<< /Length ${content.length} >>\nstream\n${content}\nendstream`,
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
  ];
  let pdf = "%PDF-1.4\n";
  const offsets = objects.map((body, index) => {
    const offset = pdf.length;
    pdf += `${index + 1} 0 obj\n${body}\nendobj\n`;
    return offset;
  });
  const xref = pdf.length;
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  pdf += offsets.map((offset) => `${String(offset).padStart(10, "0")} 00000 n \n`).join("");
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return new TextEncoder().encode(pdf);
}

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
// The Linux package leaves sharp's native build out, so sharp runs its WebAssembly build there (package.mjs).
const sharpNative = process.platform !== "linux";
for (const addon of addons) await verify(addon.split(sep).join("/"), () => serverRequire(join(modules, addon)));
for (const expected of [
  ...(sharpNative ? ["@img/sharp-"] : []),
  ...(onnxruntime ? ["onnxruntime-node/"] : []),
  "@napi-rs/canvas-",
]) {
  await verify(`an add-on from ${expected}`, () => {
    if (!addons.some((addon) => addon.split(sep).join("/").startsWith(expected))) throw new Error("none was found");
  });
}

// sharp needs one build: its native one, or its WebAssembly one where the native one stays out.
await verify("the package carries one build of sharp", () => {
  const builds = readdirSync(join(modules, "@img")).filter((name) => /^sharp-(?!libvips-)/u.test(name));
  if (builds.length !== 1) throw new Error(`it carries ${builds.join(", ") || "none"}`);
});

// The server's image work on a picture of ordinary size, as its routes do it: a 2560 × 1440 photo-like JPEG (about
// 2 MiB) read, turned and resized to its 320 px WebP preview four at once, as the server's preview slots allow, and
// converted to PNG, as a card export does. On Linux, sharp's native build crashed here on Electron's Node (#11346).
await verify(
  `sharp makes previews and converts a picture (${sharpNative ? "native" : "WebAssembly"} build)`,
  async () => {
    const sharp = serverRequire("sharp");
    const build = sharp.versions.emscripten ? "WebAssembly" : "native";
    if ((build === "native") !== sharpNative) throw new Error(`sharp loaded its ${build} build`);
    const jpeg = await photo(sharp, 2560, 1440, 3, 60).jpeg({ quality: 95 }).toBuffer();
    const previews = await Promise.all(
      [1, 2, 3, 4].map(() =>
        sharp(jpeg)
          .rotate()
          .resize({ width: 320, height: 320, fit: "inside", withoutEnlargement: true })
          .webp({ quality: 72 })
          .toBuffer({ resolveWithObject: true }),
      ),
    );
    for (const { info } of previews) {
      if (info.format !== "webp" || info.width !== 320 || info.height !== 180)
        throw new Error(`preview ${JSON.stringify(info)}`);
    }
    const { info } = await sharp(jpeg).png().toBuffer({ resolveWithObject: true });
    if (info.format !== "png" || info.width !== 2560 || info.height !== 1440)
      throw new Error(`PNG ${JSON.stringify(info)}`);
  },
);
if (onnxruntime) {
  await verify("onnxruntime-node lists its CPU backend", () => {
    const backends = serverRequire("onnxruntime-node").listSupportedBackends();
    if (!backends.some((/** @type {{ name: string }} */ backend) => backend.name === "cpu")) throw new Error("no cpu");
  });
  // The memory model, local Whisper, emotion detection and the Kokoro voice run their models through transformers.js;
  // the Supertonic voice opens onnxruntime-node's sessions itself. A matrix product is a small ONNX model that
  // transformers.js runs as an inference session.
  await verify("transformers.js runs a model on onnxruntime-node", async () => {
    const { Tensor, env, matmul } = await importDependency("@huggingface/transformers/dist/transformers.node.mjs");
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
// Knowledge sources read a PDF's text and draw its pages as the server does (packages/server/src/services/knowledge/
// file-pages.ts). The server hides a failure there behind "[PDF text extraction failed]", so it is checked here.
await verify("pdf-parse reads a PDF's text and draws its page", async () => {
  const { PDFParse } = await importDependency("pdf-parse/dist/pdf-parse/esm/index.js");
  const pdf = new PDFParse({ data: onePagePdf("Marinara") });
  try {
    const { text } = await pdf.getText();
    if (!text.includes("Marinara")) throw new Error(`wrong text ${JSON.stringify(text)}`);
    const shot = await pdf.getScreenshot({ partial: [1], desiredWidth: 64, imageBuffer: true, imageDataUrl: false });
    if (!shot.pages[0]?.data?.length) throw new Error("no page image");
  } finally {
    await pdf.destroy();
  }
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
// A custom tool's script runs in QuickJS (packages/server/src/platform/custom-tool-script.worker.ts), on the only one of
// its WebAssembly builds that the package carries.
await verify("QuickJS runs a script", async () => {
  const { getQuickJS } = await importDependency("quickjs-emscripten/dist/index.mjs");
  const answer = (await getQuickJS()).evalCode("6 * 7");
  if (answer !== 42) throw new Error(`wrong answer ${answer}`);
});
// Google's SDK by its name, so its exports choose the build, and the node-fetch family's Blob, which would load a
// polyfill the package leaves out if Node had no streams.
await verify("Google's SDK and fetch-blob load", async () => {
  if (typeof serverRequire("@google/genai").GoogleGenAI !== "function") throw new Error("no exports");
  await importDependency("fetch-blob/index.js");
});
// Professor Mari's agent runtime, imported as packages/server/src/services/professor-mari/pi-runtime.ts does.
await verify("Professor Mari's agent runtime loads", async () => {
  const { createAgentSession } = await importDependency("@earendil-works/pi-coding-agent/dist/index.js");
  const { getCurrentTools } = await importDependency("@earendil-works/pi-ai/dist/index.js");
  if (typeof createAgentSession !== "function" || typeof getCurrentTools !== "function") throw new Error("no exports");
});

process.exitCode = failures.length ? 1 : 0;
