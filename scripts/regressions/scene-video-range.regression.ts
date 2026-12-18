import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { open } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import Fastify from "../../packages/server/node_modules/fastify/fastify.js";
import { makeTempStore } from "./fixtures/temp-store.js";

const dataStore = makeTempStore("scene-video-range");
const { sendValidatedMediaFile } = await import("../../packages/server/src/utils/media-file-security.js");
const { openGameSceneVideoFile } = await import("../../packages/server/src/platform/game-scene-video-files.js");

const repositoryRoot = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const temporaryDirectory = mkdtempSync(join(tmpdir(), "marinara-scene-video-range-"));
const filename = "scene.mp4";
const contents = Buffer.from(Array.from({ length: 1_024 }, (_value, index) => index % 256));
writeFileSync(join(temporaryDirectory, filename), contents);

const app = Fastify();

try {
  app.get("/scene.mp4", async (request, reply) => {
    const handle = await open(join(temporaryDirectory, filename), "r");
    return sendValidatedMediaFile(
      reply,
      { handle, size: contents.length, mtimeMs: (await handle.stat()).mtimeMs, mimeType: "video/mp4" },
      {
        method: request.method,
        rangeHeader: request.headers.range,
        cacheControl: "public, max-age=31536000, immutable",
      },
    );
  });
  await app.ready();

  const full = await app.inject({ method: "GET", url: "/scene.mp4" });
  assert.equal(full.statusCode, 200);
  assert.deepEqual(full.rawPayload, contents);
  assert.equal(full.headers["accept-ranges"], "bytes");
  assert.equal(full.headers["content-length"], String(contents.length));
  assert.equal(full.headers["content-type"], "video/mp4");
  assert.equal(full.headers["cache-control"], "public, max-age=31536000, immutable");

  const fixedRange = await app.inject({
    method: "GET",
    url: "/scene.mp4",
    headers: { range: "bytes=0-9" },
  });
  assert.equal(fixedRange.statusCode, 206);
  assert.deepEqual(fixedRange.rawPayload, contents.subarray(0, 10));
  assert.equal(fixedRange.headers["content-range"], `bytes 0-9/${contents.length}`);
  assert.equal(fixedRange.headers["content-length"], "10");

  const suffixRange = await app.inject({
    method: "GET",
    url: "/scene.mp4",
    headers: { range: "bytes=-10" },
  });
  assert.equal(suffixRange.statusCode, 206);
  assert.deepEqual(suffixRange.rawPayload, contents.subarray(contents.length - 10));
  assert.equal(suffixRange.headers["content-range"], `bytes 1014-1023/${contents.length}`);

  const openEndedRange = await app.inject({
    method: "GET",
    url: "/scene.mp4",
    headers: { range: "bytes=100-" },
  });
  assert.equal(openEndedRange.statusCode, 206);
  assert.deepEqual(openEndedRange.rawPayload, contents.subarray(100));
  assert.equal(openEndedRange.headers["content-range"], `bytes 100-1023/${contents.length}`);

  const invalidRange = await app.inject({
    method: "GET",
    url: "/scene.mp4",
    headers: { range: "bytes=2048-" },
  });
  assert.equal(invalidRange.statusCode, 416);
  assert.equal(invalidRange.headers["content-range"], `bytes */${contents.length}`);

  const head = await app.inject({ method: "HEAD", url: "/scene.mp4" });
  assert.equal(head.statusCode, 200);
  assert.equal(head.rawPayload.length, 0);
  assert.equal(head.headers["accept-ranges"], "bytes");
  assert.equal(head.headers["content-length"], String(contents.length));

  // Both scene-video routes open the file through openGameSceneVideoFile: only a real MP4 is served.
  const chatVideos = join(dataStore.dir, "game-scene-videos", "chat-1");
  mkdirSync(chatVideos, { recursive: true });
  writeFileSync(
    join(chatVideos, "real.mp4"),
    Buffer.concat([Buffer.from([0, 0, 0, 24]), Buffer.from("ftypisom"), contents]),
  );
  writeFileSync(join(chatVideos, "fake.mp4"), Buffer.from("<html>not a video</html>"));
  const video = await openGameSceneVideoFile("chat-1", "real.mp4");
  assert.ok(video, "a saved MP4 opens");
  assert.equal(video.mimeType, "video/mp4");
  assert.equal(video.size, contents.length + 12);
  await video.handle.close();
  assert.equal(await openGameSceneVideoFile("chat-1", "fake.mp4"), null, "a file that is not an MP4 is refused");
  assert.equal(await openGameSceneVideoFile("chat-1", "missing.mp4"), null, "a missing file is refused");

  for (const routePath of [
    "packages/server/src/routes/gallery.routes.ts",
    "packages/server/src/routes/game.routes.ts",
  ]) {
    const routeSource = readFileSync(join(repositoryRoot, routePath), "utf8");
    const routeStart = routeSource.indexOf('"/scene-videos/file/:chatId/:filename"');
    const routeEnd = routeSource.indexOf("app.post", routeStart);
    const fileHandlerSource = routeSource.slice(routeStart, routeEnd);
    assert.ok(routeStart >= 0 && routeEnd > routeStart, `${routePath} scene-video file route must be present`);
    assert.match(fileHandlerSource, /openGameSceneVideoFile\(chatId, filename\)/u);
    assert.match(fileHandlerSource, /sendValidatedMediaFile\(reply, video,/u);
    assert.doesNotMatch(fileHandlerSource, /\.sendFile\(/u);
    assert.doesNotMatch(fileHandlerSource, /\.send\(readFileSync\(filePath\)\)/u);
  }
} finally {
  await app.close();
  rmSync(temporaryDirectory, { recursive: true, force: true });
  await dataStore.remove();
}

console.log("Scene-video range regressions passed.");
