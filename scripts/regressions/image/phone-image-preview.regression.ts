// The small copies of pictures (?w=) in the phone build (#11270), where there is no sharp and the web view makes them:
// services/image/image-thumbnail.ts bundled as the phone build bundles it, with platform-web/image-preview.ts as the
// maker, over an in-memory store for the phone's files. The web view's decoder and canvas are stood in for by sharp,
// once as an engine that encodes WebP and once as one that answers PNG when asked for it, as WebKit does. Checked:
// - the size, type, name, transparency and orientation of a preview in both engines, that none is decoded at its full
//   size and that none is made twice;
// - which pictures keep their original, that no animated one is decoded, and that a failure is logged once;
// - that one picture at a time is decoded, however many are asked for.
// e2e/web-core-bed/image-previews.bed.ts checks the same in Chromium and WebKit themselves, and
// scripts/regressions/gallery-previews.regression.ts what a computer makes.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { fileURLToPath } from "node:url";
import { bundleWithSwitch } from "../../web-core-switch.mjs";
import { MemoryBackend } from "../fixtures/device-files-backend.ts";
import { runNamedCases } from "../fixtures/named-cases.ts";
import { loadPhoneBundle } from "../fixtures/phone-bundle.ts";
import { pngChunk, previewPictures, sharp } from "../fixtures/preview-pictures.ts";

type Phone = Pick<typeof import("../../../packages/server/src/platform-web/device-files.ts"), "openDeviceFiles"> &
  Pick<typeof import("../../../packages/server/src/platform-web/host-settings.ts"), "provideHostSettings"> & {
    loadPreviews(): Promise<
      Pick<typeof import("../../../packages/server/src/services/image/image-thumbnail.ts"), "resolveThumbPath"> &
        Pick<typeof import("../../../packages/server/src/utils/media-file-security.ts"), "validateImageAssetFile"> &
        Pick<typeof import("../../../packages/server/src/platform/media-store.ts"), "openMediaStore"> &
        Pick<typeof import("../../../packages/server/src/lib/logger.ts"), "logger">
    >;
  };

const root = fileURLToPath(new URL("../../../", import.meta.url));
const PHONE_DATA = "/data";
const source = (path: string) => JSON.stringify(`./packages/server/src/${path}`);
// regression-layout: source-path the phone bundle's entry names the modules it bundles; no source is read as text.
const { result, found } = await bundleWithSwitch(
  {
    stdin: {
      contents: `
        export { openDeviceFiles } from ${source("platform-web/device-files.ts")};
        export { provideHostSettings } from ${source("platform-web/host-settings.ts")};
        export const loadPreviews = async () => ({
          ...(await import(${source("services/image/image-thumbnail.ts")})),
          ...(await import(${source("utils/media-file-security.ts")})),
          ...(await import(${source("platform/media-store.ts")})),
          ...(await import(${source("lib/logger.ts")})),
        });`,
      resolveDir: root,
      sourcefile: "phone.ts",
      loader: "ts",
    },
    bundle: true,
    write: false,
    format: "esm",
    platform: "browser",
    logLevel: "silent",
  },
  { root, mode: "build" },
);
assert.deepEqual(found.missing, []);

// ── The web view ──

type Pixels = { width: number; height: number; data: Uint8ClampedArray };
/** What the web view was asked since the last reset: the bitmaps' sizes, the most open at once, and the types. */
const asked = { bitmaps: [] as string[], open: 0, mostOpen: 0, types: [] as string[] };
const resetAsked = () => Object.assign(asked, { bitmaps: [], open: 0, mostOpen: 0, types: [] });

/** The picture functions of an engine that encodes `types`, and answers PNG when asked for another. */
function standInForWebView(types: string[]) {
  const createImageBitmap = async (blob: Blob, options: { resizeWidth?: number; resizeHeight?: number } = {}) => {
    asked.bitmaps.push(`${options.resizeWidth ?? "?"} by ${options.resizeHeight ?? "?"}`);
    asked.open += 1;
    asked.mostOpen = Math.max(asked.mostOpen, asked.open);
    const bytes = Buffer.from(await blob.arrayBuffer());
    try {
      const { data, info } = await sharp(bytes)
        .rotate()
        .resize({ width: options.resizeWidth, height: options.resizeHeight })
        .ensureAlpha()
        .raw()
        .toBuffer({ resolveWithObject: true });
      return { width: info.width, height: info.height, data, close: () => void (asked.open -= 1) };
    } catch {
      asked.open -= 1;
      throw new DOMException("The source image could not be decoded.", "InvalidStateError");
    }
  };
  class OffscreenCanvas {
    private pixels: Pixels = { width: 0, height: 0, data: new Uint8ClampedArray() };
    constructor(
      public width: number,
      public height: number,
    ) {}
    getContext() {
      return {
        imageSmoothingQuality: "low",
        drawImage: (from: Pixels, _x: number, _y: number, width: number, height: number) => {
          const data = new Uint8ClampedArray(width * height * 4);
          for (let y = 0; y < height; y += 1) {
            for (let x = 0; x < width; x += 1) {
              const row = Math.floor((y * from.height) / height);
              const at = (row * from.width + Math.floor((x * from.width) / width)) * 4;
              data.set(from.data.subarray(at, at + 4), (y * width + x) * 4);
            }
          }
          this.pixels = { width, height, data };
        },
        getImageData: () => this.pixels,
      };
    }
    async convertToBlob({ type = "image/png", quality = 0.8 } = {}) {
      asked.types.push(type);
      const made = types.includes(type) ? type : "image/png";
      const { width, height, data } = this.pixels;
      const picture = sharp(Buffer.from(data), { raw: { width, height, channels: 4 } });
      const options = made === "image/png" ? {} : { quality: Math.round(quality * 100) };
      return new Blob([await picture.toFormat(made.slice("image/".length), options).toBuffer()], { type: made });
    }
  }
  Object.assign(globalThis, { createImageBitmap, OffscreenCanvas });
}

// ── The phone ──

/** A phone just started on `backend`, with the previews' lookup as the routes call it. */
async function openPhone(backend: MemoryBackend) {
  const phone = await loadPhoneBundle<Phone>(result.outputFiles[0]!.text);
  phone.provideHostSettings({ DATA_DIR: PHONE_DATA, LOG_LEVEL: "silent" });
  await phone.openDeviceFiles(backend, PHONE_DATA);
  const { resolveThumbPath, validateImageAssetFile, openMediaStore, logger } = await phone.loadPreviews();
  const warnings: unknown[][] = [];
  logger.warn = (...line: unknown[]) => void warnings.push(line);
  const gallery = openMediaStore("gallery");
  return {
    warnings,
    /** The path of the file `name`'s preview, below the data folder; null when its original is sent. */
    async previewOf(name: string, width: number) {
      const checked = await validateImageAssetFile(gallery.pathOf(name));
      assert.ok(checked, `${name} is a picture`);
      try {
        const path = await resolveThumbPath(gallery, name, width, checked);
        return path && path.slice(PHONE_DATA.length + 1);
      } finally {
        await checked.handle.close();
      }
    },
  };
}

const MTIME = 1_766_000_000_000;
const pictures = await previewPictures();
const files: Record<string, Uint8Array> = {
  "photo.png": pictures.photo,
  "tall.png": pictures.tall,
  "avatar.png": pictures.avatar,
  "turned.jpg": pictures.turned,
  "turned.avif": pictures.turnedAvif,
  "turned.png": pictures.turnedPng,
  // An EXIF block with one field, a width, and then what would read as a turn if the block's own count were ignored.
  "upright.png": Buffer.concat([
    pictures.photo.subarray(0, 33),
    pngChunk("eXIf", Buffer.from("49492a00080000000100000103000100000040060000120100000000000006000000", "hex")),
    pictures.photo.subarray(33),
  ]),
  "animated.png": pictures.animatedPng,
  "animated.webp": pictures.animatedWebp,
  "animated.avif": pictures.animatedAvif,
  "small.png": pictures.small,
  "broken.png": pictures.broken,
};
const PREVIEWS = "backgrounds-thumbs";
function phoneFiles() {
  const backend = new MemoryBackend();
  backend.folders.add("gallery");
  for (const [name, bytes] of Object.entries(files)) {
    backend.files.set(`gallery/${name}`, new Uint8Array(bytes));
    backend.times.set(`gallery/${name}`, MTIME);
  }
  return backend;
}
const previewsKept = (backend: MemoryBackend) => [...backend.files.keys()].filter((path) => path.startsWith(PREVIEWS));
/** A preview's name: the computer's, but for the extension, which is its own type's. */
const nameOf = (file: string, width: number, extension: string) => {
  const key = createHash("sha1").update(`${PHONE_DATA}/gallery/${file}`).digest("hex").slice(0, 16);
  return `${PREVIEWS}/v3-${width}-${MTIME}-${key}.${extension}`;
};

/** Red, green, blue and alpha of the pixel at `x`, `y`, given as parts of the picture's sides. */
async function pixelAt(bytes: Uint8Array, x: number, y: number): Promise<number[]> {
  const { data, info } = await sharp(bytes).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const at = (Math.floor(y * info.height) * info.width + Math.floor(x * info.width)) * 4;
  return [...data.subarray(at, at + 4)];
}

const engines = [
  { engine: "an engine that encodes WebP", types: ["image/webp", "image/jpeg"], opaque: "webp", clear: "webp" },
  { engine: "an engine that answers PNG for WebP", types: ["image/jpeg"], opaque: "jpg", clear: "png" },
];
const FORMATS: Record<string, string> = { webp: "webp", jpg: "jpeg", png: "png" };

try {
  await runNamedCases([
    ...engines.map(({ engine, types, opaque, clear }) => ({
      name: `${engine}: previews have their size, type, name, transparency and orientation, and are made once`,
      run: async () => {
        standInForWebView(types);
        const backend = phoneFiles();
        const phone = await openPhone(backend);
        resetAsked();
        for (const width of [320, 1024]) {
          for (const { file, extension, shown } of [
            { file: "photo.png", extension: opaque, shown: [1600, 1200] },
            { file: "avatar.png", extension: clear, shown: [1200, 1200] },
            { file: "tall.png", extension: opaque, shown: [1200, 1600] },
            { file: "upright.png", extension: opaque, shown: [1600, 1200] },
            { file: "turned.jpg", extension: opaque, shown: [800, 1600] },
            { file: "turned.avif", extension: opaque, shown: [800, 1600] },
          ]) {
            asked.bitmaps.length = 0;
            const path = await phone.previewOf(file, width);
            // The longer side as the file stores it: the turned pictures are stored wide.
            assert.deepEqual(asked.bitmaps, [file === "tall.png" ? `? by ${width}` : `${width} by ?`]);
            assert.equal(path, nameOf(file, width, extension));
            const bytes = backend.files.get(path)!;
            const made = await sharp(bytes).metadata();
            assert.equal(made.format, FORMATS[extension], "the name's extension is the bytes' type");
            const scale = width / Math.max(...shown);
            assert.deepEqual(
              [made.width, made.height],
              shown.map((side) => Math.round(side * scale)),
            );
            if (file === "avatar.png") {
              assert.equal((await pixelAt(bytes, 0.02, 0.02))[3], 0, "transparent around the disc");
              assert.equal((await pixelAt(bytes, 0.5, 0.5))[3], 255);
            }
            if (file.startsWith("turned")) {
              const [red, , blue] = await pixelAt(bytes, 0.9, 0.1);
              assert.ok(red! > 200 && blue! < 60, "the red corner is at the top right, as the metadata turns it");
            }
          }
        }
        assert.equal(asked.types.filter((type) => type === "image/webp").length, opaque === "webp" ? 12 : 1);
        assert.deepEqual(phone.warnings, []);

        // The kept file answers from now on, and after the app starts again.
        resetAsked();
        const restarted = await openPhone(backend);
        for (const at of [phone, restarted]) {
          assert.equal(await at.previewOf("photo.png", 320), nameOf("photo.png", 320, opaque));
          assert.equal(await at.previewOf("avatar.png", 1024), nameOf("avatar.png", 1024, clear));
        }
        assert.equal(asked.bitmaps.length, 0);
        assert.equal(previewsKept(backend).length, 12);
      },
    })),
    {
      name: "a picture with frames, one smaller than the preview and one that cannot be decoded keep their original",
      run: async () => {
        standInForWebView(["image/webp"]);
        const backend = phoneFiles();
        const phone = await openPhone(backend);
        resetAsked();
        // The PNG turned by its metadata too: Chromium 124 does not turn it for the maker, only in a page.
        for (const file of ["animated.png", "animated.webp", "animated.avif", "small.png", "turned.png"]) {
          for (const width of [320, 1024]) assert.equal(await phone.previewOf(file, width), null, file);
        }
        assert.equal(asked.bitmaps.length, 0, "each is told from the file's own header");
        assert.deepEqual(phone.warnings, []);
        for (const width of [320, 1024, 320]) assert.equal(await phone.previewOf("broken.png", width), null);
        assert.equal(asked.bitmaps.length, 3);
        assert.equal(phone.warnings.length, 1, "three failures within a minute are one line");
        assert.equal(asked.open, 0);
        assert.deepEqual(previewsKept(backend), []);
        assert.ok(await phone.previewOf("photo.png", 320), "a failure stops no other preview");
      },
    },
    {
      name: "a gallery opened at once decodes one picture at a time, and the same preview once",
      run: async () => {
        standInForWebView(["image/webp"]);
        const backend = phoneFiles();
        const names = Array.from({ length: 6 }, (_, index) => `many-${index}.png`);
        for (const name of names) {
          backend.files.set(`gallery/${name}`, new Uint8Array(pictures.photo));
          backend.times.set(`gallery/${name}`, MTIME);
        }
        const phone = await openPhone(backend);
        resetAsked();
        const previews = await Promise.all([...names, ...names].map((name) => phone.previewOf(name, 320)));
        assert.equal(new Set(previews).size, 6);
        assert.ok(!previews.includes(null));
        assert.equal(asked.bitmaps.length, 6);
        assert.equal(asked.mostOpen, 1);
        assert.equal(asked.open, 0, "every bitmap was closed");
      },
    },
  ]);
} finally {
  // Node has neither, and other regressions may run in this process.
  Reflect.deleteProperty(globalThis, "createImageBitmap");
  Reflect.deleteProperty(globalThis, "OffscreenCanvas");
}
