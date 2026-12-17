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
// The server's own day is UTC here, for the legacy-key case.
process.env.TZ = "UTC";

try {
  const { createFileNativeDB } = await import("../../../packages/server/src/db/file-backed-store.js");
  const { chats, messages } = await import("../../../packages/server/src/db/schema/index.js");
  const { buildAwarenessBlock, formatAwarenessContextBlock, formatAwarenessConversationBlock } =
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

  const dayKeyAt = (daysAgo: number, timeZone: string) =>
    new Intl.DateTimeFormat("en-GB", { timeZone, day: "2-digit", month: "2-digit", year: "numeric" })
      .format(new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - daysAgo, 1)))
      .replace(/\//g, ".");

  {
    // Summaries are keyed by the sibling chat's own timezone. 01:00 UTC is still the evening before in Los Angeles.
    const laKey = dayKeyAt(2, "America/Los_Angeles");
    await db.insert(chats).values([
      conversationChat("tz-a", "Chat A", at(23, 0), "char-tz"),
      {
        ...conversationChat("tz-b", "Chat B", at(12, 0), "char-tz"),
        metadata: JSON.stringify({
          conversationTimeZone: "America/Los_Angeles",
          dayRolloverHour: 0,
          daySummaries: { [laKey]: { summary: "LASUMMARY", keyDetails: [] } },
        }),
      },
    ]);
    const twoDaysAgo = (minute: number) =>
      new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - 2, 1, minute)).toISOString();
    await db.insert(messages).values([
      { id: "tz-b-old", chatId: "tz-b", role: "user", content: body("TZOLD").repeat(4), createdAt: twoDaysAgo(0) },
      ...Array.from({ length: 10 }, (_, index) => ({
        id: `tz-b-${index}`,
        chatId: "tz-b",
        role: "user",
        content: body(`TZ${pad(index)}`),
        createdAt: at(9, index * 3),
      })),
    ]);
    const block = await buildAwarenessBlock(
      db,
      "tz-a",
      ["char-tz"],
      new Map([["char-tz", "Tess"]]),
      "Kai",
      "What happened last week?",
      1500,
      timeZone,
      "xml",
    );
    assert.ok(block);
    assert.doesNotMatch(block, /TZOLD/);
    assert.ok(block.includes(`[${laKey}] Summary of that day: LASUMMARY`), "the sibling's own day key is used");
  }

  {
    // A long newest message leaves little room. The summaries that fit are for the newest cut days, never for a day
    // whose messages are all kept, and the newest message is kept.
    const summaries: Record<string, { summary: string; keyDetails: string[] }> = {};
    const lengths = [500, 55, 55, 55, 55, 55, 5318];
    const rows = lengths.map((length, index) => {
      const daysAgo = lengths.length - index;
      summaries[dayKeyAt(daysAgo, "UTC")] = { summary: `STEP${index} ${"s".repeat(70)}`, keyDetails: [] };
      return {
        id: `step-b-${index}`,
        chatId: "step-b",
        role: "user",
        content: `DAY${index} ${"x".repeat(length)}`,
        createdAt: new Date(
          Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - daysAgo, 12),
        ).toISOString(),
      };
    });
    await db.insert(chats).values([
      conversationChat("step-a", "Chat A", at(23, 0), "char-step"),
      {
        ...conversationChat("step-b", "X", rows[rows.length - 1]!.createdAt, "char-step"),
        metadata: JSON.stringify({ dayRolloverHour: 0, daySummaries: summaries }),
      },
    ]);
    await db.insert(messages).values(rows);
    const block = await buildAwarenessBlock(
      db,
      "step-a",
      ["char-step"],
      new Map([["char-step", "R"]]),
      "K",
      "What happened last week?",
      1500,
      timeZone,
      "xml",
    );
    assert.ok(block);
    assert.ok(block.length <= 1500 * 4);
    assert.match(block, /DAY6 /, "the newest message is kept");
    const cutDays = lengths.map((_, index) => index).filter((index) => !block.includes(`DAY${index} `));
    const summarized = lengths.map((_, index) => index).filter((index) => block.includes(`STEP${index} `));
    assert.ok(cutDays.length > 0 && summarized.length > 0);
    assert.ok(
      summarized.every((index) => cutDays.includes(index)),
      "only cut days are summarized",
    );
    assert.ok(summarized.includes(Math.max(...cutDays)), "the newest cut day gets its summary first");
    assert.deepEqual(
      summarized,
      cutDays.slice(cutDays.length - summarized.length),
      "summaries cover the newest cut days without gaps",
    );
  }

  {
    // Short summaries can leave room for a whole day the reserved fill cut. That day comes back without its summary.
    const days = [
      { daysAgo: 3, label: "BIGDAY", length: 7000 },
      { daysAgo: 2, label: "MIDDAY", length: 1000 },
      { daysAgo: 1, label: "LASTDAY", length: 3500 },
    ];
    const summaries: Record<string, { summary: string; keyDetails: string[] }> = {};
    for (const day of days) summaries[dayKeyAt(day.daysAgo, "UTC")] = { summary: `SUM-${day.label}`, keyDetails: [] };
    await db.insert(chats).values([
      conversationChat("back-a", "Chat A", at(23, 0), "char-back"),
      {
        ...conversationChat("back-b", "Y", at(12, 0), "char-back"),
        metadata: JSON.stringify({ dayRolloverHour: 0, daySummaries: summaries }),
      },
    ]);
    await db.insert(messages).values(
      days.map((day) => ({
        id: `back-b-${day.label}`,
        chatId: "back-b",
        role: "user",
        content: `${day.label} ${"x".repeat(day.length)}`,
        createdAt: new Date(
          Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - day.daysAgo, 12),
        ).toISOString(),
      })),
    );
    const block = await buildAwarenessBlock(
      db,
      "back-a",
      ["char-back"],
      new Map([["char-back", "B"]]),
      "K",
      "What happened recently?",
      1500,
      timeZone,
      "xml",
    );
    assert.ok(block);
    assert.ok(block.length <= 1500 * 4);
    assert.match(block, /LASTDAY /);
    assert.match(block, /MIDDAY /, "the middle day fits again once the summaries are written");
    assert.doesNotMatch(block, /SUM-MIDDAY/, "a day whose messages are all kept has no summary");
    assert.match(block, /SUM-BIGDAY/, "the day still cut keeps its summary");
  }

  {
    // A newest message that leaves only about 200 characters still leaves room for a short summary.
    const oldKey = dayKeyAt(2, "UTC");
    const newKey = dayKeyAt(1, "UTC");
    const newAt = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - 1, 12)).toISOString();
    const chatHeader = "Chat: Z (Zed, K)";
    const base = formatAwarenessContextBlock(
      [formatAwarenessConversationBlock([chatHeader, `[${newKey}]`, "[12:00] K: NEWEST "], "xml")],
      "xml",
    ).length;
    const newestLength = 1500 * 4 - base - 200;
    await db.insert(chats).values([
      conversationChat("min-a", "Chat A", at(23, 0), "char-min"),
      {
        ...conversationChat("min-b", "Z", newAt, "char-min"),
        metadata: JSON.stringify({
          dayRolloverHour: 0,
          daySummaries: { [oldKey]: { summary: "MINSUMMARY of the day before", keyDetails: [] } },
        }),
      },
    ]);
    await db.insert(messages).values([
      {
        id: "min-b-old",
        chatId: "min-b",
        role: "user",
        content: `OLDMESSAGE ${"o".repeat(400)}`,
        createdAt: new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - 2, 12)).toISOString(),
      },
      {
        id: "min-b-new",
        chatId: "min-b",
        role: "user",
        content: `NEWEST ${"n".repeat(newestLength)}`,
        createdAt: newAt,
      },
    ]);
    const block = await buildAwarenessBlock(
      db,
      "min-a",
      ["char-min"],
      new Map([["char-min", "Zed"]]),
      "K",
      "What happened recently?",
      1500,
      timeZone,
      "xml",
    );
    assert.ok(block);
    assert.ok(block.length <= 1500 * 4);
    assert.match(block, /NEWEST /);
    assert.doesNotMatch(block, /OLDMESSAGE/);
    assert.match(block, /MINSUMMARY/, "a short summary still fits beside a long newest message");
  }

  const noonDaysAgo = (daysAgo: number) =>
    new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - daysAgo, 12)).toISOString();
  const seedChat = async (
    character: string,
    summaries: Record<string, { summary: string; keyDetails: string[] }>,
    rows: Array<{ label: string; content: string; createdAt: string; extra?: string }>,
    extraMetadata: Record<string, unknown> = {},
  ) => {
    await db.insert(chats).values([
      conversationChat(`${character}-a`, "Chat A", at(23, 0), character),
      {
        ...conversationChat(`${character}-b`, "X", rows[rows.length - 1]!.createdAt, character),
        metadata: JSON.stringify({ dayRolloverHour: 0, daySummaries: summaries, ...extraMetadata }),
      },
    ]);
    await db.insert(messages).values(
      rows.map((row) => ({
        id: `${character}-${row.label}`,
        chatId: `${character}-b`,
        role: "user",
        content: row.content,
        createdAt: row.createdAt,
        ...(row.extra ? { extra: row.extra } : {}),
      })),
    );
    return buildAwarenessBlock(
      db,
      `${character}-a`,
      [character],
      new Map([[character, "R"]]),
      "K",
      "What happened last week?",
      1500,
      timeZone,
      "xml",
    );
  };

  {
    // A day with a message hidden from the reading character (/hide N Name) gets no summary: the summary was written
    // from the whole day and would tell it what the hide keeps out (#10961). The other cut days keep theirs.
    const block = await seedChat(
      "char-hide",
      {
        [dayKeyAt(3, "UTC")]: { summary: "HIDDENDAYSUM", keyDetails: [] },
        [dayKeyAt(2, "UTC")]: { summary: "OPENDAYSUM", keyDetails: [] },
      },
      [
        {
          label: "secret",
          content: `SECRET ${"s".repeat(300)}`,
          createdAt: noonDaysAgo(3),
          extra: JSON.stringify({ hiddenFromAICharacterIds: ["char-hide"] }),
        },
        { label: "d3", content: `D3 ${"x".repeat(1500)}`, createdAt: noonDaysAgo(3) },
        { label: "d2", content: `D2 ${"y".repeat(1500)}`, createdAt: noonDaysAgo(2) },
        { label: "top", content: `TOP ${"z".repeat(1500 * 3)}`, createdAt: noonDaysAgo(1) },
      ],
    );
    assert.ok(block);
    assert.match(block, /TOP /);
    assert.doesNotMatch(block, /SECRET|HIDDENDAYSUM/, "the hidden message's day is not summarized for its reader");
    assert.match(block, /OPENDAYSUM/, "a cut day without a hide keeps its summary");
  }

  {
    // The newest message leaves only about 150 characters, over a week of cut days. The room for a summary is
    // measured from the lines actually written, not set aside per day, so a short one still fits.
    const lead = formatAwarenessContextBlock(
      [formatAwarenessConversationBlock(["Chat: X (R, K)", `[${dayKeyAt(1, "UTC")}]`, "[12:00] K: TOP "], "xml")],
      "xml",
    ).length;
    const block = await seedChat(
      "char-tight",
      { [dayKeyAt(7, "UTC")]: { summary: `TIGHTSUM ${"t".repeat(54)}`, keyDetails: [] } },
      [
        { label: "old", content: `OLDEST ${"o".repeat(300)}`, createdAt: noonDaysAgo(7) },
        ...Array.from({ length: 5 }, (_, i) => ({
          label: `d${i}`,
          content: `D${i} ${"y".repeat(300)}`,
          createdAt: noonDaysAgo(6 - i),
        })),
        { label: "top", content: `TOP ${"z".repeat(1500 * 4 - lead - 150)}`, createdAt: noonDaysAgo(1) },
      ],
    );
    assert.ok(block);
    assert.doesNotMatch(block, /OLDEST/);
    assert.match(block, /TOP /);
    assert.match(block, /TIGHTSUM/, "the room is measured from the lines actually written");
  }

  {
    // A long summary for a day that turns out to fit whole never takes the room of the days that are cut.
    const block = await seedChat(
      "char-pack",
      {
        [dayKeyAt(4, "UTC")]: { summary: "PACKSUM-A", keyDetails: [] },
        [dayKeyAt(3, "UTC")]: { summary: "PACKSUM-B", keyDetails: [] },
        [dayKeyAt(2, "UTC")]: { summary: `PACKSUM-C ${"c".repeat(1200)}`, keyDetails: [] },
      },
      [
        { label: "a", content: `PACKA ${"a".repeat(7000)}`, createdAt: noonDaysAgo(4) },
        { label: "b", content: `PACKB ${"b".repeat(200)}`, createdAt: noonDaysAgo(3) },
        { label: "c", content: `PACKC ${"c".repeat(200)}`, createdAt: noonDaysAgo(2) },
        { label: "d", content: `PACKD ${"d".repeat(4728)}`, createdAt: noonDaysAgo(1) },
      ],
    );
    assert.ok(block);
    assert.ok(block.length <= 1500 * 4);
    for (const kept of ["PACKB", "PACKC", "PACKD"]) assert.match(block, new RegExp(`${kept} `));
    assert.match(block, /PACKSUM-A/);
    assert.doesNotMatch(block, /PACKSUM-B|PACKSUM-C/);
  }

  {
    // A summary written before the chat had its timezone is keyed by the server's day, and is still found.
    const messageAt = new Date(
      Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - 2, 1),
    ).toISOString();
    const block = await seedChat(
      "char-legacy",
      { [dayKeyAt(2, "UTC")]: { summary: "LEGACYSUM", keyDetails: [] } },
      [
        { label: "old", content: `LEGACYOLD ${"l".repeat(5000)}`, createdAt: messageAt },
        { label: "new", content: `LEGACYNEW ${"n".repeat(3000)}`, createdAt: noonDaysAgo(1) },
      ],
      { conversationTimeZone: "America/Los_Angeles" },
    );
    assert.ok(block);
    assert.doesNotMatch(block, /LEGACYOLD/);
    assert.match(block, /LEGACYSUM/);
  }

  {
    // A server-day key that is another chat day's own key is never borrowed for the cut day before it.
    const earlyAt = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - 2, 1)).toISOString();
    const lateAt = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - 2, 20)).toISOString();
    const block = await seedChat(
      "char-borrow",
      { [dayKeyAt(2, "UTC")]: { summary: "NEXTDAYSUM", keyDetails: [] } },
      [
        { label: "early", content: `EARLYCUT ${"e".repeat(5000)}`, createdAt: earlyAt },
        { label: "late", content: `LATEKEPT ${"k".repeat(100)}`, createdAt: lateAt },
        { label: "new", content: `NEWKEPT ${"n".repeat(3000)}`, createdAt: noonDaysAgo(1) },
      ],
      { conversationTimeZone: "America/Los_Angeles" },
    );
    assert.ok(block);
    assert.doesNotMatch(block, /EARLYCUT/);
    assert.match(block, /LATEKEPT /);
    assert.doesNotMatch(block, /NEXTDAYSUM/, "the next day's own summary is not shown under the cut day");
  }

  {
    // About 80 characters are free: a short summary that fits whole is kept, though a cut-down one would be too short.
    const lead = formatAwarenessContextBlock(
      [formatAwarenessConversationBlock(["Chat: X (R, K)", `[${dayKeyAt(1, "UTC")}]`, "[12:00] K: SHORTTOP "], "xml")],
      "xml",
    ).length;
    const block = await seedChat("char-short", { [dayKeyAt(2, "UTC")]: { summary: "SHORTSUM fits", keyDetails: [] } }, [
      { label: "old", content: `SHORTOLD ${"o".repeat(300)}`, createdAt: noonDaysAgo(2) },
      { label: "top", content: `SHORTTOP ${"z".repeat(1500 * 4 - lead - 80)}`, createdAt: noonDaysAgo(1) },
    ]);
    assert.ok(block);
    assert.ok(block.length <= 1500 * 4);
    assert.doesNotMatch(block, /SHORTOLD/);
    assert.match(block, /SHORTTOP /);
    assert.match(block, /SHORTSUM fits/, "a short summary that fits whole is kept");
  }

  {
    // A day with messages only outside what is shown still owns its summary key: it is not borrowed as a legacy one.
    const utcAt = (daysAgo: number, hour: number) =>
      new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - daysAgo, hour)).toISOString();
    const block = await seedChat(
      "char-history",
      { [dayKeyAt(2, "UTC")]: { summary: "HIDDENDAYSUM", keyDetails: [] } },
      [
        { label: "early", content: `HISTCUT ${"e".repeat(5000)}`, createdAt: utcAt(2, 1) },
        { label: "late", content: `HISTKEPT ${"k".repeat(3000)}`, createdAt: utcAt(2, 2) },
        {
          label: "hidden",
          content: "HISTHIDDEN",
          createdAt: utcAt(1, 1),
          extra: JSON.stringify({ hiddenFromAI: true }),
        },
      ],
      { conversationTimeZone: "America/Los_Angeles" },
    );
    assert.ok(block);
    assert.doesNotMatch(block, /HISTCUT|HISTHIDDEN/);
    assert.match(block, /HISTKEPT /);
    assert.doesNotMatch(block, /HIDDENDAYSUM/, "a summary keyed to a day outside the window is not borrowed");
  }

  {
    // A day whose only message is before the requested window still owns its summary key. In Kiritimati (UTC+14) the
    // cut message's own day is a day after its server (UTC) day, and that UTC day is the chat's own day of a message
    // from before "last week" began.
    const utcAt = (daysAgo: number, hour: number) =>
      new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - daysAgo, hour)).toISOString();
    const block = await seedChat(
      "char-before",
      { [dayKeyAt(7, "UTC")]: { summary: "BEFOREDAYSUM", keyDetails: [] } },
      [
        { label: "owner", content: "BEFOREOWNER", createdAt: utcAt(8, 12) },
        { label: "early", content: `BEFORECUT ${"e".repeat(5000)}`, createdAt: utcAt(7, 11) },
        { label: "late", content: `BEFOREKEPT ${"k".repeat(3000)}`, createdAt: utcAt(1, 12) },
      ],
      { conversationTimeZone: "Pacific/Kiritimati" },
    );
    assert.ok(block);
    assert.doesNotMatch(block, /BEFORECUT|BEFOREOWNER/);
    assert.match(block, /BEFOREKEPT /);
    assert.doesNotMatch(block, /BEFOREDAYSUM/, "a summary keyed to a day before the window is not borrowed");
  }

  await db._fileStore.close();
  console.log("conversation awareness budget keeps the newest messages");
} finally {
  rmSync(root, { recursive: true, force: true });
}
