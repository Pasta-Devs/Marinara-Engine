// #9329: Professor Mari's `mari images` command. The images it makes must load from the URL it hands her (they have no
// gallery row, only a manifest entry), and her prompt goes to the image model as written unless she asks for a style
// profile, in which case the result shows what the profile added.
//
// #11446: Stop cancels the picture she is making: the request to the provider ends and no preview is saved. A picture
// that was already saved stays. Two changes of the preview list at once both reach the manifest.
//
// #11723: a record id that starts with "--" is addressed like any other.
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createServer, type ServerResponse } from "node:http";
import { createRequire } from "node:module";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { runNamedCases } from "../fixtures/named-cases.js";

const root = mkdtempSync(join(tmpdir(), "marinara-mari-images-cli-"));
const originalEnv = { DATA_DIR: process.env.DATA_DIR, FILE_STORAGE_DIR: process.env.FILE_STORAGE_DIR };
process.env.DATA_DIR = root;
process.env.FILE_STORAGE_DIR = join(root, "storage");
process.env.LOG_LEVEL = "silent";
const skillsDir = join(import.meta.dirname, "../../../packages/server/src/assets/mari-skills");

const PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==",
  "base64",
);

// A local AUTOMATIC1111 stand-in that records what Marinara sent it. It answers as xAI too.
const sent: Array<{ prompt?: string; negative_prompt?: string; image?: { url: string } }> = [];
// Set by a test that answers in its own time; otherwise every request is answered at once.
let onImageRequest: ((answer: () => void, response: ServerResponse) => void) | null = null;
const imageServer = createServer((request, response) => {
  let body = "";
  request.on("data", (chunk) => (body += chunk));
  request.on("end", () => {
    if (body) sent.push(JSON.parse(body) as (typeof sent)[number]);
    const answer = () => {
      response.setHeader("content-type", "application/json");
      const picture = PNG.toString("base64");
      response.end(JSON.stringify({ images: [picture], data: [{ b64_json: picture }] }));
    };
    if (onImageRequest) onImageRequest(answer, response);
    else answer();
  });
});
await new Promise<void>((resolve) => imageServer.listen(0, "127.0.0.1", resolve));
const imageBaseUrl = `http://127.0.0.1:${(imageServer.address() as AddressInfo).port}`;

const requireServer = createRequire(new URL("../../../packages/server/package.json", import.meta.url));
const Fastify = requireServer("fastify");
const { getDB } = await import("../../../packages/server/src/db/connection.js");
const { galleryRoutes } = await import("../../../packages/server/src/routes/gallery.routes.js");
const { getMariDbService } = await import("../../../packages/server/src/services/mari-db/mari-db.service.js");
const { buildMariSystemPrompt, ProfessorMariWorkspaceService } =
  await import("../../../packages/server/src/services/professor-mari/workspace-agent.service.js");
const { createConnectionsStorage } =
  await import("../../../packages/server/src/services/storage/connections.storage.js");
const { createAppSettingsStorage } =
  await import("../../../packages/server/src/services/storage/app-settings.storage.js");
const { createChatsStorage } = await import("../../../packages/server/src/services/storage/chats.storage.js");
const { createCharactersStorage } = await import("../../../packages/server/src/services/storage/characters.storage.js");
const { apiConnections } = await import("../../../packages/server/src/db/schema/connections.js");
const { chats: chatRows } = await import("../../../packages/server/src/db/schema/chats.js");
const { characterImages, chatImages } = await import("../../../packages/server/src/db/schema/gallery.js");
const { changeManifest, previewLocation, writeManifest } =
  await import("../../../packages/server/src/services/mari-db/mari-preview-list.js");
const { createConnectionSchema } = await import("../../../packages/shared/dist/index.js");

const db = await getDB();
const app = Fastify();
app.decorate("db", db);
await app.register(galleryRoutes, { prefix: "/api/gallery" });

try {
  const mari = getMariDbService(db);
  const images = async (...args: string[]) => {
    const result = await mari.executeCli({ argv: ["images", ...args], sessionId: "mari-images-cli" });
    assert.equal(result.ok, true, `mari images ${args.join(" ")}\n${JSON.stringify(result)}`);
    return result.output as Record<string, unknown>;
  };
  const refused = async (...args: string[]) => {
    const result = await mari.executeCli({ argv: ["images", ...args], sessionId: "mari-images-cli" });
    assert.equal(result.ok, false, `mari images ${args.join(" ")} is refused`);
    return JSON.stringify(result);
  };
  // A default house profile with Avatar per-image tags, like the one that leaked into a real run.
  const longTags = Array.from({ length: 40 }, (_, index) => `house tag ${index}`).join(", ");
  await createAppSettingsStorage(db).set(
    "ui",
    JSON.stringify({
      imageStyleProfiles: {
        defaultProfileId: "house",
        profiles: [
          {
            id: "house",
            name: "House",
            baseStyle: "custom",
            promptMode: "hybrid",
            styleText: "",
            positiveTags: `house style, ${longTags}`,
            negativeTags: "blurry",
            subjectTags: { avatar: "portrait, upper body, dynamic pose" },
            rules: { dedupeStrength: "normal", preferTagsOverNarrative: false, preserveUserPhrases: true },
            builtIn: false,
          },
        ],
      },
    }),
  );
  // The connection has Local image defaults with a prompt and negative prefix, which the A1111 call adds too.
  const connections = createConnectionsStorage(db);
  const connection = (await connections.create(
    createConnectionSchema.parse({
      name: "Local A1111",
      provider: "image_generation",
      baseUrl: imageBaseUrl,
      imageService: "automatic1111",
    }),
  ))!;
  await connections.updateDefaultParameters(connection.id, {
    imageGeneration: {
      version: 1,
      service: "automatic1111",
      automatic1111: { promptPrefix: "connection prefix tag", negativePromptPrefix: "connection negative tag" },
    },
  });
  type Style = {
    mode: string;
    chosenBy?: string;
    profile?: { id: string };
    requestedPrompt: string;
    added?: Record<string, string>;
    dropped?: string[];
    note?: string;
  };
  type Generated = { asset: Record<string, unknown> & { url: string; filename: string }; style: Style; show: string };

  // 1. The URL a generated preview asset returns serves the image.
  const generated = (await images("generate", "--prompt", "a castle above a lake at dusk")) as {
    asset: { id: string; url: string; filename: string };
  };
  const served = await app.inject(generated.asset.url);
  assert.equal(served.statusCode, 200, `preview asset URL ${generated.asset.url} loads`);
  assert.deepEqual(served.rawPayload, PNG, "the URL serves the saved image");
  assert.equal((await app.inject(`${generated.asset.url}?w=320`)).statusCode, 200, "a thumbnail request loads too");

  // A file dropped into the folder that the manifest doesn't list stays unserved.
  writeFileSync(join(root, "gallery", "mari-images", "stray.png"), PNG);
  assert.equal((await app.inject("/api/gallery/file/mari-images/stray.png")).statusCode, 404, "unlisted file");
  assert.equal(
    (await app.inject("/api/gallery/file/mari-images/manifest.json")).statusCode,
    404,
    "the manifest is not an image",
  );
  assert.ok(readFileSync(join(root, "gallery", "mari-images", generated.asset.filename)).length > 0);

  // A connection that can't edit hands its edits to the one it names for reference pictures (#12129), and Mari is told.
  const textOnly = (await connections.create(
    createConnectionSchema.parse({
      name: "Text only",
      provider: "image_generation",
      baseUrl: `${imageBaseUrl}/v1`,
      model: "dall-e-3",
      imageService: "openai",
    }),
  ))!;
  const editAsked = ["--connection", textOnly.id, "--prompt", "a castle in snow", "--source", generated.asset.id];
  await refused("edit", ...editAsked);
  await connections.update(textOnly.id, { imageReferenceConnectionId: connection.id });
  const shown = (await images("connections", "--connection", textOnly.id)) as {
    capabilities: { canEdit: boolean };
    editsDrawnBy?: { id: string };
  };
  assert.deepEqual([shown.capabilities.canEdit, shown.editsDrawnBy?.id], [true, connection.id]);
  const edited = (await images("edit", ...editAsked)) as Generated;
  assert.equal(edited.asset.connectionId, connection.id, "the edit is recorded with the connection that drew it");
  await connections.remove(textOnly.id);

  // xAI takes the picture to change as a reference, so its connection edits too.
  const xai = (await connections.create(
    createConnectionSchema.parse({
      name: "xAI",
      provider: "image_generation",
      baseUrl: `${imageBaseUrl}/v1`,
      model: "grok-imagine-image",
      imageService: "xai",
      imageGenerationSource: "xai",
      apiKey: "fixture",
    }),
  ))!;
  await images("edit", "--connection", xai.id, "--prompt", "a castle in snow", "--source", generated.asset.id);
  assert.equal(sent.at(-1)!.image?.url, `data:image/png;base64,${PNG.toString("base64")}`, "xAI gets the picture");
  await connections.remove(xai.id);

  // 2. No flag: the prompt and negative reach the image model exactly as written, connection prefixes included.
  const scenery = "a castle above a lake at dusk, no characters";
  for (const flags of [[], ["--no-style"]]) {
    sent.length = 0;
    const plain = (await images(
      "generate",
      ...flags,
      "--kind",
      "avatar",
      "--prompt",
      scenery,
      "--negative",
      "text",
    )) as Generated;
    assert.equal(sent.at(-1)?.prompt, scenery, `${flags.join(" ") || "no flag"}: prompt sent as written`);
    assert.equal(sent.at(-1)?.negative_prompt, "text", `${flags.join(" ") || "no flag"}: negative sent as written`);
    assert.equal(plain.style.mode, "none");
    assert.equal(plain.asset.requestedPrompt, scenery, "the asset keeps the request");
    assert.equal(plain.asset.prompt, scenery);
    assert.equal(plain.asset.styleMode, "none");
    assert.equal(plain.show, `![avatar](${plain.asset.url})`, "the result says how to show the image");
  }

  // 3. --style: the default profile, its Avatar per-image tags and the connection prefix, all reported.
  sent.length = 0;
  const castle = scenery;
  const styled = (await images("generate", "--style", "--kind", "avatar", "--prompt", castle)) as Generated;
  const sentPrompt = sent.at(-1)?.prompt ?? "";
  for (const tag of ["house style", "upper body", "connection prefix tag", "castle"])
    assert.ok(sentPrompt.includes(tag), `--style sends "${tag}": ${sentPrompt}`);
  assert.ok(sent.at(-1)?.negative_prompt?.includes("blurry"), "profile negative tags apply");
  assert.equal(styled.style.mode, "profile");
  assert.equal(styled.style.profile?.id, "house");
  assert.equal(styled.style.chosenBy, "default");
  assert.equal(styled.style.requestedPrompt, castle);
  assert.equal(styled.style.added?.perImageTags, "portrait, upper body, dynamic pose", "per-image tags are reported");
  assert.equal(styled.style.added?.connectionPromptPrefix, "connection prefix tag");
  assert.equal(styled.asset.styleProfileId, "house");
  assert.equal(styled.asset.requestedPrompt, castle);
  assert.notEqual(styled.asset.prompt, castle, "the asset's prompt is what was sent");
  assert.equal(
    ((await images("generate", "--style", "default", "--prompt", scenery)) as Generated).style.profile?.id,
    "house",
  );

  // 3b. #9338: kind avatar distils a character prompt and the style block names what it dropped; illustration keeps
  // every tag and reports nothing dropped.
  const character =
    "priscilla barielle, re:zero kara hajimeru isekai seikatsu, 1girl, in her 20s, orange hair, red eyes, braided bangs, smug, 0.2::uncensored::, no text";
  const avatar = (await images("preview", "--style", "--kind", "avatar", "--prompt", character)) as { style: Style };
  assert.ok(avatar.style.dropped?.includes("priscilla barielle"), `avatar drops the name: ${avatar.style.dropped}`);
  assert.ok(!avatar.style.dropped?.includes("no text"), "a no-clause moved to the negative is not dropped");
  assert.match(avatar.style.note ?? "", /Kind avatar rewrote your prompt.*--kind illustration/);
  // Avatar distils a sentence starting "No glasses" into "avoid glasses" before moving it; still not a drop.
  const negated = (await images("preview", "--style", "--kind", "avatar", "--prompt", "red hair. No glasses")) as {
    style: Style;
  };
  assert.deepEqual(negated.style.dropped, [], `avatar no-clause is not dropped: ${negated.style.dropped}`);
  assert.equal(negated.style.note, undefined);
  const kept = (await images("preview", "--style", "--prompt", character)) as { style: Style };
  assert.deepEqual(kept.style.dropped, [], "illustration keeps every tag, weighted ones included");
  assert.equal(kept.style.note, undefined);
  // A closing period, and the compiler's other "move to the negative" phrasings, are not drops either.
  for (const prompt of [
    "red hair, smug.",
    "red hair, exclude text",
    "red hair, do not include watermark",
    "red hair, don't include logo",
    "1girl; solo; red hair",
  ]) {
    const result = (await images("preview", "--style", "--prompt", prompt)) as { style: Style };
    assert.deepEqual(result.style.dropped, [], `${prompt}: ${JSON.stringify(result.style)}`);
  }
  // A natural-language profile moves every item of "avoid hat, glasses" to the negative, not just the first.
  const avoidList = (await images(
    "preview",
    "--style",
    "realistic",
    "--prompt",
    "a woman reading in a garden. avoid hat, glasses",
  )) as { style: Style; negativePrompt?: string };
  assert.deepEqual(avoidList.style.dropped, [], JSON.stringify(avoidList.style));

  // 4. A chosen profile, by id or name; an unknown one, or both flags, is refused.
  sent.length = 0;
  const off = (await images("generate", "--style", "off", "--kind", "avatar", "--prompt", scenery)) as Generated;
  assert.equal(off.style.chosenBy, "flag");
  assert.equal(off.style.profile?.id, "off");
  assert.ok(!(sent.at(-1)?.prompt ?? "").includes("upper body"), "the Off profile adds no per-image tags");
  assert.equal(
    ((await images("preview", "--style", "House", "--prompt", scenery)) as { style: Style }).style.profile?.id,
    "house",
  );
  assert.match(await refused("generate", "--style", "nope", "--prompt", scenery), /Style profile not found: nope/);
  assert.match(
    await refused("generate", "--style", "off", "--no-style", "--prompt", scenery),
    /either --style or --no-style/,
  );

  // 5. styles: a short list, then one profile in full.
  const list = (await images("styles")) as {
    defaultProfileId: string;
    profiles: Array<{ id: string; isDefault?: boolean; positiveTags: string; perImageTags?: unknown }>;
  };
  assert.equal(list.defaultProfileId, "house");
  const house = list.profiles.find((profile) => profile.id === "house");
  assert.equal(house?.isDefault, true);
  assert.ok(house!.positiveTags.length <= 160, "long tags are cut in the list");
  assert.equal(house?.perImageTags, undefined, "the list leaves per-image tags out");
  assert.ok(
    list.profiles.some((profile) => profile.id === "off"),
    "built-in profiles are listed",
  );
  const full = (await images("styles", "house")) as { perImageTags: Record<string, string>; positiveTags: string };
  assert.equal(full.perImageTags.avatar, "portrait, upper body, dynamic pose");
  assert.ok(full.positiveTags.endsWith("house tag 39"), "the full profile is not cut");

  // 5b. #9342 look: the pictures ride on `images` (scaled to fit 1024, or 512 with --detail low), the output only
  // names them, transparency survives, an app URL resolves like --source, and bad calls are refused whole.
  const look = async (...args: string[]) => {
    const result = await mari.executeCli({ argv: ["images", ...args], sessionId: "mari-images-cli" });
    assert.equal(result.ok, true, `mari images ${args.join(" ")}\n${JSON.stringify(result).slice(0, 2000)}`);
    return result as typeof result & { images: string[]; output: { looked: Array<Record<string, unknown>> } };
  };
  const { getSharp } = await import("../../../packages/server/src/services/image/sharp-runtime.js");
  const sharp = await getSharp();
  const wide = await sharp({ create: { width: 2000, height: 1000, channels: 3, background: "#3366aa" } })
    .png()
    .toBuffer();
  const wideUrl = `data:image/png;base64,${wide.toString("base64")}`;
  const seen = await look("look", wideUrl, generated.asset.id);
  assert.equal(seen.images.length, 2);
  assert.match(seen.images[0]!, /^data:image\/jpeg;base64,/, "an opaque picture goes out as JPEG");
  const sentMeta = await sharp(Buffer.from(seen.images[0]!.split(",")[1]!, "base64")).metadata();
  assert.deepEqual([sentMeta.width, sentMeta.height], [1024, 512], "scaled to fit 1024 on the long side");
  assert.deepEqual(seen.output.looked[0], {
    image: 1,
    ref: "data-url",
    label: "data-url",
    original: "2000x1000",
    sent: "1024x512",
    bytes: Buffer.from(seen.images[0]!.split(",")[1]!, "base64").length,
    sizeLimited: false,
    transparency: { present: false, partial: false, previewBackground: null },
  });
  assert.equal(seen.output.looked[1]!.label, `asset:${generated.asset.id}`);
  // Small pictures (stickers, weather sprites) are enlarged so their outlines and edge colours can be judged.
  assert.equal(seen.output.looked[1]!.sent, "384x384", "a tiny picture is shown enlarged");
  assert.ok(!JSON.stringify(seen.output).includes("base64,"), "the text output never carries pixels");
  const low = await look("view", wideUrl, "--detail", "low");
  assert.equal(low.output.looked[0]!.sent, "512x256", "view is look, --detail low fits 512");
  const transparent = await sharp({
    create: { width: 10, height: 10, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } },
  })
    .png()
    .toBuffer();
  const backgroundsDir = join(root, "backgrounds");
  mkdirSync(backgroundsDir, { recursive: true });
  writeFileSync(join(backgroundsDir, "glass.png"), transparent);
  const alpha = await look("look", "/api/backgrounds/file/glass.png");
  assert.match(alpha.images[0]!, /^data:image\/jpeg;base64,/, "transparent previews are compact JPEGs too");
  assert.deepEqual(alpha.output.looked[0]!.transparency, {
    present: true,
    partial: false,
    previewBackground: "checkerboard",
  });
  assert.equal(alpha.output.looked[0]!.label, "background:glass.png");
  assert.deepEqual(readFileSync(join(backgroundsDir, "glass.png")), transparent, "the original alpha stays intact");

  // Fully opaque RGBA must use JPEG; detailed pictures must fit the byte budget after resizing/compression.
  let seed = 19;
  const noise = Buffer.alloc(832 * 1216 * 4);
  for (let offset = 0; offset < noise.length; offset += 4) {
    for (let channel = 0; channel < 3; channel++) {
      seed ^= seed << 13;
      seed ^= seed >>> 17;
      seed ^= seed << 5;
      noise[offset + channel] = seed & 255;
    }
    noise[offset + 3] = 255;
  }
  const detailed = await sharp(noise, { raw: { width: 832, height: 1216, channels: 4 } })
    .png()
    .toBuffer();
  writeFileSync(join(backgroundsDir, "detailed.png"), detailed);
  const bounded = await look("look", "/api/backgrounds/file/detailed.png", "/api/backgrounds/file/detailed.png");
  for (const [index, preview] of bounded.images.entries()) {
    assert.match(preview, /^data:image\/jpeg;base64,/);
    const bytes = Buffer.from(preview.split(",")[1]!, "base64");
    assert.ok(bytes.length <= 256 * 1024, `preview uses ${bytes.length} bytes`);
    assert.equal(bounded.output.looked[index]!.bytes, bytes.length);
    assert.equal(bounded.output.looked[index]!.sizeLimited, true);
    assert.deepEqual(bounded.output.looked[index]!.transparency, {
      present: false,
      partial: false,
      previewBackground: null,
    });
  }

  // Binary alpha and partial alpha are different facts. The checkerboard is visible only behind transparent pixels.
  const rgba = Buffer.alloc(64 * 32 * 4);
  for (let y = 0; y < 32; y++) {
    for (let x = 0; x < 64; x++) {
      const at = (y * 64 + x) * 4;
      rgba[at] = 255;
      rgba[at + 3] = x < 32 ? 0 : x < 48 ? 128 : 255;
    }
  }
  const mixed = await sharp(rgba, { raw: { width: 64, height: 32, channels: 4 } })
    .png()
    .toBuffer();
  writeFileSync(join(backgroundsDir, "mixed.png"), mixed);
  const mixedLook = await look("look", "/api/backgrounds/file/mixed.png");
  assert.deepEqual(mixedLook.output.looked[0]!.transparency, {
    present: true,
    partial: true,
    previewBackground: "checkerboard",
  });
  assert.match(JSON.stringify(mixedLook.output), /checkerboard.*transparen/i, "explain the preview background");
  // The 64x32 picture is small, so it is sent enlarged (b6e7dbb4f); read it in the sent picture's own pixels.
  assert.equal(mixedLook.output.looked[0]!.sent, "384x192");
  const { data: pixels, info: sentInfo } = await sharp(Buffer.from(mixedLook.images[0]!.split(",")[1]!, "base64"))
    .removeAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  const pixel = (x: number, y: number) => {
    const at = (y * sentInfo.width + x) * 3;
    return [...pixels.subarray(at, at + 3)];
  };
  // Source columns 0-31 are clear, 32-47 half see-through, 48-63 opaque red; enlarged 6x with 16 px checks.
  assert.ok(Math.abs(pixel(8, 8)[0]! - pixel(24, 8)[0]!) > 30, "transparent area shows alternating checks");
  assert.ok(pixel(336, 8)[0]! > 240 && pixel(336, 8)[1]! < 20, "opaque red survives compositing");
  assert.ok(pixel(240, 8)[0]! > pixel(240, 8)[1]! + 60, "partial red blends over the checks");
  const byTarget = await look("look", "--target", "asset", "--asset", generated.asset.id);
  assert.equal(byTarget.images.length, 1, "--target asset --asset names one picture, not two");
  assert.match(await refused("look"), /Usage: mari images look/);
  assert.match(await refused("look", "a", "b", "c", "d", "e"), /at most 4 images/);
  assert.match(await refused("look", wideUrl, "--detail", "huge"), /--detail takes low or high/);
  const partlyBad = await mari.executeCli({ argv: ["images", "look", wideUrl, "no-such-asset.png"], sessionId: "x" });
  assert.equal(partlyBad.ok, false, "one bad ref fails the whole call");
  assert.equal(partlyBad.images, undefined, "a failed look sends no pictures");

  // 6. Every subcommand and flag a handbook or Mari's system prompt uses with `mari images` is in the help text, so the
  // two cannot drift apart (as #9326 checks for app_data arguments).
  const help = String(await images("help"));
  const sources = [
    ...readdirSync(skillsDir)
      .filter((name) => name.endsWith(".md"))
      .map((name) => ({ name, text: readFileSync(join(skillsDir, name), "utf8") })),
    { name: "Mari's system prompt", text: buildMariSystemPrompt() },
  ];
  const undocumented: string[] = [];
  let examples = 0;
  for (const { name, text } of sources) {
    for (const match of text.matchAll(/`mari images ([^`]+)`/g)) {
      examples += 1;
      const command = match[1]!;
      const sub = command.split(/\s+/)[0]!;
      if (/^[a-z]/.test(sub) && !new RegExp(`\\b${sub}\\b`).test(help)) undocumented.push(`${name}: ${sub}`);
      for (const flag of command.match(/--[a-z][a-z-]*/g) ?? []) {
        if (!help.includes(flag)) undocumented.push(`${name}: ${flag}`);
      }
    }
  }
  assert.ok(examples >= 10, `found mari images examples in the handbooks (${examples})`);
  assert.deepEqual(undocumented, [], "handbook mari images examples use only documented subcommands and flags");

  // 7. #11446: Stop, and two changes of the preview list at once. What is on disk is compared with what the manifest
  // lists, so a preview that is only in one of them shows too.
  const previews = () => {
    const dir = join(root, "gallery", "mari-images");
    const manifest = JSON.parse(readFileSync(join(dir, "manifest.json"), "utf8")) as Array<{ id: string }>;
    return { listed: manifest.map((asset) => asset.id), files: readdirSync(dir).sort() };
  };

  // One run of hers that makes a picture. `stop` is what POST /abort calls.
  await createAppSettingsStorage(db).set("mari-runtime", "classic");
  const chats = createChatsStorage(db);
  const runPicture = async (prompt: string, onEvent: (event: { type: string }, stop: () => void) => void) => {
    const chat = (await chats.create({ name: prompt, mode: "conversation", characterIds: [] } as never))!;
    const service = new ProfessorMariWorkspaceService({ db } as never);
    const stop = () => void service.abort();
    let rounds = 0;
    Object.assign(service, {
      ensureMariCliShim: async () => {},
      resolveConnection: async () => ({
        id: "text",
        name: "Text",
        provider: "custom",
        model: "test",
        maxContext: 8192,
      }),
      resolvePermissionsMode: async () => ({ mode: "auto", defaultMode: "auto", source: "chat" }),
      buildPromptMessages: async () => ({ messages: [{ role: "user", content: prompt }], manualApprovalArmed: false }),
      baseChatOptions: () => ({ model: "test" }),
      chatCompleteWorkspace: async () => {
        rounds += 1;
        const command = { name: "bash", arguments: { command: `mari images generate --prompt "${prompt}"` } };
        const frame = rounds === 1 ? { say: "", commands: [command], stop: false } : { say: "Done.", stop: true };
        return { content: JSON.stringify(frame), toolCalls: [], finishReason: "stop" };
      },
    });
    const ended = service.prompt({ chatId: chat.id, text: prompt, onEvent: (event) => onEvent(event, stop) });
    // Her saved reply, with the steps she took.
    const reply = ended.then(async () => {
      assert.equal(rounds, 1, "a stopped run asks the model for nothing more");
      return (await chats.listMessages(chat.id)).find((message) => message.role === "assistant")!;
    });
    return { stop, reply };
  };

  // 8. #11723: an id that starts with dashes is no flag, as a word and as a flag's value. Every command that takes an
  // id runs with each kind, on a card, a persona, a lorebook, a chat, a connection and a picture that have it.
  const IDS = ["a", "-", "_", "--", "--_-__", "---_-"].map((start) => start.padEnd(21, "4fyavX3Sg0WziKwPBRD0"));
  const persona = (id: string) => `${id.slice(0, -1)}p`;
  const cards = createCharactersStorage(db);
  const at = "2026-01-01T00:00:00.000Z";
  for (const id of IDS) {
    const { id: _connection, ...sameConnection } = (await db.select().from(apiConnections))[0]!;
    await db.insert(apiConnections).values({ ...sameConnection, id, name: `Connection ${id}` });
    for (const [group, record] of [
      ["characters", id],
      ["personas", persona(id)],
      ["lorebooks", id],
    ] as const) {
      const argv = [group, "create", "--name", "Fixture", `--id=${record}`, "--apply"];
      assert.equal((await mari.executeCli({ argv })).ok, true, argv.join(" "));
    }
    await db.insert(chatRows).values({ id, name: "Fixture", mode: "roleplay", createdAt: at, updatedAt: at });
    await db.insert(chatImages).values({ id, chatId: id, filePath: `${id}/a.png`, createdAt: at });
    await db.insert(characterImages).values({ id, characterId: id, filePath: `characters/${id}/a.png`, createdAt: at });
    const filename = `mari-${id}.png`;
    writeFileSync(join(root, "gallery", "mari-images", filename), PNG);
    await changeManifest(async (assets) =>
      writeManifest([...assets, { ...assets[0]!, ...previewLocation(filename), id, filename }]),
    );
  }
  const addressed = (name: string, argv: (id: string) => string[], reads: (output: string, id: string) => unknown) => ({
    name: `mari images ${name}`,
    run: async () => {
      const missed: string[] = [];
      for (const id of IDS) {
        const result = await mari.executeCli({ argv: ["images", ...argv(id)] });
        const output = JSON.stringify(result.output ?? null);
        if (!result.ok || !(await reads(output, id))) missed.push(`${id}: ${(result.error ?? output).slice(0, 160)}`);
      }
      assert.deepEqual(missed, [], name);
    },
  });
  /** A command that changes something: without --apply it only names the record, with --apply it changes it. */
  const changes = (name: string, argv: (id: string) => string[], changed: (id: string) => Promise<unknown>) => [
    addressed(
      name,
      argv,
      async (output, id) =>
        output.includes('"previewOnly":true') && output.includes(id.slice(0, -1)) && !(await changed(id)),
    ),
    addressed(
      `${name} --apply`,
      (id) => [...argv(id), "--apply"],
      (_output, id) => changed(id),
    ),
  ];
  const listedIn = async (subject: string, flag: string, id: string) =>
    (await images("list", subject, `${flag}=${id}`)) as unknown as unknown[];
  const cardAvatar = async (id: string) => (await cards.getById(id))?.avatarPath;
  const personaAvatar = async (id: string) => (await cards.getPersona(persona(id)))?.avatarPath;
  const bookImage = async (id: string) =>
    ((await mari.executeCli({ argv: ["db", "get", "--", "lorebooks", id] })).output as Record<string, unknown>)
      .imagePath;
  const assign = (id: string, target: string, ...words: string[]) => [
    "assign",
    ...["--asset", id, "--target", target, ...words],
  ];
  const clear = (target: string, ...words: string[]) => ["delete", "--target", target, ...words];
  const withEveryId = [
    addressed(
      "get <id>",
      (id) => ["get", id],
      (output, id) => output.includes(`"id":"${id}"`),
    ),
    addressed(
      "get --asset <id>",
      (id) => ["get", "--asset", id],
      (output, id) => output.includes(`"id":"${id}"`),
    ),
    addressed(
      "look <id> <id>",
      (id) => ["look", id, id],
      (output, id) => output.split(`asset:${id}`).length === 3,
    ),
    addressed(
      "look --asset <id>",
      (id) => ["look", "--asset", id],
      (output, id) => output.includes(`asset:${id}`),
    ),
    addressed(
      "connections --connection <id>",
      (id) => ["connections", "--connection", id],
      (output, id) => output.startsWith(`{"id":"${id}"`),
    ),
    addressed(
      "generate --connection <id> --target character-avatar --character <id>",
      (id) => [
        "generate",
        "--connection",
        id,
        "--target",
        "character-avatar",
        "--character",
        id,
        "--prompt",
        "a heron",
      ],
      (output, id) => output.includes(`"connectionId":"${id}"`) && output.includes(`"characterId":"${id}"`),
    ),
    addressed(
      "preview --source <id> --target persona-avatar --persona <id>",
      (id) => [
        "preview",
        "--source",
        id,
        "--target",
        "persona-avatar",
        "--persona",
        persona(id),
        "--prompt",
        "a heron",
      ],
      (output, id) => output.includes(`asset:${id}`) && output.includes(`"personaId":"${persona(id)}"`),
    ),
    ...changes(
      "assign … character-avatar --character <id>",
      (id) => assign(id, "character-avatar", "--character", id),
      cardAvatar,
    ),
    ...changes(
      "assign … persona-avatar --persona <id>",
      (id) => assign(id, "persona-avatar", "--persona", persona(id)),
      personaAvatar,
    ),
    ...changes(
      "assign … lorebook-image --lorebook <id>",
      (id) => assign(id, "lorebook-image", "--lorebook", id),
      bookImage,
    ),
    ...changes(
      "assign … sprite --owner <id>",
      (id) => assign(id, "sprite", "--owner", id, "--expression", "happy"),
      async (id) => (await listedIn("sprites", "--owner", id)).length === 1,
    ),
    ...changes(
      "assign … chat-gallery --chat <id>",
      (id) => assign(id, "chat-gallery", "--chat", id),
      async (id) => (await listedIn("chat-gallery", "--chat", id)).length === 2,
    ),
    ...changes(
      "assign … character-gallery --character <id>",
      (id) => assign(id, "character-gallery", "--character", id),
      async (id) => (await listedIn("character-gallery", "--character", id)).length === 2,
    ),
    addressed(
      "list sprites --character <id>",
      (id) => ["list", "sprites", "--character", id],
      (output) => output.includes("happy"),
    ),
    addressed(
      "list chat-gallery --chat <id>",
      (id) => ["list", "chat-gallery", "--chat", id],
      (output, id) => output.includes(`"id":"${id}"`),
    ),
    addressed(
      "list character-gallery --character <id>",
      (id) => ["list", "character-gallery", "--character", id],
      (output, id) => output.includes(`"id":"${id}"`),
    ),
    ...changes(
      "delete character-avatar --character <id>",
      (id) => clear("character-avatar", "--character", id),
      async (id) => !(await cardAvatar(id)),
    ),
    ...changes(
      "delete persona-avatar --persona <id>",
      (id) => clear("persona-avatar", "--persona", persona(id)),
      async (id) => !(await personaAvatar(id)),
    ),
    ...changes(
      "delete lorebook-image --lorebook <id>",
      (id) => clear("lorebook-image", "--lorebook", id),
      async (id) => !(await bookImage(id)),
    ),
    ...changes(
      "delete sprite --owner <id>",
      (id) => clear("sprite", "--owner", id, "--expression", "happy"),
      async (id) => (await listedIn("sprites", "--owner", id)).length === 0,
    ),
    ...changes(
      "delete chat-gallery --chat <id> --image <id>",
      (id) => clear("chat-gallery", "--chat", id, "--image", id),
      async (id) => (await listedIn("chat-gallery", "--chat", id)).length === 1,
    ),
    ...changes(
      "delete character-gallery --character <id> --image <id>",
      (id) => clear("character-gallery", "--character", id, "--image", id),
      async (id) => (await listedIn("character-gallery", "--character", id)).length === 1,
    ),
    ...changes(
      "delete asset <id>",
      (id) => ["delete", "asset", id],
      async (id) => !previews().listed.includes(id),
    ),
  ];

  await runNamedCases([
    {
      name: "Stop before the request: the provider is never asked",
      run: async () => {
        sent.length = 0;
        for (const args of [
          ["generate", "--prompt", "a heron"],
          ["edit", "--prompt", "a heron", "--source", generated.asset.id],
        ]) {
          const result = await mari.executeCli({ argv: ["images", ...args], signal: AbortSignal.abort() });
          assert.equal(result.ok, false, `${args[0]} after Stop makes no picture`);
        }
        assert.equal(sent.length, 0, "no request reaches the provider after Stop");
      },
    },
    {
      name: "Stop while the provider draws: its request is cancelled and no preview is saved",
      run: async () => {
        const before = previews();
        sent.length = 0;
        let giveUp: ReturnType<typeof setTimeout> | undefined;
        const cancelled = new Promise<boolean>((resolve) => {
          onImageRequest = (answer, response) => {
            response.once("close", () => resolve(!response.writableEnded));
            run.stop();
            // Only a request that Stop does not cancel gets this far: its picture is then finished, as a provider would.
            giveUp = setTimeout(answer, 5_000);
          };
        });
        const run = await runPicture("a heron in the reeds", () => undefined);
        const requestCancelled = await cancelled;
        clearTimeout(giveUp);
        const reply = await run.reply;
        onImageRequest = null;
        assert.equal(requestCancelled, true, "Stop cancels the request to the image provider");
        assert.equal(sent.length, 1, "the picture is not asked for again");
        assert.deepEqual(previews(), before, "a stopped picture is neither saved nor listed");
        assert.match(reply.content, /cancelled/u, "her reply says the run was cancelled");
        assert.doesNotMatch(JSON.stringify(reply), /api\/gallery\/file/u, "and names no picture");
      },
    },
    {
      name: "Stop after the provider answered and before the save: no preview is saved",
      run: async () => {
        const before = previews();
        sent.length = 0;
        // The request stops listening for Stop once it has the answer. That is the moment this presses it.
        const stop = new AbortController();
        const stopListening = stop.signal.removeEventListener.bind(stop.signal);
        let answered = false;
        stop.signal.removeEventListener = (...args: Parameters<typeof stopListening>) => {
          stopListening(...args);
          if (answered) stop.abort();
        };
        onImageRequest = (answer) => {
          answered = true;
          answer();
        };
        const result = await mari.executeCli({
          argv: ["images", "generate", "--prompt", "a heron"],
          signal: stop.signal,
        });
        onImageRequest = null;
        assert.equal(sent.length, 1, "the provider answered this one");
        assert.deepEqual(previews(), before, "a picture that arrives after Stop is neither saved nor listed");
        assert.equal(stop.signal.aborted, true);
        assert.equal(result.ok, false, JSON.stringify(result));
      },
    },
    {
      name: "Stop after the save: the picture stays, and her cancelled reply keeps the step that names it",
      run: async () => {
        const before = previews();
        const run = await runPicture("a heron at dawn", (event, stop) => {
          if (event.type === "tool_end") stop();
        });
        const reply = await run.reply;
        const after = previews();
        assert.equal(after.listed.length, before.listed.length + 1, "Stop deletes no saved picture");
        const url = `/api/gallery/file/mari-images/mari-${after.listed[0]}.png`;
        assert.equal((await app.inject(url)).statusCode, 200, "it still loads");
        assert.match(reply.content, /cancelled/u);
        assert.ok(JSON.stringify(reply.extra).includes(url), "her work steps name the saved picture");
      },
    },
    {
      name: "two changes of the preview list at once both reach the manifest",
      run: async () => {
        // Each connection has its own key, so their requests run side by side. Both are answered together.
        const second = (await connections.create(
          createConnectionSchema.parse({
            name: "Second A1111",
            provider: "image_generation",
            baseUrl: imageBaseUrl,
            imageService: "automatic1111",
            apiKey: "another-account",
          }),
        ))!;
        const waiting: Array<() => void> = [];
        onImageRequest = (answer) => {
          waiting.push(answer);
          if (waiting.length === 2) for (const finish of waiting) finish();
        };
        const pair = (await Promise.all(
          [connection.id, second.id].map((id) => images("generate", "--connection", id, "--prompt", "two herons")),
        )) as Generated[];
        onImageRequest = null;
        const ids = pair.map((made) => String(made.asset.id));
        const listed = () => ids.filter((id) => previews().listed.includes(id));
        assert.deepEqual(listed(), ids, "both pictures saved at once are listed");
        for (const made of pair) assert.equal((await app.inject(made.asset.url)).statusCode, 200, "and both load");
        await Promise.all(ids.map((id) => images("delete", "--target", "asset", "--asset", id, "--apply")));
        assert.deepEqual(listed(), [], "both previews deleted at once leave the list");
      },
    },
    {
      name: "mari images: what an ordinary command line means did not move with #11723",
      run: async () => {
        const styleOf = async (...words: string[]) =>
          ((await images("preview", "--prompt", scenery, ...words)) as { style: Style }).style.mode;
        const off = await styleOf();
        const on = await styleOf("--style", "default");
        assert.notEqual(on, off);
        // --style may stand without a value, before a flag that is known or not.
        assert.equal(await styleOf("--style", "--kind", "avatar"), on);
        assert.equal(await styleOf("--style", "--quality", "high"), on);
        assert.equal(await styleOf("--no-style"), off);
        // An unknown flag is left out with the word after it, so it is no picture and no part of a name.
        const id = generated.asset.id;
        assert.equal((await look("look", id, "--size", "big", "--full")).images.length, 1);
        assert.equal((await images("styles", "house", "--full")).id, "house");
        assert.ok(JSON.stringify(await images("list", "--json", "assets")).includes(id));
        for (const words of [[], ["--reason", "tidy"], ["--force"]]) {
          const result = await mari.executeCli({ argv: ["images", "delete", "asset", id, ...words] });
          assert.equal(result.mode, "dry-run", words.join(" "));
        }
        assert.match(await refused("delete", "--apply", "--target", "--asset", id), /Missing --target/u);
        assert.match(String(await images("delete", "asset", id, "--apply", "--help")), /^Usage: mari images/u);
        assert.ok(previews().listed.includes(id));
      },
    },
    ...withEveryId,
  ]);

  console.log("mari images CLI regression passed.");
} finally {
  await app.close();
  await db._fileStore?.close?.();
  imageServer.close();
  for (const [key, value] of Object.entries(originalEnv)) {
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
  rmSync(root, { recursive: true, force: true });
}
