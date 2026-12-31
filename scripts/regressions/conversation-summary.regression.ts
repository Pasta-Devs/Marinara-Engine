import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { resolveChatSummaryTemperatureOptions } from "../../packages/server/src/services/chat-summary/connection-resolution.js";
import { generateMissingConversationSummaries } from "../../packages/server/src/services/conversation/auto-summary.service.js";
import { fitMessagesToContext, type ChatMessage } from "../../packages/server/src/services/llm/base-provider.js";
import { computeSummaryMessageRange } from "../../packages/server/src/routes/generate/generate-route-utils.js";
import {
  createNextChatSummaryBatchRange,
  inspectChatSummaryBatchRanges,
  orderChatSummaryBatchEntries,
} from "../../packages/client/src/lib/chat-summary-batch.ts";

assert.deepEqual(
  computeSummaryMessageRange(
    [{ id: "message-1" }, { id: "message-2" }, { id: "message-3" }],
    [{ id: "message-3" }, { id: "message-2" }],
  ),
  { startIndex: 2, endIndex: 3 },
);
assert.equal(computeSummaryMessageRange([{ id: "message-1" }], [{ id: "missing-message" }]), null);

const inspectedBatchRanges = inspectChatSummaryBatchRanges(
  [
    { id: "first", start: "50", end: "1" },
    { id: "second", start: "40", end: "60" },
    { id: "too-large", start: "1", end: "501" },
    { id: "missing", start: "", end: "4" },
    { id: "non-integer", start: "2.5", end: "4" },
    { id: "outside", start: "601", end: "602" },
  ],
  600,
);
assert.deepEqual(
  inspectedBatchRanges
    .slice(0, 2)
    .map((range) => ({ start: range.normalizedStart, end: range.normalizedEnd, overlaps: range.overlaps })),
  [
    { start: 1, end: 50, overlaps: true },
    { start: 40, end: 60, overlaps: true },
  ],
);
assert.equal(inspectedBatchRanges[2]?.error, "tooLarge");
assert.equal(inspectedBatchRanges[3]?.error, "missing");
assert.equal(inspectedBatchRanges[4]?.error, "invalid");
assert.equal(inspectedBatchRanges[5]?.error, "outside");
assert.deepEqual(createNextChatSummaryBatchRange(inspectedBatchRanges[0]!, 60), { start: "51", end: "60" });
assert.equal(createNextChatSummaryBatchRange(inspectedBatchRanges[0]!, 50), null);
const clippedRange = inspectChatSummaryBatchRanges([{ id: "clipped", start: "1", end: "500" }], 520)[0]!;
assert.deepEqual(createNextChatSummaryBatchRange(clippedRange, 520), { start: "501", end: "520" });
assert.deepEqual(
  orderChatSummaryBatchEntries(
    ["old-a", "new-late", "old-b", "new-early"],
    [
      { id: "new-late", start: 51, end: 60 },
      { id: "new-early", start: 1, end: 50 },
    ],
  ),
  ["old-a", "old-b", "new-early", "new-late"],
);
assert.deepEqual(
  orderChatSummaryBatchEntries(
    ["same-b", "same-a"],
    [
      { id: "same-b", start: 1, end: 10 },
      { id: "same-a", start: 1, end: 10 },
    ],
  ),
  ["same-a", "same-b"],
);

assert.deepEqual(
  resolveChatSummaryTemperatureOptions({
    temperature: 0.42,
    enabledParameters: { temperature: false, topP: false, reasoningEffort: false },
  }),
  {
    temperature: 0.42,
    enabledParameters: { temperature: true, topP: false, reasoningEffort: false, maxTokens: true },
  },
);
assert.deepEqual(
  resolveChatSummaryTemperatureOptions({
    enabledParameters: { temperature: true, topP: false, reasoningEffort: false },
  }),
  {
    enabledParameters: { temperature: false, topP: false, reasoningEffort: false, maxTokens: true },
  },
);

const requestedMaxTokens: number[] = [];
const provider = {
  async chatComplete(_messages: unknown, options: { maxTokens?: number }) {
    requestedMaxTokens.push(options.maxTokens ?? 0);
    return {
      content: JSON.stringify({ summary: "A concise day summary.", keyDetails: ["A promise was made."] }),
      toolCalls: [],
      finishReason: "stop",
    };
  },
};

const result = await generateMissingConversationSummaries({
  messages: [
    {
      id: "message-1",
      role: "user",
      content: "I promise to call tomorrow.",
      createdAt: "2026-08-02T12:00:00.000Z",
    },
  ],
  metadata: {},
  provider: provider as never,
  model: "summary-model",
  personaName: "Mari",
  charIdToName: new Map(),
  now: new Date("2026-08-04T12:00:00.000Z"),
  timeZone: "Europe/Warsaw",
  timeoutMs: 50,
  maxTokens: 7777,
});

assert.ok(requestedMaxTokens.length > 0);
assert.equal(
  requestedMaxTokens.every((value) => value === 7777),
  true,
);
assert.equal(result.newlyGeneratedDays["02.08.2026"]?.summary, "A concise day summary.");

// A very long day is read in parts, and every part is read: the last message of the day reaches the model too.
const longDayPrompts: string[] = [];
await generateMissingConversationSummaries({
  messages: Array.from({ length: 30 }, (_, index) => ({
    id: `long-${index}`,
    role: "user",
    content: `Message ${index} begins. ${"We talked about the harbor. ".repeat(600)}Message ${index} ends.`,
    createdAt: new Date(Date.UTC(2026, 7, 2, 12, index)).toISOString(),
  })),
  metadata: {},
  provider: {
    async chatComplete(messages: Array<{ content: string }>) {
      longDayPrompts.push(messages.at(-1)!.content);
      return { content: JSON.stringify({ summary: "A long day.", keyDetails: [] }), toolCalls: [] };
    },
  } as never,
  model: "summary-model",
  personaName: "Mari",
  charIdToName: new Map(),
  now: new Date("2026-08-04T12:00:00.000Z"),
  timeZone: "Europe/Warsaw",
  timeoutMs: 50,
});
for (let index = 0; index < 30; index += 1)
  assert.ok(
    longDayPrompts.some((prompt) => prompt.includes(`Message ${index} ends.`)),
    `message ${index} of a long day is read`,
  );

// When the parts are too much for one merge, neighbours are merged first: every merge fits the window whole, and what
// each part said reaches the summary that is saved.
const mergeRequests: ChatMessage[][] = [];
const rounds = await generateMissingConversationSummaries({
  messages: Array.from({ length: 12 }, (_, index) => ({
    id: `round-${index}`,
    role: "user",
    content: `PART-${index} ${"We talked about the harbor. ".repeat(1200)}`,
    createdAt: new Date(Date.UTC(2026, 7, 2, 12, index)).toISOString(),
  })),
  metadata: {},
  provider: {
    maxContextValue: 16_384,
    async chatComplete(messages: ChatMessage[]) {
      if (/^You are a conversation memory assistant\. You will receive partial/u.test(messages[0]!.content))
        mergeRequests.push(messages);
      const parts = [...new Set(messages.at(-1)!.content.match(/PART-\d+/gu))];
      const summary = `${parts.join(" ")} ${"The harbor was calm. ".repeat(600)}`;
      return { content: JSON.stringify({ summary, keyDetails: [] }), toolCalls: [] };
    },
  } as never,
  model: "summary-model",
  personaName: "Mari",
  charIdToName: new Map(),
  now: new Date("2026-08-04T12:00:00.000Z"),
  timeZone: "Europe/Warsaw",
  timeoutMs: 50,
});
assert.ok(mergeRequests.length > 2, `more than one round of merges: ${mergeRequests.length}`);
for (const request of mergeRequests)
  assert.equal(fitMessagesToContext(request, { maxTokens: 4096 }, 16_384).trimmed, false, "a merge is sent whole");
for (let index = 0; index < 12; index += 1)
  assert.match(rounds.newlyGeneratedDays["02.08.2026"]!.summary, new RegExp(`PART-${index}\\b`, "u"));

// A reply cut off inside "keyDetails" (which comes before "summary") is a failed run, retried later, never a summary:
// for a week, the raw JSON would replace the day summaries it consolidates (#10886).
let summaryCalls = 0;
const replying = (content: string) => ({
  async chatComplete() {
    summaryCalls += 1;
    return { content, toolCalls: [], finishReason: "stop" };
  },
});
const cutOffReply = '{"keyDetails": ["Jamie flies home Wednesday at 10am", "Robin works night';
const summarizeDay = (content: string, now: string, metadata: Record<string, unknown> = {}) =>
  generateMissingConversationSummaries({
    messages: [{ id: "day-1", role: "user", content: "Flying home Wednesday.", createdAt: "2026-08-02T12:00:00.000Z" }],
    metadata,
    provider: replying(content) as never,
    model: "summary-model",
    personaName: "Mari",
    charIdToName: new Map(),
    now: new Date(now),
    timeZone: "Europe/Warsaw",
    timeoutMs: 50,
  });

const cutDay = await summarizeDay(cutOffReply, "2026-08-04T12:00:00.000Z");
assert.equal(cutDay.daySummaries["02.08.2026"], undefined, "A cut-off day reply must not be saved as the summary");
assert.equal(cutDay.failedDays[0]?.date, "02.08.2026");
assert.equal(cutDay.summaryFailures.days["02.08.2026"]?.permanent, false, "A cut-off reply is retried");
summaryCalls = 0;
const failures = { conversationSummaryFailures: cutDay.summaryFailures };
await summarizeDay(cutOffReply, "2026-08-04T12:01:00.000Z", failures);
assert.equal(summaryCalls, 0, "A failed day waits out its retry delay instead of retrying on every message");
const retriedDay = await summarizeDay(
  JSON.stringify({ keyDetails: ["Jamie flies home Wednesday"], summary: "Short check-in." }),
  "2026-08-04T12:10:00.000Z",
  failures,
);
assert.equal(retriedDay.daySummaries["02.08.2026"]?.summary, "Short check-in.");
assert.equal(retriedDay.summaryFailures.days["02.08.2026"], undefined);

const dayEntry = { summary: "Quiet check-in.", keyDetails: ["Robin has Thursday off"] };
const cutWeek = await generateMissingConversationSummaries({
  messages: [],
  metadata: { daySummaries: { "03.08.2026": dayEntry } },
  provider: replying(cutOffReply) as never,
  model: "summary-model",
  personaName: "Mari",
  charIdToName: new Map(),
  now: new Date("2026-08-12T12:00:00.000Z"),
  timeZone: "Europe/Warsaw",
  timeoutMs: 50,
});
assert.equal(cutWeek.weekSummaries["03.08.2026"], undefined, "A cut-off week reply must not replace its days");
assert.equal(cutWeek.summaryFailures.weeks["03.08.2026"]?.attempts, 1);
assert.deepEqual(cutWeek.daySummaries["03.08.2026"], dayEntry);

const proseDay = await summarizeDay("Short evening chat, both tired.", "2026-08-04T12:00:00.000Z");
assert.deepEqual(proseDay.daySummaries["02.08.2026"], { summary: "Short evening chat, both tired.", keyDetails: [] });

const summaryGenerationSource = await readFile(
  new URL("../../packages/server/src/services/chat-summary/summary-generation.ts", import.meta.url),
  "utf8",
);
assert.match(
  summaryGenerationSource,
  /backfillConversationSummaries[\s\S]*?resolveChatSummaryConnection\([\s\S]*?maxTokens: clampRoleplaySummaryMaxTokens/u,
  "Conversation backfills should use the selected summary connection and configured output budget",
);
assert.match(
  summaryGenerationSource,
  /computeSummaryMessageRange\(allMessages, selectedMessages\)[\s\S]*?rangeStartIndex: selectedRangeStartIndex/u,
  "Manual and backfilled summaries should persist their covered message range",
);

const generateRouteSource = await readFile(
  new URL("../../packages/server/src/services/generation/run-generation.ts", import.meta.url),
  "utf8",
);
assert.match(
  generateRouteSource,
  /computeSummaryMessageRange\(freshMessages, selectedMessages\)[\s\S]*?rangeStartIndex: autoRangeStartIndex/u,
  "Automatic summaries should persist their covered message range",
);

const summaryPopoverSource = await readFile(
  new URL("../../packages/client/src/components/chat/ChatSummaryPanel.tsx", import.meta.url),
  "utf8",
);
assert.match(
  summaryPopoverSource,
  /if \(entry\.rangeStartIndex && entry\.rangeEndIndex\)/u,
  "Summary metadata should show ranges for every origin when range metadata exists",
);
assert.match(summaryPopoverSource, /signal: controller\.signal/u, "Batch summary requests should be cancellable");
assert.match(
  summaryPopoverSource,
  /handleClearCompletedRanges[\s\S]*?status !== "success"/u,
  "Completed batch ranges should be removable without clearing retryable ranges",
);
assert.match(
  summaryPopoverSource,
  /max-h-\[min\(16rem,30dvh\)\] overflow-y-auto pr-1">\s*<div className="space-y-1\.5">/u,
  "Batch ranges should stack as full-width rows on every screen so five-digit message numbers fit",
);
assert.match(
  summaryPopoverSource,
  /remaining\.length > 0[\s\S]*?status: "pending"/u,
  "Clearing the final completed range should leave an editable pending range",
);
assert.match(
  summaryPopoverSource,
  /handleClearExtraRanges[\s\S]*?return \[kept\]/u,
  "Clearing extra batch ranges should retain one range",
);
assert.match(
  summaryPopoverSource,
  /text-emerald-600[\s\S]*?batchClearCompleted/u,
  "Completed controls should be green",
);
assert.match(
  summaryPopoverSource,
  /w-\[5\.5rem\][\s\S]*?aria-label=.*batchRangeFrom/u,
  "Range inputs should fit five-digit message numbers",
);
assert.match(summaryPopoverSource, /<span[^>]*>\s*-\s*<\/span>/u, "Range inputs should show a separator");
assert.match(
  summaryPopoverSource,
  /batchErrorInfoId[\s\S]*?role="tooltip"[\s\S]*?range\.error/u,
  "Failed range details should be available through an info popover",
);
assert.match(
  summaryPopoverSource,
  /batchRanges\.length > 1[\s\S]*?handleClearExtraRanges[\s\S]*?batchClear/u,
  "The clear-all action should remain available even without completed ranges",
);
assert.match(summaryPopoverSource, /batchMessageTotal[\s\S]*?normalizedEnd - range\.normalizedStart \+ 1/u);
assert.match(summaryPopoverSource, /chat\.summary\.source\.batchRanges/u);
assert.match(
  summaryPopoverSource,
  /flex min-w-0 items-center gap-1 @sm:gap-2[\s\S]*?<label className="mr-auto min-w-0/u,
  "Range controls should sit in one row with the number on the left and the status and remove controls at the end",
);
assert.match(
  summaryPopoverSource,
  /<div className="flex w-4 shrink-0 justify-center">\s*\{range\.status === "success"[\s\S]*?handleRemoveBatchRange/u,
  "Every range should reserve the status slot so a status icon never narrows its fields",
);
assert.match(
  summaryPopoverSource,
  /className="rounded-full p-0 text-\[var\(--destructive\)\]/u,
  "The failed status control should fit inside its compact status column",
);
assert.match(
  summaryPopoverSource,
  /onClick=\{handleAddBatchRange\}[\s\S]*?disabled=\{isBatchGenerating \|\| !nextBatchRange\}/u,
  "Batch range editing should lock while a run is active",
);
assert.match(
  summaryPopoverSource,
  /useEffect\(\s*\(\) => \(\) => \{\s*batchRunTokenRef\.current \+= 1;\s*batchAbortControllerRef\.current\?\.abort\(\);/u,
  "Collapsing the drawer or closing Chat settings during a batch should abort and discard active work",
);
assert.match(
  summaryGenerationSource,
  /provider\.chatComplete\([\s\S]*?signal,[\s\S]*?throwIfChatSummaryAborted\(signal\)/u,
  "Summary generation should propagate disconnect cancellation and check it before persistence",
);

process.stdout.write("Conversation summary regression passed.\n");
