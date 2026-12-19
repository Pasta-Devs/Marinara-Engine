// The chat gallery's actions: scene videos delete through the chat-scoped route, and batch select, download and
// delete, with a guard against a second batch while one runs, and Conversation's custom image-agent illustrate. Reads
// component source until a test can drive these.
// The scene-video delete route and the paged image search run for real at the end.
import assert from "node:assert/strict";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";

const chatGallerySource = readFileSync(
  new URL("../../../packages/client/src/components/chat/ChatGallery.tsx", import.meta.url),
  "utf8",
);
const galleryHooksSource = readFileSync(
  new URL("../../../packages/client/src/hooks/use-gallery.ts", import.meta.url),
  "utf8",
);
assert.match(galleryHooksSource, /api\.delete\(`\/gallery\/scene-videos\/\$\{chatId\}\/\$\{videoId\}`\)/u);
assert.match(chatGallerySource, /handleDeleteVideo\(video\)/u);
assert.match(chatGallerySource, /ui\.chat\.chatgallery\.deleteSceneVideo/u);
assert.match(chatGallerySource, /const \[selectingImages, setSelectingImages\] = useState\(false\)/u);
assert.match(chatGallerySource, /const selectableImageIds = useMemo/u);
assert.match(chatGallerySource, /handleBatchDownload/u);
assert.match(chatGallerySource, /handleBatchDelete/u);
assert.match(chatGallerySource, /ui\.gallery\.batch\.deletePartial/u);
assert.match(chatGallerySource, /batchOperationPendingRef\.current/u);
assert.equal(
  chatGallerySource.match(/disabled=\{selectedImages\.length === 0 \|\| batchOperationPending\}/gu)?.length,
  2,
  "both chat Gallery batch actions remain disabled while an operation is pending",
);
assert.match(chatGallerySource, /ui\.gallery\.batch\.toggleImageNamed/u);
assert.doesNotMatch(chatGallerySource, /bg-red-500/u);
// A picture's actions sit behind one button (mobile QC m1 M9, m2 M12); Delete in that menu keeps the accent tone, not red.
assert.match(chatGallerySource, /data-gallery-image-menu/u);
assert.doesNotMatch(chatGallerySource, /mari-gallery-image-actions/u);
assert.match(
  chatGallerySource,
  /destructiveTone="accent"[\s\S]{0,3000}ui\.chat\.chatgallery\.delete"\)[\s\S]{0,120}destructive: true/u,
);
assert.match(
  chatGallerySource,
  /handleDeleteVideo\(video\)[\s\S]{0,240}ui\.chat\.chatgallery\.deleteSceneVideo[\s\S]{0,240}mari-chrome-accent-surface/u,
);
// Version deletion now uses ChatImageDeleteDialog; the image browser suite drives its choices and cancellation.

// The scene-video delete route, on the runner's throwaway data folder: a video is deleted only through its own
// chat (#5611), and deleting it removes both its row and its file.
process.env.NODE_ENV = "test";
process.env.LOG_LEVEL = "silent";
const dataDir = process.env.DATA_DIR!;
assert.ok(dataDir, "the regression runner provides a throwaway DATA_DIR");
const { default: Fastify } = await import("../../../packages/server/node_modules/fastify/fastify.js");
const { closeDB, getDB } = await import("../../../packages/server/src/db/connection.js");
const { galleryRoutes } = await import("../../../packages/server/src/routes/gallery.routes.js");
const { createChatsStorage } = await import("../../../packages/server/src/services/storage/chats.storage.js");
const { createGameSceneVideosStorage } =
  await import("../../../packages/server/src/services/storage/game-scene-videos.storage.js");
const { createGalleryStorage } = await import("../../../packages/server/src/services/storage/gallery.storage.js");
const { chatGalleryImageId } = await import("../../../packages/shared/src/utils/chat-assets.js");
const db = await getDB();
const app = Fastify();
app.decorate("db", db);
await app.register(galleryRoutes, { prefix: "/api/gallery" });
try {
  const chats = createChatsStorage(db);
  const owner = (await chats.create({ name: "Owner", mode: "game", characterIds: [] } as never))!;
  const other = (await chats.create({ name: "Other", mode: "game", characterIds: [] } as never))!;
  const sceneVideos = createGameSceneVideosStorage(db);
  const video = (await sceneVideos.create({
    chatId: owner.id,
    filePath: `${owner.id}/scene.mp4`,
    prompt: "A scene.",
    provider: "fixture",
    model: "fixture",
    durationSeconds: 4,
    aspectRatio: "16:9",
  }))!;
  const file = join(dataDir, "game-scene-videos", owner.id, "scene.mp4");
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, "video");

  const throughOther = await app.inject({ method: "DELETE", url: `/api/gallery/scene-videos/${other.id}/${video.id}` });
  assert.equal(throughOther.statusCode, 404, throughOther.body);
  assert.ok(await sceneVideos.getById(video.id), "another chat cannot delete the video");
  assert.ok(existsSync(file), "nor its file");

  const deleted = await app.inject({ method: "DELETE", url: `/api/gallery/scene-videos/${owner.id}/${video.id}` });
  assert.equal(deleted.statusCode, 200, deleted.body);
  assert.equal(await sceneVideos.getById(video.id), null, "the row is gone");
  assert.equal(existsSync(file), false, "the file is gone");

  // The gallery's image search pages the matches of GET /assets/:chatId, in the order of the full list, and names
  // every matching chat picture so Select all reaches pages not loaded yet. With no query the reply is the full list.
  const gallery = createGalleryStorage(db);
  for (let index = 0; index < 5; index++) {
    await gallery.create({ chatId: owner.id, filePath: `${owner.id}/pic-${index}.png`, prompt: `A lantern ${index}` });
  }
  await gallery.create({ chatId: owner.id, filePath: `${owner.id}/river.png`, prompt: "A river" });
  const fullReply = await app.inject({ method: "GET", url: `/api/gallery/assets/${owner.id}` });
  assert.equal(fullReply.statusCode, 200, fullReply.body);
  const full = fullReply.json() as Array<{ id: string; prompt: string }>;
  assert.ok(Array.isArray(full) && full.length === 6, "no query still returns every asset as a plain list");
  const lanterns = full.filter((asset) => asset.prompt.includes("lantern"));
  const pages = [];
  for (const offset of [0, 2, 4]) {
    const reply = await app.inject({
      method: "GET",
      url: `/api/gallery/assets/${owner.id}?search=%20LANTERN%20&limit=2&offset=${offset}`,
    });
    assert.equal(reply.statusCode, 200, reply.body);
    pages.push(reply.json());
  }
  assert.deepEqual(
    pages.flatMap((page) => page.items.map((asset: { id: string }) => asset.id)),
    lanterns.map((asset) => asset.id),
    "the pages hold every match once, in the full list's order",
  );
  assert.deepEqual(
    pages.map((page) => [page.offset, page.limit, page.hasMore, page.total]),
    [
      [0, 2, true, 5],
      [2, 2, true, 5],
      [4, 2, false, 5],
    ],
  );
  assert.deepEqual(
    pages[0].chatImageIds,
    lanterns.map((asset) => chatGalleryImageId(asset as never, owner.id)),
    "every page names all matching chat pictures by their gallery id",
  );
  assert.ok(pages[0].chatImageIds.every((id: string) => !id.startsWith("chat-gallery:")));
  const otherChat = await app.inject({ method: "GET", url: `/api/gallery/assets/${other.id}?search=lantern` });
  assert.deepEqual(
    otherChat.json(),
    { items: [], limit: 100, offset: 0, hasMore: false, total: 0, chatImageIds: [] },
    "another chat's search finds none of these pictures",
  );
  const missing = await app.inject({ method: "GET", url: "/api/gallery/assets/no-such-chat?search=lantern" });
  assert.equal(missing.statusCode, 404, missing.body);
} finally {
  await app.close();
  await closeDB();
}

// #4940-#4942: Conversation's Gallery can ask a custom image agent to illustrate, through the actions the drawer reads.
{
  const chatAreaSource = readFileSync(
    new URL("../../../packages/client/src/components/chat/ChatArea.tsx", import.meta.url),
    "utf8",
  );
  const conversationSurfaceSource = readFileSync(
    new URL("../../../packages/client/src/components/chat/ChatConversationSurface.tsx", import.meta.url),
    "utf8",
  );
  assert.match(
    chatAreaSource,
    /const handleIllustrateWithAgent = useCallback\([\s\S]*?forceImageGeneration: true/u,
    "Illustrate with an agent must force the image",
  );
  // Look inside the Conversation surface's element only: the Roleplay surface below it takes the same prop.
  const conversationSurfaceStart = chatAreaSource.indexOf("<ChatConversationSurface");
  const roleplaySurfaceStart = chatAreaSource.indexOf("<ChatRoleplaySurface", conversationSurfaceStart);
  assert.ok(
    conversationSurfaceStart >= 0 && roleplaySurfaceStart > conversationSurfaceStart,
    "ChatArea must render the Conversation surface before the Roleplay surface",
  );
  assert.match(
    chatAreaSource.slice(conversationSurfaceStart, roleplaySurfaceStart),
    /onIllustrateWithAgent=\{handleIllustrateWithAgent\}/u,
    "Conversation Gallery must forward custom image-agent illustration requests",
  );
  // The Gallery drawer in Chat Settings reads the actions the conversation surface provides, so the action must be in
  // the actions it hands over, not only in its props. End at the object's close, before the dependency list.
  const galleryActionsStart = conversationSurfaceSource.indexOf("const galleryActions = useMemo(");
  const galleryActionsEnd = conversationSurfaceSource.indexOf("\n    }),\n", galleryActionsStart);
  assert.ok(
    galleryActionsStart >= 0 && galleryActionsEnd > galleryActionsStart,
    "Conversation's Gallery actions object must be found",
  );
  assert.match(
    conversationSurfaceSource.slice(galleryActionsStart, galleryActionsEnd),
    /\(\) => \(\{[\s\S]*?\bonIllustrateWithAgent,/u,
    "Conversation's Gallery actions must include illustrate with an agent",
  );
}
console.info("Chat gallery actions, the scene-video delete route and the paged image search passed.");
