/**
 * Hidden or summarized messages missing between two sent ones leave a line in the prompt, so the replies on both sides
 * don't read (or get joined) as one, and the present message range names the real pieces. It follows Summary headers &
 * present range. A reply, a dry run and Peek Prompt agree.
 */
import assert from "node:assert/strict";
import { startFakeProvider, writeEventStream } from "../fixtures/fake-provider.js";
import { runNamedCases, type RegressionCase } from "../fixtures/named-cases.js";
import { makeTempStore } from "../fixtures/temp-store.js";

const store = makeTempStore("history-gap-markers");
process.env.NODE_ENV = "test";
process.env.MARINARA_LITE = "true";
process.env.LOG_LEVEL = "silent";

const { default: Fastify } = await import("../../../packages/server/node_modules/fastify/fastify.js");
const { getDB } = await import("../../../packages/server/src/db/connection.js");
const { chatsRoutes } = await import("../../../packages/server/src/routes/chats.routes.js");
const { generateRoutes } = await import("../../../packages/server/src/routes/generate.routes.js");
const { presentMessageRanges, withHistoryGapMarkers } =
  await import("../../../packages/server/src/services/generation/history-gaps.js");
const { createCharactersStorage } = await import("../../../packages/server/src/services/storage/characters.storage.js");
const { createChatsStorage } = await import("../../../packages/server/src/services/storage/chats.storage.js");
const { createConnectionsStorage } =
  await import("../../../packages/server/src/services/storage/connections.storage.js");
const { createPromptsStorage } = await import("../../../packages/server/src/services/storage/prompts.storage.js");
const { characterDataSchema, compileChatSummaryEntries, createChatSummaryEntry } =
  await import("../../../packages/shared/dist/index.js");

const entry = (id: string, timeframe: string, messageIds: string[]) =>
  createChatSummaryEntry({ id, title: id, content: `${id} happened.`, timeframe, enabled: true, messageIds });

const helper = () => {
  const chat = (extras: Record<number, Record<string, unknown>>) =>
    Array.from({ length: 8 }, (_, index) => ({
      id: `m${index + 1}`,
      content: extras[index + 1]?.blank ? "" : `T${index + 1}`,
      extra: extras[index + 1] ?? {},
    }));
  const lines = (extras: Record<number, Record<string, unknown>>, sent: number[], summaryEntries: unknown = []) => {
    const messages = sent.map((position) => ({
      id: `m${position}` as string | null,
      role: "assistant",
      content: `T${position}`,
      contextKind: "history",
    }));
    return withHistoryGapMarkers(messages, { allMessages: chat(extras), summaryEntries }).map((message) =>
      message.id ? message.content : `${message.role}/${message.contextKind}: ${message.content}`,
    );
  };
  const hidden = { hiddenFromAI: true };
  assert.deepEqual(lines({ 3: hidden, 4: hidden }, [1, 2, 5, 6]), [
    "T1",
    "T2",
    "user/injection: [Messages #3–#4 are left out here]",
    "T5",
    "T6",
  ]);
  assert.deepEqual(lines({ 3: hidden }, [2, 4]), ["T2", "user/injection: [Message #3 is left out here]", "T4"]);
  // Times come from the summaries over the first and the last missing message.
  const time = (entries: unknown[]) =>
    lines({ 2: hidden, 3: hidden, 4: hidden, 5: hidden }, [1, 6], entries)[1]!.replace(/^.*left out here/u, "");
  assert.equal(time([entry("a", "Day 1", ["m2", "m3"]), entry("b", "Day 3", ["m4", "m5"])]), " · Day 1 → Day 3]");
  assert.equal(time([entry("a", "Day 1", ["m2", "m3"]), entry("b", "Day 1", ["m4", "m5"])]), " · Day 1]");
  assert.equal(time([entry("a", "Day 1", ["m2", "m3"])]), " · from Day 1]");
  assert.equal(time([entry("b", "Day 3", ["m4", "m5"])]), " · until Day 3]");
  const undated = (id: string) => entry(id, "", ["m2", "m3", "m4", "m5"]);
  assert.equal(
    time([undated("a"), entry("b", "Day 2", ["m2", "m3", "m4", "m5"]), undated("c")]),
    " · Day 2]",
    "a summary without a time does not hide one that has it",
  );
  assert.equal(time([entry("b", "Day 2", ["m3", "m4"])]), "]", "a summary over neither end gives no time");
  assert.equal(time([{ ...entry("a", "Day 1", ["m2", "m5"]), enabled: false }]), "]", "a turned-off summary neither");

  // Nothing the story misses, or nothing the reader may be told about.
  for (const [label, extra] of Object.entries({
    "commands only": { hiddenFromAI: true, commandOnly: true },
    empty: { hiddenFromAI: true, blank: true },
    "hidden from one character": { hiddenFromAICharacterIds: ["maukie"] },
  })) {
    assert.deepEqual(lines({ 2: extra }, [1, 3]), ["T1", "T3"], label);
    assert.deepEqual(presentMessageRanges(chat({ 2: extra }), new Set([1, 3])), [{ first: 1, last: 3 }], label);
  }
  assert.deepEqual(lines({ 1: hidden, 8: hidden }, [2, 3, 7]).slice(0, 2), ["T2", "T3"], "no line at the start");
  // A pinned message from before the message limit marks itself; the limit's cut is not a hidden stretch.
  assert.deepEqual(lines({ 1: { pinnedToContext: true }, 3: hidden }, [1, 6]), ["T1", "T6"]);
  assert.deepEqual(presentMessageRanges(chat({ 3: hidden }), new Set([1, 2, 4, 7, 8])), [
    { first: 1, last: 2 },
    { first: 4, last: 4 },
    { first: 7, last: 8 },
  ]);
  const same = [{ id: "m1", role: "user", content: "T1" }];
  assert.equal(withHistoryGapMarkers(same, null), same, "off: untouched");
};

// --- A whole reply, dry run and Peek Prompt ---
type Turn = { role: string; content: string };
const sent: Turn[][] = [];
const provider = await startFakeProvider((_request, response, raw) => {
  sent.push(JSON.parse(raw).messages);
  writeEventStream(response, [
    { choices: [{ index: 0, delta: { content: "A reply." } }] },
    { choices: [{ index: 0, delta: {}, finish_reason: "stop" }] },
    "[DONE]",
  ]);
});
const db = await getDB();
const app = Fastify();
app.decorate("db", db);
app.decorate("activeGenerations", new Map());
await app.register(generateRoutes, { prefix: "/api/generate" });
await app.register(chatsRoutes, { prefix: "/api/chats" });

try {
  const maukie = await createCharactersStorage(db).create(characterDataSchema.parse({ name: "Maukie" }));
  const chats = createChatsStorage(db);
  const connection = await createConnectionsStorage(db).create({
    name: "Gap fixture",
    provider: "custom",
    baseUrl: `${provider.origin}/v1`,
    model: "fixture",
    apiKey: "fixture",
    maxContext: 131072,
    maxTokensOverride: 256,
  });
  assert(maukie && connection);
  const presets = createPromptsStorage(db);
  const preset = await presets.create({ name: "Gap", parameters: { maxTokens: 256 }, wrapFormat: "xml" });
  assert(preset);
  for (const type of ["chat_summary", "chat_history"])
    await presets.createSection({
      presetId: preset.id,
      identifier: type,
      name: type,
      isMarker: true,
      markerConfig: { type },
    } as Parameters<typeof presets.createSection>[0]);

  // #2 and #9 are both the character's, and #3–#8 between them are summarized away.
  const makeChat = async (promptPresetId: string | null, metadata: Record<string, unknown> = {}) => {
    const chat = await chats.create({
      name: "Gap",
      mode: "roleplay",
      characterIds: [maukie.id],
      connectionId: connection.id,
      promptPresetId,
    } as Parameters<typeof chats.create>[0]);
    assert(chat);
    const ids: string[] = [];
    for (const [index, role] of [..."uauauauuau"].entries()) {
      const message = await chats.createMessage({
        chatId: chat.id,
        role: role === "u" ? "user" : "assistant",
        characterId: role === "u" ? null : maukie.id,
        content: `Text ${index + 1}.`,
      });
      ids.push(message!.id);
    }
    const summaryEntries = [entry("Harbor", "Day 1", ids.slice(2, 5)), entry("Voyage", "Day 3", ids.slice(5, 8))];
    await chats.patchMetadata(chat.id, {
      enableAgents: false,
      enableTools: false,
      enableMemoryRecall: false,
      hideSummarisedMessages: true,
      summaryTailMessages: 2,
      summaryIncludeHeaders: true,
      summaryEntries,
      summary: compileChatSummaryEntries(summaryEntries),
      ...metadata,
    });
    return { id: chat.id, ids };
  };
  const paths = {
    dryRun: async (chatId: string, userMessage?: string): Promise<Turn[]> => {
      const response = await app.inject({
        method: "POST",
        url: "/api/generate/dryRun",
        payload: { chatId, userMessage, returnPrompt: true, injectChatSummary: true, injectTrackers: true },
      });
      assert.equal(response.statusCode, 200, response.body);
      return response.json().prompt.messages;
    },
    peek: async (chatId: string): Promise<Turn[]> => {
      const response = await app.inject({
        method: "POST",
        url: `/api/chats/${chatId}/peek-prompt`,
        payload: { current: true },
      });
      assert.equal(response.statusCode, 200, response.body);
      return response.json().messages;
    },
    reply: async (chatId: string): Promise<Turn[]> => {
      const requests = sent.length;
      const response = await app.inject({ method: "POST", url: "/api/generate/", payload: { chatId } });
      assert.equal(response.statusCode, 200, response.body);
      assert(!response.body.includes('"type":"error"'), response.body);
      assert(sent.length > requests, "the reply reached the provider");
      return sent.at(-1)!;
    },
  };
  const cases: RegressionCase[] = [{ name: "the lines themselves", run: helper }];
  const add = (name: string, run: RegressionCase["run"]) => cases.push({ name, run });

  const LINE = "[Messages #3–#8 are left out here · Day 1 → Day 3]";
  add("a reply, a dry run and Peek Prompt show the same line", async () => {
    for (const presetId of [preset.id, null]) {
      const chat = await makeChat(presetId);
      for (const [name, read] of Object.entries(paths)) {
        const turns = await read(chat.id);
        const label = `${name}, ${presetId ? "preset" : "no preset"}\n${JSON.stringify(turns, null, 2)}`;
        const before = turns.findIndex((turn) => turn.content.includes("Text 2."));
        assert.equal(turns[before]?.role, "assistant", label);
        assert(!turns[before]!.content.includes("Text 9."), label);
        assert.deepEqual(
          { role: turns[before + 1]?.role, content: turns[before + 1]?.content },
          { role: "user", content: LINE },
          label,
        );
        assert.equal(turns[before + 2]?.role, "assistant", label);
        assert(turns[before + 2]!.content.includes("Text 9."), label);
        const text = turns.map((turn) => turn.content).join("\n");
        assert.equal(text.split("left out here").length, 2, label);
        assert(!/Text [3-8]\./u.test(text), label);
        assert(
          text.includes(
            "Present message range in the context is: #1–#2, #9–#10, with the last user message being #10.",
          ),
          label,
        );
      }
    }
  });

  add("a gap right before or right after your own message", async () => {
    // A gap right before your newest message: the line joins your turn, ahead of your words, and you still speak last.
    const beforeUser = await makeChat(preset.id, { summaryEntries: [], summary: null });
    for (const index of [7, 8]) await chats.updateMessageExtra(beforeUser.ids[index]!, { hiddenFromAI: true });
    // A gap right after your message: the line follows it.
    const afterUser = await makeChat(preset.id, { summaryEntries: [], summary: null });
    for (const index of [5, 6, 7]) await chats.updateMessageExtra(afterUser.ids[index]!, { hiddenFromAI: true });
    for (const [name, read] of Object.entries(paths)) {
      const before = await read(beforeUser.id);
      const lastTurn = before.at(-1)!;
      assert.equal(lastTurn.role, "user", name);
      assert.match(lastTurn.content, /Text 7\.[^]*\[Messages #8–#9 are left out here\][^]*Text 10\./u, name);
      const after = await read(afterUser.id);
      const index = after.findIndex((turn) => turn.content.includes("#6–#8 are left out here"));
      assert.match(after[index]!.content, /Text 5\.[^]*\[Messages #6–#8 are left out here\]$/u, name);
      assert.equal(after[index]!.role, "user", name);
      assert.match(after[index + 1]!.content, /^(?:(?!Text \d)[^])*Text 9\./u, name);
      assert.equal(after[index + 1]!.role, "assistant", name);
      assert(after.at(-1)!.role === "user" && after.at(-1)!.content.includes("Text 10."), name);
    }
  });

  add("the message after the gap is not saved yet", async () => {
    // The chat's last message is hidden, and the next one isn't in the saved chat yet: an unsent message in a dry run,
    // or the first character's reply when a second one answers in the same turn.
    const unsent = await makeChat(preset.id, { summaryEntries: [], summary: null });
    await chats.updateMessageExtra(unsent.ids[9]!, { hiddenFromAI: true });
    const unsentText = (await paths.dryRun(unsent.id, "Unsent words.")).map((turn) => turn.content).join("\n");
    assert.match(unsentText, /Text 9\.[^]*\[Message #10 is left out here\][^]*Unsent words\./u);
  });

  add("a second character answers right after the gap", async () => {
    const tabby = await createCharactersStorage(db).create(characterDataSchema.parse({ name: "Tabby" }));
    assert(tabby);
    const group = await makeChat(preset.id, {
      summaryEntries: [],
      summary: null,
      groupChatMode: "individual",
      groupResponseOrder: "sequential",
    });
    await chats.update(group.id, { characterIds: [maukie.id, tabby.id] });
    await chats.updateMessageExtra(group.ids[9]!, { hiddenFromAI: true });
    const groupStart = sent.length;
    await paths.reply(group.id);
    const [firstPrompt, secondPrompt] = sent
      .slice(groupStart)
      .map((turns) => turns.map((turn) => turn.content).join("\n"));
    assert(firstPrompt && secondPrompt, "both characters answered");
    assert(!firstPrompt.includes("left out here"), firstPrompt);
    assert.match(secondPrompt, /Text 9\.[^]*\[Message #10 is left out here\]/u);
  });

  add("hidden by hand, and the switch off", async () => {
    // Hidden by hand, with no summary at all: the line stands without a time.
    const byHand = await makeChat(preset.id, { summaryEntries: [], summary: null });
    await chats.updateMessageExtra(byHand.ids[3]!, { hiddenFromAI: true });
    // The switch off: as before, and no line.
    const off = await makeChat(preset.id, { summaryIncludeHeaders: false });
    for (const [name, read] of Object.entries(paths)) {
      const text = (await read(byHand.id)).map((turn) => turn.content).join("\n");
      assert.match(text, /Text 3\.[^]*\[Message #4 is left out here\][^]*Text 5\./u, name);
      const offText = (await read(off.id)).map((turn) => turn.content).join("\n");
      assert(offText.includes("Text 2.") && !offText.includes("left out here"), `${name}\n${offText}`);
    }
  });

  add("the preset leaves out a summarized message that is still visible", async () => {
    const noNarrator = await presets.create({ name: "No narrator", parameters: { maxTokens: 256 }, wrapFormat: "xml" });
    await presets.createSection({
      presetId: noNarrator!.id,
      identifier: "chat_history",
      name: "chat_history",
      isMarker: true,
      markerConfig: { type: "chat_history", chatHistoryOptions: { includeSystemMessages: false } },
    } as Parameters<typeof presets.createSection>[0]);
    const chat = await makeChat(noNarrator!.id, { hideSummarisedMessages: false, summaryEntries: [], summary: null });
    const narrator = await chats.createMessage({
      chatId: chat.id,
      role: "narrator",
      characterId: null,
      content: "Narrated.",
    });
    await chats.createMessage({ chatId: chat.id, role: "assistant", characterId: maukie.id, content: "Text 12." });
    await chats.createMessage({ chatId: chat.id, role: "user", characterId: null, content: "Text 13." });
    await chats.patchMetadata(chat.id, { summaryEntries: [entry("Storm", "Day 4", [narrator!.id])] });
    for (const [name, read] of Object.entries(paths)) {
      const text = (await read(chat.id)).map((turn) => turn.content).join("\n");
      assert(!text.includes("Narrated."), `${name}\n${text}`);
      assert.match(text, /Text 10\.[^]*\[Message #11 is left out here · Day 4\][^]*Text 12\./u, name);
    }
  });

  add("the message after the gap is a DM text the next reply adds", async () => {
    const chat = await makeChat(preset.id, { summaryEntries: [], summary: null });
    const last = await chats.createMessage({
      chatId: chat.id,
      role: "assistant",
      characterId: maukie.id,
      content: "Text 11.",
    });
    await chats.updateMessageExtra(last!.id, { hiddenFromAI: true });
    const direct = await chats.create({
      name: "DM",
      mode: "conversation",
      characterIds: [maukie.id],
      connectionId: connection.id,
      promptPresetId: null,
    } as Parameters<typeof chats.create>[0]);
    await chats.patchMetadata(direct!.id, { dmOriginChatId: chat.id, dmTargetCharacterId: maukie.id });
    // Only a text newer than the story's last reply is added.
    await new Promise((done) => setTimeout(done, 50));
    await chats.createMessage({
      chatId: direct!.id,
      role: "assistant",
      characterId: maukie.id,
      content: "The door is open.",
      extra: {
        sentInfluences: [{ influenceId: "i", targetChatId: chat.id, targetChatName: "Gap", content: "An open door." }],
      },
    } as Parameters<typeof chats.createMessage>[0]);
    for (const name of ["dryRun", "reply"] as const) {
      const text = (await paths[name](chat.id)).map((turn) => turn.content).join("\n");
      assert.match(text, /Text 10\.[^]*\[Message #11 is left out here\][^]*The door is open\./u, `${name}\n${text}`);
    }
  });

  await runNamedCases(cases);
} finally {
  await app.close();
  await provider.close();
  await store.remove();
}
console.log("History gap markers regression passed");
