// A perfectly readable PNG can still be the prefix of a cut-off upload (#11402).
import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { runNamedCases } from "../fixtures/named-cases.js";
import { makeTempStore } from "../fixtures/temp-store.js";

const store = makeTempStore("multipart-upload-limits");
const { default: Fastify } = await import("../../../packages/server/node_modules/fastify/fastify.js");
const { default: multipart } = await import("../../../packages/server/node_modules/@fastify/multipart/index.js");
const { getDB } = await import("../../../packages/server/src/db/connection.js");
const { errorHandler } = await import("../../../packages/server/src/middleware/error-handler.js");
const { charactersRoutes } = await import("../../../packages/server/src/routes/characters.routes.js");
const { knowledgeSourcesRoutes } = await import("../../../packages/server/src/routes/knowledge-sources.routes.js");
const { customEmojisRoutes, customStickersRoutes } =
  await import("../../../packages/server/src/routes/custom-emojis-stickers.routes.js");

const png = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=",
  "base64",
);
const app = Fastify();
app.decorate("db", await getDB());
app.setErrorHandler(errorHandler);
await app.register(multipart, { limits: { fileSize: png.length } });
// Card galleries override the app limit. Lower that option too, keeping the real multipart reader.
app.addHook("preHandler", async (req) => {
  if (!req.url.includes("/gallery/")) return;
  const file = req.file.bind(req);
  req.file = (options) => file({ ...options, limits: { ...options?.limits, fileSize: png.length } });
});
await app.register(charactersRoutes, { prefix: "/characters" });
await app.register(knowledgeSourcesRoutes, { prefix: "/knowledge-sources" });
await app.register(customEmojisRoutes, { prefix: "/custom-emojis" });
await app.register(customStickersRoutes, { prefix: "/custom-stickers" });

function upload(url: string, extraByte: boolean) {
  const text = url.startsWith("/knowledge-sources");
  const boundary = "marinara-test";
  return app.inject({
    method: "POST",
    url,
    headers: { "content-type": `multipart/form-data; boundary=${boundary}` },
    payload: Buffer.concat([
      Buffer.from(`--${boundary}\r\nContent-Disposition: form-data; name="name"\r\n\r\nwave\r\n`),
      Buffer.from(
        `--${boundary}\r\nContent-Disposition: form-data; name="file"; filename="sample.${text ? "txt" : "png"}"\r\n` +
          `Content-Type: ${text ? "text/plain" : "image/png"}\r\n\r\n`,
      ),
      text ? Buffer.alloc(png.length, "a") : png,
      Buffer.alloc(extraByte ? 1 : 0),
      Buffer.from(`\r\n--${boundary}--\r\n`),
    ]),
  });
}

function snapshot(folder: string) {
  const dir = join(store.dir, folder);
  if (!existsSync(dir)) return [];
  return readdirSync(dir, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) => {
      const path = join(entry.parentPath, entry.name);
      return [path, readFileSync(path)];
    });
}

try {
  const created = await app.inject({ method: "POST", url: "/characters/personas", payload: { name: "Pia" } });
  assert.equal(created.statusCode, 200, created.body);
  const id = created.json().id;
  const gallery = `/characters/personas/${id}/gallery`;
  const original = await upload(`${gallery}/upload`, false);
  assert.equal(original.statusCode, 200, original.body);
  const routes = [
    ["knowledge-sources", "/knowledge-sources/", "/knowledge-sources/upload"],
    ["custom-emojis", "/custom-emojis/", "/custom-emojis/upload"],
    ["custom-stickers", "/custom-stickers/", "/custom-stickers/upload"],
    ["gallery", gallery, `${gallery}/upload`],
    ["gallery", gallery, `${gallery}/${original.json().id}/replace`],
  ] as const;
  await runNamedCases(
    routes.map(([folder, list, url]) => ({
      name: `${url} refuses a file one byte over the limit without changing files or records`,
      async run() {
        const before = snapshot(folder);
        const rows = await app.inject({ url: list });
        assert.equal(rows.statusCode, 200, rows.body);
        const over = await upload(url, true);
        assert.equal(over.statusCode, 413, over.body);
        assert.ok(over.json().error.includes(`${png.length} bytes`), over.body);
        assert.deepEqual(snapshot(folder), before);
        assert.deepEqual((await app.inject({ url: list })).json(), rows.json());
        const exact = await upload(url, false);
        assert.equal(exact.statusCode, 200, exact.body);
      },
    })),
  );
} finally {
  await app.close();
  await store.remove();
}
