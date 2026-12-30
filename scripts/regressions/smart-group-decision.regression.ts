/**
 * Smart response order answered by the Decision model.
 *
 * The rules are pinned directly, then four real generate runs prove the wiring: the
 * Decision model's verdicts choose the speaker without a chat-model selector call, the
 * last speaker yields to someone else with a reason, a failing Decision model falls
 * back to the chat-model selector, and with the switch off nothing asks it at all.
 */
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { startFakeProvider } from "./fixtures/fake-provider.js";
import { makeTempStore } from "./fixtures/temp-store.js";

const store = makeTempStore("smart-group-decision");
process.env.NODE_ENV = "test";
process.env.MARINARA_LITE = "true";
process.env.LOG_LEVEL = "silent";

const { estimateTextTokens } = await import("../../packages/shared/src/index.js");
const { chooseSmartResponders, smartOrderQuestions, smartOrderState } =
  await import("../../packages/server/src/services/generation/smart-group-decision.js");

// ── the rules ──────────────────────────────────────────────────────────────────

const ids = ["a", "b", "c"];
const answers = (entries: Record<string, number>) => new Map(Object.entries(entries));
const choose = (
  entries: Record<string, number>,
  mode: "conversation" | "roleplay",
  lastSpeakerId: string | null = null,
  threshold = 0.5,
) => chooseSmartResponders({ answers: answers(entries), candidateIds: ids, lastSpeakerId, threshold, mode });

assert.deepEqual(choose({ a: 0.2, b: 0.9, c: 0.6 }, "roleplay"), ["b"], "roleplay takes the single most likely");
assert.deepEqual(
  choose({ a: 0.2, b: 0.9, c: 0.6 }, "conversation"),
  ["b", "c"],
  "conversation takes everyone with a reason, most likely first",
);
assert.deepEqual(choose({ a: 0.2, b: 0.9, c: 0.6 }, "roleplay", "b"), ["c"], "the last speaker yields");
assert.deepEqual(
  choose({ a: 0.2, b: 0.9, c: 0.1 }, "roleplay", "b"),
  ["b"],
  "but speaks again when nobody else has a reason",
);
assert.deepEqual(
  choose({ a: 0.3, b: 0.4, c: 0.1 }, "roleplay", "b"),
  ["a"],
  "nobody over the threshold: the most likely who did not just speak",
);
assert.deepEqual(choose({ a: 0.7, b: 0.7, c: 0.7 }, "roleplay"), ["a"], "a tie keeps roster order");
assert.deepEqual(choose({ a: 0.12, b: 0.08 }, "roleplay", null, 0.1), ["a"], "the threshold is the model's own");
assert.equal(choose({}, "roleplay"), null, "no answers is no choice, so the chat model decides");

const roster = [
  { id: "a", name: "Aya", status: "online", talkativeness: 70, about: "x".repeat(2000) },
  { id: "b", name: "Bram" },
];
const questions = smartOrderQuestions(roster);
assert.deepEqual(
  questions.map((question) => question.id),
  ["a", "b"],
);
assert.match(questions[0]!.instructions, /^Aya has a natural, immediate reason to respond/u);
const transcript = Array.from({ length: 12 }, (_, index) => ({
  role: index % 2 ? "assistant" : "user",
  name: index % 2 ? "Aya" : "Player",
  content: `line ${index} ${"word ".repeat(40)}`,
}));
const stateFor = (maxStateTokens: number) =>
  smartOrderState(transcript, roster, maxStateTokens) as {
    recent_messages: Array<{ content: string }>;
    candidates: Array<{ name: string; about?: string }>;
  };
const state = stateFor(600);
assert.equal(state.candidates.length, 2, "every candidate is in the state");
assert.equal(stateFor(8192).candidates[0]!.about, roster[0]!.about, "a long card goes whole when the model holds it");
assert.ok(state.candidates[0]!.about && state.candidates[0]!.about.length < 2000, "and is shortened when it does not");
assert.ok(state.recent_messages.length <= 5, "the transcript is the selector's five turns at most");
assert.match(state.recent_messages.at(-1)!.content, /^line 11/u, "the newest turn is kept");
// Quotes and line breaks take two characters each in the JSON that is sent, and that has to fit.
const quoted = ["Aya", "Bram"].map((name) => ({ id: name, name, about: 'She says "hello".\n'.repeat(1000) }));
const quotedState = smartOrderState([{ role: "user", content: "Hi there." }], quoted, 3500);
const quotedTokens = estimateTextTokens(JSON.stringify(quotedState));
assert.ok(quotedTokens <= 3500 && quotedTokens > 3000, `cards fill the model's input and no more: ${quotedTokens}`);

// ── the real route ─────────────────────────────────────────────────────────────

const requireServer = createRequire(new URL("../../packages/server/package.json", import.meta.url));
const Fastify = requireServer("fastify") as typeof import("fastify").default;
const { getDB } = await import("../../packages/server/src/db/connection.js");
const { generateRoutes } = await import("../../packages/server/src/routes/generate.routes.js");
const { createChatsStorage } = await import("../../packages/server/src/services/storage/chats.storage.js");
const { createConnectionsStorage } = await import("../../packages/server/src/services/storage/connections.storage.js");
const { createCharactersStorage } = await import("../../packages/server/src/services/storage/characters.storage.js");
const { createPromptsStorage } = await import("../../packages/server/src/services/storage/prompts.storage.js");
const { createAppSettingsStorage } = await import("../../packages/server/src/services/storage/app-settings.storage.js");
const { characterDataSchema, DECISION_SMART_ORDER_SETTINGS_KEY, DEFAULT_AGENT_MAX_TOKENS } =
  await import("../../packages/shared/dist/index.js");

let probabilities: Record<string, number> = {};
let decisionFails = false;
let selectorAnswer: string[] = [];
const decisionCalls: Array<{ questions: string[] }> = [];
const selectorCalls: string[] = [];
const selectorRequests: Array<{ url: string; body: Record<string, any> }> = [];
const replies: string[] = [];

const provider = await startFakeProvider((request, response, raw) => {
  const body = JSON.parse(raw || "{}");
  if (request.url?.endsWith("/systemone")) {
    decisionCalls.push({ questions: Object.keys(body.questions ?? {}) });
    if (decisionFails) {
      response.writeHead(500, { "content-type": "application/json" });
      response.end(JSON.stringify({ error: "fixture decision failure" }));
      return;
    }
    const out: Record<string, { type: "noul"; noul: number }> = {};
    for (const id of Object.keys(body.questions ?? {})) out[id] = { type: "noul", noul: probabilities[id] ?? 0 };
    response.writeHead(200, { "content-type": "application/json" });
    response.end(JSON.stringify({ answers: out }));
    return;
  }
  const prompt = JSON.stringify(body.messages ?? []);
  if (prompt.includes("hidden response orchestrator")) {
    selectorCalls.push(prompt);
    selectorRequests.push({ url: request.url ?? "", body });
    response.writeHead(200, { "content-type": "application/json" });
    response.end(
      JSON.stringify({
        choices: [
          { index: 0, message: { role: "assistant", content: JSON.stringify(selectorAnswer) }, finish_reason: "stop" },
        ],
      }),
    );
    return;
  }
  const speaker = /Respond as ([A-Za-z]+)/u.exec(prompt)?.[1] ?? "unknown";
  replies.push(speaker);
  const content = `${speaker} answers.`;
  if (!body.stream) {
    response.writeHead(200, { "content-type": "application/json" });
    response.end(
      JSON.stringify({ choices: [{ index: 0, message: { role: "assistant", content }, finish_reason: "stop" }] }),
    );
    return;
  }
  response.writeHead(200, { "content-type": "text/event-stream" });
  response.end(
    `data: ${JSON.stringify({ choices: [{ index: 0, delta: { content }, finish_reason: null }] })}\n\n` +
      `data: ${JSON.stringify({ choices: [{ index: 0, delta: {}, finish_reason: "stop" }] })}\n\ndata: [DONE]\n\n`,
  );
});

const db = await getDB();
const chats = createChatsStorage(db);
const app = Fastify();
app.decorate("db", db);
app.decorate("activeGenerations", new Map());
await app.register(generateRoutes, { prefix: "/api/generate" });

try {
  const baseUrl = `${provider.origin}/v1`;
  const connections = createConnectionsStorage(db);
  const chatConnection = await connections.create({
    name: "Chat fixture",
    provider: "custom",
    baseUrl,
    model: "fixture",
    apiKey: "fixture",
    maxContext: 8192,
    maxTokensOverride: 256,
  });
  assert(chatConnection);
  const decision = await connections.create({
    name: "Decision fixture",
    provider: "decision",
    decisionSource: "custom",
    baseUrl,
    model: "jev-latest",
    maxStateTokens: 3500,
    defaultForAgents: true,
  });
  assert(decision);
  assert.equal((await connections.getDefaultForDecision())?.id, decision.id);

  const characters = createCharactersStorage(db);
  const cast = await Promise.all(
    ["Aya", "Bram", "Cole"].map((name) => characters.create(characterDataSchema.parse({ name }))),
  );
  assert(cast.every(Boolean));
  const [aya, bram, cole] = cast as Array<{ id: string }>;

  const presets = createPromptsStorage(db);
  const preset = await presets.create({ name: "Smart fixture", parameters: { maxTokens: 256, maxContext: 8192 } });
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
    name: "Smart order proof",
    mode: "roleplay",
    characterIds: [aya!.id, bram!.id, cole!.id],
    connectionId: chatConnection.id,
    promptPresetId: preset.id,
  });
  assert(chat);
  await chats.patchMetadata(chat.id, {
    enableAgents: false,
    enableMemoryRecall: false,
    groupChatMode: "individual",
    groupResponseOrder: "smart",
  });

  const settings = createAppSettingsStorage(db);
  const turnForChat = async (chatId: string, text: string | null, overrides: Record<string, unknown> = {}) => {
    replies.length = 0;
    const response = await app.inject({
      method: "POST",
      url: "/api/generate/",
      payload: { chatId, userMessage: text, ...overrides },
    });
    assert.equal(response.statusCode, 200, response.body);
    assert(!response.body.includes('"type":"error"'), response.body);
    return [...replies];
  };
  const turn = (text: string | null, overrides: Record<string, unknown> = {}) => turnForChat(chat.id, text, overrides);

  // 1. The Decision model picks, and no chat-model selector call is made.
  await settings.set(DECISION_SMART_ORDER_SETTINGS_KEY, "true");
  probabilities = { [aya!.id]: 0.2, [bram!.id]: 0.9, [cole!.id]: 0.6 };
  assert.deepEqual(await turn("Bram, what do you think?"), ["Bram"], "the most likely candidate speaks");
  assert.equal(decisionCalls.length, 1, "one batched decision request for the whole roster");
  assert.deepEqual(decisionCalls[0]!.questions.sort(), [aya!.id, bram!.id, cole!.id].sort());
  assert.equal(selectorCalls.length, 0, "the chat-model selector is not called");

  // 2. The last speaker yields to someone else with a reason.
  probabilities = { [aya!.id]: 0.1, [bram!.id]: 0.95, [cole!.id]: 0.7 };
  assert.deepEqual(await turn("And then?"), ["Cole"], "Bram just spoke, so Cole answers");
  assert.equal(selectorCalls.length, 0);

  // 3. A failing Decision model falls back to the chat-model selector, not to a guess.
  decisionFails = true;
  selectorAnswer = [aya!.id];
  assert.deepEqual(await turn("Anyone?"), ["Aya"], "the chat-model selector chose");
  assert.equal(selectorCalls.length, 1, "exactly one selector call after the failed decision");
  decisionFails = false;

  // 4. With the switch off, the Decision model is not asked at all.
  await settings.remove(DECISION_SMART_ORDER_SETTINGS_KEY);
  const before = decisionCalls.length;
  selectorAnswer = [cole!.id];
  assert.deepEqual(await turn("Still here?"), ["Cole"]);
  assert.equal(decisionCalls.length, before, "no decision request with the switch off");
  assert.equal(selectorCalls.length, 2);

  // 5. Switch left on, but no Decision model chosen any more: the switch is hidden in the
  // panel, yet the stored value is still true. Smart order must behave as before.
  await settings.set(DECISION_SMART_ORDER_SETTINGS_KEY, "true");
  await connections.update(decision.id, { defaultForAgents: false });
  assert.equal(await connections.getDefaultForDecision(), null, "no Decision model is chosen");
  selectorAnswer = [bram!.id];
  const beforeNone = decisionCalls.length;
  assert.deepEqual(await turn("Who's next?"), ["Bram"], "the chat-model selector chose, as before");
  assert.equal(decisionCalls.length, beforeNone, "nothing asked a decision model that is not set");
  assert.equal(selectorCalls.length, 3);

  // The trigger menu can ask Smart once while the group remains in Manual order.
  await chats.patchMetadata(chat.id, { groupResponseOrder: "manual" });
  await connections.update(decision.id, { defaultForAgents: true });
  probabilities = { [aya!.id]: 0.9, [bram!.id]: 0.2, [cole!.id]: 0.1 };
  const decisionBeforeTrigger = decisionCalls.length;
  const selectorBeforeTrigger = selectorCalls.length;
  const messagesBeforeTrigger = await chats.listMessages(chat.id);
  assert.deepEqual(await turn(null, { smartResponse: true }), ["Aya"]);
  assert.equal(decisionCalls.length, decisionBeforeTrigger + 1, "Smart trigger honors the Decision model setting");
  assert.equal(selectorCalls.length, selectorBeforeTrigger, "the existing Decision path avoids a selector call");
  const savedChat = await chats.getById(chat.id);
  assert.equal(JSON.parse(savedChat!.metadata).groupResponseOrder, "manual", "one-off Smart never changes the mode");
  assert.equal(
    (await chats.listMessages(chat.id)).filter((message) => message.role === "user").length,
    messagesBeforeTrigger.filter((message) => message.role === "user").length,
    "a response trigger does not create a user message",
  );
  assert.deepEqual(await turn(null), [], "ordinary Manual triggers still require a named character");
  assert.equal(decisionCalls.length, decisionBeforeTrigger + 1);

  // A guide shapes the reply but an explicit Smart trigger still selects its speaker.
  probabilities = { [aya!.id]: 0.1, [bram!.id]: 0.2, [cole!.id]: 0.9 };
  assert.deepEqual(
    await turn(null, { smartResponse: true, generationGuide: "Answer quietly.", generationGuideSource: "guide" }),
    ["Cole"],
  );
  assert.equal(decisionCalls.length, decisionBeforeTrigger + 2, "guided Smart uses the model selector too");
  assert.deepEqual(await turn(null, { forCharacterId: bram!.id, smartResponse: true }), ["Bram"]);
  assert.equal(decisionCalls.length, decisionBeforeTrigger + 2, "a named trigger always keeps its explicit target");

  await settings.remove(DECISION_SMART_ORDER_SETTINGS_KEY);
  selectorAnswer = [aya!.id];
  assert.deepEqual(await turn(null, { smartResponse: true }), ["Aya"]);
  assert.equal(selectorCalls.length, selectorBeforeTrigger + 1, "with Decision disabled, Smart uses the chat selector");
  assert.equal(decisionCalls.length, decisionBeforeTrigger + 2);
  assert.equal(JSON.parse((await chats.getById(chat.id))!.metadata).groupResponseOrder, "manual");

  // Replying to a character's message makes that character answer, like an @mention, even
  // right after they spoke and when the Decision model would pick someone else (#6978).
  await chats.patchMetadata(chat.id, { groupResponseOrder: "smart" });
  await settings.set(DECISION_SMART_ORDER_SETTINGS_KEY, "true");
  probabilities = { [aya!.id]: 0.1, [bram!.id]: 0.1, [cole!.id]: 0.9 };
  assert.deepEqual(await turn(null, { forCharacterId: bram!.id }), ["Bram"]);
  const bramMessage = (await chats.listMessages(chat.id)).filter((message) => message.role === "assistant").at(-1)!;
  assert.equal(bramMessage.characterId, bram!.id);
  const decisionBeforeReply = decisionCalls.length;
  const selectorBeforeReply = selectorCalls.length;
  assert.deepEqual(
    await turn("Really?", { replyTo: { messageId: bramMessage.id, name: "Bram", content: bramMessage.content } }),
    ["Bram"],
    "the character being replied to answers",
  );
  assert.equal(decisionCalls.length, decisionBeforeReply, "a reply needs no Decision request to pick its speaker");
  assert.equal(selectorCalls.length, selectorBeforeReply, "nor a selector call");
  const ownMessage = (await chats.listMessages(chat.id)).filter((message) => message.role === "user").at(-1)!;
  assert.deepEqual(
    await turn("Anyone else?", { replyTo: { messageId: ownMessage.id, name: "You", content: ownMessage.content } }),
    ["Cole"],
    "a reply to the user's own message addresses no one, so smart order still decides",
  );
  assert.equal(decisionCalls.length, decisionBeforeReply + 1);
  // A reply to a message past the context limit still finds its author in the full chat.
  const ayaMessage = (await chats.listMessages(chat.id))
    .filter((message) => message.role === "assistant" && message.characterId === aya!.id)
    .at(-1)!;
  await chats.patchMetadata(chat.id, { contextMessageLimit: 2 });
  assert.deepEqual(
    await turn("Back to you", { replyTo: { messageId: ayaMessage.id, name: "Aya", content: ayaMessage.content } }),
    ["Aya"],
    "an older quoted message outside the loaded history still addresses its author",
  );
  await chats.patchMetadata(chat.id, { contextMessageLimit: null });

  // A Conversation group in merged mode takes the same addressed character, though Aya is first.
  const mergedChat = await chats.create({
    name: "Conversation merged reply",
    mode: "conversation",
    characterIds: [aya!.id, bram!.id, cole!.id],
    connectionId: chatConnection.id,
    promptPresetId: preset.id,
  });
  assert(mergedChat);
  await chats.patchMetadata(mergedChat.id, {
    enableAgents: false,
    enableMemoryRecall: false,
    groupChatMode: "merged",
    groupResponseOrder: "smart",
  });
  await turnForChat(mergedChat.id, null, { forCharacterId: bram!.id });
  const mergedBramMessage = (await chats.listMessages(mergedChat.id))
    .filter((message) => message.role === "assistant")
    .at(-1)!;
  assert.equal(mergedBramMessage.characterId, bram!.id);
  await turnForChat(mergedChat.id, "Really?", {
    replyTo: { messageId: mergedBramMessage.id, name: "Bram", content: mergedBramMessage.content },
  });
  const mergedReply = (await chats.listMessages(mergedChat.id))
    .filter((message) => message.role === "assistant")
    .at(-1)!;
  assert.notEqual(mergedReply.id, mergedBramMessage.id, "the reply produced a new message");
  assert.equal(
    mergedReply.characterId,
    bram!.id,
    "a Conversation merged group answers as the character being replied to",
  );
  await settings.remove(DECISION_SMART_ORDER_SETTINGS_KEY);

  // A Conversation group in Smart order, with no Decision model: the chat-model selector picks the speakers.
  const conversationCast = await Promise.all(
    ["Dara", "Eli", "Finn", "Gwen"].map((name) =>
      characters.create(
        characterDataSchema.parse({
          name,
          extensions: { conversationStatusOverride: { status: "online", createdAt: new Date().toISOString() } },
        }),
      ),
    ),
  );
  assert(conversationCast.every(Boolean));
  const [dara, eli, finn, gwen] = conversationCast as Array<{ id: string }>;
  const conversationChat = await chats.create({
    name: "Conversation smart order",
    mode: "conversation",
    characterIds: [dara!.id, eli!.id, finn!.id, gwen!.id],
    connectionId: chatConnection.id,
    promptPresetId: preset.id,
  });
  assert(conversationChat);
  await chats.patchMetadata(conversationChat.id, {
    enableAgents: false,
    enableMemoryRecall: false,
    groupChatMode: "individual",
    groupResponseOrder: "smart",
  });
  const lastSelectorRequest = () => selectorRequests.at(-1)!;
  // Conversation replies don't use the preset's "Respond as" line, so read who answered from the saved messages.
  const castNames = new Map([
    [dara!.id, "Dara"],
    [eli!.id, "Eli"],
    [finn!.id, "Finn"],
    [gwen!.id, "Gwen"],
  ]);
  const conversationTurn = async (text: string) => {
    const before = new Set((await chats.listMessages(conversationChat.id)).map((message) => message.id));
    await turnForChat(conversationChat.id, text);
    return (await chats.listMessages(conversationChat.id))
      .filter((message) => message.role === "assistant" && !before.has(message.id))
      .map((message) => castNames.get(message.characterId ?? "") ?? message.characterId);
  };

  // Every character the selector chooses answers, in its order.
  selectorAnswer = [finn!.id, dara!.id];
  assert.deepEqual(await conversationTurn("What should we cook tonight?"), ["Finn", "Dara"]);
  // The selector is told to weigh each character's schedule status and talkativeness, and not to settle on a
  // single speaker just because the group is large.
  const selectorSystem = lastSelectorRequest().body.messages[0].content as string;
  assert.match(selectorSystem, /current schedule status, activity, talkativeness/u);
  assert.match(selectorSystem, /do not default to one responder merely because the group is large/u);
  // With no Agent connection chosen, the selector runs on the chat's own connection.
  assert.equal(lastSelectorRequest().url, "/v1/chat/completions");

  // With an Agent connection chosen, the selector runs there, with that connection's own defaults.
  const agentConnection = await connections.create({
    name: "Agent fixture",
    provider: "custom",
    baseUrl: `${provider.origin}/agents/v1`,
    model: "agent-fixture",
    apiKey: "fixture",
    maxContext: 8192,
    defaultForAgents: true,
  });
  assert(agentConnection);
  await connections.updateDefaultParameters(agentConnection.id, { temperature: 0.65, maxTokens: 900 });
  selectorAnswer = [gwen!.id];
  assert.deepEqual(await conversationTurn("Any other ideas?"), ["Gwen"]);
  assert.equal(lastSelectorRequest().url, "/agents/v1/chat/completions");
  assert.equal(lastSelectorRequest().body.model, "agent-fixture");
  assert.equal(lastSelectorRequest().body.temperature, 0.65);
  assert.equal(lastSelectorRequest().body.max_tokens, 900, "the Agent connection's token default, not a small cap");
  // With no saved token limit, it gets the Agent default, not a small fixed cap.
  await connections.updateDefaultParameters(agentConnection.id, { temperature: 0.65 });
  selectorAnswer = [dara!.id];
  assert.deepEqual(await conversationTurn("Sounds good?"), ["Dara"]);
  assert.equal(lastSelectorRequest().body.max_tokens, DEFAULT_AGENT_MAX_TOKENS);

  // The selector reads long cards and long turns to their end. On a window that cannot hold them it still gets every
  // character's id, the newest turn's end and the frame around the transcript.
  await connections.updateDefaultParameters(agentConnection.id, { temperature: 0.65, maxTokens: 256 });
  await characters.update(finn!.id, { description: `${"Finn keeps a boat. ".repeat(300)}CARD-END` } as never);
  const longTurn = `${"The tide is coming in and nobody moves. ".repeat(120)}TURN-END`;
  await connections.update(agentConnection.id, { maxContext: 32_768 });
  await conversationTurn(longTurn);
  const wholeRequest = lastSelectorRequest().body.messages.at(-1).content as string;
  assert.ok(wholeRequest.includes(`description: ${"Finn keeps a boat. ".repeat(300)}CARD-END`), "the whole card");
  assert.ok(wholeRequest.includes(longTurn), "the whole turn");
  await connections.update(agentConnection.id, { maxContext: 2048 });
  await conversationTurn(longTurn);
  const smallRequest = lastSelectorRequest().body.messages.at(-1).content as string;
  assert.ok(smallRequest.length < wholeRequest.length / 2, "shortened for the small window");
  for (const id of castNames.keys()) assert.ok(smallRequest.includes(`id: ${id}`), "every id stays");
  assert.match(smallRequest, /TURN-END\n<\/recent_transcript>$/u, "the newest turn's end and the frame stay");
  await connections.update(agentConnection.id, { defaultForAgents: false });

  // A user who @mentions someone gets that character, without a selector call, even in Sequential order where
  // everyone would otherwise answer in turn.
  const selectorBeforeMention = selectorRequests.length;
  assert.deepEqual(await conversationTurn("@Eli, you pick."), ["Eli"]);
  assert.equal(selectorRequests.length, selectorBeforeMention);
  await chats.patchMetadata(conversationChat.id, { groupResponseOrder: "sequential" });
  assert.deepEqual(await conversationTurn("@Gwen, what about you?"), ["Gwen"]);

  console.log("smart-group-decision regression passed");
} finally {
  await app.close();
  await provider.close();
  await store.remove();
}
