/**
 * Summary headers and the present message range in the reply prompt (#10925). Off by default, a prompt keeps
 * the one compiled summary text. On, each entry gets its `Messages #X–#Y · timeframe — title` header, resolved
 * with its own body: an entry a reader may not see drops its header too, and a merged turn marks a header only
 * some readers may know. Semantic retrieval's recalled older summaries sit apart from the recent ones. The
 * chat_summary marker and the preset-less fallback render the same text.
 */
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const dir = mkdtempSync(join(tmpdir(), "marinara-summary-layout-"));
process.env.DATA_DIR = dir;
process.env.FILE_STORAGE_DIR = join(dir, "storage");
process.env.NODE_ENV = "test";
process.env.LOG_LEVEL = "silent";

const { getDB, closeDB } = await import("../../../packages/server/src/db/connection.js");
const { createCharactersStorage } = await import("../../../packages/server/src/services/storage/characters.storage.js");
const { assemblePrompt, appendFallbackChatSummaryToSystemPrompt } =
  await import("../../../packages/server/src/services/prompt/assembler.js");
const { buildPromptMacroContext, resolveCharacterMacroData } =
  await import("../../../packages/server/src/services/prompt/macro-context.js");
const { buildChatSummaryPromptLayout } =
  await import("../../../packages/server/src/services/generation/roleplay-summary-retrieval.js");
const { characterDataSchema, compileChatSummaryEntries, createChatSummaryEntry } =
  await import("../../../packages/shared/src/index.js");

const entries = [
  createChatSummaryEntry({
    id: "harbor",
    title: "Harbor",
    timeframe: "Day 1",
    content: "{{user}} reached the harbor.",
    messageIds: ["m1", "m2"],
  }),
  createChatSummaryEntry({
    id: "debt",
    title: "Debt",
    content: '{{#if char == "Pantalone"}}Pantalone owes Cara a debt.{{/if}}',
    messageIds: ["m3", "m4"],
  }),
];
const SUMMARY = compileChatSummaryEntries(entries)!;
const historyContext = {
  messageOrder: new Map(["m1", "m2", "m3", "m4", "m5", "m6"].map((id, index) => [id, index + 1])),
  sentPositions: new Set([5, 6]),
  lastUserPosition: 5,
};
const RANGE = "Present message range in the context is: #5–#6, with the last user message being #5.";

const db = await getDB();
try {
  const characters = createCharactersStorage(db);
  const maukie = await characters.create(characterDataSchema.parse({ name: "Maukie" }));
  const pantalone = await characters.create(characterDataSchema.parse({ name: "Pantalone" }));
  const all = [maukie.id, pantalone.id];
  const profiles = (await resolveCharacterMacroData(db, all)).profilesById;
  const section = (overrides: Record<string, unknown>) => ({
    presetId: "summary-layout",
    content: "",
    role: "system",
    enabled: "true",
    isMarker: "false",
    groupId: null,
    markerConfig: null,
    injectionPosition: "ordered",
    injectionDepth: 0,
    injectionOrder: 0,
    forbidOverrides: "false",
    skipWrap: "false",
    ...overrides,
  });
  const summaryBlock = async (characterIds: string[], marker: boolean, extra: Record<string, unknown> = {}) =>
    (
      await assemblePrompt({
        db,
        preset: {
          id: "summary-layout",
          name: "Summary Layout",
          sectionOrder: JSON.stringify(marker ? ["main", "summary", "history"] : ["main", "history"]),
          groupOrder: "[]",
          wrapFormat: "xml",
          parameters: "{}",
          variableGroups: "[]",
          variableValues: "{}",
        },
        sections: [
          section({ id: "main", identifier: "main", name: "Main", content: "Write the next reply." }),
          section({
            id: "summary",
            identifier: "chat_summary",
            name: "Chat Summary",
            isMarker: "true",
            markerConfig: JSON.stringify({ type: "chat_summary" }),
            injectionOrder: 1,
          }),
          section({
            id: "history",
            identifier: "chatHistory",
            name: "Chat History",
            isMarker: "true",
            markerConfig: JSON.stringify({ type: "chat_history" }),
            injectionOrder: 2,
          }),
        ],
        groups: [],
        choiceBlocks: [],
        chatChoices: {},
        chatId: "summary-layout",
        characterIds,
        groupCharacterIds: all,
        personaName: "Mari",
        personaDescription: "",
        chatMessages: [{ role: "user", content: "Where are we?" }],
        chatSummary: SUMMARY,
        enableAgents: false,
        ...extra,
      })
    ).messages[0]!.content;

  // Off: no layout, and the prompt is the compiled summary as before.
  assert.equal(buildChatSummaryPromptLayout(entries, { includeHeaders: false, historyContext }), null);
  for (const marker of [true, false]) {
    assert.equal(
      await summaryBlock([maukie.id], marker, { chatSummaryLayout: null }),
      await summaryBlock([maukie.id], marker),
      `without a layout the summary is unchanged (marker: ${marker})`,
    );
  }

  const headed = buildChatSummaryPromptLayout(entries, { includeHeaders: true, historyContext })!;
  assert.deepEqual(
    headed.entries.map((entry) => entry.header),
    ["Messages #1–#2 · Day 1 — Harbor", "Messages #3–#4 — Debt"],
  );

  // One reader: the entry Maukie may not see leaves no header behind, and the range line comes last, after
  // the summaries, so the part that changes every turn doesn’t break the prompt cache for them.
  const single = await summaryBlock([maukie.id], true, { chatSummaryLayout: headed });
  assert.ok(single.includes(RANGE), single);
  assert.ok(
    single.indexOf(RANGE) > single.indexOf("Mari reached the harbor."),
    `the range line comes last:\n${single}`,
  );
  assert.ok(single.includes("Messages #1–#2 · Day 1 — Harbor:\n    Mari reached the harbor."), single);
  assert.ok(!single.includes("Debt") && !single.includes("#3–#4"), `no trace of the hidden entry:\n${single}`);
  assert.equal(
    single,
    await summaryBlock([maukie.id], false, { chatSummaryLayout: headed }),
    "the marker and the fallback render the same summary",
  );

  // A merged turn marks the header with the readers who know the entry.
  const readers = [profiles.get(maukie.id)!, profiles.get(pantalone.id)!];
  const merged = await summaryBlock(all, true, { chatSummaryLayout: headed, chatSummaryReaders: readers });
  assert.ok(merged.includes("Messages #1–#2 · Day 1 — Harbor:\n    Mari reached the harbor."), merged);
  assert.ok(
    merged.includes(
      "[Known only to Pantalone: Messages #3–#4 — Debt]\n    [Known only to Pantalone: Pantalone owes Cara a debt.]",
    ),
    merged,
  );

  // A condition left for a later responder may still empty the body, so that entry keeps no header.
  const deferred = await summaryBlock(all, true, { chatSummaryLayout: headed, deferCharacterMacros: true });
  assert.ok(deferred.includes("Messages #1–#2 · Day 1 — Harbor:"), deferred);
  assert.ok(!deferred.includes("#3–#4"), deferred);

  // Recalled older summaries sit apart from the recent ones, with or without headers.
  const split = buildChatSummaryPromptLayout(entries, {
    includeHeaders: false,
    recalledOlderIds: new Set(["harbor"]),
    historyContext,
  })!;
  const ctx = await buildPromptMacroContext({ db, characterIds: [pantalone.id], personaName: "Mari" });
  const splitText = appendFallbackChatSummaryToSystemPrompt([], SUMMARY, "xml", ctx, undefined, undefined, split)[0]!
    .content;
  assert.match(splitText, /<older_summaries>\s*Mari reached the harbor\.\s*<\/older_summaries>/u, splitText);
  assert.match(splitText, /<recent_summaries>\s*Pantalone owes Cara a debt\.\s*<\/recent_summaries>/u, splitText);
  assert.ok(!splitText.includes(RANGE), "the range line comes only with headers");
} finally {
  closeDB();
  rmSync(dir, { recursive: true, force: true });
}
