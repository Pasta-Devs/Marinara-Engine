/**
 * Characters send pictures already in their Gallery (#10889). The command is opt-in in Conversation and Roleplay:
 * while it is off the prompts are what they were; while it is on each character's described pictures are listed, and
 * a reply's [gallery] attaches the picture it names, once per reply, and only from the sender's own Gallery.
 */
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createRequire } from "node:module";
import { type RegressionCase, runNamedCases } from "../fixtures/named-cases.js";

const dir = mkdtempSync(join(tmpdir(), "marinara-gallery-picture-command-"));
process.env.DATA_DIR = dir;
process.env.FILE_STORAGE_DIR = join(dir, "storage");
process.env.NODE_ENV = "test";
process.env.LOG_LEVEL = "silent";
process.env.MARINARA_LITE = "true";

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
const { saveHiddenCommandAnchor } =
  await import("../../../packages/server/src/routes/generate/hidden-command-anchor.js");
const { handleGalleryPictureCommand } =
  await import("../../../packages/server/src/services/generation/gallery-picture-command.js");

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
const coatDescription = `Alice in a red coat${" with golden buttons".repeat(20)} by the lake`;
const coat = (await picture(alice.id, "coat.png", "2026-01-02T00:00:00.000Z", {
  variantGroupId: "coat",
  variantSelected: 1,
  description: coatDescription,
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

/** Alice sends `id` to swipe `swipeIndex` of a reply, in a pass of its own (as a Continue is). */
function sendAs(messageId: string, id: string, o: { swipeIndex?: number; chats?: typeof chats } = {}) {
  return handleGalleryPictureCommand({
    command: { type: "gallery", id },
    characterId: alice.id,
    messageId,
    swipeIndex: o.swipeIndex ?? 0,
    sent: new Set(),
    nameOf: (characterId) => ({ [alice.id]: "Alice", [bob.id]: "Bob" })[characterId],
    gallery,
    chats: o.chats ?? chats,
  });
}

async function extras(messageId: string) {
  const message = JSON.parse(String((await chats.getMessage(messageId))?.extra ?? "{}"));
  const swipes = (await chats.getSwipes(messageId)).map((swipe) => JSON.parse(String(swipe.extra ?? "{}")));
  return { message, swipes };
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
        `   - ${handle(coat)}: ${coatDescription}`,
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
      assert.match(
        on,
        /   Alice's Gallery:\n.*beach\n.*red coat.* by the lake\n   Bob's Gallery:\n.*Bob holding a guitar/u,
      );
    },
  },
  {
    name: "a [gallery] that names no picture runs nothing but is still hidden; other tags that run nothing stay",
    async run() {
      const read = (text: string) =>
        parseConversationReplyCommands(text, {
          chatId: "chat-gallery",
          chatMeta: { conversationCommandToggles: { gallery: true } },
          charInfo: [{ id: alice.id, name: "Alice" }],
          targetCharId: alice.id,
          speakerAttribution: false,
        });
      const empty = read('Here [gallery: id=""]');
      assert.deepEqual(empty.commands, []);
      assert.equal(empty.text, "Here");
      assert.equal(read('[gallery: id="  "]').text, "", "a blank id is rejected and hidden too");
      for (const text of ['Look [navigate: panel=""]', "Hi\n\n\n\nthere  "])
        assert.equal(read(text).text, text, "a reply without a [gallery] tag comes back as it was");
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
    name: "a reply that was only a [gallery] shows once its picture is attached; a wrong id keeps it hidden",
    async run() {
      const chat = await chats.create({ name: "gallery only", mode: "conversation", characterIds: [alice.id] });
      assert.ok(chat);
      const anchor = async () => {
        const saved = await saveHiddenCommandAnchor(chats, {
          chatId: chat.id,
          targetCharId: alice.id,
          sceneRequest: null,
          conversationCommandContent: `[gallery: id="${handle(beach)}"]`,
          encryptedReasoningItems: undefined,
        });
        assert.ok(saved?.id);
        return saved.id as string;
      };

      const shown = await anchor();
      assert.equal((await extras(shown)).message.hiddenFromUser, true);
      assert.equal(await sendAs(shown, handle(beach)), true);
      const after = await extras(shown);
      assert.equal(after.message.hiddenFromUser, false, "the reply is shown with its picture");
      assert.equal(after.swipes[0].hiddenFromUser, false, "on its swipe too");
      assert.equal(after.message.commandOnly, true, "its command text stays out of view");
      assert.equal(after.message.attachments[0]?.characterGalleryImageId, beach.id);

      const wrong = await anchor();
      assert.equal(await sendAs(wrong, "nope00"), false);
      const kept = await extras(wrong);
      assert.equal(kept.message.hiddenFromUser, true, "nothing was sent, so the reply stays hidden");
      assert.equal(kept.swipes[0].hiddenFromUser, true);
    },
  },
  {
    name: "Continue on a reply that already shows a Gallery picture adds no second one; other attachments stay",
    async run() {
      const messageId = await aliceMessage();
      assert.equal(await sendAs(messageId, handle(beach)), true);
      // Continue is a new pass over the same reply and swipe, with its own empty record of sent pictures.
      assert.equal(await sendAs(messageId, handle(coat)), false, "one picture per reply across Continue");
      const pictures = await attachments(messageId);
      assert.deepEqual(
        pictures.message.map((item: { characterGalleryImageId?: string }) => item.characterGalleryImageId),
        [beach.id],
      );
      assert.deepEqual(pictures.swipe, pictures.message);

      // A selfie is not a Gallery picture: the reply still gets one, and keeps the selfie.
      const selfie = { type: "image", url: "/api/gallery/file/chat/selfie.png", galleryId: "selfie-1" };
      const withSelfie = await aliceMessage();
      await chats.appendSwipeAttachment(withSelfie, 0, selfie);
      await chats.appendMessageAttachment(withSelfie, selfie);
      assert.equal(await sendAs(withSelfie, handle(beach)), true);
      const both = await attachments(withSelfie);
      assert.deepEqual(both.message[0], selfie);
      assert.equal(both.message[1]?.characterGalleryImageId, beach.id);
      assert.deepEqual(both.swipe, both.message);

      // Each copy keeps what only it holds: a selfie saved on the shown swipe alone stays there.
      const swipeOnly = await aliceMessage();
      await chats.appendSwipeAttachment(swipeOnly, 0, selfie);
      assert.equal(await sendAs(swipeOnly, handle(beach)), true);
      const kept = await attachments(swipeOnly);
      assert.deepEqual(kept.swipe[0], selfie, "the swipe keeps its own selfie");
      assert.equal(kept.swipe[1]?.characterGalleryImageId, beach.id);
      assert.equal(kept.message[0]?.characterGalleryImageId, beach.id);
    },
  },
  {
    name: "the picture stays on its swipe when the player switches swipes as it is saved, and a hidden swipe gets it unseen",
    async run() {
      const messageId = await aliceMessage();
      await chats.addSwipe(messageId, "Another take");
      await chats.setActiveSwipe(messageId, 0);
      // The player picks the other swipe right after the first write the command makes.
      let switched = false;
      const switching = new Proxy(chats, {
        get(target, key, receiver) {
          const value = Reflect.get(target, key, receiver);
          if (typeof value !== "function") return value;
          return async (...args: unknown[]) => {
            const result = await value.apply(target, args);
            if (!switched && !String(key).startsWith("get")) {
              switched = true;
              await target.setActiveSwipe(messageId, 1);
            }
            return result;
          };
        },
      });
      assert.equal(await sendAs(messageId, handle(beach), { chats: switching }), true);
      assert.ok(switched);
      const away = await extras(messageId);
      assert.equal(away.swipes[0].attachments?.[0]?.characterGalleryImageId, beach.id, "swipe 0 keeps it");
      assert.equal(away.message.attachments, undefined, "the shown swipe has none");
      await chats.setActiveSwipe(messageId, 0);
      assert.equal((await extras(messageId)).message.attachments?.[0]?.characterGalleryImageId, beach.id);

      // Sent to a swipe that is not shown: that swipe gets it, and the shown swipe and its message are untouched.
      const hidden = await aliceMessage();
      await chats.addSwipe(hidden, "Shown take");
      const before = await extras(hidden);
      assert.equal(await sendAs(hidden, handle(beach), { swipeIndex: 0 }), true);
      const later = await extras(hidden);
      assert.equal((await chats.getMessage(hidden))?.activeSwipeIndex, 1, "the shown swipe is still the shown one");
      assert.deepEqual(later.message, before.message);
      assert.deepEqual(later.swipes[1], before.swipes[1]);
      assert.equal(later.swipes[0].attachments?.[0]?.characterGalleryImageId, beach.id);
    },
  },
  {
    name: "Peek Prompt in a merged Roleplay offers only the active characters' Galleries, as generation does",
    async run() {
      const requireServer = createRequire(new URL("../../../packages/server/package.json", import.meta.url));
      const Fastify = requireServer("fastify") as typeof import("fastify").default;
      const { generateRoutes } = await import("../../../packages/server/src/routes/generate.routes.js");
      const { createConnectionsStorage } =
        await import("../../../packages/server/src/services/storage/connections.storage.js");
      const app = Fastify();
      app.decorate("db", db);
      app.decorate("activeGenerations", new Map());
      await app.register(generateRoutes, { prefix: "/api/generate" });
      try {
        const connection = await createConnectionsStorage(db).create({
          name: "Gallery fixture",
          provider: "custom",
          model: "fixture",
          apiKey: "fixture",
          baseUrl: "http://127.0.0.1:9/v1",
          maxContext: 32768,
          maxTokensOverride: 256,
        });
        assert.ok(connection);
        const chat = await chats.create({
          name: "gallery roleplay",
          mode: "roleplay",
          characterIds: [alice.id, bob.id],
          connectionId: connection.id,
        });
        assert.ok(chat);
        await chats.patchMetadata(chat.id, {
          enableAgents: false,
          enableTools: false,
          enableMemoryRecall: false,
          groupChatMode: "merged",
          roleplayCommandsEnabled: true,
          roleplayCommandToggles: { gallery: true },
        });
        await chats.createMessage({
          chatId: chat.id,
          role: "assistant",
          characterId: alice.id,
          content: "Welcome in.",
        });
        const preview = async () => {
          const response = await app.inject({
            method: "POST",
            url: "/api/generate/dryRun",
            payload: { chatId: chat.id, returnPrompt: true },
          });
          assert.equal(response.statusCode, 200, response.body);
          return JSON.stringify(response.json().prompt.messages);
        };
        const both = await preview();
        assert.match(both, /Alice's Gallery:/u);
        assert.match(both, /Bob's Gallery:/u);

        await chats.patchMetadata(chat.id, { inactiveCharacterIds: [bob.id] });
        const aliceOnly = await preview();
        assert.match(aliceOnly, /Alice's Gallery:/u);
        assert.doesNotMatch(aliceOnly, /Bob's Gallery|Bob holding a guitar/u, "Bob is not active this turn");
      } finally {
        await app.close();
      }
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
