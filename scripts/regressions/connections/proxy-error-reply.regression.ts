import assert from "node:assert/strict";

// oai-reverse-proxy writes its errors as the assistant's reply (HTTP 200). A connection test must report that as a
// failure with the proxy's reason, not as a successful answer.
const { proxyErrorFromReply } = await import("../../../packages/shared/src/index.js");

const reply = [
  "### **Proxy error (HTTP 402 No Keys Available)**",
  "",
  "The proxy encountered an error while trying to send your prompt to the API. Further details are provided below.",
  "",
  "----",
  "",
  "*No OpenAI keys available for model gpt-6.1-sol*",
  "",
  "```",
  JSON.stringify(
    { error: { message: "No OpenAI keys available for model gpt-6.1-sol", type: "proxy_no_keys_available" } },
    null,
    2,
  ),
  "```",
  "",
  "<!-- oai-proxy-error -->",
].join("\n");
assert.equal(proxyErrorFromReply(reply), "No OpenAI keys available for model gpt-6.1-sol");
// Without the JSON block, the emphasised line is the reason.
assert.equal(
  proxyErrorFromReply("### **Proxy error (HTTP 429)**\n\n*Rate limited*\n\n<!-- oai-proxy-error -->"),
  "Rate limited",
);
// Ordinary replies, even ones that mention a proxy, are answers.
assert.equal(proxyErrorFromReply("Hi! How can I help?"), null);
assert.equal(proxyErrorFromReply("The proxy error you saw means the key ran out."), null);
assert.equal(proxyErrorFromReply(""), null);

console.log("proxy-error-reply: ok");

// QC7 p11-02: a chat reply that is a proxy's error is a failed request. The generate route checks the finished
// reply before any post-processing or saving and fails, so it is never saved as the character's words.
{
  const { mkdtempSync, rmSync } = await import("node:fs");
  const { createServer } = await import("node:http");
  const { createRequire } = await import("node:module");
  const { tmpdir } = await import("node:os");
  const { join } = await import("node:path");
  const dir = mkdtempSync(join(tmpdir(), "marinara-proxy-error-reply-"));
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
  const { createCharactersStorage } =
    await import("../../../packages/server/src/services/storage/characters.storage.js");
  const { createConnectionsStorage } =
    await import("../../../packages/server/src/services/storage/connections.storage.js");
  const { characterDataSchema } = await import("../../../packages/shared/dist/index.js");

  // An OpenAI-style stream whose whole, normally finished reply is the proxy's error.
  let answer = reply;
  const provider = createServer((req, res) => {
    req.resume();
    req.on("end", () => {
      res.writeHead(200, { "content-type": "text/event-stream" });
      res.write(`data: ${JSON.stringify({ choices: [{ index: 0, delta: { content: answer }, finish_reason: null }] })}\n\n`);
      res.write(`data: ${JSON.stringify({ choices: [{ index: 0, delta: {}, finish_reason: "stop" }] })}\n\n`);
      res.end("data: [DONE]\n\n");
    });
  });
  const db = await getDB();
  const chats = createChatsStorage(db);
  const app = Fastify();
  app.decorate("db", db);
  await app.register(generateRoutes, { prefix: "/api/generate" });
  try {
    await new Promise<void>((done) => provider.listen(0, "127.0.0.1", done));
    const address = provider.address();
    assert.ok(address && typeof address === "object");
    const connection = await createConnectionsStorage(db).create({
      name: "Proxy fixture",
      provider: "custom",
      baseUrl: `http://127.0.0.1:${address.port}/v1`,
      model: "fixture",
      apiKey: "fixture",
    });
    const character = await createCharactersStorage(db).create(characterDataSchema.parse({ name: "Brannoc" }));
    assert.ok(connection && character);
    const chat = await chats.create({
      name: "Proxy error",
      mode: "roleplay",
      characterIds: [character.id],
      connectionId: connection.id,
    });
    assert.ok(chat);
    await chats.patchMetadata(chat.id, { enableAgents: false });
    const generate = async () =>
      (
        await app.inject({
          method: "POST",
          url: "/api/generate/",
          payload: { chatId: chat.id, streaming: true, userMessage: "Hello?" },
        })
      ).body
        .split("\n")
        .filter((line) => line.startsWith("data: ") && line !== "data: [DONE]")
        .map((line) => JSON.parse(line.slice(6)) as { type: string; data?: unknown })
        .filter((event) => event.type !== "token");
    const replies = async () =>
      (await chats.listMessages(chat.id)).filter((message: { role: string }) => message.role === "assistant");

    const failed = await generate();
    const error = failed.find((event) => event.type === "error")?.data;
    assert.equal(typeof error, "string", JSON.stringify(failed));
    assert.match(error as string, /proxy answered with an error/u);
    assert.match(error as string, /No OpenAI keys available for model gpt-6\.1-sol/u);
    assert.equal((await replies()).length, 0, "the proxy's error is not saved as a reply");

    // An ordinary answer from the same connection is saved.
    answer = "Brannoc looks up from the fire.";
    const sent = await generate();
    assert.equal(sent.find((event) => event.type === "error"), undefined, JSON.stringify(sent));
    assert.deepEqual(
      (await replies()).map((message: { content: string }) => message.content),
      ["Brannoc looks up from the fire."],
    );
  } finally {
    provider.closeAllConnections();
    provider.close();
    await app.close();
    await closeDB();
    rmSync(dir, { recursive: true, force: true });
  }
}
console.log("proxy-error-reply: chat replies ok");
