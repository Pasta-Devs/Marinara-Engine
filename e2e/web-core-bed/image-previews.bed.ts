// The small copies of pictures (?w=) on the on-device core (#11270): the core's worker makes them with the web view's
// own decoder and canvas (packages/server/src/platform-web/image-preview.ts), in Chromium and in WebKit. Asked for
// through the bed's relay, as the interface asks:
// - a gallery picture, a transparent avatar, a photo its metadata turns and a game asset come back small at both
//   widths, upright and still transparent, with a type that is their bytes', and are kept: a second request decodes
//   nothing;
// - an animated PNG and WebP, a picture smaller than the preview and one no engine can decode come back as they are;
// - a gallery asked for at once is decoded one picture at a time.
// scripts/regressions/image/phone-image-preview.regression.ts checks the names and the header reading without a browser.
import { expect, test, type BrowserContext, type Page } from "@playwright/test";
import { previewPictures, sharp } from "../../scripts/regressions/fixtures/preview-pictures.ts";
import { startBed, type Bed } from "./bed.ts";

type Pictures = Awaited<ReturnType<typeof previewPictures>>;
type Decodes = { asked: number; open: number; mostOpen: number };

const WIDTHS = [320, 1024];
/** The types an engine may give a preview, by sharp's name for the bytes. */
const TYPES: Record<string, string> = { webp: "image/webp", jpeg: "image/jpeg", png: "image/png" };
const GALLERY = "/api/global-gallery/file/";

let bed: Bed;
let context: BrowserContext;
let core: Page;
let pictures: Pictures;

/** Puts a picture into the phone's data folder, as it would be from before the app started. */
function store(folder: string, name: string, bytes: Uint8Array) {
  const parts = folder.split("/");
  parts.forEach((_, index) => bed.files.folders.add(parts.slice(0, index + 1).join("/")));
  bed.files.files.set(`${folder}/${name}`, new Uint8Array(bytes));
}

async function get(path: string) {
  const response = await fetch(new URL(path, bed.interfaceUrl));
  const bytes = Buffer.from(await response.arrayBuffer());
  expect(response.status, `${path}: ${bytes.toString("utf8", 0, 200)}`).toBe(200);
  return { type: response.headers.get("content-type"), bytes };
}

/** What the core's worker asked the decoder since the last call. */
const decodes = () =>
  core.workers()[0]!.evaluate(() => {
    const holder = self as unknown as { bedDecodes: Decodes };
    const seen = holder.bedDecodes;
    holder.bedDecodes = { asked: 0, open: 0, mostOpen: 0 };
    return seen;
  });

/** Red, green, blue and alpha of the pixel at `x`, `y`, given as parts of the picture's sides. */
async function pixelAt(bytes: Buffer, x: number, y: number): Promise<number[]> {
  const { data, info } = await sharp(bytes).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const at = (Math.floor(y * info.height) * info.width + Math.floor(x * info.width)) * 4;
  return [...data.subarray(at, at + 4)];
}

test.beforeAll(async ({ browser }) => {
  pictures = await previewPictures();
  bed = await startBed();
  store("gallery/global", "photo.png", pictures.photo);
  store("gallery/global", "turned.jpg", pictures.turned);
  store("gallery/global", "animated.png", pictures.animatedPng);
  store("gallery/global", "animated.webp", pictures.animatedWebp);
  store("gallery/global", "small.png", pictures.small);
  store("gallery/global", "broken.png", pictures.broken);
  for (let index = 0; index < 8; index += 1) store("gallery/global", `many-${index}.png`, pictures.photo);
  store("avatars", "avatar.png", pictures.avatar);
  store("game-assets/backgrounds/bed", "photo.png", pictures.photo);
  context = await browser.newContext();
  core = await context.newPage();
  await core.goto(bed.coreUrl);
  await expect(core.locator("#state")).toHaveText(/^The Engine's core is ready /u);
  // Counts the decoder's calls in the core's worker, and how many of the bitmaps it gave are open.
  await core.workers()[0]!.evaluate(() => {
    const holder = self as unknown as { bedDecodes: Decodes };
    holder.bedDecodes = { asked: 0, open: 0, mostOpen: 0 };
    const decode = self.createImageBitmap.bind(self) as (
      blob: Blob,
      options: ImageBitmapOptions,
    ) => Promise<ImageBitmap>;
    self.createImageBitmap = (async (blob: Blob, options: ImageBitmapOptions) => {
      const seen = holder.bedDecodes;
      seen.asked += 1;
      seen.open += 1;
      seen.mostOpen = Math.max(seen.mostOpen, seen.open);
      try {
        const bitmap = await decode(blob, options);
        const close = bitmap.close.bind(bitmap);
        bitmap.close = () => {
          seen.open -= 1;
          close();
        };
        return bitmap;
      } catch (error) {
        seen.open -= 1;
        throw error;
      }
    }) as typeof self.createImageBitmap;
  });
});

test.afterAll(async () => {
  await context?.close();
  await bed?.close();
});

for (const { name, path, shown } of [
  { name: "a gallery picture", path: `${GALLERY}photo.png`, shown: [1600, 1200] },
  { name: "a transparent avatar", path: "/api/avatars/file/avatar.png", shown: [1200, 1200] },
  { name: "a photo its metadata turns", path: `${GALLERY}turned.jpg`, shown: [800, 1600] },
  { name: "a game asset", path: "/api/game-assets/file/backgrounds/bed/photo.png", shown: [1600, 1200] },
]) {
  test(`${name} comes back small, and is kept`, async () => {
    await decodes();
    for (const width of WIDTHS) {
      const made = await get(`${path}?w=${width}`);
      const { format, width: wide, height: high } = await sharp(made.bytes).metadata();
      expect(made.type).toBe(TYPES[format]);
      const scale = width / Math.max(...shown);
      expect([wide, high]).toEqual(shown.map((side) => Math.round(side * scale)));
      if (name === "a transparent avatar") {
        expect((await pixelAt(made.bytes, 0.02, 0.02))[3]).toBe(0);
        const [red, green, blue, alpha] = await pixelAt(made.bytes, 0.5, 0.5);
        expect(alpha).toBe(255);
        expect(Math.max(Math.abs(red! - 0x20), Math.abs(green! - 0xa0), Math.abs(blue! - 0x60))).toBeLessThan(12);
      } else {
        // Red on the photo's left; the turned one's red corner at its top right.
        const [red, , blue] = await pixelAt(made.bytes, shown[0]! > shown[1]! ? 0.05 : 0.9, 0.1);
        expect(red! - blue!).toBeGreaterThan(100);
      }
      expect(await decodes()).toEqual({ asked: 1, open: 0, mostOpen: 1 });
      const again = await get(`${path}?w=${width}`);
      expect(again.type).toBe(made.type);
      expect(again.bytes.equals(made.bytes)).toBe(true);
      expect((await decodes()).asked).toBe(0);
    }
  });
}

for (const { name, file, bytes, asked } of [
  { name: "an animated PNG", file: "animated.png", bytes: () => pictures.animatedPng, asked: 0 },
  { name: "an animated WebP", file: "animated.webp", bytes: () => pictures.animatedWebp, asked: 0 },
  { name: "a picture smaller than the preview", file: "small.png", bytes: () => pictures.small, asked: 0 },
  { name: "a picture that cannot be decoded", file: "broken.png", bytes: () => pictures.broken, asked: 1 },
]) {
  test(`${name} comes back as it is`, async () => {
    await decodes();
    for (const width of WIDTHS) {
      const sent = await get(`${GALLERY}${file}?w=${width}`);
      expect(sent.type).toBe(file.endsWith("webp") ? "image/webp" : "image/png");
      expect(sent.bytes.equals(bytes())).toBe(true);
      expect(await decodes()).toMatchObject({ asked, open: 0 });
    }
  });
}

test("a gallery asked for at once is decoded one picture at a time", async () => {
  await decodes();
  const names = Array.from({ length: 8 }, (_, index) => `many-${index}.png`);
  const sent = await Promise.all(names.map((name) => get(`${GALLERY}${name}?w=320`)));
  for (const { bytes } of sent) expect(bytes.byteLength).toBeLessThan(pictures.photo.byteLength / 4);
  expect(await decodes()).toEqual({ asked: 8, open: 0, mostOpen: 1 });
});
