// #7848: the Text to Speech card's Source can be an Audio connection, so its address, key and model
// are entered once. The card stores only the connection's ID. Speech, the preview and voice discovery
// read the address, key and model from the connection on the server, and the key never reaches the
// settings or the browser. Voices and speech settings are kept per connection ID, so two connections
// on the same adapter never borrow each other's. The four regular sources keep their own settings
// untouched, and a missing or unusable connection is refused, never swapped for another one.
//
// Project imports are dynamic, after the env assignments, so nothing opens a real data folder.
import assert from "node:assert/strict";
import { promises as dns } from "node:dns";
import { createServer, type IncomingMessage } from "node:http";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { mock } from "node:test";

const dataDir = mkdtempSync(join(tmpdir(), "marinara-tts-audio-connection-"));
process.env.DATA_DIR = dataDir;
process.env.FILE_STORAGE_DIR = join(dataDir, "storage");
process.env.MARINARA_ENV_FILE = join(dataDir, ".env");
process.env.TTS_LOCAL_URLS_ENABLED = "true";

type TTSConfig = import("../../../packages/shared/src/types/tts.js").TTSConfig;
type TTSConfigResponse = import("../../../packages/shared/src/types/tts.js").TTSConfigResponse;
const requireServer = createRequire(new URL("../../../packages/server/package.json", import.meta.url));
const Fastify = requireServer("fastify") as typeof import("fastify").default;
const { TTS_API_KEY_MASK, TTS_SETTINGS_KEY } = await import("../../../packages/shared/src/types/tts.js");
const { createConnectionSchema } = await import("../../../packages/shared/src/schemas/connection.schema.js");
const { createFileNativeDB } = await import("../../../packages/server/src/db/file-backed-store.js");
const { apiConnections } = await import("../../../packages/server/src/db/schema/index.js");
const { eq } = await import("../../../packages/server/src/db/file-query.js");
const { createAppSettingsStorage } =
  await import("../../../packages/server/src/services/storage/app-settings.storage.js");
const { createConnectionsStorage } =
  await import("../../../packages/server/src/services/storage/connections.storage.js");
const { decryptApiKey } = await import("../../../packages/server/src/utils/crypto.js");
const { errorHandler } = await import("../../../packages/server/src/middleware/error-handler.js");
const { ttsRoutes } = await import("../../../packages/server/src/routes/tts.routes.js");
const { openAiVoiceUrl } = await import("../../../packages/server/src/utils/openai-voice-url.js");
const { discoverConnectionModels } =
  await import("../../../packages/server/src/services/connections/model-discovery.js");
const { connectionAccountsRoutes } = await import("../../../packages/server/src/routes/connection-accounts.routes.js");
const { connectionsRoutes } = await import("../../../packages/server/src/routes/connections.routes.js");

// A voice server with three addresses: the card's own source, and two OpenAI-compatible services.
type ProviderRequest = { path: string; search: string; authorization: string; body: Record<string, unknown> | null };
const providerRequests: ProviderRequest[] = [];
const VOICE_LISTS: Record<string, string[]> = {
  "/legacy/v1/audio/voices": ["legacy-voice"],
  "/a/v1/audio/voices": ["alpha-1", "alpha-2"],
  "/b/v1/audio/voices": ["beta-1"],
  "/c/v1/audio/voices": ["gamma-1"],
  "/eleven/v2/voices": [],
};
const readBody = async (request: IncomingMessage) => {
  let text = "";
  for await (const chunk of request) text += chunk;
  return text ? (JSON.parse(text) as Record<string, unknown>) : null;
};
const provider = createServer(async (request, response) => {
  const { pathname: path, search } = new URL(request.url ?? "/", "http://localhost");
  providerRequests.push({
    path,
    search,
    authorization: request.headers.authorization ?? "",
    body: await readBody(request),
  });
  const voices = VOICE_LISTS[path];
  if (voices) {
    response.writeHead(200, { "content-type": "application/json" });
    response.end(JSON.stringify({ voices: voices.map((id) => ({ voice_id: id, name: id })) }));
    return;
  }
  if (path.endsWith("/audio/speech")) {
    response.writeHead(200, { "content-type": "audio/mpeg" });
    response.end(Buffer.from([0xff, 0xfb, 0x90, 0x00]));
    return;
  }
  response.writeHead(404, { "content-type": "application/json" });
  // ElevenLabs' answer for a voice it does not have: https://elevenlabs.io/docs/eleven-api/resources/errors
  const code = path.endsWith("/text-to-speech/gone-voice") ? "voice_not_found" : "model_not_found";
  response.end(path.startsWith("/eleven/") ? JSON.stringify({ detail: { code, message: "Not found." } }) : "{}");
});

const db = await createFileNativeDB();
const settings = createAppSettingsStorage(db);
const connections = createConnectionsStorage(db);
const app = Fastify();
app.decorate("db", db);
app.setErrorHandler(errorHandler);
await app.register(ttsRoutes, { prefix: "/api/tts" });
await app.register(connectionAccountsRoutes, { prefix: "/accounts" });
await app.register(connectionsRoutes, { prefix: "/api/connections" });

const stored = async () => JSON.parse((await settings.get(TTS_SETTINGS_KEY)) ?? "null") as TTSConfig;
const readConfig = async () => (await app.inject({ method: "GET", url: "/api/tts/config" })).json<TTSConfig>();
const putConfig = async (config: unknown) => {
  const response = await app.inject({ method: "PUT", url: "/api/tts/config", payload: config as object });
  assert.equal(response.statusCode, 204, response.body);
};
const speak = async (audioConnectionId?: string) => {
  const before = providerRequests.length;
  const response = await app.inject({
    method: "POST",
    url: "/api/tts/speak",
    payload: { text: "Hello there.", ...(audioConnectionId !== undefined ? { audioConnectionId } : {}) },
  });
  return { response, sent: providerRequests.slice(before) };
};
const getRoute = (url: string) => app.inject({ method: "GET", url });

try {
  await new Promise<void>((resolve) => provider.listen(0, "127.0.0.1", resolve));
  const address = provider.address();
  assert.ok(address && typeof address !== "string");
  const origin = `http://127.0.0.1:${address.port}`;

  const createAudioConnection = async (input: Record<string, unknown>) =>
    connections.create(createConnectionSchema.parse({ provider: "audio", audioSource: "openai", ...input }));
  // Connection A is also the default audio connection, so a refused choice could not quietly fall back to it.
  const connectionA = await createAudioConnection({
    name: "Studio A",
    baseUrl: `${origin}/a/v1`,
    apiKey: "key-a",
    model: "model-a",
    defaultForAgents: true,
  });
  // Connection B uses the same adapter and leaves its model blank.
  const connectionB = await createAudioConnection({ name: "Studio B", baseUrl: `${origin}/b/v1`, apiKey: "key-b" });
  const encryptedKeys = await Promise.all(
    [connectionA.id, connectionB.id].map(async (id) => (await connections.getById(id))!.apiKeyEncrypted),
  );
  const assertNoKeys = (text: string, where: string) => {
    for (const secret of ["key-a", "key-b", "legacy-secret", "eleven-secret", ...encryptedKeys]) {
      assert.ok(!text.includes(secret), `${where} must not carry a key (${secret.slice(0, 6)}…)`);
    }
  };

  // The card's own source settings, saved before any connection is chosen.
  await putConfig({
    enabled: true,
    source: "openai",
    baseUrl: `${origin}/legacy/v1`,
    apiKey: "legacy-secret",
    model: "legacy-model",
    voice: "legacy-voice",
    speed: 1.25,
    sourceProfiles: { elevenlabs: { apiKey: "eleven-secret", voice: "rachel" } },
  });
  const legacyStored = await stored();
  assert.equal(legacyStored.connectionId, "", "no connection is chosen until the card picks one");
  assert.deepEqual(legacyStored.connectionProfiles, {});
  const legacyIdentity = (config: TTSConfig) => ({
    source: config.source,
    baseUrl: config.baseUrl,
    model: config.model,
    apiKey: decryptApiKey(config.apiKey),
    openai: { ...config.sourceProfiles.openai, apiKey: decryptApiKey(config.sourceProfiles.openai!.apiKey) },
    elevenlabs: {
      ...config.sourceProfiles.elevenlabs,
      apiKey: decryptApiKey(config.sourceProfiles.elevenlabs!.apiKey),
    },
  });
  const legacyBefore = legacyIdentity(legacyStored);
  assert.equal(legacyBefore.apiKey, "legacy-secret");

  // ── The card picks connection A. It sends what it read plus the connection ID and its own voices. ──
  const legacyView = await readConfig();
  await putConfig({
    ...legacyView,
    connectionId: connectionA.id,
    voice: "alpha-1",
    narratorVoice: "alpha-1",
    speed: 1.5,
    // What the card shows while A is chosen: A's address and model. The server must not store them.
    baseUrl: `${origin}/a/v1`,
    model: "model-a",
  });
  const chosenA = await stored();
  assert.equal(chosenA.connectionId, connectionA.id, "the choice is stored as the connection's ID");
  assert.deepEqual(legacyIdentity(chosenA), legacyBefore, "the card's own source settings stay exactly as saved");
  assert.equal(chosenA.connectionProfiles[connectionA.id]?.voice, "alpha-1");
  assert.equal(chosenA.connectionProfiles[connectionA.id]?.speed, 1.5);
  for (const field of ["apiKey", "baseUrl", "model"]) {
    assert.ok(!(field in chosenA.connectionProfiles[connectionA.id]!), `a connection profile never holds ${field}`);
  }
  assertNoKeys(JSON.stringify(chosenA), "the stored settings");

  // Readers see the adapter, address and model A speaks with, never a key.
  const viewA = await readConfig();
  assert.equal(viewA.connectionId, connectionA.id);
  assert.equal(viewA.source, "openai");
  assert.equal(viewA.baseUrl, `${origin}/a/v1`);
  assert.equal(viewA.model, "model-a");
  assert.equal(viewA.voice, "alpha-1");
  assert.equal(viewA.apiKey, TTS_API_KEY_MASK);
  assertNoKeys(JSON.stringify(viewA), "GET /api/tts/config");
  // Saving what was read keeps the stored settings as they are.
  await putConfig(viewA);
  assert.deepEqual(await stored(), chosenA, "a save of the read settings changes nothing");

  // ── Speech, the card's preview and voice discovery use A's address, key and model. ──
  for (const audioConnectionId of [undefined, ""]) {
    const { response, sent } = await speak(audioConnectionId);
    assert.equal(response.statusCode, 200, response.body);
    assert.equal(sent.length, 1);
    assert.equal(sent[0]!.path, "/a/v1/audio/speech");
    assert.equal(sent[0]!.authorization, "Bearer key-a", "the key comes from the connection");
    assert.equal(sent[0]!.body?.model, "model-a");
    assert.equal(sent[0]!.body?.voice, "alpha-1");
    assert.equal(sent[0]!.body?.speed, 1.5);
  }
  const voicesA = await getRoute("/api/tts/voices");
  assert.equal(voicesA.statusCode, 200, voicesA.body);
  assert.deepEqual(voicesA.json().voices, ["alpha-1", "alpha-2"]);
  assert.equal(voicesA.json().fromProvider, true);
  assert.equal(providerRequests.at(-1)!.authorization, "Bearer key-a");
  assertNoKeys(voicesA.body, "GET /api/tts/voices");

  // A new key on the connection is used at once: nothing was copied.
  // The key lives on the Connection (account): rotating it there reaches every linked row.
  const rotated = await app.inject({
    method: "PATCH",
    url: `/accounts/${(await connections.getById(connectionA.id))!.accountId}`,
    payload: { apiKey: "key-a-rotated" },
  });
  assert.equal(rotated.statusCode, 200, rotated.body);
  assert.equal((await speak()).sent[0]!.authorization, "Bearer key-a-rotated");

  // The master switch still holds while a connection is chosen.
  await putConfig({ ...(await readConfig()), enabled: false });
  const switchedOff = await speak();
  assert.equal(switchedOff.response.statusCode, 400);
  assert.equal(switchedOff.sent.length, 0);
  // A game's explicit audio connection is still a direct request, as before.
  assert.equal((await speak(connectionA.id)).response.statusCode, 200);
  await putConfig({ ...(await readConfig()), enabled: true });

  // ── The card switches to connection B, the same adapter. A's voices go to A's profile. ──
  const viewBeforeB = await readConfig();
  await putConfig({
    ...viewBeforeB,
    connectionId: connectionB.id,
    voice: "beta-1",
    narratorVoice: "beta-1",
    speed: 1,
    connectionProfiles: {
      ...viewBeforeB.connectionProfiles,
      [connectionA.id]: viewBeforeB.connectionProfiles[connectionA.id],
    },
  });
  const chosenB = await stored();
  assert.equal(chosenB.connectionId, connectionB.id);
  assert.equal(chosenB.connectionProfiles[connectionA.id]?.voice, "alpha-1", "A keeps its own voice");
  assert.equal(chosenB.connectionProfiles[connectionB.id]?.voice, "beta-1");
  assert.deepEqual(legacyIdentity(chosenB), legacyBefore);
  const viaB = await speak();
  assert.equal(viaB.response.statusCode, 200, viaB.response.body);
  assert.equal(viaB.sent[0]!.path, "/b/v1/audio/speech");
  assert.equal(viaB.sent[0]!.authorization, "Bearer key-b");
  assert.equal(viaB.sent[0]!.body?.voice, "beta-1");
  assert.equal(viaB.sent[0]!.body?.speed, 1);
  assert.equal(viaB.sent[0]!.body?.model, "tts-1", "a blank model is the adapter's default, not A's or the card's");
  const voicesB = await getRoute("/api/tts/voices");
  assert.deepEqual(voicesB.json().voices, ["beta-1"], "B's own voice list");
  assert.equal(providerRequests.at(-1)!.authorization, "Bearer key-b");
  // A game routed to A still speaks with A's voices, not B's or the card's.
  const gameViaA = await speak(connectionA.id);
  assert.equal(gameViaA.sent[0]!.path, "/a/v1/audio/speech");
  assert.equal(gameViaA.sent[0]!.body?.voice, "alpha-1");
  assert.equal(gameViaA.sent[0]!.body?.speed, 1.5);

  // ── #9970: narration goes to the narrator's own source with its own voice; dialogue keeps B. ──
  const speakLine = async (payload: Record<string, unknown>) => {
    const before = providerRequests.length;
    const response = await app.inject({
      method: "POST",
      url: payload.campaignNarratorSource ? "/api/tts/campaign/speak" : "/api/tts/speak",
      payload: { text: "Rain.", ...payload },
    });
    assert.equal(response.statusCode, 200, response.body);
    return providerRequests.slice(before)[0]!;
  };
  const setNarrator = async (narrator: Partial<TTSConfig>) => {
    await putConfig({ ...(await readConfig()), ...narrator });
    return (await app.inject({ method: "GET", url: "/api/tts/config" })).json<TTSConfigResponse>()
      .narratorSourceIdentity;
  };
  // Readers learn the narrator source's adapter, address, model and own voice, so its clips are keyed by them.
  assert.deepEqual(
    await setNarrator({ narratorVoiceEnabled: true, narratorSource: connectionA.id, narratorSourceVoice: "alpha-2" }),
    { source: "openai", baseUrl: `${origin}/a/v1`, model: "model-a", voice: "alpha-1" },
  );
  const { connectionProfiles } = await readConfig();
  const ownTone = { ...connectionProfiles[connectionA.id]!, sendEmotion: true };
  assert.equal(
    (await setNarrator({ connectionProfiles: { ...connectionProfiles, [connectionA.id]: ownTone } }))?.sendEmotion,
    true,
    "and by its own Send emotion choice",
  );
  await setNarrator({ connectionProfiles });
  const narration = await speakLine({ narrator: true, voice: "beta-1" });
  assert.equal(narration.path, "/a/v1/audio/speech");
  assert.equal(narration.authorization, "Bearer key-a-rotated");
  assert.equal(narration.body?.voice, "alpha-2", "the narrator's own voice on its own source");
  assert.equal((await speakLine({ voice: "beta-1" })).path, "/b/v1/audio/speech", "dialogue keeps the main source");
  // A campaign can change the voice on the active narrator. A queued line cannot switch the source back.
  const campaign = { narrator: true, campaignNarratorSource: connectionA.id, voice: "campaign-voice" };
  const narrated = await speakLine(campaign);
  assert.equal(narrated.path, "/a/v1/audio/speech");
  assert.equal(narrated.body?.voice, campaign.voice);
  const refused = async (payload: Record<string, unknown>, status = 409) => {
    const before = providerRequests.length;
    const response = await app.inject({
      method: "POST",
      url: "/api/tts/campaign/speak",
      payload: { text: "Rain.", ...payload },
    });
    assert.equal(response.statusCode, status);
    assert.equal(providerRequests.length, before, "a stale campaign request never reaches a voice service");
  };
  await refused({ narrator: true, voice: campaign.voice }, 400);
  await db
    .update(apiConnections)
    .set({ profileImportReviewRequired: "true" })
    .where(eq(apiConnections.id, connectionA.id));
  assert.equal(await setNarrator({}), null);
  await refused(campaign);
  await db
    .update(apiConnections)
    .set({ profileImportReviewRequired: "false" })
    .where(eq(apiConnections.id, connectionA.id));
  await setNarrator({ narratorSource: connectionB.id });
  await refused(campaign);
  await refused({ ...campaign, audioConnectionId: connectionA.id });
  await setNarrator({ narratorSource: "deleted-connection" });
  await refused(campaign);
  await setNarrator({ narratorSource: connectionA.id, enabled: false });
  await refused(campaign, 400);
  await setNarrator({ enabled: true });
  // A voice service on this device: the card's own OpenAI-compatible settings, with their own key and voice.
  assert.deepEqual(await setNarrator({ narratorSource: "tts-source:openai", narratorSourceVoice: "" }), {
    source: "openai",
    baseUrl: `${origin}/legacy/v1`,
    model: "legacy-model",
    voice: "legacy-voice",
  });
  assertNoKeys(JSON.stringify(await readConfig()), "GET /api/tts/config with a narrator source on this device");
  const onDevice = await speakLine({ narrator: true, voice: "beta-1" });
  assert.equal(onDevice.path, "/legacy/v1/audio/speech");
  assert.equal(onDevice.authorization, "Bearer legacy-secret", "the source's own stored key");
  assert.equal(onDevice.body?.voice, "legacy-voice", "an empty narrator voice uses the source's own voice");
  // ElevenLabs with no voice anywhere cannot read narration, so it reads with the main source as a gone source does.
  const eleven = await createAudioConnection({
    name: "Eleven",
    audioSource: "elevenlabs",
    baseUrl: `${origin}/eleven`,
    apiKey: "eleven-row-key",
  });
  const mainProfile = (await readConfig()).connectionProfiles[connectionB.id]!;
  await setNarrator({ connectionProfiles: { [eleven.id]: { ...mainProfile, voice: "" } } });
  // A source that is gone, the built-in model with nothing downloaded, a service with no key or address, ElevenLabs
  // with no voice, or the narrator voice switched off: narration reads with the main source and the voice it was
  // sent with, and readers are told there is no narrator source.
  for (const narrator of [
    { narratorSource: "deleted-connection" },
    { narratorSource: "tts-source:builtin" },
    { narratorSource: "tts-source:xai" },
    { narratorSource: eleven.id },
    { narratorSource: connectionA.id, narratorVoiceEnabled: false },
  ]) {
    assert.equal(await setNarrator(narrator), null, JSON.stringify(narrator));
    const fallback = await speakLine({ narrator: true, voice: "beta-1" });
    assert.equal(fallback.path, "/b/v1/audio/speech", JSON.stringify(narrator));
    assert.equal(fallback.body?.voice, "beta-1");
  }
  assert.equal(
    (await setNarrator({ narratorVoiceEnabled: true, narratorSource: eleven.id, narratorSourceVoice: "rachel" }))
      ?.source,
    "elevenlabs",
    "with a narrator voice ElevenLabs can read",
  );
  await connections.remove(eleven.id);
  await setNarrator({ narratorVoiceEnabled: false, narratorSource: "", narratorSourceVoice: "" });

  // ── B is deleted. The choice stays, and nothing speaks with another connection's key instead. ──
  await connections.remove(connectionB.id);
  assert.equal((await stored()).connectionId, connectionB.id, "deleting the connection keeps the choice visible");
  const missing = await speak();
  assert.equal(missing.response.statusCode, 409);
  assert.match(missing.response.json().error, /audio connection chosen for text to speech is missing or unavailable/iu);
  assert.equal(missing.sent.length, 0, "no request goes to the default connection or the card's own source");
  assert.equal((await speak("")).response.statusCode, 409, "the card's preview is refused too");
  assert.equal((await speak("no-such-connection")).response.statusCode, 409);
  for (const url of ["/api/tts/voices", "/api/tts/models"]) {
    assert.equal((await getRoute(url)).statusCode, 409, `${url} is refused`);
  }
  const gameAudio = await app.inject({
    method: "POST",
    url: "/api/tts/game-audio",
    payload: { kind: "sfx", prompt: "a door creaks" },
  });
  assert.equal(gameAudio.statusCode, 409);
  const missingView = await readConfig();
  assert.equal(missingView.connectionId, connectionB.id);
  assertNoKeys(JSON.stringify(missingView), "GET /api/tts/config with a missing connection");
  // A game's own audio connection still works.
  assert.equal((await speak(connectionA.id)).sent[0]!.path, "/a/v1/audio/speech");

  // A connection held for review after an import is refused the same way. Picking A again loads A's
  // voices, as the card does.
  const viewBeforeA = await readConfig();
  await putConfig({ ...viewBeforeA, ...viewBeforeA.connectionProfiles[connectionA.id], connectionId: connectionA.id });
  assert.equal((await stored()).voice, "alpha-1", "A's own voices come back");
  await db
    .update(apiConnections)
    .set({ profileImportReviewRequired: "true" })
    .where(eq(apiConnections.id, connectionA.id));
  const underReview = await speak();
  assert.equal(underReview.response.statusCode, 409);
  assert.equal(underReview.sent.length, 0);
  await db
    .update(apiConnections)
    .set({ profileImportReviewRequired: "false" })
    .where(eq(apiConnections.id, connectionA.id));

  // ── Back to the card's own source: its settings come back as they were. ──
  const viewBeforeLegacy = await readConfig();
  await putConfig({
    ...viewBeforeLegacy,
    ...viewBeforeLegacy.sourceProfiles.openai,
    source: "openai",
    connectionId: "",
  });
  const backToLegacy = await stored();
  assert.equal(backToLegacy.connectionId, "");
  assert.deepEqual(legacyIdentity(backToLegacy), legacyBefore);
  assert.equal(backToLegacy.voice, "legacy-voice");
  assert.equal(backToLegacy.speed, 1.25);
  assert.equal(backToLegacy.connectionProfiles[connectionA.id]?.voice, "alpha-1", "A's profile is kept for later");
  const preview = await speak("");
  assert.equal(preview.sent[0]!.path, "/legacy/v1/audio/speech");
  assert.equal(preview.sent[0]!.authorization, "Bearer legacy-secret");
  assert.equal(preview.sent[0]!.body?.model, "legacy-model");
  assert.equal(preview.sent[0]!.body?.voice, "legacy-voice");
  const card = await speakLine({ ...campaign, campaignNarratorSource: "tts-source:openai" });
  assert.equal(card.path, "/legacy/v1/audio/speech");
  assert.equal(card.body?.voice, campaign.voice);
  await refused({ ...campaign, campaignNarratorSource: "tts-source:elevenlabs" });
  assertNoKeys((await getRoute("/api/tts/config")).body, "GET /api/tts/config for the card's own source");

  // ── #10193: the address may be the whole /audio/speech endpoint. Speech goes there as typed, the voice list asks
  // the same server, and the query string stays on both. Any other address gets /audio/speech added to its path. ──
  const fullEndpoint = await createAudioConnection({
    name: "Kokoro",
    baseUrl: `${origin}/c/v1/audio/speech/?api-version=2`,
    apiKey: "key-c",
  });
  const urlOf = (request: ProviderRequest) => `${request.path}${request.search}`;
  const viaFullEndpoint = await speak(fullEndpoint.id);
  assert.equal(viaFullEndpoint.response.statusCode, 200, viaFullEndpoint.response.body);
  assert.equal(urlOf(viaFullEndpoint.sent[0]!), "/c/v1/audio/speech?api-version=2");
  const fullEndpointVoices = await getRoute(`/api/tts/voices?connectionId=${fullEndpoint.id}`);
  assert.deepEqual(fullEndpointVoices.json().voices, ["gamma-1"], fullEndpointVoices.body);
  assert.equal(urlOf(providerRequests.at(-1)!), "/c/v1/audio/voices?api-version=2");
  const rootWithQuery = await createAudioConnection({
    name: "AllTalk",
    baseUrl: `${origin}/c/v1?api-version=3`,
    apiKey: "key-c",
  });
  assert.equal(urlOf((await speak(rootWithQuery.id)).sent[0]!), "/c/v1/audio/speech?api-version=3");
  // CodeQL js/polynomial-redos: a long run of slashes inside the address is trimmed in linear time.
  const slashRun = `http://127.0.0.1${"/".repeat(100_000)}v1`;
  const started = performance.now();
  assert.equal(openAiVoiceUrl(`${slashRun}/?k=1`, "/audio/speech"), `${slashRun}/audio/speech?k=1`);
  assert.ok(performance.now() - started < 1000, "a run of slashes is trimmed in linear time");

  // ── #12042: ElevenLabs removes and replaces its voices, so no built-in list stands in for the account's own. A voice
  // it no longer has says so wherever speech errors show; its other 404s keep their text. ──
  const elevenLabs = { audioSource: "elevenlabs", baseUrl: `${origin}/eleven`, model: "eleven_multilingual_v2" };
  const noKey = await createAudioConnection({ ...elevenLabs, name: "No key" });
  const goneVoice = await createAudioConnection({
    ...elevenLabs,
    name: "No voices",
    apiKey: "key-e",
    audioVoice: "gone-voice",
  });
  for (const { id, name } of [noKey, goneVoice]) {
    const { voices, voiceOptions, fromProvider } = (await getRoute(`/api/tts/voices?connectionId=${id}`)).json();
    assert.deepEqual([voices, voiceOptions, fromProvider], [[], [], false], name);
  }
  const { i18n } = await import("../../../packages/client/src/localization/i18n.js");
  const english = new URL("../../../packages/client/src/localization/locales/en.json", import.meta.url);
  i18n.addResourceBundle("en", "translation", JSON.parse(readFileSync(english, "utf8")));
  const { ttsService } = await import("../../../packages/client/src/lib/tts-service.js");
  const realFetch = globalThis.fetch;
  const speakMock = mock.method(globalThis, "fetch", async (input: string | URL | Request, init?: RequestInit) => {
    if (input !== "/api/tts/speak") return realFetch(input, init);
    const reply = await app.inject({ method: "POST", url: input, payload: JSON.parse(String(init?.body)) });
    return new Response(reply.body, { status: reply.statusCode });
  });
  try {
    const speech = (voice?: string) =>
      ttsService.generateAudio("Hello there.", { audioConnectionId: goneVoice.id, voice });
    await assert.rejects(speech(), /^Error: The ElevenLabs voice gone-voice is no longer available.*another voice\.$/);
    await assert.rejects(speech("kept-voice"), new Error("TTS provider returned 404: Not found."));
  } finally {
    speakMock.mock.restore();
  }

  // ── #11356: NanoGPT's /models list has no speech model. Its separate audio list adds the ones that can speak to the
  // account's list, and gives each one's voices; its music and voiceless models stay out. fetch stands in for NanoGPT.
  const nanoGptChat = await connections.create(
    createConnectionSchema.parse({
      provider: "nanogpt",
      name: "NanoGPT",
      baseUrl: "https://nano-gpt.com/api/v1",
      apiKey: "key-n",
      model: "deepseek-chat",
    }),
  );
  // Like the Voice picker: the Model joins the account and sends no key of its own.
  const createNanoGptVoice = async (model: string) =>
    createAudioConnection({
      name: model,
      baseUrl: "https://nano-gpt.com/api/v1",
      accountId: (await connections.getById(nanoGptChat.id))!.accountId,
      model,
    });
  const nanoGpt = await createNanoGptVoice("Elevenlabs-V3");
  const speechModel = (id: string, voices: string[], speaks = true) => ({
    id,
    name: `${id} name`,
    capabilities: { text_to_speech: speaks },
    supported_parameters: { voices },
  });
  let audioList = Response.json({}, { status: 500 });
  let xaiList: Array<{ id: string }> = [];
  const lookupMock = mock.method(dns, "lookup", async () => [{ address: "93.184.216.34", family: 4 }]);
  const fetchMock = mock.method(globalThis, "fetch", async (input: string | URL | Request, init?: RequestInit) => {
    const url = input instanceof Request ? input.url : String(input);
    assert.equal(new Headers(init?.headers).get("authorization"), "Bearer key-n");
    if (url.startsWith("https://nano-gpt.com/api/v1/models")) return Response.json({ data: [{ id: "deepseek-chat" }] });
    if (url === "https://nano-gpt.com/api/v1/audio-models?type=tts") return audioList.clone();
    if (url === "https://api.x.ai/v1/models") return Response.json({ data: xaiList });
    // NanoGPT has no /audio/voices.
    return Response.json({}, { status: 404 });
  });
  try {
    const listed = async () => {
      const result = await discoverConnectionModels({
        ...nanoGpt,
        provider: "nanogpt",
        apiKey: "key-n",
      } as Parameters<typeof discoverConnectionModels>[0]);
      assert.ok("models" in result, JSON.stringify(result));
      return result.models.map((model) => [model.id, (model as { outputModalities?: string[] }).outputModalities]);
    };
    assert.deepEqual(await listed(), [["deepseek-chat", undefined]], "a failing audio list keeps the chat models");
    const voicesPath = `/api/tts/voices?connectionId=${nanoGpt.id}`;
    const failedVoices = await getRoute(voicesPath);
    assert.equal(failedVoices.statusCode, 502, "OpenAI's voices never stand in for a NanoGPT model's");
    assert.match(failedVoices.json().error, /NanoGPT/);
    // The voice Model's own model list tells a rejected key from a service that is down, as other lists do.
    const ownModelsPath = `/api/connections/${nanoGpt.id}/models`;
    assert.equal((await getRoute(ownModelsPath)).statusCode, 502);
    audioList = Response.json({}, { status: 401 });
    assert.equal((await getRoute(ownModelsPath)).statusCode, 401);
    audioList = Response.json({
      data: [
        speechModel("Elevenlabs-V3", ["Rachel", "Adam"]),
        speechModel("music-1", ["Singer"], false),
        speechModel("voice-design", []),
        speechModel("tts-1", ["alloy"]),
      ],
    });
    assert.deepEqual(await listed(), [
      ["deepseek-chat", undefined],
      ["tts-1", ["audio"]],
      ["Elevenlabs-V3", ["audio"]],
    ]);
    const nanoVoices = await getRoute(voicesPath);
    assert.deepEqual(nanoVoices.json().voices, ["Rachel", "Adam"], nanoVoices.body);
    // The voice Model's own model list holds the speech models, asked for with its Connection's key.
    const ownList = await getRoute(ownModelsPath);
    assert.deepEqual(
      ownList.json().models?.map((model: { id: string }) => model.id),
      ["tts-1", "Elevenlabs-V3"],
      ownList.body,
    );
    // The editor asks for the voices of a model the Model does not hold yet, and only the Model it names may answer.
    const otherModel = await getRoute(`${voicesPath}&model=tts-1`);
    assert.deepEqual(otherModel.json().voices, ["alloy"], otherModel.body);
    assert.equal((await connections.getById(nanoGpt.id))!.model, "Elevenlabs-V3", "asking saves nothing");
    assert.equal((await getRoute("/api/tts/voices?connectionId=gone&model=tts-1")).statusCode, 409);
    const unlisted = await createNanoGptVoice("voice-design");
    const noVoices = await getRoute(`/api/tts/voices?connectionId=${unlisted.id}`);
    assert.deepEqual([noVoices.statusCode, noVoices.json().voices], [200, []], noVoices.body);

    // ── #11370: none of xAI's lists names its speech model, so the account's list adds it, once. ──
    const xaiModels = async (...ids: string[]) => {
      xaiList = ids.map((id) => ({ id }));
      const result = await discoverConnectionModels({
        ...nanoGpt,
        provider: "xai",
        baseUrl: "https://api.x.ai/v1",
        apiKey: "key-n",
      } as Parameters<typeof discoverConnectionModels>[0]);
      assert.ok("models" in result, JSON.stringify(result));
      return result.models.map((model) => [model.id, (model as { outputModalities?: string[] }).outputModalities]);
    };
    assert.deepEqual(await xaiModels("grok-4.7"), [
      ["grok-4.7", undefined],
      ["grok-tts", ["audio"]],
    ]);
    assert.equal((await xaiModels("grok-4.7", "grok-tts")).length, 2, "a list that names it is left as it is");
  } finally {
    fetchMock.mock.restore();
    lookupMock.mock.restore();
  }

  // ── Voices of OpenRouter and Mistral, and the end of OpenAI's own. fetch stands in for the three services. ──
  const speechEntry = (
    id: string,
    parameters: { voices?: string[]; formats: string[]; speed?: [number, number] },
    maxCharacters?: number,
  ) => ({
    id,
    name: `${id} name`,
    input_modalities: [{ type: "text", ...(maxCharacters ? { max_characters: maxCharacters } : {}) }],
    output_modalities: [
      {
        type: "speech",
        supported_parameters: {
          voice: parameters.voices ? { type: "enum", values: parameters.voices } : { type: "unknown" },
          response_format: { type: "enum", values: parameters.formats },
          ...(parameters.speed ? { speed: { type: "range", min: parameters.speed[0], max: parameters.speed[1] } } : {}),
        },
      },
    ],
  });
  const openRouterSpeech = {
    data: [
      speechEntry("mistralai/voxtral-mini-tts-3-1", { voices: ["voice_1", "voice_2"], formats: ["mp3", "pcm"] }),
      speechEntry("fish-audio/s3-pro", { formats: ["mp3", "pcm"], speed: [0.5, 2] }),
      speechEntry("google/gemini-tts", { voices: ["Zephyr"], formats: ["pcm", "wav"] }),
      speechEntry("inworld/inworld-tts-2", { voices: ["Aanya"], formats: ["mp3", "wav"], speed: [0.5, 1.5] }, 4000),
      speechEntry("elevenlabs/eleven-v4-turbo", { voices: ["george"], formats: ["mp3"] }, 100_000),
      speechEntry("sesame/csm-1b", { voices: ["a"], formats: ["mp3"] }, 200),
    ],
  };
  const mp3 = Buffer.from([0xff, 0xfb, 0x90, 0x00]);
  const wav = Buffer.concat([Buffer.from("RIFF"), Buffer.alloc(4), Buffer.from("WAVE")]);
  let openAiAnswer = () => new Response(mp3, { headers: { "content-type": "audio/mpeg" } });
  let listReads = 0;
  const serviceRequests: Array<{ url: string; body: Record<string, unknown> }> = [];
  const serviceLookup = mock.method(dns, "lookup", async () => [{ address: "93.184.216.34", family: 4 }]);
  const serviceFetch = mock.method(globalThis, "fetch", async (input: string | URL | Request, init?: RequestInit) => {
    const url = input instanceof Request ? input.url : String(input);
    if (url === "https://openrouter.ai/api/v1/audio/speech/models") {
      listReads++;
      return Response.json(openRouterSpeech);
    }
    if (url.startsWith("https://openrouter.ai/api/v1/models"))
      return Response.json({ data: [{ id: "deepseek/chat" }] });
    if (url === "https://api.openai.com/v1/models")
      return Response.json({ data: ["gpt-6", "tts-1", "tts-1-hd-1106", "gpt-4o-mini-tts"].map((id) => ({ id })) });
    if (url === "https://api.mistral.ai/v1/models")
      return Response.json({
        data: [
          { id: "mistral-large-latest", capabilities: { completion_chat: true } },
          { id: "voxtral-mini-tts-3-1", capabilities: { audio_speech: true } },
        ],
      });
    if (url.startsWith("https://api.mistral.ai/v2/audio/voices")) {
      const secondPage = new URL(url).searchParams.get("page_token") === "next";
      return Response.json(
        secondPage
          ? { data: [{ id: "uuid-2", slug: null, name: "My clone", type: "custom" }], next_page_token: null }
          : {
              data: [{ id: "uuid-1", slug: "gb_jane_neutral", name: "Jane", type: "preset", gender: "female" }],
              next_page_token: "next",
            },
      );
    }
    if (!url.endsWith("/audio/speech")) return Response.json({}, { status: 404 });
    const body = JSON.parse(await new Response(init?.body as BodyInit).text()) as Record<string, unknown>;
    serviceRequests.push({ url, body });
    if (url.startsWith("https://api.openai.com/")) return openAiAnswer();
    if (url.startsWith("https://api.mistral.ai/")) return Response.json({ audio_data: mp3.toString("base64") });
    return body.response_format === "wav"
      ? new Response(wav, { headers: { "content-type": "audio/wav" } })
      : new Response(mp3, { headers: { "content-type": "audio/mpeg" } });
  });
  const clock = mock.method(Date, "now");
  try {
    // The settings hold OpenAI's voice and a speed; neither fits a model that does not list them.
    await putConfig({ ...(await readConfig()), voice: "alloy", speed: 1.8, source: "openai", connectionId: "" });
    const openRouterModels = async (row: Record<string, unknown>) => {
      const result = await discoverConnectionModels(row as Parameters<typeof discoverConnectionModels>[0]);
      assert.ok("models" in result, JSON.stringify(result));
      return result.models.map((model) => [model.id, (model as { outputModalities?: string[] }).outputModalities]);
    };
    const openRouter = { baseUrl: "https://openrouter.ai/api/v1", apiKey: "key-o" };
    const voiceRow = (model: string, extra: Record<string, unknown> = {}) =>
      createAudioConnection({ name: model, ...openRouter, model, ...extra });
    const voxtral = await voiceRow("mistralai/voxtral-mini-tts-3-1");
    assert.deepEqual(await openRouterModels({ ...voxtral, provider: "openrouter", apiKey: "key-o" }), [
      ["deepseek/chat", undefined],
      ["mistralai/voxtral-mini-tts-3-1", ["audio"]],
      ["fish-audio/s3-pro", ["audio"]],
      ["google/gemini-tts", ["audio"]],
      ["inworld/inworld-tts-2", ["audio"]],
      ["elevenlabs/eleven-v4-turbo", ["audio"]],
      // csm-1b takes 200 characters at once, less than one of the app's lines.
    ]);
    assert.equal((await openRouterModels({ ...voxtral, apiKey: "key-o" })).length, 5, "the voice Model's own list");
    const voicesOf = async (id: string) => {
      const { voices, fromProvider } = (await getRoute(`/api/tts/voices?connectionId=${id}`)).json();
      return [voices, fromProvider];
    };
    assert.deepEqual(await voicesOf(voxtral.id), [["voice_1", "voice_2"], true]);
    const fish = await voiceRow("fish-audio/s3-pro");
    assert.deepEqual(await voicesOf(fish.id), [[], true], "a listed model with no voices to choose from");

    const sentFor = async (id: string, payload: Record<string, unknown> = {}) => {
      const sentBefore = serviceRequests.length;
      const response = await app.inject({
        method: "POST",
        url: "/api/tts/speak",
        payload: { text: "Hello there.", audioConnectionId: id, ...payload },
      });
      assert.equal(serviceRequests.length, sentBefore + 1, "one request reached the service");
      return { response, body: serviceRequests.at(-1)!.body };
    };
    listReads = 0;
    const plain = { input: "Hello there.", response_format: "mp3" };
    assert.deepEqual(
      (await sentFor(voxtral.id)).body,
      { ...plain, model: "mistralai/voxtral-mini-tts-3-1", voice: "voice_1" },
      "its own first voice, and no speed where none is listed",
    );
    assert.deepEqual((await sentFor(fish.id)).body, { ...plain, model: "fish-audio/s3-pro", speed: 1.8 });
    assert.equal((await sentFor(fish.id, { voice: "my-clone" })).body.voice, "my-clone", "a typed voice is still sent");
    const gemini = await sentFor((await voiceRow("google/gemini-tts")).id);
    assert.deepEqual(
      [gemini.body.response_format, gemini.response.headers["content-type"]],
      ["wav", "audio/wav"],
      "WAV where MP3 is not listed",
    );
    const inworld = await voiceRow("inworld/inworld-tts-2", { audioVoice: "Aanya" });
    assert.equal((await sentFor(inworld.id)).body.speed, 1.5, "a speed past the model's range is brought into it");
    const eleven = await voiceRow("elevenlabs/eleven-v4-turbo");
    assert.equal((await sentFor(eleven.id, { tone: "sad" })).body.input, "[sad] Hello there.");
    assert.ok(!("speed" in (await sentFor(eleven.id)).body));
    assert.equal(listReads, 1, "one list serves every line");

    // Mistral names the voice voice_id, has no speed, and answers with the audio inside JSON.
    const mistral = { baseUrl: "https://api.mistral.ai/v1", apiKey: "key-m", model: "voxtral-mini-tts-3-1" };
    const jane = await createAudioConnection({ name: "Jane", ...mistral, audioVoice: "gb_jane_neutral" });
    const spoken = await sentFor(jane.id);
    assert.deepEqual(spoken.body, { ...plain, model: "voxtral-mini-tts-3-1", voice_id: "gb_jane_neutral" });
    assert.deepEqual([spoken.response.headers["content-type"], spoken.response.rawPayload], ["audio/mpeg", mp3]);
    const mistralVoices = (await getRoute(`/api/tts/voices?connectionId=${jane.id}`)).json();
    assert.deepEqual(mistralVoices.voices, ["gb_jane_neutral", "uuid-2"], "presets by slug, own voices by ID");
    assert.deepEqual(mistralVoices.voiceOptions[0].labels, { gender: "female" });
    assert.deepEqual(await openRouterModels({ ...jane, provider: "mistral", apiKey: "key-m" }), [
      ["mistral-large-latest", undefined],
      ["voxtral-mini-tts-3-1", ["speech"]],
    ]);
    assert.deepEqual(await openRouterModels({ ...jane, apiKey: "key-m" }), [["voxtral-mini-tts-3-1", ["speech"]]]);

    // OpenAI's own voice models are no longer offered. A saved one is still asked for, and from the day OpenAI switches
    // it off a failure says so. A server of one's own keeps the name and its own errors.
    const openAi = { baseUrl: "https://api.openai.com/v1", apiKey: "key-a", audioVoice: "alloy" };
    const tts1 = await createAudioConnection({ name: "OpenAI voice", ...openAi, model: "tts-1" });
    assert.deepEqual(await openRouterModels({ ...tts1, provider: "openai", apiKey: "key-a" }), [["gpt-6", undefined]]);
    assert.equal((await sentFor(tts1.id)).response.statusCode, 200);
    assert.deepEqual(serviceRequests.at(-1)!.body, { ...plain, model: "tts-1", voice: "alloy", speed: 1.8 });
    openAiAnswer = () => Response.json({ error: { message: "No such model." } }, { status: 404 });
    const failure = async () => (await sentFor(tts1.id)).response.json();
    clock.mock.mockImplementation(() => Date.UTC(2027, 0, 5));
    assert.deepEqual(await failure(), { error: "TTS provider returned 404", detail: "No such model." });
    clock.mock.mockImplementation(() => Date.UTC(2027, 0, 7));
    assert.equal((await failure()).code, "tts_openai_model_ended");
    const serviceStub = globalThis.fetch;
    const clientFetch = mock.method(globalThis, "fetch", async (input: string | URL | Request, init?: RequestInit) => {
      if (input !== "/api/tts/speak") return serviceStub(input, init);
      const reply = await app.inject({ method: "POST", url: input, payload: JSON.parse(String(init?.body)) });
      return new Response(reply.body, { status: reply.statusCode });
    });
    try {
      await assert.rejects(
        ttsService.generateAudio("Hello there.", { audioConnectionId: tts1.id }),
        /^Error: OpenAI switches this voice model off on January 6, 2027, so you need another voice service\.$/,
      );
    } finally {
      clientFetch.mock.restore();
    }
  } finally {
    clock.mock.restore();
    serviceFetch.mock.restore();
    serviceLookup.mock.restore();
  }
} finally {
  await app.close();
  provider.closeAllConnections();
  await new Promise<void>((resolve) => provider.close(() => resolve()));
  await db._fileStore.close();
  rmSync(dataDir, { recursive: true, force: true });
}

console.info("TTS audio connection source regression passed.");
