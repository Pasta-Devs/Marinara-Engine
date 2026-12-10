import assert from "node:assert/strict";
import { createServer } from "node:http";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import Fastify from "../../../packages/server/node_modules/fastify/fastify.js";
import { characterDataSchema } from "../../../packages/shared/src/schemas/character.schema.js";
import {
  WARDROBE_ITEM_DESCRIPTION_MAX,
  WARDROBE_ITEM_NAME_MAX,
} from "../../../packages/shared/src/schemas/wardrobe.schema.js";

// The wardrobe item wand (#10461): one route per editor, the summary connection, a lenient JSON answer.
const directory = mkdtempSync(join(tmpdir(), "marinara-wardrobe-item-"));
const previousStorage = process.env.FILE_STORAGE_DIR;
process.env.FILE_STORAGE_DIR = directory;
process.env.LOG_LEVEL = "silent";
process.env.LOG_FILE_LEVEL = "silent";
const [
  { createFileNativeDB },
  { charactersRoutes },
  { createConnectionsStorage },
  { createCharactersStorage },
  { buildWardrobeItemMessages },
] = await Promise.all([
  import("../../../packages/server/src/db/file-backed-store.js"),
  import("../../../packages/server/src/routes/characters.routes.js"),
  import("../../../packages/server/src/services/storage/connections.storage.js"),
  import("../../../packages/server/src/services/storage/characters.storage.js"),
  import("../../../packages/server/src/services/generation/wardrobe-item-generation.js"),
]);
const db = await createFileNativeDB();
const app = Fastify();
const requests: Array<Record<string, any>> = [];
let output = "";
let finishReason = "stop";
const provider = createServer(async (request, response) => {
  const chunks: Buffer[] = [];
  for await (const chunk of request) chunks.push(Buffer.from(chunk));
  requests.push(JSON.parse(Buffer.concat(chunks).toString()));
  response.writeHead(200, { "content-type": "application/json" });
  response.end(JSON.stringify({ choices: [{ message: { content: output }, finish_reason: finishReason }] }));
});
const card = {
  name: "Wren",
  description: "A courier who never sits still; keep {{char}}.",
  appearance: "Short red hair, freckles, wiry build.",
  imageAppearance: "wren_lora, 1girl, red hair",
};
const item = {
  name: "outfit a for beach",
  mode: "outfit" as const,
  description: "",
  prose: "bikini, sandals, sun hat",
  imageTags: "beach_lora",
};
try {
  app.decorate("db", db);
  await app.register(charactersRoutes, { prefix: "/api/characters" });
  await new Promise<void>((resolve) => provider.listen(0, "127.0.0.1", resolve));
  const address = provider.address();
  assert.ok(address && typeof address !== "string");
  const characters = createCharactersStorage(db);
  const character = await characters.create(characterDataSchema.parse({ name: "Saved Wren" }));
  const persona = await characters.createPersona({ persona: { name: "Saved persona", description: "Saved" } });
  assert.ok(character && persona);
  const characterPath = `/api/characters/${character.id}/wardrobe-item/generate`;
  const personaPath = `/api/characters/personas/${persona.id}/wardrobe-item/generate`;
  const generate = (url: string, payload: Record<string, unknown>) => app.inject({ method: "POST", url, payload });

  // Bad requests stop before any model work.
  for (const payload of [
    { target: "name", item, card },
    { target: "prose", item: { ...item, mode: "costume" }, card },
    { target: "prose", item },
    { target: "prose", item: { ...item, prose: 5 }, card },
  ]) {
    assert.equal((await generate(characterPath, payload)).statusCode, 400);
  }
  assert.equal((await generate(characterPath, { target: "prose", item, card })).statusCode, 400, "no connection");
  assert.equal(requests.length, 0);
  assert.equal(
    (await generate("/api/characters/missing/wardrobe-item/generate", { target: "prose", item, card })).statusCode,
    404,
  );

  await createConnectionsStorage(db).create({
    name: "Default",
    provider: "custom",
    baseUrl: `http://127.0.0.1:${address.port}/v1`,
    apiKey: "",
    model: "default-model",
    isDefault: true,
  });

  // Prose: a fenced JSON answer, cut to what the item takes; both editors.
  const longName = "Beach day bikini set with a matching wide straw sun hat and woven sandals";
  output = `\`\`\`json\n${JSON.stringify({
    name: longName,
    description: `Striped bikini,\nstraw hat, sandals. ${"Very sunny. ".repeat(20)}`,
    prose: "She wears a striped bikini and a wide straw hat, {{char}} squinting into the sun.",
  })}\n\`\`\``;
  for (const url of [characterPath, personaPath]) {
    const response = await generate(url, { target: "prose", item, card });
    assert.equal(response.statusCode, 200, response.body);
    const body = response.json();
    assert.equal(body.name, longName.slice(0, WARDROBE_ITEM_NAME_MAX).trim());
    assert.ok(body.description.length <= WARDROBE_ITEM_DESCRIPTION_MAX);
    assert.ok(!body.description.includes("\n"), "the description stays one line");
    assert.match(body.prose, /\{\{char\}\}/u);
    assert.equal(requests.at(-1)?.model, "default-model");
  }

  // The prompt: the draft-name rule, the outfit's clothing-only rule, the draft and the card as data.
  const prose = requests.at(-1)!.messages as Array<{ role: string; content: string }>;
  assert.match(prose[0].content, /outfit a for beach/u);
  assert.match(prose[0].content, /Beach bikini set/u);
  assert.match(prose[0].content, /Do not repeat the body/u);
  assert.deepEqual(JSON.parse(prose[1].content), {
    item: { name: item.name, mode: "outfit", description: "", prose: item.prose },
    card: { name: card.name, description: card.description, appearance: card.appearance },
  });
  const formPrompt = buildWardrobeItemMessages("character", {
    target: "prose",
    item: { ...item, mode: "transformation" },
    card,
  })[0].content;
  assert.match(formPrompt, /replaces the card's Appearance/u);

  // A key left out keeps the item's own value: the answer simply has no such key.
  output = JSON.stringify({ prose: "Only new prose." });
  let response = await generate(characterPath, { target: "prose", item, card });
  assert.equal(response.statusCode, 200, response.body);
  assert.deepEqual(response.json(), { prose: "Only new prose." });

  // Nothing usable is an error, never an emptied item.
  for (const bad of ["Sorry, I cannot help with that.", JSON.stringify({ name: "", prose: "  " })]) {
    output = bad;
    response = await generate(characterPath, { target: "prose", item, card });
    assert.equal(response.statusCode, 502, response.body);
  }

  // Image tags: one line, and the prompt follows the kind (outfit appended, Form replaces with a count tag).
  output = "beach_lora, striped bikini,\nstraw hat, sandals,";
  response = await generate(characterPath, { target: "imageTags", item, card });
  assert.equal(response.statusCode, 200, response.body);
  assert.deepEqual(response.json(), { imageTags: "beach_lora, striped bikini, straw hat, sandals" });
  const tagsPrompt = (requests.at(-1)!.messages as Array<{ content: string }>)[0].content;
  assert.match(tagsPrompt, /No count tag/u);
  assert.match(
    JSON.parse((requests.at(-1)!.messages as Array<{ content: string }>)[1].content).item.imageTags,
    /beach_lora/u,
  );
  assert.match(
    buildWardrobeItemMessages("persona", { target: "imageTags", item: { ...item, mode: "transformation" }, card })[0]
      .content,
    /one count tag/u,
  );

  // The output limit keeps its code, so the client words it.
  finishReason = "length";
  response = await generate(characterPath, { target: "prose", item, card });
  assert.equal(response.statusCode, 502);
  assert.equal(response.json().code, "outputLimit");

  console.log("wardrobe-item-generation: route, prompt, parsing and error checks passed");
} finally {
  provider.closeAllConnections();
  await app.close();
  await new Promise<void>((resolve) => provider.close(() => resolve()));
  await db._fileStore.close();
  if (previousStorage === undefined) delete process.env.FILE_STORAGE_DIR;
  else process.env.FILE_STORAGE_DIR = previousStorage;
  rmSync(directory, { recursive: true, force: true });
}
