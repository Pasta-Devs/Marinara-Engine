import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, unlinkSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { basename, dirname, join } from "node:path";
import { crc32 } from "node:zlib";

const fixtureDir = mkdtempSync(join(tmpdir(), "marinara-gallery-previews-"));
process.env.DATA_DIR = fixtureDir;
process.env.FILE_STORAGE_DIR = join(fixtureDir, "storage");
process.env.NODE_ENV = "test";
process.env.LOG_LEVEL = "silent";
const requireServer = createRequire(new URL("../../packages/server/package.json", import.meta.url));
const sharp = requireServer("sharp");
const Fastify = requireServer("fastify");
const { getDB, closeDB } = await import("../../packages/server/src/db/connection.js");
const { galleryRoutes } = await import("../../packages/server/src/routes/gallery.routes.js");
const { charactersRoutes } = await import("../../packages/server/src/routes/characters.routes.js");
const { createCharactersStorage } = await import("../../packages/server/src/services/storage/characters.storage.js");
const { createCharacterGalleryStorage } =
  await import("../../packages/server/src/services/storage/character-gallery.storage.js");
const { characterDataSchema } = await import("../../packages/shared/dist/index.js");
const { createGalleryStorage } = await import("../../packages/server/src/services/storage/gallery.storage.js");
const { parseThumbnailWidth, resolveThumbPath } =
  await import("../../packages/server/src/services/image/image-thumbnail.js");
const { validateImageAssetFile } = await import("../../packages/server/src/utils/media-file-security.js");
const { openMediaStore } = await import("../../packages/server/src/platform/media-store.js");
const db = await getDB();
const gallery = openMediaStore("gallery");
const storage = createGalleryStorage(db);
const app = Fastify();
app.decorate("db", db);
await app.register(galleryRoutes, { prefix: "/api/gallery" });
await app.register(charactersRoutes, { prefix: "/api/characters" });

async function seed(chatId: string, filePath: string, bytes: Buffer) {
  const absolute = join(fixtureDir, "gallery", filePath);
  mkdirSync(dirname(absolute), { recursive: true });
  writeFileSync(absolute, bytes);
  await storage.create({ chatId, filePath, prompt: "Synthetic image", provider: "fixture", model: "fixture" });
  return absolute;
}

/** The preview of a gallery file, made from the file as a route checks it. */
async function previewOf(path: string, width: number) {
  const checked = await validateImageAssetFile(gallery.pathOf(path));
  assert.ok(checked);
  try {
    return await resolveThumbPath(gallery, path, width, checked);
  } finally {
    await checked.handle.close();
  }
}

function pngChunk(type: string, data: Buffer) {
  const chunk = Buffer.alloc(data.length + 12);
  chunk.writeUInt32BE(data.length);
  chunk.write(type, 4, "ascii");
  data.copy(chunk, 8);
  chunk.writeUInt32BE(crc32(chunk.subarray(4, -4)), chunk.length - 4);
  return chunk;
}

let passed = false;
try {
  const original = await sharp({ create: { width: 2048, height: 3072, channels: 3, background: "#164e63" } })
    .png()
    .toBuffer();
  for (const source of ["shared", "legacy"]) {
    const file = await seed(source, `${source}/image.png`, original);
    const url = `/api/gallery/file/${source}/image.png`;
    const thumbDir = join(fixtureDir, "backgrounds-thumbs");
    mkdirSync(thumbDir, { recursive: true });
    const key = createHash("sha1").update(file).digest("hex").slice(0, 16);
    for (const prefix of ["", "v2-"]) {
      writeFileSync(
        join(thumbDir, `${prefix}320-${statSync(file).mtimeMs}-${key}.webp`),
        await sharp(original)
          .resize(prefix ? 320 : 10)
          .webp()
          .toBuffer(),
      );
    }
    for (const width of [320, 1024]) {
      const response = await app.inject(`${url}?w=${width}`);
      assert.equal(response.statusCode, 200);
      assert.equal(response.headers["content-type"], "image/webp");
      const meta = await sharp(response.rawPayload).metadata();
      assert.equal(meta.width, Math.round(width / 1.5));
      assert.equal(meta.height, width, "Both dimensions must fit the preview bound");
      assert.equal(response.headers["cache-control"], "public, max-age=0");
      const cached = await previewOf(`${source}/image.png`, width);
      assert.ok(cached);
      assert.equal(basename(cached), `v3-${width}-${statSync(file).mtimeMs}-${key}.webp`, "Kept previews stay found");
      assert.deepEqual(response.rawPayload, readFileSync(cached));
      const metadata = sharp.prototype.metadata;
      sharp.prototype.metadata = () => {
        throw new Error("Cache hits must not reopen image metadata");
      };
      try {
        assert.equal(await previewOf(`${source}/image.png`, width), cached);
      } finally {
        sharp.prototype.metadata = metadata;
      }
      const head = await app.inject({ method: "HEAD", url: `${url}?w=${width}` });
      assert.equal(head.headers["content-length"], String(response.rawPayload.length));
      assert.equal(head.rawPayload.length, 0);
      const range = await app.inject({ url: `${url}?w=${width}`, headers: { range: "bytes=0-15" } });
      assert.equal(range.statusCode, 206);
      assert.deepEqual(range.rawPayload, response.rawPayload.subarray(0, 16));
    }
    for (const suffix of ["", "?w=0", "?w=-1", "?w=4096", "?w=nope", "?w=Infinity"]) {
      const response = await app.inject(url + suffix);
      assert.equal(response.statusCode, 200);
      assert.deepEqual(response.rawPayload, original, "Original download and unsupported widths remain unchanged");
    }
    assert.deepEqual(readFileSync(file), original, "Preview creation must not overwrite the original");
    assert.equal((await app.inject(`/api/gallery/file/unrelated/image.png?w=320`)).statusCode, 404);
  }

  // The URL is scoped to the owning chat even when the actual generated file lives in shared/.
  await seed("owner", "shared/generated.png", original);
  assert.equal((await app.inject("/api/gallery/file/owner/generated.png?w=1024")).statusCode, 200);
  assert.equal((await app.inject("/api/gallery/file/shared/generated.png?w=1024")).statusCode, 404);
  await seed("bad", "bad/fake.png", Buffer.from("not an image"));
  assert.equal((await app.inject("/api/gallery/file/bad/fake.png?w=320")).statusCode, 404);
  assert.equal((await app.inject("/api/gallery/file/owner/%2e%2e%2fgenerated.png?w=320")).statusCode, 400);

  // GPT Image's standard portrait size already fits the old width-only cap.
  // Tall illustrations must not keep their full decoded height either.
  for (const [width, height] of [
    [1024, 1536],
    [1024, 4096],
    [4096, 1024],
  ]) {
    const bytes = await sharp({ create: { width, height, channels: 3, background: "#164e63" } })
      .png()
      .toBuffer();
    await seed("dimensions", `dimensions/${width}x${height}.png`, bytes);
    const response = await app.inject(`/api/gallery/file/dimensions/${width}x${height}.png?w=1024`);
    const preview = await sharp(response.rawPayload).metadata();
    assert.equal(Math.max(preview.width, preview.height), 1024);
    assert.equal(preview.width, Math.round((width * 1024) / Math.max(width, height)));
    assert.equal(preview.height, Math.round((height * 1024) / Math.max(width, height)));
  }

  const small = await sharp({ create: { width: 40, height: 60, channels: 3, background: "#164e63" } })
    .png()
    .toBuffer();
  await seed("small", "small/image.png", small);
  const smallPreview = await app.inject("/api/gallery/file/small/image.png?w=1024");
  assert.equal((await sharp(smallPreview.rawPayload).metadata()).width, 40, "Small images are not enlarged");

  const rotated = await sharp(small).withMetadata({ orientation: 6 }).jpeg().toBuffer();
  await seed("rotated", "rotated/image.jpg", rotated);
  const rotatedPreview = await sharp(
    (await app.inject("/api/gallery/file/rotated/image.jpg?w=320")).rawPayload,
  ).metadata();
  assert.equal(rotatedPreview.width, 60);
  assert.equal(rotatedPreview.height, 40, "Previews retain the original's displayed EXIF orientation");

  // One-frame APNG with valid animation chunks: even this must remain an original,
  // not be silently flattened by Sharp's static PNG decoder.
  const animation = Buffer.alloc(8);
  animation.writeUInt32BE(1);
  const frame = Buffer.alloc(26);
  frame.writeUInt32BE(40, 4);
  frame.writeUInt32BE(60, 8);
  frame.writeUInt16BE(1, 20);
  frame.writeUInt16BE(10, 22);
  const apng = Buffer.concat([
    small.subarray(0, 33),
    pngChunk("acTL", animation),
    pngChunk("fcTL", frame),
    small.subarray(33),
  ]);
  const metadataChunk = pngChunk("tEXt", Buffer.from(`Comment\0${"x".repeat(200_000)}`));
  const metadataApng = Buffer.concat([apng.subarray(0, 33), metadataChunk, apng.subarray(33)]);
  const frames = Buffer.alloc(16 * 32 * 3, 120);
  frames.fill(200, 16 * 16 * 3);
  const animatedWebp = await sharp(frames, { raw: { width: 16, height: 32, channels: 3, pageHeight: 16 } })
    .webp({ loop: 0, delay: [100, 200] })
    .toBuffer();
  assert.equal((await sharp(animatedWebp).metadata()).pages, 2);
  const gif = await sharp(animatedWebp, { animated: true }).gif().toBuffer();
  for (const [filename, bytes] of [
    ["animated.png", apng],
    ["metadata-animated.png", metadataApng],
    ["animated.webp", animatedWebp],
    ["animated.gif", gif],
  ] as const) {
    const animationPath = await seed("animated", `animated/${filename}`, bytes);
    const response = await app.inject(`/api/gallery/file/animated/${filename}?w=320`);
    assert.equal(response.statusCode, 200);
    assert.deepEqual(response.rawPayload, bytes, "Animations retain their original bytes");
    // The preview read only the animation's metadata. Windows cannot delete a file that is still open (EBUSY), so
    // sharp must not keep it open afterwards, or deleting the image leaves it on disk.
    unlinkSync(animationPath);
  }
  // Linux and macOS can delete an open file, so the delete above only fails on Windows. This holds everywhere: the
  // sharp the previews above used (through sharp-runtime, as image-thumbnail loads it) keeps no files open.
  const appSharp = await (await import("../../packages/server/src/services/image/sharp-runtime.js")).getSharp();
  assert.equal(appSharp.cache().files.max, 0, "the app's sharp keeps no files open");
  // Metadata payloads must not make static generated PNGs bypass mobile previews.
  const largeMetadata = Buffer.concat([original.subarray(0, 33), metadataChunk, original.subarray(33)]);
  await seed("large-metadata", "large-metadata/image.png", largeMetadata);
  for (const width of [320, 1024]) {
    const response = await app.inject(`/api/gallery/file/large-metadata/image.png?w=${width}`);
    assert.equal(response.headers["content-type"], "image/webp", "Large metadata must not fall back to the original");
    const preview = await sharp(response.rawPayload).metadata();
    assert.equal(preview.height, width);
    assert.equal(preview.width, Math.round(width / 1.5));
  }
  assert.deepEqual((await app.inject("/api/gallery/file/large-metadata/image.png")).rawPayload, largeMetadata);
  for (const width of ["123", "NaN", undefined]) assert.equal(parseThumbnailWidth(width), null);

  // A character's gallery grid asks for the same 320px preview (#10400): a gallery of hundreds of originals decoded
  // gigabytes and froze the page. The original still serves without ?w= (the lightbox, downloads).
  const character = await createCharactersStorage(db).create(characterDataSchema.parse({ name: "Gallery owner" }));
  mkdirSync(join(fixtureDir, "gallery", "characters"), { recursive: true });
  writeFileSync(join(fixtureDir, "gallery", "characters", "portrait.png"), original);
  await createCharacterGalleryStorage(db).create({ characterId: character!.id, filePath: "characters/portrait.png" });
  const cardUrl = `/api/characters/${character!.id}/gallery/file/portrait.png`;
  const cardPreview = await app.inject(`${cardUrl}?w=320`);
  assert.equal(cardPreview.statusCode, 200);
  assert.equal(cardPreview.headers["content-type"], "image/webp", "The card gallery serves the downscaled preview");
  const cardPreviewSize = await sharp(cardPreview.rawPayload).metadata();
  assert.equal(cardPreviewSize.height, 320);
  assert.equal(cardPreviewSize.width, Math.round(320 / 1.5));
  assert.deepEqual((await app.inject(cardUrl)).rawPayload, original, "Without ?w= the card gallery keeps the original");
  assert.deepEqual((await app.inject(`${cardUrl}?w=4096`)).rawPayload, original);

  // A route's preview is made from the file it validated, never from its name again: a link put at the name after the
  // check would otherwise show another picture through the preview. Here the name already leads to another picture.
  const swapDir = join(fixtureDir, "gallery", "swap");
  mkdirSync(swapDir, { recursive: true });
  const solid = (background: string) =>
    sharp({ create: { width: 64, height: 96, channels: 3, background } })
      .png()
      .toBuffer();
  writeFileSync(join(swapDir, "checked.png"), await solid("#ff0000"));
  writeFileSync(join(swapDir, "elsewhere.png"), await solid("#0000ff"));
  const checked = await validateImageAssetFile(join(swapDir, "checked.png"));
  assert.ok(checked);
  try {
    const swapped = await resolveThumbPath(gallery, "swap/elsewhere.png", 320, checked);
    assert.ok(swapped);
    const [red, , blue] = await sharp(swapped).raw().toBuffer();
    assert.ok(red > 200 && blue < 50, "The preview shows the validated picture, not the one the name leads to now");
    assert.ok((await checked.handle.stat()).isFile(), "The route's validated file stays open for it to close");
  } finally {
    await checked.handle.close();
  }

  // Requests for the same new preview share one making, and at most four previews are made at once, so a gallery of
  // hundreds opened at once holds a few originals in memory, not one per tile.
  writeFileSync(join(swapDir, "shared.png"), await solid("#00ff00"));
  const many = [];
  for (let i = 1; i <= 8; i += 1) {
    many.push(`swap/many-${i}.png`);
    writeFileSync(gallery.pathOf(many.at(-1)!), await solid(`#${String(i).repeat(6)}`));
  }
  const metadataOf = appSharp.prototype.metadata;
  let made = 0;
  let making = 0;
  let mostMaking = 0;
  appSharp.prototype.metadata = async function (this: unknown, ...args: unknown[]) {
    made += 1;
    making += 1;
    mostMaking = Math.max(mostMaking, making);
    try {
      await new Promise((resolve) => setTimeout(resolve, 25));
      return await metadataOf.apply(this, args);
    } finally {
      making -= 1;
    }
  };
  try {
    const sameAnswers = await Promise.all(Array.from({ length: 5 }, () => previewOf("swap/shared.png", 320)));
    assert.ok(sameAnswers[0]);
    assert.equal(new Set(sameAnswers).size, 1);
    assert.equal(made, 1, "Five requests for one new preview make it once");
    const manyAnswers = await Promise.all(many.map((file) => previewOf(file, 320)));
    assert.ok(manyAnswers.every(Boolean));
    assert.ok(mostMaking <= 4 && mostMaking >= 2, `At most four previews are made at once (saw ${mostMaking})`);
  } finally {
    appSharp.prototype.metadata = metadataOf;
  }
  console.info(
    "Gallery preview sizes, original downloads, animation fallbacks, ownership and media validation passed.",
  );
  passed = true;
} finally {
  await app.close();
  await closeDB();
  try {
    rmSync(fixtureDir, { recursive: true, force: true });
  } catch (error) {
    // On Windows a file the app left open also blocks this cleanup; that must not hide the check that found it.
    if (passed) throw error;
  }
}
