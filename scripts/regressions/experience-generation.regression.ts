// #5135 regression: POST /api/game/:chatId/experience-generation — the host-run
// one-shot structured generation call for game-surface Experiences.
//
// Pinned behaviors:
//   1. Gates: missing chat → 404; a stamped conversation-mode chat and an
//      unstamped game chat → 409; a malformed body → 400. None of them reach
//      the provider.
//   2. Happy path: parsed JSON comes back as {ok, data}; the provider request
//      carries the package's schema as response_format json_schema and a
//      max_tokens floor of at least 2048.
//   3. Repair round-trip: a prose first reply triggers exactly one corrective
//      re-ask (bad output as an assistant turn + a corrective user turn) that
//      converges to 200.
//   4. Truncation (finish_reason "length" + cut JSON) → 422 truncated:true.
//   5. Garbage on both attempts → 422 truncated:false with the raw text so the
//      package can degrade to its own defaults.
import assert from "node:assert/strict";
import { characterDataSchema } from "../../packages/shared/src/schemas/character.schema.js";
import Fastify from "../../packages/server/node_modules/fastify/fastify.js";
import { errorHandler } from "../../packages/server/src/middleware/error-handler.js";
import { rateLimitHook } from "../../packages/server/src/middleware/rate-limit.js";
import { gameRoutes } from "../../packages/server/src/routes/game.routes.js";
import { createChatsStorage } from "../../packages/server/src/services/storage/chats.storage.js";
import { createConnectionsStorage } from "../../packages/server/src/services/storage/connections.storage.js";
import { startFakeProvider } from "./fixtures/fake-provider.js";

const { getDB, closeDB } = await import("../../packages/server/src/db/connection.js");
const db = await getDB();
const chats = createChatsStorage(db);
const connections = createConnectionsStorage(db);
const { createLorebooksStorage } = await import("../../packages/server/src/services/storage/lorebooks.storage.js");
const { createCharactersStorage } = await import("../../packages/server/src/services/storage/characters.storage.js");
const { personaWriteFromEncoded } = await import("../../packages/server/src/services/personas/persona-card-storage.js");
const lorebooks = createLorebooksStorage(db);
const characters = createCharactersStorage(db);
const createdLorebookIds: string[] = [];
const createdPersonaIds: string[] = [];
const createdCharacterIds: string[] = [];
const createdChatIds: string[] = [];
let createdConnectionId: string | null = null;
let previousMainFallbackId: string | null = null;

// ── Mock OpenAI-compatible provider ──────────────────────────────────────────
type Scenario = "happy" | "setup" | "repair" | "truncated" | "garbage" | "empty-then-stream" | "slow-happy";
let scenario: Scenario = "happy";
let upstreamBodies: Array<Record<string, unknown>> = [];

// Longer than a page, so the repair turn shows whether the model sees its whole answer again.
const proseReply = `${"in prose about a quiet colony. ".repeat(300)}REPLY_END`;
const VALID_BRIEF = JSON.stringify({ version: 1, theme: "sci-fi-colony", settlementName: "Meridian Base" });

const mockProvider = await startFakeProvider(async (_request, response, raw) => {
  const body = JSON.parse(raw) as Record<string, unknown>;
  upstreamBodies.push(body);
  const attempt = upstreamBodies.length;
  const respond = (content: string, finishReason = "stop") => {
    response.writeHead(200, { "content-type": "application/json" });
    response.end(JSON.stringify({ choices: [{ message: { content }, finish_reason: finishReason }] }));
  };
  const respondStream = (content: string) => {
    response.writeHead(200, { "content-type": "text/event-stream" });
    response.end(
      `data: ${JSON.stringify({ choices: [{ delta: { content } }] })}\n\n` +
        `data: ${JSON.stringify({ choices: [{ delta: {}, finish_reason: "stop" }] })}\n\ndata: [DONE]\n\n`,
    );
  };
  if (scenario === "happy") return respond(VALID_BRIEF);
  if (scenario === "setup")
    return respond(
      JSON.stringify({
        storyArc: "Explore the valley",
        worldOverview: "A quiet valley",
        plotTwists: ["An old road has reopened"],
        startingNpcs: [{ name: "Mira", description: "A local guide" }],
      }),
    );
  if (scenario === "repair")
    return attempt === 1 ? respond(`Sure! Here is your world, ${proseReply}`) : respond(VALID_BRIEF);
  if (scenario === "truncated") return respond('{"version":1,"theme":"sci-fi', "length");
  if (scenario === "empty-then-stream") {
    // Buffered path: empty content stamped finish_reason "length" — the exact
    // reasoning-model failure the streamed rescue exists for. The rescue must
    // not be condemned by this discarded finish reason.
    if (body.stream === true) return respondStream(VALID_BRIEF);
    return respond("", "length");
  }
  if (scenario === "slow-happy") {
    await new Promise((resolve) => setTimeout(resolve, 400));
    return respond(VALID_BRIEF);
  }
  return respond("no json here, ever");
});
const mockBaseUrl = `${mockProvider.origin}/v1`;

const app = Fastify();
app.decorate("db", db);
// The production ZodError → 400 mapping, so the malformed-body case pins the
// status a real client sees rather than a bare-harness 500.
app.setErrorHandler(errorHandler);
await app.register(gameRoutes, { prefix: "/api/game" });

const EXPERIENCE_ID = "experience-generation-test";
const post = (chatId: string, payload: unknown) =>
  app.inject({ method: "POST", url: `/api/game/${chatId}/experience-generation`, payload: payload as object });

const BASE_BODY = {
  instructions: "You produce a world brief. Reply with ONLY a JSON object.",
  userContent: "Theme: sci-fi colony. Settlement of 30 people, one mayor.",
  schema: { type: "object", properties: { version: { type: "number" } }, required: ["version"] },
};

async function createExperienceChat(name: string, mode = "game", stamp = true) {
  const chat = await chats.create({ name, mode, characterIds: [] } as Parameters<typeof chats.create>[0]);
  assert.ok(chat);
  createdChatIds.push(chat.id);
  if (stamp) await chats.patchMetadata(chat.id, () => ({ gameExperienceId: EXPERIENCE_ID }));
  if (createdConnectionId) await chats.update(chat.id, { connectionId: createdConnectionId });
  return chat;
}

let scenarioFailed = false;
let scenarioError: unknown;
try {
  previousMainFallbackId = (await connections.getFallbackForMain())?.id ?? null;
  const conn = await connections.create({
    name: "experience-generation mock",
    provider: "custom",
    baseUrl: mockBaseUrl,
    apiKey: "test",
    model: "mock-model",
    // Keep the route's fallback wrapper from escaping this fixture into a
    // developer's configured fallback when the empty-response case runs.
    fallbackForMain: true,
  } as Parameters<typeof connections.create>[0]);
  createdConnectionId = conn.id;

  // ── 1. Gates, none of which may reach the provider ──
  {
    upstreamBodies = [];
    assert.equal((await post("no-such-chat-5135", BASE_BODY)).statusCode, 404, "missing chat is a clean 404");

    const conversation = await createExperienceChat("stamped conversation", "conversation", true);
    assert.equal((await post(conversation.id, BASE_BODY)).statusCode, 409, "stamped conversation chat refused");

    const unstamped = await createExperienceChat("unstamped game", "game", false);
    assert.equal((await post(unstamped.id, BASE_BODY)).statusCode, 409, "unstamped game chat refused");

    const stamped = await createExperienceChat("gate bad body");
    assert.equal((await post(stamped.id, { userContent: "no instructions" })).statusCode, 400, "malformed body is 400");
    assert.equal(upstreamBodies.length, 0, "no gate case reached the provider");
  }

  // ── 2. Happy path with schema passthrough (exact wire shape, not just type) ──
  {
    scenario = "happy";
    upstreamBodies = [];
    const chat = await createExperienceChat("happy path");
    const res = await post(chat.id, BASE_BODY);
    assert.equal(res.statusCode, 200, res.body);
    const body = res.json();
    assert.equal(body.ok, true);
    assert.equal(body.data.theme, "sci-fi-colony", "parsed JSON comes back as data");
    assert.equal(upstreamBodies.length, 1, "one provider call");
    // The route emits the FLAT json_schema form; the chat-completions
    // normalizer re-nests it, so the wire body must carry the package's
    // ACTUAL schema and name under json_schema, with strict defaulting off.
    const responseFormat = upstreamBodies[0]?.response_format as
      { type?: string; json_schema?: { name?: string; schema?: unknown; strict?: boolean } } | undefined;
    assert.equal(responseFormat?.type, "json_schema", "package schema forwarded as provider structured output");
    assert.equal(responseFormat?.json_schema?.name, "experience_generation", "schema name survives to the wire");
    assert.deepEqual(responseFormat?.json_schema?.schema, BASE_BODY.schema, "schema content survives to the wire");
    assert.notEqual(responseFormat?.json_schema?.strict, true, "strict is opt-in, not forced");
    const maxTokens = upstreamBodies[0]?.max_tokens ?? upstreamBodies[0]?.max_completion_tokens;
    assert.ok(typeof maxTokens === "number" && maxTokens >= 2_048, `max tokens floored (got ${String(maxTokens)})`);
  }

  // The reply schema spends context too, before any provider request is billed (#6146).
  {
    const chat = await createExperienceChat("Schema context reserve");
    await connections.update(conn.id, { maxContext: 8_192 });
    upstreamBodies = [];
    const largeSchema = { type: "object", description: "Schema guidance. ".repeat(380) };
    const crowded = await post(chat.id, {
      instructions: "I".repeat(15_000),
      userContent: "U".repeat(7_000),
      schema: largeSchema,
    });
    assert.equal(crowded.statusCode, 422, "Schema overhead must be counted before spending a call");
    assert.equal(crowded.json().code, "context_limit");
    assert.equal(upstreamBodies.length, 0);
    const small = await post(chat.id, { ...BASE_BODY, schema: largeSchema });
    assert.equal(small.statusCode, 200, small.body);
    assert.equal(upstreamBodies.length, 1, "A schema that fits still reaches the provider");
    // Texts have no length of their own: long ones go in whole when the connection's window holds them.
    await connections.update(conn.id, { maxContext: 32_768 });
    upstreamBodies = [];
    const instructions = `${"World guidance. ".repeat(1_500)}INSTRUCTIONS_END`;
    const userContent = `${"A quiet harbour town. ".repeat(600)}WISHES_END`;
    const long = await post(chat.id, { ...BASE_BODY, instructions, userContent });
    assert.equal(long.statusCode, 200, long.body);
    const sent = JSON.stringify(upstreamBodies[0]);
    assert.ok(sent.includes(instructions) && sent.includes(userContent), "both texts are sent whole");
  }

  // The whole-persona macro includes newly authored dialogue in selected Experience lore.
  {
    const chat = await createExperienceChat("Persona dialogue in selected lore");
    const companion = await characters.create(characterDataSchema.parse({ name: "Dialogue guide" }));
    assert.ok(companion);
    createdCharacterIds.push(companion.id);
    const persona = await characters.createPersona({
      persona: {
        name: "Dialogue traveler",
        description: "",
        summary: "METADATA_SYNOPSIS_STAYS_PRIVATE",
        mes_example: "{{user}}: TRAVELER_DIALOGUE_REACHES_EXPERIENCE {{char}}.",
      },
    });
    assert.ok(persona);
    createdPersonaIds.push(persona.id);
    await chats.update(chat.id, { personaId: persona.id, characterIds: [companion.id] });
    const book = await lorebooks.create({ name: "Persona dialogue reference" });
    createdLorebookIds.push(book.id);
    const entry = await lorebooks.createEntry({
      lorebookId: book.id,
      name: "Selected identity",
      content: "Identity: {{persona}}",
    });
    assert.ok(entry);
    upstreamBodies = [];
    const complete = await post(chat.id, { ...BASE_BODY, lorebookEntryIds: [entry.id] });
    assert.equal(complete.statusCode, 200, complete.body);
    const messages = JSON.stringify(upstreamBodies[0]?.messages);
    assert.ok(
      messages.includes("Dialogue traveler: TRAVELER_DIALOGUE_REACHES_EXPERIENCE Dialogue guide."),
      "selected lore resolves both speaker macros in authored persona dialogue",
    );
    assert.ok(
      !messages.includes("{{user}}") && !messages.includes("{{char}}"),
      "speaker macros never reach the provider",
    );
    assert.ok(
      !messages.includes("METADATA_SYNOPSIS_STAYS_PRIVATE"),
      "the metadata summary stays outside model prompts",
    );

    // Built-in setup sends the same new dialogue even when no lorebook is active.
    scenario = "setup";
    for (const includeLore of [false, true]) {
      await chats.patchMetadata(chat.id, () => ({
        gameSetupConfig: {
          genre: "Fantasy",
          setting: "A quiet valley",
          tone: "Hopeful",
          difficulty: "normal",
          playerGoals: "Explore",
          gmMode: "standalone",
          rating: "sfw",
          partyCharacterIds: [companion.id],
          activeLorebookEntryIds: includeLore ? [entry.id] : [],
        },
      }));
      upstreamBodies = [];
      const setup = await app.inject({
        method: "POST",
        url: "/api/game/setup",
        payload: { chatId: chat.id, connectionId: conn.id, streaming: false },
      });
      assert.equal(setup.statusCode, 200, setup.body);
      assert.equal(upstreamBodies.length, 1);
      const setupMessages = JSON.stringify(upstreamBodies[0]?.messages);
      assert.ok(
        setupMessages.includes(
          "Example dialogue: Dialogue traveler: TRAVELER_DIALOGUE_REACHES_EXPERIENCE Dialogue guide.",
        ),
        "built-in setup resolves persona dialogue speaker macros before the model call",
      );
      assert.ok(!setupMessages.includes("{{user}}") && !setupMessages.includes("{{char}}"));
      assert.ok(!setupMessages.includes("METADATA_SYNOPSIS_STAYS_PRIVATE"));
    }
    scenario = "happy";
  }

  // Selected lore must arrive whole after macros, or fail visibly without a call (#6145).
  {
    const chat = await createExperienceChat("Expanded world lore");
    const persona = await characters.createPersona({
      persona: { name: "World traveler", description: "Traveler lore. ".repeat(150) },
    });
    assert.ok(persona);
    createdPersonaIds.push(persona.id);
    await chats.update(chat.id, { personaId: persona.id });
    const book = await lorebooks.create({ name: "Expanded selected lore" });
    createdLorebookIds.push(book.id);
    const entry = await lorebooks.createEntry({
      lorebookId: book.id,
      name: "Long history",
      content: "GHEAD " + "{{personaDescription}}".repeat(100) + "x".repeat(50_000) + " GTAIL_MARKER_END",
    });
    assert.ok(entry);
    await connections.update(conn.id, { maxContext: 1_000_000 });
    upstreamBodies = [];
    const complete = await post(chat.id, { ...BASE_BODY, lorebookEntryIds: [entry.id] });
    assert.equal(complete.statusCode, 200, complete.body);
    const system = (upstreamBodies[0]?.messages as Array<{ role: string; content: string }>).find(
      (message) => message.role === "system",
    )!.content;
    assert.ok(system.includes("GTAIL_MARKER_END"), "Macro expansion must not silently cut selected lore");
    assert.equal(complete.json().lorebook.includedEntries, 1);
    await connections.update(conn.id, { maxContext: 8_192 });
    upstreamBodies = [];
    const oversized = await post(chat.id, { ...BASE_BODY, lorebookEntryIds: [entry.id] });
    assert.equal(oversized.statusCode, 422, oversized.body);
    assert.equal(oversized.json().code, "context_limit");
    assert.match(oversized.json().error, /macro expansion limit/);
    assert.equal(upstreamBodies.length, 0, "Bounded macro expansion must fail before a paid request");
    await connections.update(conn.id, { maxContext: 32_768 });
  }

  // Legacy unnamed outlets cannot be reported as fully injected (#6152).
  {
    const chat = await createExperienceChat("Unnamed selected outlet");
    const book = await lorebooks.create({ name: "Outlet selection" });
    createdLorebookIds.push(book.id);
    const entry = await lorebooks.createEntry({
      lorebookId: book.id,
      name: "Unnamed",
      position: 7,
      content: "UNNAMEDMARK",
    });
    const ordinary = await lorebooks.createEntry({ lorebookId: book.id, name: "Visible", content: "VISIBLEMARK" });
    assert.ok(entry && ordinary);
    upstreamBodies = [];
    const missingName = await post(chat.id, { ...BASE_BODY, lorebookEntryIds: [entry.id, ordinary.id] });
    assert.equal(missingName.statusCode, 200, missingName.body);
    assert.equal(missingName.json().lorebook.includedEntries, 1, "An unplaced outlet is not counted as injected");
    await lorebooks.updateEntry(entry.id, { outletName: "world" });
    upstreamBodies = [];
    const named = await post(chat.id, { ...BASE_BODY, lorebookEntryIds: [entry.id, ordinary.id] });
    assert.equal(named.statusCode, 200, named.body);
    assert.equal(named.json().lorebook.includedEntries, 2);
    assert.ok(JSON.stringify(upstreamBodies[0]?.messages).includes("UNNAMEDMARK"));
  }

  // ── 2b. A complete streamed rescue is not condemned by the discarded
  //        buffered call's finish reason ──
  {
    scenario = "empty-then-stream";
    upstreamBodies = [];
    const chat = await createExperienceChat("streamed rescue");
    const res = await post(chat.id, BASE_BODY);
    assert.equal(res.statusCode, 200, res.body);
    assert.equal(res.json().data.settlementName, "Meridian Base", "complete streamed JSON is accepted");
    assert.equal(upstreamBodies.length, 2, "buffered call + streamed rescue");
  }

  // ── 3. Repair round-trip ──
  {
    scenario = "repair";
    upstreamBodies = [];
    const chat = await createExperienceChat("repair round trip");
    const res = await post(chat.id, BASE_BODY);
    assert.equal(res.statusCode, 200, res.body);
    assert.equal(res.json().data.settlementName, "Meridian Base");
    assert.equal(upstreamBodies.length, 2, "exactly one corrective re-ask");
    const retryMessages = upstreamBodies[1]?.messages as Array<{ role: string; content: string }>;
    assert.ok(
      retryMessages.some((m) => m.role === "assistant" && m.content.endsWith(proseReply)),
      "the retry shows the model its whole bad output",
    );
    assert.ok(
      retryMessages.some((m) => m.role === "user" && m.content.includes("corrected JSON")),
      "the retry carries the corrective instruction",
    );
  }

  // ── 4. Truncation is diagnosed, not retried into a wall ──
  {
    scenario = "truncated";
    upstreamBodies = [];
    const chat = await createExperienceChat("truncated");
    const res = await post(chat.id, BASE_BODY);
    assert.equal(res.statusCode, 422, res.body);
    const body = res.json();
    assert.equal(body.truncated, true, "truncation flagged");
    assert.ok(String(body.error).includes("larger-context"), "actionable truncation message");
    assert.equal(upstreamBodies.length, 1, "no futile retry after truncation");
  }

  // ── 5. Garbage both times degrades with the raw text ──
  {
    scenario = "garbage";
    upstreamBodies = [];
    const chat = await createExperienceChat("garbage twice");
    const res = await post(chat.id, BASE_BODY);
    assert.equal(res.statusCode, 422, res.body);
    const body = res.json();
    assert.equal(body.truncated, false);
    assert.ok(String(body.raw).includes("no json here"), "raw text returned for package-side degradation");
    assert.equal(upstreamBodies.length, 2, "one repair attempt, then give up");
  }

  // ── 6. A held per-chat lock fast-fails as chat_busy instead of parking ──
  {
    scenario = "slow-happy";
    upstreamBodies = [];
    const chat = await createExperienceChat("chat busy");
    const first = post(chat.id, BASE_BODY);
    await new Promise((resolve) => setTimeout(resolve, 100));
    const second = await post(chat.id, BASE_BODY);
    assert.equal(second.statusCode, 409, second.body);
    assert.equal(second.json().code, "chat_busy", "concurrent call fast-fails with a busy code");
    assert.ok(second.headers["retry-after"], "busy response carries Retry-After");
    const firstRes = await first;
    assert.equal(firstRes.statusCode, 200, "the in-flight call still completes");
  }

  // ── 7. The rate-limit wall holds for percent-encoded paths too ──
  // The hook runs on a separate instance so its buckets never throttle the
  // functional cases above. An unstamped chat 409s before the provider, so
  // burning the budget costs nothing upstream.
  {
    const limited = Fastify();
    limited.decorate("db", db);
    limited.setErrorHandler(errorHandler);
    limited.addHook("onRequest", rateLimitHook);
    await limited.register(gameRoutes, { prefix: "/api/game" });
    try {
      const unstamped = await createExperienceChat("rate limited", "game", false);
      const plain = `/api/game/${unstamped.id}/experience-generation`;
      const encoded = `/api/game/${unstamped.id}/experience%2Dgeneration`;
      let firstLimited = -1;
      for (let i = 1; i <= 21; i++) {
        const res = await limited.inject({ method: "POST", url: plain, payload: BASE_BODY as object });
        if (res.statusCode === 429) {
          firstLimited = i;
          break;
        }
        assert.equal(res.statusCode, 409, `pre-limit request ${i} hits the gate, not the provider`);
      }
      assert.equal(firstLimited, 21, "the dedicated 20/min wall engages on the 21st call");
      const encodedRes = await limited.inject({ method: "POST", url: encoded, payload: BASE_BODY as object });
      assert.equal(
        encodedRes.statusCode,
        429,
        "a percent-encoded path shares the same rule bucket instead of escaping to the default class",
      );
    } finally {
      await limited.close();
    }
  }
  // Selected Experience lore reads the chat's effective Persona card.
  {
    scenario = "happy";
    const chat = await createExperienceChat("Alternative persona lore");
    const persona = await characters.createPersona(
      personaWriteFromEncoded({
        name: "Scoped traveler",
        description: "BASE EXPERIENCE PERSONA",
        cardFieldAlternatives: JSON.stringify([
          {
            id: "experience-description",
            field: "description",
            value: "ALTERNATIVE EXPERIENCE PERSONA",
            chatIds: [chat.id],
          },
        ]),
      }),
    );
    assert.ok(persona);
    createdPersonaIds.push(persona.id);
    await chats.update(chat.id, { personaId: persona.id });
    const book = await lorebooks.create({ name: "Alternative Experience lore" });
    createdLorebookIds.push(book.id);
    const entry = await lorebooks.createEntry({
      lorebookId: book.id,
      name: "Selected identity",
      content: "Identity: {{personaDescription}}",
    });
    assert.ok(entry);
    upstreamBodies = [];
    const result = await post(chat.id, { ...BASE_BODY, lorebookEntryIds: [entry.id] });
    assert.equal(result.statusCode, 200, result.body);
    const sent = JSON.stringify(upstreamBodies[0]?.messages);
    assert.match(sent, /ALTERNATIVE EXPERIENCE PERSONA/);
    assert.doesNotMatch(sent, /BASE EXPERIENCE PERSONA/);
    assert.equal((await characters.getPersona(persona.id))!.data.description, "BASE EXPERIENCE PERSONA");
  }
} catch (error) {
  scenarioFailed = true;
  scenarioError = error;
}

let cleanupFailed = false;
let firstCleanupError: unknown;
const runCleanup = async (cleanup: () => Promise<unknown>) => {
  try {
    await cleanup();
  } catch (error) {
    if (!cleanupFailed) firstCleanupError = error;
    cleanupFailed = true;
  }
};

for (const chatId of createdChatIds) await runCleanup(() => chats.remove(chatId));
for (const bookId of createdLorebookIds) await runCleanup(() => lorebooks.remove(bookId));
for (const personaId of createdPersonaIds) await runCleanup(() => characters.removePersona(personaId));
for (const characterId of createdCharacterIds) await runCleanup(() => characters.remove(characterId));
if (createdConnectionId) await runCleanup(() => connections.remove(createdConnectionId));
if (previousMainFallbackId) {
  await runCleanup(() => connections.update(previousMainFallbackId, { fallbackForMain: true }));
}
await runCleanup(() => app.close());
await runCleanup(() => mockProvider.close());
await runCleanup(closeDB);

if (scenarioFailed) {
  if (cleanupFailed) {
    throw new AggregateError(
      [scenarioError, firstCleanupError],
      "Experience-generation regression and cleanup both failed",
      { cause: scenarioError },
    );
  }
  throw scenarioError;
}
if (cleanupFailed) throw firstCleanupError;
console.log("experience-generation regression passed");
