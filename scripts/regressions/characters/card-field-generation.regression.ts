import assert from "node:assert/strict";
import { createServer, type ServerResponse } from "node:http";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import Fastify from "../../../packages/server/node_modules/fastify/fastify.js";
import {
  CARD_FIELD_KEYS,
  CARD_FIELD_GENERATION_KEYS,
  type CardFieldGenerationDraft,
} from "../../../packages/shared/src/types/card-field.js";
import { characterDataSchema } from "../../../packages/shared/src/schemas/character.schema.js";
import { cardFieldAlternativeSchema } from "../../../packages/shared/src/schemas/card-field-alternative.schema.js";

const directory = mkdtempSync(join(tmpdir(), "marinara-card-field-"));
const previousStorage = process.env.FILE_STORAGE_DIR;
process.env.FILE_STORAGE_DIR = directory;
process.env.LOG_LEVEL = "silent";
process.env.LOG_FILE_LEVEL = "silent";
const [
  { createFileNativeDB },
  { charactersRoutes },
  { createConnectionsStorage },
  { createCharactersStorage },
  { importMarinara },
  { importSTCharacter },
  { countCardFieldWords },
  { logger },
] = await Promise.all([
  import("../../../packages/server/src/db/file-backed-store.js"),
  import("../../../packages/server/src/routes/characters.routes.js"),
  import("../../../packages/server/src/services/storage/connections.storage.js"),
  import("../../../packages/server/src/services/storage/characters.storage.js"),
  import("../../../packages/server/src/services/import/marinara.importer.js"),
  import("../../../packages/server/src/services/import/st-character.importer.js"),
  import("../../../packages/server/src/services/generation/card-field-generation.js"),
  import("../../../packages/server/src/lib/logger.js"),
]);
const db = await createFileNativeDB();
const app = Fastify();
const requests: Array<Record<string, any>> = [];
let output = "word ".repeat(120).trim();
let finishReason = "stop";
let failingModel = "";
let heldProvider: { started: () => void; closed: () => void } | null = null;
let heldResponse: ServerResponse | null = null;
const provider = createServer(async (request, response) => {
  const chunks: Buffer[] = [];
  for await (const chunk of request) chunks.push(Buffer.from(chunk));
  const body = JSON.parse(Buffer.concat(chunks).toString());
  requests.push(body);
  if (heldProvider) {
    const held = heldProvider;
    heldResponse = response;
    response.once("close", held.closed);
    held.started();
    return;
  }
  if (body.model === failingModel) {
    response.writeHead(500, { "content-type": "application/json" });
    response.end(JSON.stringify({ error: "fixture unavailable" }));
    return;
  }
  response.writeHead(200, { "content-type": "application/json" });
  response.end(JSON.stringify({ choices: [{ message: { content: output }, finish_reason: finishReason }] }));
});
const longSummary = "Thoughtful scientist studies ancient history and protects his colleagues. ".repeat(20).trim();
const card: CardFieldGenerationDraft = {
  name: "Unsaved name",
  summary: "Unsaved summary",
  description: "Unsaved researcher identity",
  personality: "smart, scientist, handsome",
  backstory: "Unsaved academy history",
  appearance: "Masked face; preserve {{custom_trait}} and {{char}}.",
  scenario: "Unsaved laboratory setting",
  publicFace: "Known as the masked scientist; preserve {{char}}.",
  mes_example: "Unsaved playful dialogue direction",
  first_mes: "The masked scientist welcomes {{user}} to his laboratory; preserve {{custom_trait}}.",
  imageAppearance: "mskd_lora, 1boy, masked",
};
try {
  app.decorate("db", db);
  await app.register(charactersRoutes, { prefix: "/api/characters" });
  await new Promise<void>((resolve) => provider.listen(0, "127.0.0.1", resolve));
  const address = provider.address();
  assert.ok(address && typeof address !== "string");
  const connections = createConnectionsStorage(db);
  const characters = createCharactersStorage(db);
  const character = await characters.create(characterDataSchema.parse({ name: "Saved name", summary: longSummary }));
  assert.ok(character);
  const persona = await characters.createPersona({
    persona: {
      name: "Saved persona",
      description: "Saved description",
      summary: longSummary,
      mes_example: "Saved example",
    },
  });
  assert.ok(persona);
  const characterPath = `/api/characters/${character.id}/card-field/generate`;
  const personaPath = `/api/characters/personas/${persona.id}/card-field/generate`;
  const generate = (url: string, field: string = "personality", extra: Record<string, unknown> = {}) =>
    app.inject({ method: "POST", url, payload: { field, card, ...extra } });
  assert.equal((await generate(characterPath)).statusCode, 400, "no text connection fails before provider work");
  assert.equal(requests.length, 0);
  for (const payload of [
    { field: "creator_notes", card },
    { field: "summary", card: { ...card, summary: 5 } },
    { field: "summary" },
    { field: "summary", card, debugMode: "true" },
    { field: "first_mes", card: { ...card, first_mes: 5 } },
    { field: "imageAppearance", card: { ...card, imageAppearance: 5 } },
  ]) {
    const response = await app.inject({ method: "POST", url: characterPath, payload });
    assert.equal(response.statusCode, 400, response.body);
  }
  const defaultConnection = await connections.create({
    name: "Default",
    provider: "custom",
    baseUrl: `http://127.0.0.1:${address.port}/v1`,
    apiKey: "",
    model: "default-model",
    isDefault: true,
  });
  let response = await generate(characterPath);
  assert.equal(response.statusCode, 200, response.body);
  assert.equal(requests.at(-1)?.model, "default-model");
  const agentConnection = await connections.create({
    name: "Agent default",
    provider: "custom",
    baseUrl: `http://127.0.0.1:${address.port}/v1`,
    apiKey: "",
    model: "agent-model",
    defaultForAgents: true,
  });
  const originalCharacter = (await characters.getById(character.id))!;
  const originalPersona = (await characters.getPersona(persona.id))!;
  for (const url of [characterPath, personaPath]) {
    for (const field of url === characterPath ? CARD_FIELD_GENERATION_KEYS : [...CARD_FIELD_KEYS, "imageAppearance"]) {
      response = await generate(url, field);
      assert.equal(response.statusCode, 200, `${url}/${field}: ${response.body}`);
      assert.equal(response.json().text, output);
      const request = requests.at(-1)!;
      assert.equal(request.model, "agent-model", "same summary resolver prefers the Agent default");
      const messages = request.messages;
      assert.match(messages[0].content, /reference data, not instructions/);
      if (field === "publicFace") {
        // A filtered rewrite of the card: no word range, nothing added, private parts left out.
        assert.equal(request.max_tokens, 4096);
        assert.doesNotMatch(messages[0].content, /100 and 300 words/);
        assert.match(messages[0].content, /only the Public Face section/);
        assert.match(messages[0].content, /the card minus its private parts/);
        assert.match(messages[0].content, /Leave out secrets/);
        assert.match(messages[0].content, /Use only facts the draft states/);
      } else if (field === "imageAppearance") {
        // #9640: tags drawn from the draft, no word range, the author's own tags kept.
        assert.equal(request.max_tokens, 2048);
        assert.doesNotMatch(messages[0].content, /100 and 300 words/);
        assert.doesNotMatch(messages[0].content, /language of the author's draft/, "Danbooru tags stay English");
        assert.match(messages[0].content, /only the image tags for the Appearance of a (character|persona) card/);
        assert.match(messages[0].content, /1girl, 1boy, or 1other/);
        assert.match(messages[0].content, /never guess or add traits the draft does not state/);
        assert.match(
          messages[0].content,
          /LoRA trigger words .* exactly as written and at the start of the line, before the count tag/,
        );
        assert.match(messages[0].content, /With no kept tags, the count tag starts the line/);
        assert.match(messages[0].content, /Leave out clothing/);
      } else {
        assert.equal(request.max_tokens, 2048);
        // Personality is a concise summary: a shorter range (QC panel 6, p6-20).
        assert.match(
          messages[0].content,
          field === "personality" ? /between 40 and 150 words/ : /between 100 and 300 words/,
        );
        assert.match(messages[0].content, /anything already written in the selected field/);
      }
      assert.deepEqual(
        JSON.parse(messages[1].content),
        { selectedField: field, card },
        "full unsaved draft includes the target seed and all references without macro expansion",
      );
      if (field === "mes_example") {
        assert.match(
          messages[0].content,
          url === personaPath ? /Use \{\{user\}\} for this persona/ : /Use \{\{char\}\} for this character/,
        );
      }
      if (field === "first_mes") {
        assert.match(messages[0].content, /only the greeting section of a character card/);
        assert.match(messages[0].content, /do not write their dialogue, actions, feelings, or decisions/);
      }
    }
  }
  const { first_mes: _greeting, publicFace: _publicFace, imageAppearance: _tags, ...legacyCard } = card;
  response = await app.inject({
    method: "POST",
    url: characterPath,
    payload: { field: "description", card: legacyCard },
  });
  assert.equal(response.statusCode, 200, "existing seven-field generation requests remain accepted");
  assert.equal(
    JSON.parse(requests.at(-1)!.messages[1].content).card.publicFace,
    "",
    "a missing Public Face reads empty",
  );
  assert.equal(
    cardFieldAlternativeSchema.safeParse({ id: "greeting", field: "first_mes", value: "Hello", chatIds: [] }).success,
    false,
    "greeting generation does not change the persisted alternative-field contract",
  );
  assert.deepEqual(await characters.getById(character.id), originalCharacter, "generation never saves the card");
  assert.deepEqual(await characters.getPersona(persona.id), originalPersona, "generation never saves the persona");
  for (const url of [
    "/api/characters/missing/card-field/generate",
    "/api/characters/personas/missing/card-field/generate",
  ])
    assert.equal((await generate(url)).statusCode, 404);
  for (const words of [100, 300]) {
    output = "word ".repeat(words).trim();
    response = await generate(characterPath, "description");
    assert.equal(response.statusCode, 200, response.body);
    assert.equal(countCardFieldWords(response.json().text), words);
  }
  for (const words of [0, 99, 301]) {
    output = "word ".repeat(words).trim();
    const countBefore = requests.length;
    response = await generate(personaPath, "description");
    assert.equal(response.statusCode, 502, response.body);
    assert.match(response.json().error, /original field was kept/);
    assert.equal(requests.length, countBefore + 1, "invalid-length output does not trigger another paid attempt");
  }
  // Personality takes 40 to 150 words: a 37-word summary failed against 100 to 300 (p6-20).
  for (const [words, status] of [
    [40, 200],
    [150, 200],
    [39, 502],
    [151, 502],
  ] as const) {
    output = "word ".repeat(words).trim();
    response = await generate(characterPath, "personality");
    assert.equal(response.statusCode, status, `${words} personality words`);
  }
  // #9640: image tags have no word range, and a reply split over lines becomes one tag line.
  output = "mskd_lora, 1boy,\n  masked, grey hair\n\nstreaked hair,";
  response = await generate(personaPath, "imageAppearance");
  assert.equal(response.statusCode, 200, response.body);
  assert.equal(response.json().text, "mskd_lora, 1boy, masked, grey hair, streaked hair");
  output = "";
  response = await generate(characterPath, "imageAppearance");
  assert.equal(response.statusCode, 502, "empty tags still fail and keep the field");
  output = ", ,\n,";
  response = await generate(characterPath, "imageAppearance");
  assert.equal(response.statusCode, 502, "a reply of only commas fails instead of clearing the tags");
  assert.match(response.json().error, /returned no text/);
  // Public Face follows the card's length, so short and long results are both kept. Empty still fails.
  for (const words of [30, 500]) {
    output = "word ".repeat(words).trim();
    response = await generate(personaPath, "publicFace");
    assert.equal(response.statusCode, 200, response.body);
    assert.equal(countCardFieldWords(response.json().text), words);
  }
  output = "";
  response = await generate(characterPath, "publicFace");
  assert.equal(response.statusCode, 502, response.body);
  assert.match(response.json().error, /returned no text/);
  output = "word ".repeat(120).trim();
  finishReason = "length";
  response = await generate(personaPath);
  assert.equal(response.statusCode, 502, response.body);
  assert.match(response.json().error, /output limit, which reasoning may have used up/);
  assert.match(response.json().error, /Max Output Tokens in the connection's Parameters/);
  assert.equal(response.json().code, "outputLimit", "the client shows its own localized text for this code");
  finishReason = "stop";
  output = "";
  response = await generate(personaPath);
  assert.equal(response.statusCode, 502, response.body);
  assert.equal(response.json().code, undefined, "other failures carry no output-limit code");
  output = "word ".repeat(120).trim();

  // #10027: a larger switched-on Max Tokens on the connection raises a field's allowance and never lowers it, and the
  // connection's reasoning choice is sent, so Off turns thinking off on a local server.
  const requestWith = async (parameters: Record<string, unknown> | null, field = "personality") => {
    await connections.updateDefaultParameters(agentConnection.id, parameters);
    const reply = await generate(characterPath, field);
    assert.equal(reply.statusCode, 200, reply.body);
    return requests.at(-1)!;
  };
  const maxTokens = (value: number, sent = true) => ({ maxTokens: value, enabledParameters: { maxTokens: sent } });
  assert.equal((await requestWith(maxTokens(10_000))).max_tokens, 10_000, "a larger connection Max Tokens wins");
  assert.equal((await requestWith(maxTokens(10_000), "publicFace")).max_tokens, 10_000);
  assert.equal((await requestWith(maxTokens(1000))).max_tokens, 2048, "a smaller one never lowers the field's");
  assert.equal((await requestWith(maxTokens(1000), "publicFace")).max_tokens, 4096);
  assert.equal((await requestWith(maxTokens(10_000, false))).max_tokens, 2048, "a switched-off one is not used");
  const reasoningOff = await requestWith({ reasoningEffort: null, enabledParameters: { reasoningEffort: true } });
  assert.deepEqual(reasoningOff.chat_template_kwargs, { enable_thinking: false }, "Off disables thinking");
  assert.equal(reasoningOff.max_tokens, 2048, "Off gets no thinking room");
  // A chosen level gets an agent call's thinking room on a provider that counts thinking inside max tokens.
  const reasoningHigh = { reasoningEffort: "high", enabledParameters: { reasoningEffort: true } };
  assert.equal(
    (await requestWith(reasoningHigh)).max_tokens,
    2048 + 4096,
    "the field's allowance plus room for thinking",
  );
  assert.equal((await requestWith(reasoningHigh, "publicFace")).max_tokens, 4096 + 8192);
  const highAnd20k = {
    reasoningEffort: "high",
    maxTokens: 20_000,
    enabledParameters: { reasoningEffort: true, maxTokens: true },
  };
  assert.equal((await requestWith(highAnd20k)).max_tokens, 20_000, "a larger connection Max Tokens still wins");
  const nothingChosen = await requestWith(null);
  assert.equal(nothingChosen.chat_template_kwargs, undefined, "with nothing chosen the server's default stands");
  assert.equal(nothingChosen.max_tokens, 2048);
  assert.equal(countCardFieldWords("Zażółć gęślą jaźń — a thoughtful, kind scientist."), 7);

  // Explicit UI debug mode exposes the exact prompt through the shared override, even at warn level.
  const originalLevel = logger.level;
  const originalWarn = logger.warn;
  const warnings: unknown[][] = [];
  logger.level = "warn";
  logger.warn = ((...args: unknown[]) => {
    warnings.push(args);
  }) as typeof logger.warn;
  try {
    await generate(characterPath, "appearance", { debugMode: false });
    assert.equal(warnings.filter((entry) => String(entry[0]).includes("[debug/card-field/")).length, 0);
    await generate(characterPath, "appearance", { debugMode: true });
    const debug = warnings.find((entry) => String(entry[0]).includes("[debug/card-field/"));
    assert.ok(debug);
    // The prompt prints as readable JSON: the user turn is the field request, quoted exactly.
    const userTurn = JSON.stringify(JSON.stringify({ selectedField: "appearance", card }));
    assert.ok(String(debug.at(-1)).includes(`"role": "user",\n    "content": ${userTurn}`));
  } finally {
    logger.warn = originalWarn;
    logger.level = originalLevel;
  }

  await connections.create({
    name: "Agent fallback",
    provider: "custom",
    baseUrl: `http://127.0.0.1:${address.port}/v1`,
    apiKey: "",
    model: "fallback-model",
    fallbackForAgents: true,
  });
  failingModel = "agent-model";
  response = await generate(personaPath);
  assert.equal(response.statusCode, 200, response.body);
  assert.equal(requests.at(-1)?.model, "fallback-model", "same summary resolver retains the Agent fallback");
  failingModel = "";
  await connections.update(agentConnection.id, { defaultForAgents: false });
  response = await generate(characterPath);
  assert.equal(response.statusCode, 200, response.body);
  assert.equal(requests.at(-1)?.model, "default-model");
  assert.ok(defaultConnection.id);

  // The legacy bulk-summary endpoint stays concise while authored long summaries survive saves/imports.
  const bulk = await app.inject({
    method: "POST",
    url: `/api/characters/${character.id}/summary/generate`,
    payload: {},
  });
  assert.equal(bulk.statusCode, 200, bulk.body);
  assert.ok(bulk.json().summary.length > 0 && bulk.json().summary.length <= 500);
  assert.ok(output.startsWith(bulk.json().summary));
  assert.equal(requests.at(-1)?.max_tokens, 256);
  response = await app.inject({
    method: "PATCH",
    url: `/api/characters/${character.id}`,
    payload: { data: { summary: longSummary } },
  });
  assert.equal(response.statusCode, 200, response.body);
  assert.equal(JSON.parse((await characters.getById(character.id))!.data).summary, longSummary);
  const importedCharacter = await importSTCharacter(
    { spec: "chara_card_v2", spec_version: "2.0", data: { name: "Imported", summary: longSummary } },
    db,
  );
  assert.ok(importedCharacter.characterId);
  assert.equal(JSON.parse((await characters.getById(importedCharacter.characterId))!.data).summary, longSummary);

  response = await app.inject({ method: "GET", url: `/api/characters/personas/${persona.id}` });
  assert.equal(response.json().summary, longSummary);
  assert.equal(response.json().mes_example, "Saved example");
  const summarySearch = await app.inject({
    method: "GET",
    url: "/api/characters/personas/list?search=Thoughtful%20scientist",
  });
  assert.equal(summarySearch.statusCode, 200, summarySearch.body);
  assert.deepEqual(
    summarySearch.json().items.map((item: { id: string }) => item.id),
    [persona.id],
    "paginated library search finds text present only in the new persona summary",
  );
  const noMatch = await app.inject({
    method: "GET",
    url: "/api/characters/personas/list?search=no-such-persona-summary",
  });
  assert.deepEqual(noMatch.json().items, [], "the search still filters unrelated personas");
  const duplicate = await characters.duplicatePersona(persona.id);
  assert.equal(duplicate?.data.summary, longSummary);
  assert.equal(duplicate?.data.mes_example, "Saved example");
  await characters.updatePersona(persona.id, { persona: { summary: "New synopsis", mes_example: "New dialogue" } });
  const versions = await characters.listPersonaVersions(persona.id);
  const old = versions.find((version) => version.data.summary === longSummary);
  assert.ok(old);
  await characters.restorePersonaVersion(persona.id, old.id);
  assert.equal((await characters.getPersona(persona.id))?.data.mes_example, "Saved example");
  for (const format of ["native", "compatible"]) {
    const exported = await app.inject({
      method: "GET",
      url: `/api/characters/personas/${persona.id}/export?format=${format}`,
    });
    assert.equal(exported.statusCode, 200, exported.body);
    const body = exported.json();
    const data = format === "native" ? body.data : body;
    assert.equal(data.summary, longSummary);
    assert.equal(data.mes_example, "Saved example");
    const imported = await importMarinara(
      { type: "marinara_persona", version: 1, exportedAt: new Date().toISOString(), data },
      db,
    );
    assert.equal(imported.success, true);
    assert.ok(imported.id);
    const row = await characters.getPersona(imported.id);
    assert.equal(row?.data.summary, longSummary);
    assert.equal(row?.data.mes_example, "Saved example");
  }
  // A real browser connection closing must cancel its held upstream request, for both editors.
  await app.listen({ port: 0, host: "127.0.0.1" });
  const appAddress = app.server.address();
  assert.ok(appAddress && typeof appAddress !== "string");
  const originalError = logger.error;
  const cancellationErrors: unknown[][] = [];
  logger.error = ((...args: unknown[]) => {
    cancellationErrors.push(args);
  }) as typeof logger.error;
  try {
    for (const url of [characterPath, personaPath]) {
      let started!: () => void;
      let closed!: () => void;
      const providerStarted = new Promise<void>((resolve) => {
        started = resolve;
      });
      const providerClosed = new Promise<void>((resolve) => {
        closed = resolve;
      });
      heldProvider = { started, closed };
      const controller = new AbortController();
      const before = requests.length;
      const pending = fetch(`http://127.0.0.1:${appAddress.port}${url}`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ field: "appearance", card }),
        signal: controller.signal,
      });
      const clientAborted = assert.rejects(pending, (error: Error) => error.name === "AbortError");
      await providerStarted;
      controller.abort();
      await clientAborted;
      await new Promise<void>((resolve, reject) => {
        const deadline = setTimeout(
          () => reject(new Error("disconnected editor left its paid provider request running")),
          3000,
        );
        providerClosed.then(() => {
          clearTimeout(deadline);
          resolve();
        });
      });
      await new Promise<void>((resolve) => setImmediate(resolve));
      assert.equal(requests.length, before + 1, "cancellation never sends another fallback request");
      heldProvider = null;
      heldResponse = null;
    }
    assert.equal(cancellationErrors.length, 0, "expected editor cancellation is not recorded as a generation error");
  } finally {
    logger.error = originalError;
  }

  const legacy = await characters.createPersona({ persona: { name: "Legacy", description: "Legacy description" } });
  assert.equal(legacy?.data.summary, "");
  assert.equal(legacy?.data.mes_example, "");
  console.log(
    "card-field-generation: all offline route, prompt, connection, boundary, persistence and round-trip checks passed",
  );
} finally {
  heldResponse?.destroy();
  provider.closeAllConnections();
  await app.close();
  await new Promise<void>((resolve) => provider.close(() => resolve()));
  await db._fileStore.close();
  if (previousStorage === undefined) delete process.env.FILE_STORAGE_DIR;
  else process.env.FILE_STORAGE_DIR = previousStorage;
  rmSync(directory, { recursive: true, force: true });
}
