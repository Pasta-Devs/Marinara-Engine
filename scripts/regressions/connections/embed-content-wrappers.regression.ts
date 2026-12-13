// Picture embeddings (content parts with image_url) reach a saved remote connection's server through every wrapper
// createLLMProvider puts around a provider (connection defaults, rate limits, admission, shared GPU turns). The
// wrappers are built with an empty base URL, so one that did not pass embedContent on would fail before any request.
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { startFakeProvider } from "../fixtures/fake-provider.js";
import { runNamedCases } from "../fixtures/named-cases.js";

const directory = mkdtempSync(join(tmpdir(), "marinara-embed-content-"));
Object.assign(process.env, { DATA_DIR: directory, MARINARA_ENV_FILE: join(directory, ".env"), LOG_LEVEL: "silent" });
const { createLLMProvider } = await import("../../../packages/server/src/services/llm/provider-registry.js");

const bodies: unknown[] = [];
const server = await startFakeProvider((_request, response, body) => {
  bodies.push(JSON.parse(body));
  response.setHeader("Content-Type", "application/json");
  response.end(JSON.stringify({ data: [{ index: 0, embedding: [1, 2, 3] }] }));
});

try {
  await runNamedCases([
    {
      name: "a saved connection's wrapped provider sends picture content parts to its server",
      run: async () => {
        const provider = createLLMProvider(
          "custom",
          `${server.origin}/v1`,
          "key",
          null,
          null,
          null,
          false,
          true,
          { temperature: 0.5 },
          "connection-embed-content",
        );
        const content = [
          { type: "text", text: "passage:" },
          { type: "image_url", image_url: { url: "data:image/jpeg;base64,/9j/4AAQ" } },
        ];
        assert.deepEqual(await provider.embedContent([content], "nemotron-embed"), [[1, 2, 3]]);
        assert.deepEqual(bodies.at(-1), { input: [{ content }], model: "nemotron-embed" });
      },
    },
  ]);
} finally {
  await server.close();
  rmSync(directory, { recursive: true, force: true });
}

console.log("embed-content-wrappers regression passed");
