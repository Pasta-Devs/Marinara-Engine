// Temporary (#11346). What loading sharp alone costs a process (transformers.js imports sharp when the local models
// load), then one small picture: node --expose-gc load.cjs <folder with node_modules>.
const { createRequire } = require("node:module");
const path = require("node:path");
const { setTimeout: sleep } = require("node:timers/promises");
const mib = () => (process.memoryUsage().rss / 2 ** 20).toFixed(0);
(async () => {
  global.gc();
  await sleep(500);
  const before = mib();
  const sharp = createRequire(path.join(process.argv[2], "x.js"))("sharp");
  await sleep(3000);
  global.gc();
  const loaded = mib();
  await sharp({ create: { width: 64, height: 64, channels: 3, background: "#c0392b" } })
    .png()
    .toBuffer();
  await sleep(1000);
  global.gc();
  const build = sharp.versions.emscripten ? "WebAssembly" : "native";
  console.log(
    `${build}: rss ${before} MiB before, ${loaded} MiB with sharp loaded, ${mib()} MiB after one small picture`,
  );
})();
