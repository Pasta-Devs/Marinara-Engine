import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { join } from "node:path";
import {
  activeWardrobeReferenceImages,
  applyCardWardrobe,
  characterDataSchema,
  normalizeWardrobeItems,
} from "../../../packages/shared/src/index.js";
import { getDB, closeDB } from "../../../packages/server/src/db/connection.js";
import { lorebooksRoutes } from "../../../packages/server/src/routes/lorebooks.routes.js";
import { importMarinara } from "../../../packages/server/src/services/import/marinara.importer.js";
import { createCharactersStorage } from "../../../packages/server/src/services/storage/characters.storage.js";
import {
  lorebookImagesDirectory,
  readLorebookImageDataUrl,
} from "../../../packages/server/src/services/lorebook/lorebook-images.js";
import {
  embedCardReferenceImages,
  restoreWardrobeImages,
} from "../../../packages/server/src/services/lorebook/wardrobe-images.js";
import Fastify from "../../../packages/server/node_modules/fastify/fastify.js";
import multipart from "../../../packages/server/node_modules/@fastify/multipart/index.js";

// #10096: wardrobe items carry reference pictures in the lorebook entry picture store.
const png = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAusB9Wl2jX8AAAAASUVORK5CYII=",
  "base64",
);
const goodPath = "/api/lorebooks/entry-images/11111111-2222-4333-8444-555555555555.png";

// Schema: lenient per picture, empty lists vanish, at most four.
const [lenient] = normalizeWardrobeItems({
  items: [
    {
      id: "coat",
      name: "Coat",
      mode: "outfit",
      images: [{ path: goodPath, caption: "front" }, { path: "/etc/passwd" }, "junk", { path: goodPath }],
    },
  ],
});
assert.deepEqual(
  lenient?.images,
  [
    { path: goodPath, caption: "front" },
    { path: goodPath, caption: "" },
  ],
  "a bad picture drops alone",
);
assert.equal(
  normalizeWardrobeItems({ items: [{ id: "a", name: "A", mode: "outfit", images: [] }] })[0]?.images,
  undefined,
  "an empty picture list is no list",
);
assert.equal(
  normalizeWardrobeItems({ items: [{ id: "a", name: "A", mode: "outfit", images: "nope" }] }).length,
  1,
  "a malformed list keeps the item",
);
assert.equal(
  normalizeWardrobeItems({
    items: [{ id: "a", name: "A", mode: "outfit", images: Array.from({ length: 6 }, () => ({ path: goodPath })) }],
  })[0]?.images?.length,
  4,
  "at most four pictures",
);

// Projection: the worn items' pictures reach wardrobeActive, Form first.
const card = {
  name: "Raven",
  extensions: {
    appearance: "Black hair.",
    wardrobe: {
      items: [
        { id: "coat", name: "White Raven", mode: "outfit", prose: "A white coat.", images: [{ path: goodPath }] },
        {
          id: "demon",
          name: "Demon",
          mode: "transformation",
          prose: "Horns.",
          images: [{ path: goodPath, caption: "x" }],
        },
        { id: "plain", name: "Plain", mode: "outfit", prose: "Jeans." },
      ],
    },
  },
};
assert.deepEqual(activeWardrobeReferenceImages(applyCardWardrobe(card, { formId: "demon", outfitId: "coat" })), [
  { mode: "transformation", name: "Demon", images: [{ path: goodPath, caption: "x" }] },
  { mode: "outfit", name: "White Raven", images: [{ path: goodPath, caption: "" }] },
]);
assert.deepEqual(
  activeWardrobeReferenceImages(applyCardWardrobe(card, { outfitId: "plain" })),
  [],
  "an item without pictures sends the usual reference",
);
assert.deepEqual(activeWardrobeReferenceImages(card), [], "nothing worn, nothing sent");

const db = await getDB();
const app = Fastify();
app.decorate("db", db);
await app.register(multipart);
await app.register(lorebooksRoutes, { prefix: "/api/lorebooks" });
const boundary = "marinara-wardrobe-picture-regression";
const upload = (buffer: Buffer) =>
  app.inject({
    method: "POST",
    url: "/api/lorebooks/entry-images",
    headers: { "content-type": `multipart/form-data; boundary=${boundary}` },
    payload: Buffer.concat([
      Buffer.from(
        `--${boundary}\r\nContent-Disposition: form-data; name="file"; filename="ref.png"\r\nContent-Type: image/png\r\n\r\n`,
      ),
      buffer,
      Buffer.from(`\r\n--${boundary}--\r\n`),
    ]),
  });
const fileOf = (path: string) => join(lorebookImagesDirectory(), path.slice(path.lastIndexOf("/") + 1));

try {
  // Upload: stored, attached to nothing, served by the entry picture route.
  const uploaded = await upload(png);
  assert.equal(uploaded.statusCode, 200, uploaded.body);
  const image = uploaded.json() as { path: string; caption: string };
  assert.match(image.path, /^\/api\/lorebooks\/entry-images\/[0-9a-f-]{36}\.png$/);
  assert.equal(image.caption, "");
  assert.ok(await readLorebookImageDataUrl(image.path), "the upload is readable");
  assert.equal((await app.inject(image.path)).statusCode, 200, "served like an entry picture");
  assert.equal((await upload(Buffer.from("not an image"))).statusCode, 400, "only PNG, JPEG or WebP");

  // Export embeds bytes; the import writes new files and keeps captions.
  const authored = characterDataSchema.parse({
    name: "Raven",
    extensions: {
      wardrobe: {
        items: [
          { id: "coat", name: "Coat", mode: "outfit", prose: "", images: [{ ...image, caption: "front" }] },
          { id: "bare", name: "Bare", mode: "outfit", prose: "" },
        ],
      },
    },
  });
  const exported = await embedCardReferenceImages(structuredClone(authored));
  const exportedImages = (exported.extensions.wardrobe as any).items[0]!.images as Array<Record<string, string>>;
  assert.match(exportedImages[0]!.dataUrl!, /^data:image\/png;base64,/);
  assert.equal(exportedImages[0]!.caption, "front");
  assert.equal(exportedImages[0]!.path, undefined, "no local path leaves the installation");

  const imported = await importMarinara(
    { type: "marinara_character", version: 1, data: { data: structuredClone(exported) } },
    db,
  );
  assert.equal(imported.success, true, JSON.stringify(imported));
  const row = await createCharactersStorage(db).getById(imported.id!);
  const items = normalizeWardrobeItems(JSON.parse(row!.data).extensions.wardrobe);
  const restored = items[0]!.images!;
  assert.equal(restored.length, 1);
  assert.notEqual(restored[0]!.path, image.path, "the import writes its own file");
  assert.equal(restored[0]!.caption, "front");
  assert.ok(existsSync(fileOf(restored[0]!.path)));
  assert.equal(items[1]!.images, undefined);

  // A foreign path or broken data loses that item's pictures alone.
  const foreign = {
    extensions: {
      wardrobe: {
        items: [
          { id: "a", name: "A", mode: "outfit", images: [{ path: image.path, caption: "" }] },
          { id: "b", name: "B", mode: "outfit", images: [{ dataUrl: "data:image/png;base64,AAAA", caption: "" }] },
          { id: "c", name: "C", mode: "outfit", images: [{ dataUrl: exportedImages[0]!.dataUrl, caption: "ok" }] },
        ],
      },
    },
  };
  await restoreWardrobeImages(foreign);
  const [a, b, c] = foreign.extensions.wardrobe.items as Array<Record<string, unknown>>;
  assert.equal(a!.images, undefined, "a path from another installation is dropped");
  assert.equal(b!.images, undefined, "broken data is dropped");
  assert.equal((c!.images as Array<{ caption: string }>)[0]!.caption, "ok");

  console.info("Wardrobe reference picture schema, projection, upload and export/import regressions passed");
} finally {
  await app.close();
  await closeDB();
}
