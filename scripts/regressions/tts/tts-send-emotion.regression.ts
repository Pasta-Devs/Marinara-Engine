// A line's tone reached an own speech server only when its model was called gpt-4o…, so every other server that takes
// `instructions` read each line the same way. A switch per voice service now decides; untouched, the name still does.
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { mkdtempSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";

const dataDir = mkdtempSync(join(tmpdir(), "marinara-tts-send-emotion-"));
process.env.DATA_DIR = dataDir;
process.env.FILE_STORAGE_DIR = join(dataDir, "storage");
process.env.TTS_LOCAL_URLS_ENABLED = "true";

const requireServer = createRequire(new URL("../../../packages/server/package.json", import.meta.url));
const Fastify = requireServer("fastify") as typeof import("fastify").default;
const { TTS_SETTINGS_KEY, ttsConfigSchema, ttsConnectionProfileFromConfig } =
  await import("../../../packages/shared/src/types/tts.js");
const { createFileNativeDB } = await import("../../../packages/server/src/db/file-backed-store.js");
const { createAppSettingsStorage } =
  await import("../../../packages/server/src/services/storage/app-settings.storage.js");
const { ttsRoutes } = await import("../../../packages/server/src/routes/tts.routes.js");
const { withTTSVoiceRequestCacheKeys } = await import("../../../packages/client/src/lib/tts-dialogue.js");

const sent: Array<Record<string, unknown>> = [];
const provider = createServer(async (request, response) => {
  let body = "";
  for await (const chunk of request) body += String(chunk);
  sent.push(JSON.parse(body));
  response.writeHead(200, { "content-type": "audio/mpeg" });
  response.end(Buffer.from([0xff, 0xfb, 0x90, 0x00]));
});
const db = await createFileNativeDB();
const app = Fastify();
try {
  await new Promise<void>((resolve) => provider.listen(0, "127.0.0.1", resolve));
  const address = provider.address();
  assert.ok(address && typeof address !== "string");
  const settings = createAppSettingsStorage(db);
  app.decorate("db", db);
  await app.register(ttsRoutes, { prefix: "/api/tts" });

  const instructionsFor = async (extra: Record<string, unknown>, tone?: string) => {
    await settings.set(
      TTS_SETTINGS_KEY,
      JSON.stringify({
        enabled: true,
        source: "openai",
        baseUrl: `http://127.0.0.1:${address.port}/v1`,
        voice: "alloy",
        ...extra,
      }),
    );
    const response = await app.inject({
      method: "POST",
      url: "/api/tts/speak",
      payload: { text: "Stay back.", speaker: "Raven", audioConnectionId: "", ...(tone ? { tone } : {}) },
    });
    assert.equal(response.statusCode, 200, response.body);
    return sent.at(-1)!.instructions;
  };

  const openAi =
    "Voice the line as Raven. Use a wary tone. Do not read speaker names, brackets, markup, or stage directions aloud.";
  assert.equal(await instructionsFor({ model: "gpt-4o-mini-tts" }, "wary"), openAi, "untouched, OpenAI still gets it");
  assert.equal(
    await instructionsFor({ model: "breeze" }, "wary"),
    undefined,
    "untouched, other servers get nothing new",
  );
  assert.equal(await instructionsFor({ model: "breeze", sendEmotion: true }, "wary"), "Use a wary tone.");
  assert.equal(await instructionsFor({ model: "breeze", sendEmotion: true }, "angry"), "Use an angry tone.");
  assert.equal(await instructionsFor({ model: "breeze", sendEmotion: true }), undefined, "no tone, no instruction");
  assert.equal(
    await instructionsFor({ model: "gpt-4o-mini-tts", sendEmotion: false }, "wary"),
    undefined,
    "off is off",
  );

  // The choice belongs to one voice service, and changing it asks for new clips. Untouched, older clips stay valid.
  const config = ttsConfigSchema.parse({ sendEmotion: true });
  assert.equal(ttsConnectionProfileFromConfig(config).sendEmotion, true);
  const keyFor = (sendEmotion: boolean | null | undefined) =>
    withTTSVoiceRequestCacheKeys(
      [{ text: "Stay back.", tone: "wary" }],
      { ...config, sendEmotion } as typeof config,
      "m",
    )[0]!.cacheKey;
  assert.equal(keyFor(null), keyFor(undefined));
  assert.equal(new Set([keyFor(null), keyFor(true), keyFor(false)]).size, 3);
} finally {
  await app.close();
  provider.closeAllConnections();
  await new Promise<void>((resolve) => provider.close(() => resolve()));
}
console.log("TTS send emotion regression passed.");
