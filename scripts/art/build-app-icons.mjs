#!/usr/bin/env node
// ──────────────────────────────────────────────
// The installed apps' icons: the white logo on the gradient square, in the form each system asks for; and the logo in the
// app's colours on nothing, for the phone apps' first screen (mobile/connect/).
//
//   pnpm art:app-icons   (node scripts/art/build-app-icons.mjs, after pnpm install)
//
// Made from the maintainer's artwork in scripts/art/app-icon/: background.png, the gradient square with its own
// rounded corners, and logo.png, the logo in black on a transparent picture. Change one and run this again. The files
// it writes are committed, so no build runs it. The web interface keeps its own icons (packages/client/public/).
// ──────────────────────────────────────────────
import { mkdirSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";

const root = join(import.meta.dirname, "../..");
const sharp = createRequire(join(root, "packages/server/package.json"))("sharp");

// The maintainer's square in pixels: its side, the radius of its corners, and where the logo sits in it, a little above
// the middle.
const ART = { side: 1157, radius: 72, logo: { width: 1112, left: 18, top: 96 } };

const { data, info } = await sharp(join(import.meta.dirname, "app-icon/background.png"))
  .ensureAlpha()
  .raw()
  .toBuffer({ resolveWithObject: true });
if (info.width !== ART.side || info.height !== ART.side)
  throw new Error(`background.png is not ${ART.side} px square.`);

/**
 * The gradient without corners of its own, and with `bleed` px more on each side. Its colour follows x + y, so a pixel
 * the artwork does not cover takes the artwork's colour at the same x + y on the diagonal from the top left, or past
 * the diagonal's ends the end's colour.
 */
function gradient(bleed = 0) {
  const side = ART.side + 2 * bleed;
  const at = (x, y) => (y * ART.side + x) * 4;
  const covered = (x, y) => x >= 0 && y >= 0 && x < ART.side && y < ART.side && data[at(x, y) + 3] === 255;
  let first = 0;
  while (first < ART.side && !covered(first, first)) first++;
  if (first === ART.side) throw new Error("background.png has no opaque pixel on its diagonal.");
  let last = ART.side - 1;
  while (!covered(last, last)) last--;
  const pixels = Buffer.alloc(side * side * 3);
  for (let i = 0; i < side * side; i++) {
    const [x, y] = [(i % side) - bleed, Math.floor(i / side) - bleed];
    const diagonal = Math.min(last, Math.max(first, Math.round((x + y) / 2)));
    const from = covered(x, y) ? at(x, y) : at(diagonal, diagonal);
    data.copy(pixels, i * 3, from, from + 3);
  }
  return sharp(pixels, { raw: { width: side, height: side, channels: 3 } })
    .png()
    .toBuffer();
}

/** The logo in white at `scale`, moved by `offset` px, for sharp's composite. */
async function logo(scale, offset = 0) {
  const input = await sharp(join(import.meta.dirname, "app-icon/logo.png"))
    .resize({ width: Math.round(ART.logo.width * scale) })
    .negate({ alpha: false })
    .png()
    .toBuffer();
  return {
    input,
    left: Math.round(ART.logo.left * scale + offset),
    top: Math.round(ART.logo.top * scale + offset),
  };
}

/** The gradient square with the logo, `side` px, its corners cut with `radius` px (0: a full square). */
async function square(side, radius) {
  const cut = `<svg width="${side}" height="${side}"><rect width="${side}" height="${side}" rx="${radius}"/></svg>`;
  return sharp(
    await sharp(await gradient())
      .resize(side)
      .png()
      .toBuffer(),
  )
    .composite([await logo(side / ART.side), { input: Buffer.from(cut), blend: "dest-in" }])
    .png()
    .toBuffer();
}

async function write(file, image, options = {}) {
  mkdirSync(dirname(join(root, file)), { recursive: true });
  await image.png({ compressionLevel: 9, ...options }).toFile(join(root, file));
  console.log(file);
}

// Windows and Linux: the rounded square fills the canvas.
await write("desktop/icons/icon.png", sharp(await square(1024, (ART.radius * 1024) / ART.side)));

// macOS: Apple's template, 824 px centred in 1024 with corners of 185.4 px. macOS 26 and later cut their own corners,
// which are slightly rounder.
const margin = { top: 100, right: 100, bottom: 100, left: 100, background: "#0000" };
await write("desktop/icons/mac.png", sharp(await square(824, 185.4)).extend(margin));

// The macOS menu bar: the logo alone, which main.mjs hands to macOS as a template image, black on nothing.
await write(
  "desktop/icons/menu-bar.png",
  sharp(join(import.meta.dirname, "app-icon/logo.png")).resize(256, 256, { fit: "contain", background: "#0000" }),
);

// iPhone and iPad: the gradient to every edge and no transparency. The system cuts the corners.
await write(
  "mobile/ios/App/App/Assets.xcassets/AppIcon.appiconset/AppIcon-1024.png",
  sharp(await square(1024, 0)).removeAlpha(),
);

// Android: the adaptive icon's layers, 108 dp square (res/mipmap-anydpi-v26/ic_launcher.xml). A launcher shows the
// middle 72 dp in a shape of its own, so the artwork's square fills that part and the gradient runs on around it. The
// logo is 60 dp wide: at that size it is whole inside the 66 dp circle that no shape cuts into.
const dp = 4;
const scale = 60 / ART.logo.width;
const layers = {
  background: await gradient(Math.round((ART.side * 18) / 72)),
  foreground: await sharp({ create: { width: 108 * dp, height: 108 * dp, channels: 4, background: "#0000" } })
    .composite([await logo(scale * dp, (54 - (ART.side / 2) * scale) * dp)])
    .png()
    .toBuffer(),
};
for (const [density, pixels] of Object.entries({ mdpi: 108, hdpi: 162, xhdpi: 216, xxhdpi: 324, xxxhdpi: 432 })) {
  for (const [layer, picture] of Object.entries(layers)) {
    const file = `mobile/android/app/src/main/res/mipmap-${density}/ic_launcher_${layer}.png`;
    await write(file, sharp(picture).resize(pixels));
  }
}

// The phone apps' first screen: the logo from cyan over orange to pink, Home's three accents (styles/globals.css,
// --marinara-app-accent-gradient), as wide as the screen shows it on a phone with three pixels to a point. A palette
// keeps it at a third of the size, and nobody sees the difference.
const screen = await sharp(join(import.meta.dirname, "app-icon/logo.png"))
  .resize({ width: 600 })
  .png()
  .toBuffer();
const { height } = await sharp(screen).metadata();
const colours = `<svg width="600" height="${height}"><linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
  <stop offset="0.2" stop-color="#36cdde"/><stop offset="0.55" stop-color="#f29744"/><stop offset="0.9" stop-color="#ec4b97"/>
  </linearGradient><rect width="600" height="${height}" fill="url(#g)"/></svg>`;
await write(
  "mobile/connect/logo.png",
  sharp(
    await sharp(Buffer.from(colours))
      .composite([{ input: screen, blend: "dest-in" }])
      .png()
      .toBuffer(),
  ),
  { palette: true, effort: 10 },
);
