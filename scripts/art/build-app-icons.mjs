#!/usr/bin/env node
// ──────────────────────────────────────────────
// The installed apps' icons, in the form each system asks for, and the logo in the app's colours on nothing, for the
// phone apps' first screen (mobile/connect/).
//
//   pnpm art:app-icons   (node scripts/art/build-app-icons.mjs, after pnpm install)
//
// The icons are Gunterlie's, drawn in Apple's Icon Composer (mobile/ios/App/App/AppIcons/*.icon). The apps start with
// Default, and a person can choose another in Settings > Appearance > App icon. Xcode builds the iPhone app's from those
// folders itself; this makes the other apps' and the settings' small pictures. The menu bar and the first screen have the
// maintainer's logo from scripts/art/app-icon/logo.png, black on a transparent picture. Change one and run this again.
// The files it writes are committed, so no build runs it. The web interface keeps its own icons
// (packages/client/public/).
// ──────────────────────────────────────────────
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";

const root = join(import.meta.dirname, "../..");
const sharp = createRequire(join(root, "packages/server/package.json"))("sharp");

const DRAWN = "mobile/ios/App/App/AppIcons";
/** The icon that every app starts with. */
const FIRST = "MariDefault";

/** The corners of the square on Windows and Linux, as a part of its side. */
const ROUND = 1 / 16;
/** Apple's template for a macOS icon: a square of 824 px centred in 1024, with corners of 185.4 px. */
const MAC = { side: 824, radius: 185.4, margin: 100 };

/** What cuts the corners of a square of `side` px with `radius` px, for sharp's composite. */
const corners = (side, radius) => ({
  input: Buffer.from(
    `<svg width="${side}" height="${side}"><rect width="${side}" height="${side}" rx="${radius}"/></svg>`,
  ),
  blend: "dest-in",
});

async function write(file, image, options = {}) {
  mkdirSync(dirname(join(root, file)), { recursive: true });
  await image.png({ compressionLevel: 9, ...options }).toFile(join(root, file));
  console.log(file);
}

/** The parts of each drawing: its lines, and what they enclose, which Icon Composer shows at 18 % (icon.json). */
const PARTS = ["noodles", "bow", "plate"].flatMap((part) => [
  { name: `${part}_fill`, file: `${part}-fill.svg`, opacity: 0.18 },
  { name: `${part}_lines`, file: `${part}-lines.svg`, opacity: 1 },
]);

/** One layer of a drawing: a gradient or one colour over a path, or over the whole square (the background). */
function layer(icon, file) {
  const svg = readFileSync(join(root, DRAWN, `${icon}.icon/Assets/${file}`), "utf8");
  const [, ...ends] = /<linearGradient[^>]* x1="([\d.]+)" y1="([\d.]+)" x2="([\d.]+)" y2="([\d.]+)"/.exec(svg) ?? [];
  const stops = [...svg.matchAll(/<stop offset="([\d.]+)" stop-color="(#[\dA-F]{6})"/g)].map(([, at, colour]) => ({
    at,
    colour,
  }));
  const path = / d="([^"]+)"/.exec(svg)?.[1];
  const colour = /<path fill="(#[\da-f]{3})"/.exec(svg)?.[1];
  if (colour) return { ends: [0, 0, 1024, 1024], stops: [0, 1].map((at) => ({ at, colour })), path };
  if (ends.length !== 4 || stops.length < 2)
    throw new Error(`${icon}: ${file} is not a gradient in the form expected.`);
  return { ends, stops, path };
}

/** The drawing in its colours for a light screen, `side` px, its corners cut with `radius` px (0: a full square). */
async function drawing(icon, side, radius = 0) {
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
    .composite([corners(side, radius)])
    .png()
    .toBuffer();
}

const icons = readdirSync(join(root, DRAWN))
  .filter((folder) => folder.endsWith(".icon"))
  .map((folder) => folder.slice(0, -".icon".length));

// The desktop app: the square fills the canvas on Windows and Linux, and has Apple's margin on macOS. macOS 26 and later
// cut their own corners, which are slightly rounder. The first icon is the program's own, at 1024 px. While the app runs,
// Windows and Linux take 256 px at most, and the Dock twice its largest icon, 128 points.
for (const icon of icons) {
  const first = icon === FIRST;
  const side = first ? 1024 : 256;
  await write(
    `desktop/icons/${first ? "icon" : `choices/${icon}`}.png`,
    sharp(await drawing(icon, side, side * ROUND)),
  );
  const part = first ? 1 : 0.5;
  const margin = MAC.margin * part;
  await write(
    `desktop/icons/${first ? "mac" : `choices-mac/${icon}`}.png`,
    sharp(await drawing(icon, MAC.side * part, MAC.radius * part)).extend({
      top: margin,
      right: margin,
      bottom: margin,
      left: margin,
      background: "#0000",
    }),
  );
}

// The settings' grid, which cuts the corners itself.
for (const icon of icons) {
  const file = `packages/client/src/assets/app-icons/${icon === FIRST ? "Default" : icon}.webp`;
  mkdirSync(dirname(join(root, file)), { recursive: true });
  await sharp(await drawing(icon, 128))
    .webp({ quality: 90 })
    .toFile(join(root, file));
  console.log(file);
}

// Android: an adaptive icon each, 108 dp square. A launcher shows the middle 72 dp in a shape of its own, so the drawing's
// square fills that part and the background's gradient runs on around it. The paths are the same in every icon, so they
// are resources of their own; a launcher's one colour takes the foreground's opacity (themed icons).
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
    `${res}/mipmap-anydpi-v26/ic_launcher${icon === FIRST ? "" : `_${icon.toLowerCase()}`}.xml`,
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

// Android draws a notification's icon in one colour from its shape alone: the lines, with little room around them.
const lines = PARTS.filter(({ opacity }) => opacity === 1);
const shape = `<svg width="1024" height="1024">${lines.map(({ file }) => `<path fill-rule="evenodd" d="${layer(FIRST, file).path}"/>`).join("")}</svg>`;
const { info } = await sharp(Buffer.from(shape)).trim().toBuffer({ resolveWithObject: true });
const side = Math.round(Math.max(info.width, info.height) * 1.1);
writeXml(
  `${res}/drawable/ic_notification.xml`,
  `<vector xmlns:android="http://schemas.android.com/apk/res/android"
    android:width="24dp"
    android:height="24dp"
    android:viewportWidth="${side}"
    android:viewportHeight="${side}">
    <group
        android:translateX="${Math.round(info.trimOffsetLeft + (side - info.width) / 2)}"
        android:translateY="${Math.round(info.trimOffsetTop + (side - info.height) / 2)}">
${lines
  .map(
    ({ name }) => `        <path
            android:fillColor="#fff"
            android:fillType="evenOdd"
            android:pathData="@string/app_icon_${name}" />`,
  )
  .join("\n")}
    </group>
</vector>`,
);

function writeXml(file, xml) {
  writeFileSync(join(root, file), `<?xml version="1.0" encoding="utf-8"?>\n${made}\n${xml}\n`);
  console.log(file);
}

// The macOS menu bar: the logo alone, which main.mjs hands to macOS as a template image, black on nothing.
await write(
  "desktop/icons/menu-bar.png",
  sharp(join(import.meta.dirname, "app-icon/logo.png")).resize(256, 256, { fit: "contain", background: "#0000" }),
);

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
