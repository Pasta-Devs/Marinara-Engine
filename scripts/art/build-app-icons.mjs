#!/usr/bin/env node
// ──────────────────────────────────────────────
// The installed apps' icons: the white logo on the gradient square, in the form each system asks for; and the logo in the
// app's colours on nothing, for the phone apps' first screen (mobile/connect/). And the icons a person can choose instead
// in Settings > Appearance > App icon.
//
//   pnpm art:app-icons   (node scripts/art/build-app-icons.mjs, after pnpm install)
//
// Made from the maintainer's artwork in scripts/art/app-icon/: background.png, the gradient square with its own
// rounded corners, and logo.png, the logo in black on a transparent picture. Change one and run this again. The files
// it writes are committed, so no build runs it. The web interface keeps its own icons (packages/client/public/).
//
// The icons to choose from are Gunterlie's, drawn in Apple's Icon Composer (mobile/ios/App/App/AppIcons/*.icon). Xcode
// builds the iPhone app's from those folders itself; this makes the other apps' and the settings' small pictures.
// ──────────────────────────────────────────────
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";

const root = join(import.meta.dirname, "../..");
const sharp = createRequire(join(root, "packages/server/package.json"))("sharp");

// The maintainer's square in pixels: its side, the radius of its corners, and where the logo sits in it, a little above
// the middle.
const ART = { side: 1157, radius: 72, logo: { width: 1112, left: 18, top: 96 } };

/** Apple's template for a macOS icon: a square of 824 px centred in 1024, with corners of 185.4 px. */
const MAC = { side: 824, radius: 185.4, margin: 100 };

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

/** What cuts the corners of a square of `side` px with `radius` px, for sharp's composite. */
const corners = (side, radius) => ({
  input: Buffer.from(
    `<svg width="${side}" height="${side}"><rect width="${side}" height="${side}" rx="${radius}"/></svg>`,
  ),
  blend: "dest-in",
});

/** The gradient square with the logo, `side` px, its corners cut with `radius` px (0: a full square). */
async function square(side, radius) {
  return sharp(
    await sharp(await gradient())
      .resize(side)
      .png()
      .toBuffer(),
  )
    .composite([await logo(side / ART.side), corners(side, radius)])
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

// macOS: Apple's template. macOS 26 and later cut their own corners, which are slightly rounder.
const around = (/** @type {number} */ margin) => ({
  top: margin,
  right: margin,
  bottom: margin,
  left: margin,
  background: "#0000",
});
await write("desktop/icons/mac.png", sharp(await square(MAC.side, MAC.radius)).extend(around(MAC.margin)));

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

// ── The icons to choose from ──

const DRAWN = "mobile/ios/App/App/AppIcons";
/** The parts of each drawing: its lines, and what they enclose, which Icon Composer shows at 18 % (icon.json). */
const PARTS = ["noodles", "bow", "plate"].flatMap((part) => [
  { name: `${part}_fill`, file: `${part}-fill.svg`, opacity: 0.18 },
  { name: `${part}_lines`, file: `${part}-lines.svg`, opacity: 1 },
]);

/** One layer of a drawing: a gradient over a path, or over the whole square (the background). */
function layer(icon, file) {
  const svg = readFileSync(join(root, DRAWN, `${icon}.icon/Assets/${file}`), "utf8");
  const [, ...ends] = /<linearGradient[^>]* x1="([\d.]+)" y1="([\d.]+)" x2="([\d.]+)" y2="([\d.]+)"/.exec(svg) ?? [];
  const stops = [...svg.matchAll(/<stop offset="([\d.]+)" stop-color="(#[\dA-F]{6})"/g)].map(([, at, colour]) => ({
    at,
    colour,
  }));
  if (ends.length !== 4 || stops.length < 2)
    throw new Error(`${icon}: ${file} is not a gradient in the form expected.`);
  return { ends, stops, path: / d="([^"]+)"/.exec(svg)?.[1] };
}

/** The drawing in its colours for a light screen, `side` px, to every edge. */
async function drawing(icon, side) {
  const layers = [{ file: "background.svg", opacity: 1 }, ...PARTS].map(({ file, opacity }, i) => {
    const { ends, stops, path } = layer(icon, file);
    const [x1, y1, x2, y2] = ends;
    return `<linearGradient id="g${i}" gradientUnits="userSpaceOnUse" x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}">${stops
      .map(({ at, colour }) => `<stop offset="${at}" stop-color="${colour}"/>`)
      .join("")}</linearGradient><path fill="url(#g${i})" fill-opacity="${opacity}" fill-rule="evenodd" d="${
      path ?? "M0,0H1024V1024H0Z"
    }"/>`;
  });
  return sharp(Buffer.from(`<svg width="${side}" height="${side}" viewBox="0 0 1024 1024">${layers.join("")}</svg>`))
    .png()
    .toBuffer();
}

const icons = readdirSync(join(root, DRAWN))
  .filter((folder) => folder.endsWith(".icon"))
  .map((folder) => folder.slice(0, -".icon".length));

for (const icon of icons) {
  // Windows and Linux take 256 px at most, and the Dock twice its largest icon, 128 points.
  const flat = sharp(await drawing(icon, 256)).composite([corners(256, (ART.radius * 256) / ART.side)]);
  await write(`desktop/icons/choices/${icon}.png`, flat);
  const [side, margin] = [MAC.side / 2, MAC.margin / 2];
  const mac = await sharp(await drawing(icon, side))
    .composite([corners(side, MAC.radius / 2)])
    .png()
    .toBuffer();
  await write(`desktop/icons/choices-mac/${icon}.png`, sharp(mac).extend(around(margin)));
}

// The settings' grid, which cuts the corners itself.
for (const [name, picture] of [
  ["Default", await square(128, 0)],
  ...(await Promise.all(icons.map(async (icon) => [icon, await drawing(icon, 128)]))),
]) {
  const file = `packages/client/src/assets/app-icons/${name}.webp`;
  mkdirSync(dirname(join(root, file)), { recursive: true });
  await sharp(picture).webp({ quality: 90 }).toFile(join(root, file));
  console.log(file);
}

// Android: one adaptive icon each, drawn from the same paths. As above, the middle 72 dp hold the drawing's square, so it
// is whole in every launcher's shape, and the background's gradient runs on around it. The paths are the same in every
// icon, so they are resources of their own; a launcher's one colour takes the foreground's opacity (themed icons).
const res = "mobile/android/app/src/main/res";
const made = "<!-- scripts/art/build-app-icons.mjs writes this file. -->";
const paths = PARTS.map(({ name, file }) => {
  const all = new Set(icons.map((icon) => layer(icon, file).path));
  if (all.size !== 1) throw new Error(`${file} is not the same path in every icon.`);
  return `    <string name="app_icon_${name}" translatable="false">${[...all][0]}</string>`;
});
writeXml(`${res}/values/app_icon_paths.xml`, `<resources>\n${paths.join("\n")}\n</resources>`);
for (const icon of icons) {
  const vector = (parts) => `        <vector
            android:width="108dp"
            android:height="108dp"
            android:viewportWidth="1536"
            android:viewportHeight="1536">
            <group
                android:translateX="256"
                android:translateY="256">
${parts.join("\n")}
            </group>
        </vector>`;
  const part = ({ file, opacity, data }) => {
    const { ends, stops } = layer(icon, file);
    return `                <path
                    android:fillAlpha="${opacity}"
                    android:fillType="evenOdd"
                    android:pathData="${data}">
                    <aapt:attr name="android:fillColor">
                        <gradient
                            android:startX="${ends[0]}"
                            android:startY="${ends[1]}"
                            android:endX="${ends[2]}"
                            android:endY="${ends[3]}"
                            android:type="linear">
${stops.map(({ at, colour }) => `                            <item android:offset="${at}" android:color="${colour}" />`).join("\n")}
                        </gradient>
                    </aapt:attr>
                </path>`;
  };
  const front = vector(PARTS.map(({ name, ...of }) => part({ ...of, data: `@string/app_icon_${name}` })));
  const back = vector([part({ file: "background.svg", opacity: 1, data: "M-256,-256H1280V1280H-256Z" })]);
  writeXml(
    `${res}/mipmap-anydpi-v26/ic_launcher_${icon.toLowerCase()}.xml`,
    `<adaptive-icon xmlns:android="http://schemas.android.com/apk/res/android"
    xmlns:aapt="http://schemas.android.com/aapt">
    <background>
${back}
    </background>
    <foreground>
${front}
    </foreground>
    <monochrome>
${front}
    </monochrome>
</adaptive-icon>`,
  );
}

function writeXml(file, xml) {
  writeFileSync(join(root, file), `<?xml version="1.0" encoding="utf-8"?>\n${made}\n${xml}\n`);
  console.log(file);
}
