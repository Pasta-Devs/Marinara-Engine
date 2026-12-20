// The choice on a Roleplay ↔ Conversation link (#11192): links from before it existed get what they behaved as at
// startup, once; after that the old switches no longer change it. A new link starts out of character.
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";

const dir = mkdtempSync(join(tmpdir(), "marinara-linked-in-story-"));
process.env.DATA_DIR = dir;
process.env.FILE_STORAGE_DIR = join(dir, "storage");
process.env.NODE_ENV = "test";
process.env.MARINARA_LITE = "true";
process.env.LOG_LEVEL = "silent";
const requireServer = createRequire(new URL("../../../packages/server/package.json", import.meta.url));
const Fastify = requireServer("fastify") as typeof import("fastify").default;
const { getDB, closeDB } = await import("../../../packages/server/src/db/connection.js");
const { saveLinkedRoleplayChoices } =
  await import("../../../packages/server/src/db/linked-roleplay-in-story-migration.js");
const { chatsRoutes } = await import("../../../packages/server/src/routes/chats.routes.js");
const { createChatsStorage } = await import("../../../packages/server/src/services/storage/chats.storage.js");
const { roleplayLinkIsInWorld } =
  await import("../../../packages/server/src/services/conversation/roleplay-dm-thread.js");

const db = await getDB();
const chats = createChatsStorage(db);
const app = Fastify();
app.decorate("db", db);
await app.register(chatsRoutes, { prefix: "/api/chats" });

try {
  const link = async (
    name: string,
    storyMeta: Record<string, unknown>,
    conversationMeta: Record<string, unknown> = {},
    mode: "roleplay" | "game" = "roleplay",
  ) => {
    const story = (await chats.create({ name: `${name} RP`, mode, characterIds: ["raven"] }))!;
    const conversation = (await chats.create({ name, mode: "conversation", characterIds: ["raven"] }))!;
    await chats.connectChats(story.id, conversation.id);
    await chats.patchMetadata(story.id, storyMeta);
    await chats.patchMetadata(conversation.id, conversationMeta);
    return { story: story.id, conversation: conversation.id };
  };
  const row = async (id: string) => (await chats.getById(id))!;
  const choice = async (id: string, key = "linkedRoleplayInStory") => {
    const { metadata } = await row(id);
    const parsed = typeof metadata === "string" ? JSON.parse(metadata) : metadata;
    return (parsed as Record<string, unknown>)[key];
  };

  const dms = await link("Texts", { roleplayDmCommandsEnabled: true });
  const follows = await link("Follows", {}, { conversationFollowRoleplayTime: true });
  const plain = await link("Plain", {});
  const decided = await link("Decided", { roleplayDmCommandsEnabled: true }, { linkedRoleplayInStory: false });
  const game = await link("Game", {}, { conversationFollowRoleplayTime: true }, "game");
  const scene = await link("Scene", { sceneStatus: "active", roleplayDmCommandsEnabled: true });
  const alone = (await chats.create({ name: "Alone", mode: "conversation", characterIds: ["raven"] }))!;
  const updatedAt = (await row(dms.conversation)).updatedAt;

  assert.deepEqual(await saveLinkedRoleplayChoices(db), { saved: 3, failed: 0 });
  assert.equal(await choice(dms.conversation), true, "Allow character DMs was on");
  assert.equal(await choice(follows.conversation), true, "Follow roleplay time was on");
  assert.equal(await choice(plain.conversation), false);
  assert.equal(await choice(decided.conversation), false, "a choice already there stays");
  assert.equal(await choice(dms.story), undefined, "saved on the Conversation only");
  for (const id of [game.conversation, scene.conversation, alone.id]) assert.equal(await choice(id), undefined);
  assert.equal((await row(dms.conversation)).updatedAt, updatedAt, "the chat list keeps its order");
  assert.deepEqual(await saveLinkedRoleplayChoices(db), { saved: 0, failed: 0 });

  // A choice made while the pass runs (the app is in use after an import) is kept.
  const racing = await link("Racing", {});
  let release = () => {};
  const held = new Promise<void>((resolve) => (release = resolve));
  const picked = chats.patchMetadata(racing.conversation, async () => {
    await held;
    return { linkedRoleplayInStory: true };
  });
  const pass = saveLinkedRoleplayChoices(db);
  await new Promise((resolve) => setTimeout(resolve, 100));
  release();
  await picked;
  assert.deepEqual(await pass, { saved: 0, failed: 0 });
  assert.equal(await choice(racing.conversation), true);

  // From here on the switches only do what their names say, also after the next start.
  await chats.patchMetadata(dms.story, { roleplayDmCommandsEnabled: false });
  await chats.patchMetadata(plain.story, { roleplayDmCommandsEnabled: true });
  await chats.patchMetadata(plain.conversation, { conversationFollowRoleplayTime: true });
  await saveLinkedRoleplayChoices(db);
  assert.equal(roleplayLinkIsInWorld(await row(dms.story), await row(dms.conversation)), true);
  assert.equal(roleplayLinkIsInWorld(await row(plain.story), await row(plain.conversation)), false);

  // A new link starts out of character, from either side and also when the Conversation was in another story before.
  const connect = async (from: string, to: string) => {
    const response = await app.inject({
      method: "POST",
      url: `/api/chats/${from}/connect`,
      payload: { targetChatId: to },
    });
    assert.equal(response.statusCode, 200, response.body);
  };
  await connect(alone.id, plain.story);
  assert.equal(await choice(alone.id), false);
  await chats.patchMetadata(dms.conversation, { linkedRoleplayStateShared: false });
  await connect(plain.story, dms.conversation);
  assert.equal(await choice(dms.conversation), false);
  assert.equal(await choice(dms.conversation, "linkedRoleplayStateShared"), true, "on for another Roleplay (#11206)");
  // Connecting the same two again keeps what was picked.
  await chats.patchMetadata(dms.conversation, { linkedRoleplayInStory: true, linkedRoleplayStateShared: false });
  await connect(dms.conversation, plain.story);
  assert.equal(await choice(dms.conversation), true);
  assert.equal(await choice(dms.conversation, "linkedRoleplayStateShared"), false);
  // A Game link has no choice to save.
  await connect(game.story, game.conversation);
  assert.equal(await choice(game.conversation), undefined);
} finally {
  await app.close();
  await closeDB();
  rmSync(dir, { recursive: true, force: true });
}
console.log("linked-roleplay-in-story: ok");
