// A phone's own Engine sends nothing a person wrote to an AI provider they have not allowed (#11270), through the whole
// core as the phone app gets it (scripts/build-web-core.mjs), with stand-in providers behind the app's HTTP:
// - a message, a regenerate, a character's own message, a summary, a picture, an embedding, speech, a recording and a
//   translation by each service send nothing before the permission, send after it, and nothing once it is taken back;
// - each refusal names the provider, and a character's own message waits without a warning in the log;
// - one answer covers every connection to a host, and an address at home needs none, but a public IPv6 address does;
// - a translation service is asked about from its first translation on, and an automatic translation waits unnoticed;
// - a key check and a model list read before the answer carry the key and nothing else, and none goes out after a no;
// - a redirect takes nothing the person wrote to another host, and one to a host with a no says so;
// - a video whose saved address is no URL asks about the service it really goes to;
// - the answers outlast a restart, and a damaged file of them allows nothing;
// - a computer's Engine has no such question: no route, no refusal and every connection as it was.
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { fileURLToPath } from "node:url";
import { buildWebCore, SHIPPED_FOLDER, writeShippedFiles } from "../../build-web-core.mjs";
import { MemoryBackend } from "../fixtures/device-files-backend.ts";
import { runNamedCases } from "../fixtures/named-cases.ts";
import { loadPhoneBundle } from "../fixtures/phone-bundle.ts";
import { makeTempStore } from "../fixtures/temp-store.ts";

type Any = any;
type Entry = typeof import("../../../packages/server/src/core-entry.ts");
type Core = Awaited<ReturnType<Entry["startCore"]>>;

const root = fileURLToPath(new URL("../../../", import.meta.url));
const scratch = mkdtempSync(join(tmpdir(), "phone-provider-permission-"));
process.on("exit", () => rmSync(scratch, { recursive: true, force: true }));

const { text } = await buildWebCore({ root, minify: false });
const appFiles = {
  manifest: await writeShippedFiles({ root, out: scratch }),
  read: async (path: string) => new Uint8Array(await readFile(join(scratch, SHIPPED_FOLDER, ...path.split("/")))),
};

/** What the person wrote: in the message, the picture's description, the lorebook entry and the text to speak. */
const WRITTEN = "The lighthouse key is under the third stone.";
const KEY = "stand-in-key";
const PICTURE = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=";
/** On the home network, where nothing is asked. */
const HOME = "192.168.1.50:11434";
/** Services with an address of their own; the stand-in answers in their place. */
const GOOGLE = "translate.googleapis.com";
const DEEPL = "api-free.deepl.com";
const VIDEO = { gemini_omni: "generativelanguage.googleapis.com", xai: "api.x.ai" };
const TRANSLATED = "Der Schlüssel liegt unter dem dritten Stein.";
const isStandIn = (hostname: string) =>
  hostname.endsWith(".test") || [GOOGLE, DEEPL, ...Object.values(VIDEO)].includes(hostname);
/** Answers every request with a redirect to another provider. */
const MOVED = { from: "moved.test", to: "elsewhere.test" };

type Sent = { host: string; path: string; method: string; all: string };
/** Every request the app's HTTP was asked for, but the Engine's own to GitHub. */
const sent: Sent[] = [];
const json = (body: object) => ({ type: "application/json", body: JSON.stringify(body) });

function answer({ host, path, method }: Sent, body: Any) {
  if (path.endsWith("/chat/completions")) {
    const content = "It stays where it is.";
    if (!body?.stream) return json({ choices: [{ index: 0, message: { role: "assistant", content } }] });
    const piece = (delta: object, finish_reason: string | null) =>
      `data: ${JSON.stringify({ choices: [{ index: 0, delta, finish_reason }] })}\n\n`;
    return { type: "text/event-stream", body: `${piece({ content }, null)}${piece({}, "stop")}data: [DONE]\n\n` };
  }
  if (path.endsWith("/models")) return json({ data: [{ id: "stand-in-model" }] });
  if (path.endsWith("/embeddings")) {
    const inputs = [body.input].flat();
    return json({ data: inputs.map((_: unknown, index: number) => ({ index, embedding: [1, 0, 0, index + 1] })) });
  }
  if (path.endsWith("/images/generations")) return json({ created: 1, data: [{ b64_json: PICTURE }] });
  if (path.endsWith("/audio/speech")) return { type: "audio/mpeg", body: "ID3 stand-in speech" };
  if (path.endsWith("/audio/transcriptions")) return json({ text: "" });
  if (Object.values(VIDEO).includes(host)) return json({});
  if (path === "/translate_a/single") return json([[[TRANSLATED, WRITTEN]]]);
  if (path === "/v2/translate") return json({ translations: [{ text: TRANSLATED }] });
  if (path === "/translate") return json({ data: TRANSLATED });
  throw new Error(`No stand-in answers ${method} ${host}${path}`);
}

const http = {
  async resolve(hostname: string) {
    if (isStandIn(hostname)) return [{ address: "93.184.216.34", family: 4 as const }];
    throw Object.assign(new Error(`getaddrinfo EAI_AGAIN ${hostname}`), { code: "EAI_AGAIN" });
  },
  async request(request: Any) {
    const url = new URL(request.url);
    if (!isStandIn(url.hostname) && url.host !== HOME) {
      throw Object.assign(new Error(`connect ENETUNREACH ${url.host}`), { code: "ENETUNREACH" });
    }
    const bytes = request.body ? Buffer.from(request.body).toString("utf8") : "";
    const one: Sent = {
      host: url.host,
      path: url.pathname,
      method: request.method,
      all: [request.url, ...url.searchParams.values(), JSON.stringify(request.headers), bytes].join("\n"),
    };
    sent.push(one);
    const moved = url.hostname === MOVED.from;
    const { type, body } = moved
      ? { type: "text/plain", body: "" }
      : answer(one, bytes.startsWith("{") ? JSON.parse(bytes) : null);
    return {
      status: moved ? 307 : 200,
      headers: [
        ["content-type", type],
        ...(moved ? [["location", `https://${MOVED.to}${url.pathname}`]] : []),
      ] as Array<[string, string]>,
      reachedAddress: request.connectTo ?? "93.184.216.34",
      body: new Blob([body]).stream(),
    };
  },
};

/** The warnings and errors of the core, whose logger takes the console's methods when it loads. */
const logged: string[] = [];
const keep = (...args: unknown[]) =>
  void logged.push(args.map((arg) => (typeof arg === "string" ? arg : JSON.stringify(arg))).join(" "));

async function startPhone(backend: MemoryBackend) {
  const { warn, error } = console;
  Object.assign(console, { warn: keep, error: keep });
  try {
    const entry = await loadPhoneBundle<Entry>(text);
    entry.provideHostSettings({ LOG_LEVEL: "warn" });
    entry.provideHostHttp(http);
    entry.provideShippedFiles(appFiles);
    await entry.openDeviceFiles(backend, "/packages/server/data");
    return await entry.startCore();
  } finally {
    Object.assign(console, { warn, error });
  }
}

const backend = new MemoryBackend();
let core: Core;

async function ask(method: string, path: string, body?: unknown) {
  const response = await core.handle(
    new Request(`http://localhost${path}`, {
      method,
      headers: body === undefined ? {} : { "content-type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body),
    }),
  );
  const answered = Buffer.from(await response.arrayBuffer()).toString("utf8");
  let parsed: Any;
  try {
    parsed = JSON.parse(answered);
  } catch {
    parsed = undefined;
  }
  return { status: response.status, text: answered.slice(0, 2000), json: parsed };
}
async function made(path: string, body: object) {
  const answered = await ask("POST", path, body);
  assert.equal(answered.status, 200, `${path}: ${answered.text}`);
  return answered.json.id as string;
}

const PERMISSIONS = "/api/admin/provider-permissions";
const PERMISSIONS_FILE = ".provider-permissions.json";
const say = async (host: string, allowed: boolean) => {
  const answered = await ask("PUT", PERMISSIONS, { host, allowed });
  assert.equal(answered.status, 200, answered.text);
  return answered.json;
};
/** What the account form asks while an address is typed. */
const checkAddress = () =>
  ask("POST", "/api/connections/check", { provider: "custom", baseUrl: "https://words.test/v1", apiKey: KEY });
const answersOf = async () =>
  Object.fromEntries(
    (await ask("GET", PERMISSIONS)).json.map((provider: Any) => [provider.host, [provider.allowed, provider.uses]]),
  );

const ids: Record<"model" | "sameHost" | "home" | "chat" | "reply" | "book" | "character", string> = {
  model: "",
  sameHost: "",
  home: "",
  chat: "",
  reply: "",
  book: "",
  character: "",
};

const translate = (how: object) => ask("POST", "/api/translate", { text: WRITTEN, targetLanguage: "de", ...how });
/** Has a reply translated by Google by itself, and waits until that is over. */
async function translatedByItself() {
  const said = await ask("POST", "/api/generate", { chatId: ids.chat, connectionId: ids.home, userMessage: WRITTEN });
  assert.equal(said.status, 200, said.text);
  for (;;) {
    const status = await ask("GET", `/api/generate/status/${ids.chat}`);
    if (!status.json.translating) return;
    await delay(20);
  }
}

/** What makes the phone send something, and where to. */
const sends: Array<{ name: string; host: string; run: () => ReturnType<typeof ask>; private?: false }> = [
  {
    name: "a message",
    host: "words.test",
    run: () => ask("POST", "/api/generate", { chatId: ids.chat, connectionId: ids.model, userMessage: WRITTEN }),
  },
  {
    name: "a regenerate",
    host: "words.test",
    run: () =>
      ask("POST", "/api/generate", { chatId: ids.chat, connectionId: ids.model, regenerateMessageId: ids.reply }),
  },
  {
    name: "a character's own message",
    host: "words.test",
    run: () => ask("POST", "/api/generate", { chatId: ids.chat, connectionId: ids.model, autonomous: true }),
  },
  {
    name: "a summary",
    host: "words.test",
    run: () => ask("POST", `/api/chats/${ids.chat}/generate-summary`, { connectionId: ids.model }),
  },
  {
    name: "a picture",
    host: "pictures.test",
    run: () =>
      ask("POST", `/api/gallery/${ids.chat}/generate-image`, {
        prompt: WRITTEN,
        kind: "picture",
      }),
  },
  {
    name: "an embedding",
    host: "vectors.test",
    run: () => ask("POST", `/api/lorebooks/${ids.book}/vectorize`, { connectionId: ids.home }),
  },
  { name: "speech", host: "voice.test", run: () => ask("POST", "/api/tts/speak", { text: WRITTEN }) },
  { name: "a translation by Google", host: GOOGLE, run: () => translate({ provider: "google" }) },
  {
    name: "a translation by DeepL",
    host: DEEPL,
    run: () => translate({ provider: "deepl", deeplApiKey: `${KEY}:fx` }),
  },
  {
    name: "a translation by a DeepLX server",
    host: "lingua.test",
    run: () => translate({ provider: "deeplx", deeplxUrl: "https://lingua.test" }),
  },
  {
    name: "a translation by a connection",
    host: "words.test",
    run: () => translate({ provider: "ai", connectionId: ids.model }),
  },
  // Its clip is silence, so what the person wrote cannot be in it.
  { name: "a recording", host: "ears.test", private: false, run: () => ask("POST", "/api/speech-to-text/test", {}) },
];

/** Runs every one of `sends` and says that it sent nothing, and why. */
async function nothingLeaves(when: string) {
  for (const { name, host, run } of sends) {
    sent.length = 0;
    const answered = await run();
    assert.deepEqual(sent, [], `${name} sends nothing ${when}`);
    assert.equal(answered.status, 403, `${name} ${when}: ${answered.text}`);
    assert.equal(answered.json.code, "provider_permission", answered.text);
    assert.deepEqual(answered.json.params, { host }, answered.text);
  }
}

try {
  await runNamedCases([
    {
      name: "a new phone asks about each provider once, by its host, and about none at home",
      run: async () => {
        core = await startPhone(backend);
        assert.deepEqual((await ask("GET", PERMISSIONS)).json, []);
        const model = { provider: "custom", apiKey: KEY, model: "stand-in-model" };
        ids.model = await made("/api/connections/", { ...model, name: "Words", baseUrl: "https://words.test/v1" });
        ids.sameHost = await made("/api/connections/", {
          ...model,
          name: "Same",
          baseUrl: "https://WORDS.test/other/v1",
        });
        // Writes at home and reads its lorebooks into vectors elsewhere.
        ids.home = await made("/api/connections/", {
          ...model,
          name: "Home",
          baseUrl: `http://${HOME}/v1`,
          embeddingModel: "stand-in-vectors",
          embeddingBaseUrl: "https://vectors.test/v1",
        });
        await made("/api/connections/", {
          name: "Pictures",
          provider: "image_generation",
          imageGenerationSource: "openai",
          apiKey: KEY,
          model: "gpt-image-1",
          baseUrl: "https://pictures.test/v1",
          defaultForAgents: true,
        });
        const voice = (await ask("GET", "/api/tts/config")).json;
        const saved = await ask("PUT", "/api/tts/config", {
          ...voice,
          enabled: true,
          source: "openai",
          baseUrl: "https://voice.test/v1",
          apiKey: KEY,
          model: "stand-in-voice",
          voice: "alloy",
        });
        assert.ok(saved.status < 300, saved.text);
        const listening = (await ask("GET", "/api/speech-to-text/config")).json;
        const heard = await ask("PUT", "/api/speech-to-text/config", {
          ...listening,
          enabled: true,
          baseUrl: "https://ears.test/v1",
        });
        assert.ok(heard.status < 300, heard.text);

        ids.character = await made("/api/characters/", { data: { name: "Ada", description: "Keeps the light." } });
        ids.chat = await made("/api/chats/", {
          name: "The coast",
          mode: "conversation",
          characterIds: [ids.character],
          connectionId: ids.model,
        });
        ids.reply = await made(`/api/chats/${ids.chat}/messages`, {
          role: "assistant",
          characterId: ids.character,
          content: "Who has the key?",
        });
        ids.book = await made("/api/lorebooks/", { name: "The coast", excludeFromVectorization: false });
        await made(`/api/lorebooks/${ids.book}/entries`, { name: "Key", keys: ["key"], content: WRITTEN });

        assert.deepEqual(await answersOf(), {
          "words.test": [null, ["chat"]],
          "vectors.test": [null, ["embeddings"]],
          "pictures.test": [null, ["images"]],
          "voice.test": [null, ["speech"]],
          "ears.test": [null, ["transcription"]],
        });
      },
    },
    {
      name: "before the answer, nothing the person wrote leaves the phone, and each refusal names the provider",
      run: () => nothingLeaves("before the answer"),
    },
    {
      name: "a character's own message waits for the answer, with nothing in the log and no failed connection",
      run: async () => {
        const chat = await ask("PATCH", `/api/chats/${ids.chat}/metadata`, { autonomousMessages: true });
        assert.equal(chat.status, 200, chat.text);
        logged.length = 0;
        sent.length = 0;
        for (let turn = 0; turn < 3; turn += 1) {
          const check = await ask("POST", "/api/conversation/autonomous/check", { chatId: ids.chat });
          assert.equal(check.json.shouldTrigger, false, check.text);
          assert.equal(check.json.reason, "provider_permission", check.text);
        }
        assert.deepEqual(sent, []);
        assert.deepEqual(logged, []);
      },
    },
    {
      name: "an automatic translation waits for the answer too, and brings up the question",
      run: async () => {
        // The translations held back in the case before last are what the list has them from.
        assert.deepEqual((await answersOf())[GOOGLE], [null, ["translation"]]);
        assert.deepEqual((await answersOf())["lingua.test"], [null, ["translation"]]);
        const chat = await ask("PATCH", `/api/chats/${ids.chat}/metadata`, { autoTranslate: true });
        assert.equal(chat.status, 200, chat.text);
        for (const answered of [null, false]) {
          if (answered === false) await say(GOOGLE, false);
          sent.length = 0;
          logged.length = 0;
          await translatedByItself();
          assert.ok(sent.length > 0, "the reply comes");
          assert.ok(!sent.some(({ host }) => host === GOOGLE));
          assert.deepEqual(logged, []);
        }
        await say(GOOGLE, true);
        sent.length = 0;
        await translatedByItself();
        assert.ok(sent.some(({ host }) => host === GOOGLE));
        assert.equal((await ask("PATCH", `/api/chats/${ids.chat}/metadata`, { autoTranslate: false })).status, 200);
      },
    },
    {
      name: "a key check and a model list before the answer carry the key and nothing the person wrote",
      run: async () => {
        sent.length = 0;
        const tested = await ask("POST", `/api/connections/${ids.model}/test`, {});
        assert.equal(tested.json?.success, true, tested.text);
        const models = await ask("GET", `/api/connections/${ids.model}/models?refresh=true`);
        assert.equal(models.status, 200, models.text);
        assert.equal((await checkAddress()).json?.reachable, true);
        assert.ok(sent.length > 0);
        for (const { method, path, all } of sent) {
          assert.deepEqual([method, path], ["GET", "/v1/models"], "it reads the model list");
          assert.ok(all.includes(KEY));
          for (const own of [WRITTEN, "Ada", "The coast", "Who has the key?"]) assert.ok(!all.includes(own), all);
        }
      },
    },
    {
      name: "a provider at home gets the message without an answer",
      run: async () => {
        sent.length = 0;
        const said = await ask("POST", "/api/generate", {
          chatId: ids.chat,
          connectionId: ids.home,
          userMessage: WRITTEN,
        });
        assert.equal(said.status, 200, said.text);
        assert.ok(sent.some(({ host, all }) => host === HOME && all.includes(WRITTEN)));
      },
    },
    {
      name: "after the permission each of them is sent, and to a second connection of the same host too",
      run: async () => {
        for (const host of new Set(sends.map((send) => send.host))) await say(host, true);
        for (const { name, host, run, private: written } of sends) {
          sent.length = 0;
          const answered = await run();
          assert.ok(answered.status < 300, `${name}: ${answered.text}`);
          const there = sent.filter((one) => one.host === host);
          assert.ok(there.length > 0, `${name} reaches ${host}`);
          if (written !== false)
            assert.ok(
              there.some(({ all }) => all.includes(WRITTEN)),
              `${name} arrives`,
            );
        }
        sent.length = 0;
        const same = await ask("POST", "/api/generate", {
          chatId: ids.chat,
          connectionId: ids.sameHost,
          userMessage: "And the lamp?",
        });
        assert.equal(same.status, 200, same.text);
        assert.ok(sent.some(({ path, all }) => path === "/other/v1/chat/completions" && all.includes("And the lamp?")));
        const check = await ask("POST", "/api/conversation/autonomous/check", { chatId: ids.chat });
        assert.notEqual(check.json.reason, "provider_permission", check.text);
      },
    },
    {
      name: "a redirect takes nothing the person wrote to another host",
      run: async () => {
        const id = await made("/api/connections/", {
          name: "Moved",
          provider: "custom",
          apiKey: KEY,
          model: "stand-in-model",
          baseUrl: `https://${MOVED.from}/v1`,
        });
        await say(MOVED.from, true);
        for (const refused of [false, true]) {
          if (refused) await say(MOVED.to, false);
          sent.length = 0;
          await ask("POST", "/api/generate", { chatId: ids.chat, connectionId: id, userMessage: WRITTEN });
          assert.ok(sent.some(({ host, all }) => host === MOVED.from && all.includes(WRITTEN)));
          const there = sent.filter(({ host }) => host === MOVED.to);
          assert.ok(!there.some(({ all }) => all.includes(WRITTEN) || all.includes(KEY)), JSON.stringify(there));
          if (refused) assert.deepEqual(there, [], "a provider with a no gets no request at all");
        }
        const told = await translate({ provider: "ai", connectionId: id });
        assert.deepEqual([told.status, told.json?.params], [403, { host: MOVED.to }], told.text);
        assert.ok((await ask("DELETE", `/api/connections/${id}`)).status < 300);
      },
    },
    {
      name: "the answers outlast a restart, and only a host and a yes or no is one",
      run: async () => {
        await core.close();
        core = await startPhone(backend);
        assert.deepEqual((await answersOf())["words.test"], [true, ["chat"]]);
        assert.deepEqual((await answersOf())[GOOGLE], [true, []]);
        assert.deepEqual((await answersOf())[MOVED.from], [true, []], "its connection is gone");
        for (const refused of [
          { host: "words.test" },
          { host: "words.test", allowed: "yes" },
          { host: "words.test", allowed: true, note: "more" },
          { host: "https://words.test/v1", allowed: true },
          { host: "192.168.1.50", allowed: true },
          { host: "", allowed: true },
        ]) {
          assert.equal((await ask("PUT", PERMISSIONS, refused)).status, 400, JSON.stringify(refused));
        }
        backend.refuseWrite = (path) => path.includes(PERMISSIONS_FILE);
        const full = await ask("PUT", PERMISSIONS, { host: "later.test", allowed: true });
        backend.refuseWrite = null;
        assert.equal(full.status, 500, "a phone without room says so");
      },
    },
    {
      name: "a video whose saved address is no URL asks about the service it goes to",
      run: async () => {
        const videos = [];
        for (const [source, host] of Object.entries(VIDEO)) {
          const id = await made("/api/connections/", {
            name: source,
            provider: "video_generation",
            videoGenerationSource: source,
            apiKey: KEY,
            model: "stand-in-video",
            baseUrl: `https://${host}`,
          });
          videos.push({ id, host });
        }
        // Today's form takes only a URL. An older version saved what was typed.
        await core.close();
        for (const [path, bytes] of backend.files) {
          const text = Buffer.from(bytes).toString("utf8");
          if (!/https:\/\/(?:generativelanguage\.googleapis\.com|api\.x\.ai)"/.test(text)) continue;
          backend.files.set(
            path,
            new TextEncoder().encode(text.replace(/https:\/\/((?:generativel|api\.x)[^"]*)"/g, '$1"')),
          );
        }
        core = await startPhone(backend);
        for (const { id, host } of videos) {
          assert.equal((await ask("GET", `/api/connections/${id}`)).json.baseUrl, host);
          sent.length = 0;
          const refused = await ask("POST", `/api/connections/${id}/test-video`, {});
          assert.deepEqual([refused.status, refused.json?.params], [403, { host }], refused.text);
          assert.deepEqual(sent, []);
          await say(host, true);
          await ask("POST", `/api/connections/${id}/test-video`, {});
          assert.ok(
            sent.some((one) => one.host === host),
            host,
          );
          assert.ok((await ask("DELETE", `/api/connections/${id}`)).status < 300);
        }
      },
    },
    {
      name: "answers given one on top of the other: the last one holds, and a failed save changes no other",
      run: async () => {
        const stored = () => JSON.parse(new TextDecoder().decode(backend.files.get(PERMISSIONS_FILE)!));
        const answerOf = async (host: string) => (await answersOf())[host]?.[0];
        const give = (host: string, allowed: boolean) => ask("PUT", PERMISSIONS, { host, allowed });
        /** Refuses the write number `which` of the file from now on. */
        const refuse = (which: number) => {
          let writes = 0;
          backend.refuseWrite = (path) => path.includes(PERMISSIONS_FILE) && ++writes === which;
        };
        const both = (...answers: Array<[string, boolean]>) =>
          Promise.all(answers.map(([host, allowed]) => give(host, allowed))).then((all) =>
            all.map(({ status }) => status),
          );

        refuse(2);
        assert.deepEqual(await both(["one.test", true], ["two.test", true]), [200, 500]);
        assert.deepEqual([stored()["one.test"], stored()["two.test"]], [true, undefined]);
        assert.deepEqual([await answerOf("one.test"), await answerOf("two.test")], [true, undefined]);

        refuse(1);
        assert.deepEqual(await both(["one.test", false], ["one.test", true]), [500, 200]);
        assert.deepEqual([stored()["one.test"], await answerOf("one.test")], [true, true]);

        refuse(2);
        assert.deepEqual(await both(["three.test", true], ["three.test", false]), [200, 500]);
        assert.deepEqual([stored()["three.test"], await answerOf("three.test")], [false, false]);
        backend.refuseWrite = null;
      },
    },
    {
      name: "once it is taken back, nothing is sent there any more, not even a key",
      run: async () => {
        for (const host of new Set(sends.map((send) => send.host))) await say(host, false);
        await nothingLeaves("after it is taken back");
        sent.length = 0;
        const tested = await ask("POST", `/api/connections/${ids.model}/test`, {});
        assert.equal(tested.json?.code, "provider_permission", tested.text);
        await ask("GET", `/api/connections/${ids.model}/models?refresh=true`);
        assert.deepEqual((await checkAddress()).json, { supported: false });
        assert.deepEqual(sent, []);
        const own = (await ask("GET", `/api/connections/${ids.model}`)).json;
        assert.equal(own.name, "Words", "the connection stays");
      },
    },
    {
      name: "a damaged file of the answers allows nothing, and the log says so",
      run: async () => {
        await say("words.test", true);
        await core.close();
        backend.files.set(PERMISSIONS_FILE, new TextEncoder().encode('{ "words.test": tr'));
        logged.length = 0;
        core = await startPhone(backend);
        await nothingLeaves("with a damaged file");
        assert.ok(logged.some((line) => line.includes("Ignoring invalid saved permissions for AI providers")));
      },
    },
    {
      name: "a computer's Engine asks nothing, refuses nothing and has no such route",
      run: async () => {
        makeTempStore("computer-provider-permission");
        process.env.LOG_LEVEL = "silent";
        const permission = await import("../../../packages/server/src/services/connections/provider-permission.js");
        const { chatWaitsForPermission } =
          await import("../../../packages/server/src/services/generation/connection-resolution.js");
        const { createConnectionsStorage } =
          await import("../../../packages/server/src/services/storage/connections.storage.js");
        const { getDB } = await import("../../../packages/server/src/db/connection.js");
        const { buildApp } = await import("../../../packages/server/src/app.js");
        const connections = createConnectionsStorage(await getDB());
        const row = await connections.create({
          name: "Words",
          provider: "openai",
          apiKey: KEY,
          model: "stand-in-model",
          isDefault: true,
        });
        for (const [host, local] of [
          ["[2606:4700::1111]", false],
          ["[::ffff:93.184.216.34]", false],
          ["[::1]", true],
          ["[fd12:3456::1]", true],
          ["[::ffff:192.168.1.50]", true],
          ["192.168.1.50", true],
          ["100.101.102.103", true],
          ["studio.local", true],
        ] as const) {
          assert.equal(permission.providerHostOf(`https://${host}/v1`) === null, local, host);
        }
        const { requestEndpoint } =
          await import("../../../packages/server/src/services/storage/connection-accounts.storage.js");
        const drawn = { provider: "image_generation", baseUrl: "https://image.pollinations.ai", model: "sdxl" };
        assert.equal(new URL(requestEndpoint(drawn)).hostname, "image.pollinations.ai");
        const address = "https://api.openai.com/v1";
        assert.equal(permission.asksPermission, false);
        assert.equal(permission.maySendTo(address), true);
        assert.equal(permission.isProviderRefused(address), false);
        assert.doesNotThrow(() => permission.requireProviderPermission(address));
        assert.equal((await connections.getWithKey(row.id))?.apiKey, KEY);
        assert.equal((await connections.getDefault())?.id, row.id);
        assert.equal(await connections.unavailableReason(row.id), null);
        assert.equal(await chatWaitsForPermission(connections, row.id), false);
        const app = await buildApp();
        try {
          for (const method of ["GET", "PUT"] as const) {
            const answered = await app.inject({ method, url: PERMISSIONS, remoteAddress: "127.0.0.1" });
            assert.equal(answered.statusCode, 404, answered.body);
          }
        } finally {
          await app.close();
        }
      },
    },
  ]);
} finally {
  await core!?.close().catch(() => undefined);
}
