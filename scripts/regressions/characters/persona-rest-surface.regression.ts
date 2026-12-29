// Remaining persona REST contracts, independent of the persona storage layout.
// Fixtures are created through HTTP; filesystem assertions inspect only route-owned media.
import assert from "node:assert/strict";
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { basename, join } from "node:path";
import { runNamedCases } from "../fixtures/named-cases.js";

const dataDir = mkdtempSync(join(tmpdir(), "marinara-persona-rest-surface-"));
const envKeys = ["DATA_DIR", "FILE_STORAGE_DIR", "MARINARA_FILE_STORAGE_DIR", "NODE_ENV", "MARINARA_LITE"] as const;
const previousEnv = envKeys.map((key) => [key, process.env[key]] as const);
type Json = Record<string, any>;
let app: {
  close(): Promise<void>;
  ready(): Promise<unknown>;
  inject(options: Record<string, unknown>): Promise<any>;
} | null = null;

const ISO_TIMESTAMP = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/;
const ID = /^[A-Za-z0-9_-]{21}$/;
const png = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aU1cAAAAASUVORK5CYII=",
  "base64",
);
const personas = "/api/characters/personas";
const groups = "/api/characters/persona-groups";
const missing = "no-such-persona";

try {
  process.env.DATA_DIR = dataDir;
  process.env.FILE_STORAGE_DIR = join(dataDir, "file-storage");
  process.env.MARINARA_FILE_STORAGE_DIR = process.env.FILE_STORAGE_DIR;
  process.env.NODE_ENV = "test";
  process.env.MARINARA_LITE = "true";
  const { buildApp } = await import("../../../packages/server/src/app.js");
  const requireServer = createRequire(new URL("../../../packages/server/package.json", import.meta.url));
  const AdmZip = requireServer("adm-zip");
  app = await buildApp();
  await app.ready();

  async function request(method: string, url: string, status: number, payload?: unknown, headers?: Json) {
    const response = await app!.inject({ method, url, ...(payload === undefined ? {} : { payload }), headers });
    assert.equal(response.statusCode, status, `${method} ${url}: ${response.body}`);
    return response;
  }
  async function requestJson(method: string, url: string, payload?: unknown) {
    return (await request(method, url, 200, payload)).json();
  }
  async function error(method: string, url: string, status: number, message: string, payload?: unknown) {
    assert.deepEqual((await request(method, url, status, payload)).json(), { error: message });
  }
  // Same explicit multipart buffer approach as character-png-card-routes / avatar-models.
  async function upload(
    url: string,
    status = 200,
    filename: string | null = "pixel.png",
    bytes = png,
    fields: Record<string, string> = {},
  ) {
    const boundary = "----persona-rest-surface";
    const parts: Buffer[] = [];
    for (const [name, value] of Object.entries(fields)) {
      parts.push(Buffer.from(`--${boundary}\r\nContent-Disposition: form-data; name="${name}"\r\n\r\n${value}\r\n`));
    }
    if (filename !== null) {
      parts.push(
        Buffer.from(
          `--${boundary}\r\nContent-Disposition: form-data; name="file"; filename="${filename}"\r\nContent-Type: application/octet-stream\r\n\r\n`,
        ),
        bytes,
        Buffer.from("\r\n"),
      );
    }
    parts.push(Buffer.from(`--${boundary}--\r\n`));
    return request("POST", url, status, Buffer.concat(parts), {
      "content-type": `multipart/form-data; boundary=${boundary}`,
    });
  }
  function normalizeRecord(body: Json) {
    assert.match(body.id, ID);
    assert.match(body.createdAt, ISO_TIMESTAMP);
    assert.match(body.updatedAt, ISO_TIMESTAMP);
    return { ...body, id: "<id>", createdAt: "<createdAt>", updatedAt: "<updatedAt>" };
  }
  function personaBody(name: string): Json {
    return {
      cardFieldAlternatives: [],
      name,
      comment: "",
      creator: "",
      personaVersion: "1.0",
      versioningEnabled: true,
      creatorNotes: "",
      summary: "",
      mes_example: "",
      description: "",
      personality: "",
      scenario: "",
      backstory: "",
      appearance: "",
      imageAppearanceEnabled: false,
      imageAppearance: "",
      imageNegativeTags: "",
      wardrobe: { items: [] },
      avatarPath: null,
      characterSheetImageId: null,
      useCharacterSheetAsReference: false,
      avatarCrop: null,
      isActive: false,
      nameColor: "",
      dialogueColor: "",
      boxColor: "",
      trackerCardColors: { mode: "chat" },
      tags: [],
      savedStatusOptions: [],
      nameAliases: [],
    };
  }
  function assertPersona(actual: Json, expected: Json) {
    assert.deepEqual(normalizeRecord(actual), {
      ...expected,
      id: "<id>",
      createdAt: "<createdAt>",
      updatedAt: "<updatedAt>",
    });
  }
  async function create(name: string) {
    const body = await requestJson("POST", personas, { name });
    assertPersona(body, personaBody(name));
    return body;
  }
  const getPersona = (id: string) => requestJson("GET", `${personas}/${id}`);
  function avatarFile(body: Json, gallery = false) {
    const filename = basename(body.avatarPath);
    assert.match(
      body.avatarPath,
      gallery
        ? /^\/api\/avatars\/file\/persona-[A-Za-z0-9_-]{21}\.gallery64\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]{21}\.png$/
        : /^\/api\/avatars\/file\/persona-[A-Za-z0-9_-]{21}-\d{13}-[a-z0-9]{1,6}\.png$/,
    );
    const path = join(dataDir, "avatars", filename);
    assert.deepEqual(readFileSync(path), png);
    return path;
  }
  function galleryFile(image: Json, id: string) {
    assert.match(image.id, ID);
    const filename = image.filePath.split("/").pop()!;
    assert.match(filename, /^[A-Za-z0-9_-]{21}\.png$/);
    assert.equal(image.filePath, `personas/${id}/${filename}`);
    assert.equal(image.url, `${personas}/${id}/gallery/file/${filename}`);
    const path = join(dataDir, "gallery", "personas", id, filename);
    assert.deepEqual(readFileSync(path), png);
    return path;
  }
  function normalizeImage(image: Json, id: string) {
    galleryFile(image, id);
    assert.match(image.createdAt, ISO_TIMESTAMP);
    return {
      ...image,
      id: "<imageId>",
      personaId: "<personaId>",
      filePath: "<filePath>",
      url: "<url>",
      createdAt: "<createdAt>",
    };
  }
  const imageBody = {
    id: "<imageId>",
    personaId: "<personaId>",
    sourceChatImageId: null,
    variantGroupId: null,
    variantSelected: 0,
    variantHistoryRecovered: 0,
    filePath: "<filePath>",
    prompt: "",
    generation: null,
    provider: "",
    model: "",
    width: null,
    height: null,
    customKind: null,
    customName: null,
    description: null,
    createdAt: "<createdAt>",
    url: "<url>",
  };
  async function assertGroup(body: Json, name: string, description = "", ids: string[] = []) {
    assert.deepEqual(normalizeRecord(body), {
      id: "<id>",
      name,
      description,
      personaIds: JSON.stringify(ids),
      // ui/kolacheee: folders carry an icon colour and a cover picture.
      color: null,
      cover: null,
      // Nested folders (#10402): a group at the top level has no parent.
      parentId: null,
      createdAt: "<createdAt>",
      updatedAt: "<updatedAt>",
    });
  }

  await runNamedCases([
    // --- Retired selection and card-field chats
    {
      name: "retired active persona and chat choices",
      async run() {
        assert.equal((await request("GET", `${personas}/active`, 200)).body, "null");
        const owner = await create("Chat persona");
        for (const id of [owner.id, missing]) {
          await error(
            "PUT",
            `${personas}/${id}/activate`,
            410,
            "Global active personas have been retired. Select a persona in the chat instead.",
          );
        }
        assert.equal((await request("GET", `${personas}/active`, 200)).body, "null");
        assert.deepEqual(await getPersona(owner.id), owner);
        assert.deepEqual(await requestJson("GET", `${personas}/${owner.id}/card-field-chats`), []);
        await error("GET", `${personas}/${missing}/card-field-chats`, 404, "Persona not found");
        const z = await requestJson("POST", "/api/chats", { name: "Zebra", mode: "roleplay", personaId: owner.id });
        const a = await requestJson("POST", "/api/chats", { name: "Alpha", mode: "roleplay", personaId: owner.id });
        await requestJson("POST", "/api/chats", { name: "Unrelated", mode: "roleplay" });
        assert.match(a.id, ID);
        assert.match(z.id, ID);
        assert.deepEqual(await requestJson("GET", `${personas}/${owner.id}/card-field-chats`), [
          { id: a.id, name: "Alpha" },
          { id: z.id, name: "Zebra" },
        ]);
      },
    },

    // --- Avatar JSON upload (this handler does not accept multipart)
    {
      name: "avatar upload, validation, clear and retained file",
      async run() {
        const owner = await create("Avatar persona");
        const url = `${personas}/${owner.id}/avatar`;
        await error("POST", url, 400, "No avatar data", {});
        await error("POST", url, 400, "Unsupported or invalid avatar image", { avatar: "not-an-image" });
        await error("POST", `${personas}/${missing}/avatar`, 404, "Persona not found", {
          avatar: png.toString("base64"),
        });
        await error("DELETE", `${personas}/${missing}/avatar`, 404, "Persona not found");
        await requestJson("PATCH", `${personas}/${owner.id}`, {
          avatarCrop: { srcX: 0, srcY: 0, srcWidth: 0.5, srcHeight: 0.5 },
        });
        const updated = await requestJson("POST", url, { avatar: `data:image/png;base64,${png.toString("base64")}` });
        const file = avatarFile(updated);
        assertPersona(updated, { ...personaBody(owner.name), personaVersion: "1.0", avatarPath: updated.avatarPath });
        assert.deepEqual(await getPersona(owner.id), updated);
        const cleared = await requestJson("DELETE", url);
        assertPersona(cleared, { ...personaBody(owner.name), personaVersion: "1.0" });
        assert.deepEqual(await getPersona(owner.id), cleared);
        // Current contract: clearing keeps bytes for frozen chat identities / version references.
        assert.deepEqual(readFileSync(file), png);
      },
    },

    // --- Gallery images, serving, promotion to avatar, and deletion
    {
      name: "gallery image lifecycle and ownership checks",
      async run() {
        const owner = await create("Gallery persona");
        const other = await create("Other gallery persona");
        const base = `${personas}/${owner.id}/gallery`;
        assert.deepEqual(await requestJson("GET", base), []);
        await error("GET", `${personas}/${missing}/gallery`, 404, "Persona not found");
        assert.deepEqual((await upload(`${personas}/${missing}/gallery/upload`, 404)).json(), {
          error: "Persona not found",
        });
        assert.deepEqual((await upload(`${base}/upload`, 400, null)).json(), { error: "No file uploaded" });
        assert.deepEqual((await upload(`${base}/upload`, 400, "pixel.txt")).json(), {
          error: "Unsupported file type: .txt",
        });
        assert.deepEqual((await upload(`${base}/upload`, 400, "bad.png", Buffer.from("not an image"))).json(), {
          error: "Unsupported or invalid image",
        });
        assert.deepEqual((await upload(`${base}/upload`, 400, "pixel.png", png, { generation: "{}" })).json(), {
          error: "Invalid image generation metadata",
        });
        const image = (
          await upload(`${base}/upload`, 200, "pixel.png", png, {
            prompt: "A pixel",
            provider: "upload",
            model: "fixture",
            width: "1",
            height: "1",
          })
        ).json();
        const expected = { ...imageBody, prompt: "A pixel", provider: "upload", model: "fixture", width: 1, height: 1 };
        assert.deepEqual(normalizeImage(image, owner.id), expected);
        const file = galleryFile(image, owner.id);
        assert.deepEqual(
          (await requestJson("GET", base)).map((row: Json) => normalizeImage(row, owner.id)),
          [{ ...expected, hasCleanUpOriginal: false }],
        );
        const served = await request("GET", image.url, 200);
        assert.match(served.headers["content-type"], /^image\/png/);
        assert.deepEqual(served.rawPayload, png);
        await error("GET", `${base}/file/missing.png`, 404, "Not found");
        await error("GET", `${personas}/${missing}/gallery/file/missing.png`, 404, "Not found");
        await error("GET", `${base}/file/bad%5Cpath.png`, 400, "Invalid path");
        for (const [id, imageId] of [
          [owner.id, "missing-image"],
          [other.id, image.id],
        ]) {
          await error("POST", `${personas}/${id}/gallery/${imageId}/avatar`, 404, "Gallery image not found");
          await error("DELETE", `${personas}/${id}/gallery/${imageId}`, 404, "Not found");
        }
        await requestJson("PATCH", `${personas}/${owner.id}`, {
          avatarCrop: { srcX: 0, srcY: 0, srcWidth: 0.5, srcHeight: 0.5 },
        });
        const promoted = await requestJson("POST", `${base}/${image.id}/avatar`);
        avatarFile(promoted, true);
        assertPersona(promoted, { ...personaBody(owner.name), personaVersion: "1.0", avatarPath: promoted.avatarPath });
        assert.deepEqual(await getPersona(owner.id), promoted);
        const sheet = await requestJson("PATCH", `${personas}/${owner.id}`, {
          characterSheetImageId: image.id,
          useCharacterSheetAsReference: true,
        });
        assert.equal(sheet.characterSheetImageId, image.id);
        assert.equal(sheet.useCharacterSheetAsReference, true);
        assert.deepEqual(await requestJson("DELETE", `${base}/${image.id}`), { success: true });
        assert.equal(existsSync(file), false);
        assert.deepEqual(await requestJson("GET", base), []);
        await error("GET", image.url, 404, "Not found");
        await error("DELETE", `${base}/${image.id}`, 404, "Not found");
        const after = await getPersona(owner.id);
        // Gallery deletion clears sheet references without taking another version snapshot.
        assertPersona(after, { ...personaBody(owner.name), personaVersion: "1.0", avatarPath: promoted.avatarPath });
        // The avatar is an independent copy; removing its source image does not remove it.
        avatarFile(after, true);
        assert.deepEqual(await requestJson("GET", `${personas}/${other.id}/gallery`), []);
      },
    },

    // --- Clips: validation and missing Calls provider; gallery videos need no decoder
    {
      name: "clip validation and gallery video upload/list/delete",
      async run() {
        const owner = await create("Video persona");
        const base = `${personas}/${owner.id}/gallery`;
        const empty = { clips: [], callVideoGenerating: false };
        assert.deepEqual(await requestJson("GET", `${base}/clips`), empty);
        await error("GET", `${personas}/${missing}/gallery/clips`, 404, "Persona not found");
        for (const kind of ["clips", "videos"]) {
          assert.deepEqual((await upload(`${personas}/${missing}/gallery/${kind}/upload`, 404)).json(), {
            error: "Persona not found",
          });
          assert.deepEqual((await upload(`${base}/${kind}/upload`, 400, null)).json(), { error: "No file uploaded" });
        }
        assert.deepEqual((await upload(`${base}/clips/upload`, 400)).json(), {
          error: "Video call clips must be MP4 files.",
        });
        assert.deepEqual((await upload(`${base}/clips/upload`, 400, "clip.mp4", png, { kind: "invalid" })).json(), {
          error: "Invalid call clip kind",
        });
        // Calls is an optional agent package, absent in this isolated buildApp harness.
        assert.deepEqual((await upload(`${base}/clips/upload`, 500, "clip.mp4")).json(), {
          error: "Internal Server Error",
        });
        assert.deepEqual((await upload(`${base}/videos/upload`, 400)).json(), {
          error: "Unsupported video type: .png",
        });
        for (const [clip, status, message] of [
          ["unknown", 400, "Unsupported clip type"],
          ["call:invalid", 400, "Invalid call clip kind"],
          ["custom-call:x", 400, "Invalid custom clip id"],
          ["uploaded:missing", 404, "Clip not found"],
          ["scene:", 400, "Invalid scene clip id"],
          ["scene:missing", 404, "Clip not found"],
          ["custom-call:missing", 500, "Internal Server Error"],
          ["call:idle", 500, "Internal Server Error"],
        ] as const)
          await error("DELETE", `${base}/clips/${clip}`, status, message);
        await error("DELETE", `${personas}/${missing}/gallery/clips/uploaded:missing`, 404, "Persona not found");
        // The current upload handler accepts extension alone, without decoding the bytes.
        const videoBytes = Buffer.from("not a decodable video");
        const clip = (await upload(`${base}/videos/upload`, 200, "Sample clip.mp4", videoBytes)).json();
        assert.match(clip.id, /^uploaded:[A-Za-z0-9_-]{21}$/);
        assert.match(clip.createdAt, ISO_TIMESTAMP);
        assert.equal(clip.updatedAt, clip.createdAt);
        const videoId = clip.id.slice("uploaded:".length);
        assert.equal(clip.url, `${base}/videos/file/${videoId}.mp4`);
        const normalized = {
          ...clip,
          id: "<clipId>",
          url: "<url>",
          createdAt: "<createdAt>",
          updatedAt: "<updatedAt>",
        };
        assert.deepEqual(normalized, {
          id: "<clipId>",
          source: "uploaded-video",
          label: "Sample clip",
          prompt: "",
          status: "ready",
          url: "<url>",
          createdAt: "<createdAt>",
          updatedAt: "<updatedAt>",
          origin: "uploaded",
          durationSeconds: null,
          trimStartSeconds: null,
          trimEndSeconds: null,
          aspectRatio: "video",
          provider: "upload",
          model: "",
          chatId: null,
          chatName: null,
          clipKind: null,
        });
        const path = join(dataDir, "gallery", "persona-videos", owner.id, `${videoId}.mp4`);
        assert.deepEqual(readFileSync(path), videoBytes);
        assert.deepEqual(await requestJson("GET", `${base}/clips`), { clips: [clip], callVideoGenerating: false });
        await error("GET", clip.url, 404, "Not found");
        assert.deepEqual(await requestJson("DELETE", `${base}/clips/${clip.id}`), { success: true });
        assert.equal(existsSync(path), false);
        assert.deepEqual(await requestJson("GET", `${base}/clips`), empty);
        await error("DELETE", `${base}/clips/${clip.id}`, 404, "Clip not found");
      },
    },

    // --- Single native/compatible exports and ZIP entry envelopes
    {
      name: "persona exports and bulk ZIP entries",
      async run() {
        const owner = await create("Export Persona");
        const twin = await create("Export Persona");
        const base = `${personas}/${owner.id}`;
        async function normalizeExport(body: Json, format: string) {
          assert.equal(Object.hasOwn(body, "id"), false);
          if (format === "compatible") {
            assert.match(body.extensions.marinara.exportedAt, ISO_TIMESTAMP);
            return { ...body, extensions: { marinara: { ...body.extensions.marinara, exportedAt: "<exportedAt>" } } };
          }
          assert.match(body.exportedAt, ISO_TIMESTAMP);
          assert.equal(Object.hasOwn(body.data, "id"), false);
          assert.match(body.data.metadata.createdAt, ISO_TIMESTAMP);
          assert.match(body.data.metadata.updatedAt, ISO_TIMESTAMP);
          return {
            ...body,
            exportedAt: "<exportedAt>",
            data: { ...body.data, metadata: { createdAt: "<createdAt>", updatedAt: "<updatedAt>" } },
          };
        }
        // Export fields are the legacy portable shape, including serialized JSON fields.
        const portable = {
          name: owner.name,
          description: "",
          comment: "",
          personality: "",
          scenario: "",
          backstory: "",
          appearance: "",
          imageAppearanceEnabled: false,
          imageAppearance: "",
          imageNegativeTags: "",
          creator: "",
          creatorNotes: "",
          personaVersion: "1.0",
          versioningEnabled: true,
          summary: "",
          mes_example: "",
          nameColor: "",
          dialogueColor: "",
          boxColor: "",
          trackerCardColors: '{"mode":"chat"}',
          tags: "[]",
          savedStatusOptions: "[]",
          nameAliases: "[]",
          avatarCrop: "",
          personaStats: "",
          convoBehavior: "",
          cardFieldAlternatives: [],
          // An object, like a character card's, so its pictures travel with it (#10239).
          wardrobe: { items: [] },
          embedding: null,
        };
        const expected: Record<string, Json> = {
          compatible: {
            ...portable,
            extensions: { marinara: { exportedAt: "<exportedAt>", source: "Marinara Engine compatibility export" } },
          },
          native: {
            type: "marinara_persona",
            version: 1,
            exportedAt: "<exportedAt>",
            data: {
              ...portable,
              useCharacterSheetAsReference: "false",
              spriteCatalog: { version: 1, folders: [], sprites: {} },
              metadata: { createdAt: "<createdAt>", updatedAt: "<updatedAt>" },
            },
          },
        };
        for (const format of ["native", "compatible"]) {
          const response = await request("GET", `${base}/export?format=${format}`, 200);
          assert.match(response.headers["content-type"], /^application\/json/);
          assert.equal(
            response.headers["content-disposition"],
            `attachment; filename="Export%20Persona.${format === "native" ? "marinara.json" : "json"}"`,
          );
          assert.deepEqual(await normalizeExport(response.json(), format), expected[format]);
          await error("GET", `${personas}/${missing}/export?format=${format}`, 404, "Persona not found");
          const zip = await request("POST", `${personas}/export-bulk`, 200, {
            ids: [owner.id, missing, twin.id],
            format,
          });
          assert.equal(zip.headers["content-type"], "application/zip");
          assert.equal(
            zip.headers["content-disposition"],
            `attachment; filename="${format === "native" ? "marinara" : "compatible"}-personas.zip"`,
          );
          const entries = new AdmZip(zip.rawPayload).getEntries();
          const extension = format === "native" ? "marinara.json" : "json";
          assert.deepEqual(
            entries.map((entry: any) => entry.entryName).sort(),
            [`Export Persona.${extension}`, `Export Persona (2).${extension}`].sort(),
          );
          for (const entry of entries)
            assert.deepEqual(
              await normalizeExport(JSON.parse(entry.getData().toString("utf8")), format),
              expected[format],
            );
        }
        assert.deepEqual(await normalizeExport(await requestJson("GET", `${base}/export`), "native"), expected.native);
        for (const payload of [{}, { ids: [] }, { ids: "wrong" }])
          await error("POST", `${personas}/export-bulk`, 400, "ids array is required", payload);
        await error("POST", `${personas}/export-bulk`, 404, "No personas found for the provided ids", {
          ids: [missing],
        });
      },
    },

    {
      // #11940: a persona's tracker fields travel with every copy of the card, and a broken part loses only itself.
      name: "persona tracker fields survive export, import, duplicate and restore",
      async run() {
        const fields = [
          { name: "Injuries", value: "None", trackingNote: "Only what still hurts." },
          { name: "Oath", value: "" },
        ];
        const owner = await requestJson("POST", personas, {
          name: "Tracked persona",
          trackerCustomFieldDefaults: [
            fields[0],
            { name: " Oath ", trackingNote: 7 },
            { value: "nameless" },
            { name: "oath", value: "twice" },
          ],
        });
        assert.deepEqual(owner.trackerCustomFieldDefaults, fields);
        const url = `${personas}/${owner.id}`;
        for (const format of ["native", "compatible"]) {
          const exported = await requestJson("GET", `${url}/export?format=${format}`);
          if (format === "compatible") {
            assert.deepEqual(exported.trackerCustomFieldDefaults, fields, format);
            continue;
          }
          const { id } = await requestJson("POST", "/api/import/marinara", exported);
          assert.deepEqual((await getPersona(id)).trackerCustomFieldDefaults, fields, format);
        }
        const copy = await requestJson("POST", `${url}/duplicate`);
        assert.deepEqual(copy.trackerCustomFieldDefaults, fields);

        const cleared = await requestJson("PATCH", url, { trackerCustomFieldDefaults: [] });
        assert.equal(Object.hasOwn(cleared, "trackerCustomFieldDefaults"), false);
        const saved = (await requestJson("GET", `${url}/versions`)).find((version: Json) => !version.isCurrent);
        const restored = await requestJson("POST", `${url}/versions/${saved.id}/restore`, {});
        assert.deepEqual(restored.trackerCustomFieldDefaults, fields);
      },
    },

    // --- Group CRUD and the current serialized membership contract
    {
      name: "persona group defaults, membership, validation and missing ids",
      async run() {
        assert.deepEqual(await requestJson("GET", `${groups}/list`), []);
        await error("GET", `${groups}/missing`, 404, "Persona group not found");
        assert.equal((await request("PATCH", `${groups}/missing`, 200, { name: "Missing" })).body, "null");
        assert.equal((await request("DELETE", `${groups}/missing`, 204)).body, "");
        const one = await create("Member one");
        const two = await create("Member two");
        const group = await requestJson("POST", groups, { name: "Party" });
        await assertGroup(group, "Party");
        assert.equal(group.createdAt, group.updatedAt);
        assert.deepEqual(await requestJson("GET", `${groups}/${group.id}`), group);
        assert.deepEqual(await requestJson("GET", `${groups}/list`), [group]);
        const updated = await requestJson("PATCH", `${groups}/${group.id}`, {
          name: "Travelers",
          description: "On the road",
          personaIds: [one.id, two.id],
        });
        await assertGroup(updated, "Travelers", "On the road", [one.id, two.id]);
        assert.equal(updated.createdAt, group.createdAt);
        const partial = await requestJson("PATCH", `${groups}/${group.id}`, { description: "At home" });
        await assertGroup(partial, "Travelers", "At home", [one.id, two.id]);
        assert.deepEqual(await requestJson("GET", `${groups}/${group.id}`), partial);
        assert.deepEqual(await requestJson("GET", `${groups}/list`), [partial]);
        const memberGroup = await requestJson("POST", groups, {
          name: "Members",
          description: "Created with members",
          personaIds: [two.id],
        });
        await assertGroup(memberGroup, "Members", "Created with members", [two.id]);
        for (const [method, url, payload, path, message] of [
          ["POST", groups, { name: "" }, "name", "Too small: expected string to have >=1 characters"],
          ["PATCH", `${groups}/${group.id}`, { name: "" }, "name", "Too small: expected string to have >=1 characters"],
          [
            "PATCH",
            `${groups}/${group.id}`,
            { personaIds: [123] },
            "personaIds.0",
            "Invalid input: expected string, received number",
          ],
        ] as const) {
          assert.deepEqual((await request(method, url, 400, payload)).json(), {
            error: "Validation Error",
            details: [{ path, message }],
          });
        }
        // No referential validation or deduplication is applied to group membership today.
        const loose = await requestJson("PATCH", `${groups}/${group.id}`, { personaIds: [one.id, one.id, missing] });
        await assertGroup(loose, "Travelers", "At home", [one.id, one.id, missing]);
        assert.equal((await request("DELETE", `${groups}/${group.id}`, 204)).body, "");
        await error("GET", `${groups}/${group.id}`, 404, "Persona group not found");
        assert.deepEqual(await requestJson("GET", `${groups}/list`), [memberGroup]);
        await request("DELETE", `${groups}/${memberGroup.id}`, 204);
        assert.deepEqual(await requestJson("GET", `${groups}/list`), []);
        assert.deepEqual(await getPersona(one.id), one);
        assert.deepEqual(await getPersona(two.id), two);
      },
    },

    // --- Library edges: persona routes answer only for persona-library cards (#10015 keeps this)
    {
      name: "persona routes do not answer for character cards; persona delete keeps its chats",
      async run() {
        const character = await requestJson("POST", "/api/characters", { data: { name: "Not a persona" } });
        assert.match(character.id, ID);
        const characterId = character.id;
        await error("GET", `${personas}/${characterId}`, 404, "Persona not found");
        await error("PATCH", `${personas}/${characterId}`, 404, "Persona not found", { description: "x" });
        await error("DELETE", `${personas}/${characterId}`, 404, "Persona not found");
        await error("GET", `${personas}/${characterId}/versions`, 404, "Persona not found");
        await error("GET", `${personas}/${characterId}/gallery`, 404, "Persona not found");
        await error("POST", `${personas}/${characterId}/avatar`, 404, "Persona not found", {
          avatar: png.toString("base64"),
        });
        assert.equal(
          (await requestJson("GET", `${personas}/list`)).some((row: Json) => row.id === characterId),
          false,
        );
        const stillThere = await requestJson("GET", `/api/characters/${characterId}`);
        assert.equal(JSON.parse(stillThere.data).name, "Not a persona");

        // Deleting a persona leaves the chats that played it untouched (only character delete prunes chats).
        const owner = await create("Played persona");
        const chat = await requestJson("POST", "/api/chats", { name: "Played", mode: "roleplay", personaId: owner.id });
        assert.equal((await request("DELETE", `${personas}/${owner.id}`, 204)).body, "");
        const after = await requestJson("GET", `/api/chats/${chat.id}`);
        assert.equal(after.id, chat.id);
        assert.equal(after.personaId, owner.id);
      },
    },

    // --- Persona deletion: media cleanup, gallery rows and group memberships
    {
      name: "persona delete removes owned media and memberships",
      async run() {
        await error("DELETE", `${personas}/${missing}`, 404, "Persona not found");
        await error("DELETE", `${personas}/bad%5Cid`, 400, "Invalid persona id");
        const owner = await create("Delete persona");
        const survivor = await create("Surviving persona");
        const group = await requestJson("POST", groups, {
          name: "Delete party",
          personaIds: [owner.id, survivor.id, owner.id],
        });
        const secondGroup = await requestJson("POST", groups, { name: "Only deleted", personaIds: [owner.id] });
        const uploaded = await requestJson("POST", `${personas}/${owner.id}/avatar`, {
          avatar: png.toString("base64"),
        });
        const avatar = avatarFile(uploaded);
        const image = (await upload(`${personas}/${owner.id}/gallery/upload`)).json();
        assert.deepEqual(normalizeImage(image, owner.id), imageBody);
        const file = galleryFile(image, owner.id);
        const modelUrl = `/api/avatar-models/persona/${owner.id}`;
        const config = await requestJson("PUT", modelUrl, { enabled: false });
        assert.equal(config.enabled, false);
        const modelDir = join(dataDir, "avatar-models", "persona", owner.id);
        assert.ok(readdirSync(modelDir).includes("avatar.json"));
        const model = await requestJson("GET", modelUrl);
        assert.deepEqual(model, config);
        const video = (await upload(`${personas}/${owner.id}/gallery/videos/upload`, 200, "leftover.mp4")).json();
        const videoDir = join(dataDir, "gallery", "persona-videos", owner.id);
        const videoFile = join(videoDir, basename(video.url));
        assert.deepEqual(readFileSync(videoFile), png);
        assert.equal((await request("DELETE", `${personas}/${owner.id}`, 204)).body, "");
        // Delete goes to Recently deleted (QC panel 7 p2-01); the media goes when it is removed for good.
        await requestJson("DELETE", `/api/library-trash/persona/${owner.id}`);
        await error("GET", `${personas}/${owner.id}`, 404, "Persona not found");
        assert.equal(
          (await requestJson("GET", `${personas}/list`)).some((row: Json) => row.id === owner.id),
          false,
        );
        await error("GET", `${personas}/${owner.id}/gallery`, 404, "Persona not found");
        await error("GET", image.url, 404, "Not found");
        await error("DELETE", `${personas}/${owner.id}/gallery/${image.id}`, 404, "Not found");
        assert.equal(existsSync(file), false);
        assert.equal(existsSync(join(dataDir, "gallery", "personas", owner.id)), false);
        assert.equal(existsSync(modelDir), false);
        assert.equal(existsSync(avatar), false);
        // The uploaded-video folder and its manifest go with the persona (#10015).
        assert.equal(existsSync(videoFile), false);
        assert.equal(existsSync(videoDir), false);
        await assertGroup(await requestJson("GET", `${groups}/${group.id}`), "Delete party", "", [survivor.id]);
        await assertGroup(await requestJson("GET", `${groups}/${secondGroup.id}`), "Only deleted");
        assert.deepEqual(await getPersona(survivor.id), survivor);
        await error("DELETE", `${personas}/${owner.id}`, 404, "Persona not found");
      },
    },
  ]);
} finally {
  try {
    await app?.close();
  } finally {
    for (const [key, previous] of previousEnv) {
      if (previous === undefined) delete process.env[key];
      else process.env[key] = previous;
    }
    rmSync(dataDir, { recursive: true, force: true });
  }
}

console.info("Persona REST surface regression passed.");
