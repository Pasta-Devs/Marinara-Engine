// A line's tone reached an own speech server only when its model was called gpt-4o…, so every other server that takes
// `instructions` read each line the same way. A switch per voice service now decides; untouched, the name still does.
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { startFakeProvider } from "../fixtures/fake-provider.js";
import { runNamedCases } from "../fixtures/named-cases.js";
import { makeTempStore } from "../fixtures/temp-store.js";

const store = makeTempStore("tts-send-emotion");
process.env.TTS_LOCAL_URLS_ENABLED = "true";

const requireServer = createRequire(new URL("../../../packages/server/package.json", import.meta.url));
const Fastify = requireServer("fastify") as typeof import("fastify").default;
const { TTS_SETTINGS_KEY, ttsConfigSchema, ttsConnectionProfileFromConfig } =
  await import("../../../packages/shared/src/types/tts.js");
const { getDB } = await import("../../../packages/server/src/db/connection.js");
const { createAppSettingsStorage } =
  await import("../../../packages/server/src/services/storage/app-settings.storage.js");
const { createConnectionsStorage } =
  await import("../../../packages/server/src/services/storage/connections.storage.js");
const { ttsRoutes } = await import("../../../packages/server/src/routes/tts.routes.js");
const { withTTSVoiceRequestCacheKeys } = await import("../../../packages/client/src/lib/tts-dialogue.js");

const sent: Array<Record<string, unknown>> = [];
const provider = await startFakeProvider((_request, response, body) => {
  sent.push(JSON.parse(body));
  response.writeHead(200, { "content-type": "audio/mpeg" });
  response.end(Buffer.from([0xff, 0xfb, 0x90, 0x00]));
});
const baseUrl = `${provider.origin}/v1`;
const app = Fastify();
try {
  const db = await getDB();
  const settings = createAppSettingsStorage(db);
  const connections = createConnectionsStorage(db);
  app.decorate("db", db);
  await app.register(ttsRoutes, { prefix: "/api/tts" });

  const instructionsFor = async (extra: Record<string, unknown>, tone?: string, audioConnectionId = "") => {
    await settings.set(
      TTS_SETTINGS_KEY,
      JSON.stringify({ enabled: true, source: "openai", baseUrl, voice: "alloy", ...extra }),
    );
    const response = await app.inject({
      method: "POST",
      url: "/api/tts/speak",
      payload: { text: "Stay back.", speaker: "Raven", audioConnectionId, ...(tone ? { tone } : {}) },
    });
    assert.equal(response.statusCode, 200, response.body);
    return sent.at(-1)!.instructions;
  };
  const config = ttsConfigSchema.parse({ sendEmotion: true });

  await runNamedCases([
    {
      name: "untouched, only OpenAI's own models get the tone",
      run: async () => {
        assert.equal(
          await instructionsFor({ model: "gpt-4o-mini-tts" }, "wary"),
          "Voice the line as Raven. Use a wary tone. Do not read speaker names, brackets, markup, or stage directions aloud.",
        );
        assert.equal(await instructionsFor({ model: "breeze" }, "wary"), undefined);
      },
    },
    {
      name: "the switch decides for every model",
      run: async () => {
        assert.equal(await instructionsFor({ model: "breeze", sendEmotion: true }, "wary"), "Use a wary tone.");
        assert.equal(await instructionsFor({ model: "breeze", sendEmotion: true }, "angry"), "Use an angry tone.");
        assert.equal(await instructionsFor({ model: "breeze", sendEmotion: true }), undefined, "no tone");
        assert.equal(await instructionsFor({ model: "gpt-4o-mini-tts", sendEmotion: false }, "wary"), undefined);
      },
    },
    {
      name: "another connection without a switch of its own goes by its model name",
      run: async () => {
        const audioRow = async (name: string, model: string) =>
          (await connections.create({
            name,
            provider: "audio",
            audioSource: "openai",
            baseUrl,
            model,
            audioVoice: "a",
          }))!.id;
        const main = await audioRow("Main", "breeze");
        const narrator = await audioRow("Narrator", "breeze");
        const openAiNarrator = await audioRow("OpenAI narrator", "gpt-4o-mini-tts");
        const on = { connectionId: main, sendEmotion: true };
        assert.equal(await instructionsFor(on, "wary", main), "Use a wary tone.", "the switch is the main one's");
        assert.equal(await instructionsFor(on, "wary", narrator), undefined);
        assert.match(
          String(await instructionsFor({ ...on, sendEmotion: false }, "wary", openAiNarrator)),
          /Use a wary tone\./,
        );
        const ownSwitch = { [narrator]: { ...ttsConnectionProfileFromConfig(config), sendEmotion: true } };
        assert.equal(
          await instructionsFor({ ...on, sendEmotion: false, connectionProfiles: ownSwitch }, "wary", narrator),
          "Use a wary tone.",
          "its own switch counts",
        );
      },
    },
    {
      name: "the choice is saved with the voice service",
      run: () => assert.equal(ttsConnectionProfileFromConfig(config).sendEmotion, true),
    },
    {
      name: "changing the switch asks for new clips, and untouched older clips stay valid",
      run: () => {
        const keyFor = (sendEmotion: boolean | null | undefined) =>
          withTTSVoiceRequestCacheKeys(
            [{ text: "Stay back.", tone: "wary" }],
            { ...config, sendEmotion } as typeof config,
            "m",
          )[0]!.cacheKey;
        assert.equal(keyFor(null), keyFor(undefined));
        assert.equal(new Set([keyFor(null), keyFor(true), keyFor(false)]).size, 3);
      },
    },
  ]);
} finally {
  await app.close();
  await provider.close();
  await store.remove();
}
