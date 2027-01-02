import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { registerHooks } from "node:module";
import { mock } from "node:test";
import ts from "typescript";

// The Add flow's lists and row helpers do not render icons. Vite supplies this asset glob in the browser.
const hooks = registerHooks({
  load(url, context, nextLoad) {
    if (url.endsWith("/components/connections/ProviderIcon.tsx")) {
      return { format: "module", source: "export function ProviderIcon() { return null; }", shortCircuit: true };
    }
    return nextLoad(url, context);
  },
});
const {
  isSelfHosted,
  isSpeechModel,
  kindsOf,
  mediaBackendOf,
  OWN_SPEECH_SERVER,
  passedJobUpdate,
  SEARCH_ALIASES,
  SERVICE_GROUPS,
} = await import("../../packages/client/src/components/modals/create-connection/shared.js");
const { mediaRowFor, saveFirstVoice, voiceForEditedModel } =
  await import("../../packages/client/src/lib/media-source.js");
const { mergeConnectionModelOptions } = await import("../../packages/client/src/lib/connection-model-selection.js");
hooks.deregister();

// The Add flow stores a local voice source (PocketTTS) at the address the user typed, not the source default.
// Execute the address expression with the real self-hosted check without mounting React.
const modal = readFileSync(
  new URL(
    "../../packages/client/src/components/modals/create-connection/CreateConnectionModalContent.tsx",
    import.meta.url,
  ),
  "utf8",
);
const line = modal.split("\n").find((l) => l.includes("const mediaBaseUrl ="));
assert.ok(line, "mediaBaseUrl line missing");
const expr = modal.slice(modal.indexOf("const mediaBaseUrl ="), modal.indexOf("const rowProvider"));
const mediaAddress = new Function(
  "account",
  "media",
  "isSelfHosted",
  ts.transpile(`const chatProvider = null; const chatBaseUrl = ""; ${expr} return mediaBaseUrl;`, {
    target: ts.ScriptTarget.ES2022,
  }),
);
const pocket = { source: "pockettts", defaultBaseUrl: "http://localhost:8000" };
assert.equal(
  mediaAddress({ baseUrl: "http://voice-server:8123" }, pocket, isSelfHosted),
  "http://voice-server:8123",
  "PocketTTS must keep the typed address through the shared self-hosted path",
);
assert.equal(mediaAddress({ baseUrl: "" }, pocket, isSelfHosted), pocket.defaultBaseUrl);
assert.equal(
  mediaAddress({ baseUrl: "http://unrelated:8123" }, { ...pocket, source: "elevenlabs" }, isSelfHosted),
  pocket.defaultBaseUrl,
  "Hosted media must keep its service endpoint",
);
assert.match(
  modal.replace(/\s+/g, " "),
  /withHttpScheme\( ?baseUrl\.trim\(\) ?\)/,
  "A typed address without a scheme must get one",
);

// #10193: the Own speech server is a voice-only service the user runs. Its "openai" source only names the protocol,
// so only its own tile is self-hosted, not the voice of an OpenAI key.
const ownSpeech = mediaBackendOf(OWN_SPEECH_SERVER);
assert.ok(ownSpeech, "The Own speech server must be an Add service");
assert.deepEqual(kindsOf(OWN_SPEECH_SERVER), ["voice"], "It is listed under the Voice filter only");
assert.ok(isSelfHosted(ownSpeech), "It is tagged Self-hosted and asks for its address first");
assert.ok(!isSelfHosted({ ...ownSpeech, id: "audio:other" }), "The openai source alone is not a server you run");
assert.ok(
  SERVICE_GROUPS.find((group) => group.id === "local")?.services.includes(OWN_SPEECH_SERVER),
  "It is listed with the self-hosted services",
);
for (const term of ["speech", "tts", "openai compatible", "kokoro", "alltalk"])
  assert.ok(SEARCH_ALIASES[OWN_SPEECH_SERVER]?.includes(term), `Search finds it by "${term}"`);

// A Model added from an account's list copies the account's address only where that address is the row's own: a
// full "/chat/completions" chat address loses that ending, and the Own speech server does not make an OpenAI key's
// voice copy a chat proxy's address.
const created: Array<Record<string, unknown>> = [];
const updated: Array<Record<string, unknown>> = [];
const deleted: string[] = [];
const rowFor = (
  kind: "image" | "video" | "audio",
  account: { provider: string; baseUrl: string },
  model: string,
  knownSource?: string,
  rows: Parameters<typeof mediaRowFor>[4] = [],
) =>
  mediaRowFor(
    kind,
    { id: `account-${created.length}`, ...account },
    model,
    undefined,
    rows,
    async (data) => {
      created.push(data as Record<string, unknown>);
      return { id: `row-${created.length}` };
    },
    async (data) => void updated.push(data),
    async (id) => void deleted.push(id),
    knownSource,
  ).then(() => created.at(-1)?.baseUrl);
assert.equal(
  await rowFor("image", { provider: "custom", baseUrl: "http://127.0.0.1:1234/v1/chat/completions/" }, "flux"),
  "http://127.0.0.1:1234/v1",
  "A Custom account's image Model gets the address before /chat/completions",
);
// OpenAI's own address stops speaking on January 6, 2027, so a voice found in another server's list speaks there.
assert.equal(
  await rowFor("audio", { provider: "openai", baseUrl: "https://proxy.example/v1/chat/completions" }, "tts-1"),
  "https://proxy.example/v1",
  "An OpenAI account at another address speaks at that address",
);
assert.ok(!kindsOf("openai").includes("voice"), "OpenAI itself is no longer offered for Voice");
for (const service of ["openrouter", "mistral", "nanogpt", "xai"] as const)
  assert.ok(kindsOf(service).includes("voice"), service);
assert.equal(
  await rowFor("image", { provider: "image_generation", baseUrl: "http://gpu.lan:8188" }, "sdxl", "comfyui"),
  "http://gpu.lan:8188",
  "A server you run keeps its typed address",
);

// #12010: a media server runs without a model ID (its workflow decides). Its Video Model is then named after the
// service, and Images uses the empty Model that Connect already made instead of a second one.
const comfy = { provider: "image_generation", baseUrl: "http://gpu.lan:8188" };
for (const [source, name] of [
  ["comfyui", "ComfyUI"],
  ["swarmui", "SwarmUI"],
] as const) {
  await rowFor("video", comfy, "", source);
  assert.equal(created.at(-1)?.name, name, "the server refuses a Model without a name");
  assert.equal(created.at(-1)?.model, "");
  assert.equal(created.at(-1)?.videoGenerationSource, source);
}
const createdWithoutId = created.length;
await rowFor("image", comfy, "", "comfyui", [
  { id: "held", accountId: `account-${createdWithoutId}`, provider: "image_generation", imageService: "comfyui" },
]);
assert.equal(created.length, createdWithoutId, "the empty Images Model is used again");

// #11356: NanoGPT's voice Model speaks at NanoGPT's address, not OpenAI's, and starts on its own model's first voice.
const askedVoicesOf: string[] = [];
let voiceList = () => Response.json({ voices: ["Rachel", "Adam"], voiceOptions: [], fromProvider: true });
let voiceSettings = {};
const voicesFetch = mock.method(globalThis, "fetch", async (url: string | URL | Request) => {
  if (String(url) === "/api/tts/config") return Response.json(voiceSettings);
  askedVoicesOf.push(String(url));
  return voiceList();
});
try {
  const nanoGpt = { provider: "nanogpt", baseUrl: "https://nano-gpt.com/api/v1" };
  assert.equal(await rowFor("audio", nanoGpt, "Elevenlabs-V3"), "https://nano-gpt.com/api/v1");
  assert.equal(created.at(-1)?.audioVoice, undefined, "OpenAI's default voice is not one of this model's");
  assert.deepEqual(askedVoicesOf, [`/api/tts/voices?connectionId=row-${created.length}`]);
  assert.deepEqual(updated, [{ id: `row-${created.length}`, audioVoice: "Rachel" }]);

  // A saved Model with no voice gets one when it is picked again; one with a voice keeps the user's choice.
  const saved = (audioVoice: string | null) => ({
    id: `saved-${audioVoice}`,
    provider: "audio",
    accountId: `account-${created.length}`,
    audioSource: "openai",
    model: "Elevenlabs-V3",
    audioVoice,
  });
  const createdBefore = created.length;
  await rowFor("audio", nanoGpt, "Elevenlabs-V3", undefined, [saved(null)]);
  await rowFor("audio", nanoGpt, "Elevenlabs-V3", undefined, [saved("Adam")]);
  assert.equal(created.length, createdBefore, "a saved Model is used again");
  assert.deepEqual(updated.slice(1), [{ id: "saved-null", audioVoice: "Rachel" }]);

  // A Model that gets no voice, because the list failed or has none for it, is not used; a new one is not kept.
  assert.deepEqual(deleted, []);
  for (const failing of [
    () => Response.json({ error: "Could not load NanoGPT voices." }, { status: 502 }),
    () => Response.json({ voices: [], voiceOptions: [], fromProvider: false }),
  ]) {
    voiceList = failing;
    await assert.rejects(rowFor("audio", nanoGpt, "Kokoro-82m"));
    assert.equal(deleted.at(-1), `row-${created.length}`, "a Model without a voice is taken back");
    await assert.rejects(rowFor("audio", nanoGpt, "Elevenlabs-V3", undefined, [saved(null)]));
  }
  assert.equal(deleted.length, 2);

  // The Voice step tests a typed ID the list lacks with a voice of its own and saves it; a listed model keeps its first.
  const kept = updated.length;
  const save = async (data: { id: string; audioVoice: string }) => void updated.push(data);
  assert.equal(await saveFirstVoice("typed", save, "alloy"), "alloy");
  assert.equal(await saveFirstVoice("typed", save), null);
  voiceList = () => Response.json({ voices: ["af_bella"], voiceOptions: [], fromProvider: true });
  assert.equal(await saveFirstVoice("listed", save, "alloy"), "af_bella");
  assert.deepEqual(updated.slice(kept), [
    { id: "typed", audioVoice: "alloy" },
    { id: "listed", audioVoice: "af_bella" },
  ]);

  // Some of OpenRouter's models have no voices to choose from: they are used as they are, without one.
  voiceList = () => Response.json({ voices: [], voiceOptions: [], fromProvider: true });
  const openRouter = { provider: "openrouter", baseUrl: "https://openrouter.ai/api/v1" };
  const [updatesBefore, deletedBefore] = [updated.length, deleted.length];
  assert.equal(await rowFor("audio", openRouter, "fish-audio/s3-pro"), "https://openrouter.ai/api/v1");
  assert.equal(created.at(-1)?.audioVoice, undefined);
  assert.deepEqual([updated.length, deleted.length], [updatesBefore, deletedBefore]);
  const openRouterVoice = { ...openRouter, id: "row", audioSource: "openai", model: "a/tts", audioVoice: "voice_1" };
  assert.equal(
    await voiceForEditedModel({ saved: openRouterVoice, edited: { ...openRouterVoice, model: "fish-audio/s3-pro" } }),
    null,
    "a voice of the old model does not go to one without voices",
  );

  // The editor of a saved NanoGPT voice Model saves a voice its new model has (#11364).
  const nanoVoice = {
    id: "nano",
    audioSource: "openai",
    baseUrl: "https://nano-gpt.com/api/v1",
    model: "Elevenlabs-V3",
    audioVoice: "Rachel" as string | null,
  };
  type Edit = Partial<Omit<typeof nanoVoice, "id">>;
  const asksBefore = askedVoicesOf.length;
  const editedVoice = (edit: Edit, saved: Edit = {}) =>
    voiceForEditedModel({ saved: { ...nanoVoice, ...saved }, edited: { ...nanoVoice, ...saved, ...edit } });
  const toKokoro = { model: "Kokoro-82m" };
  voiceList = () => Response.json({ voices: ["af_alloy", "af_bella"], voiceOptions: [], fromProvider: true });
  assert.equal(await editedVoice(toKokoro), "af_alloy", "the new model's first voice");
  assert.equal(
    askedVoicesOf.at(-1),
    "/api/tts/voices?connectionId=nano&model=Kokoro-82m",
    "asked for the model not saved yet",
  );
  assert.equal(await editedVoice(toKokoro, { audioVoice: "af_bella" }), "af_bella", "a voice both models have is kept");
  assert.equal(await editedVoice(toKokoro, { audioVoice: null }), "af_alloy", "a Model without a voice gets one");
  voiceList = () => Response.json({ voices: [], voiceOptions: [], fromProvider: false });
  assert.equal(await editedVoice({ model: "typed-model" }), "alloy", "a typed model NanoGPT does not list");
  voiceList = () => Response.json({ error: "Could not load NanoGPT voices." }, { status: 502 });
  await assert.rejects(editedVoice(toKokoro), /Could not load NanoGPT voices/, "the save stops with the reason");
  assert.equal(askedVoicesOf.length, asksBefore + 5);
  // Nothing is looked up for the same model, a voice picked in the same edit, or a service whose voices fit every model.
  assert.equal(await editedVoice({}), "Rachel");
  assert.equal(await editedVoice({ ...toKokoro, audioVoice: "af_sky" }), "af_sky");
  assert.equal(await editedVoice({ audioVoice: "" }), null);
  for (const [audioSource, baseUrl] of [
    ["openai", "https://api.openai.com/v1"],
    ["openai", "https://nano-gpt.com.example/api/v1"],
    ["elevenlabs", "https://nano-gpt.com/api/v1"],
    ["xai", "https://api.x.ai/v1"],
  ]) {
    assert.equal(await editedVoice({ model: "other" }, { audioSource, baseUrl, audioVoice: "ash" }), "ash");
  }
  assert.equal(askedVoicesOf.length, asksBefore + 5);
  // A Model with no address of its own speaks at the voice settings' one, unless it has saved voices of its own there.
  voiceList = () => Response.json({ voices: ["af_alloy"], voiceOptions: [], fromProvider: true });
  const noAddress = { baseUrl: "" };
  const settingsAt = (baseUrl: string) => ({ source: "openai", connectionId: "", baseUrl, connectionProfiles: {} });
  voiceSettings = settingsAt(nanoVoice.baseUrl);
  assert.equal(await editedVoice(toKokoro, noAddress), "af_alloy", "NanoGPT from the settings' active source");
  voiceSettings = {
    ...settingsAt(""),
    connectionId: "another",
    sourceProfiles: { openai: { baseUrl: nanoVoice.baseUrl } },
  };
  assert.equal(await editedVoice(toKokoro, noAddress), "af_alloy", "NanoGPT from the settings' OpenAI profile");
  assert.equal(askedVoicesOf.length, asksBefore + 7);
  voiceSettings = { ...settingsAt(nanoVoice.baseUrl), connectionProfiles: { nano: { voice: "" } } };
  assert.equal(await editedVoice(toKokoro, noAddress), "Rachel", "its own profile means OpenAI's address");
  voiceSettings = settingsAt("http://127.0.0.1:8880/v1");
  assert.equal(await editedVoice(toKokoro, noAddress), "Rachel", "another server's voices fit every model");
  assert.equal(askedVoicesOf.length, asksBefore + 7);
} finally {
  voicesFetch.mock.restore();
}
// Another model tapped after a passed test clears the voice, so closing puts back the tested model with its voice.
const passed = { model: "Elevenlabs-V3", name: "Elevenlabs V3", audioVoice: "Rachel" };
const voiceRow = (model: string, audioVoice: string | null) => ({ id: "row", model, audioVoice });
assert.equal(passedJobUpdate(voiceRow("Elevenlabs-V3", "Rachel"), passed), null);
assert.deepEqual(passedJobUpdate(voiceRow("Kokoro-82m", ""), passed), passed);
assert.deepEqual(passedJobUpdate(voiceRow("Elevenlabs-V3", ""), passed), passed, "the tested model tapped again");
assert.equal(passedJobUpdate(voiceRow("jev", null), { model: "jev", name: "Jev", audioVoice: null }), null);
// The Voice step lists a model its provider says only makes audio, whatever its id.
const listedForVoice = mergeConnectionModelOptions(
  [
    { id: "Elevenlabs-V3", name: "Elevenlabs V3", outputModalities: ["audio"] },
    { id: "gpt-audio", name: "GPT Audio", outputModalities: ["text", "audio"] },
    { id: "deepseek-chat", name: "DeepSeek Chat" },
  ],
  [],
).filter(isSpeechModel);
assert.deepEqual(
  listedForVoice.map((row) => row.id),
  ["Elevenlabs-V3"],
);
console.log("Typed addresses are kept, and Models copy an account's address without its chat ending.");
