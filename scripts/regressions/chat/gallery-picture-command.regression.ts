/**
 * Characters send pictures already in their Gallery (#10889). The command is opt-in in Conversation and Roleplay:
 * while it is off the prompts are what they were; while it is on each character's described pictures are listed, and
 * a reply's [gallery] attaches the picture it names, once per reply, and only from the sender's own Gallery.
 */
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { type RegressionCase, runNamedCases } from "../fixtures/named-cases.js";

const dir = mkdtempSync(join(tmpdir(), "marinara-gallery-picture-command-"));
process.env.DATA_DIR = dir;
process.env.FILE_STORAGE_DIR = join(dir, "storage");
process.env.NODE_ENV = "test";
process.env.LOG_LEVEL = "silent";

const { characterDataSchema } = await import("../../../packages/shared/dist/index.js");
const { getDB, closeDB } = await import("../../../packages/server/src/db/connection.js");
const { createChatsStorage } = await import("../../../packages/server/src/services/storage/chats.storage.js");
const { createCharactersStorage } = await import("../../../packages/server/src/services/storage/characters.storage.js");
const { createCharacterGalleryStorage } =
  await import("../../../packages/server/src/services/storage/character-gallery.storage.js");
const { buildConversationCommandsReminder } =
  await import("../../../packages/server/src/services/generation/conversation-command-runtime.js");
const { buildRoleplayCommandsReminder, parseRoleplayCommands } =
  await import("../../../packages/server/src/services/generation/roleplay-commands.js");
const { parseConversationReplyCommands } =
  await import("../../../packages/server/src/routes/generate/reply-commands.js");
const { appendSentMediaNotes } =
  await import("../../../packages/server/src/routes/generate/conversation-prompt-formatting.js");

const db = await getDB();
const chats = createChatsStorage(db);
const characters = createCharactersStorage(db);
const gallery = createCharacterGalleryStorage(db);

const alice = await characters.create(characterDataSchema.parse({ name: "Alice" }));
const bob = await characters.create(characterDataSchema.parse({ name: "Bob" }));
const picture = (
  characterId: string,
  file: string,
  createdAt: string,
  extra: Partial<Parameters<typeof gallery.create>[0]> = {},
) => gallery.create({ characterId, filePath: `characters/${characterId}/${file}`, createdAt, ...extra });
const beach = (await picture(alice.id, "beach.png", "2026-01-03T00:00:00.000Z", {
  description: "Alice smiling on a sunny beach",
}))!;
await picture(alice.id, "plain.png", "2026-01-04T00:00:00.000Z");
await picture(alice.id, "wave.png", "2026-01-05T00:00:00.000Z", { customKind: "sticker", description: "a wave" });
const oldCoat = (await picture(alice.id, "coat-old.png", "2026-01-01T00:00:00.000Z", {
  variantGroupId: "coat",
  description: "an older coat version",
}))!;
const coat = (await picture(alice.id, "coat.png", "2026-01-02T00:00:00.000Z", {
  variantGroupId: "coat",
  variantSelected: 1,
  description: "Alice in a red coat",
}))!;
const guitar = (await picture(bob.id, "guitar.png", "2026-01-02T00:00:00.000Z", {
  description: "Bob holding a guitar",
}))!;
const handle = (row: { id: string }) => row.id.slice(0, 6);

function conversationReminder(characterIds: string[], toggles: Record<string, boolean>) {
  return buildConversationCommandsReminder({
    enabled: true,
    chatMode: "conversation",
    chatMeta: { conversationCommandToggles: toggles },
    characterIds,
    personaName: "Romu",
    chatId: "chat-gallery",
    musicPlayerEnabled: false,
    chats: { list: async () => [] },
    chars: characters,
    agentsStore: {} as never,
    db,
    wrapFormat: "none",
    resolvePromptMacros: (value: string) => value,
  });
}

const galleryLine =
  '- [gallery: id="picture id"] - you send a picture that is already in your own Gallery, chosen from the list below by its description. Use this when the user asks for a photo or pic and one fits, or when sharing one genuinely fits the moment. Send at most one per message, and none when nothing fits.';

function roleplayReminder(toggles: Record<string, boolean>, offers: unknown) {
  return buildRoleplayCommandsReminder({
    metadata: { roleplayCommandsEnabled: true, roleplayCommandToggles: toggles },
    privateAvailable: true,
    availableAgentIds: new Set(),
    format: "none",
    characterNames: ["Alice"],
    characterId: alice.id,
    gallery: offers as never,
  });
}

async function aliceMessage() {
  const chat = await chats.create({ name: "gallery", mode: "conversation", characterIds: [alice.id, bob.id] });
  assert.ok(chat);
  const message = await chats.createMessage({
    chatId: chat.id,
    role: "assistant",
    characterId: alice.id,
    content: "Here you go!",
  });
  assert.ok(message);
  return message.id as string;
}

async function attachments(messageId: string) {
  const extra = JSON.parse(String((await chats.getMessage(messageId))?.extra ?? "{}"));
  const [swipe] = await chats.getSwipes(messageId);
  return { message: extra.attachments ?? [], swipe: JSON.parse(String(swipe?.extra ?? "{}")).attachments ?? [] };
}

const cases: RegressionCase[] = [
  {
    name: "off by default: the Conversation commands prompt has no Gallery block",
    async run() {
      const off = await conversationReminder([alice.id], {});
      assert.ok(off);
      assert.doesNotMatch(off, /gallery/iu);
      assert.equal(await conversationReminder([alice.id], { gallery: false }), off);
    },
  },
  {
    name: "on: the prompt lists the character's described pictures and only adds that block",
    async run() {
      const off = (await conversationReminder([alice.id], {}))!;
      const on = (await conversationReminder([alice.id], { gallery: true }))!;
      const block = [
        galleryLine,
        "   Your Gallery:",
        `   - ${handle(beach)}: Alice smiling on a sunny beach`,
        `   - ${handle(coat)}: Alice in a red coat`,
        "",
      ].join("\n");
      assert.ok(on.includes(block), on);
      // No undescribed picture, sticker or unselected version is offered.
      assert.doesNotMatch(on, /plain|a wave|older coat/u);
      assert.equal(on.replace(`${block}\n`, ""), off, "everything else in the prompt is unchanged");
    },
  },
  {
    name: "on, in a group: each character's own Gallery is listed under its name",
    async run() {
      const on = (await conversationReminder([alice.id, bob.id], { gallery: true }))!;
      assert.match(on, /   Alice's Gallery:\n.*beach\n.*red coat\n   Bob's Gallery:\n.*Bob holding a guitar/u);
    },
  },
  {
    name: "a reply's [gallery] is read and hidden only while the command is on",
    async run() {
      const read = (toggles: Record<string, boolean>) =>
        parseConversationReplyCommands(`Here you go! [gallery: id="${handle(beach)}"]`, {
          chatId: "chat-gallery",
          chatMeta: { conversationCommandToggles: toggles },
          charInfo: [{ id: alice.id, name: "Alice" }],
          targetCharId: alice.id,
          speakerAttribution: false,
        });
      const on = read({ gallery: true });
      assert.deepEqual(on.commands, [{ type: "gallery", id: handle(beach) }]);
      assert.equal(on.text, "Here you go!");
      assert.deepEqual(read({}).commands, [], "off: nothing runs");
    },
  },
  {
    name: "the named picture is attached to the reply once; invalid and other characters' ids attach nothing",
    async run() {
      const { handleGalleryPictureCommand } =
        await import("../../../packages/server/src/services/generation/gallery-picture-command.js");
      const sent = new Set<string>();
      const send = (messageId: string, id: string, ownerIds?: string[]) =>
        handleGalleryPictureCommand({
          command: { type: "gallery", id, ...(ownerIds ? { ownerIds } : {}) },
          characterId: alice.id,
          messageId,
          swipeIndex: 0,
          sent,
          nameOf: (characterId) => ({ [alice.id]: "Alice", [bob.id]: "Bob" })[characterId],
          gallery,
          chats,
        });

      const invalid = await aliceMessage();
      assert.equal(await send(invalid, "nope00"), false);
      assert.equal(await send(invalid, handle(guitar)), false, "Bob's picture is not Alice's to send");
      assert.equal(await send(invalid, handle(oldCoat)), false, "an unselected version is not offered");
      assert.deepEqual(await attachments(invalid), { message: [], swipe: [] });

      const messageId = await aliceMessage();
      assert.equal(await send(messageId, handle(beach)), true);
      assert.equal(await send(messageId, handle(coat)), false, "one picture per reply");
      const expected = {
        type: "image",
        url: `/api/characters/${encodeURIComponent(alice.id)}/gallery/file/beach.png`,
        filename: "gallery_alice.png",
        characterName: "Alice",
        description: "Alice smiling on a sunny beach",
        characterGalleryImageId: beach.id,
      };
      assert.deepEqual(await attachments(messageId), { message: [expected], swipe: [expected] });

      // A Roleplay reply that speaks for both characters may show either one's picture.
      const roleplay = await aliceMessage();
      assert.equal(await send(roleplay, handle(guitar), [alice.id, bob.id]), true);
      assert.equal((await attachments(roleplay)).message[0]?.characterGalleryImageId, guitar.id);
    },
  },
  {
    name: "history notes the sent picture so the next reply knows what went out",
    async run() {
      assert.equal(
        appendSentMediaNotes("Here you go!", [
          {
            type: "image",
            url: "/api/characters/a/gallery/file/beach.png",
            characterName: "Alice",
            description: "Alice smiling on a sunny beach",
            characterGalleryImageId: beach.id,
          },
        ]),
        "Here you go!\n[Alice sent a picture from their Gallery: Alice smiling on a sunny beach]",
      );
    },
  },
  {
    name: "Roleplay: the list is offered only while the command is on, and [gallery] is read and hidden",
    async run() {
      const offers = [
        {
          owner: { id: alice.id, name: "Alice" },
          pictures: [{ handle: handle(beach), description: "Alice smiling on a sunny beach", row: beach }],
        },
      ];
      const off = roleplayReminder({ document: true }, offers);
      assert.doesNotMatch(off, /gallery/iu);
      assert.equal(
        off,
        roleplayReminder({ document: true }, []),
        "off: the prompt is the same with or without pictures",
      );
      const on = roleplayReminder({ document: true, gallery: true }, offers);
      assert.ok(
        on.includes(
          [
            '- [gallery: id="picture id"] shows the user a picture that is already in a character\'s Gallery, chosen from the list below by its description. Use it when a listed picture fits the moment, at most once per reply.',
            "  Alice's Gallery:",
            `  - ${handle(beach)}: Alice smiling on a sunny beach`,
          ].join("\n"),
        ),
        on,
      );
      assert.equal(roleplayReminder({ gallery: true }, []), "", "no pictures to offer: no command");

      const parsed = parseRoleplayCommands(`She holds up her phone. [gallery: id="${handle(beach)}"]`);
      assert.deepEqual(parsed.commands, [{ type: "gallery", id: handle(beach) }]);
      assert.equal(parsed.content.trim(), "She holds up her phone.");
    },
  },
];

try {
  await runNamedCases(cases);
} finally {
  await closeDB();
  rmSync(dir, { recursive: true, force: true });
}
