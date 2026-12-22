// Every route of the phone build's core on a person's data (#11270). The phone's file layer
// (packages/server/src/platform-web/device-files.ts) answers a synchronous read only for a file something made
// readable, and refuses it otherwise; a caller that takes that refusal for a missing file would answer "nothing there"
// or save defaults over what the person had. This sweep proves no route and no background work reads a file that way:
// - a data folder is built on a computer through the core's own routes (Node's build), with something in every place
//   the core reads: characters with avatars and sprites, personas, chats with messages and a gallery, lorebooks,
//   presets, connections, agents, extensions, themes, backgrounds with their folders, tags and weather versions, game
//   assets with their descriptions and list, knowledge sources, the global gallery, emojis and stickers, the sign-in
//   and session files, and the files a feature keeps beside them (written as the feature writes them where no route
//   does);
// - the phone build's bundle (scripts/build-web-core.mjs) starts on that folder through its entry, as
//   web-core-first-boot.regression.ts starts it, so nothing is readable but what the layer keeps readable;
// - every route the core registers, taken from its router as it registers them, is called: the GET routes first, then
//   the routes that change data, the deletes last. Parameters come from the seeded data. A route the sweep cannot call
//   is listed below with its reason, and a route that is neither called nor listed fails the sweep;
// - the work the core runs on a timer runs once more after the routes;
// - after every call, the layer's refused reads (deviceFileStats().notReadyReads) must be none, and no answer may be a
//   500 that a refused read caused. A failure names the route and the files.
import assert from "node:assert/strict";
import { lstatSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { readFile } from "node:fs/promises";
import type { ServerResponse } from "node:http";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { createHash } from "node:crypto";
import { buildWebCore, writeShippedFiles } from "../../build-web-core.mjs";
import { MemoryBackend } from "../fixtures/device-files-backend.ts";
import { startFakeProvider } from "../fixtures/fake-provider.ts";
import { runNamedCases } from "../fixtures/named-cases.ts";

type Any = any;
type Entry = typeof import("../../../packages/server/src/core-entry.ts");
type Core = Awaited<ReturnType<Entry["startCore"]>>;

const root = fileURLToPath(new URL("../../../", import.meta.url));
const scratch = mkdtempSync(join(tmpdir(), "web-core-route-sweep-"));
process.on("exit", () => rmSync(scratch, { recursive: true, force: true }));
const PHONE_DATA = "/packages/server/data";
const nodeData = join(scratch, "node-data");
mkdirSync(nodeData, { recursive: true });
process.env.DATA_DIR = nodeData;
// The store goes in the data folder, as on the phone (the regression runner points it elsewhere).
delete process.env.FILE_STORAGE_DIR;
delete process.env.MARINARA_FILE_STORAGE_DIR;
process.env.NODE_ENV = "test";
process.env.LOG_LEVEL = "silent";
process.env.LOG_FILE_LEVEL = "silent";
process.env.AUTO_CREATE_DEFAULT_CONNECTION = "false";
process.env.ENABLE_EXTERNAL_EXTENSIONS = "true";

/** A 1x1 PNG. */
const PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==",
  "base64",
);
const PNG_URL = `data:image/png;base64,${PNG.toString("base64")}`;
/** Another picture: the same PNG with bytes after its end, so its fingerprint differs. */
const OTHER_PNG = Buffer.concat([PNG, Buffer.from("other")]);

// ── The provider and the app's HTTP: a fake OpenAI-compatible provider on this computer, nothing else ──

const provider = await startFakeProvider((request, response: ServerResponse, raw) => {
  const body = raw && String(request.headers["content-type"]).includes("json") ? JSON.parse(raw) : {};
  if (request.url?.endsWith("/models")) {
    response.writeHead(200, { "content-type": "application/json" });
    response.end(JSON.stringify({ data: [{ id: "fixture", object: "model" }] }));
    return;
  }
  if (request.url?.endsWith("/images/generations")) {
    response.writeHead(200, { "content-type": "application/json" });
    response.end(JSON.stringify({ data: [{ b64_json: PNG.toString("base64") }] }));
    return;
  }
  if (!request.url?.endsWith("/chat/completions")) {
    response.writeHead(404, { "content-type": "application/json" });
    response.end(JSON.stringify({ error: { message: `fake provider: no ${request.method} ${request.url}` } }));
    return;
  }
  if (body.stream) {
    response.writeHead(200, { "content-type": "text/event-stream" });
    response.write(`data: ${JSON.stringify({ choices: [{ index: 0, delta: { content: "Fine." } }] })}\n\n`);
    response.write(`data: ${JSON.stringify({ choices: [{ index: 0, delta: {}, finish_reason: "stop" }] })}\n\n`);
    response.end("data: [DONE]\n\n");
    return;
  }
  response.writeHead(200, { "content-type": "application/json" });
  response.end(
    JSON.stringify({
      id: "fixture",
      choices: [{ index: 0, message: { role: "assistant", content: "{}" }, finish_reason: "stop" }],
      usage: { prompt_tokens: 1, completion_tokens: 1, total_tokens: 2 },
    }),
  );
});

const appHttp = {
  async resolve(hostname: string) {
    throw Object.assign(new Error(`getaddrinfo EAI_AGAIN ${hostname}`), { code: "EAI_AGAIN" });
  },
  async request(request: Any) {
    const url = new URL(request.url);
    if (url.origin !== provider.origin) {
      throw Object.assign(new Error(`connect ENETUNREACH ${url.host}`), { code: "ENETUNREACH" });
    }
    const answer = await fetch(url, {
      method: request.method,
      headers: request.headers,
      body: request.body,
      signal: request.signal,
      redirect: "manual",
    });
    return {
      status: answer.status,
      statusText: answer.statusText,
      headers: [...answer.headers],
      reachedAddress: "127.0.0.1",
      body: answer.body,
    };
  },
};

// ── The seed: a person's data folder, built on a computer through the core's routes ──

/** What the seed made, by what the sweep fills a route's parameters with. */
const seeded: Record<string, string> = {};

/** A multipart body with `fields` first and one file part, as a browser sends an upload. */
function multipart(fields: Record<string, string>, file: { name: string; type: string; bytes: Uint8Array }) {
  const boundary = `----sweep${Math.random().toString(16).slice(2)}`;
  const parts: Buffer[] = [];
  for (const [name, value] of Object.entries(fields)) {
    parts.push(Buffer.from(`--${boundary}\r\nContent-Disposition: form-data; name="${name}"\r\n\r\n${value}\r\n`));
  }
  parts.push(
    Buffer.from(
      `--${boundary}\r\nContent-Disposition: form-data; name="file"; filename="${file.name}"\r\n` +
        `Content-Type: ${file.type}\r\n\r\n`,
    ),
    Buffer.from(file.bytes),
    Buffer.from(`\r\n--${boundary}--\r\n`),
  );
  return { payload: Buffer.concat(parts), headers: { "content-type": `multipart/form-data; boundary=${boundary}` } };
}

async function seedOnNode() {
  const { buildApp } = await import("../../../packages/server/src/app.ts");
  const app = await buildApp();
  await app.ready();
  const call = async (method: string, url: string, payload?: unknown, headers?: Record<string, string>) => {
    const response = await app.inject({ method: method as never, url, payload: payload as never, headers });
    let json: Any;
    try {
      json = response.body ? JSON.parse(response.body) : undefined;
    } catch {
      json = undefined;
    }
    return { status: response.statusCode, json, text: response.body };
  };
  const made = async (method: string, url: string, payload?: unknown) => {
    const answer = await call(method, url, payload);
    assert.ok(answer.status < 300, `seed ${method} ${url}: ${answer.status} ${answer.text.slice(0, 400)}`);
    return answer.json;
  };
  const upload = async (url: string, file: { name: string; type: string; bytes: Uint8Array }, fields = {}) => {
    const { payload, headers } = multipart(fields, file);
    const answer = await call("POST", url, payload, headers);
    assert.ok(answer.status < 300, `seed upload ${url}: ${answer.status} ${answer.text.slice(0, 400)}`);
    return answer.json;
  };
  try {
    const connection = await made("POST", "/api/connections/", {
      name: "Fake provider",
      provider: "custom",
      baseUrl: `${provider.origin}/v1`,
      model: "fixture",
      apiKey: "fixture-key",
    });
    seeded.connectionId = connection.id;
    const character = await made("POST", "/api/characters/", { data: { name: "Ada", description: "A guide." } });
    seeded.characterId = character.id;
    await made("POST", `/api/characters/${seeded.characterId}/avatar`, { avatar: PNG_URL });
    const persona = await made("POST", "/api/characters/personas", { name: "Me", description: "The reader." });
    seeded.personaId = persona.id;
    await made("POST", `/api/characters/personas/${seeded.personaId}/avatar`, { avatar: PNG_URL });
    // Sprites in a folder, with a label: the character's catalog.
    const folder = await made("POST", `/api/sprites/${seeded.characterId}/folders`, { name: "Moods" });
    seeded.spriteFolderId = folder.id ?? folder.folder?.id ?? folder.folders?.[0]?.id;
    await made("POST", `/api/sprites/${seeded.characterId}`, {
      expression: "happy",
      image: PNG_URL,
      folderId: seeded.spriteFolderId,
    });
    await made("POST", `/api/sprites/${seeded.characterId}`, { expression: "full_neutral", image: PNG_URL });
    seeded.spriteExpression = "happy";
    seeded.spriteFilename = "happy.png";

    const chat = await made("POST", "/api/chats/", {
      name: "Seeded chat",
      mode: "roleplay",
      characterIds: [seeded.characterId],
      connectionId: seeded.connectionId,
      personaId: seeded.personaId,
    });
    seeded.chatId = chat.id;
    for (const [role, content] of [
      ["user", "Hello Ada"],
      ["assistant", "Hello there."],
      ["user", "Tell me about the inn."],
    ]) {
      const message = await made("POST", `/api/chats/${seeded.chatId}/messages`, { role, content });
      seeded.messageId = message.id;
    }
    const galleryImage = await upload(`/api/gallery/${seeded.chatId}/upload`, {
      name: "scene.png",
      type: "image/png",
      bytes: PNG,
    });
    seeded.galleryImageId = galleryImage.id;
    seeded.galleryFilename = String(galleryImage.filePath ?? galleryImage.url ?? "")
      .split("/")
      .pop()!;

    const lorebook = await made("POST", "/api/lorebooks/", { name: "Weather", isGlobal: true });
    seeded.lorebookId = lorebook.id;
    const entry = await made("POST", `/api/lorebooks/${seeded.lorebookId}/entries`, {
      name: "Rain",
      content: "It always rains.",
      keys: ["rain"],
    });
    seeded.entryId = entry.id;
    const preset = await made("POST", "/api/prompts/", { name: "Seeded preset" });
    seeded.presetId = preset.id;
    const agent = await made("POST", "/api/agents/", {
      type: "custom-seeded",
      name: "Seeded agent",
      phase: "post_processing",
      promptTemplate: "Say hi.",
    });
    seeded.agentId = agent.id;
    const theme = await made("POST", "/api/themes/", { name: "Seeded theme", css: "body { color: red; }" });
    seeded.themeId = theme.id;
    await made("PATCH", "/api/personal-extensions/policy/external", { enabled: true });
    const extension = await made("POST", "/api/personal-extensions/", {
      name: "Seeded extension",
      css: "body { color: blue; }",
    });
    seeded.extensionId = extension.id;
    const tool = await made("POST", "/api/custom-tools/", {
      name: "seeded_tool",
      description: "A seeded tool.",
      staticResult: "ok",
    });
    seeded.customToolId = tool.id;
    const regex = await made("POST", "/api/regex-scripts/", {
      name: "Seeded regex",
      findRegex: "foo",
      replaceString: "bar",
      placement: ["ai_output"],
    });
    seeded.regexId = regex.id;

    // The background library: two pictures, a weather version of one, tags, a folder and a favourite.
    await upload("/api/backgrounds/upload", { name: "the-inn.png", type: "image/png", bytes: PNG });
    await upload("/api/backgrounds/upload", { name: "the-inn--wx-rain.png", type: "image/png", bytes: PNG });
    await upload("/api/backgrounds/upload", { name: "forest.png", type: "image/png", bytes: PNG });
    seeded.backgroundFilename = "forest.png";
    await made("PATCH", "/api/backgrounds/the-inn.png/tags", { tags: ["inn", "night"] });
    const bgFolder = await made("POST", "/api/backgrounds/folders", { name: "Places" });
    seeded.backgroundFolderId = bgFolder.id;

    // Game assets: an uploaded picture, a folder description (meta.json) and the list (manifest.json).
    await upload(
      "/api/game-assets/upload",
      { name: "tavern.png", type: "image/png", bytes: PNG },
      { category: "backgrounds", subcategory: "custom" },
    );
    seeded.gameAssetPath = "backgrounds/custom/tavern.png";
    await made("PATCH", "/api/game-assets/folders/description", {
      path: "backgrounds/custom",
      description: "Seeded pictures",
    });

    // Knowledge sources, the global gallery, emojis and stickers.
    const source = await upload("/api/knowledge-sources/upload", {
      name: "notes.md",
      type: "text/markdown",
      bytes: Buffer.from("# Notes\n\nThe inn is old.\n"),
    });
    seeded.knowledgeId = source.id;
    const global = await upload("/api/global-gallery/upload", { name: "view.png", type: "image/png", bytes: PNG });
    seeded.globalGalleryId = global.id;
    const emoji = await upload(
      "/api/custom-emojis/upload",
      { name: "smile.png", type: "image/png", bytes: PNG },
      { name: "smile" },
    );
    seeded.emojiId = emoji.id;
    const sticker = await upload(
      "/api/custom-stickers/upload",
      { name: "wave.png", type: "image/png", bytes: PNG },
      { name: "wave" },
    );
    seeded.stickerId = sticker.id;

    // Character and persona gallery pictures, a lorebook picture and an NPC portrait.
    const characterGallery = await upload(`/api/characters/${seeded.characterId}/gallery/upload`, {
      name: "porch.png",
      type: "image/png",
      bytes: PNG,
    });
    seeded.characterGalleryFile = String(characterGallery.filePath ?? characterGallery.url ?? "")
      .split("/")
      .pop()!;
    // A chat picture and its copy in the character's gallery from before copies named their source.
    const legacy = await upload(`/api/gallery/${seeded.chatId}/upload`, {
      name: "copied.png",
      type: "image/png",
      bytes: OTHER_PNG,
    });
    seeded.legacySourceId = legacy.id;
    await upload(`/api/characters/${seeded.characterId}/gallery/upload`, {
      name: "copied.png",
      type: "image/png",
      bytes: OTHER_PNG,
    });
    const personaGallery = await upload(`/api/characters/personas/${seeded.personaId}/gallery/upload`, {
      name: "me.png",
      type: "image/png",
      bytes: PNG,
    });
    seeded.personaGalleryFile = String(personaGallery.filePath ?? personaGallery.url ?? "")
      .split("/")
      .pop()!;
    await made("POST", `/api/lorebooks/${seeded.lorebookId}/image`, { image: PNG_URL });
    const npc = await made("POST", `/api/avatars/npc/${seeded.chatId}`, { name: "Barkeep", avatar: PNG_URL });
    seeded.npcAvatarUrl = npc.avatarPath;
    const character2 = await made("GET", `/api/characters/${seeded.characterId}`);
    seeded.avatarUrl = String(character2.avatarPath ?? "");

    // A skill of Professor Mari's own.
    const skill = await made("POST", "/api/professor-mari/workspace/skills", {
      name: "Seeded skill",
      content: "Be brief.",
    });
    seeded.mariSkillId = skill.skill?.id;

    // The built-in model's settings (models/sidecar-config.json), with a context size that is not the default.
    await made("POST", "/api/decision/thinking", { slot: "primary", thinking: "off" });

    // The chat shows the rain version of the inn.
    await made("PATCH", `/api/chats/${seeded.chatId}/metadata`, { background: "the-inn--wx-rain.png" });

    // The sign-in, its browser session and the admin secret.
    await made("POST", "/api/access/admin-secret");
    await made("PUT", "/api/access/login", { user: "reader", password: "a long password" });
  } finally {
    await app.close();
  }
}

/** A file of the seed written as its feature writes it, where no route writes it. */
function seedFile(path: string, content: string | Uint8Array) {
  const absolute = join(nodeData, ...path.split("/"));
  mkdirSync(dirname(absolute), { recursive: true });
  writeFileSync(absolute, content);
}

/**
 * The files features keep beside the ones routes write, in their own formats: the weather work's indexes and a window
 * stencil, a gallery picture's weather version, the picture vectors, a knowledge source's page index, a sprite
 * cleanup's backup, a text file and an illustration among the game assets, and the built-in model's settings.
 */
function seedFeatureFiles() {
  seedFile(
    "backgrounds/scenes.json",
    JSON.stringify({ "the-inn.png": { prompt: "An old inn", weather: "", time: "night" } }),
  );
  seedFile("backgrounds/weather-masks/the-inn-mask.png", PNG);
  seedFile("backgrounds/weather-masks/forest-mask.png", PNG);
  seedFile(
    "backgrounds/weather-masks/masks.json",
    JSON.stringify({ "the-inn.png": "the-inn-mask.png", "forest.png": "forest-mask.png" }),
  );
  // A weather version of a character's gallery picture, named after its address as the weather work names it.
  const galleryUrl = `/api/characters/${seeded.characterId}/gallery/file/${seeded.characterGalleryFile}`;
  const galleryStem = `gallery-${createHash("sha256").update(`characters/${seeded.characterId}/${seeded.characterGalleryFile}`).digest("hex").slice(0, 12)}`;
  seedFile(`backgrounds/${galleryStem}--wx-snow.png`, PNG);
  seedFile("backgrounds/gallery-links.json", JSON.stringify({ [galleryStem]: galleryUrl }));
  seeded.galleryVersion = `${galleryStem}--wx-snow.png`;
  seeded.galleryUrl = galleryUrl;
  // Vectors of the backgrounds' pictures as they are now (size and time), so ranking uses them as they are.
  const stamp = (name: string) => {
    const info = statSync(join(nodeData, "backgrounds", name));
    return `${info.size}:${Math.round(info.mtimeMs)}`;
  };
  seedFile(
    "backgrounds/.picture-vectors.json",
    JSON.stringify({
      space: "fixture",
      vectors: {
        "forest.png": { stamp: stamp("forest.png"), vector: [1, 0] },
        "the-inn.png": { stamp: stamp("the-inn.png"), vector: [0, 1] },
      },
    }),
  );
  seedFile("game-assets/.meaning-vectors.json", JSON.stringify({ space: "fixture", vectors: { a: [1, 0] } }));
  seedFile("game-assets/backgrounds/custom/notes.txt", "Seeded notes\n");
  seedFile("game-assets/backgrounds/illustrations/the-duel.png", PNG);
  const source = JSON.parse(readFileSync(join(nodeData, "knowledge-sources", "meta.json"), "utf8"))[
    seeded.knowledgeId!
  ];
  seedFile(
    `knowledge-sources/.pages/${seeded.knowledgeId}/index.json`,
    JSON.stringify({
      version: 1,
      space: "local:Xenova/all-MiniLM-L6-v2:plain-v1",
      pictures: false,
      builtAt: Date.now(),
      size: source.size,
      uploadedAt: source.uploadedAt,
      pages: [{ page: 1, text: "The inn is old.", picture: false, vector: [1, 0] }],
    }),
  );
  seeded.backupId = "1700000000000-seeded";
  seedFile(`sprites/${seeded.characterId}/.cleanup-backups/${seeded.backupId}/happy.png`, PNG);
  seedFile(
    `sprites/${seeded.characterId}/.cleanup-backups/${seeded.backupId}/manifest.json`,
    JSON.stringify({
      id: seeded.backupId,
      createdAt: new Date().toISOString(),
      entries: [
        {
          expression: "happy",
          originalFilename: "happy.png",
          cleanedFilename: "happy.png",
          backupFilename: "happy.png",
        },
      ],
    }),
  );
  // Not the default 8192: a refused read that fell back to the defaults would write 8192 back.
  const sidecar = JSON.parse(readFileSync(join(nodeData, "models", "sidecar-config.json"), "utf8"));
  seedFile("models/sidecar-config.json", JSON.stringify({ ...sidecar, contextSize: 4096 }, null, 2));
}

/**
 * The seeded folder as the app's storage, links left out: the phone's storage holds none. Names are joined with "/"
 * on every computer, Windows included, and the seed stores no path of this computer in its files.
 */
function storageOf(dir: string): MemoryBackend {
  const storage = new MemoryBackend();
  const walk = (folder: string, prefix: string) => {
    for (const name of readdirSync(folder)) {
      const path = prefix ? `${prefix}/${name}` : name;
      const absolute = join(folder, name);
      const entry = lstatSync(absolute);
      if (entry.isDirectory()) {
        storage.folders.add(path);
        walk(absolute, path);
      } else if (entry.isFile()) {
        storage.files.set(path, new Uint8Array(readFileSync(absolute)));
        storage.times.set(path, entry.mtimeMs);
      }
    }
  };
  walk(dir, "");
  return storage;
}

// ── The phone ──

// The bundle as the app gets it, with one more plugin: the router records each route as the core registers it, and
// the modules whose reads only generation or an embedding model reaches are handed to the cases below, with the
// database the core opened.
// regression-layout: source-path the bundle imports these modules to hand them over; no source is read as text.
const routerFile = join(root, "packages/server/src/host-router/index.ts");
const HANDED_OVER = {
  gameAssetGeneration: "packages/server/src/services/game/game-asset-generation.ts",
  spriteService: "packages/server/src/services/game/sprite.service.ts",
  sceneAssetNpcs: "packages/server/src/services/game/scene-asset-npcs.ts",
  sceneMedia: "packages/server/src/services/game/game-scene-media.ts",
  pictureRanking: "packages/server/src/services/generation/background-picture-ranking.ts",
  assetMeaning: "packages/server/src/services/game/asset-meaning-match.service.ts",
  database: "packages/server/src/db/connection.ts",
};
const recordRoutes = {
  name: "record-routes",
  setup(build: Any) {
    build.onResolve({ filter: /host-router\/index\.js$/ }, (args: Any) =>
      args.importer.endsWith("core-entry.ts") ? { path: "recorded-router", namespace: "recorded-router" } : undefined,
    );
    build.onLoad({ filter: /.*/, namespace: "recorded-router" }, () => ({
      contents: [
        `import { HostRouter as Router } from ${JSON.stringify(routerFile)};`,
        `export * from ${JSON.stringify(routerFile)};`,
        ...Object.entries(HANDED_OVER).map(
          ([name, file]) => `import * as ${name} from ${JSON.stringify(join(root, file))};`,
        ),
        `globalThis.__webCoreModules = { ${Object.keys(HANDED_OVER).join(", ")} };`,
        "export class HostRouter extends Router {",
        "  constructor(options) {",
        "    super(options);",
        "    const routes = (globalThis.__webCoreRoutes = []);",
        '    this.addHook("onRoute", (route) => void routes.push(`${route.method} ${route.url}`));',
        "  }",
        "}",
      ].join("\n"),
      resolveDir: root,
      loader: "js",
    }));
  },
};
const { text } = await buildWebCore({ root, minify: false, plugins: [recordRoutes] });
const bundleFile = join(scratch, "core-entry.mjs");
writeFileSync(bundleFile, text, "utf8");
const manifest = await writeShippedFiles({ root, out: scratch });
const appFiles = {
  manifest,
  read: async (path: string) => new Uint8Array(await readFile(join(scratch, "shipped", ...path.split("/")))),
};

// The page's timers as the core sets them: the work it runs on a timer is run once more after the routes.
const pageTimers = { setInterval: globalThis.setInterval, setTimeout: globalThis.setTimeout };
const timed: Array<{ kind: string; ms: number; run: () => unknown }> = [];
const watchedTimers = {
  setInterval: ((run: () => unknown, ms: number, ...args: unknown[]) => {
    timed.push({ kind: "interval", ms, run: () => run(...(args as [])) });
    return pageTimers.setInterval(run, ms, ...args);
  }) as typeof setInterval,
  setTimeout: ((run: () => unknown, ms: number, ...args: unknown[]) => {
    if ((ms ?? 0) >= 10_000) timed.push({ kind: "timeout", ms, run: () => run(...(args as [])) });
    return pageTimers.setTimeout(run, ms, ...args);
  }) as typeof setTimeout,
};

/** The timers the core set while it started: its background work. */
const startTimers: typeof timed = [];
let backend: MemoryBackend;
let entry: Entry;
let core: Core;
const report: string[] = [];

async function ask(method: string, path: string, body?: unknown, timeoutMs = 15_000) {
  const stop = new AbortController();
  const timer = setTimeout(() => stop.abort(new Error("the sweep stopped waiting")), timeoutMs);
  try {
    const response = await core.handle(
      new Request(`http://localhost${path}`, {
        method,
        headers: body === undefined ? {} : { "content-type": "application/json" },
        body: body === undefined ? undefined : JSON.stringify(body),
        signal: stop.signal,
      }),
    );
    const text = await response.text().catch((error: Error) => `(body ended: ${error.message})`);
    return { status: response.status, text };
  } catch (error) {
    return { status: 0, text: String((error as Error)?.message ?? error) };
  } finally {
    clearTimeout(timer);
  }
}

/** The refused reads since `from`, and a wait for what a call started to settle. */
async function refusedSince(from: number) {
  for (let turn = 0; turn < 5; turn += 1) await new Promise((resolve) => setImmediate(resolve));
  return entry.deviceFileStats().notReadyReads.slice(from);
}
const NOT_READY = /read synchronously before the phone's storage made it readable|ERR_DEVICE_FILE_NOT_READY/u;

/** A file in the phone's storage once the core's changes reached it, as text, or null when there is none. */
async function stored(path: string): Promise<string | null> {
  await core.flush();
  const bytes = backend.files.get(path);
  return bytes ? new TextDecoder().decode(bytes) : null;
}
const storedJson = async (path: string) => JSON.parse((await stored(path)) ?? "null");

/**
 * A case on the phone build: what the person sees and what storage holds are asserted first, so a fix put back shows
 * the wrong answer, and then that nothing was read that the phone refused.
 */
function onPhone(test: { name: string; run: () => Promise<void> }) {
  return {
    name: test.name,
    run: async () => {
      const before = entry.deviceFileStats().notReadyReads.length;
      await test.run();
      assert.deepEqual(await refusedSince(before), [], "a read the phone refused");
    },
  };
}
const modules = () => (globalThis as Any).__webCoreModules as Record<string, Any>;

// ── The routes ──

/** A route's parameter from the seeded data, by the route's place and the parameter's name. */
function parameter(url: string, name: string): string {
  const under = (prefix: string) => url.startsWith(prefix);
  if (name === "id") {
    const byPrefix: Array<[string, string]> = [
      ["/api/characters/personas/", "personaId"],
      ["/api/characters/", "characterId"],
      ["/api/chats/", "chatId"],
      ["/api/chat-insights/chats/", "chatId"],
      ["/api/lorebooks/", "lorebookId"],
      ["/api/prompts/", "presetId"],
      ["/api/connections/", "connectionId"],
      ["/api/agents/", "agentId"],
      ["/api/regex-scripts/", "regexId"],
      ["/api/custom-tools/", "customToolId"],
      ["/api/personal-extensions/", "extensionId"],
      ["/api/themes/", "themeId"],
      ["/api/global-gallery/folders/", "missing"],
      ["/api/global-gallery/", "globalGalleryId"],
      ["/api/gallery/", "galleryImageId"],
      ["/api/knowledge-sources/", "knowledgeId"],
      ["/api/custom-emojis/", "emojiId"],
      ["/api/custom-stickers/", "stickerId"],
      ["/api/backgrounds/folders/", "backgroundFolderId"],
      ["/api/professor-mari/workspace/skills/", "mariSkillId"],
    ];
    const key = byPrefix.find(([prefix]) => under(prefix))?.[1];
    return seeded[key ?? ""] ?? "sweep-missing";
  }
  if (name === "filename") {
    if (under("/api/backgrounds/weather-mask/")) return "the-inn--wx-rain.png";
    if (under("/api/backgrounds/")) return seeded.backgroundFilename!;
    if (under("/api/sprites/")) return seeded.spriteFilename!;
    if (under("/api/gallery/file/")) return seeded.galleryFilename!;
    return "sweep-missing.png";
  }
  const byName: Record<string, string | undefined> = {
    chatId: seeded.chatId,
    characterId: seeded.characterId,
    messageId: seeded.messageId,
    presetId: seeded.presetId,
    entryId: seeded.entryId,
    imageId: seeded.galleryImageId,
    lorebookId: seeded.lorebookId,
    connectionId: seeded.connectionId,
    expression: seeded.spriteExpression,
    folderId: seeded.spriteFolderId,
    ownerId: seeded.characterId,
    ownerType: "character",
    agentType: "illustrator",
    scope: "lorebooks",
    language: "en",
    family: "forest",
    mode: "roleplay",
  };
  return byName[name] ?? "sweep-missing";
}

function concrete(route: string, url: string): string {
  const filled = url.replace(/:([A-Za-z_]+)/gu, (_, name: string) => encodeURIComponent(parameter(url, name)));
  const query = QUERIES[route]?.() ?? "";
  if (!filled.includes("*")) return filled + query;
  if (url.startsWith("/api/game-assets/file-content/"))
    return filled.replace("*", "backgrounds/custom/notes.txt") + query;
  if (url.startsWith("/api/game-assets/")) return filled.replace("*", seeded.gameAssetPath!) + query;
  return filled.replace("*", "sweep-missing") + query;
}

/** Query strings some GET routes need to read anything. */
const QUERIES: Record<string, () => string> = {
  "GET /api/knowledge-sources/pages": () => `?ids=${seeded.knowledgeId}`,
  "HEAD /api/knowledge-sources/pages": () => `?ids=${seeded.knowledgeId}`,
};

/**
 * Routes the sweep does not call, with why. Each is still registered on a phone; a case below fails for an entry that
 * names no route. None today: every route answers a call. Those that need a paid provider, the network, a module left
 * out of the phone build or a file handle answer an error before they read, and still must refuse no read.
 */
const NOT_SWEPT: Record<string, string> = {};

/**
 * The bodies the routes that change data get, for those whose work reads a file the seed holds; every other one gets
 * {}. A list is sent in turn.
 */
const BODIES: Record<string, () => unknown> = {
  "POST /api/knowledge-sources/pages/prepare": () => ({ ids: [seeded.knowledgeId] }),
  "PUT /api/prompts/:id/groups/reorder": () => ({ groupIds: [] }),
  "PUT /api/prompts/:id/sections/reorder": () => ({ sectionIds: [] }),
  "PUT /api/prompts/:presetId/variables/reorder": () => ({ variableIds: [] }),
  "POST /api/chats/:chatId/messages/:messageId/swipes": () => ({ content: "Hello again." }),
  "PUT /api/professor-mari/workspace/skills/:id": () => ({ content: "Be briefer." }),
  "POST /api/backgrounds/weather-art/remake": () => [
    { chatId: seeded.chatId, part: "version", weather: "rain" },
    { chatId: seeded.chatId, part: "no-stencil" },
  ],
  "PATCH /api/sprites/:characterId/folders/:folderId": () => ({ name: "Moods and more" }),
  "POST /api/sprites/:characterId/folders/reorder": () => ({
    category: "expressions",
    orderedIds: [seeded.spriteFolderId],
  }),
  "POST /api/sprites/:characterId/move": () => ({ expressions: ["happy"], folderId: seeded.spriteFolderId }),
  "POST /api/sprites/:characterId/cleanup-restore": () => ({ backupId: seeded.backupId }),
  "POST /api/sprites/pixelize": () => ({ imageBase64: seeded.avatarUrl, targetWidth: 1 }),
  "PATCH /api/sprites/:characterId/:expression": () => ({ label: "Glad" }),
  "POST /api/decision/thinking": () => ({ slot: "primary", thinking: "allowed" }),
  "PUT /api/game-assets/file-content/*": () => ({ content: "Seeded notes, changed\n" }),
};

/**
 * Requests that lack what their route needs, or name a skill that is not there, with the answer each gets. They
 * answered 500, on a computer too, which reads as the Engine failing. `undefined` sends no body.
 */
const INCOMPLETE = (): Array<[call: string, body: unknown, status: number, error: string]> => {
  const preset = `/api/prompts/${seeded.presetId}`;
  const cards = "GET /api/bot-browser";
  const skills = "/api/professor-mari/workspace/skills";
  return [
    ...["variable", "group", "section"].flatMap((kind) =>
      [undefined, {}, { [`${kind}Ids`]: "not-a-list" }].map((body): [string, unknown, number, string] => [
        `PUT ${preset}/${kind}s/reorder`,
        body,
        400,
        `${kind}Ids array is required`,
      ]),
    ),
    [`POST /api/prompts/export-bulk`, undefined, 400, "ids array is required"],
    [`POST ${preset}/image`, undefined, 400, "No image data provided"],
    [`POST ${preset}/image`, { image: 5 }, 400, "No image data provided"],
    [`POST ${preset}/preview`, undefined, 404, "Chat not found"],
    [`${cards}/pygmalion/character`, undefined, 400, "Missing character id"],
    [`${cards}/pygmalion/avatar/`, undefined, 400, "Missing asset path"],
    // A parameter sent twice reaches a route as a list.
    ...[
      ["pygmalion/search", "tagsInclude"],
      ["pygmalion/search", "tagsExclude"],
      ["pygmalion/search", "q"],
      ["pygmalion/character", "id"],
      ["datacat/recent", "tagIds"],
      ["datacat/recent", "q"],
      ["datacat/tags", "activeTagIds"],
      ["janny/search", "tagIds"],
    ].map(([route, name]): [string, unknown, number, string] => [
      `${cards}/${route}?${name}=1&${name}=2`,
      undefined,
      400,
      `${name} was sent more than once`,
    ]),
    [`${cards}/wyvern/search-users`, undefined, 400, "Missing query"],
    [`${cards}/wyvern/character/`, undefined, 400, "Missing character id"],
    [`${cards}/wyvern/characters/user/`, undefined, 400, "Missing user id"],
    [`${cards}/wyvern/avatar/`, undefined, 400, "Missing image path"],
    [`${cards}/wyvern/avatar/http:%2F%2F`, undefined, 400, "Invalid avatar URL"],
    [`${cards}/wyvern/avatar/http:%2F%2Fimagedelivery.net%2Fa`, undefined, 400, "Invalid avatar URL"],
    [`${cards}/datacat/character/`, undefined, 400, "Missing character id"],
    [`${cards}/datacat/download/`, undefined, 400, "Missing character id"],
    [`${cards}/datacat/creator/`, undefined, 400, "Missing creator id"],
    [`${cards}/datacat/creator//characters`, undefined, 400, "Missing creator id"],
    [`${cards}/datacat/avatar/`, undefined, 400, "Missing avatar path"],
    [`${cards}/janny/character/`, undefined, 400, "Missing character ID"],
    [`${cards}/janny/avatar/`, undefined, 400, "Missing avatar path"],
    [`${cards}/chub/character/`, undefined, 400, "Missing character path"],
    [`${cards}/chub/download/`, undefined, 400, "Missing character path"],
    [`${cards}/chub/avatar/`, undefined, 400, "Missing avatar path"],
    [`PUT ${skills}/no-such-skill`, { enabled: true }, 404, "Skill not found"],
    [`DELETE ${skills}/no-such-skill`, undefined, 404, "Skill not found"],
    [`PUT ${skills}/Not%20an%20id`, { enabled: true }, 400, "Invalid skill id"],
    [`DELETE ${skills}/Not%20an%20id`, undefined, 400, "Invalid skill id"],
    [`POST ${skills}`, { content: "  " }, 400, "Skill instructions are required."],
    [`PUT ${skills}/${seeded.mariSkillId}`, { content: "" }, 400, "Skill instructions are required."],
  ];
};

/** The order of the routes that change data: deletes after the rest, and the ones that clear everything last. */
const LAST = [/^POST \/api\/admin\/(clear-all|expunge)$/u];

type Finding = { route: string; called: string; status: number; refused: string[]; text: string };
const findings: Finding[] = [];
const called = new Set<string>();
const statuses = new Map<number, string[]>();

async function sweep(routes: string[]) {
  for (const route of routes) {
    const [method, url] = route.split(" ") as [string, string];
    const path = concrete(route, url);
    const before = entry.deviceFileStats().notReadyReads.length;
    const given = method === "GET" || method === "HEAD" || method === "DELETE" ? undefined : (BODIES[route]?.() ?? {});
    let answer = { status: 0, text: "" };
    for (const body of Array.isArray(given) ? given : [given]) answer = await ask(method, path, body);
    called.add(route);
    statuses.set(answer.status, [
      ...(statuses.get(answer.status) ?? []),
      `${method} ${path}${answer.status >= 500 && process.env.SWEEP_STATUSES ? ` ${answer.text.slice(0, 160)}` : ""}`,
    ]);
    const refused = await refusedSince(before);
    if (refused.length || (answer.status >= 500 && NOT_READY.test(answer.text))) {
      findings.push({
        route,
        called: `${method} ${path}`,
        status: answer.status,
        refused,
        text: answer.text.slice(0, 300),
      });
    }
  }
}

try {
  await runNamedCases([
    {
      name: "a person's data folder is built on a computer through the core's routes",
      run: async () => {
        await seedOnNode();
        seedFeatureFiles();
      },
    },
    {
      name: "the phone build starts on it with no read refused",
      run: async () => {
        backend = storageOf(nodeData);
        Object.assign(globalThis, watchedTimers);
        try {
          entry = await import(`${pathToFileURL(bundleFile).href}?sweep`);
        } finally {
          Object.assign(globalThis, pageTimers);
        }
        entry.provideHostSettings({ LOG_LEVEL: process.env.SWEEP_LOG ?? "silent" });
        entry.provideHostHttp(appHttp);
        entry.provideShippedFiles(appFiles);
        await entry.openDeviceFiles(backend, PHONE_DATA);
        core = await entry.startCore();
        await core.flush();
        startTimers.push(...timed);
        const started = entry.deviceFileStats();
        assert.deepEqual(started.notReadyReads, []);
        report.push(`Seeded: ${JSON.stringify(seeded)}`);
        report.push(`Held readable after the start: ${started.readableFiles} files, ${started.readableBytes} bytes`);
        // The phone holds the person's data: the store's tables as well as the files beside them.
        const chat = await ask("GET", `/api/chats/${seeded.chatId}`);
        assert.equal(chat.status, 200, `the seeded chat is on the phone: ${chat.text.slice(0, 200)}`);
      },
    },
    // Each wrong caller the sweep found, on the person's data: with a synchronous read the phone refused, each answered
    // as if the file were missing or empty, and those that save wrote that over what storage held.
    onPhone({
      name: "knowledge sources: the list shows the saved source, and a new upload keeps it in meta.json",
      run: async () => {
        const list = await ask("GET", "/api/knowledge-sources");
        assert.equal(list.status, 200);
        assert.deepEqual(
          JSON.parse(list.text).map((source: Any) => source.id),
          [seeded.knowledgeId],
          "the saved source, not an empty list",
        );
        const form = new FormData();
        form.append("file", new Blob(["# More notes\n"], { type: "text/markdown" }), "more.md");
        const response = await core.handle(
          new Request("http://localhost/api/knowledge-sources/upload", { method: "POST", body: form }),
        );
        const added = JSON.parse(await response.text());
        assert.equal(response.status, 200, JSON.stringify(added));
        const meta = await storedJson("knowledge-sources/meta.json");
        assert.deepEqual(
          Object.keys(meta).sort(),
          [seeded.knowledgeId, added.id].sort(),
          "meta.json keeps the saved source",
        );
      },
    }),
    onPhone({
      name: "knowledge sources: a file searchable by page reads as ready, not as one to read again",
      run: async () => {
        const answer = await ask("GET", `/api/knowledge-sources/pages?ids=${seeded.knowledgeId}`);
        assert.equal(answer.status, 200, answer.text);
        assert.equal(JSON.parse(answer.text).files[seeded.knowledgeId!]?.state, "ready", answer.text);
      },
    }),
    onPhone({
      name: "sprites: the catalog keeps its folder, a new folder joins it in catalog.json, and the export carries it",
      run: async () => {
        const catalog = await ask("GET", `/api/sprites/${seeded.characterId}/catalog`);
        assert.equal(catalog.status, 200);
        assert.deepEqual(
          JSON.parse(catalog.text).folders.map((folder: Any) => folder.name),
          ["Moods"],
          "the saved folder, not a catalog without folders",
        );
        const added = await ask("POST", `/api/sprites/${seeded.characterId}/folders`, { name: "Poses" });
        assert.equal(added.status, 200, added.text);
        const file = await storedJson(`sprites/${seeded.characterId}/catalog.json`);
        assert.deepEqual(file.folders.map((folder: Any) => folder.name).sort(), ["Moods", "Poses"]);
        const exported = await ask("POST", `/api/sprites/${seeded.characterId}/export`, {});
        assert.equal(exported.status, 200, exported.text.slice(0, 200));
        assert.ok(
          exported.text.includes("/Moods/happy.png"),
          "the zip files the sprite under its folder, not under Unfiled",
        );
      },
    }),
    onPhone({
      name: "sprites: a cleanup's backup restores, and a picture is read by its address",
      run: async () => {
        const restored = await ask("POST", `/api/sprites/${seeded.characterId}/cleanup-restore`, {
          backupId: seeded.backupId,
        });
        assert.equal(restored.status, 200, restored.text);
        assert.equal(JSON.parse(restored.text).restored, 1, restored.text);
        const pixelized = await ask("POST", "/api/sprites/pixelize", { imageBase64: seeded.avatarUrl, targetWidth: 1 });
        assert.doesNotMatch(pixelized.text, /imageBase64 is required/u, "the avatar was found by its address");
      },
    }),
    onPhone({
      name: "backgrounds: weather versions name their plain picture, and the chat's version has its window stencil",
      run: async () => {
        const list = await ask("GET", "/api/backgrounds");
        assert.equal(list.status, 200);
        const byName = new Map(JSON.parse(list.text).map((item: Any) => [item.filename, item]));
        assert.equal((byName.get("the-inn--wx-rain.png") as Any)?.versionOf, "the-inn.png");
        assert.equal((byName.get(seeded.galleryVersion!) as Any)?.versionOf, seeded.galleryUrl);
        const mask = await ask("GET", "/api/backgrounds/weather-mask/the-inn--wx-rain.png");
        assert.notEqual(mask.status, 404, "the inn's stencil, from masks.json");
        const scene = modules().gameAssetGeneration.chatBackgroundScenePrompt("the-inn--wx-rain.png");
        assert.equal(await scene, "An old inn", "the scene from scenes.json");
      },
    }),
    onPhone({
      name: "backgrounds: turning a stencil off keeps the other pictures' stencils in masks.json",
      run: async () => {
        const answer = await ask("POST", "/api/backgrounds/weather-art/remake", {
          chatId: seeded.chatId,
          part: "no-stencil",
        });
        assert.equal(answer.status, 200, answer.text);
        assert.deepEqual(await storedJson("backgrounds/weather-masks/masks.json"), {
          "the-inn.png": "none",
          "forest.png": "forest-mask.png",
        });
      },
    }),
    onPhone({
      name: "backgrounds: a new weather version joins scenes.json and gallery-links.json beside what they held",
      run: async () => {
        const made = await modules().gameAssetGeneration.generateChatBackgroundWeatherVersion({
          chatId: seeded.chatId,
          locationSlug: "porch",
          sceneDescription: "A porch",
          imgSource: "openai",
          imgModel: "fixture",
          imgBaseUrl: `${provider.origin}/v1`,
          imgApiKey: "fixture",
          baseFilename: `/api/characters/personas/${seeded.personaId}/gallery/file/${seeded.personaGalleryFile}`,
          version: "fog",
          shelter: "outdoors",
          scenePrompt: "A porch in fog",
        });
        assert.match(String(made), /--wx-fog\./u, "the version was made");
        const scenes = await storedJson("backgrounds/scenes.json");
        assert.deepEqual(Object.keys(scenes).sort(), ["the-inn.png", made].sort(), "the inn's scene is kept");
        const links = await storedJson("backgrounds/gallery-links.json");
        assert.equal(Object.keys(links).length, 2, "the seeded link is kept beside the new one");
        assert.ok(Object.values(links).includes(seeded.galleryUrl));
      },
    }),
    onPhone({
      name: "backgrounds: ranking by picture uses the kept vectors and embeds no picture again",
      run: async () => {
        let pictures = 0;
        const embedder = {
          spaceId: "fixture",
          label: "fixture",
          embed: async (texts: string[]) => texts.map(() => [1, 0]),
          embedPictures: async (items: unknown[]) => {
            pictures += items.length;
            return items.map(() => [0.6, 0.8]);
          },
        };
        const { pictureRanking } = modules();
        const library = [{ filename: "the-inn.png" }, { filename: "forest.png" }];
        const ranked = await pictureRanking.rankLibraryBackgroundsByPicture(
          null,
          "a forest",
          library,
          2,
          undefined,
          embedder,
        );
        await pictureRanking.settleBackgroundPictureRanking();
        assert.deepEqual(ranked, ["forest.png", "the-inn.png"], "ranked by the kept vectors, not left unranked");
        assert.equal(pictures, 0, "no picture embedded again");
        assert.deepEqual(Object.keys((await storedJson("backgrounds/.picture-vectors.json")).vectors).sort(), [
          "forest.png",
          "the-inn.png",
        ]);
      },
    }),
    onPhone({
      name: "backgrounds: deleting one drops only its picture vector",
      run: async () => {
        const answer = await ask("DELETE", "/api/backgrounds/forest.png");
        assert.equal(answer.status, 200, answer.text);
        await modules().pictureRanking.settleBackgroundPictureRanking();
        for (
          let turn = 0;
          turn < 20 && (await storedJson("backgrounds/.picture-vectors.json")).vectors["forest.png"];
          turn++
        ) {
          await new Promise((resolve) => setTimeout(resolve, 10));
        }
        assert.deepEqual(Object.keys((await storedJson("backgrounds/.picture-vectors.json")).vectors), ["the-inn.png"]);
      },
    }),
    onPhone({
      name: "the built-in model's settings keep what they hold when one of them changes",
      run: async () => {
        const answer = await ask("POST", "/api/decision/thinking", { slot: "primary", thinking: "allowed" });
        assert.equal(answer.status, 200, answer.text);
        const config = await storedJson("models/sidecar-config.json");
        assert.equal(config.decisionThinking, "allowed");
        assert.equal(config.contextSize, 4096, "the saved context size, not the default written over it");
      },
    }),
    onPhone({
      name: "game assets: a text file reads",
      run: async () => {
        const answer = await ask("GET", "/api/game-assets/file-content/backgrounds/custom/notes.txt");
        assert.equal(answer.status, 200, answer.text);
        assert.equal(JSON.parse(answer.text).content, "Seeded notes\n");
      },
    }),
    onPhone({
      name: "game assets: matching by meaning adds a vector beside the kept ones",
      run: async () => {
        const embedder = {
          spaceId: "fixture",
          label: "fixture",
          embed: async (texts: string[]) => texts.map(() => [0.6, 0.8]),
        };
        await modules().assetMeaning.rankAssetsByMeaning(null, "a tavern", "backgrounds", {
          embeddingSource: embedder,
        });
        const vectors = (await storedJson("game-assets/.meaning-vectors.json")).vectors;
        assert.deepEqual(vectors.a, [1, 0], "the kept vector stays");
        assert.ok(Object.keys(vectors).length > 1, "the tavern's vector joins it");
      },
    }),
    onPhone({
      name: "generation's reads: an avatar, a full-body sprite, an NPC portrait and a game illustration read, and the illustration joins the gallery",
      run: async () => {
        const { gameAssetGeneration, spriteService, sceneAssetNpcs, sceneMedia } = modules();
        assert.ok(await gameAssetGeneration.readAvatarBase64(seeded.avatarUrl), "the avatar's bytes");
        assert.ok(
          (await spriteService.readPreferredFullBodySpriteBase64(seeded.characterId))?.base64,
          "the full-body sprite's bytes",
        );
        const portraits = new Map<string, string>();
        await sceneAssetNpcs.addExistingNpcAvatar(portraits, "Barkeep", seeded.npcAvatarUrl);
        assert.deepEqual([...portraits.values()], [seeded.npcAvatarUrl], "the NPC's portrait counts as there");
        assert.equal(
          await gameAssetGeneration.isUsableGeneratedImagePath(`${PHONE_DATA}/backgrounds/the-inn.png`),
          true,
        );
        const illustration = await sceneMedia.readOmniReferenceImage(
          `${PHONE_DATA}/game-assets/backgrounds/illustrations/the-duel.png`,
        );
        assert.ok(illustration, "the illustration's bytes");
        const added = await sceneMedia.addGeneratedIllustrationToGallery({
          db: await modules().database.getDB(),
          chatId: seeded.chatId,
          tag: "backgrounds:illustrations:the-duel",
          illustration: { prompt: "A duel at dawn" },
          model: "fixture",
        });
        assert.ok(added?.id, "the illustration joins the chat's gallery");
      },
    }),
    onPhone({
      name: "gallery: deleting a chat picture deletes its older copy in the character's gallery",
      run: async () => {
        const answer = await ask("DELETE", `/api/gallery/${seeded.legacySourceId}?chatId=${seeded.chatId}`);
        assert.equal(answer.status, 200, answer.text);
        assert.equal(JSON.parse(answer.text).characterCopiesRemoved, 1, answer.text);
      },
    }),
    {
      name: "a request that lacks its input is told what was wrong, not answered 500",
      run: async () => {
        const wrong: string[] = [];
        for (const [call, body, status, error] of INCOMPLETE()) {
          const [method, path] = call.split(" ") as [string, string];
          const answer = await ask(method, path, body);
          if (answer.status !== status || answer.text !== JSON.stringify({ error }))
            wrong.push(`${call} ${JSON.stringify(body)}: ${answer.status} ${answer.text.slice(0, 200)}`);
        }
        assert.deepEqual(wrong, []);
        // An empty list of variables is an order with nothing to move: it succeeds and moves none.
        const variables = `/api/prompts/${seeded.presetId}/variables`;
        for (const variableName of ["TONE", "PACE"]) {
          const options = [{ id: variableName, label: "Slow", value: "slow" }];
          const added = await ask("POST", variables, { variableName, question: "Which?", options });
          assert.equal(added.status, 200, added.text);
        }
        const before = await ask("GET", variables);
        const empty = await ask("PUT", `${variables}/reorder`, { variableIds: [] });
        assert.deepEqual([empty.status, JSON.parse(empty.text)], [200, { success: true }]);
        assert.deepEqual(await ask("GET", variables), before);
      },
    },
    {
      name: "a reorder never drops a group or a section the preset has",
      run: async () => {
        const made = async (url: string, body: object): Promise<string> => {
          const answer = await ask("POST", url, body);
          assert.equal(answer.status, 200, answer.text);
          return JSON.parse(answer.text).id;
        };
        for (const kind of ["group", "section"]) {
          const preset = `/api/prompts/${await made("/api/prompts", { name: `Reordered ${kind}s` })}`;
          const saved = async () => JSON.parse(JSON.parse((await ask("GET", preset)).text)[`${kind}Order`]) as string[];
          const reorder = async (ids: string[]) => {
            const answer = await ask("PUT", `${preset}/${kind}s/reorder`, { [`${kind}Ids`]: ids });
            return [answer.status, JSON.parse(answer.text)];
          };
          const done = [200, { success: true }];
          assert.deepEqual(await reorder([]), done, `a preset without ${kind}s takes an empty list`);
          const ids: string[] = [];
          for (const name of ["one", "two", "three"])
            ids.push(await made(`${preset}/${kind}s`, { name, identifier: name, content: name }));
          const [one, two, three] = ids as [string, string, string];
          assert.deepEqual(await saved(), ids);

          const everything = await ask("GET", `${preset}/full`);
          const empty = { error: `${kind}Ids is empty, but this preset has ${kind}s` };
          assert.deepEqual(await reorder([]), [400, empty]);
          const foreign = { error: `Prompt ${kind} does not belong to this preset` };
          assert.deepEqual(await reorder([three, two, one, "no-such-id"]), [400, foreign]);
          assert.deepEqual(await ask("GET", `${preset}/full`), everything, "a refused reorder changes nothing");

          assert.deepEqual(await reorder([three, one, two]), done);
          assert.deepEqual(await saved(), [three, one, two], "a full list is saved as it is");
          assert.deepEqual(await reorder([two]), done);
          assert.deepEqual(await saved(), [two, three, one], `the ${kind}s a list leaves out follow in their order`);
        }
      },
    },
    {
      name: "every route answers without a read refused",
      run: async () => {
        const routes = [...new Set((globalThis as Any).__webCoreRoutes as string[])];
        const take = (test: (route: string) => boolean) => routes.filter((route) => !NOT_SWEPT[route] && test(route));
        const isLast = (route: string) => LAST.some((pattern) => pattern.test(route));
        const order = [
          ...take((route) => route.startsWith("GET ")),
          ...take((route) => route.startsWith("HEAD ")),
          ...take((route) => /^(POST|PUT|PATCH) /u.test(route) && !isLast(route)),
          ...take((route) => route.startsWith("DELETE ")),
          ...take(isLast),
        ];
        const started = performance.now();
        await sweep(order);
        report.push(`Swept ${called.size} of ${routes.length} routes in ${Math.round(performance.now() - started)} ms`);
        report.push(
          `Answers: ${[...statuses]
            .sort(([a], [b]) => a - b)
            .map(([status, list]) => `${status}: ${list.length}`)
            .join(", ")}`,
        );
        if (process.env.SWEEP_STATUSES)
          for (const [status, list] of statuses) report.push(`${status}: ${list.join(" | ")}`);
        assert.deepEqual(
          findings.map(
            (finding) => `${finding.called} (${finding.status}): ${finding.refused.join(", ") || finding.text}`,
          ),
          [],
        );
      },
    },
    {
      name: "every route is called or listed with its reason, and every listed one is a route",
      run: () => {
        const routes = new Set((globalThis as Any).__webCoreRoutes as string[]);
        assert.deepEqual(
          [...routes].filter((route) => !called.has(route) && !NOT_SWEPT[route]),
          [],
        );
        assert.deepEqual(
          Object.keys(NOT_SWEPT).filter((route) => !routes.has(route)),
          [],
        );
      },
    },
    {
      name: "the work the core runs on a timer reads nothing it was not given",
      run: async () => {
        const before = entry.deviceFileStats().notReadyReads.length;
        report.push(`Background timers: ${startTimers.map((timer) => `${timer.kind} ${timer.ms} ms`).join(", ")}`);
        for (const timer of startTimers) await Promise.resolve(timer.run()).catch(() => undefined);
        // A timer's work that the timer does not wait for ends in its saves, and flush() waits for those.
        await core.flush();
        assert.deepEqual(await refusedSince(before), []);
      },
    },
    {
      name: "the core closes with no read refused in the whole sweep",
      run: async () => {
        // close() stops the background work and waits for the answers still open, so work a route or a timer left
        // running has read what it reads by now: every refused read of the run, once more.
        await core.close();
        assert.deepEqual(await refusedSince(0), []);
      },
    },
  ]);
} finally {
  for (const line of report) console.info(line);
  await core?.close().catch(() => undefined);
  await provider.close();
}
