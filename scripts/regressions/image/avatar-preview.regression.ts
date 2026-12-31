/**
 * Small avatar copies for lists. /api/avatars/file/:name?w=320 serves a cached downscaled copy of the
 * avatar (character cards are often multi-MB PNGs), an unknown width serves the original, and the client
 * helper adds ?w=320 only to uploaded avatar files.
 * A chat avatar upload (POST /api/avatars/npc/:chatId) refuses a chat folder, or a link at the picture's name,
 * whose real place is outside the data folder, and writes nothing there.
 */
import assert from "node:assert/strict";
import {
  lstatSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { makeTempStore } from "../fixtures/temp-store.js";

const store = makeTempStore("avatar-preview");
process.env.LOG_LEVEL = "silent";
const requireFromServer = createRequire(new URL("../../../packages/server/package.json", import.meta.url));
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const sharp: any = requireFromServer("sharp");
const { default: Fastify } = await import("../../../packages/server/node_modules/fastify/fastify.js");
const { getDB } = await import("../../../packages/server/src/db/connection.js");
const { avatarsRoutes } = await import("../../../packages/server/src/routes/avatars.routes.js");
const { avatarPreviewSrc } = await import("../../../packages/client/src/lib/avatar-preview.js");

try {
  // ── Client helper ──
  assert.equal(avatarPreviewSrc("/api/avatars/file/a.png"), "/api/avatars/file/a.png?w=320");
  assert.equal(avatarPreviewSrc("/api/avatars/file/a.png?v=2"), "/api/avatars/file/a.png?v=2&w=320");
  assert.equal(avatarPreviewSrc("/api/avatars/file/a.png?w=320"), "/api/avatars/file/a.png?w=320", "not twice");
  assert.equal(avatarPreviewSrc("data:image/png;base64,AAAA"), "data:image/png;base64,AAAA");
  assert.equal(avatarPreviewSrc("https://example.com/a.png"), "https://example.com/a.png");
  assert.equal(avatarPreviewSrc(null), null);
  const card = "/api/avatars/file/card.png?v=2";
  const crop = { srcX: 0.1, srcY: 0.2, srcWidth: 0.75, srcHeight: 0.5 };
  assert.equal(avatarPreviewSrc(card, "icon", crop), card + "&w=320");
  assert.equal(avatarPreviewSrc(card, "icon", { ...crop, srcHeight: 0.12 }), card, "a tight crop needs the original");
  assert.equal(avatarPreviewSrc(card, "icon", { zoom: 2, offsetX: 0, offsetY: 20 }), card, "keep legacy framing");
  assert.equal(avatarPreviewSrc("/api/avatars/old.png"), "/api/avatars/old.png");
  assert.equal(avatarPreviewSrc("blob:avatar"), "blob:avatar");

  // ── Server ──
  const avatarDir = join(store.dir, "avatars");
  mkdirSync(avatarDir, { recursive: true });
  const original = await sharp({
    create: { width: 1600, height: 2400, channels: 3, background: { r: 200, g: 40, b: 90 } },
  })
    .png({ compressionLevel: 0 })
    .toBuffer();
  writeFileSync(join(avatarDir, "card.png"), original);

  const app = Fastify();
  app.decorate("db", await getDB());
  await app.register(avatarsRoutes, { prefix: "/api/avatars" });

  const full = await app.inject({ method: "GET", url: "/api/avatars/file/card.png" });
  assert.equal(full.statusCode, 200);
  assert.equal(full.rawPayload.length, original.length, "no width: the original");

  const small = await app.inject({ method: "GET", url: avatarPreviewSrc(card, "icon", crop) });
  assert.equal(small.statusCode, 200);
  assert.ok(small.rawPayload.length < original.length / 10, `small copy: ${small.rawPayload.length} bytes`);
  const meta = await sharp(small.rawPayload).metadata();
  assert.ok(meta.width! <= 320 && meta.height! <= 320, `fits 320: ${meta.width}x${meta.height}`);

  const odd = await app.inject({ method: "GET", url: "/api/avatars/file/card.png?w=9999" });
  assert.equal(odd.rawPayload.length, original.length, "an unknown width: the original");

  // ── Chat avatar uploads stay in the data folder ──
  const outside = mkdtempSync(join(tmpdir(), "marinara-npc-avatar-outside-"));
  try {
    const npcDir = join(store.dir, "avatars", "npc");
    mkdirSync(npcDir, { recursive: true });
    // Folder links work without admin rights on Windows as junctions; elsewhere the type is ignored.
    symlinkSync(outside, join(npcDir, "linked-chat"), "junction");
    const portrait = await sharp({ create: { width: 4, height: 4, channels: 3, background: "#c33" } })
      .png()
      .toBuffer();
    const payload = { name: "Mira", avatar: `data:image/png;base64,${portrait.toString("base64")}` };

    const linked = await app.inject({ method: "POST", url: "/api/avatars/npc/linked-chat", payload });
    assert.equal(linked.statusCode, 400, "a chat folder that links out of the data folder is refused");
    assert.deepEqual(readdirSync(outside), [], "nothing is written through the linked chat folder");

    const saved = await app.inject({ method: "POST", url: "/api/avatars/npc/plain-chat", payload });
    assert.equal(saved.statusCode, 200);
    assert.match(saved.json().avatarPath, /^\/api\/avatars\/npc\/plain-chat\/mira\.png\?v=\d+$/u);
    assert.deepEqual(readFileSync(join(npcDir, "plain-chat", "mira.png")), portrait);

    // File links need admin rights on Windows.
    if (process.platform !== "win32") {
      writeFileSync(join(outside, "bait.png"), "outside");
      symlinkSync(join(outside, "bait.png"), join(npcDir, "plain-chat", "lyra.png"));
      const linkedName = await app.inject({
        method: "POST",
        url: "/api/avatars/npc/plain-chat",
        payload: { ...payload, name: "Lyra" },
      });
      assert.equal(linkedName.statusCode, 400, "a link at the picture's name that leads out is refused");
      assert.equal(readFileSync(join(outside, "bait.png"), "utf8"), "outside", "the link's target is untouched");
      assert.ok(lstatSync(join(npcDir, "plain-chat", "lyra.png")).isSymbolicLink(), "the link stays as it was");
    }
  } finally {
    rmSync(outside, { recursive: true, force: true });
  }
  await app.close();
} finally {
  await store.remove();
}

console.log("avatar preview regression passed");
