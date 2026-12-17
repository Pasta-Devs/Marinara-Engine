// "Combine older summaries automatically" (chat setting summaryAutoCombineAbove): once a chat has more turned-on
// summaries outside chapters than the limit, all but the newest become one chapter with the combine prompt.
// Chapters are left as written; only a limit's worth of chapters is combined again.
import assert from "node:assert/strict";
import type { ChatSummaryEntry } from "../../../packages/shared/src/index.js";
import {
  combineSummaryEntries,
  normalizeSummaryAutoCombineAbove,
  selectEntriesToAutoCombine,
} from "../../../packages/server/src/services/chat-summary/combine-entries.js";
import type { BaseLLMProvider } from "../../../packages/server/src/services/llm/base-provider.js";
import { type RegressionCase, runNamedCases } from "../fixtures/named-cases.js";

const entry = (n: number, enabled = true, chapter = false): ChatSummaryEntry =>
  ({
    ...(chapter ? { chapter: true } : {}),
    id: `e${n}`,
    kind: "rolling",
    origin: "automated",
    title: `Part ${n}`,
    content: `Recap ${n}`,
    enabled,
    messageIds: [`m${n * 2 - 1}`, `m${n * 2}`],
    createdAt: "2026-11-26T00:00:00.000Z",
    updatedAt: "2026-11-26T00:00:00.000Z",
  }) as ChatSummaryEntry;

const cases: RegressionCase[] = [
  {
    name: "the setting is off unless it is a whole number from 2",
    run() {
      assert.equal(normalizeSummaryAutoCombineAbove(undefined), 0);
      assert.equal(normalizeSummaryAutoCombineAbove(1), 0);
      assert.equal(normalizeSummaryAutoCombineAbove("4"), 4);
      assert.equal(normalizeSummaryAutoCombineAbove(1000), 100);
    },
  },
  {
    name: "it waits until there are more entries than the limit, then takes all but the newest",
    run() {
      const four = [1, 2, 3, 4].map((n) => entry(n));
      assert.deepEqual(selectEntriesToAutoCombine(four, 4), [], "at the limit: nothing yet");
      assert.deepEqual(selectEntriesToAutoCombine([...four, entry(5)], 4), ["e1", "e2", "e3", "e4"]);
      assert.deepEqual(selectEntriesToAutoCombine([...four, entry(5)], 0), [], "off");
      const withOff = [entry(1), entry(2, false), entry(3), entry(4), entry(5), entry(6)];
      assert.deepEqual(selectEntriesToAutoCombine(withOff, 4), ["e1", "e3", "e4", "e5"], "turned-off entries stay");
    },
  },
  {
    name: "chapters are not summarised again until there are more chapters than the limit",
    run() {
      const chapters = [1, 2].map((n) => entry(n, true, true));
      const loose = [3, 4, 5, 6].map((n) => entry(n));
      assert.deepEqual(selectEntriesToAutoCombine([...chapters, ...loose], 4), [], "chapters do not count");
      assert.deepEqual(selectEntriesToAutoCombine([...chapters, ...loose, entry(7)], 4), ["e3", "e4", "e5", "e6"]);
      const many = [1, 2, 3, 4, 5].map((n) => entry(n, true, true));
      assert.deepEqual(selectEntriesToAutoCombine([...many, entry(6)], 4), ["e1", "e2", "e3", "e4"]);
    },
  },
  {
    name: "combining keeps order and coverage and saves one entry in place of the older ones",
    async run() {
      let meta: Record<string, unknown> = { summaryEntries: [1, 2, 3, 4, 5].map((n) => entry(n)) };
      const prompts: string[] = [];
      const provider = {
        maxContextValue: undefined,
        maxTokensOverrideValue: undefined,
        async chatComplete(messages: Array<{ content: string }>) {
          prompts.push(messages.at(-1)!.content);
          return { content: "Everything before part 5." };
        },
      } as unknown as BaseLLMProvider;
      const { createFileNativeDB } = await import("../../../packages/server/src/db/file-backed-store.js");
      const db = await createFileNativeDB();
      const result = await combineSummaryEntries({
        chatId: "chat-1",
        chatMeta: meta,
        db,
        chat: { id: "chat-1", mode: "roleplay", characterIds: "[]" },
        // The messages the entries cover, so the prompt can number them.
        allMessages: Array.from({ length: 10 }, (_, index) => ({
          id: `m${index + 1}`,
          role: index % 2 === 0 ? "user" : "assistant",
          content: `Message ${index + 1}`,
        })),
        entryIds: selectEntriesToAutoCombine(meta.summaryEntries as ChatSummaryEntry[], 4),
        provider,
        model: "test",
        temperatureOptions: {},
        summaryMaxTokens: 512,
        promptTemplateId: null,
        globalSummaryPromptSettings: null,
        chapter: true,
        storage: {
          async patchMetadata(_id, patch) {
            meta = { ...meta, ...patch(meta) };
            return meta;
          },
        },
      });
      assert.ok(result.ok);
      // Each combined entry is labelled with the messages it covers and its title (#10905).
      assert.match(
        prompts[0]!,
        /Summary 1 \(Messages #1–#2 — Part 1\):\nRecap 1[\s\S]*Summary 4 \(Messages #7–#8 — Part 4\):\nRecap 4/u,
      );
      // The newest entry is not combined; it goes along only as context after the combined ones.
      const [toCombine, following = ""] = prompts[0]!.split("Following summary (context only");
      assert.doesNotMatch(toCombine!, /Recap 5/u, "the newest entry is not combined");
      assert.match(following, /Recap 5/u, "the newest entry is context");
      const saved = meta.summaryEntries as ChatSummaryEntry[];
      assert.equal(saved.filter((item) => item.enabled).length, 2);
      const enabled = saved.filter((item) => item.enabled);
      assert.equal(enabled[0]!.content, "Everything before part 5.");
      assert.equal(enabled[0]!.chapter, true, "the combined entry is a chapter");
      assert.equal(enabled[1]!.chapter, undefined);
      assert.deepEqual(enabled[0]!.messageIds, ["m1", "m2", "m3", "m4", "m5", "m6", "m7", "m8"]);
      assert.equal(enabled[1]!.id, "e5", "the newest entry stays last");
    },
  },
];

await runNamedCases(cases);
