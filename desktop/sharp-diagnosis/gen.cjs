// Photo-like test pictures: smooth colour fields with fine noise, so they compress like photographs.
const { createRequire } = require("node:module");
const path = require("node:path");
const fs = require("node:fs");
const sharp = createRequire(path.join(process.argv[2], "x.js"))("sharp");
const out = process.argv[3];
fs.mkdirSync(out, { recursive: true });
function picture(width, height, seed, amp = 30) {
  const raw = Buffer.alloc(width * height * 3);
  let state = seed >>> 0;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      state = (state * 1664525 + 1013904223) >>> 0;
      const noise = (state >>> 24) / 255 - 0.5;
      const i = (y * width + x) * 3;
      raw[i] = 128 + 100 * Math.sin(x / 97 + seed) + amp * noise;
      raw[i + 1] = 128 + 100 * Math.cos(y / 61 + x / 211) + amp * noise;
      raw[i + 2] = 128 + 100 * Math.sin((x + y) / 151) + amp * noise;
    }
  }
  return sharp(raw, { raw: { width, height, channels: 3 } });
}
(async () => {
  const files = {
    "avatar.png": await picture(1024, 1024, 1).png().toBuffer(),
    "avatar.jpg": await picture(1200, 1600, 2, 80).jpeg({ quality: 95 }).toBuffer(),
    "background.jpg": await picture(2560, 1440, 3, 60).jpeg({ quality: 95 }).toBuffer(),
    "background.webp": await picture(2560, 1440, 4, 60).webp({ quality: 92 }).toBuffer(),
    "background.png": await picture(1920, 1080, 5).png().toBuffer(),
    "background.gif": await picture(1280, 720, 6).gif().toBuffer(),
  };
  for (const [name, bytes] of Object.entries(files)) {
    fs.writeFileSync(path.join(out, name), bytes);
    console.log(name, (bytes.length / 2 ** 20).toFixed(2), "MiB");
  }
})();
