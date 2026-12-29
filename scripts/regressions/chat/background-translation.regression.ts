import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { setTimeout as delay } from "node:timers/promises";
import { startFakeProvider } from "../fixtures/fake-provider.js";
import { runNamedCases } from "../fixtures/named-cases.js";
import { makeTempStore } from "../fixtures/temp-store.js";

const store = makeTempStore("background-translation");
process.env.NODE_ENV = "test";
process.env.MARINARA_LITE = "true";
process.env.LOG_LEVEL = "silent";
const requireServer = createRequire(new URL("../../../packages/server/package.json", import.meta.url));
const Fastify = requireServer("fastify") as typeof import("fastify").default;
const { generateRoutes } = await import("../../../packages/server/src/routes/generate.routes.js");
const { translateRoutes } = await import("../../../packages/server/src/routes/translate.routes.js");
const { messages: messagesTable } = await import("../../../packages/server/src/db/schema/chats.js");
const { getDB } = await import("../../../packages/server/src/db/connection.js");
const { createChatsStorage } = await import("../../../packages/server/src/services/storage/chats.storage.js");
const { createCharactersStorage } = await import("../../../packages/server/src/services/storage/characters.storage.js");
const { characterDataSchema } = await import("../../../packages/shared/dist/index.js");
const { createConnectionsStorage } =
  await import("../../../packages/server/src/services/storage/connections.storage.js");
const { translateGeneratedMessage } = await import("../../../packages/server/src/services/translation.service.js");
const { DEFAULT_TRANSLATION_SYSTEM_PROMPT, getChatTranslationConfig, resolveTranslationSystemPrompt } =
  await import("../../../packages/shared/src/index.js");
const db = await getDB();
const chats = createChatsStorage(db);
let duringTranslation: (() => Promise<unknown>) | undefined;
let translated = "Zapisane tłumaczenie.";
const prompts: string[] = [];
const requests: Record<string, any>[] = [];
let failingModel = "";
const provider = await startFakeProvider(async (req, res, raw) => {
  const body = JSON.parse(raw);
  requests.push(body);
  if (failingModel && (body.model === failingModel || req.url?.includes(`/${failingModel}:`))) {
    res.writeHead(400, { "content-type": "application/json" });
    res.end(JSON.stringify({ type: "error", error: { type: "invalid_request_error", message: "fixture" } }));
    return;
  }
  if (req.url?.endsWith("/messages")) {
    res.writeHead(200, { "content-type": "application/json" });
    res.end(JSON.stringify({ content: [{ type: "text", text: translated }], stop_reason: "end_turn" }));
    return;
  }
  if (req.url?.includes(":generateContent")) {
    res.writeHead(200, { "content-type": "application/json" });
    res.end(JSON.stringify({ candidates: [{ content: { parts: [{ text: translated }] }, finishReason: "STOP" }] }));
    return;
  }
  if (body.stream) {
    res.writeHead(200, { "content-type": "text/event-stream" });
    res.end(
      `data: ${JSON.stringify({ choices: [{ index: 0, delta: { content: "A saved reply survives later errors." }, finish_reason: "stop" }] })}\n\ndata: [DONE]\n\n`,
    );
    return;
  }
  prompts.push(body.messages.at(-1).content);
  await duringTranslation?.();
  res.writeHead(200, { "content-type": "application/json" });
  res.end(JSON.stringify({ choices: [{ message: { content: translated }, finish_reason: "stop" }] }));
});
try {
  const connection = await createConnectionsStorage(db).create({
    name: "Translation fixture",
    provider: "custom",
    model: "fixture",
    apiKey: "fixture",
    baseUrl: `${provider.origin}/v1`,
    treatAsLocalEndpoint: true,
  });
  const chat = await chats.create({ name: "Translation fixture", mode: "roleplay", characterIds: [] });
  const config = getChatTranslationConfig(chat.id, {
    translationProvider: "ai",
    translationConnectionId: connection.id,
    translationTargetLang: "pl",
  });
  assert.equal(config.outputTargetLanguage, "pl", "legacy language settings still apply");
  const resolve = (messageId: string, swipeIndex = 0, mode = "roleplay") =>
    translateGeneratedMessage(db, { chatId: chat.id, messageId, swipeIndex, mode, config });
  const extra = async (id: string) => JSON.parse((await chats.getMessage(id))!.extra);
  const create = (content: string) => chats.createMessage({ chatId: chat.id, role: "assistant", content });
  const first = await create("An original reply.");
  await resolve(first.id);
  assert.equal((await extra(first.id)).translation, translated);
  assert.equal((await extra(first.id)).translationSource, first.content);
  const beforeCached = prompts.length;
  await resolve(first.id);
  assert.equal(prompts.length, beforeCached, "an already translated source is not sent twice");

  await chats.addSwipe(first.id, "An alternative.");
  duringTranslation = () => chats.setActiveSwipe(first.id, 0);
  translated = "Tłumaczenie alternatywy.";
  await resolve(first.id, 1);
  assert.equal(
    (await extra(first.id)).translation,
    "Zapisane tłumaczenie.",
    "a background swipe cannot overwrite the active one",
  );
  await chats.setActiveSwipe(first.id, 1);
  assert.equal((await extra(first.id)).translation, translated);

  const edited = await create("Before an edit.");
  duringTranslation = () => chats.updateMessageContent(edited.id, "Edited while translating.");
  assert.equal(await resolve(edited.id), null);
  assert.equal((await extra(edited.id)).translation, undefined);
  const hidden = await create("Hide this translation.");
  duringTranslation = () => chats.updateMessageExtra(hidden.id, { translationHidden: true });
  assert.equal(await resolve(hidden.id), null);
  assert.equal((await extra(hidden.id)).translationHidden, true);
  const beforeHidden = prompts.length;
  await resolve(hidden.id);
  assert.equal(prompts.length, beforeHidden, "hidden translations remain hidden without another request");

  duringTranslation = undefined;
  const gameContent =
    'The door opens. [music: quiet] [sheet: target="Mari" op="set" path="hp" value=2] [Note: "Read me"]\n\n[Alice] [main] [happy]: "Welcome, traveler."';
  const game = await create(gameContent);
  await resolve(game.id, 0, "game");
  // The Game screen shows a saved translation only when its source is the text it builds itself (#7010).
  assert.equal(
    (await extra(game.id)).translationSource,
    'The door opens.\n\n[Note: "Read me"]\n\n[Alice]: "Welcome, traveler."',
  );
  assert.ok(prompts.at(-1)!.includes('[Note: "Read me"]'));
  assert.ok(!prompts.at(-1)!.includes("[main]"), "the translator never sees internal dialogue tags");
  assert.ok(!prompts.at(-1)!.includes("[music:"));
  assert.ok(!prompts.at(-1)!.includes("[sheet:"));
  const failure = await create("A translation failure keeps the reply.");
  translated = "";
  await assert.rejects(resolve(failure.id), /returned no text/);
  assert.equal((await chats.getMessage(failure.id))!.content, failure.content);
  assert.equal((await extra(failure.id)).translation, undefined);
  assert.equal((await extra(failure.id)).automaticTranslationSource, failure.content);

  // A translation sends the connection's Reasoning Effort and leaves room for the thinking in its output limit, from
  // the Translate button's route and after a reply alike (#11733).
  translated = "Przetłumaczone.";
  const translateApp = Fastify();
  translateApp.decorate("db", db);
  await translateApp.register(translateRoutes, { prefix: "/api/translate" });
  const translateBothWays = async (
    label: string,
    fields: {
      provider: "google_vertex" | "google" | "mistral" | "anthropic";
      model: string;
      maxTokensOverride?: number;
    },
    defaults: Record<string, unknown> | null,
  ) => {
    const reasoningConnection = await createConnectionsStorage(db).create({
      name: label,
      apiKey: "fixture",
      // The default window is smaller than the largest answer asked for below.
      maxContext: 128000,
      baseUrl: fields.provider.startsWith("google") ? provider.origin : `${provider.origin}/v1`,
      ...fields,
    });
    if (defaults) await createConnectionsStorage(db).updateDefaultParameters(reasoningConnection.id, defaults);
    const text = `A long reply for: ${label}.`;
    const response = await translateApp.inject({
      method: "POST",
      url: "/api/translate/",
      payload: { provider: "ai", connectionId: reasoningConnection.id, text, targetLanguage: "pl" },
    });
    assert.equal(response.statusCode, 200, response.body);
    const fromButton = requests.at(-1)!;
    const sentBefore = requests.length;
    await translateGeneratedMessage(db, {
      chatId: chat.id,
      messageId: (await create(text)).id,
      swipeIndex: 0,
      mode: "roleplay",
      config: { ...config, connectionId: reasoningConnection.id },
    });
    assert.equal(requests.length, sentBefore + 1, "the reply is translated once");
    assert.deepEqual(requests.at(-1), fromButton, "automatic translation sends what the button sends");
    return fromButton;
  };
  // Helium always thinks, at High unless told otherwise. Gemini 2.5 Flash can turn thinking off; on Vertex, because
  // Google AI Studio answers that id with Gemini 3.5 Flash-Lite.
  const helium = { provider: "google_vertex", model: "gemini-helium" } as const;
  const flash = { provider: "google_vertex", model: "gemini-2.5-flash" } as const;
  const effortOff = { enabledParameters: { reasoningEffort: false } };
  const maxTokensOff = { enabledParameters: { maxTokens: false } };
  const max8192 = { maxTokens: 8192 };
  const gemini = [
    ["Helium, nothing saved", helium, null, { thinkingLevel: "high" }, 12288],
    ["Helium, Low", helium, { reasoningEffort: "low", ...max8192 }, { thinkingLevel: "low" }, 9216],
    ["Helium, High", helium, { reasoningEffort: "high", ...max8192 }, { thinkingLevel: "high" }, 16384],
    ["Helium, Off", helium, { reasoningEffort: null, ...max8192 }, { thinkingLevel: "high" }, 16384],
    ["Helium, effort not sent", helium, { reasoningEffort: "low", ...max8192, ...effortOff }, undefined, 16384],
    [
      "Helium, Max Tokens not sent",
      helium,
      { reasoningEffort: "low", ...max8192, ...maxTokensOff },
      { thinkingLevel: "low" },
      undefined,
    ],
    ["Helium, model maximum", helium, { reasoningEffort: "low", maxTokens: 65536 }, { thinkingLevel: "low" }, 65536],
    [
      "Helium, connection cap",
      { ...helium, maxTokensOverride: 5000 },
      { reasoningEffort: "low" },
      { thinkingLevel: "low" },
      5000,
    ],
    ["2.5 Flash, nothing saved", flash, null, undefined, 4096],
    ["2.5 Flash, Low", flash, { reasoningEffort: "low", ...max8192 }, { thinkingBudget: 1024 }, 9216],
    ["2.5 Flash, High", flash, { reasoningEffort: "high" }, { thinkingBudget: 8192 }, 12288],
    ["2.5 Flash, Off", flash, { reasoningEffort: null, ...max8192 }, { thinkingBudget: 0 }, 8192],
    ["2.5 Flash, effort not sent", flash, { reasoningEffort: "high", ...max8192, ...effortOff }, undefined, 8192],
  ] as const;
  // The Anthropic provider adds the room itself. Opus 5.6 always thinks: 12288 is what it got with no level saved. The
  // Sonnets get no more than the connection's cap, thinking included.
  const opus = "claude-opus-5-6";
  const high = { reasoningEffort: "high" };
  const claude = [
    ["Opus 5.6, nothing saved", { model: opus }, max8192, "medium", 12288],
    ["Opus 5.6, Low", { model: opus }, { reasoningEffort: "low", ...max8192 }, "low", 13312],
    ["Opus 5.6, High", { model: opus }, { ...high, ...max8192 }, "high", 16384],
    ["Opus 5.6, effort not sent", { model: opus }, { ...high, ...max8192, ...effortOff }, undefined, 12288],
    [
      "Opus 5.6, neither sent",
      { model: opus },
      { enabledParameters: { reasoningEffort: false, maxTokens: false } },
      undefined,
      8192,
    ],
    ["Sonnet 4.6, High", { model: "claude-sonnet-4-6" }, { ...high, ...max8192 }, "high", 16384],
    ["Sonnet 4.6, cap 16384", { model: "claude-sonnet-4-6", maxTokensOverride: 16384 }, high, "high", 16384],
    // A third for the answer and twice that for thinking, in whole tokens.
    ["Sonnet 4.6, cap 5000", { model: "claude-sonnet-4-6", maxTokensOverride: 5000 }, high, "high", 4998],
    ["Sonnet 4.6, cap 1024", { model: "claude-sonnet-4-6", maxTokensOverride: 1024 }, high, undefined, 1024],
    ["Sonnet 4.5, cap 5000", { model: "claude-sonnet-4-5", maxTokensOverride: 5000 }, high, 2500, 5000],
    ["Sonnet 4.5, cap 1500", { model: "claude-sonnet-4-5", maxTokensOverride: 1500 }, high, 1024, 1500],
    // The provider adds no thinking for a name the catalog does not know, such as a proxy's.
    ["Unlisted name, cap 1500", { model: "my-claude-sonnet-4-5", maxTokensOverride: 1500 }, high, undefined, 1500],
  ] as const;
  const mistral = [
    ["low", 9216],
    ["high", 16384],
  ] as const;
  // Each limit is worked out for the connection that answers: the saved Max Tokens, that connection's own cap, and room
  // for its thinking. A main connection's cap leaves a fallback's limit alone. When a cap left no level for Sonnet, the
  // fallback gets none either.
  const sonnet = { provider: "anthropic", model: "claude-sonnet-4-6" } as const;
  const sonnet45 = { provider: "anthropic", model: "claude-sonnet-4-5" } as const;
  const opus56 = { provider: "anthropic", model: opus } as const;
  const low = { reasoningEffort: "low" };
  const cap = (maxTokensOverride: number) => ({ maxTokensOverride });
  const fallback = [
    [
      "Sonnet 4.6, cap 5000, to 2.5 Flash",
      { ...sonnet, ...cap(5000) },
      high,
      [4998, "high"],
      flash,
      null,
      [13192, 9096],
    ],
    [
      "Sonnet 4.6, cap 1024, to 2.5 Flash",
      { ...sonnet, ...cap(1024) },
      high,
      [1024, undefined],
      flash,
      null,
      [1024, undefined],
    ],
    [
      "Sonnet 4.6, saved above cap 4096, to 2.5 Flash",
      { ...sonnet, ...cap(4096) },
      { ...high, ...max8192 },
      [4095, "high"],
      flash,
      effortOff,
      [8192, undefined],
    ],
    [
      "2.5 Flash, saved above cap 4096, to Sonnet 4.6",
      { ...flash, ...cap(4096) },
      { ...low, ...max8192 },
      [4096, 1024],
      sonnet,
      null,
      [9216, "low"],
    ],
    ["2.5 Flash, Low, to Opus 5.6", flash, low, [5120, 1024], opus56, null, [9216, "low"]],
    [
      "2.5 Flash to Sonnet 4.6, cap 5000",
      flash,
      high,
      [12288, 8192],
      { ...sonnet, ...cap(5000) },
      null,
      [4998, "high"],
    ],
    [
      "2.5 Flash to Sonnet 4.6, cap 1024",
      flash,
      high,
      [12288, 8192],
      { ...sonnet, ...cap(1024) },
      null,
      [1024, undefined],
    ],
    [
      "2.5 Flash to Sonnet 4.5, cap 5000",
      flash,
      high,
      [12288, 8192],
      { ...sonnet45, ...cap(5000) },
      null,
      [5000, 2500],
    ],
    [
      "2.5 Flash to Sonnet 4.6, cap 5000, own settings",
      flash,
      high,
      [12288, 8192],
      { ...sonnet, ...cap(5000) },
      { reasoningEffort: "maximum", ...max8192 },
      [4998, "max"],
    ],
  ] as const;
  try {
    await runNamedCases([
      ...gemini.map(([name, fields, defaults, thinking, maxOutputTokens]) => ({
        name,
        run: async () => {
          const { thinkingConfig, ...generation } = (await translateBothWays(name, fields, defaults)).generationConfig;
          const { includeThoughts: _includeThoughts, ...level } = thinkingConfig ?? {};
          assert.deepEqual(
            { thinking: thinkingConfig && level, maxOutputTokens: generation.maxOutputTokens },
            { thinking, maxOutputTokens },
          );
          // Helium takes no temperature, so the Google provider leaves it out there.
          assert.equal(generation.temperature, fields === flash ? 0.3 : undefined);
        },
      })),
      ...claude.map(([name, fields, defaults, level, maxTokens]) => ({
        name,
        run: async () => {
          const sent = await translateBothWays(name, { provider: "anthropic", ...fields }, defaults);
          assert.deepEqual(
            [sent.output_config?.effort ?? sent.thinking?.budget_tokens, sent.max_tokens],
            [level, maxTokens],
          );
        },
      })),
      // The prompt and temperature stay the translation's own, and no other saved setting goes along.
      ...mistral.map(([reasoningEffort, maxTokens]) => ({
        name: `Mistral Large 4, ${reasoningEffort}`,
        run: async () => {
          const label = `Mistral Large 4, ${reasoningEffort}`;
          const { messages, max_completion_tokens, max_tokens, ...rest } = await translateBothWays(
            label,
            { provider: "mistral", model: "mistral-large-4-0" },
            { temperature: 1.4, topP: 0.5, verbosity: "high", stopSequences: ["stop"], ...max8192, reasoningEffort },
          );
          assert.deepEqual(messages, [
            { role: "system", content: resolveTranslationSystemPrompt(DEFAULT_TRANSLATION_SYSTEM_PROMPT, "pl") },
            { role: "user", content: `Translate the following text to pl:\n\nA long reply for: ${label}.` },
          ]);
          assert.equal(max_completion_tokens ?? max_tokens, maxTokens);
          assert.deepEqual(rest, {
            model: "mistral-large-4-0",
            stream: false,
            temperature: 0.3,
            reasoning_effort: reasoningEffort,
          });
        },
      })),
      ...fallback.map(([name, main, mainDefaults, mainRequest, backup, backupDefaults, backupRequest]) => ({
        name: `Fallback, ${name}`,
        run: async () => {
          const connections = createConnectionsStorage(db);
          const add = async (
            fields: typeof main | typeof backup,
            defaults: Record<string, unknown> | null,
            fallbackForMain: boolean,
          ) => {
            const added = await connections.create({
              name,
              apiKey: "fixture",
              baseUrl: fields.provider === "google" ? provider.origin : `${provider.origin}/v1`,
              ...fields,
              fallbackForMain,
            });
            if (defaults) await connections.updateDefaultParameters(added.id, defaults);
            return added.id;
          };
          const limitAndLevel = (sent: Record<string, any>) => {
            const google = sent.generationConfig;
            return google
              ? [google.maxOutputTokens, google.thinkingConfig?.thinkingBudget]
              : [sent.max_tokens, sent.output_config?.effort ?? sent.thinking?.budget_tokens];
          };
          const fallbackId = await add(backup, backupDefaults, true);
          const connectionId = await add(main, mainDefaults, false);
          failingModel = main.model;
          try {
            const response = await translateApp.inject({
              method: "POST",
              url: "/api/translate/",
              payload: { provider: "ai", connectionId, text: "A long reply.", targetLanguage: "pl" },
            });
            assert.equal(response.statusCode, 200, response.body);
          } finally {
            failingModel = "";
            await connections.remove(fallbackId);
          }
          assert.deepEqual(requests.slice(-2).map(limitAndLevel), [mainRequest, backupRequest]);
        },
      })),
    ]);
  } finally {
    await translateApp.close();
  }

  // Exercise the real generation route: fail metadata persistence AFTER the
  // assistant body has been saved, then let translation use the healthy store.
  const character = await createCharactersStorage(db).create(characterDataSchema.parse({ name: "Translator fixture" }));
  assert.ok(character);
  const generatedChat = await chats.create({
    name: "Post-processing failure",
    mode: "roleplay",
    characterIds: [character.id],
    connectionId: connection.id,
  });
  await chats.patchMetadata(generatedChat.id, {
    enableAgents: false,
    enableTools: false,
    autoTranslate: true,
    translationProvider: "ai",
    translationConnectionId: connection.id,
    translationOutputTargetLang: "pl",
  });
  let failedMetadata = false;
  const app = Fastify();
  app.decorate(
    "db",
    new Proxy(db, {
      get(target, key, receiver) {
        if (key !== "update") return Reflect.get(target, key, receiver);
        return (table: Parameters<typeof db.update>[0]) => {
          const builder = target.update(table);
          return new Proxy(builder, {
            get(update, property, owner) {
              if (property !== "set") return Reflect.get(update, property, owner);
              return (values: Record<string, unknown>) => {
                if (
                  table === messagesTable &&
                  !failedMetadata &&
                  typeof values.extra === "string" &&
                  JSON.parse(values.extra).generationInfo
                ) {
                  failedMetadata = true;
                  throw new Error("fixture post-save metadata failure");
                }
                return update.set(values);
              };
            },
          });
        };
      },
    }),
  );
  await app.register(generateRoutes, { prefix: "/api/generate" });
  translated = "Odpowiedź przetrwała późniejszy błąd.";
  try {
    const response = await app.inject({ method: "POST", url: "/api/generate/", payload: { chatId: generatedChat.id } });
    assert.equal(response.statusCode, 200, response.body);
    assert.equal(failedMetadata, true, `the fixture must reach post-save processing: ${response.body}`);
    assert.match(response.body, /fixture post-save metadata failure/);
    const message = (await chats.listMessages(generatedChat.id)).find((row) => row.role === "assistant");
    assert.ok(message);
    for (let attempt = 0; attempt < 100 && !(await extra(message.id)).translation; attempt++) await delay(20);
    assert.equal(
      (await extra(message.id)).translation,
      translated,
      "a saved reply is translated even when later processing fails",
    );
    assert.deepEqual((await app.inject(`/api/generate/status/${generatedChat.id}`)).json(), {
      active: false,
      translating: false,
    });
  } finally {
    await app.close();
  }
} finally {
  await provider.close();
  await store.remove();
}
console.log("Background translation regression passed.");
