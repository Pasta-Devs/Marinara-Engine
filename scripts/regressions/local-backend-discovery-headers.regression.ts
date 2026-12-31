import assert from "node:assert/strict";
import { createServer } from "node:http";

const { fetchComfyUiLoaderModelNames } =
  await import("../../packages/server/src/services/connections/model-discovery.js");
const { localBackendDiscoveryHeaders, postSwarmUiJson } =
  await import("../../packages/server/src/services/connections/provider-requests.js");

const validHeaders = { "x-test-header": "test-value" };
const imageDefaults = (service: string, comfyui: Record<string, unknown> = {}) =>
  JSON.stringify({
    imageGeneration: { version: 1, service, seed: -1, customHeaders: validHeaders, comfyui },
  });

// The helper resolves headers from realistic stored rows, even when the
// backend behind the base URL is not inferable (proxied host, blank model,
// no explicit service selected).
const comfyRow = {
  apiKey: "fixture-key",
  provider: "image_generation",
  baseUrl: "http://my-proxy:9000",
  model: "",
  defaultParameters: imageDefaults("comfyui"),
};
const swarmRow = {
  ...comfyRow,
  apiKey: "session-key",
  imageGenerationSource: "swarmui",
};
const automaticRow = { ...comfyRow, apiKey: "", imageService: "automatic1111" };
const videoRow = {
  apiKey: "",
  provider: "video_generation",
  defaultParameters: JSON.stringify({
    videoGeneration: { version: 1, service: "comfyui", customHeaders: validHeaders, comfyui: {} },
  }),
};
const extraHeaders = localBackendDiscoveryHeaders(comfyRow);
assert.equal(extraHeaders.Authorization, "Bearer fixture-key");
assert.equal(extraHeaders["x-test-header"], "test-value");
for (const [label, row] of [
  ["swarmui", swarmRow],
  ["automatic1111", automaticRow],
  ["video", videoRow],
] as const) {
  const resolved = localBackendDiscoveryHeaders(row);
  assert.equal(resolved["x-test-header"], "test-value", `${label} keeps custom headers`);
}
// A row switched between image and video keeps both profiles; the provider picks one.
const bothProfiles = JSON.stringify({
  imageGeneration: { version: 1, service: "comfyui", seed: -1, customHeaders: { "x-image-only": "1" } },
  videoGeneration: { version: 1, service: "comfyui", customHeaders: validHeaders, comfyui: {} },
});
assert.deepEqual(localBackendDiscoveryHeaders({ ...videoRow, defaultParameters: bothProfiles }), validHeaders);
assert.deepEqual(localBackendDiscoveryHeaders({ ...comfyRow, apiKey: "", defaultParameters: bothProfiles }), {
  "x-image-only": "1",
});
assert.deepEqual(localBackendDiscoveryHeaders(swarmRow).Authorization, "Bearer session-key");
assert.equal(localBackendDiscoveryHeaders({ ...comfyRow, apiKey: "" }).Authorization, undefined);

const seen: Array<{ url: string; method: string; authorization?: string; custom?: string; cookie?: string }> = [];
const checkpointInfo = {
  CheckpointLoaderSimple: { input: { required: { ckpt_name: [["a.safetensors", "b.safetensors"], {}] } } },
};
const server = createServer(async (request, response) => {
  for await (const _chunk of request) {
    // Drain the body; only headers are under test.
  }
  const authorized = request.headers.authorization === "Bearer fixture-key";
  const hasCustom = request.headers["x-test-header"] === "test-value";
  seen.push({
    url: request.url!,
    method: request.method!,
    authorization: request.headers.authorization,
    custom: request.headers["x-test-header"] as string | undefined,
    cookie: request.headers.cookie,
  });
  const json = (status: number, value: unknown) => {
    response.statusCode = status;
    response.setHeader("content-type", "application/json");
    response.end(JSON.stringify(value));
  };
  if (request.url!.startsWith("/object_info/HtmlNode")) {
    response.statusCode = 200;
    response.setHeader("content-type", "text/html");
    response.end("<!DOCTYPE html><html></html>");
    return;
  }
  if (request.url!.startsWith("/object_info/UNETLoader")) {
    response.statusCode = 404;
    response.end("not found");
    return;
  }
  if (request.url!.startsWith("/object_info/")) {
    if (!authorized || !hasCustom) {
      response.statusCode = 401;
      response.setHeader("content-type", "text/html");
      response.end("<!DOCTYPE html><html><body>auth required</body></html>");
      return;
    }
    return json(200, checkpointInfo);
  }
  if (request.url === "/API/GetNewSession" && request.method === "POST") {
    if (request.headers.cookie !== "swarm_token=session-key" || !hasCustom) {
      return json(401, { error: "auth required" });
    }
    return json(200, { session_id: "s1" });
  }
  response.statusCode = 404;
  response.end("unexpected request");
});
await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
try {
  const address = server.address();
  assert.ok(address && typeof address === "object");
  const baseUrl = `http://127.0.0.1:${address.port}`;
  const policy = {
    allowLocal: true,
    allowLoopback: true,
    allowedProtocols: ["https:", "http:"],
    flagName: "IMAGE_LOCAL_URLS_ENABLED",
  };

  // Model listing reaches an authenticated ComfyUI with API key + custom headers.
  const checkpoints = await fetchComfyUiLoaderModelNames(
    baseUrl,
    "CheckpointLoaderSimple",
    "ckpt_name",
    extraHeaders,
    policy,
  );
  assert.deepEqual(checkpoints, { ok: true, status: 200, names: ["a.safetensors", "b.safetensors"] });

  // A missing node degrades to null instead of failing the whole listing.
  const unet = await fetchComfyUiLoaderModelNames(baseUrl, "UNETLoader", "unet_name", extraHeaders, policy);
  assert.deepEqual(unet, { ok: false, status: 404, names: null });

  // A 200 login page reads as missing metadata instead of a JSON SyntaxError.
  const loginPage = await fetchComfyUiLoaderModelNames(baseUrl, "HtmlNode", "unet_name", extraHeaders, policy);
  assert.deepEqual(loginPage, { ok: true, status: 200, names: null });

  // Without headers the proxy refuses with 401 instead of leaking a page into JSON parsing.
  const denied = await fetchComfyUiLoaderModelNames(baseUrl, "CheckpointLoaderSimple", "ckpt_name", {}, policy);
  assert.deepEqual(denied, { ok: false, status: 401, names: null });

  // SwarmUI discovery carries the session cookie plus custom headers
  // (Authorization would come from the same helper with the Swarm key).
  const swarmExtra = localBackendDiscoveryHeaders({ ...swarmRow, apiKey: "" });
  const session = await postSwarmUiJson(baseUrl, "session-key", "GetNewSession", {}, swarmExtra);
  assert.equal((session as { session_id?: string }).session_id, "s1");

  // The successful requests really left the process with credentials attached.
  assert.ok(
    seen.some(
      ({ url, authorization, custom }) =>
        url.includes("CheckpointLoaderSimple") && authorization === "Bearer fixture-key" && custom === "test-value",
    ),
    "ComfyUI listing carries API-key Authorization and the custom header",
  );
  assert.ok(
    seen.some(
      ({ url, cookie, custom }) =>
        url === "/API/GetNewSession" && cookie === "swarm_token=session-key" && custom === "test-value",
    ),
    "SwarmUI session carries the session cookie and the custom header",
  );

  // A provider that accepts the connection and answers nothing must not hang the catalog: the caller's deadline
  // signal ends the wait.
  const stalled = createServer(() => {
    // Never respond; only the signal ends this request.
  });
  await new Promise<void>((resolve) => stalled.listen(0, "127.0.0.1", resolve));
  try {
    const stalledAddress = stalled.address();
    assert.ok(stalledAddress && typeof stalledAddress === "object");
    const startedAt = Date.now();
    await assert.rejects(
      fetchComfyUiLoaderModelNames(
        `http://127.0.0.1:${stalledAddress.port}`,
        "CheckpointLoaderSimple",
        "ckpt_name",
        extraHeaders,
        policy,
        AbortSignal.timeout(150),
      ),
      /abort/i,
    );
    assert.ok(Date.now() - startedAt < 5_000, "the deadline signal ends a stalled lookup");
  } finally {
    stalled.closeAllConnections();
    await new Promise<void>((resolve) => stalled.close(() => resolve()));
  }
} finally {
  await new Promise<void>((resolve, reject) => server.close((error) => (error ? reject(error) : resolve())));
}
console.info("Local-backend model discovery sends API-key Authorization plus validated custom headers.");
