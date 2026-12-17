// Awareness reads other chats as what happened in them (#10961): members and senders named from the library instead
// of "Unknown", a Merged group reply one line per speaker, the "From <roleplay>" card and "Passed to" as events, and
// rows hidden with `/hide N Name` from a reading character left out.
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const root = mkdtempSync(join(tmpdir(), "marinara-awareness-events-"));
process.env.DATA_DIR = root;
process.env.FILE_STORAGE_DIR = join(root, "storage");
process.env.NODE_ENV = "test";
process.env.LOG_LEVEL = "silent";

try {
  const { createFileNativeDB } = await import("../../../packages/server/src/db/file-backed-store.js");
  const { chats, messages, characters } = await import("../../../packages/server/src/db/schema/index.js");
  const { buildAwarenessBlock } =
    await import("../../../packages/server/src/services/conversation/awareness.service.js");

  const db = await createFileNativeDB();
  const minutesAgo = (minutes: number) => new Date(Date.now() - minutes * 60_000).toISOString();
  await db.insert(characters).values(
    [
      ["char-jessica", "Jessica"],
      ["char-mia", "Mia"],
      ["char-raven", "Raven"],
    ].map(([id, name]) => ({
      id: id!,
      data: JSON.stringify({ name }),
      createdAt: minutesAgo(60),
      updatedAt: minutesAgo(60),
    })),
  );
  const chat = (id: string, name: string, characterIds: string[]) => ({
    id,
    name,
    mode: "conversation",
    characterIds: JSON.stringify(characterIds),
    createdAt: minutesAgo(50),
    updatedAt: minutesAgo(1),
  });
  await db
    .insert(chats)
    .values([
      chat("galchat", "GalChat", ["char-jessica", "char-mia"]),
      chat("raven-dm", "DM with Jessica", ["char-jessica"]),
    ]);
  await db.insert(messages).values([
    {
      id: "card",
      chatId: "galchat",
      role: "system",
      characterId: null,
      content: "The rain eases as Ylli steps out.",
      extra: JSON.stringify({ roleplayDmContext: { sourceChatId: "rp", sourceChatName: "rp test chat 1" } }),
      createdAt: minutesAgo(10),
    },
    {
      id: "u1",
      chatId: "galchat",
      role: "user",
      characterId: null,
      content: "anyone up for drinks?",
      createdAt: minutesAgo(9),
    },
    {
      id: "merged",
      chatId: "galchat",
      role: "assistant",
      characterId: "char-jessica",
      content: "Jessica: count me in!\nMia: only if Jessica pays",
      extra: JSON.stringify({
        sentInfluences: [
          { influenceId: "i1", targetChatId: "rp", targetChatName: "rp test chat 1", content: "Drinks at nine." },
        ],
      }),
      createdAt: minutesAgo(8),
    },
    {
      id: "hidden",
      chatId: "galchat",
      role: "user",
      characterId: null,
      content: "SECRET for Mia only",
      extra: JSON.stringify({ hiddenFromAICharacterIds: ["char-jessica"] }),
      createdAt: minutesAgo(7),
    },
  ]);

  // Read from Jessica's other chat, whose own cast is only Jessica: Mia's name comes from the library.
  const block = await buildAwarenessBlock(
    db,
    "raven-dm",
    ["char-jessica"],
    new Map([["char-jessica", "Jessica"]]),
    "Ylli",
    "",
    1500,
    "UTC",
    "xml",
  );
  assert.ok(block);
  assert.doesNotMatch(block, /Unknown/, block);
  assert.match(block, /Chat: GalChat \(Jessica, Mia, Ylli\)/);
  assert.match(block, /\] \(From the roleplay "rp test chat 1": The rain eases as Ylli steps out\.\)/);
  assert.match(
    block,
    /\] Jessica: count me in!\n\s*Mia: only if Jessica pays\n\s*\(Passed to "rp test chat 1": Drinks at nine\.\)/,
  );
  assert.doesNotMatch(block, /SECRET/, "hidden from Jessica with /hide");

  await db._fileStore.close();
  console.log("conversation awareness reads other chats as events");
} finally {
  rmSync(root, { recursive: true, force: true });
}
