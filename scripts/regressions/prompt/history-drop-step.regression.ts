// "Drop in steps of" (chat setting historyDropStep): every place that cuts old messages lets them go a whole
// step at a time, so the history starts at the same message for several turns and a prompt cache keeps hitting.
import assert from "node:assert/strict";
import type { ChatMessage, ChatMLMessage } from "../../../packages/shared/src/index.js";
import {
  applyContextMessageLimitWithPins,
  effectiveHistoryDropStep,
  normalizeHistoryDropStep,
  steppedDropCount,
  steppedLimitFloor,
  summaryFriendlyMessageLimit,
} from "../../../packages/shared/src/utils/message-marks.js";
import type { DB } from "../../../packages/server/src/db/connection.js";
import { assemblePrompt } from "../../../packages/server/src/services/prompt/index.js";
import { fitMessagesToContext } from "../../../packages/server/src/services/llm/base-provider.js";
import { exclusiveMemoryRecallPatch } from "../../../packages/server/src/services/storage/chats.storage.js";
import {
  capSummarizedHistory,
  chatHistoryDropStep,
  planSummaryEntryHiding,
  summaryHidingPatch,
} from "../../../packages/server/src/routes/generate/generate-route-utils.js";
import { fitMessagesForModelAccess } from "../../../packages/server/src/services/generation/model-access-policy.js";
import { type RegressionCase, runNamedCases } from "../fixtures/named-cases.js";
import { promptSection } from "../fixtures/prompt-helpers.js";

const rows = (count: number) =>
  Array.from({ length: count }, (_, index) => ({
    id: `m${index + 1}`,
    role: index % 2 === 0 ? ("user" as const) : ("assistant" as const),
    content: `MSG_${index + 1}`,
    extra: {} as Record<string, unknown>,
  }));

async function assembleWithMax(count: number, maxMessages: number, historyDropStep?: number) {
  const result = await assemblePrompt({
    db: undefined as unknown as DB,
    preset: {
      id: "preset-drop-step",
      name: "Drop Step Fixture",
      sectionOrder: JSON.stringify(["main", "chat"]),
      groupOrder: JSON.stringify([]),
      wrapFormat: "xml",
      parameters: JSON.stringify({}),
      variableGroups: JSON.stringify([]),
      variableValues: JSON.stringify({}),
    },
    sections: [
      promptSection({ id: "main", identifier: "main", name: "Main Prompt", content: "WORLD", role: "system" }),
      promptSection({
        id: "chat",
        identifier: "chat",
        name: "Chat History",
        isMarker: "true",
        markerConfig: JSON.stringify({ type: "chat_history", chatHistoryOptions: { maxMessages } }),
      }),
    ],
    groups: [],
    choiceBlocks: [],
    chatChoices: {},
    chatId: "chat-drop-step",
    characterIds: [],
    personaName: "Mari",
    personaDescription: "",
    chatMessages: rows(count) as ChatMLMessage[],
    historyDropStep,
    chatSummary: null,
    deferMessagePostProcessing: true,
  });
  return result.messages;
}

/** A system prompt and `count` history messages of ~100 tokens each, wrapped like the assembler does. */
function longPrompt(count: number): ChatMessage[] {
  const body = (n: number) => `MSG_${n} ${"word ".repeat(80)}`.trim();
  const history: ChatMessage[] = Array.from({ length: count }, (_, index) => ({
    role: index % 2 === 0 ? "user" : "assistant",
    content: body(index + 1),
    contextKind: "history",
  }));
  history[0] = { ...history[0]!, content: `<chat_history>\n${history[0]!.content}` };
  history[count - 2] = { ...history[count - 2]!, content: `${history[count - 2]!.content}\n</chat_history>` };
  history[count - 1] = {
    ...history[count - 1]!,
    content: `<last_message>\n${history[count - 1]!.content}\n</last_message>`,
  };
  return [{ role: "system", content: "SYSTEM_RULES" }, ...history];
}

const firstHistoryNumber = (messages: ChatMessage[]) =>
  Number(/MSG_(\d+)/u.exec(messages.find((message) => message.contextKind === "history")!.content)![1]);

const cases: RegressionCase[] = [
  {
    name: "the stepped cut stays put between steps and then jumps a whole step",
    run() {
      assert.equal(normalizeHistoryDropStep(undefined), 1);
      assert.equal(normalizeHistoryDropStep("abc"), 1);
      assert.equal(normalizeHistoryDropStep(500), 100);
      const drops = Array.from({ length: 21 }, (_, index) => steppedDropCount(20 + index, 20, 10));
      assert.deepEqual(drops, [0, ...Array(10).fill(10), ...Array(10).fill(20)]);
      assert.equal(steppedDropCount(25, 20, 1), 5, "a step of 1 is the old one-at-a-time cut");
      assert.equal(
        summaryFriendlyMessageLimit({ tail: 10, every: 5, step: 10, readBehind: 1 }),
        28,
        "tail + every + 2 x read behind + the answered message + step",
      );
      assert.equal(
        summaryFriendlyMessageLimit({ tail: 10, every: 5, step: 1 }),
        16,
        "no step, no read behind: no extra",
      );
    },
  },
  {
    name: "the chat's message limit drops in steps and never drops the newest message",
    run() {
      const starts = [21, 25, 30, 31].map(
        (count) => applyContextMessageLimitWithPins(rows(count), 20, undefined, 10)[0]!.id,
      );
      assert.deepEqual(starts, ["m11", "m11", "m11", "m21"]);
      const small = applyContextMessageLimitWithPins(rows(5), 2, undefined, 10);
      assert.deepEqual(
        small.map((row) => row.id),
        ["m4", "m5"],
        "a step larger than half the limit counts as half",
      );
      assert.equal(applyContextMessageLimitWithPins(rows(25), 20)[0]!.id, "m6", "no step: unchanged");
      // A group: the person's question, then three characters' replies. A step past the limit keeps the question.
      const reply = (id: string) => ({ id, role: "assistant" as const, content: id, extra: {} });
      const group = [
        ...rows(7),
        { id: "u8", role: "user" as const, content: "U8", extra: {} },
        reply("g1"),
        reply("g2"),
        reply("g3"),
      ];
      assert.deepEqual(
        applyContextMessageLimitWithPins(group, 4, undefined, 2).map((row) => row.id),
        ["u8", "g1", "g2", "g3"],
        "the newest user message stays",
      );
    },
  },
  {
    name: "Chat History's Max messages drops in steps",
    async run() {
      const first = async (count: number, step?: number) =>
        (await assembleWithMax(count, 20, step)).find((message) => /MSG_\d+/u.test(message.content))!.content;
      assert.match(await first(25, 10), /^<chat_history>\nMSG_11$/u);
      assert.match(await first(30, 10), /^<chat_history>\nMSG_11$/u);
      assert.match(await first(31, 10), /^<chat_history>\nMSG_21$/u);
      assert.match(await first(25), /^<chat_history>\nMSG_6$/u, "no step: the last 20");
      const kept = (await assembleWithMax(10, 3, 10)).filter((message) => /MSG_\d+/u.test(message.content));
      assert.match(kept[0]!.content, /MSG_8/u, "a step larger than half of Max messages counts as half");
    },
  },
  {
    name: "the context-size trim drops whole steps and the start holds across turns",
    run() {
      const fit = (count: number, step?: number) =>
        fitMessagesToContext(longPrompt(count), { maxContext: 4000, maxTokens: 200, historyDropStep: step }).messages;
      const minimal = firstHistoryNumber(fit(40)) - 1;
      assert.ok(minimal > 0, "the fixture is over budget");
      const stepped = firstHistoryNumber(fit(40, 10)) - 1;
      assert.equal(stepped % 10, 0, "a whole number of steps is dropped");
      assert.ok(stepped >= minimal && stepped < minimal + 10);
      // Two turns later the minimal cut moved by about two messages; the stepped one stays unless a step is due.
      const later = firstHistoryNumber(fit(42, 10)) - 1;
      const laterMinimal = firstHistoryNumber(fit(42)) - 1;
      assert.equal(later, Math.ceil(laterMinimal / 10) * 10);
      if (laterMinimal <= stepped) assert.equal(later, stepped, "the start holds between steps");
    },
  },
  {
    name: "the send path's model-access fit drops in steps and keeps the turn being answered",
    run() {
      const fit = (count: number, step?: number) =>
        fitMessagesForModelAccess({
          messages: longPrompt(count),
          policy: { suppressModelParameters: false, effectiveMaxContext: 4000 },
          maxTokens: 200,
          keepLatestUserTurn: true,
          historyDropStep: step,
        });
      const minimal = firstHistoryNumber(fit(41).messages) - 1;
      const stepped = fit(41, 10);
      assert.equal((firstHistoryNumber(stepped.messages) - 1) % 10, 0, "a whole number of steps is dropped");
      assert.ok(firstHistoryNumber(stepped.messages) - 1 >= minimal);
      assert.match(stepped.messages.at(-1)!.content, /MSG_41/u, "the newest user message stays");
      assert.equal(stepped.contextFit.droppedHistory, firstHistoryNumber(stepped.messages) - 1);
    },
  },
  {
    name: "trimming keeps the opening <chat_history> tag on the new first message",
    run() {
      for (const step of [undefined, 10]) {
        const messages = fitMessagesToContext(longPrompt(40), {
          maxContext: 4000,
          maxTokens: 200,
          historyDropStep: step,
        }).messages;
        const history = messages.filter((message) => message.contextKind === "history");
        assert.match(history[0]!.content, /^<chat_history>\nMSG_\d+/u, `step ${step ?? 1}`);
        assert.equal(
          messages.filter((message) => message.content.includes("<chat_history>")).length,
          1,
          "exactly one opening tag",
        );
        assert.match(history.at(-1)!.content, /^<last_message>/u, "the newest message stays");
      }
    },
  },
  {
    name: "moving the opening tag keeps the question being answered when a step drops more",
    run() {
      // An oversized opening reply, the person's short question, then a reply after it: the fit drops the opener, its
      // tag moves onto the question, and the step must still recognise the question as the turn it keeps.
      const messages: ChatMessage[] = [
        { role: "system", content: "SYSTEM_RULES" },
        { role: "assistant", content: `<chat_history>\nOPENER ${"word ".repeat(2000)}`, contextKind: "history" },
        {
          role: "user",
          content: "QUESTION? OTHER_REPLY",
          contextKind: "history",
          scopedParts: [{ start: 10, text: "OTHER_REPLY" }],
        },
        { role: "assistant", content: "REPLY\n</chat_history>", contextKind: "history" },
      ];
      const fitted = fitMessagesToContext(messages, {
        maxContext: 1200,
        maxTokens: 200,
        keepLatestUserTurn: true,
        historyDropStep: 2,
      }).messages;
      const question = fitted.find((message) => message.content.includes("QUESTION?"));
      assert.ok(question, "the question stays");
      assert.match(question.content, /^<chat_history>\nQUESTION\?/u, "and carries the opening tag");
      assert.equal(question.scopedParts?.length, 1, "the merged reply is still recorded");
      for (const part of question.scopedParts ?? []) {
        assert.ok(question.content.startsWith(part.text, part.start), "merged replies keep their recorded positions");
      }
    },
  },
  {
    name: "rounding up to a step never takes the newest history message",
    run() {
      // U0 must go to fit; a step of 3 would round up through A0 and, skipping the protected U1, take A1, the newest.
      const big = (label: string) => `${label} ${"word ".repeat(400)}`;
      const messages: ChatMessage[] = [
        { role: "system", content: "SYSTEM_RULES" },
        { role: "user", content: big("U0"), contextKind: "history" },
        { role: "assistant", content: "A0", contextKind: "history" },
        { role: "user", content: "U1", contextKind: "history" },
        { role: "assistant", content: "A1", contextKind: "history" },
        { role: "system", content: "GENERATION_GUIDE" },
      ];
      const fitted = fitMessagesToContext(messages, {
        maxContext: 600,
        maxTokens: 200,
        keepLatestUserTurn: true,
        historyDropStep: 3,
      }).messages;
      assert.ok(!fitted.some((message) => message.content.startsWith("U0")), "the fixture is over budget");
      assert.ok(
        fitted.some((message) => message.content === "A1"),
        "the newest reply stays",
      );
    },
  },
  {
    name: "the opening tag skips a depth injection to reach the next history message",
    run() {
      const messages: ChatMessage[] = [
        { role: "system", content: "SYSTEM_RULES" },
        { role: "user", content: `<chat_history>\nOLD ${"word ".repeat(2000)}`, contextKind: "history" },
        { role: "system", content: "DEPTH_NOTE" },
        { role: "assistant", content: "KEPT_REPLY", contextKind: "history" },
        { role: "user", content: "QUESTION?\n</chat_history>", contextKind: "history" },
      ];
      const fitted = fitMessagesToContext(messages, { maxContext: 1200, maxTokens: 200 }).messages;
      assert.ok(
        fitted.some((message) => message.content === "DEPTH_NOTE"),
        "the injection stays as it was",
      );
      assert.ok(
        fitted.some((message) => message.content === "<chat_history>\nKEPT_REPLY"),
        "the next history message opens the wrapper",
      );
    },
  },
  {
    name: "a step setting saved as an object reads as no step instead of throwing",
    run() {
      assert.equal(normalizeHistoryDropStep({ toString: null }), 1);
      assert.equal(normalizeHistoryDropStep({}), 1);
      assert.equal(normalizeHistoryDropStep("10"), 10);
      assert.equal(normalizeHistoryDropStep(10), 10);
    },
  },
  {
    name: "Memory Recall stores the next step's messages before the cut",
    run() {
      assert.equal(steppedLimitFloor(50, 1), 50, "no step: unchanged");
      assert.equal(steppedLimitFloor(null, 10), undefined, "no limit");
      // Limit 50, step 10: the prompt keeps 41-50 messages and the next cut takes 10 of them; recall stores whole
      // groups of five and the triggering reply lands before the next storing pass.
      assert.equal(steppedLimitFloor(50, 10), 50 - 20 + 1 - 5 - 1);
      assert.equal(steppedLimitFloor(20, 10), 1, "never below one");
    },
  },
  {
    name: "a closing tag followed by a private note still ends the history part",
    run() {
      const messages: ChatMessage[] = [
        { role: "system", content: "SYSTEM_RULES" },
        {
          role: "user",
          content: `<chat_history>\nONLY ${"word ".repeat(2000)}\n</chat_history>\n\n[The user's private note on this message, shown only to you]\nNOTE\n[End of private note]`,
          contextKind: "history",
        },
        { role: "assistant", content: "<last_message>\nLATEST\n</last_message>", contextKind: "history" },
      ];
      const fitted = fitMessagesToContext(messages, { maxContext: 1200, maxTokens: 200 }).messages;
      assert.ok(!fitted.some((message) => message.content.includes("ONLY")), "the fixture is over budget");
      assert.ok(
        !fitted.some((message) => message.content.includes("<chat_history>")),
        "no unmatched opening tag moves onto the last message",
      );
    },
  },
  {
    name: "a closing tag quoted inside an old message is not the end of the history part",
    run() {
      const messages: ChatMessage[] = [
        { role: "system", content: "SYSTEM_RULES" },
        {
          role: "user",
          content: `<chat_history>\nOLD it ends with\n</chat_history>\nlike that ${"word ".repeat(2000)}`,
          contextKind: "history",
        },
        { role: "assistant", content: "KEPT_REPLY", contextKind: "history" },
        { role: "user", content: "QUESTION?\n</chat_history>", contextKind: "history" },
      ];
      const fitted = fitMessagesToContext(messages, { maxContext: 1200, maxTokens: 200 }).messages;
      assert.ok(!fitted.some((message) => message.content.includes("OLD")), "the fixture is over budget");
      assert.ok(
        fitted.some((message) => message.content === "<chat_history>\nKEPT_REPLY"),
        "the tag still moves",
      );
    },
  },
  {
    name: "a quoted closing tag at the end of an old message with a private note is not the end of the history part",
    run() {
      const note = "\n\n[The user's private note on this message, shown only to you]\nNOTE\n[End of private note]";
      const messages: ChatMessage[] = [
        { role: "system", content: "SYSTEM_RULES" },
        {
          role: "user",
          content: `<chat_history>\nOLD ${"word ".repeat(2000)} it ends with\n</chat_history>${note}`,
          contextKind: "history",
        },
        { role: "assistant", content: "KEPT_REPLY", contextKind: "history" },
        { role: "user", content: "QUESTION?\n</chat_history>", contextKind: "history" },
      ];
      const fitted = fitMessagesToContext(messages, { maxContext: 1200, maxTokens: 200 }).messages;
      assert.ok(!fitted.some((message) => message.content.includes("OLD")), "the fixture is over budget");
      assert.ok(
        fitted.some((message) => message.content === "<chat_history>\nKEPT_REPLY"),
        "the real closing tag is later, so the opening tag moves",
      );
    },
  },
  {
    name: "a step larger than half the limit counts as half, so Memory Recall has stored what it drops",
    run() {
      assert.equal(effectiveHistoryDropStep(10, 10), 5);
      assert.equal(effectiveHistoryDropStep(50, 10), 10);
      assert.equal(effectiveHistoryDropStep(1, 10), 1);
      // Limit 10, step 10: after 20 messages Recall has stored whole groups up to m15; the next cut keeps m16-m21.
      assert.equal(steppedDropCount(21, 10, 10), 15);
      const floor = steppedLimitFloor(10, 10)!;
      const storedThrough = Math.floor((20 - floor) / 5) * 5;
      assert.ok(storedThrough >= steppedDropCount(21, 10, 10), "nothing the cut drops is missing from Recall");
    },
  },
  {
    name: "rounding up to a step stops before the newest user message even when nothing must keep it",
    run() {
      // An auxiliary fit (no keepLatestUserTurn) ending with a reply: the budget drops only the old reply, and a step of
      // 2 must not round up through the newest user message.
      const messages: ChatMessage[] = [
        { role: "system", content: "SYSTEM_RULES" },
        { role: "assistant", content: `OLD ${"word ".repeat(2000)}`, contextKind: "history" },
        { role: "user", content: "NEWEST_USER", contextKind: "history" },
        { role: "assistant", content: "LATEST_REPLY", contextKind: "history" },
      ];
      const fitted = fitMessagesToContext(messages, { maxContext: 1200, maxTokens: 200, historyDropStep: 2 }).messages;
      assert.ok(!fitted.some((message) => message.content.startsWith("OLD")), "the fixture is over budget");
      assert.ok(
        fitted.some((message) => message.content === "NEWEST_USER"),
        "the newest user message stays",
      );
    },
  },
  {
    name: "turning steps on while summarised messages are hidden hides them again with the stepped tail",
    async run() {
      // A summary covers m1-m20 while m21 exists; tail 10. Without steps it hid m1-m11; with steps the tail is m11-m20.
      // The user showed m5 by hand, so the summary never hid it and it stays shown.
      const messages = rows(21).map((row) => (row.id === "m5" ? { ...row, extra: { visibilityManual: true } } : row));
      const hidden = new Set(
        rows(11)
          .map((row) => row.id)
          .filter((id) => id !== "m5"),
      );
      const storage = {
        listMessages: async () =>
          messages.map((row) => ({ ...row, extra: { ...(row.extra ?? {}), hiddenFromAI: hidden.has(row.id) } })),
        bulkSetHiddenFromAI: async (_chatId: string, ids: string[], hide: boolean) =>
          ids.filter((id) => (hide ? !hidden.has(id) && !!hidden.add(id) : hidden.delete(id))),
      };
      const before = {
        hideSummarisedMessages: true,
        summaryTailMessages: 10,
        summaryEntries: [
          {
            id: "e1",
            content: "Recap",
            enabled: true,
            messageIds: rows(20).map((row) => row.id),
            hiddenMessageIds: rows(11)
              .map((row) => row.id)
              .filter((id) => id !== "m5"),
          },
        ],
      };
      const patch = await summaryHidingPatch(storage, "chat", before, { ...before, historyDropStep: 10 });
      const expected = rows(10)
        .map((row) => row.id)
        .filter((id) => id !== "m5")
        .sort();
      assert.deepEqual([...hidden].sort(), expected, "m11 shows again and m5 stays shown");
      assert.deepEqual(patch.summaryEntries?.[0]?.hiddenMessageIds?.slice().sort(), expected);
      // Turning on Memory Recall turns Advanced Memory off, which brings a saved step back into force.
      const withAdvanced = { ...before, historyDropStep: 10, advancedMemory: { enabled: true } };
      hidden.clear();
      rows(11).forEach((row) => row.id !== "m5" && hidden.add(row.id));
      await summaryHidingPatch(storage, "chat", withAdvanced, {
        ...withAdvanced,
        ...exclusiveMemoryRecallPatch(withAdvanced, { enableMemoryRecall: true }),
      });
      assert.deepEqual([...hidden].sort(), expected, "Memory Recall replacing Advanced Memory shows m11 again");
      assert.deepEqual(
        await summaryHidingPatch(
          storage,
          "chat",
          { ...before, historyDropStep: 10 },
          { ...before, historyDropStep: 20 },
        ),
        {},
        "a different step size alone hides nothing new",
      );
    },
  },
  {
    name: "Advanced Memory Recall ignores a saved step when hiding summarised messages",
    async run() {
      const am = { historyDropStep: 10, advancedMemory: { enabled: true } };
      assert.equal(chatHistoryDropStep(am), 1, "summaries (roleplay) ignore the step");
      assert.equal(chatHistoryDropStep(am, "game"), 1, "Game chats run Advanced Memory too");
      assert.equal(chatHistoryDropStep(am, "conversation"), 10, "Advanced Memory never runs in a conversation");
      assert.equal(chatHistoryDropStep({ historyDropStep: 10 }), 10, "without Advanced Memory the step counts");
      // A summary covers m1-m20 while m21 exists; tail 10: without a step the newest ten (m12-m21) stay.
      const messages = rows(21);
      const hidden: string[] = [];
      await summaryHidingPatch(
        {
          listMessages: async () => messages,
          bulkSetHiddenFromAI: async (_chatId, ids) => {
            hidden.push(...ids);
            return ids;
          },
        },
        "chat",
        { hideSummarisedMessages: false },
        {
          ...am,
          hideSummarisedMessages: true,
          summaryTailMessages: 10,
          summaryEntries: [{ id: "e1", content: "Recap", enabled: true, messageIds: rows(20).map((row) => row.id) }],
        },
      );
      assert.deepEqual(
        hidden,
        rows(11).map((row) => row.id),
      );
    },
  },
  {
    name: "with steps on, saving a summary hides only what the prompt leaves out",
    async run() {
      // A summary covers m1-m20 while m21 already exists; tail 10. The prompt keeps m11-m21, so the save must hide m1-m10.
      const messages = rows(21);
      const plan = (step?: number) =>
        planSummaryEntryHiding({
          messages,
          entries: [],
          entryMessageIds: rows(20).map((row) => row.id),
          tail: 10,
          historyDropStep: step,
        }).entryHideIds;
      assert.deepEqual(
        plan(10),
        rows(10).map((row) => row.id),
        "steps: the tail ends at the newest summarised message",
      );
      assert.deepEqual(
        plan(),
        rows(11).map((row) => row.id),
        "no step: the newest ten stay",
      );
      // Turning hiding on later follows the same boundary.
      const hidden: string[] = [];
      await summaryHidingPatch(
        {
          listMessages: async () => messages,
          bulkSetHiddenFromAI: async (_chatId, ids) => {
            hidden.push(...ids);
            return ids;
          },
        },
        "chat",
        { hideSummarisedMessages: false },
        {
          hideSummarisedMessages: true,
          summaryTailMessages: 10,
          historyDropStep: 10,
          summaryEntries: [{ id: "e1", content: "Recap", enabled: true, messageIds: rows(20).map((row) => row.id) }],
        },
      );
      assert.deepEqual(
        hidden,
        rows(10).map((row) => row.id),
      );
      // What the save hides matches what the prompt cap leaves out.
      const kept = capSummarizedHistory(
        messages.filter((row) => !hidden.includes(row.id)),
        {
          hideSummarisedMessages: true,
          summaryTailMessages: 10,
          historyDropStep: 10,
          summaryEntries: [{ id: "e1", content: "Recap", enabled: true, messageIds: rows(20).map((row) => row.id) }],
        },
      ).messages;
      assert.equal(kept[0]!.id, "m11");
    },
  },
  {
    name: "with steps on, summarised messages leave only when a new summary is saved",
    run() {
      // A summary covers m1-m20; the chat then grows without a new one.
      const meta = (step?: number) => ({
        hideSummarisedMessages: true,
        summaryTailMessages: 10,
        historyDropStep: step,
        summaryEntries: [{ id: "e1", content: "Recap", enabled: true, messageIds: rows(20).map((row) => row.id) }],
      });
      const start = (count: number, step?: number) => capSummarizedHistory(rows(count), meta(step)).messages[0]!.id;
      assert.deepEqual(
        [20, 24, 29].map((count) => start(count, 10)),
        ["m11", "m11", "m11"],
        "held between summaries",
      );
      assert.deepEqual(
        [20, 24, 29].map((count) => start(count)),
        ["m11", "m15", "m20"],
        "no step: slides per turn",
      );
      // Steps do not hide the backlog: with nothing visible covered, it counts the same as without them.
      const uncovered = (step?: number) =>
        capSummarizedHistory(rows(10), {
          ...meta(step),
          summaryTailMessages: 2,
          summaryEntries: [{ id: "e0", content: "Recap", enabled: true, messageIds: ["gone"] }],
        }).backlog;
      assert.equal(uncovered(10), uncovered());
      assert.equal(uncovered(), 8);
      // The next summary covers up to m30: the start jumps once.
      const next = {
        ...meta(10),
        summaryEntries: [{ id: "e1", content: "Recap", enabled: true, messageIds: rows(30).map((row) => row.id) }],
      };
      assert.equal(capSummarizedHistory(rows(31), next).messages[0]!.id, "m21");
    },
  },
];

await runNamedCases(cases);
