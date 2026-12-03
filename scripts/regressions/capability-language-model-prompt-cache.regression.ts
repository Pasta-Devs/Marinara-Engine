import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";

// Capability API 1.814: a package marks where the stable part of its prompt ends (`cacheBreakpoint`). Since 1.840 a
// package call follows its connection's prompt caching like any other call: off, nothing is cached and the marks are
// dropped; on, the marks place Anthropic's breakpoints, an unmarked call gets the connection's own, and OpenRouter
// caches the connection's way. The connection's 1-hour cache wins over the call's `cacheTtl` (1.815), and Claude
// (Subscription) gets that cache time too. Every connection points at a local stub that records the request bodies and
// reports cache usage like Anthropic does.
const dir = mkdtempSync(join(tmpdir(), "marinara-package-prompt-cache-"));
process.env.DATA_DIR = dir;
process.env.FILE_STORAGE_DIR = join(dir, "storage");
process.env.NODE_ENV = "test";
process.env.MARINARA_LITE = "true";
process.env.LOG_LEVEL = "silent";
process.env.LOG_FILE_LEVEL = "silent";

const requests: Array<{ path: string; body: Record<string, any> }> = [];
const event = (data: Record<string, unknown>) => `event: ${data.type}\ndata: ${JSON.stringify(data)}\n\n`;
const sse = (data: unknown) => `data: ${JSON.stringify(data)}\n\n`;
const server = createServer(async (request, response) => {
  const chunks: Buffer[] = [];
  for await (const chunk of request) chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
  const path = request.url ?? "";
  requests.push({ path, body: JSON.parse(Buffer.concat(chunks).toString("utf8") || "{}") });
  response.writeHead(200, { "content-type": "text/event-stream" });
  if (path.endsWith("/messages")) {
    response.end(
      [
        event({
          type: "message_start",
          message: { usage: { input_tokens: 7, cache_read_input_tokens: 1200, cache_creation_input_tokens: 300 } },
        }),
        event({ type: "content_block_start", index: 0, content_block: { type: "text", text: "" } }),
        event({ type: "content_block_delta", index: 0, delta: { type: "text_delta", text: "ok" } }),
        event({ type: "content_block_stop", index: 0 }),
        event({ type: "message_delta", delta: { stop_reason: "end_turn" }, usage: { output_tokens: 2 } }),
        event({ type: "message_stop" }),
      ].join(""),
    );
    return;
  }
  response.end(
    `${sse({ choices: [{ index: 0, delta: { content: "ok" }, finish_reason: null }] })}${sse({
      choices: [{ index: 0, delta: {}, finish_reason: "stop" }],
      usage: { prompt_tokens: 9, completion_tokens: 2, total_tokens: 11 },
    })}data: [DONE]\n\n`,
  );
});

const { getDB, closeDB } = await import("../../packages/server/src/db/connection.js");
const { createConnectionsStorage } = await import("../../packages/server/src/services/storage/connections.storage.js");
const { createCapabilityLanguageModelHost } =
  await import("../../packages/server/src/services/capability-packages/capability-language-model.service.js");
const { AnthropicProvider } = await import("../../packages/server/src/services/llm/providers/anthropic.provider.js");
const { __setSdkForTesting } =
  await import("../../packages/server/src/services/llm/providers/claude-subscription.provider.js");
type PackageMessage = import("../../packages/shared/src/types/capability-runtime.js").CapabilityLanguageModelMessage;

/**
 * Where cache_control lands: `system:<i>` for Anthropic's system blocks, `<message>.<block>` for message blocks
 * (OpenRouter's content parts included), with its TTL.
 */
function breakpoints(body: Record<string, any>): string[] {
  const found: string[] = [];
  const ttl = (block: Record<string, any>) => `${block.cache_control.type}/${block.cache_control.ttl ?? "5m"}`;
  if (Array.isArray(body.system)) {
    body.system.forEach((block: Record<string, any>, index: number) => {
      if (block.cache_control) found.push(`system:${index} ${ttl(block)}`);
    });
  }
  body.messages.forEach((message: Record<string, any>, index: number) => {
    if (!Array.isArray(message.content)) return;
    message.content.forEach((block: Record<string, any>, blockIndex: number) => {
      if (block.cache_control) found.push(`${index}.${blockIndex} ${ttl(block)}`);
    });
  });
  return found;
}

let db: Awaited<ReturnType<typeof getDB>> | null = null;
try {
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const base = `http://127.0.0.1:${(server.address() as { port: number }).port}`;
  db = await getDB();
  const connections = createConnectionsStorage(db);
  const host = createCapabilityLanguageModelHost(db);
  type CacheSettings = { enableCaching?: boolean; anthropicExtendedCacheTtl?: boolean; cachingAtDepth?: number };
  const anthropic = (name: string, settings: CacheSettings) =>
    connections.create({
      name,
      provider: "anthropic",
      baseUrl: `${base}/v1`,
      model: "claude-sonnet-4-5",
      apiKey: "fixture-key",
      ...settings,
    });
  const lastBody = () => requests.at(-1)!.body;

  const stable: PackageMessage[] = [
    { role: "system", content: "Rules of the story." },
    { role: "system", content: "Character sheets.", cacheBreakpoint: true },
    { role: "system", content: "Today's weather changes every call." },
    { role: "user", content: "Chapter one." },
    { role: "assistant", content: "It began." },
    // Merged into one user turn with the next message: the breakpoint must stay on this message's own block.
    { role: "user", content: "The story so far.", cacheBreakpoint: true },
    { role: "user", content: "What happens next?" },
  ];
  const unmarked = stable.map(({ cacheBreakpoint: _marker, ...message }) => message);

  // ── Caching off on the connection: nothing a package sends is cached, its marks and cache time included ──
  {
    const model = await host.resolve((await anthropic("Caching off", { anthropicExtendedCacheTtl: true })).id);
    await model.chatComplete(stable, { cacheTtl: "1h" });
    const body = lastBody();
    assert.equal(JSON.stringify(body).includes("cache_control"), false, "a marked call sends no cache_control");
    assert.equal(JSON.stringify(body).includes("cacheBreakpoint"), false, "the marker itself is never sent");
    assert.equal(typeof body.system, "string", "the system prompt goes as one string");
    await model.chatComplete(unmarked);
    assert.equal(JSON.stringify(lastBody()).includes("cache_control"), false, "an unmarked call sends none either");
  }

  // ── Caching on: the marks alone place the breakpoints; an unmarked call is cached where the connection caches ──
  {
    const model = await host.resolve((await anthropic("Caching on", { enableCaching: true, cachingAtDepth: 1 })).id);
    const result = await model.chatComplete(stable);
    const body = lastBody();
    assert.deepEqual(
      breakpoints(body),
      ["system:1 ephemeral/5m", "2.0 ephemeral/5m"],
      "the marked system message and the marked user message carry cache_control, with the default 5-minute TTL",
    );
    assert.deepEqual(
      body.system.map((block: { text: string }) => block.text),
      ["Rules of the story.", "Character sheets.", "Today's weather changes every call."],
    );
    assert.deepEqual(
      body.messages[2].content.map((block: { text: string }) => block.text),
      ["The story so far.", "What happens next?"],
      "the merged user turn keeps the marked message as its own block",
    );
    assert.equal(JSON.stringify(body).includes("cacheBreakpoint"), false, "the marker itself is never sent");
    assert.equal(result.content, "ok");
    assert.equal(result.usage?.cachedPromptTokens, 1200, "cache reads reach the package");
    assert.equal(result.usage?.cacheWritePromptTokens, 300, "cache writes reach the package");

    // Unmarked, the call gets the connection's own breakpoints: the last system block and the message at its Cache depth.
    await model.chatComplete(unmarked);
    assert.deepEqual(breakpoints(lastBody()), ["system:2 ephemeral/5m", "1.0 ephemeral/5m"]);
  }

  // ── The connection's 1-hour cache wins over the call's cacheTtl (1.815); without it the call's applies ──
  {
    const hour = await host.resolve(
      (await anthropic("Caching on, 1 hour", { enableCaching: true, anthropicExtendedCacheTtl: true })).id,
    );
    await hour.chatComplete(stable, { cacheTtl: "5m" });
    assert.deepEqual(
      breakpoints(lastBody()),
      ["system:1 ephemeral/1h", "2.0 ephemeral/1h"],
      "only the marked blocks cache, for the connection's hour, whatever the call asks",
    );
    await hour.chatComplete(unmarked, { cacheTtl: "5m" });
    assert.deepEqual(breakpoints(lastBody()), ["system:2 ephemeral/1h", "0.0 ephemeral/1h"], "unmarked too");

    const fiveMinutes = await host.resolve((await anthropic("Caching on, 5 minutes", { enableCaching: true })).id);
    await fiveMinutes.chatComplete(stable, { cacheTtl: "1h" });
    assert.deepEqual(
      breakpoints(lastBody()),
      ["system:1 ephemeral/1h", "2.0 ephemeral/1h"],
      "the call's 1-hour TTL on a 5-minute connection",
    );
    await fiveMinutes.chatComplete(unmarked, { cacheTtl: "1h" });
    assert.deepEqual(breakpoints(lastBody()), ["system:2 ephemeral/1h", "0.0 ephemeral/1h"], "unmarked too");
    await fiveMinutes.chatComplete(stable, { cacheTtl: "5m" });
    assert.deepEqual(breakpoints(lastBody()), ["system:1 ephemeral/5m", "2.0 ephemeral/5m"]);
    await fiveMinutes.chatComplete(stable);
    assert.deepEqual(
      breakpoints(lastBody()),
      ["system:1 ephemeral/5m", "2.0 ephemeral/5m"],
      "left out, 5 minutes apply",
    );
  }

  // ── More than four markers: the last four count, system blocks first ──
  {
    const model = await host.resolve((await anthropic("Many markers", { enableCaching: true })).id);
    await model.chatComplete([
      { role: "system", content: "A", cacheBreakpoint: true },
      { role: "system", content: "B", cacheBreakpoint: true },
      { role: "user", content: "C", cacheBreakpoint: true },
      { role: "assistant", content: "D", cacheBreakpoint: true },
      { role: "user", content: "E", cacheBreakpoint: true },
      { role: "user", content: "F" },
    ]);
    assert.deepEqual(breakpoints(lastBody()), [
      "system:1 ephemeral/5m",
      "0.0 ephemeral/5m",
      "1.0 ephemeral/5m",
      "2.0 ephemeral/5m",
    ]);
  }

  // ── An empty marked message (a story with nothing so far yet) caches the prefix before it ──
  {
    const emptyMarkers: PackageMessage[] = [
      { role: "system", content: "Long stable instructions." },
      { role: "system", content: "", cacheBreakpoint: true },
      { role: "user", content: "Chapter one." },
      { role: "assistant", content: "It began." },
      { role: "user", content: "   ", cacheBreakpoint: true },
      { role: "user", content: "What happens next?" },
    ];
    const expected = ["system:0 ephemeral/5m", "1.0 ephemeral/5m"];
    const model = await host.resolve((await anthropic("Empty markers", { enableCaching: true })).id);
    await model.chatComplete(emptyMarkers);
    assert.deepEqual(breakpoints(lastBody()), expected, "each empty marker moves to the message before it");

    const provider = new AnthropicProvider(`${base}/v1`, "fixture-key");
    const tools = [{ type: "function" as const, function: { name: "roll", description: "Roll", parameters: {} } }];
    await provider.chatComplete(emptyMarkers, { model: "claude-sonnet-4-5", stream: true, tools });
    assert.deepEqual(breakpoints(lastBody()), expected, "the tool-round path moves them the same way");

    // With the connection's caching on, the moved marker still replaces its own breakpoints.
    const onlyEmptySystemMarker = emptyMarkers.filter((message) => message.content !== "   ");
    await provider.chatComplete(onlyEmptySystemMarker, {
      model: "claude-sonnet-4-5",
      stream: true,
      enableCaching: true,
    });
    assert.deepEqual(breakpoints(lastBody()), ["system:0 ephemeral/5m"]);

    // Nothing before an empty marker: the call is cached as an unmarked one, by the connection's own breakpoints.
    await provider.chatComplete(
      [
        { role: "system", content: "", cacheBreakpoint: true },
        { role: "user", content: "Hi." },
      ],
      { model: "claude-sonnet-4-5", stream: true, enableCaching: true },
    );
    assert.deepEqual(breakpoints(lastBody()), ["0.0 ephemeral/5m"]);
  }

  // ── The tool-round path marks the same blocks ──
  {
    const tools = [{ type: "function" as const, function: { name: "roll", description: "Roll", parameters: {} } }];
    await new AnthropicProvider(`${base}/v1`, "fixture-key").chatComplete(stable, {
      model: "claude-sonnet-4-5",
      stream: true,
      tools,
    });
    assert.ok(lastBody().tools, "the tool path ran");
    assert.deepEqual(breakpoints(lastBody()), ["system:1 ephemeral/5m", "2.0 ephemeral/5m"]);
  }

  // ── OpenRouter takes no markers: Claude there is cached the connection's own way when its caching is on ──
  {
    const openRouter = (name: string, settings: CacheSettings) =>
      connections.create({
        name,
        provider: "openrouter",
        baseUrl: `${base}/v1`,
        model: "anthropic/claude-sonnet-4.5",
        apiKey: "fixture-key",
        ...settings,
      });
    const cached = await host.resolve((await openRouter("OpenRouter, caching on", { enableCaching: true })).id);
    const result = await cached.chatComplete(stable, { cacheTtl: "1h" });
    const body = lastBody();
    assert.equal(requests.at(-1)!.path.endsWith("/chat/completions"), true);
    assert.equal(JSON.stringify(body).includes("cacheBreakpoint"), false, "the marker is not sent");
    assert.deepEqual(
      body.cache_control,
      { type: "ephemeral", ttl: "1h" },
      "Claude's top-level cache, for the call's hour",
    );
    assert.deepEqual(
      breakpoints(body),
      ["2.0 ephemeral/1h", "3.0 ephemeral/1h"],
      "the last system message and the message at the default Cache depth, not the marked messages",
    );
    assert.equal(result.content, "ok");

    const depthOne = await host.resolve(
      (await openRouter("OpenRouter, Cache depth 1", { enableCaching: true, cachingAtDepth: 1 })).id,
    );
    await depthOne.chatComplete(stable);
    assert.deepEqual(lastBody().cache_control, { type: "ephemeral" });
    assert.deepEqual(breakpoints(lastBody()), ["2.0 ephemeral/5m", "5.0 ephemeral/5m"], "the connection's Cache depth");

    const hour = await host.resolve(
      (await openRouter("OpenRouter, 1 hour", { enableCaching: true, anthropicExtendedCacheTtl: true })).id,
    );
    await hour.chatComplete(stable, { cacheTtl: "5m" });
    assert.deepEqual(lastBody().cache_control, { type: "ephemeral", ttl: "1h" }, "the connection's hour wins");
    assert.deepEqual(breakpoints(lastBody()), ["2.0 ephemeral/1h", "3.0 ephemeral/1h"]);

    const off = await host.resolve((await openRouter("OpenRouter, caching off", { enableCaching: false })).id);
    await off.chatComplete(stable, { cacheTtl: "1h" });
    assert.equal(JSON.stringify(lastBody()).includes("cache_control"), false, "nothing is cached with caching off");
    assert.equal(JSON.stringify(lastBody()).includes("cacheBreakpoint"), false);
  }

  // ── Claude (Subscription) caches on its own; its cache time follows the same rule ──
  {
    let settings: Record<string, unknown> = {};
    __setSdkForTesting({
      query: ((args: { options: { settings: Record<string, unknown> } }) => {
        settings = args.options.settings;
        return (async function* () {
          yield { type: "result", subtype: "success", result: "ok", usage: { input_tokens: 1, output_tokens: 1 } };
        })();
      }) as never,
    });
    const subscription = (name: string, settings: CacheSettings) =>
      connections.create({
        name,
        provider: "claude_subscription",
        model: "claude-sonnet-4-5",
        apiKey: "",
        ...settings,
      });
    const hour = await host.resolve(
      (await subscription("Subscription, 1 hour", { anthropicExtendedCacheTtl: true })).id,
    );
    settings = {};
    await hour.chatComplete(unmarked, { cacheTtl: "5m" });
    assert.equal(settings.promptCacheTtl, "1h", "the connection's hour, whatever the call asks or the caching switch");
    const accountDefault = await host.resolve((await subscription("Subscription, default", {})).id);
    settings = {};
    await accountDefault.chatComplete(unmarked, { cacheTtl: "1h" });
    assert.equal(settings.promptCacheTtl, "1h", "the call's hour");
    settings = {};
    await accountDefault.chatComplete(unmarked, { cacheTtl: "5m" });
    assert.equal(settings.promptCacheTtl, "5m", "the call's 5 minutes when the connection's hour is off");
    settings = {};
    await accountDefault.chatComplete(unmarked);
    assert.equal(settings.fastMode, false, "the call reached the SDK");
    assert.equal(settings.promptCacheTtl, undefined, "left out, Claude's account default, as in its chats");
    __setSdkForTesting(null);
  }

  console.log("capability-language-model-prompt-cache regression passed");
} finally {
  server.close();
  if (db) await closeDB();
  rmSync(dir, { recursive: true, force: true });
}
