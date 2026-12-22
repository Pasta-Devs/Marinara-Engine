const { createRequire } = require("node:module");
const path = require("node:path");
const req = createRequire(path.join(process.argv[2], "x.js"));
const t0 = performance.now();
const sharp = req("sharp");
console.log(
  "loaded in",
  (performance.now() - t0).toFixed(0),
  "ms; vips",
  sharp.versions.vips,
  "wasm?",
  !!require.cache && Object.keys(require.cache).some((k) => k.includes("sharp-wasm32")),
  "concurrency",
  sharp.concurrency(),
  "electron",
  process.versions.electron ?? "-",
);
(async () => {
  const w = 2000,
    h = 2000;
  const raw = Buffer.alloc(w * h * 3);
  for (let i = 0; i < raw.length; i++) raw[i] = (i * 2654435761) >>> 24;
  const t1 = performance.now();
  const png = await sharp(raw, { raw: { width: w, height: h, channels: 3 } })
    .png()
    .toBuffer();
  const t2 = performance.now();
  const thumb = await sharp(png)
    .rotate()
    .resize({ width: 320, height: 320, fit: "inside" })
    .webp({ quality: 72 })
    .toBuffer();
  const t3 = performance.now();
  console.log(
    "png",
    png.length,
    (t2 - t1).toFixed(0),
    "ms; thumb",
    thumb.length,
    (t3 - t2).toFixed(0),
    "ms; rss",
    (process.memoryUsage().rss / 2 ** 20).toFixed(0),
    "MiB",
  );
})().catch((e) => {
  console.error("FAIL", e);
  process.exitCode = 1;
});
