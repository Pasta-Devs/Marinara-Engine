/**
 * The Older Summaries marker (#11149). In a preset that has one, the older summaries semantic retrieval recalls go
 * there and Chat Summary keeps the recent ones. Without an active marker, with nothing recalled, or under Advanced
 * Memory, the prompt is what it was. The present message range sits in the context block before the newest message,
 * once, with or without trackers, in a reply, a dry run and Peek Prompt.
 */
import assert from "node:assert/strict";
import { startFakeProvider, writeEventStream } from "../fixtures/fake-provider.js";
import { promptSection } from "../fixtures/prompt-helpers.js";
import { makeTempStore } from "../fixtures/temp-store.js";

const store = makeTempStore("older-summaries-marker");
process.env.NODE_ENV = "test";
process.env.MARINARA_LITE = "true";
process.env.LOG_LEVEL = "silent";

const { default: Fastify } = await import("../../../packages/server/node_modules/fastify/fastify.js");
const { getDB } = await import("../../../packages/server/src/db/connection.js");
const { chatsRoutes } = await import("../../../packages/server/src/routes/chats.routes.js");
const { generateRoutes } = await import("../../../packages/server/src/routes/generate.routes.js");
const { assemblePrompt } = await import("../../../packages/server/src/services/prompt/assembler.js");
const { buildCommittedTrackerContextBlock } =
  await import("../../../packages/server/src/services/generation/committed-tracker-context.js");
const { buildChatSummaryPromptLayout, splitRecalledSummaries } =
  await import("../../../packages/server/src/services/generation/roleplay-summary-retrieval.js");
const { createCharactersStorage } = await import("../../../packages/server/src/services/storage/characters.storage.js");
const { createChatsStorage } = await import("../../../packages/server/src/services/storage/chats.storage.js");
const { createConnectionsStorage } =
  await import("../../../packages/server/src/services/storage/connections.storage.js");
const { createPromptsStorage } = await import("../../../packages/server/src/services/storage/prompts.storage.js");
const { characterDataSchema, compileChatSummaryEntries, createChatSummaryEntry } =
  await import("../../../packages/shared/dist/index.js");

const db = await getDB();
const maukie = await createCharactersStorage(db).create(characterDataSchema.parse({ name: "Maukie" }));
const pantalone = await createCharactersStorage(db).create(characterDataSchema.parse({ name: "Pantalone" }));
assert(maukie && pantalone);

// --- The assembler: where each summary goes ---
{
  const dragon = createChatSummaryEntry({
    id: "dragon",
    title: "Dragon",
    content: "The dragon took {{user}}'s oath.",
    messageIds: ["m1", "m2"],
    privateNotes: [
      { characterIds: [maukie.id], text: "Maukie lied." },
      { characterIds: [pantalone.id], text: "Pantalone knew." },
    ],
  });
  const harbor = createChatSummaryEntry({
    id: "harbor",
    title: "Harbor",
    content: "They reached the harbor.",
    messageIds: ["m3", "m4"],
  });
  const entries = [dragon, harbor];
  const options = {
    includeHeaders: false,
    historyContext: {
      messageOrder: new Map(["m1", "m2", "m3", "m4", "m5", "m6"].map((id, index) => [id, index + 1])),
      sentPositions: new Set([5, 6]),
      lastUserPosition: 5,
    },
    characterNames: new Map([
      [maukie.id, "Maukie"],
      [pantalone.id, "Pantalone"],
    ]),
  };
  const recalled = new Set(["dragon"]);

  type Marker = { id: string; type: string; enabled?: boolean; groupId?: string };
  const CHAT_SUMMARY: Marker = { id: "summary", type: "chat_summary" };
  const HISTORY: Marker = { id: "history", type: "chat_history" };
  const OLDER: Marker = { id: "older", type: "older_summaries" };
  const names: Record<string, string> = {
    chat_summary: "Chat Summary",
    chat_history: "Chat History",
    older_summaries: "Older Summaries",
  };
  const assemble = async (
    markers: Marker[],
    extra: Record<string, unknown> = {},
    wrapFormat = "xml",
    recalledIds: Set<string> | undefined = recalled,
    summaryEntries = entries,
  ) =>
    (
      await assemblePrompt({
        db,
        preset: {
          id: "older",
          name: "Older",
          sectionOrder: JSON.stringify(["main", ...markers.map((marker) => marker.id)]),
          groupOrder: JSON.stringify(["off-group"]),
          wrapFormat,
          parameters: "{}",
          variableGroups: "[]",
          variableValues: "{}",
        },
        sections: [
          promptSection({ id: "main", identifier: "main", name: "Main", content: "Write the next reply." }),
          ...markers.map((marker) =>
            promptSection({
              id: marker.id,
              identifier: marker.id,
              name: names[marker.type]!,
              isMarker: "true",
              markerConfig: JSON.stringify({ type: marker.type }),
              enabled: marker.enabled === false ? "false" : "true",
              groupId: marker.groupId ?? null,
            }),
          ),
        ],
        groups: [
          {
            id: "off-group",
            presetId: "older",
            name: "Off",
            parentGroupId: null,
            order: 0,
            enabled: "false",
            createdAt: "",
          },
        ],
        choiceBlocks: [],
        chatChoices: {},
        chatId: "older",
        characterIds: [maukie.id],
        groupCharacterIds: [maukie.id, pantalone.id],
        personaName: "Mari",
        personaDescription: "",
        chatMessages: [
          { role: "user", content: "MSG_1" },
          { role: "assistant", content: "MSG_2" },
          { role: "user", content: "MSG_3" },
        ],
        chatSummary: compileChatSummaryEntries(summaryEntries),
        chatSummaryLayout: buildChatSummaryPromptLayout(summaryEntries, { ...options, recalledOlderIds: recalledIds }),
        recalledSummaries: splitRecalledSummaries(summaryEntries, recalledIds, options),
        deferMessagePostProcessing: true,
        enableAgents: false,
        ...extra,
      } as Parameters<typeof assemblePrompt>[0])
    ).messages
      .map((message) => message.content)
      .join("\n");

  for (const wrapFormat of ["xml", "markdown", "none"]) {
    const text = await assemble([CHAT_SUMMARY, HISTORY, OLDER], {}, wrapFormat);
    const at = (needle: string) => {
      assert.equal(text.split(needle).length, 2, `${wrapFormat}: "${needle}" once:\n${text}`);
      return text.indexOf(needle);
    };
    assert.ok(at("They reached the harbor.") < at("MSG_1"), `${wrapFormat}: the recent summary is before the history`);
    assert.ok(at("The dragon took Mari's oath.") > at("MSG_3"), `${wrapFormat}: the recalled one is at the marker`);
    assert.ok(at("[Known only to Maukie: Maukie lied.]") > at("The dragon took Mari's oath."), "its note goes along");
    assert.ok(!text.includes("Pantalone knew"), `${wrapFormat}: another character's note stays out`);
    assert.ok(!/recent[_ ]summaries/iu.test(text), `${wrapFormat}: no wrapper of its own in Chat Summary:\n${text}`);
  }
  const xml = await assemble([CHAT_SUMMARY, HISTORY, OLDER]);
  assert.match(xml, /<older_summaries>\s*The dragon took Mari's oath\.[^<]*<\/older_summaries>/u, "one wrapper");
  assert.equal(xml.split("<older_summaries>").length, 2, xml);

  // Resolved once, as in Chat Summary: a name that looks like a macro stays as it is in both places.
  const oath = /The dragon took .*? oath\./u;
  const odd = { personaName: "{{char}}" };
  assert.equal(
    oath.exec(await assemble([CHAT_SUMMARY, HISTORY, OLDER], odd))?.[0],
    oath.exec(await assemble([CHAT_SUMMARY, HISTORY], odd))?.[0],
  );

  // Exactly the prompt from before: no marker, a hidden one, one in a hidden group.
  const without = await assemble([CHAT_SUMMARY, HISTORY]);
  assert.match(without, /<older_summaries>[^]*dragon[^]*<recent_summaries>[^]*harbor[^]*<chat_history>/u);
  assert.equal(await assemble([CHAT_SUMMARY, HISTORY], { recalledSummaries: null }), without);
  assert.equal(await assemble([CHAT_SUMMARY, HISTORY, { ...OLDER, enabled: false }]), without);
  assert.equal(await assemble([CHAT_SUMMARY, HISTORY, { ...OLDER, groupId: "off-group" }]), without);

  // Nothing recalled (retrieval off, or it couldn't choose): all of it stays in Chat Summary, the marker is empty.
  assert.equal(splitRecalledSummaries(entries, undefined, options), null);
  assert.equal(splitRecalledSummaries(entries, new Set(), options), null);
  const nothingRecalled = new Set<string>();
  assert.equal(
    await assemble([CHAT_SUMMARY, HISTORY, OLDER], {}, "xml", nothingRecalled),
    await assemble([CHAT_SUMMARY, HISTORY], {}, "xml", nothingRecalled),
  );
  // Advanced Memory places summaries itself.
  const advancedMemory = { blocks: [], enabled: true };
  assert.equal(
    await assemble([CHAT_SUMMARY, HISTORY, OLDER], { advancedMemory }),
    await assemble([CHAT_SUMMARY, HISTORY], { advancedMemory }),
  );

  // Only recalled summaries went in: they are at the marker alone, though the compiled text holds them too.
  for (const markers of [
    [CHAT_SUMMARY, HISTORY, OLDER],
    [HISTORY, OLDER],
  ]) {
    const only = await assemble(markers, {}, "xml", recalled, [dragon]);
    assert.equal(only.split("The dragon took").length, 2, only);
    assert.ok(only.indexOf("The dragon took") > only.indexOf("MSG_3"), only);
    assert.ok(!only.includes("<chat_summary>"), "an empty Chat Summary is left out");
  }
  // No Chat Summary marker: the recent ones still go where they always did without one.
  const fallback = await assemble([HISTORY, OLDER]);
  assert.ok(fallback.indexOf("They reached the harbor.") < fallback.indexOf("MSG_1"), fallback);
  assert.equal(fallback.split("The dragon took").length, 2, fallback);
  // A second marker adds nothing.
  assert.equal(
    (await assemble([CHAT_SUMMARY, HISTORY, OLDER, { ...OLDER, id: "older-2" }])).split("The dragon took").length,
    2,
  );
}

// --- The context block: the range line alone, or above the trackers ---
const RANGE = "Present message range in the context is: #1–#2.";
{
  const none = { chatEnableAgents: false, activeAgentIds: [], latestGameState: null, chatMetadata: {} };
  const block = (wrapFormat: "xml" | "markdown" | "none", trackers: boolean, presentRange: string | null) =>
    buildCommittedTrackerContextBlock({
      ...none,
      ...(trackers
        ? { chatEnableAgents: true, activeAgentIds: ["world-state"], latestGameState: { location: "The lab" } }
        : {}),
      wrapFormat,
      presentRange,
    });
  assert.equal(block("xml", false, RANGE), `<context>\n    ${RANGE}\n</context>`);
  assert.equal(block("markdown", false, RANGE), `# Context\n${RANGE}`, "no note about trackers without trackers");
  assert.equal(block("none", false, RANGE), `Context:\n${RANGE}`);
  assert.equal(block("xml", false, null), null);
  for (const wrapFormat of ["xml", "markdown", "none"] as const) {
    const trackers = block(wrapFormat, true, null)!;
    const both = block(wrapFormat, true, RANGE)!;
    assert.ok(both.indexOf(RANGE) < both.indexOf("The lab"), both);
    assert.equal(
      both.replace(RANGE, "").replace(/\s+/gu, " "),
      trackers.replace(/\s+/gu, " "),
      "the trackers read the same with the line above them",
    );
  }
}

// --- A whole reply, dry run and Peek Prompt ---
const sent: Array<Array<{ role: string; content: string }>> = [];
const provider = await startFakeProvider((request, response, raw) => {
  const body = JSON.parse(raw);
  if (request.url?.endsWith("/embeddings")) {
    // Anything about the dragon points one way, everything else another.
    const data = body.input.map((text: string, index: number) => ({
      index,
      embedding: /dragon/iu.test(text) ? [1, 0] : [0, 1],
    }));
    response.setHeader("content-type", "application/json");
    response.end(JSON.stringify({ data }));
    return;
  }
  sent.push(body.messages);
  writeEventStream(response, [
    { choices: [{ index: 0, delta: { content: "A reply." } }] },
    { choices: [{ index: 0, delta: {}, finish_reason: "stop" }] },
    "[DONE]",
  ]);
});
const app = Fastify();
app.decorate("db", db);
app.decorate("activeGenerations", new Map());
await app.register(generateRoutes, { prefix: "/api/generate" });
await app.register(chatsRoutes, { prefix: "/api/chats" });

try {
  const chats = createChatsStorage(db);
  const connection = await createConnectionsStorage(db).create({
    name: "Older summaries fixture",
    provider: "custom",
    baseUrl: `${provider.origin}/v1`,
    model: "fixture",
    apiKey: "fixture",
    embeddingModel: "fixture-embed",
    maxContext: 131072,
    maxTokensOverride: 256,
  });
  assert(connection);
  const presets = createPromptsStorage(db);
  const makePreset = async (older: boolean) => {
    const preset = await presets.create({ name: "Fixture", parameters: { maxTokens: 256 }, wrapFormat: "xml" });
    assert(preset);
    for (const type of ["chat_summary", "chat_history", ...(older ? ["older_summaries"] : []), "recent_history"]) {
      await presets.createSection({
        presetId: preset.id,
        identifier: type,
        name: type.replace("_", " "),
        isMarker: true,
        markerConfig: {
          type,
          ...(type === "recent_history" ? { recentHistoryOptions: { recentMessages: 2 } } : {}),
        },
      } as Parameters<typeof presets.createSection>[0]);
    }
    return preset.id;
  };
  const makeChat = async (promptPresetId: string | null, metadata: Record<string, unknown> = {}) => {
    const chat = await chats.create({
      name: "Older",
      mode: "roleplay",
      characterIds: [maukie.id],
      connectionId: connection.id,
      promptPresetId,
    } as Parameters<typeof chats.create>[0]);
    assert(chat);
    const ids: string[] = [];
    const texts = ["S1.", "S2.", "S3.", "S4.", "S5.", "S6.", "Where is the dragon?"];
    for (const [index, content] of texts.entries()) {
      const role = index % 2 ? "assistant" : "user";
      const message = await chats.createMessage({
        chatId: chat.id,
        role,
        characterId: role === "user" ? null : maukie.id,
        content,
      });
      assert(message);
      ids.push(message.id);
    }
    const entry = (id: string, content: string, messageIds: string[]) =>
      createChatSummaryEntry({ id, title: id, content, enabled: true, messageIds });
    const summaryEntries = [
      entry("old", "The dragon sleeps under the hill.", ids.slice(0, 2)),
      entry("recent", "The ship left port.", ids.slice(2, 4)),
    ];
    await chats.patchMetadata(chat.id, {
      enableAgents: false,
      enableTools: false,
      enableMemoryRecall: false,
      // Retrieval leaves out a summary whose messages are still among the newest ones the prompt sends.
      hideSummarisedMessages: true,
      summaryTailMessages: 2,
      summaryIncludeHeaders: true,
      semanticSummaryRetrievalEnabled: true,
      semanticSummaryRecentCount: 1,
      semanticSummaryOlderCount: 1,
      // Saved together, as the app does.
      summaryEntries,
      summary: compileChatSummaryEntries(summaryEntries),
      ...metadata,
    });
    return chat.id;
  };
  const flat = (messages: Array<{ content: unknown }>) =>
    messages
      .map((message) => (typeof message.content === "string" ? message.content : JSON.stringify(message.content)))
      .join("\n");
  const dryRun = async (chatId: string, extra: Record<string, unknown> = {}) => {
    const response = await app.inject({
      method: "POST",
      url: "/api/generate/dryRun",
      payload: { chatId, returnPrompt: true, injectChatSummary: true, injectTrackers: true, ...extra },
    });
    assert.equal(response.statusCode, 200, response.body);
    return flat(response.json().prompt.messages);
  };
  const peek = async (chatId: string) => {
    const response = await app.inject({ method: "POST", url: `/api/chats/${chatId}/peek-prompt`, payload: {} });
    assert.equal(response.statusCode, 200, response.body);
    return flat(response.json().messages);
  };
  const reply = async (chatId: string) => {
    const response = await app.inject({ method: "POST", url: "/api/generate/", payload: { chatId } });
    assert.equal(response.statusCode, 200, response.body);
    assert(!response.body.includes('"type":"error"'), response.body);
    return flat(sent.at(-1)!);
  };
  /** The range line once, inside a context block that comes after the summary and right before the newest message. */
  const assertRange = (text: string, label: string) => {
    assert.equal(text.split("Present message range in the context is:").length, 2, `${label}: once\n${text}`);
    const block = /<context>\s*Present message range in the context is: #\d+–#\d+[^]*?<\/context>/u.exec(text);
    assert(block, `${label}: in the context block\n${text}`);
    assert(text.includes("The ship left port."), `${label}: has the recent summary\n${text}`);
    assert(text.indexOf("The ship left port.") < block.index, `${label}: not in the summary`);
    assert(block.index < text.indexOf("Where is the dragon?"), `${label}: before the newest message\n${text}`);
    assert(block.index > text.indexOf("S6."), `${label}: after the rest of the history\n${text}`);
  };

  const withMarker = await makeChat(await makePreset(true));
  const assertPlaced = (text: string, label: string) => {
    assert.equal(text.split("The dragon sleeps").length, 2, `${label}: once\n${text}`);
    assert(text.indexOf("The ship left port.") < text.indexOf("S1."), `${label}: recent before the history\n${text}`);
    assert(text.indexOf("The dragon sleeps") > text.indexOf("S5."), `${label}: recalled after Chat History\n${text}`);
    assert(text.indexOf("The dragon sleeps") < text.indexOf("S6."), `${label}: and before Recent History\n${text}`);
    assertRange(text, label);
  };
  // Peek's own preview runs no retrieval, so it shows every summary in Chat Summary; a saved request is exact.
  const preview = await peek(withMarker);
  assert.match(preview, /The dragon sleeps[^]*The ship left port[^]*S1\./u);
  assertRange(preview, "peek preview");
  assertPlaced(await dryRun(withMarker), "dry run");
  assertPlaced(await reply(withMarker), "reply");
  assertPlaced(await peek(withMarker), "peek of the saved request");

  const withoutMarker = await makeChat(await makePreset(false));
  // Dry runs that leave parts out: the line goes with the summary, not with the trackers.
  assertRange(await dryRun(withoutMarker, { injectTrackers: false }), "dry run without trackers");
  assert(!(await dryRun(withoutMarker, { injectChatSummary: false })).includes("Present message range"));
  const parts = (promptParts: Record<string, unknown>) => dryRun(withoutMarker, { promptParts });
  // An extension's own parts: with trackers the block goes where the extension orders them, else as in a reply.
  const withTrackers = await parts({ includeChatSummary: true, includeTrackers: true });
  assert.equal(withTrackers.split("Present message range").length, 2, withTrackers);
  assert.match(withTrackers, /<\/chat_summary>\s*<context>\s*Present message range[^<]*<\/context>/u);
  assertRange(await parts({ includeChatSummary: true }), "custom parts without trackers");
  assertRange(
    await parts({ includeChatSummary: true, order: ["chatSummary", "history", "lastMessage"] }),
    "custom order without trackers",
  );
  assert(!(await parts({ includeTrackers: true })).includes("Present message range"), "custom parts, no summary");
  for (const [label, text] of [
    ["dry run", await dryRun(withoutMarker)],
    ["reply", await reply(withoutMarker)],
  ] as const) {
    assert.match(text, /The dragon sleeps[^]*The ship left port[^]*S1\./u, `${label}, no marker: in Chat Summary`);
    assertRange(text, `${label}, no marker`);
  }

  // No preset at all: the summary joins the system prompt, the line still goes before the newest message.
  const presetless = await makeChat(null);
  for (const [label, text] of [
    ["peek", await peek(presetless)],
    ["dry run", await dryRun(presetless)],
    ["reply", await reply(presetless)],
  ] as const) {
    assertRange(text, `${label}, no preset`);
  }

  // A dry run that adds the wrappers itself closes the history before the context block.
  for (const injectTrackers of [false, true]) {
    const wrapped = await dryRun(presetless, { wrapLastMessage: true, injectTrackers });
    assert.match(
      wrapped,
      /<chat_history>[^]*<\/chat_history>\s*<context>\s*Present message range[^<]*<\/context>\s*<last_message>/u,
      wrapped,
    );
  }

  // A narrator message at the end is the newest one, so the line goes before it, not before your last message.
  const narrated = await makeChat(null);
  await chats.createMessage({ chatId: narrated, role: "narrator", characterId: null, content: "Night falls." });
  for (const [label, text] of [
    ["peek", await peek(narrated)],
    ["dry run", await dryRun(narrated)],
  ] as const) {
    assert.match(
      text,
      /Where is the dragon\?[^]*Present message range[^]*Night falls\./u,
      `${label}, narrator last\n${text}`,
    );
  }

  // Headers off: no range line and no context block for it.
  const headersOff = await makeChat(await makePreset(true), { summaryIncludeHeaders: false });
  for (const text of [await peek(headersOff), await dryRun(headersOff), await reply(headersOff)]) {
    assert(!text.includes("Present message range") && !text.includes("<context>"), text);
  }
} finally {
  await app.close();
  await provider.close();
  await store.remove();
}
