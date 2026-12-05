// The card door serves a persona card's media the way the persona door does (#10015, one door). Each gallery, clip
// and version route is called through `/api/characters/:id/…` and `/api/characters/personas/:id/…` for one persona
// card; the answers match but for the door's own id field and URL prefix. The persona door keeps its guard: a
// character card is not found there.
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const dataDir = mkdtempSync(join(tmpdir(), "marinara-card-door-parity-"));
const envKeys = ["DATA_DIR", "FILE_STORAGE_DIR", "MARINARA_FILE_STORAGE_DIR", "NODE_ENV", "MARINARA_LITE"] as const;
const previousEnv = envKeys.map((key) => [key, process.env[key]] as const);
let app: { close(): Promise<void>; ready(): Promise<unknown>; inject(options: object): Promise<any> } | null = null;

const PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=",
  "base64",
);
const MP4 = Buffer.concat([Buffer.from([0, 0, 0, 0x18]), Buffer.from("ftypmp42"), Buffer.alloc(32)]);

try {
  process.env.DATA_DIR = dataDir;
  process.env.FILE_STORAGE_DIR = join(dataDir, "file-storage");
  process.env.MARINARA_FILE_STORAGE_DIR = process.env.FILE_STORAGE_DIR;
  process.env.NODE_ENV = "test";
  process.env.MARINARA_LITE = "true";

  const { buildApp } = await import("../../../packages/server/src/app.js");
  app = await buildApp();
  await app.ready();

  const send = (method: string, url: string, payload?: unknown) =>
    app!.inject({ method, url: `/api/characters${url}`, ...(payload === undefined ? {} : { payload }) });
  const ok = async (method: string, url: string, payload?: unknown) => {
    const res = await send(method, url, payload);
    assert.ok(res.statusCode >= 200 && res.statusCode < 300, `${method} ${url} → ${res.statusCode} ${res.body}`);
    return res.statusCode === 204 ? null : res.json();
  };
  const upload = async (url: string, file: Buffer, filename: string, type: string) => {
    const boundary = "----card-door-parity";
    const res = await app!.inject({
      method: "POST",
      url: `/api/characters${url}`,
      headers: { "content-type": `multipart/form-data; boundary=${boundary}` },
      payload: Buffer.concat([
        Buffer.from(
          `--${boundary}\r\nContent-Disposition: form-data; name="file"; filename="${filename}"\r\nContent-Type: ${type}\r\n\r\n`,
        ),
        file,
        Buffer.from(`\r\n--${boundary}--\r\n`),
      ]),
    });
    assert.equal(res.statusCode, 200, `${url} → ${res.statusCode} ${res.body}`);
    return res.json();
  };

  const id = (await ok("POST", "/personas", { name: "Pia" })).id as string;
  const doors = { card: `/${id}`, persona: `/personas/${id}` };
  // What a door adds: its own id field and its own URL prefix. The rest of an answer must match.
  const neutral = (value: unknown): unknown =>
    JSON.parse(
      JSON.stringify(value)
        .replaceAll(`/api/characters/personas/${id}/`, `/api/characters/${id}/`)
        .replaceAll('"personaId":', '"characterId":'),
    );

  // ── Gallery: upload through either door, the same list through both ──
  const viaCard = await upload(`${doors.card}/gallery/upload`, PNG, "a.png", "image/png");
  const viaPersona = await upload(`${doors.persona}/gallery/upload`, PNG, "b.png", "image/png");
  assert.ok(viaCard.filePath.startsWith(`personas/${id}/`), viaCard.filePath);
  assert.ok(viaPersona.filePath.startsWith(`personas/${id}/`), viaPersona.filePath);
  const listCard = await ok("GET", `${doors.card}/gallery`);
  const listPersona = await ok("GET", `${doors.persona}/gallery`);
  assert.equal(listCard.length, 2);
  assert.deepEqual(neutral(listCard), neutral(listPersona), "the same gallery through both doors");

  for (const image of listCard as Array<{ url: string }>) {
    const filename = image.url.split("/").pop();
    for (const door of Object.values(doors)) {
      assert.equal((await send("GET", `${door}/gallery/file/${filename}`)).statusCode, 200, `${door} file`);
    }
  }

  // ── Tag, clean up, undo, set as avatar: through the card door, seen through the persona door ──
  const tagged = await ok("PATCH", `${doors.card}/gallery/${viaPersona.id}/tag`, { customKind: "background" });
  assert.equal(tagged.customKind, "background");
  await upload(`${doors.card}/gallery/${viaPersona.id}/replace`, PNG, "clean.png", "image/png");
  const listedAfterClean = (await ok("GET", `${doors.persona}/gallery`)) as Array<{
    id: string;
    hasCleanUpOriginal: boolean;
  }>;
  assert.equal(listedAfterClean.find((image) => image.id === viaPersona.id)?.hasCleanUpOriginal, true);
  await ok("POST", `${doors.card}/gallery/${viaPersona.id}/restore-original`);
  await ok("POST", `${doors.card}/gallery/${viaPersona.id}/avatar`);
  assert.ok((await ok("GET", doors.persona)).avatarPath, "the picture became the persona's avatar");

  // ── The character sheet picture: deleting it through the card door clears the reference ──
  await ok("PATCH", doors.persona, { characterSheetImageId: viaCard.id, useCharacterSheetAsReference: true });
  const beforeDelete = await ok("GET", doors.persona);
  assert.equal(beforeDelete.characterSheetImageId, viaCard.id, "the picture is the sheet before the delete");
  assert.equal(String(beforeDelete.useCharacterSheetAsReference), "true");
  await ok("DELETE", `${doors.card}/gallery/${viaCard.id}`);
  const afterDelete = await ok("GET", doors.persona);
  assert.equal(afterDelete.characterSheetImageId ?? null, null, "the sheet reference goes with the picture");
  assert.equal(String(afterDelete.useCharacterSheetAsReference), "false");

  // ── Uploaded clips: the same list through both doors, playable through both ──
  await upload(`${doors.card}/gallery/videos/upload`, MP4, "clip.mp4", "video/mp4");
  const clipsCard = (await ok("GET", `${doors.card}/gallery/clips`)).clips as Array<{ id: string; url: string }>;
  const clipsPersona = (await ok("GET", `${doors.persona}/gallery/clips`)).clips;
  assert.deepEqual(neutral(clipsCard), neutral(clipsPersona), "the same clips through both doors");
  const uploaded = clipsCard.find((clip) => clip.id.startsWith("uploaded:"));
  assert.ok(uploaded, JSON.stringify(clipsCard));
  const videoFile = uploaded.url.split("/").pop();
  for (const door of Object.values(doors)) {
    const res = await send("GET", `${door}/gallery/videos/file/${videoFile}`);
    assert.equal(res.statusCode, 200, `${door} video file → ${res.statusCode} ${res.body}`);
  }
  await ok("DELETE", `${doors.card}/gallery/clips/${encodeURIComponent(uploaded.id)}`);
  assert.equal(((await ok("GET", `${doors.persona}/gallery/clips`)).clips as unknown[]).length, 0);

  // ── Versions: rename and reset through the card door ──
  // Overhaul: only a deliberate Save raises the version number, so this edit asks for it.
  await ok("PATCH", doors.persona, { description: "Later.", bumpVersion: true });
  const versions = (await ok("GET", `${doors.persona}/versions`)) as Array<{ id: string; version: string }>;
  const older = versions.find((version) => version.version === "1.0")!;
  await ok("PATCH", `${doors.card}/versions/${older.id}`, { version: "0.9" });
  assert.ok(
    ((await ok("GET", `${doors.persona}/versions`)) as Array<{ version: string }>).some((v) => v.version === "0.9"),
  );
  await ok("POST", `${doors.card}/versions/reset`);
  for (const door of Object.values(doors)) {
    const history = (await ok("GET", `${door}/versions`)) as Array<{ isCurrent?: boolean; version: string }>;
    assert.equal(history.length, 1, `${door}: a reset leaves one entry`);
    assert.equal(history[0]?.version, "1.0", `${door}: labelled 1.0`);
  }

  // ── The persona door keeps its guard ──
  const character = (await ok("POST", "/", { data: { name: "Bo" } })).id as string;
  for (const [method, url] of [
    ["GET", `/personas/${character}/gallery`],
    ["GET", `/personas/${character}/gallery/clips`],
    ["POST", `/personas/${character}/versions/reset`],
  ] as const) {
    assert.equal((await send(method, url)).statusCode, 404, `${method} ${url}`);
  }

  console.log("card door parity regression passed");
} finally {
  await app?.close();
  for (const [key, value] of previousEnv) {
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
  rmSync(dataDir, { recursive: true, force: true });
}
