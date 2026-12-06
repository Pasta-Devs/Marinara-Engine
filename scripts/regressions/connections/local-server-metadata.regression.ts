/**
 * What Marinara asks a self-hosted server on its own: the context it runs with (Ollama and LM Studio beside llama.cpp,
 * KoboldCpp, TabbyAPI and text-generation-webui), the model a Default model stands for where the server needs a name,
 * and where Stop sends its abort request (a self-hosted server only, through the normal address checks). Also the
 * built-in self-hosted samplers: shown and sent only for custom or own-server endpoints, off until turned on.
 */
import assert from "node:assert/strict";
import { createServer, type IncomingMessage, type ServerResponse } from "node:http";

process.env.LOG_LEVEL = "silent";
const { readLocalContextLimit, fetchLocalContextLimit, resolveLoadedLocalModel, localAbortAddress, sendLocalAbort } =
  await import("../../../packages/server/src/services/llm/local-context-limit.js");
const { definitionsForConnection, takesSelfHostedParameters, resolveManagedGenerationParameters } =
  await import("../../../packages/shared/src/utils/managed-generation-parameters.js");

// ── Reading the answers ──
assert.equal(
  readLocalContextLimit(
    { models: [{ name: "llama3:latest", model: "llama3:latest", context_length: 8192 }] },
    "/api/ps",
  ),
  8192,
  "Ollama: the running model's context, for a Default model",
);
assert.equal(
  readLocalContextLimit(
    {
      models: [
        { name: "qwen3:8b", context_length: 4096 },
        { name: "llama3:latest", context_length: 16384 },
      ],
    },
    "/api/ps",
    "llama3",
  ),
  16384,
  "Ollama: the named model, with its implied :latest tag",
);
assert.equal(readLocalContextLimit({ models: [{ name: "qwen3:8b" }] }, "/api/ps"), null, "older Ollama reports none");
assert.equal(
  readLocalContextLimit(
    { parameters: "stop <|eot|>\nnum_ctx 12288", model_info: { "llama.context_length": 131072 } },
    "/api/show",
  ),
  12288,
  "Ollama: a Modelfile num_ctx, never the model's training window",
);
assert.equal(readLocalContextLimit({ model_info: { "llama.context_length": 131072 } }, "/api/show"), null);
const lmStudio = {
  data: [
    { id: "other", state: "not-loaded", max_context_length: 32768 },
    { id: "qwen2.5-7b-instruct", state: "loaded", max_context_length: 32768, loaded_context_length: 4096 },
  ],
};
assert.equal(readLocalContextLimit(lmStudio, "/api/v0/models"), 4096, "LM Studio: the loaded context");
assert.equal(readLocalContextLimit(lmStudio, "/api/v0/models", "other"), null, "an unloaded model reports none");
// The OpenAI-style list: vLLM's max_model_len, or a context_length the server reports; never a training window.
const modelList = {
  data: [
    { id: "mock-small-8b", context_length: 32768 },
    { id: "served", max_model_len: 16384 },
    { id: "gguf", meta: { n_ctx_train: 131072 } },
  ],
};
assert.equal(readLocalContextLimit(modelList, "/v1/models"), 32768, "Default: the first listed model");
assert.equal(readLocalContextLimit(modelList, "/v1/models", "served"), 16384, "vLLM: max_model_len");
assert.equal(readLocalContextLimit(modelList, "/v1/models", "gguf"), null, "llama.cpp's n_ctx_train is not read");

// ── A fake server for each engine ──
type Handler = (req: IncomingMessage, body: string) => { status?: number; json?: unknown } | null;
const requests: string[] = [];
async function serve(handler: Handler) {
  const server = createServer((req: IncomingMessage, res: ServerResponse) => {
    let body = "";
    req.on("data", (chunk) => (body += chunk));
    req.on("end", () => {
      requests.push(`${req.method} ${req.url}`);
      const answer = handler(req, body);
      res.writeHead(answer?.status ?? (answer ? 200 : 404), { "Content-Type": "application/json" });
      res.end(answer?.json === undefined ? "{}" : JSON.stringify(answer.json));
    });
  });
  await new Promise<void>((done) => server.listen(0, "127.0.0.1", done));
  const address = server.address();
  assert.ok(address && typeof address === "object");
  return { server, baseUrl: `http://127.0.0.1:${address.port}/v1` };
}
const local = (baseUrl: string, model = "") => ({ provider: "custom", baseUrl, apiKey: "", model });

const ollamaRunning = await serve((req) =>
  req.url === "/api/ps"
    ? { json: { models: [{ name: "llama3:latest", model: "llama3:latest", context_length: 8192 }] } }
    : null,
);
const ollamaIdle = await serve((req, body) =>
  req.url === "/api/ps"
    ? { json: { models: [] } }
    : req.url === "/api/show" && req.method === "POST" && JSON.parse(body).model === "mistral"
      ? { json: { parameters: "num_ctx 6144" } }
      : null,
);
const listOnly = await serve((req) => (req.url === "/v1/models" ? { json: modelList } : null));
const lmStudioServer = await serve((req) => (req.url === "/api/v0/models" ? { json: lmStudio } : null));
const llamaCpp = await serve((req) =>
  req.url === "/props"
    ? { json: { default_generation_settings: { n_ctx: 32768 } } }
    : req.url === "/api/extra/abort"
      ? { json: { success: true } }
      : null,
);
try {
  assert.equal(await fetchLocalContextLimit(local(ollamaRunning.baseUrl)), 8192);
  assert.equal(await fetchLocalContextLimit(local(ollamaIdle.baseUrl, "mistral")), 6144, "falls back to /api/show");
  assert.equal(await fetchLocalContextLimit(local(ollamaIdle.baseUrl)), null, "nothing running, no name: no guess");
  assert.equal(await fetchLocalContextLimit(local(lmStudioServer.baseUrl)), 4096);
  assert.equal(await fetchLocalContextLimit(local(llamaCpp.baseUrl)), 32768, "llama.cpp keeps working");
  assert.equal(await fetchLocalContextLimit(local(listOnly.baseUrl, "served")), 16384, "read from /v1/models");

  // A Default model is sent as the loaded model where the server needs a name, and as "" elsewhere.
  assert.equal(await resolveLoadedLocalModel(local(ollamaRunning.baseUrl)), "llama3:latest");
  assert.equal(await resolveLoadedLocalModel(local(lmStudioServer.baseUrl)), "qwen2.5-7b-instruct");
  assert.equal(await resolveLoadedLocalModel(local(llamaCpp.baseUrl)), null, "llama.cpp answers whatever is named");
  await assert.rejects(resolveLoadedLocalModel(local(ollamaIdle.baseUrl)), /Ollama has no model running/);
  // User panel p4-07: an Ollama whose /api/ps does not answer says so, instead of sending the model "" silently.
  await assert.rejects(
    resolveLoadedLocalModel({
      provider: "custom",
      baseUrl: "http://ollama.invalid:1/v1",
      apiKey: "",
      treatAsLocalEndpoint: true,
    }),
    /Ollama did not say which model is running/,
  );
  assert.equal(
    await resolveLoadedLocalModel({ provider: "openai", baseUrl: "https://api.openai.com/v1", apiKey: "" }),
    null,
    "a cloud service is never asked",
  );

  // Stop asks only a self-hosted server, through the same checks as its other requests.
  assert.equal(localAbortAddress(local(llamaCpp.baseUrl)), llamaCpp.baseUrl.replace(/\/v1$/, "/api/extra/abort"));
  assert.equal(localAbortAddress({ provider: "openai", baseUrl: "https://api.openai.com/v1" }), null);
  assert.equal(localAbortAddress({ provider: "custom", baseUrl: "https://llm.example.com/v1" }), null);
  assert.equal(localAbortAddress({ provider: "anthropic", baseUrl: "http://localhost:5001/v1" }), null);
  assert.equal(
    localAbortAddress({ provider: "custom", baseUrl: "https://llm.example.com/v1", treatAsLocalEndpoint: "true" }),
    "https://llm.example.com/api/extra/abort",
  );
  requests.length = 0;
  assert.equal(await sendLocalAbort(localAbortAddress(local(llamaCpp.baseUrl))!), true);
  assert.deepEqual(requests, ["POST /api/extra/abort"]);
  await assert.rejects(sendLocalAbort("http://169.254.169.254/api/extra/abort"), /Refused to fetch/);
} finally {
  for (const { server } of [ollamaRunning, ollamaIdle, lmStudioServer, llamaCpp, listOnly]) {
    server.closeAllConnections();
    await new Promise<void>((done) => server.close(() => done()));
  }
}

// ── Built-in self-hosted samplers ──
// Your own server anywhere gets them; a known online service does not (Dec 5).
assert.equal(takesSelfHostedParameters({ provider: "custom", baseUrl: "https://llm.example.com/v1" }), true);
assert.equal(takesSelfHostedParameters({ provider: "custom", baseUrl: "https://abc-5000.proxy.runpod.net/v1" }), true);
assert.equal(takesSelfHostedParameters({ provider: "custom", baseUrl: "http://192.168.1.20:5001/v1" }), true);
assert.equal(
  takesSelfHostedParameters({ provider: "openai", baseUrl: "https://my-tunnel.trycloudflare.com/v1" }),
  true,
);
assert.equal(takesSelfHostedParameters({ provider: "custom", baseUrl: "https://openrouter.ai/api/v1" }), false);
assert.equal(takesSelfHostedParameters({ provider: "custom", baseUrl: "https://api.deepseek.com/v1" }), false);
assert.equal(takesSelfHostedParameters({ provider: "custom", baseUrl: "https://llm.chutes.ai/v1" }), false);
assert.equal(takesSelfHostedParameters({ provider: "custom", baseUrl: "https://linkapi.ai/v1" }), false);
assert.equal(takesSelfHostedParameters({ provider: "custom", baseUrl: "" }), false);
assert.equal(takesSelfHostedParameters({ provider: "openai", baseUrl: "" }), false);
assert.equal(
  takesSelfHostedParameters({
    provider: "custom",
    baseUrl: "https://api.deepseek.com/v1",
    treatAsLocalEndpoint: "true",
  }),
  true,
);
assert.equal(takesSelfHostedParameters({ provider: "openai", baseUrl: "http://localhost:1234/v1" }), true);
assert.equal(takesSelfHostedParameters({ provider: "openai", baseUrl: "https://api.openai.com/v1" }), false);
assert.equal(takesSelfHostedParameters({ provider: "anthropic", baseUrl: "http://localhost:8080" }), false);
const own = [{ id: "mine", name: "Mine", requestKey: "repetition_penalty", min: 1, max: 3 }];
const withBuiltIns = definitionsForConnection(own, true);
assert.equal(withBuiltIns.filter((definition) => definition.requestKey === "repetition_penalty").length, 1);
assert.equal(withBuiltIns.find((definition) => definition.requestKey === "repetition_penalty")?.id, "mine");
assert.deepEqual(definitionsForConnection(own, false), own);
const values = {
  "builtin:dry_multiplier": { enabled: true, value: 0.8 },
  "builtin:xtc_threshold": { enabled: false, value: 0.1 },
  "builtin:mirostat": { enabled: true, value: 9 },
};
assert.deepEqual(
  resolveManagedGenerationParameters(withBuiltIns, values),
  { dry_multiplier: 0.8, mirostat: 2 },
  "only switched-on samplers are sent, clamped to their range",
);
assert.deepEqual(
  resolveManagedGenerationParameters(definitionsForConnection([], false), values),
  {},
  "a cloud connection never sends them, even with values saved",
);

console.log("local-server-metadata: ok");
