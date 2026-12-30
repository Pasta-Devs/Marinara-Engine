import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { CustomToolStats } from "../../../packages/shared/src/index.js";
import { startFakeProvider } from "../fixtures/fake-provider.js";

const dataDir = mkdtempSync(join(tmpdir(), "marinara-tool-folders-"));
process.env.DATA_DIR = dataDir;
process.env.FILE_STORAGE_DIR = join(dataDir, "file-storage");
process.env.MARINARA_FILE_STORAGE_DIR = process.env.FILE_STORAGE_DIR;
process.env.NODE_ENV = "test";
process.env.MARINARA_LITE = "true";
process.env.AUTO_CREATE_DEFAULT_CONNECTION = "false";

const { buildApp } = await import("../../../packages/server/src/app.js");
const { createLibraryFoldersStorage } =
  await import("../../../packages/server/src/services/storage/library-folders.storage.js");
const { createCustomToolsStorage } =
  await import("../../../packages/server/src/services/storage/custom-tools.storage.js");

const app = await buildApp();
try {
  await app.ready();
  const folders = createLibraryFoldersStorage(app.db);
  const tools = createCustomToolsStorage(app.db);
  const make = async (name: string, enabled = true) =>
    (await tools.create({ name, description: "", executionType: "static", staticResult: "ok", enabled }))!;
  const a = await make("folder_tool_a");
  const b = await make("folder_tool_b");
  const loose = await make("folder_tool_loose");
  const off = await make("folder_tool_off", false);
  const names = async () => (await tools.listEnabled()).map((tool) => tool.name).sort();
  const pausedFlags = async () =>
    Object.fromEntries((await tools.list()).map((tool) => [tool.name, tool.pausedByFolder]));

  const folder = (await folders.create("functions", { name: "Pack" }))!;
  await folders.moveItems("functions", { folderId: folder.id, itemIds: [a.id, b.id, off.id] });
  assert.deepEqual(await names(), ["folder_tool_a", "folder_tool_b", "folder_tool_loose"]);

  await folders.update("functions", folder.id, { paused: true });
  assert.equal((await folders.getById("functions", folder.id))?.paused, true);
  assert.deepEqual(await names(), ["folder_tool_loose"], "a paused folder hides its tools from listEnabled");
  assert.deepEqual(await pausedFlags(), {
    folder_tool_a: true,
    folder_tool_b: true,
    folder_tool_loose: false,
    folder_tool_off: true,
  });
  assert.equal((await tools.getById(a.id))?.enabled, "true", "pausing never touches the tool's own switch");

  await folders.update("functions", folder.id, { paused: false });
  assert.deepEqual(await names(), ["folder_tool_a", "folder_tool_b", "folder_tool_loose"], "unpausing restores");

  assert.equal(await tools.setEnabled([a.id, "missing"], false), false);
  assert.deepEqual(await names(), ["folder_tool_a", "folder_tool_b", "folder_tool_loose"], "no partial change");
  assert.equal(await tools.setEnabled([a.id, b.id], false), true);
  assert.deepEqual(await names(), ["folder_tool_loose"]);
  assert.equal(await tools.setEnabled([a.id, off.id], true), true);
  assert.deepEqual(await names(), ["folder_tool_a", "folder_tool_loose", "folder_tool_off"]);

  const put = await app.inject({
    method: "PUT",
    url: "/api/custom-tools/enabled",
    payload: { toolIds: [a.id, "missing"], enabled: false },
  });
  assert.equal(put.statusCode, 404, put.body);
  const putOk = await app.inject({
    method: "PUT",
    url: "/api/custom-tools/enabled",
    payload: { toolIds: [a.id], enabled: false },
  });
  assert.equal(putOk.statusCode, 204, putOk.body);
  assert.equal((await tools.getById(a.id))?.enabled, "false");

  await tools.remove(a.id);
  assert.ok(!(await folders.getById("functions", folder.id))?.itemIds.includes(a.id));
  assert.ok((await folders.getById("functions", folder.id))?.itemIds.includes(b.id));

  // How tools do in chats (#12107): a failed call leaves one warning without the webhook's address, and while the
  // stats switch is on every call counts, from the chat and from its agents.
  const { logger } = await import("../../../packages/server/src/lib/logger.js");
  const { getServerLogSnapshot } = await import("../../../packages/server/src/lib/log-buffer.js");
  const { resolveGenerationTools } =
    await import("../../../packages/server/src/services/generation/tool-resolution-runtime.js");
  const { executeToolCalls } = await import("../../../packages/server/src/services/tools/tool-executor.js");
  const { flushCustomToolStats } = await import("../../../packages/server/src/services/tools/custom-tool-stats.js");
  const { resetFeatureSettingsForTests } =
    await import("../../../packages/server/src/services/features/feature-settings.js");
  const { customToolStats } = await import("../../../packages/server/src/db/schema/index.js");
  const { withoutWebhookAddress } = await import("../../../packages/server/src/utils/custom-tool-webhook.js");

  const service = await startFakeProvider((request, response) => {
    response.writeHead(404, { "content-type": "application/json" });
    response.end(JSON.stringify({ message: `The requested webhook "POST ${request.url}" is not registered.` }));
  });
  try {
    process.env.CUSTOM_TOOL_SCRIPT_ENABLED = "true";
    const parametersSchema = { type: "object", properties: { city: { type: "string" } }, required: ["city"] };
    const script = (await tools.create({
      name: "stats_script",
      description: "",
      executionType: "script",
      scriptBody:
        'console.log("Looking up", args.city); if (args.city === "Atlantis") throw new Error("No such city"); return { ok: true };',
      parametersSchema,
      enabled: true,
    }))!;
    const secrets = ["tok3n-in-path", "s3cret-in-query"];
    const webhook = (await tools.create({
      name: "stats_webhook",
      description: "",
      executionType: "webhook",
      webhookUrl: `${service.origin}/hooks/${secrets[0]}?key=${secrets[1]}`,
      enabled: true,
    }))!;
    const agent = { id: "agent", type: "stats-agent", settings: { enabledTools: [script.name, webhook.name] } };
    const resolved = await resolveGenerationTools({
      requestBody: {},
      chatId: "chat",
      chatMetadata: { enableTools: true },
      chats: {},
      agentsStore: {},
      customToolsStore: tools,
      lorebooksStore: {},
      resolvedAgents: [agent],
      enabledConfigs: [],
      promptCharacterIds: [],
      personaId: null,
      activeLorebookIds: [],
      excludedLorebookIds: [],
      excludedSourceAgentIds: [],
      gameSpotifyMusicEnabled: false,
      agentContext: { chatMode: "roleplay", characters: [], recentMessages: [], memory: {} },
      emitMetadataPatch: () => {},
    } as unknown as Parameters<typeof resolveGenerationTools>[0]);
    const call = (name: string, args: string) => ({
      id: "call",
      type: "function" as const,
      function: { name, arguments: args },
    });
    const fromChat = (name: string, args: string) =>
      executeToolCalls([call(name, args)], resolved.baseToolExecutionContext);
    const { toolContext } = agent as unknown as {
      toolContext: { executeToolCall(toolCall: ReturnType<typeof call>): Promise<string> };
    };
    const listStats = async (): Promise<CustomToolStats[]> => {
      const response = await app.inject({ method: "GET", url: "/api/custom-tools/stats" });
      assert.equal(response.statusCode, 200, response.body);
      return response.json();
    };
    const statsOf = async (id: string) => (await listStats()).find((entry) => entry.toolId === id);

    // With the switch off, failures are logged and nothing is stored.
    resetFeatureSettingsForTests();
    const level = logger.level;
    const before = getServerLogSnapshot().latestId;
    logger.level = "debug";
    await fromChat(script.name, '{"town":"Whispered secret"}');
    await fromChat(script.name, '{"city":"Atlantis"}');
    process.env.WEBHOOK_LOCAL_URLS_ENABLED = "false";
    const [refused] = await fromChat(webhook.name, "{}");
    process.env.WEBHOOK_LOCAL_URLS_ENABLED = "true";
    await fromChat(webhook.name, "{}");
    await fromChat(script.name, '{"city":"Paris"}');
    logger.level = level;
    assert.match(refused!.result, /Refused to fetch/u, "the refused request names its address");
    const lines = getServerLogSnapshot(before).entries;
    const warnings = lines.filter((line) => line.level === 40).map((line) => line.msg);
    assert.equal(warnings.length, 4, "each failed call leaves one warning, and the call that worked none");
    for (const [index, said] of [
      /script .*stats_script.* required property 'city'/u,
      /script .*stats_script.* No such city/u,
      /webhook .*stats_webhook.* Refused to fetch/u,
      /webhook .*stats_webhook.* HTTP 404: .*is not registered/u,
    ].entries()) {
      assert.match(warnings[index]!, said);
    }
    const holdsAddress = new RegExp([service.origin.slice("http://".length), ...secrets].join("|"), "u");
    for (const line of lines) assert.doesNotMatch(line.msg, holdsAddress, "no log line holds the webhook's address");
    const withArguments = lines.filter((line) => line.msg.includes("Whispered secret"));
    assert.deepEqual(
      withArguments.map((line) => line.level),
      [20],
      "what the model sent is logged for debugging alone",
    );
    await flushCustomToolStats(app.db);
    assert.deepEqual(await app.db.select().from(customToolStats), [], "nothing is stored while the switch is off");

    // An error can also name the host alone, or quote the token out of the address.
    const address = "https://hooks.example.com/in/Zx9-token?key=abcd1234";
    for (const text of ["getaddrinfo ENOTFOUND hooks.example.com", "Unknown token Zx9-token", "Bad key abcd1234"]) {
      assert.match(withoutWebhookAddress(text, address), /^[\w ]+ \[webhook address\]$/u, text);
    }
    // A token can read like a word, and a hostile service can fill its reply with addresses and with parts of what
    // stands in for them.
    const wordToken = "https://hooks.example.com/hooks/qwertyuiopasdf";
    assert.equal(withoutWebhookAddress("Invalid hooks token: qwertyuiopasdf", wordToken).includes("qwerty"), false);
    const flood = Array.from({ length: 12_000 }, (_, index) => `https://a${index}.example/webh/ebho/bhoo/ress`);
    const cleaned = withoutWebhookAddress(`${"word ".repeat(790)} qwertyuiopasdf ${flood.join(" ")}`, wordToken);
    assert.ok(cleaned.length <= 5_000, `a long reply stays short, not ${cleaned.length} characters`);
    assert.doesNotMatch(cleaned, /qwerty|example/u);

    // With the switch on, calls from the chat and from an agent count, and the newest five failures stay.
    resetFeatureSettingsForTests({ usageAndActivationStats: true });
    await fromChat(script.name, '{"city":"Paris"}');
    await fromChat(script.name, "{broken");
    for (let index = 0; index < 4; index += 1) await fromChat(script.name, `{"town":${index}}`);
    assert.equal((await statsOf(script.id))?.failures, 5);
    await toolContext.executeToolCall(call(script.name, '{"city":"Atlantis"}'));
    await fromChat(script.name, `{"town":"${"x".repeat(5_000)}"}`);
    await fromChat(webhook.name, "{}");
    const scriptStats = (await statsOf(script.id))!;
    assert.equal(scriptStats.calls, 8);
    assert.equal(scriptStats.failures, 7);
    assert.equal(scriptStats.lastCalledAt, scriptStats.recentFailures[0]?.at);
    assert.deepEqual(
      scriptStats.recentFailures.slice(1).map((failure) => failure.arguments),
      ['{"city":"Atlantis"}', '{"town":3}', '{"town":2}', '{"town":1}'],
      "the newest five failures stay, newest first",
    );
    assert.match(scriptStats.recentFailures[1]!.error, /No such city/u);
    assert.deepEqual(
      scriptStats.recentFailures.map((failure) => failure.console),
      [undefined, "Looking up Atlantis", undefined, undefined, undefined],
      "a failure keeps what its script wrote to the console",
    );
    assert.ok(scriptStats.recentFailures[0]!.arguments.length <= 1_000, "long arguments are cut");
    const webhookStats = (await statsOf(webhook.id))!;
    assert.match(webhookStats.recentFailures[0]!.error, /^HTTP 404: /u);
    assert.doesNotMatch(JSON.stringify(webhookStats), holdsAddress);

    // Clearing starts over, a call that still waits in memory included; deleting the tool deletes its statistics.
    await fromChat(webhook.name, "{}");
    const cleared = await app.inject({ method: "DELETE", url: `/api/custom-tools/${webhook.id}/stats` });
    assert.equal(cleared.statusCode, 204, cleared.body);
    assert.equal(await statsOf(webhook.id), undefined);
    await fromChat(script.name, "{}");
    await tools.remove(script.id);
    assert.equal(await statsOf(script.id), undefined);
    assert.deepEqual(await app.db.select().from(customToolStats), []);

    // The switch hides what is stored.
    await fromChat(webhook.name, "{}");
    assert.equal((await listStats()).length, 1);
    resetFeatureSettingsForTests();
    assert.deepEqual(await listStats(), []);
  } finally {
    await service.close();
  }
} finally {
  await app.close();
  rmSync(dataDir, { recursive: true, force: true });
}
