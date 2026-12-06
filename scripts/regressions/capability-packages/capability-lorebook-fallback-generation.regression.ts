import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";

// A package claims a lorebook and its contributor fails: the real generation route restores the claimed lore, sends
// it to the provider, and the reply's saved lorebook scan lists the restored entry (what agents and stats read).

const dataDir = mkdtempSync(join(tmpdir(), "marinara-capability-lorebook-fallback-"));
const previous = {
  NODE_ENV: process.env.NODE_ENV,
  MARINARA_LITE: process.env.MARINARA_LITE,
  LOG_LEVEL: process.env.LOG_LEVEL,
  AUTO_CREATE_DEFAULT_CONNECTION: process.env.AUTO_CREATE_DEFAULT_CONNECTION,
  DATA_DIR: process.env.DATA_DIR,
  FILE_STORAGE_DIR: process.env.FILE_STORAGE_DIR,
  MARINARA_FILE_STORAGE_DIR: process.env.MARINARA_FILE_STORAGE_DIR,
};
let app: Awaited<ReturnType<typeof import("../../../packages/server/src/app.js").buildApp>> | null = null;
let provider: ReturnType<typeof createServer> | null = null;
const releases: Array<() => void> = [];

try {
  process.env.NODE_ENV = "test";
  process.env.MARINARA_LITE = "true";
  process.env.LOG_LEVEL = "silent";
  process.env.AUTO_CREATE_DEFAULT_CONNECTION = "false";
  const fileStorageDir = join(dataDir, "file-storage");
  process.env.DATA_DIR = dataDir;
  process.env.FILE_STORAGE_DIR = fileStorageDir;
  process.env.MARINARA_FILE_STORAGE_DIR = fileStorageDir;

  const [{ buildApp }, { registerCapabilityLorebookClaims }, { registerCapabilityPromptContext }] = await Promise.all([
    import("../../../packages/server/src/app.js"),
    import("../../../packages/server/src/services/capability-packages/capability-lorebook-claims.service.js"),
    import("../../../packages/server/src/services/capability-packages/capability-prompt-context.service.js"),
  ]);
  app = await buildApp();
  await app.ready();
  const request = async (method: "GET" | "POST", url: string, payload?: Record<string, unknown>) => {
    const response = await app!.inject({ method, url, payload });
    assert.ok(response.statusCode < 400, `${method} ${url} -> ${response.statusCode}`);
    return response.body ? response.json() : null;
  };

  const book = await request("POST", "/api/lorebooks", { name: "Claimed World" });
  const city = await request("POST", `/api/lorebooks/${book.id}/entries`, {
    lorebookId: book.id,
    name: "Valdenmoor",
    keys: ["Valdenmoor"],
    content: "The capital of the claimed world.",
  });

  const prompts: string[] = [];
  provider = createServer(async (req, res) => {
    const chunks: Buffer[] = [];
    for await (const chunk of req) chunks.push(Buffer.from(chunk));
    prompts.push(Buffer.concat(chunks).toString());
    res.writeHead(200, { "content-type": "text/event-stream" });
    res.end(
      `data: ${JSON.stringify({ choices: [{ delta: { content: "Welcome." } }] })}\n\n` +
        `data: ${JSON.stringify({ choices: [{ delta: {}, finish_reason: "stop" }] })}\n\ndata: [DONE]\n\n`,
    );
  });
  await new Promise<void>((resolve) => provider!.listen(0, "127.0.0.1", resolve));
  const address = provider.address();
  assert.ok(address && typeof address === "object");
  const connection = await request("POST", "/api/connections", {
    name: "Fallback fixture",
    provider: "custom",
    baseUrl: `http://127.0.0.1:${address.port}/v1`,
    model: "fixture",
    apiKey: "fixture",
    maxContext: 8192,
    maxTokensOverride: 256,
  });
  const character = await request("POST", "/api/characters", { data: { name: "Narrator" } });
  const chat = await request("POST", "/api/chats", {
    name: "Claimed fallback",
    mode: "roleplay",
    characterIds: [character.id],
    connectionId: connection.id,
  });
  const { createChatsStorage } = await import("../../../packages/server/src/services/storage/chats.storage.js");
  const chats = createChatsStorage(app.db);
  await chats.patchMetadata(chat.id, { enableAgents: false, enableMemoryRecall: false, activeLorebookIds: [book.id] });

  // The package claims the book, so the Engine's scan skips it, and then its contributor fails.
  releases.push(registerCapabilityLorebookClaims("fallback-fixture", () => [book.id], "Fallback fixture"));
  releases.push(
    registerCapabilityPromptContext("fallback-fixture", () => {
      throw new Error("retrieval crashed");
    }),
  );

  const response = await app.inject({
    method: "POST",
    url: "/api/generate/",
    payload: { chatId: chat.id, userMessage: "Explore Valdenmoor." },
  });
  assert.equal(response.statusCode, 200, response.body);
  assert.ok(!response.body.includes('"type":"error"'), response.body);
  assert.ok(prompts[0]?.includes("The capital of the claimed world."), "the restored lore reaches the provider");

  const reply = (await chats.listMessages(chat.id)).filter((message) => message.role === "assistant").at(-1);
  assert.ok(reply, "generation saved an assistant reply");
  assert.ok(
    JSON.parse(reply.extra).lorebookScan.activatedEntries.some((entry: { id: string }) => entry.id === city.id),
    "the saved lorebook scan lists the restored entry",
  );
} finally {
  for (const release of releases) release();
  await app?.close();
  if (provider?.listening) {
    await new Promise<void>((resolve, reject) => provider!.close((error) => (error ? reject(error) : resolve())));
  }
  for (const [key, value] of Object.entries(previous)) {
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
  rmSync(dataDir, { recursive: true, force: true });
}

console.log("capability-lorebook-fallback-generation regression passed");
