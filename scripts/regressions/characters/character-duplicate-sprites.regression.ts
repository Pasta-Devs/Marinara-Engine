// Duplicating a character copies its sprites (Nov 30 panel p3-09) through the same guard every sprite route uses:
// a linked sprite folder is refused, and a link inside the folder is not carried into the copy.
import assert from "node:assert/strict";
import {
  existsSync,
  lstatSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const dataDir = mkdtempSync(join(tmpdir(), "marinara-duplicate-sprites-"));
const outside = mkdtempSync(join(tmpdir(), "marinara-duplicate-sprites-outside-"));
process.env.DATA_DIR = dataDir;
process.env.FILE_STORAGE_DIR = join(dataDir, "storage");
process.env.NODE_ENV = "test";
process.env.MARINARA_LITE = "true";

let app: { close(): Promise<void>; inject(options: Record<string, unknown>): Promise<any> } | null = null;
try {
  const { buildApp } = await import("../../../packages/server/src/app.js");
  app = await buildApp();
  await app.ready();
  const create = async (name: string) => {
    const response = await app!.inject({ method: "POST", url: "/api/characters", payload: { data: { name } } });
    assert.equal(response.statusCode, 200, response.body);
    return response.json() as { id: string };
  };
  const duplicate = async (id: string) => {
    const response = await app!.inject({ method: "POST", url: `/api/characters/${id}/duplicate` });
    assert.equal(response.statusCode, 200, response.body);
    return response.json() as { id: string };
  };
  const sprites = (id: string) => join(dataDir, "sprites", id);
  writeFileSync(join(outside, "secret.txt"), "not a sprite");

  // A plain folder is copied, without the link inside it.
  const wren = await create("Wren");
  mkdirSync(sprites(wren.id), { recursive: true });
  writeFileSync(join(sprites(wren.id), "happy.png"), "png");
  symlinkSync(join(outside, "secret.txt"), join(sprites(wren.id), "linked.png"));
  const copy = await duplicate(wren.id);
  assert.equal(readFileSync(join(sprites(copy.id), "happy.png"), "utf8"), "png", "the sprites are copied");
  assert.equal(existsSync(join(sprites(copy.id), "linked.png")), false, "a link in the folder is not copied");
  assert.equal(lstatSync(join(sprites(wren.id), "linked.png")).isSymbolicLink(), true, "the original is untouched");

  // A sprite folder that is itself a link: the character is duplicated, its linked folder is not followed.
  const rook = await create("Rook");
  mkdirSync(join(dataDir, "sprites"), { recursive: true });
  symlinkSync(outside, sprites(rook.id), "dir");
  const rookCopy = await duplicate(rook.id);
  assert.equal(existsSync(sprites(rookCopy.id)), false, "nothing is copied out of a linked folder");

  console.log("character duplicate sprites: ok");
} finally {
  await app?.close();
  rmSync(dataDir, { recursive: true, force: true });
  rmSync(outside, { recursive: true, force: true });
}
