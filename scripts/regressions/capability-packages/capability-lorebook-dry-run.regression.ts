/**
 * Dry run and a package's lorebook provider (Capability API 1.850): the extension preview (`promptParts`) puts a
 * provider's depth entries into the prompt once history is assembled, whether or not the provider sent any other lore
 * and in the default order, and a preset dry run runs the provider only when `injectLorebook` opts in.
 */
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { CapabilityLorebookContributionEntry } from "../../../packages/shared/src/types/capability-runtime.js";

const dir = mkdtempSync(join(tmpdir(), "marinara-lorebook-dry-run-"));
process.env.DATA_DIR = dir;
process.env.FILE_STORAGE_DIR = join(dir, "storage");
process.env.NODE_ENV = "test";
process.env.MARINARA_LITE = "true";
process.env.LOG_LEVEL = "silent";
const requireServer = createRequire(new URL("../../../packages/server/package.json", import.meta.url));
const Fastify = requireServer("fastify") as typeof import("fastify").default;
const { getDB, closeDB } = await import("../../../packages/server/src/db/connection.js");
const { generateRoutes } = await import("../../../packages/server/src/routes/generate.routes.js");
const { createChatsStorage } = await import("../../../packages/server/src/services/storage/chats.storage.js");
const { createConnectionsStorage } =
  await import("../../../packages/server/src/services/storage/connections.storage.js");
const { createLorebooksStorage } = await import("../../../packages/server/src/services/storage/lorebooks.storage.js");
const { createPromptsStorage } = await import("../../../packages/server/src/services/storage/prompts.storage.js");
const { registerCapabilityLorebookClaims, registerCapabilityLorebookProvider } =
  await import("../../../packages/server/src/services/capability-packages/capability-lorebook-claims.service.js");

const db = await getDB();
const app = Fastify();
app.decorate("db", db);
app.decorate("activeGenerations", new Map());
await app.register(generateRoutes, { prefix: "/api/generate" });
const releases: Array<() => void> = [];
try {
  const chats = createChatsStorage(db);
  const lorebooks = createLorebooksStorage(db);
  const presets = createPromptsStorage(db);
  // The dry run only reads the connection; nothing is sent to it.
  const connection = await createConnectionsStorage(db).create({
    name: "Dry run fixture",
    provider: "custom",
    model: "fixture",
    apiKey: "fixture",
    baseUrl: "http://127.0.0.1:9/v1",
    maxContext: 32768,
    maxTokensOverride: 256,
  });
  assert(connection);
  const book = (await lorebooks.create({ name: "Claimed", isGlobal: true } as Parameters<
    typeof lorebooks.create
  >[0])) as unknown as { id: string };
  const preset = await presets.create({
    name: "Dry run fixture",
    parameters: { maxTokens: 256, maxContext: 32768 },
    wrapFormat: "xml",
  });
  assert(preset);
  for (const [identifier, type] of [
    ["before", "world_info_before"],
    ["history", "chat_history"],
  ] as const) {
    await presets.createSection({
      presetId: preset.id,
      identifier,
      name: identifier,
      isMarker: true,
      markerConfig: { type },
    });
  }
  const chat = await chats.create({
    name: "Dry run lore",
    mode: "roleplay",
    characterIds: [],
    connectionId: connection.id,
    promptPresetId: preset.id,
  });
  assert(chat);
  await chats.patchMetadata(chat.id, { enableAgents: false, enableTools: false, enableMemoryRecall: false });
  await chats.createMessage({ chatId: chat.id, role: "user", content: "HISTORY_ONE" });
  await chats.createMessage({ chatId: chat.id, role: "assistant", content: "HISTORY_TWO", characterId: null });

  // Game presets skip assembly, so a Game chat carrying one is dry-run with the same provider.
  const gameChat = await chats.create({
    name: "Dry run game lore",
    mode: "game",
    characterIds: [],
    connectionId: connection.id,
    promptPresetId: preset.id,
  });
  assert(gameChat);
  await chats.patchMetadata(gameChat.id, { enableAgents: false, enableTools: false, enableMemoryRecall: false });
  await chats.createMessage({ chatId: gameChat.id, role: "user", content: "GAME_HISTORY" });

  releases.push(
    registerCapabilityLorebookClaims("dry-run-provider", (request) =>
      request.chatId === chat.id || request.chatId === gameChat.id ? [book.id] : null,
    ),
  );
  let entries: CapabilityLorebookContributionEntry[] = [];
  let providerCalls = 0;
  let lastRequest: { scanMessages: Array<{ content: string }>; generationTriggers?: string[] } | null = null;
  releases.push(
    registerCapabilityLorebookProvider({
      packageId: "dry-run-provider",
      version: "1.0.0",
      handler: (request) => {
        providerCalls++;
        lastRequest = request;
        return { entries };
      },
    }),
  );
  const dryRun = async (payload: Record<string, unknown>, chatId = chat.id) => {
    const response = await app.inject({
      method: "POST",
      url: "/api/generate/dryRun",
      payload: { chatId, returnPrompt: true, ...payload },
    });
    assert.equal(response.statusCode, 200, response.body);
    return response.json().prompt.messages as Array<{ role: string; content: string }>;
  };
  const depthEntry: CapabilityLorebookContributionEntry = {
    lorebookId: book.id,
    content: "PROVIDER_DEPTH",
    position: "depth",
    depth: 0,
    role: "assistant",
  };
  const beforeEntry: CapabilityLorebookContributionEntry = {
    lorebookId: book.id,
    content: "PROVIDER_BEFORE",
    position: "before",
  };
  const indexOf = (messages: Array<{ content: string }>, text: string) =>
    messages.findIndex((message) => message.content.includes(text));
  // A depth entry can share a message with the history it follows, so order is read on the joined prompt.
  const textIndex = (messages: Array<{ content: string }>, text: string) =>
    messages
      .map(({ content }) => content)
      .join("\n")
      .indexOf(text);

  // A provider that sends only a depth entry leaves the lore block empty; the depth entry still reaches the prompt,
  // after the history it is placed against.
  const parts = { includeLorebook: true, includeHistory: true };
  entries = [depthEntry];
  const depthOnly = await dryRun({ promptParts: parts });
  assert.ok(indexOf(depthOnly, "PROVIDER_DEPTH") >= 0, "a depth-only provider contribution is injected");
  assert.ok(
    textIndex(depthOnly, "PROVIDER_DEPTH") > textIndex(depthOnly, "HISTORY_TWO"),
    "depth 0 lands after the latest message",
  );

  // Mixed contributions in the default order (lorebook before history) keep their depth entries too.
  entries = [beforeEntry, depthEntry];
  const mixed = await dryRun({ promptParts: parts });
  assert.ok(indexOf(mixed, "PROVIDER_BEFORE") >= 0, "the lore block is placed");
  assert.ok(textIndex(mixed, "PROVIDER_BEFORE") < textIndex(mixed, "HISTORY_ONE"), "before history, as ordered");
  assert.ok(textIndex(mixed, "PROVIDER_DEPTH") > textIndex(mixed, "HISTORY_TWO"), "and its depth entry is kept");

  // A preset dry run is an opt-in for lore: without it the provider is not asked and adds nothing.
  entries = [beforeEntry];
  const callsBefore = providerCalls;
  const optedOut = await dryRun({});
  assert.equal(indexOf(optedOut, "PROVIDER_BEFORE"), -1, "no provider lore without injectLorebook");
  assert.equal(providerCalls, callsBefore, "the provider is not asked");
  const optedIn = await dryRun({ injectLorebook: true });
  assert.ok(indexOf(optedIn, "PROVIDER_BEFORE") >= 0, "injectLorebook brings the provider's lore in");
  assert.ok(providerCalls > callsBefore, "and asks the provider");

  // A Game chat preset never reaches the assembler, so injectLorebook has to run the scan itself; an assembled
  // Roleplay preset (above) is scanned once, by the assembler.
  const gameOptedIn = await dryRun({ injectLorebook: true }, gameChat.id);
  assert.ok(indexOf(gameOptedIn, "PROVIDER_BEFORE") >= 0, "a Game chat preset still gets the provider lore");
  assert.equal(gameOptedIn.filter((message) => message.content.includes("PROVIDER_BEFORE")).length, 1, "and only once");
  const gameOptedOut = await dryRun({}, gameChat.id);
  assert.equal(indexOf(gameOptedOut, "PROVIDER_BEFORE"), -1, "a Game dry run without injectLorebook adds none");

  // A guide-only preview reads like the live turn: the guide text is in the scan and the intent is "chat".
  await dryRun(
    { injectLorebook: true, generationGuide: "GUIDE_ONLY_TEXT", generationGuideSource: "guide" },
    gameChat.id,
  );
  assert.ok(
    lastRequest!.scanMessages.some((message) => message.content.includes("GUIDE_ONLY_TEXT")),
    "the provider scans the generation guide",
  );
  assert.ok(lastRequest!.generationTriggers?.includes("chat"), "a guide-only preview has live generation's intent");
  assert.ok(lastRequest!.generationTriggers?.includes("prompt_preview"));
  assert.ok(!lastRequest!.generationTriggers?.includes("continue"), "not the continue intent");

  console.log("Capability lorebook dry run passed: depth entries and the injectLorebook opt-in.");
} finally {
  for (const release of releases) release();
  await app.close();
  await closeDB();
  rmSync(dir, { recursive: true, force: true });
}
