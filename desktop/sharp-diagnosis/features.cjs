// node features.cjs <tree> <out>: the Engine's sharp operations on one build; writes outputs for comparison.
const { createRequire } = require("node:module");
const path = require("node:path");
const fs = require("node:fs");
const sharp = createRequire(path.join(process.argv[2], "x.js"))("sharp");
const out = process.argv[3];
fs.mkdirSync(out, { recursive: true });
const build = sharp.versions.emscripten ? "wasm" : "native";
function photo(width, height, seed, noise) {
  const raw = Buffer.alloc(width * height * 3);
  let state = seed;
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) {
      state = (state * 1664525 + 1013904223) >>> 0;
      const grain = noise * ((state >>> 24) / 255 - 0.5);
      const at = (y * width + x) * 3;
      raw[at] = 128 + 100 * Math.sin(x / 97 + seed) + grain;
      raw[at + 1] = 128 + 100 * Math.cos(y / 61 + x / 211) + grain;
      raw[at + 2] = 128 + 100 * Math.sin((x + y) / 151) + grain;
    }
  return sharp(raw, { raw: { width, height, channels: 3 } });
}
const results = [];
const check = async (name, fn) => {
  try {
    results.push(`${build} ok   ${name}: ${await fn()}`);
  } catch (e) {
    results.push(`${build} FAIL ${name}: ${String(e.message).split("\n")[0]}`);
  }
};
(async () => {
  // Fixed inputs, made by the native build once and shared, so both builds read the same bytes.
  const inputs = path.join(out, "..", "inputs");
  if (!fs.existsSync(inputs)) {
    fs.mkdirSync(inputs);
    fs.writeFileSync(path.join(inputs, "a.jpg"), await photo(2560, 1440, 3, 60).jpeg({ quality: 95 }).toBuffer());
    fs.writeFileSync(path.join(inputs, "a.png"), await photo(1024, 1024, 1, 30).png().toBuffer());
    fs.writeFileSync(path.join(inputs, "a.webp"), await photo(1600, 900, 5, 60).webp({ quality: 92 }).toBuffer());
    fs.writeFileSync(path.join(inputs, "a.avif"), await photo(1280, 720, 6, 30).avif({ quality: 60 }).toBuffer());
    fs.writeFileSync(path.join(inputs, "a.gif"), await photo(640, 360, 7, 30).gif().toBuffer());
    fs.writeFileSync(path.join(inputs, "a.tif"), await photo(640, 360, 8, 30).tiff().toBuffer());
  }
  const read = (n) => fs.readFileSync(path.join(inputs, n));
  for (const n of ["a.jpg", "a.png", "a.webp", "a.avif", "a.gif", "a.tif"]) {
    await check(`thumbnail of ${n} (rotate, resize 320 inside, webp q72)`, async () => {
      const { data, info } = await sharp(read(n))
        .rotate()
        .resize({ width: 320, height: 320, fit: "inside", withoutEnlargement: true })
        .webp({ quality: 72 })
        .toBuffer({ resolveWithObject: true });
      fs.writeFileSync(path.join(out, `thumb-${n}.webp`), data);
      return `${info.format} ${info.width}x${info.height} ${data.length} B`;
    });
  }
  await check("JPEG to PNG (card export)", async () => {
    const { data, info } = await sharp(read("a.jpg")).png().toBuffer({ resolveWithObject: true });
    fs.writeFileSync(path.join(out, "card.png"), data);
    return `${info.format} ${info.width}x${info.height} ${data.length} B`;
  });
  await check("metadata of each", async () =>
    (
      await Promise.all(
        ["a.jpg", "a.png", "a.webp", "a.avif", "a.gif", "a.tif"].map(async (n) => {
          const m = await sharp(read(n)).metadata();
          return `${m.format}:${m.width}x${m.height}`;
        }),
      )
    ).join(" "),
  );
  await check("AVIF output", async () => `${(await sharp(read("a.png")).avif({ quality: 50 }).toBuffer()).length} B`);
  await check("JPEG output", async () => `${(await sharp(read("a.png")).jpeg({ quality: 85 }).toBuffer()).length} B`);
  await check("GIF output", async () => `${(await sharp(read("a.png")).resize(256).gif().toBuffer()).length} B`);
  await check("animated GIF in, pages", async () => {
    const frames = await Promise.all([1, 2, 3].map((s) => photo(64, 64, s, 10).png().toBuffer()));
    const anim = await sharp(frames, { join: { animated: true } })
      .gif()
      .toBuffer();
    const m = await sharp(anim).metadata();
    const webp = await sharp(anim, { animated: true }).webp().toBuffer();
    return `gif pages ${m.pages}, animated webp ${(await sharp(webp).metadata()).pages} pages`;
  });
  await check("SVG shapes to PNG (Atlas Cloud test frame)", async () => {
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="128" height="72"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#f4c38a"/><stop offset="1" stop-color="#8a2f1f"/></linearGradient></defs><rect width="100%" height="100%" fill="url(#g)"/></svg>`;
    const st = await sharp(Buffer.from(svg))
      .png()
      .toBuffer()
      .then((b) => sharp(b).stats());
    return `mean R ${st.channels[0].mean.toFixed(1)}`;
  });
  await check("SVG <text> drawn (mesh-rig grid labels)", async () => {
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="200" height="40"><rect width="100%" height="100%" fill="#fff"/><text x="4" y="30" font-family="sans-serif" font-size="28" fill="#000">100 200</text></svg>`;
    const png = await sharp(Buffer.from(svg)).png().toBuffer();
    fs.writeFileSync(path.join(out, "svg-text.png"), png);
    const st = await sharp(png).greyscale().stats();
    return `dark pixels? min ${st.channels[0].min}, mean ${st.channels[0].mean.toFixed(1)} (255 means no text)`;
  });
  await check(
    "text input (sharp({ text }))",
    async () =>
      `${
        (
          await sharp({ text: { text: "Hi" } })
            .png()
            .toBuffer()
        ).length
      } B`,
  );
  await check("composite + flatten + extend + extract + raw + stats + median + blur + ensureAlpha", async () => {
    const base = sharp(read("a.png")).resize(256, 256);
    const over = await sharp(read("a.webp")).resize(64, 64).ensureAlpha().png().toBuffer();
    const img = await base
      .flatten({ background: "#919191" })
      .extend({ top: 4, bottom: 4, left: 4, right: 4, background: "#000" })
      .composite([{ input: over, top: 10, left: 10 }])
      .png()
      .toBuffer();
    const cut = await sharp(img)
      .extract({ left: 0, top: 0, width: 100, height: 100 })
      .median(3)
      .blur(1)
      .raw()
      .toBuffer({ resolveWithObject: true });
    const st = await sharp(img).stats();
    return `${cut.info.width}x${cut.info.height}x${cut.info.channels}, entropy ${st.entropy.toFixed(2)}`;
  });
  await check("keepMetadata, toColourspace, extractChannel, removeAlpha, clone", async () => {
    const a = sharp(read("a.png")).resize(128).ensureAlpha();
    const b = await a.clone().extractChannel(3).toBuffer();
    const c = await a.clone().removeAlpha().toColourspace("b-w").keepMetadata().png().toBuffer();
    return `${b.length} ${c.length}`;
  });
  await check("limitInputPixels refuses a big picture", async () => {
    try {
      await sharp(read("a.jpg"), { limitInputPixels: 1000 }).png().toBuffer();
      return "NOT refused";
    } catch (e) {
      return `refused (${e.message.slice(0, 50)})`;
    }
  });
  await check("a broken file gives an error, not a crash", async () => {
    try {
      await sharp(Buffer.from("not an image")).metadata();
      return "NO error";
    } catch (e) {
      return `error: ${e.message.slice(0, 60)}`;
    }
  });
  console.log(results.join("\n"));
  console.log(
    `${build} concurrency ${sharp.concurrency()}, simd ${sharp.simd()}, rss ${(process.memoryUsage().rss / 2 ** 20).toFixed(0)} MiB`,
  );
})();
