// Background images: the defaults seeded into a new data folder, background metadata that can't change
// Object.prototype, and meta.json read back after a write, read as empty when it is missing or corrupt, and never
// replaced by an update that could not read it.
import assert from "node:assert/strict";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { seedDefaultBackgrounds } from "../../../packages/server/src/platform/seed-backgrounds.js";
import { normalizeBackgroundMeta } from "../../../packages/server/src/routes/backgrounds.routes.js";
import {
  readBackgroundMeta,
  readBackgroundMetaForUpdate,
  updateBackgroundMeta,
  writeBackgroundMeta,
} from "../../../packages/server/src/services/background-library-meta.js";

const backgroundSeedRoot = mkdtempSync(join(tmpdir(), "marinara-default-background-"));
const backgroundSeedDir = join(backgroundSeedRoot, "backgrounds");
try {
  mkdirSync(backgroundSeedDir, { recursive: true });
  const customBackgroundPath = join(backgroundSeedDir, "custom.jpg");
  const customBackground = Buffer.from([0xff, 0xd8, 0xff, 0xd9]);
  writeFileSync(customBackgroundPath, customBackground);
  await seedDefaultBackgrounds(backgroundSeedDir);
  assert.deepEqual(readFileSync(customBackgroundPath), customBackground);
  assert.equal(existsSync(join(backgroundSeedDir, "Black.jpg")), true);
  assert.ok(readFileSync(join(backgroundSeedDir, "Black.jpg")).length > 0);
  const backgroundMeta = JSON.parse(readFileSync(join(backgroundSeedDir, "meta.json"), "utf8")) as Record<
    string,
    { tags?: unknown }
  >;
  assert.deepEqual(backgroundMeta["Black.jpg"]?.tags, ["black", "plain", "dark"]);
} finally {
  rmSync(backgroundSeedRoot, { recursive: true, force: true });
}
const reservedBackgroundMeta = normalizeBackgroundMeta(
  JSON.parse('{"__proto__":{"tags":["kept"]},"normal.png":{"tags":["normal",7]}}'),
);
assert.equal(Object.getPrototypeOf(reservedBackgroundMeta), null);
assert.deepEqual(reservedBackgroundMeta.__proto__?.tags, ["kept"]);
assert.deepEqual(reservedBackgroundMeta["normal.png"]?.tags, ["normal"]);
reservedBackgroundMeta.__proto__ = { tags: ["updated"] };

const metaRoot = mkdtempSync(join(tmpdir(), "marinara-background-meta-"));
try {
  // Read after write, into a folder the write makes; the temporary file is gone once it is in place.
  const dir = join(metaRoot, "backgrounds");
  assert.deepEqual(readBackgroundMeta(dir), {}, "no folder yet reads as empty");
  writeBackgroundMeta(dir, { "inn.png": { tags: ["inn"] } });
  assert.deepEqual(readBackgroundMeta(dir), { "inn.png": { tags: ["inn"] } });
  updateBackgroundMeta(dir, (meta) => {
    meta["dock.png"] = { tags: ["dock"] };
  });
  updateBackgroundMeta(dir, (meta) => {
    delete meta["inn.png"];
  });
  assert.deepEqual(readBackgroundMeta(dir), { "dock.png": { tags: ["dock"] } }, "each update keeps the other's change");
  assert.deepEqual(readdirSync(dir), ["meta.json"], "no temporary file is left");

  // A corrupt file, or one whose root is not an object, reads as empty, and the seed tags its pictures over it.
  for (const corrupt of ["{not json", "null", "[]", '"text"', ""]) {
    writeFileSync(join(dir, "meta.json"), corrupt);
    assert.deepEqual(readBackgroundMeta(dir), {}, `a meta.json of ${JSON.stringify(corrupt)} reads as empty`);
    await seedDefaultBackgrounds(dir);
    assert.deepEqual(
      readBackgroundMeta(dir)["Black.jpg"],
      { tags: ["black", "plain", "dark"] },
      `the seed tags Black.jpg over a meta.json of ${JSON.stringify(corrupt)}`,
    );
  }

  // A meta.json that exists but cannot be read (here a folder, which fails on every platform) still reads as empty for
  // display, but an update throws instead of writing over tags it could not see.
  const unreadable = join(metaRoot, "unreadable");
  mkdirSync(join(unreadable, "meta.json"), { recursive: true });
  writeFileSync(join(unreadable, "meta.json", "kept.txt"), "kept");
  assert.deepEqual(readBackgroundMeta(unreadable), {}, "a display read stays tolerant");
  assert.throws(() => readBackgroundMetaForUpdate(unreadable), "a read for an update throws");
  assert.throws(() => updateBackgroundMeta(unreadable, (meta) => void (meta["x.png"] = { tags: [] })));
  await assert.rejects(seedDefaultBackgrounds(unreadable), "the seed does not replace it either");
  assert.equal(readFileSync(join(unreadable, "meta.json", "kept.txt"), "utf-8"), "kept", "nothing was replaced");
} finally {
  rmSync(metaRoot, { recursive: true, force: true });
}
