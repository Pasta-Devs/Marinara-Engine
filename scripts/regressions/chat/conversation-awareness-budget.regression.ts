// Conversation mode's cross-chat awareness block has a fixed budget (~1500 tokens). When a sibling chat's window holds
// more than that, the block must keep the newest messages and drop the oldest, so a question about "last night" sees
// how that exchange ended. It used to fill oldest first and stop at the first line that did not fit. Cut messages
// from an earlier day are replaced by that chat's stored day summary.
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const root = mkdtempSync(join(tmpdir(), "marinara-awareness-budget-"));
process.env.DATA_DIR = root;
process.env.FILE_STORAGE_DIR = join(root, "storage");
process.env.NODE_ENV = "test";
process.env.LOG_LEVEL = "silent";

try {
  const { createFileNativeDB } = await import("../../../packages/server/src/db/file-backed-store.js");
  const { chats, messages } = await import("../../../packages/server/src/db/schema/index.js");
  const { buildAwarenessBlock } =
    await import("../../../packages/server/src/services/conversation/awareness.service.js");

  const timeZone = "UTC";
  const now = new Date();
  const yesterday = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - 1));
  const at = (hour: number, minute: number) =>
    new Date(
      Date.UTC(yesterday.getUTCFullYear(), yesterday.getUTCMonth(), yesterday.getUTCDate(), hour, minute),
    ).toISOString();
  const pad = (value: number) => String(value).padStart(2, "0");
  // Roughly the reported size: 24 messages of ~550 characters.
  const body = (label: string) => `${label} ${"words about the evening and the phone call ".repeat(12)}`.trim();

  const characterNames = new Map([
    ["char-rin", "Rin"],
    ["char-mio", "Mio"],
    ["char-ren", "Ren"],
    ["char-zoe", "Zoe"],
  ]);
  const conversationChat = (id: string, name: string, lastMessageAt: string, characterId = "char-rin") => ({
    id,
    name,
    mode: "conversation",
    characterIds: JSON.stringify([characterId]),
    lastMessageAt,
    createdAt: at(0, 0),
    updatedAt: lastMessageAt,
  });

  const db = await createFileNativeDB();

  {
    // An older sibling chat is stored first, so the character scan reaches it before the busy one.
    await db
      .insert(chats)
      .values([
        conversationChat("chat-old", "Morning check-in", at(7, 30)),
        conversationChat("chat-a", "Chat A", at(23, 0)),
        conversationChat("chat-b", "Chat B", at(16, 48)),
      ]);
    await db
      .insert(messages)
      .values([{ id: "old-1", chatId: "chat-old", role: "user", content: body("OLDCHAT"), createdAt: at(7, 30) }]);

    // Chat B: 24 messages across the day in several bursts (gaps over 30 minutes), 08:02 to 16:48.
    // prettier-ignore
    const times: Array<[number, number]> = [
      [8, 2], [8, 5], [8, 9], [8, 14], [8, 20], [8, 29],
      [10, 0], [10, 4], [10, 11], [10, 15], [10, 22], [10, 30],
      [13, 5], [13, 9], [13, 12], [13, 20], [13, 26], [13, 31],
      [16, 10], [16, 18], [16, 25], [16, 33], [16, 40], [16, 48],
    ];
    await db.insert(messages).values(
      times.map(([hour, minute], index) => ({
        id: `b-${index}`,
        chatId: "chat-b",
        role: index % 2 === 0 ? "user" : "assistant",
        characterId: index % 2 === 0 ? null : "char-rin",
        content: body(`MSG${pad(index)}@${pad(hour)}:${pad(minute)}`),
        createdAt: at(hour, minute),
      })),
    );

    const block = await buildAwarenessBlock(
      db,
      "chat-a",
      ["char-rin"],
      characterNames,
      "Kai",
      "Did you tell your friend about the call last night?",
      1500,
      timeZone,
      "xml",
    );
    assert.ok(block, "a sibling chat with messages in the window produces a block");
    assert.ok(block.length <= 1500 * 4, "the block stays within the unchanged budget");
    assert.match(block, /MSG23@16:48/, "the newest message in the window is kept");
    assert.doesNotMatch(block, /MSG00@08:02/, "the oldest message is the one dropped");
    assert.doesNotMatch(block, /OLDCHAT/, "the busier, more recent chat is filled before an older one");
    assert.ok(block.indexOf("Chat: Chat B") >= 0);

    const kept = [...block.matchAll(/MSG(\d\d)@/g)].map((match) => Number(match[1]));
    assert.ok(kept.length > 1);
    assert.deepEqual(
      kept,
      Array.from({ length: kept.length }, (_, index) => 24 - kept.length + index),
      "kept messages are a contiguous newest run, written oldest to newest",
    );
    // The first kept burst only partly fit: its newest messages stay, its oldest go.
    assert.notEqual(kept[0]! % 6, 0, "a burst that does not fit whole keeps its newest messages");
    // Every burst from an earlier day still opens with its date header.
    const dateHeader = `[${pad(yesterday.getUTCDate())}.${pad(yesterday.getUTCMonth() + 1)}.${yesterday.getUTCFullYear()}]`;
    assert.ok(block.indexOf(dateHeader) >= 0 && block.indexOf(dateHeader) < block.indexOf("MSG"));
  }

  {
    // When everything fits, nothing changes: every chat and message is there, chats ordered newest first.
    await db
      .insert(chats)
      .values([
        conversationChat("mio-old", "Morning check-in", at(7, 30), "char-mio"),
        conversationChat("mio-a", "Chat A", at(23, 0), "char-mio"),
        conversationChat("mio-b", "Chat B", at(16, 48), "char-mio"),
      ]);
    await db.insert(messages).values([
      { id: "mio-old-1", chatId: "mio-old", role: "user", content: "OLDCHAT morning", createdAt: at(7, 30) },
      { id: "mio-b-1", chatId: "mio-b", role: "user", content: "FIRST evening", createdAt: at(16, 40) },
      {
        id: "mio-b-2",
        chatId: "mio-b",
        role: "assistant",
        characterId: "char-mio",
        content: "SECOND evening",
        createdAt: at(16, 48),
      },
    ]);
    const block = await buildAwarenessBlock(
      db,
      "mio-a",
      ["char-mio"],
      characterNames,
      "Kai",
      "What happened last night?",
      1500,
      timeZone,
      "xml",
    );
    assert.ok(block);
    assert.ok(block.indexOf("OLDCHAT") > 0 && block.indexOf("FIRST") > 0 && block.indexOf("SECOND") > 0);
    assert.ok(block.indexOf("FIRST") < block.indexOf("SECOND"), "lines stay chronological");
    assert.ok(block.indexOf("Chat: Chat B") < block.indexOf("Chat: Morning check-in"), "most recent chat first");
  }

  {
    // A burst that crosses midnight and is cut keeps only today's message: no header dated yesterday above it.
    const todayStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
    await db
      .insert(chats)
      .values([
        conversationChat("ren-a", "Chat A", todayStart.toISOString(), "char-ren"),
        conversationChat("ren-b", "Chat B", todayStart.toISOString(), "char-ren"),
      ]);
    await db.insert(messages).values([
      {
        id: "ren-b-1",
        chatId: "ren-b",
        role: "user",
        content: `BEFOREMIDNIGHT ${"late night talk ".repeat(120)}`,
        createdAt: at(23, 59),
      },
      { id: "ren-b-2", chatId: "ren-b", role: "user", content: "AFTERMIDNIGHT", createdAt: todayStart.toISOString() },
    ]);
    const block = await buildAwarenessBlock(
      db,
      "ren-a",
      ["char-ren"],
      characterNames,
      "Kai",
      "What happened last night, and today?",
      300,
      timeZone,
      "xml",
    );
    assert.ok(block);
    assert.match(block, /AFTERMIDNIGHT/);
    assert.doesNotMatch(block, /BEFOREMIDNIGHT/, "the older half of the burst is over the budget");
    const yesterdayHeader = `[${pad(yesterday.getUTCDate())}.${pad(yesterday.getUTCMonth() + 1)}.${yesterday.getUTCFullYear()}]`;
    assert.equal(block.includes(yesterdayHeader), false, "the date header follows the first kept message");
  }

  {
    // Cut messages from an earlier day are stood in for by that chat's stored day summary, above the newest messages.
    const yesterdayKey = `${pad(yesterday.getUTCDate())}.${pad(yesterday.getUTCMonth() + 1)}.${yesterday.getUTCFullYear()}`;
    await db.insert(chats).values([
      conversationChat("zoe-a", "Chat A", at(23, 0), "char-zoe"),
      {
        ...conversationChat("zoe-b", "Chat B", at(16, 48), "char-zoe"),
        // Days start at midnight here, so "yesterday" is the same day by the calendar and by the chat's clock.
        metadata: JSON.stringify({
          dayRolloverHour: 0,
          daySummaries: {
            [yesterdayKey]: { summary: "DAYSUMMARY Kai and Zoe planned the call.", keyDetails: ["call at nine"] },
          },
        }),
      },
    ]);
    await db.insert(messages).values(
      Array.from({ length: 24 }, (_, index) => ({
        id: `zoe-b-${index}`,
        chatId: "zoe-b",
        role: "user",
        content: body(`ZOE${pad(index)}`),
        createdAt: at(8 + Math.floor(index / 3), (index % 3) * 10),
      })),
    );
    const block = await buildAwarenessBlock(
      db,
      "zoe-a",
      ["char-zoe"],
      characterNames,
      "Kai",
      "Did you tell your friend about the call last night?",
      1500,
      timeZone,
      "xml",
    );
    assert.ok(block);
    assert.ok(block.length <= 1500 * 4, "the summary comes out of the same budget");
    assert.ok(block.includes(`[${yesterdayKey}] Summary of that day: DAYSUMMARY`), "the cut day is summarized");
    assert.match(block, /Key details: call at nine/);
    assert.match(block, /ZOE23/, "the newest message is still kept");
    assert.doesNotMatch(block, /ZOE00/);
    assert.ok(block.indexOf("DAYSUMMARY") < block.indexOf("ZOE"), "the summary sits above the kept messages");
  }

  {
    // A window that fits whole gets no summary, even when one is stored.
    const yesterdayKey = `${pad(yesterday.getUTCDate())}.${pad(yesterday.getUTCMonth() + 1)}.${yesterday.getUTCFullYear()}`;
    await db.insert(chats).values([
      conversationChat("ivy-a", "Chat A", at(23, 0), "char-ivy"),
      {
        ...conversationChat("ivy-b", "Chat B", at(16, 48), "char-ivy"),
        metadata: JSON.stringify({
          dayRolloverHour: 0,
          daySummaries: { [yesterdayKey]: { summary: "IVYSUMMARY", keyDetails: [] } },
        }),
      },
    ]);
    await db
      .insert(messages)
      .values([{ id: "ivy-b-1", chatId: "ivy-b", role: "user", content: "IVYMESSAGE", createdAt: at(16, 48) }]);
    const block = await buildAwarenessBlock(
      db,
      "ivy-a",
      ["char-ivy"],
      new Map([["char-ivy", "Ivy"]]),
      "Kai",
      "What happened last night?",
      1500,
      timeZone,
      "xml",
    );
    assert.ok(block);
    assert.match(block, /IVYMESSAGE/);
    assert.doesNotMatch(block, /IVYSUMMARY/);
  }

  await db._fileStore.close();
  console.log("conversation awareness budget keeps the newest messages");
} finally {
  rmSync(root, { recursive: true, force: true });
}
