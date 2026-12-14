// Pictures are typed by their bytes, not by their file name, and every byte check reads a plain Uint8Array as well
// as Node's Buffer: phones are planned to run the shared core without Node (#10605).
import assert from "node:assert/strict";
import { runNamedCases } from "../fixtures/named-cases.js";
import { parseVeniceImageResponse } from "../../../packages/server/src/services/image/venice-image.js";
import { readImageDimensionsFromBuffer } from "../../../packages/server/src/utils/image-metadata.js";
import {
  hasPngSignature,
  isAllowedImageBuffer,
  parseImageUpload,
} from "../../../packages/server/src/utils/image-sniffing.js";
import { validateImageAssetBuffer } from "../../../packages/server/src/utils/media-file-security.js";

const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];

// 1024 x 768: the signature and the IHDR chunk.
const png = Buffer.alloc(33);
png.set(PNG_SIGNATURE);
png.writeUInt32BE(13, 8);
png.write("IHDR", 12, "latin1");
png.writeUInt32BE(1024, 16);
png.writeUInt32BE(768, 20);

// 400 x 300: an APP0 segment, then the frame header.
const jpeg = Buffer.from([
  0xff, 0xd8, 0xff, 0xe0, 0x00, 0x04, 0x00, 0x00, 0xff, 0xc0, 0x00, 0x0b, 0x08, 0x01, 0x2c, 0x01, 0x90, 0x01, 0x01,
  0x11, 0x00, 0xff, 0xd9,
]);

// 800 x 600: "RIFF", the size, "WEBP" and a VP8X chunk.
const webp = Buffer.alloc(30);
webp.write("RIFF", 0, "latin1");
webp.writeUInt32LE(22, 4);
webp.write("WEBP", 8, "latin1");
webp.write("VP8X", 12, "latin1");
webp.writeUInt32LE(10, 16);
webp.writeUIntLE(799, 24, 3);
webp.writeUIntLE(599, 27, 3);

// 320 x 240.
const gif = Buffer.from("GIF89a\x40\x01\xf0\x00\x00\x00\x00", "latin1");

// An ftyp box whose compatible brands list "avif".
const avif = Buffer.concat([
  Buffer.from([0x00, 0x00, 0x00, 0x18]),
  Buffer.from("ftypmif1", "latin1"),
  Buffer.alloc(4),
  Buffer.from("avifmiaf", "latin1"),
]);

/** `bytes` as a Buffer, as a plain Uint8Array, and as a plain Uint8Array that starts partway into its memory. */
function forms(bytes: Buffer): Array<[string, Uint8Array]> {
  const padded = new Uint8Array(bytes.length + 3);
  padded.set(bytes, 3);
  return [
    ["Buffer", bytes],
    ["Uint8Array", new Uint8Array(bytes)],
    ["Uint8Array at an offset", padded.subarray(3)],
  ];
}

/** What `run` returns while the global Buffer is hidden, as on a phone without Node. */
function withoutBuffer<T>(run: () => T): T {
  const descriptor = Object.getOwnPropertyDescriptor(globalThis, "Buffer")!;
  Object.defineProperty(globalThis, "Buffer", { value: undefined, configurable: true, writable: true });
  try {
    return run();
  } finally {
    Object.defineProperty(globalThis, "Buffer", descriptor);
  }
}

await runNamedCases([
  {
    // Marinara-Agents#392: valid raster images whose extension disagreed with their format were refused. Noodle names
    // generated post images `.png`, but qwen-image returns WebP or JPEG bytes.
    name: "a mislabeled raster is served by the type its bytes show",
    run() {
      const webpHeader = Buffer.concat([Buffer.from("RIFF", "ascii"), Buffer.alloc(4), Buffer.from("WEBP", "ascii")]);
      const mislabeled = validateImageAssetBuffer(webpHeader, "post-image.png");
      assert.equal(mislabeled?.mimeType, "image/webp", "WebP bytes named .png are served as WebP");
      assert.equal(mislabeled?.isSvg, false);
      const avifHeader = Buffer.concat([
        Buffer.from([0x00, 0x00, 0x00, 0x18]),
        Buffer.from("ftypavif", "ascii"),
        Buffer.alloc(4),
        Buffer.from("avifmif1", "ascii"),
      ]);
      assert.equal(validateImageAssetBuffer(avifHeader, "post-image.png")?.mimeType, "image/avif");
      assert.equal(validateImageAssetBuffer(Buffer.from(PNG_SIGNATURE), "avatar.png")?.mimeType, "image/png");
      assert.equal(validateImageAssetBuffer(Buffer.from("hello", "ascii"), "fake.png"), null);
    },
  },
  {
    name: "each format is found by its signature in a Buffer or a plain Uint8Array",
    run() {
      const expected: Array<[Buffer, string, string]> = [
        [png, "png", "image/png"],
        [jpeg, "jpg", "image/jpeg"],
        [webp, "webp", "image/webp"],
        [gif, "gif", "image/gif"],
        [avif, "avif", "image/avif"],
      ];
      for (const [bytes, ext, mimeType] of expected) {
        for (const [form, input] of forms(bytes)) {
          assert.deepEqual(isAllowedImageBuffer(input), { ext, mimeType }, `${ext} (${form})`);
          const asset = validateImageAssetBuffer(input, "picture.png");
          assert.deepEqual(asset, { mimeType, isSvg: false }, `${ext} (${form})`);
          assert.equal(hasPngSignature(input), ext === "png", `${ext} (${form})`);
        }
      }
      assert.equal(Object.getPrototypeOf(forms(png)[1]![1]), Uint8Array.prototype, "the copy is not a Buffer");
    },
  },
  {
    name: "picture sizes are read from a Buffer or a plain Uint8Array",
    run() {
      const expected: Array<[string, Buffer, { width: number; height: number }]> = [
        ["png", png, { width: 1024, height: 768 }],
        ["jpeg", jpeg, { width: 400, height: 300 }],
        ["webp", webp, { width: 800, height: 600 }],
        ["gif", gif, { width: 320, height: 240 }],
      ];
      for (const [name, bytes, size] of expected) {
        for (const [form, input] of forms(bytes)) {
          assert.deepEqual(readImageDimensionsFromBuffer(input), size, `${name} (${form})`);
        }
      }
    },
  },
  {
    name: "a truncated file or a non-image is refused in either form",
    run() {
      const nothing = Buffer.from("plain text, not a picture", "latin1");
      // An ftyp box of 16 bytes lists no brand; "avif" in the box after it does not count.
      const avifAfterBox = Buffer.concat([
        Buffer.from([0x00, 0x00, 0x00, 0x10]),
        Buffer.from("ftypmif1", "latin1"),
        Buffer.alloc(4),
        Buffer.from("avifmiaf", "latin1"),
      ]);
      for (const bytes of [png.subarray(0, 7), webp.subarray(0, 11), gif.subarray(0, 5), nothing, avifAfterBox]) {
        for (const [form, input] of forms(bytes)) {
          assert.equal(isAllowedImageBuffer(input), null, `${JSON.stringify(bytes.toString("latin1"))} (${form})`);
          assert.equal(validateImageAssetBuffer(input, "picture.png"), null, form);
          assert.equal(readImageDimensionsFromBuffer(input), null, form);
          assert.equal(hasPngSignature(input), false, form);
        }
      }
      // The signature is there, the size is not.
      for (const bytes of [png.subarray(0, 20), jpeg.subarray(0, 14), webp.subarray(0, 24), gif.subarray(0, 8)]) {
        for (const [form, input] of forms(bytes)) {
          assert.notEqual(isAllowedImageBuffer(input), null, form);
          assert.equal(readImageDimensionsFromBuffer(input), null, `${bytes.length} bytes (${form})`);
        }
      }
    },
  },
  {
    // Buffer's "ascii" reading dropped each byte's top bit, so these bytes read as "RIFF" and "WEBP".
    name: "a signature matches its exact bytes only",
    run() {
      const topBitSet = Buffer.from(webp);
      for (const index of [0, 1, 2, 3, 8, 9, 10, 11]) topBitSet[index] = topBitSet[index]! | 0x80;
      for (const [form, input] of forms(topBitSet)) {
        assert.equal(isAllowedImageBuffer(input), null, form);
        assert.equal(readImageDimensionsFromBuffer(input), null, form);
      }
    },
  },
  {
    name: "an SVG sprite is checked in either form",
    run() {
      const passive = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"><rect width="4" height="4"/></svg>', "utf8");
      const active = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>', "utf8");
      for (const [form, input] of forms(passive)) {
        const asset = validateImageAssetBuffer(input, "sprite.svg", { allowSvg: true });
        assert.deepEqual(asset, { mimeType: "image/svg+xml", isSvg: true }, form);
        assert.equal(validateImageAssetBuffer(input, "sprite.svg"), null, `SVG stays off unless allowed: ${form}`);
      }
      for (const [form, input] of forms(active)) {
        assert.equal(validateImageAssetBuffer(input, "sprite.svg", { allowSvg: true }), null, form);
      }
    },
  },
  {
    name: "an uploaded or Venice picture is decoded and typed without Node's Buffer",
    run() {
      const upload = `data:image/webp;base64,${webp.toString("base64")}`;
      for (const [path, parsed] of [
        ["Node", parseImageUpload(upload)],
        ["no Buffer", withoutBuffer(() => parseImageUpload(upload))],
      ] as const) {
        assert.equal(parsed.hintedExt, "webp", path);
        assert.deepEqual(Array.from(parsed.buffer), Array.from(webp), path);
      }
      assert.equal(withoutBuffer(() => parseImageUpload(png.toString("base64"))).hintedExt, "png");
      assert.equal(parseImageUpload(`data:image/svg+xml;base64,${png.toString("base64")}`).hintedExt, "svg");

      for (const [bytes, mimeType, ext] of [
        [png, "image/png", "png"],
        [jpeg, "image/jpeg", "jpg"],
        [webp, "image/webp", "webp"],
      ] as const) {
        const response = { images: [bytes.toString("base64")] };
        const expected = { base64: bytes.toString("base64"), mimeType, ext };
        assert.deepEqual(parseVeniceImageResponse(response), expected);
        assert.deepEqual(
          withoutBuffer(() => parseVeniceImageResponse(response)),
          expected,
        );
      }
      for (const bytes of [gif, avif]) {
        assert.throws(
          () => withoutBuffer(() => parseVeniceImageResponse({ images: [bytes.toString("base64")] })),
          /not a supported image/,
          "Venice keeps to PNG, JPEG and WebP",
        );
      }
    },
  },
]);
