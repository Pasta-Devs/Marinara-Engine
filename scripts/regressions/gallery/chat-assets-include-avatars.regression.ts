// The chat gallery's search promises character and persona images, so the cast's avatars are among the
// assets it searches: a character with only an avatar must not come back as "0 results" (panel 7 p10-12).
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { characterDataSchema } from "../../../packages/shared/src/index.js";

const dataDir = mkdtempSync(join(tmpdir(), "marinara-chat-assets-avatars-"));
const envKeys = ["DATA_DIR", "FILE_STORAGE_DIR", "MARINARA_FILE_STORAGE_DIR", "NODE_ENV", "MARINARA_LITE"] as const;
const previousEnv = envKeys.map((key) => [key, process.env[key]] as const);
let app: { close(): Promise<void>; ready(): Promise<unknown>; inject(options: object): Promise<any> } | null = null;

try {
  process.env.DATA_DIR = dataDir;
  process.env.FILE_STORAGE_DIR = join(dataDir, "file-storage");
  process.env.MARINARA_FILE_STORAGE_DIR = process.env.FILE_STORAGE_DIR;
  process.env.NODE_ENV = "test";
  process.env.MARINARA_LITE = "true";

  const [{ buildApp }, { getDB }, { characters }] = await Promise.all([
    import("../../../packages/server/src/app.js"),
    import("../../../packages/server/src/db/connection.js"),
    import("../../../packages/server/src/db/schema/index.js"),
  ]);
  app = await buildApp();
  await app.ready();
  const db = await getDB();

  const timestamp = new Date().toISOString();
  const insertCard = (id: string, name: string, avatarPath: string | null) =>
    db.insert(characters).values({
      id,
      data: JSON.stringify(characterDataSchema.parse({ name })),
      comment: "",
      avatarPath,
      spriteFolderPath: null,
      library: "character",
      createdAt: timestamp,
      updatedAt: timestamp,
    });
  await insertCard("avatar-owner", "Harlan", "/api/avatars/file/harlan.png");
  await insertCard("no-avatar", "Blank", null);

  const created = await app.inject({
    method: "POST",
    url: "/api/chats",
    payload: { name: "Harbor talk", mode: "conversation", characterIds: ["avatar-owner", "no-avatar"] },
  });
  assert.equal(created.statusCode < 300, true, created.body);
  const chatId = created.json().id as string;

  const response = await app.inject({ method: "GET", url: `/api/gallery/assets/${chatId}` });
  assert.equal(response.statusCode, 200, response.body);
  const assets = response.json() as Array<Record<string, unknown>>;
  const avatars = assets.filter((asset) => asset.kind === "avatar");
  assert.equal(avatars.length, 1, `only the card with an avatar adds one: ${JSON.stringify(assets)}`);
  assert.equal(avatars[0]!.ownerName, "Harlan");
  assert.equal(avatars[0]!.ownerType, "character");
  assert.equal(avatars[0]!.url, "/api/avatars/file/harlan.png");
  assert.equal(avatars[0]!.cardUrl, "/api/avatars/file/harlan.png");

  console.info("chat assets include avatars: OK");
} finally {
  try {
    await app?.close();
  } finally {
    for (const [key, previous] of previousEnv) {
      if (previous === undefined) delete process.env[key];
      else process.env[key] = previous;
    }
    rmSync(dataDir, { recursive: true, force: true });
  }
}
