// With Automatic Summaries and "Hide summarised messages" on, the recent message tail caps the summarized
// history the model gets, and older messages no summary covers yet are counted as a backlog (#8831).
// Automatic summaries count from the newest summarized message and cover only what no summary covers yet,
// waiting one reply behind, and each save hides summarized messages that aged out of the tail (#10925).
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { createServer } from "node:http";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";

const dir = mkdtempSync(join(tmpdir(), "marinara-summary-recent-tail-"));
process.env.DATA_DIR = dir;
process.env.FILE_STORAGE_DIR = join(dir, "storage");
process.env.NODE_ENV = "test";
process.env.MARINARA_LITE = "true";
process.env.LOG_LEVEL = "silent";
const requireServer = createRequire(new URL("../../packages/server/package.json", import.meta.url));
const Fastify = requireServer("fastify") as typeof import("fastify").default;
const { getDB, closeDB } = await import("../../packages/server/src/db/connection.js");
const { generateRoutes } = await import("../../packages/server/src/routes/generate.routes.js");
const { chatsRoutes } = await import("../../packages/server/src/routes/chats.routes.js");
const { createChatsStorage } = await import("../../packages/server/src/services/storage/chats.storage.js");
const { createConnectionsStorage } = await import("../../packages/server/src/services/storage/connections.storage.js");
const { createCharactersStorage } = await import("../../packages/server/src/services/storage/characters.storage.js");
const { createPromptsStorage } = await import("../../packages/server/src/services/storage/prompts.storage.js");
const { isSummaryEntryStale, summarySourceTexts } =
  await import("../../packages/server/src/services/generation/summary-source-fingerprint.js");
const { capSummarizedHistory, resolveSummaryHistoryBudgetTokens } =
  await import("../../packages/server/src/routes/generate/generate-route-utils.js");
const { buildRoleplaySummaryHistoryContext, resolveRoleplayChatSummaryForPrompt } =
  await import("../../packages/server/src/services/generation/roleplay-summary-retrieval.js");
const { characterDataSchema, compileChatSummaryEntries, createChatSummaryEntry } =
  await import("../../packages/shared/dist/index.js");

// Every history message is one "Seed n.", "Turn n." or "Reply n." line; summaries say "Recap n".
const historyCount = (messages: unknown) =>
  (messages as Array<{ content: string }>)
    .map((message) => message.content)
    .join("\n")
    .match(/\b(?:Seed|Turn|Reply) \d+\./gu)?.length ?? 0;
const mainPrompts: unknown[] = [];
let summaries = 0;
/** The history lines each automatic summary request was asked to summarize. */
const summarizedLines: string[][] = [];
let replies = 0;
/** Runs while an automatic summary request waits for its answer. */
let duringSummaryRequest: (() => Promise<void>) | null = null;
const provider = createServer(async (request, response) => {
  const chunks: Buffer[] = [];
  for await (const chunk of request) chunks.push(Buffer.from(chunk));
  const body = JSON.parse(Buffer.concat(chunks).toString());
  if (JSON.stringify(body.messages).includes("Automatic Chat Summary")) {
    const log =
      String(body.messages.at(-1)?.content ?? "")
        .split("Recent conversation:")
        .at(-1) ?? "";
    summarizedLines.push(log.match(/\b(?:Seed|Turn|Reply) \d+\./gu) ?? []);
    // Automatic runs carry the Context Sources block too: the chat's cast comes first (#10946).
    assert.match(String(body.messages.at(-1)?.content ?? ""), /^<characters_in_chat>\n[\s\S]*- Alice\n/u);
    await duringSummaryRequest?.();
    const content = JSON.stringify({ name: "Recap", summary: `Recap ${++summaries}` });
    response.writeHead(200, { "content-type": "application/json" });
    response.end(
      JSON.stringify({ choices: [{ index: 0, message: { role: "assistant", content }, finish_reason: "stop" }] }),
    );
    return;
  }
  assert.equal(body.stream, true, "only the reply streams");
  mainPrompts.push(body.messages);
  response.writeHead(200, { "content-type": "text/event-stream" });
  response.write(`data: ${JSON.stringify({ choices: [{ index: 0, delta: { content: `Reply ${++replies}.` } }] })}\n\n`);
  response.end(
    `data: ${JSON.stringify({ choices: [{ index: 0, delta: {}, finish_reason: "stop" }] })}\n\ndata: [DONE]\n\n`,
  );
});
const db = await getDB();
const chats = createChatsStorage(db);
const app = Fastify();
app.decorate("db", db);
app.decorate("activeGenerations", new Map());
await app.register(generateRoutes, { prefix: "/api/generate" });
await app.register(chatsRoutes, { prefix: "/api/chats" });

try {
  await new Promise<void>((done) => provider.listen(0, "127.0.0.1", done));
  const address = provider.address();
  assert(address && typeof address === "object");
  const connection = await createConnectionsStorage(db).create({
    name: "Recent tail fixture",
    provider: "custom",
    baseUrl: `http://127.0.0.1:${address.port}/v1`,
    model: "fixture",
    apiKey: "fixture",
    maxContext: 131072,
    maxTokensOverride: 256,
  });
  assert(connection);
  const alice = await createCharactersStorage(db).create(characterDataSchema.parse({ name: "Alice" }));
  assert(alice);
  const presets = createPromptsStorage(db);
  const preset = await presets.create({
    name: "Recent tail fixture",
    parameters: { maxTokens: 256, maxContext: 131072 },
    wrapFormat: "xml",
  });
  assert(preset);
  await presets.createSection({
    presetId: preset.id,
    identifier: "rules",
    name: "Rules",
    content: "Respond as {{char}}.",
  });
  await presets.createSection({
    presetId: preset.id,
    identifier: "history",
    name: "Chat History",
    isMarker: true,
    markerConfig: { type: "chat_history" },
  });
  const chat = await chats.create({
    name: "Recent tail proof",
    mode: "roleplay",
    characterIds: [alice.id],
    connectionId: connection.id,
    promptPresetId: preset.id,
  });
  assert(chat);
  // Ylli's live test (#10925), scaled down: Backfill covered Seeds 1-60 while Seeds 55-64 were the tail of 10,
  // so 1-54 are hidden and 55-60 are summarized but still shown. A summary every 5 messages, one reply behind.
  const seedIds: string[] = [];
  for (let index = 1; index <= 64; index++) {
    const message = await chats.createMessage({
      chatId: chat.id,
      role: index % 2 ? "user" : "assistant",
      characterId: index % 2 ? null : alice.id,
      content: `Seed ${index}.`,
    });
    assert(message);
    seedIds.push(message.id);
  }
  await chats.bulkSetHiddenFromAI(chat.id, seedIds.slice(0, 54), true);
  const backfilled = [
    createChatSummaryEntry({
      id: "backfilled",
      content: "Backfilled recap.",
      messageIds: seedIds.slice(0, 60),
      hiddenMessageIds: seedIds.slice(0, 54),
    }),
  ];
  await chats.patchMetadata(chat.id, {
    enableAgents: false,
    enableTools: false,
    enableMemoryRecall: false,
    automaticSummaryEnabled: true,
    hideSummarisedMessages: true,
    summaryTailMessages: 10,
    summaryContextSize: 50,
    summaryRunInterval: 5,
    summaryEntries: backfilled,
    summary: compileChatSummaryEntries(backfilled),
  });
  // Read after the prompts are checked, so a server without the count fails on what it sends first.
  const backlog = async () => {
    const response = await app.inject({ method: "GET", url: `/api/chats/${chat.id}/summary-backlog` });
    return response.statusCode === 200
      ? (response.json() as { backlog: number }).backlog
      : `HTTP ${response.statusCode}`;
  };
  const sent: number[] = [];
  const backlogs: Array<number | string> = [];
  for (let turn = 1; turn <= 6; turn++) {
    await chats.createMessage({ chatId: chat.id, role: "user", characterId: null, content: `Turn ${turn}.` });
    const response = await app.inject({ method: "POST", url: "/api/generate/", payload: { chatId: chat.id } });
    assert.equal(response.statusCode, 200, response.body);
    assert(!response.body.includes('"type":"error"'), response.body);
    sent.push(historyCount(mainPrompts.at(-1)));
    backlogs.push(await backlog());
  }
  // Turn 1 fires at once: Seeds 61-64 and Turn 1 follow the backfill, and Reply 1 waits one reply behind.
  // Turn 4 is the next: Reply 1 to Turn 4, with Reply 4 waiting. Neither repeats what the backfill covers.
  assert.deepEqual(
    summarizedLines,
    [
      ["Seed 61.", "Seed 62.", "Seed 63.", "Seed 64.", "Turn 1."],
      ["Reply 1.", "Turn 2.", "Reply 2.", "Turn 3.", "Reply 3.", "Turn 4."],
    ],
    "each automatic summary covers only messages no summary covered yet",
  );
  assert.equal(summaries, 2, "summaries ran after replies 1 and 4");
  assert.deepEqual(sent, [10, 10, 10, 10, 10, 10], "only the tail is sent word for word");
  assert.deepEqual(backlogs, [0, 0, 0, 0, 0, 0], "nothing is left unsummarized");
  // Each save also hid the summarized messages that had left the tail, owned by the entry that covers them.
  const stored = await chats.listMessages(chat.id);
  const hiddenSeeds = stored
    .filter(
      (message) =>
        /^Seed \d+\.$/u.test(message.content) &&
        (JSON.parse(String(message.extra ?? "{}")) as { hiddenFromAI?: boolean }).hiddenFromAI === true,
    )
    .map((message) => message.content);
  // Turn 1 caught up Seeds 55-56, turn 4 Seeds 57-62; Seeds 63-64 are still in the tail.
  assert.deepEqual(
    hiddenSeeds,
    Array.from({ length: 62 }, (_, index) => `Seed ${index + 1}.`),
    "summarized seeds past the tail are hidden",
  );
  const savedEntries = (await chats.getSummaryEntries(chat.id)) as Array<{ id: string; hiddenMessageIds?: string[] }>;
  assert.equal(
    savedEntries.find((entry) => entry.id === "backfilled")?.hiddenMessageIds?.length,
    60,
    "the backfilled entry owns Seeds 55-60 too, so deleting it shows them again",
  );
  assert.deepEqual(
    savedEntries.find((entry) => entry.id !== "backfilled")?.hiddenMessageIds,
    seedIds.slice(60, 62),
    "the first automatic summary owns Seeds 61-62",
  );
  // Each automatic summary stamps the messages it read (#10996), and hiding them afterwards is no change.
  const automatic = (await chats.getSummaryEntries(chat.id)) as Array<{
    id: string;
    messageIds?: string[];
    sourceFingerprint?: string;
  }>;
  const currentTexts = summarySourceTexts(await chats.listMessages(chat.id));
  assert.deepEqual(
    automatic
      .filter((entry) => entry.id !== "backfilled")
      .map((entry) => [/^v1:/u.test(entry.sourceFingerprint ?? ""), isSummaryEntryStale(entry, currentTexts)]),
    [
      [true, false],
      [true, false],
    ],
    "automatic summaries carry a fingerprint and stay current",
  );

  // A chat no summary covers yet (#8831): the first automatic run covers only the newest messages, and the
  // older ones are still sent and counted as a backlog until Backfill covers them.
  {
    const uncovered = await chats.create({
      name: "Uncovered history",
      mode: "roleplay",
      characterIds: [alice.id],
      connectionId: connection.id,
      promptPresetId: preset.id,
    });
    assert(uncovered);
    for (let index = 1; index <= 64; index++) {
      await chats.createMessage({
        chatId: uncovered.id,
        role: index % 2 ? "user" : "assistant",
        characterId: index % 2 ? null : alice.id,
        content: `Seed ${index}.`,
      });
    }
    await chats.patchMetadata(uncovered.id, {
      enableAgents: false,
      enableTools: false,
      automaticSummaryEnabled: true,
      hideSummarisedMessages: true,
      summaryTailMessages: 10,
      summaryContextSize: 50,
      summaryRunInterval: 5,
    });
    const before = summarizedLines.length;
    const uncoveredSent: number[] = [];
    const uncoveredBacklogs: Array<number | string> = [];
    for (let turn = 1; turn <= 2; turn++) {
      await chats.createMessage({ chatId: uncovered.id, role: "user", characterId: null, content: `Turn ${turn}.` });
      const response = await app.inject({ method: "POST", url: "/api/generate/", payload: { chatId: uncovered.id } });
      assert.equal(response.statusCode, 200, response.body);
      uncoveredSent.push(historyCount(mainPrompts.at(-1)));
      const backlogResponse = await app.inject({ method: "GET", url: `/api/chats/${uncovered.id}/summary-backlog` });
      uncoveredBacklogs.push(
        backlogResponse.statusCode === 200
          ? (backlogResponse.json() as { backlog: number }).backlog
          : `HTTP ${backlogResponse.statusCode}`,
      );
    }
    assert.deepEqual(
      summarizedLines.slice(before),
      [["Seed 61.", "Seed 62.", "Seed 63.", "Seed 64.", "Turn 1."]],
      "the first run covers the newest interval from the start of its user turn",
    );
    assert.deepEqual(uncoveredSent, [65, 67], "uncovered older messages are still sent word for word");
    assert.deepEqual(uncoveredBacklogs, [56, 58], "and counted as a backlog for Backfill");
  }

  // Automatic summaries turned off while the model writes one: the run saves nothing, hides nothing and leaves
  // the setting off.
  {
    const stopped = await chats.create({
      name: "Turned off mid-run",
      mode: "roleplay",
      characterIds: [alice.id],
      connectionId: connection.id,
      promptPresetId: preset.id,
    });
    assert(stopped);
    for (let index = 1; index <= 64; index++) {
      await chats.createMessage({
        chatId: stopped.id,
        role: index % 2 ? "user" : "assistant",
        characterId: index % 2 ? null : alice.id,
        content: `Seed ${index}.`,
      });
    }
    await chats.patchMetadata(stopped.id, {
      enableAgents: false,
      enableTools: false,
      automaticSummaryEnabled: true,
      hideSummarisedMessages: true,
      summaryTailMessages: 10,
      summaryContextSize: 50,
      summaryRunInterval: 5,
    });
    const before = summarizedLines.length;
    duringSummaryRequest = async () => {
      await app.inject({
        method: "PATCH",
        url: `/api/chats/${stopped.id}/metadata`,
        payload: { automaticSummaryEnabled: false },
      });
    };
    try {
      await chats.createMessage({ chatId: stopped.id, role: "user", characterId: null, content: "Turn 1." });
      const response = await app.inject({ method: "POST", url: "/api/generate/", payload: { chatId: stopped.id } });
      assert.equal(response.statusCode, 200, response.body);
    } finally {
      duringSummaryRequest = null;
    }
    assert.equal(summarizedLines.length, before + 1, "the run asked for a summary");
    const stoppedRow = (await chats.getById(stopped.id))!;
    const meta = (
      typeof stoppedRow.metadata === "string" ? JSON.parse(stoppedRow.metadata) : (stoppedRow.metadata ?? {})
    ) as Record<string, unknown>;
    assert.equal(meta.automaticSummaryEnabled, false, "the setting stays off");
    assert.equal((await chats.getSummaryEntries(stopped.id, stoppedRow.metadata)).length, 0, "no summary is saved");
    const hidden = (await chats.listMessages(stopped.id)).filter((message) => {
      const extra = typeof message.extra === "string" ? JSON.parse(message.extra) : (message.extra ?? {});
      return extra.hiddenFromAI === true;
    });
    assert.equal(hidden.length, 0, "no message is hidden");
  }

  // Peek Prompt opens on the request sent for the last reply; `current` builds what the next one starts from.
  const peek = async (payload: Record<string, unknown>) => {
    const response = await app.inject({ method: "POST", url: `/api/chats/${chat.id}/peek-prompt`, payload });
    assert.equal(response.statusCode, 200, response.body);
    return response.json() as { source: string; messages: unknown; agentNote?: string };
  };
  const saved = await peek({});
  assert.equal(saved.source, "cached");
  assert.equal(historyCount(saved.messages), 10, "the saved request is what turn 6 sent");
  const current = await peek({ current: true });
  assert.equal(current.source, "live_preview");
  assert.equal(current.agentNote, undefined, "asked for, so it never claims the saved request is missing");
  // The tail ends with reply 6, which a live preview leaves out because the model does not get its own reply.
  assert.equal(historyCount(current.messages), 9, "the current context keeps only the tail");
  assert.match(JSON.stringify(current.messages), /Turn 6\./u);
  // The read-only preview that Decision tests use builds the same capped history.
  const dryRun = await app.inject({
    method: "POST",
    url: "/api/generate/dryRun",
    payload: { chatId: chat.id, returnPrompt: true },
  });
  assert.equal(dryRun.statusCode, 200, dryRun.body);
  assert.equal(historyCount(dryRun.json().prompt.messages), 10, "the preview keeps only the tail");

  // A swipe leaves out every summary of the reply it replaces, so the messages that summary covers are sent
  // word for word instead. This summary was committed after approval, which never hides its messages.
  const swiped = await chats.create({
    name: "Recent tail swipe",
    mode: "roleplay",
    characterIds: [alice.id],
    connectionId: connection.id,
    promptPresetId: preset.id,
  });
  assert(swiped);
  const swipedIds: string[] = [];
  for (let index = 1; index <= 20; index++) {
    const message = await chats.createMessage({
      chatId: swiped.id,
      role: index % 2 ? "user" : "assistant",
      characterId: index % 2 ? null : alice.id,
      content: `Seed ${index}.`,
    });
    assert(message);
    swipedIds.push(message.id);
  }
  const swipedEntries = [
    createChatSummaryEntry({ id: "older", content: "Recap of the start.", messageIds: swipedIds.slice(0, 4) }),
    createChatSummaryEntry({ id: "latest", content: "Recap of the swiped reply.", messageIds: swipedIds.slice(4) }),
  ];
  await chats.patchMetadata(swiped.id, {
    enableAgents: false,
    enableTools: false,
    enableMemoryRecall: false,
    hideSummarisedMessages: true,
    summaryTailMessages: 4,
    summaryEntries: swipedEntries,
    summary: compileChatSummaryEntries(swipedEntries),
  });
  const lastReply = swipedIds.at(-1)!;
  const swipe = await app.inject({
    method: "POST",
    url: "/api/generate/",
    payload: { chatId: swiped.id, regenerateMessageId: lastReply },
  });
  assert.equal(swipe.statusCode, 200, swipe.body);
  assert(!swipe.body.includes('"type":"error"'), swipe.body);
  const swipePrompt = JSON.stringify(mainPrompts.at(-1));
  assert.doesNotMatch(swipePrompt, /Recap of the swiped reply/u, "the swiped reply's summary is left out");
  assert.match(swipePrompt, /Recap of the start/u, "a summary without the swiped reply stays");
  // Seeds 1-4 go with their summary; Seeds 5-19 stay, since the summary of them is left out; Seed 20 is swiped.
  assert.equal(historyCount(mainPrompts.at(-1)), 15, "a swipe sends what its left-out summary covers");
  assert.doesNotMatch(swipePrompt, /Seed (?:[1-4]|20)\./u);
  const swipePreview = await app.inject({
    method: "POST",
    url: "/api/generate/dryRun",
    payload: { chatId: swiped.id, returnPrompt: true, regenerateMessageId: lastReply },
  });
  assert.equal(swipePreview.statusCode, 200, swipePreview.body);
  assert.equal(historyCount(swipePreview.json().prompt.messages), 15, "the swipe preview sends the same");

  // The helper alone: covered messages past the tail go, uncovered ones stay and count, the user's choice wins.
  const rows = Array.from({ length: 8 }, (_, index) => ({ id: `m${index + 1}`, extra: {} as Record<string, unknown> }));
  const meta = (extra: Record<string, unknown> = {}) => ({
    hideSummarisedMessages: true,
    summaryTailMessages: 3,
    summaryEntries: [{ id: "e1", content: "Recap", enabled: true, messageIds: ["m3", "m4", "m5", "m6"] }],
    ...extra,
  });
  const ids = (result: { messages: Array<{ id: string }> }) => result.messages.map((message) => message.id);
  assert.deepEqual(
    ids(capSummarizedHistory(rows, meta())),
    ["m1", "m2", "m6", "m7", "m8"],
    "covered m3-m5 are past the tail",
  );
  assert.equal(capSummarizedHistory(rows, meta()).backlog, 2, "m1 and m2 have no summary yet");
  assert.deepEqual(ids(capSummarizedHistory(rows, meta({ hideSummarisedMessages: false }))), ids({ messages: rows }));
  assert.equal(capSummarizedHistory(rows, meta({ hideSummarisedMessages: false })).backlog, 0, "hiding off: no cap");
  assert.deepEqual(
    ids(
      capSummarizedHistory(
        rows,
        meta({ summaryEntries: [{ id: "e1", content: "Recap", enabled: false, messageIds: ["m3"] }] }),
      ),
    ),
    ids({ messages: rows }),
    "a disabled entry covers nothing",
  );
  assert.deepEqual(ids(capSummarizedHistory(rows, meta({ summaryTailMessages: 0 }))), ["m1", "m2", "m7", "m8"]);
  const shown = rows.map((row) => (row.id === "m4" ? { ...row, extra: { visibilityManual: true } } : row));
  assert.deepEqual(
    ids(capSummarizedHistory(shown, meta())),
    ["m1", "m2", "m4", "m6", "m7", "m8"],
    "shown by hand stays",
  );

  // A message only a turned-off summary covers is sent on purpose, and Backfill Summary skips it too.
  const off = meta({
    summaryEntries: [
      { id: "e1", content: "Recap", enabled: true, messageIds: ["m3", "m4", "m5", "m6"] },
      { id: "e0", content: "Old recap", enabled: false, messageIds: ["m1"] },
    ],
  });
  assert.deepEqual(ids(capSummarizedHistory(rows, off)), ["m1", "m2", "m6", "m7", "m8"]);
  assert.equal(capSummarizedHistory(rows, off).backlog, 1, "only m2 has no summary at all");

  // An entry the swipe's summary leaves out, by its messages or the ones it hid, covers nothing either.
  const split = meta({
    summaryEntries: [
      { id: "e1", content: "Recap", enabled: true, messageIds: ["m3", "m4"] },
      { id: "e2", content: "Recap", enabled: true, messageIds: ["m5", "m6"], hiddenMessageIds: ["m9"] },
    ],
  });
  assert.deepEqual(ids(capSummarizedHistory(rows, split)), ["m1", "m2", "m6", "m7", "m8"]);
  for (const target of ["m6", "m9"]) {
    assert.deepEqual(
      ids(capSummarizedHistory(rows, split, { excludeMessageIds: [target] })),
      ["m1", "m2", "m5", "m6", "m7", "m8"],
      `swiping ${target} keeps what e2 covered`,
    );
  }

  // Semantic retrieval always keeps only the newest entries, so what an older one covers is sent as it is.
  const dated = (entries: Array<Record<string, unknown>>) =>
    entries.map((entry, index) => ({ ...entry, createdAt: `2026-01-0${index + 1}T00:00:00.000Z` }));
  const semantic = meta({
    semanticSummaryRetrievalEnabled: true,
    semanticSummaryRecentCount: 1,
    summaryEntries: dated([
      { id: "e1", content: "Recap", enabled: true, messageIds: ["m3", "m4"] },
      { id: "e2", content: "Recap", enabled: true, messageIds: ["m5", "m6"] },
    ]),
  });
  assert.deepEqual(ids(capSummarizedHistory(rows, semantic)), ["m1", "m2", "m3", "m4", "m6", "m7", "m8"]);
  assert.equal(capSummarizedHistory(rows, semantic).backlog, 2, "m3 and m4 have a summary, so only m1 and m2 count");
  assert.deepEqual(
    ids(capSummarizedHistory(rows, { ...semantic, semanticSummaryRecentCount: 2 })),
    ["m1", "m2", "m6", "m7", "m8"],
    "both entries are among the newest kept",
  );

  // Recent summaries follow story position (not createdAt) and skip entries starting inside the sent tail (#10850).
  const outOfOrderSemantic = meta({
    semanticSummaryRetrievalEnabled: true,
    semanticSummaryRecentCount: 1,
    semanticSummaryOlderCount: 0,
    summaryEntries: [
      {
        id: "old-regenerated",
        content: "Recap of m1-m2 (regenerated later)",
        enabled: true,
        messageIds: ["m1", "m2"],
        rangeStartIndex: 1,
        rangeEndIndex: 2,
        createdAt: "2026-01-20T00:00:00.000Z",
      },
      {
        id: "pre-tail-overlap",
        content: "Recap of m5-m6 (starts before tail)",
        enabled: true,
        messageIds: ["m5", "m6"],
        rangeStartIndex: 5,
        rangeEndIndex: 6,
        createdAt: "2026-01-05T00:00:00.000Z",
      },
      {
        id: "inside-tail",
        content: "Recap of m6-m8 (starts inside tail)",
        enabled: true,
        messageIds: ["m6", "m7", "m8"],
        rangeStartIndex: 6,
        rangeEndIndex: 8,
        createdAt: "2026-01-25T00:00:00.000Z",
      },
      {
        id: "range-only-inside-tail",
        origin: "manual",
        content: "Manual recap of #7-#8",
        enabled: true,
        rangeStartIndex: 7,
        rangeEndIndex: 8,
        createdAt: "2026-01-26T00:00:00.000Z",
      },
      {
        id: "rangeless-note",
        origin: "manual",
        content: "Rangeless note",
        enabled: true,
        createdAt: "2026-01-30T00:00:00.000Z",
      },
    ],
  });
  // Tail is m6..m8: inside-tail and range-only-inside-tail are skipped, pre-tail-overlap beats old-regenerated
  // and rangeless-note by story position, so m5 is omitted by capSummarizedHistory while m1-m2 stay.
  assert.deepEqual(
    ids(capSummarizedHistory(rows, outOfOrderSemantic)),
    ["m1", "m2", "m3", "m4", "m6", "m7", "m8"],
    "capSummarizedHistory orders recent summaries by message position and skips summaries starting in the tail",
  );
  const tailHistoryContext = buildRoleplaySummaryHistoryContext({
    allMessages: rows,
    visibleMessages: rows,
    chatMetadata: outOfOrderSemantic,
  });
  const selectedByPosition = await resolveRoleplayChatSummaryForPrompt({
    chatMode: "roleplay",
    chatMetadata: {
      ...outOfOrderSemantic,
      summary: compileChatSummaryEntries(
        (outOfOrderSemantic.summaryEntries as Array<Record<string, unknown>>).map((entry) =>
          createChatSummaryEntry(entry as Parameters<typeof createChatSummaryEntry>[0]),
        ),
      ),
    },
    messages: [{ role: "user", content: "Continue." }],
    historyContext: tailHistoryContext,
    vectorizerAvailable: true,
  });
  assert.equal(
    selectedByPosition,
    "Recap of m5-m6 (starts before tail)",
    "recent summary picks the newest summary before the sent tail by story position",
  );

  // With hiding on, the present range covers the history the prompt keeps (here #1-#2 and #7-#8 after the cap),
  // while retrieval still checks against the tail.
  const cappedContext = buildRoleplaySummaryHistoryContext({
    allMessages: rows,
    visibleMessages: ["m1", "m2", "m7", "m8"].map((id, index) => ({ id, role: index % 2 ? "assistant" : "user" })),
    chatMetadata: { hideSummarisedMessages: true, summaryTailMessages: 2 },
  });
  assert.deepEqual([...cappedContext.sentPositions!], [7, 8], "retrieval keeps the tail");
  assert.deepEqual([...cappedContext.presentPositions!], [1, 2, 7, 8], "the range sentence counts what is sent");
  assert.equal(cappedContext.lastUserPosition, 7);

  // With Hide summarised messages OFF, contextBudgetTokens bounds the sent window to the trailing messages that fit.
  const budgetedMessages = rows.map((row) => ({ ...row, content: "word ".repeat(20) }));
  const budgetedContext = buildRoleplaySummaryHistoryContext({
    allMessages: budgetedMessages,
    visibleMessages: budgetedMessages,
    chatMetadata: { hideSummarisedMessages: false },
    contextBudgetTokens: 80,
  });
  assert(budgetedContext.sentMessageIds!.has("m8"), "newest message is in the sent window");
  assert(!budgetedContext.sentMessageIds!.has("m1"), "oldest message outside token budget is not marked sent");

  // Legacy chats with chatMetadata.summary and no structured summaryEntries must keep their fallback summary.
  const legacySelected = await resolveRoleplayChatSummaryForPrompt({
    chatMode: "roleplay",
    chatMetadata: {
      summary: "Legacy plain summary text.",
      semanticSummaryRetrievalEnabled: true,
    },
    messages: [{ role: "user", content: "Continue." }],
    historyContext: tailHistoryContext,
    vectorizerAvailable: true,
  });
  assert.equal(legacySelected, "Legacy plain summary text.", "legacy summary survives empty summaryEntries");

  // Known zero history budget must NOT treat all visible messages as sent (keeps recaps eligible).
  const zeroBudgetContext = buildRoleplaySummaryHistoryContext({
    allMessages: budgetedMessages,
    visibleMessages: budgetedMessages,
    chatMetadata: { hideSummarisedMessages: false },
    contextBudgetTokens: 0,
  });
  assert.equal(zeroBudgetContext.sentMessageIds?.size, 0, "zero history budget marks no messages as guaranteed sent");

  // Effective output limit and context overrides apply in precedence order when calculating history budget.
  const resolvedBudget = resolveSummaryHistoryBudgetTokens({
    policy: { suppressModelParameters: false, effectiveMaxContext: 4096, connectionMaxContext: 4096 },
    baseMaxTokens: 4096,
    parameterLayers: [{ maxTokens: 1024 }],
  });
  assert.equal(
    resolvedBudget,
    Math.floor((4096 - 1024) * 0.75),
    "saved smaller maxTokens yields non-zero history room",
  );

  // Non-contiguous visible history (m3..m6 manually hidden): range-only #4-#5 matches messageIds-backed #4-#5.
  const gappedVisible = [rows[0]!, rows[1]!, rows[6]!, rows[7]!];
  const gappedContext = buildRoleplaySummaryHistoryContext({
    allMessages: rows,
    visibleMessages: gappedVisible,
    chatMetadata: { hideSummarisedMessages: false },
  });
  const rangeOnlyGapSummary = createChatSummaryEntry({
    id: "gap-range-only",
    origin: "manual",
    content: "Range-only recap of 4-5",
    rangeStartIndex: 4,
    rangeEndIndex: 5,
  });
  const idBackedGapSummary = createChatSummaryEntry({
    id: "gap-id-backed",
    origin: "manual",
    content: "ID-backed recap of 4-5",
    messageIds: ["m4", "m5"],
    rangeStartIndex: 4,
    rangeEndIndex: 5,
  });
  for (const entry of [rangeOnlyGapSummary, idBackedGapSummary]) {
    const picked = await resolveRoleplayChatSummaryForPrompt({
      chatMode: "roleplay",
      chatMetadata: {
        summary: entry.content,
        summaryEntries: [entry],
        semanticSummaryRetrievalEnabled: true,
        semanticSummaryRecentCount: 1,
        semanticSummaryOlderCount: 0,
      },
      messages: [{ role: "user", content: "Continue." }],
      historyContext: gappedContext,
      vectorizerAvailable: true,
    });
    assert.equal(picked, entry.content, `${entry.id} stays eligible across hidden gap in visible history`);
  }

  // Backlog still counts older uncovered messages even when semantic retrieval skips the only enabled summary (inside tail).
  const tailOnlySemantic = meta({
    semanticSummaryRetrievalEnabled: true,
    semanticSummaryRecentCount: 1,
    summaryEntries: [{ id: "only-in-tail", content: "Tail recap", enabled: true, messageIds: ["m6", "m7", "m8"] }],
  });
  assert.equal(
    capSummarizedHistory(rows, tailOnlySemantic).backlog,
    5,
    "m1-m5 count as backlog when the only enabled summary starts inside the tail",
  );

  // With hideSummarisedMessages on, contextBudgetTokens does not shorten the tail compared to capSummarizedHistory.
  const hiddenWithSmallBudget = buildRoleplaySummaryHistoryContext({
    allMessages: budgetedMessages,
    visibleMessages: budgetedMessages,
    chatMetadata: { hideSummarisedMessages: true, summaryTailMessages: 3 },
    contextBudgetTokens: 10,
  });
  assert.deepEqual(
    [...(hiddenWithSmallBudget.sentMessageIds ?? [])],
    ["m6", "m7", "m8"],
    "hideSummarisedMessages tail matches capSummarizedHistory regardless of contextBudgetTokens",
  );

  console.log("summary recent tail regression passed");
} finally {
  await app.close();
  await new Promise<void>((done) => provider.close(() => done()));
  closeDB();
  rmSync(dir, { recursive: true, force: true });
}
