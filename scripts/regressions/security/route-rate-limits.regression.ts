import assert from "node:assert/strict";
import { request as httpRequest } from "node:http";
import type { AddressInfo } from "node:net";
import Fastify from "../../../packages/server/node_modules/fastify/fastify.js";
import { runNamedCases } from "../fixtures/named-cases.js";
import { makeTempStore } from "../fixtures/temp-store.js";

const store = makeTempStore("route-rate-limits");
const {
  ACCESS_LOGIN_RATE_LIMIT,
  BACKUP_RATE_LIMIT,
  CONNECTION_TEST_RATE_LIMIT,
  EXPERIENCE_FILE_IMPORT_RATE_LIMIT,
  GALLERY_IMAGE_REGENERATE_RATE_LIMIT,
  GAME_TILE_PACKS_RATE_LIMIT,
  GAME_WORLDS_RATE_LIMIT,
  GLOBAL_GALLERY_FILE_RATE_LIMIT,
  LOGIN_PAGE_RATE_LIMIT,
  MARINARA_NOTICES_RATE_LIMIT,
  PACKAGE_INSTALL_RATE_LIMIT,
  PACKAGE_UPDATE_DECLINE_RATE_LIMIT,
  PROFESSOR_MARI_QUICK_RATE_LIMIT,
  SPRITE_RENAME_RATE_LIMIT,
  UTILITY_SIDECAR_RATE_LIMIT,
  rateLimitAfterAccessHook,
  rateLimitHook,
  resetRateLimitBucketsForTests,
} = await import("../../../packages/server/src/middleware/rate-limit.js");

// Each route that declares a limit must hit that wall, not the 600/min default. The hook's rule table
// wins where it matches (it shares one bucket across related routes); any other route keeps the
// `config.rateLimit` it declares.
const app = Fastify();
app.addHook("onRequest", rateLimitHook);
app.post("/api/connections/:id/test", async () => ({ ok: true }));
app.post("/api/professor-mari/quick/prompt", async () => ({ ok: true }));
app.post("/api/professor-mari/quick/proposals/:id/apply", async () => ({ ok: true }));
app.post("/api/capability-packages/updates/decline", async () => ({ ok: true }));
app.post("/api/capability-packages/:id/install", async () => ({ ok: true }));
app.post("/api/capability-packages/:id/content-packs/:packId", async () => ({ ok: true }));
app.post("/api/capability-packages/experience-file", async () => ({ ok: true }));
app.post("/api/game-tile-packs", async () => ({ ok: true }));
app.post("/api/game-tile-packs/import", async () => ({ ok: true }));
app.post("/api/game-tile-packs/builtin/:family", async () => ({ ok: true }));
app.post("/api/game-worlds", async () => ({ ok: true }));
app.post("/api/game-worlds/import", async () => ({ ok: true }));
app.post("/api/game-worlds/:id/story", async () => ({ ok: true }));
app.post("/api/generate", async () => ({ ok: true }));
// The sign-in pages sit outside /api but check passwords and codes, so they are throttled too.
app.post("/login", async () => ({ ok: true }));
app.post("/login/setup", async () => ({ ok: true }));
// No table rule covers these; only their declarations bound them.
app.post("/api/access/pairing-codes", { config: { rateLimit: ACCESS_LOGIN_RATE_LIMIT } }, async () => ({ ok: true }));
// Registered like the real notices route: "/" under a prefix, so Fastify also adds a trailing-slash HEAD route.
await app.register(
  async (scope) => {
    scope.get("/", { config: { rateLimit: MARINARA_NOTICES_RATE_LIMIT } }, async () => ({ ok: true }));
  },
  { prefix: "/api/notices" },
);
app.post("/api/utility-sidecar/start", { config: { rateLimit: UTILITY_SIDECAR_RATE_LIMIT } }, async () => ({
  ok: true,
}));
app.get("/api/sprites/:characterId/:expression", async () => ({ ok: true }));
// Gallery files read (and may resize) a file per request: their own bucket, never the shared default's.
app.get("/api/global-gallery/file/:filename", { config: { rateLimit: GLOBAL_GALLERY_FILE_RATE_LIMIT } }, async () => ({
  ok: true,
}));
app.patch("/api/sprites/:characterId/:expression", { config: { rateLimit: SPRITE_RENAME_RATE_LIMIT } }, async () => ({
  ok: true,
}));
app.post(
  "/api/gallery/:chatId/images/:imageId/regenerate",
  { config: { rateLimit: GALLERY_IMAGE_REGENERATE_RATE_LIMIT } },
  async () => ({ ok: true }),
);

type Method = "GET" | "HEAD" | "POST" | "PATCH";

// Exercise the real route registrations. Stop before any handler edits a chat or opens a file.
async function registeredRoutes() {
  const { getDB } = await import("../../../packages/server/src/db/connection.js");
  const { backupRoutes } = await import("../../../packages/server/src/routes/backup.routes.js");
  const { fontsRoutes } = await import("../../../packages/server/src/routes/fonts.routes.js");
  const { gameAssetsRoutes } = await import("../../../packages/server/src/routes/game-assets.routes.js");
  const { knowledgeSourcesRoutes } = await import("../../../packages/server/src/routes/knowledge-sources.routes.js");
  const { chatsRoutes } = await import("../../../packages/server/src/routes/chats.routes.js");
  const { registerCapabilityPrivilegedRoutes, registerCapabilityWebRoutes } =
    await import("../../../packages/server/src/services/capability-packages/capability-route-registration.service.js");
  await app.register(async (scope) => {
    scope.decorate("db", await getDB());
    scope.addHook("onRequest", async (request, reply) => {
      if (request.headers["x-fixture-deny"]) return reply.status(401).send();
    });
    scope.addHook("onRequest", rateLimitAfterAccessHook);
    scope.addHook("preHandler", async (request, reply) => {
      if (!request.is404) return reply.send({ limit: request.routeOptions.config.rateLimit });
    });
    await scope.register(backupRoutes, { prefix: "/api/backup" });
    await scope.register(fontsRoutes, { prefix: "/api/fonts" });
    await scope.register(gameAssetsRoutes, { prefix: "/api/game-assets" });
    await scope.register(knowledgeSourcesRoutes, { prefix: "/api/knowledge-sources" });
    await scope.register(chatsRoutes, { prefix: "/api/chats" });
    const installed = { id: "fixture", manifest: { name: "Fixture", permissions: ["routes"] } } as Parameters<
      typeof registerCapabilityPrivilegedRoutes
    >[1];
    const options = { prefix: "/api/fixture" };
    await registerCapabilityPrivilegedRoutes(
      scope,
      installed,
      async (routes) => {
        routes.get("/items/:id", async () => ({}));
        routes.post("/items/:id", async () => ({}));
        routes.patch("/items/:id", async () => ({}));
        routes.put("/items/:id", async () => ({}));
        routes.delete("/items/:id", async () => ({}));
        routes.get("/limited/:id", { config: { rateLimit: { max: 3, timeWindow: 60_000 } } }, async () => ({}));
      },
      options,
    );
    await registerCapabilityWebRoutes(
      scope,
      installed,
      [{ method: "GET", path: "/web", handler: () => ({}) }],
      options,
    );
  });
}

async function checkRegisteredLimits() {
  resetRateLimitBucketsForTests();
  async function check(urls: string[], max: number, method: "GET" | "PATCH" = "GET") {
    for (let index = 0; index < max; index++) {
      const url = urls[index % urls.length]!;
      const response = await app.inject({ method, url });
      assert.equal(response.statusCode, 200, url);
      assert.equal(response.headers["ratelimit-limit"], String(max), url);
      assert.equal(response.headers["ratelimit-remaining"], String(max - index - 1), url);
      if (index < urls.length) {
        assert.equal(response.json().limit?.max, max, url);
        assert.equal(response.json().limit?.timeWindow, 60_000, url);
      }
    }
    for (const url of urls) {
      assert.equal((await app.inject({ method, url })).statusCode, 429, url);
      if (method === "GET") assert.equal((await app.inject({ method: "HEAD", url })).statusCode, 429, url);
    }
    const otherClient = await app.inject({ method, url: urls[0]!, remoteAddress: "127.0.0.2" });
    assert.equal(otherClient.statusCode, 200);
    assert.equal(otherClient.headers["ratelimit-remaining"], String(max - 1));
  }
  await runNamedCases([
    {
      name: "requests refused before access only count against the original shared limit",
      run: async () => {
        for (let index = 0; index < 120; index++) {
          const denied = await app.inject({ method: "GET", url: "/api/fonts", headers: { "x-fixture-deny": "1" } });
          assert.equal(denied.statusCode, 401);
        }
        const accepted = await app.inject({ method: "GET", url: "/api/fonts" });
        assert.equal(accepted.statusCode, 200);
        assert.equal(accepted.headers["ratelimit-remaining"], "119");
        const shared = await app.inject({ method: "GET", url: "/api/fixture/web" });
        assert.equal(shared.headers["ratelimit-remaining"], "478");
        resetRateLimitBucketsForTests();
      },
    },
    {
      name: "the backup list shares the backup allowance",
      run: async () => {
        await check(["/api/backup", "/api/backup/"], BACKUP_RATE_LIMIT.max);
        assert.equal((await app.inject({ method: "GET", url: "/api/backup/automatic" })).statusCode, 429);
      },
    },
    { name: "font list", run: () => check(["/api/fonts", "/api/fonts/"], 120) },
    {
      name: "asset manifest",
      run: () => check(["/api/game-assets/manifest", "/api/game-assets/manifest?refresh=1"], 120),
    },
    { name: "knowledge sources", run: () => check(["/api/knowledge-sources", "/api/knowledge-sources/"], 120) },
    {
      name: "edits across chats share one allowance and leave reads alone",
      run: async () => {
        await check(["/api/chats/a/messages/1", "/api/chats/b/messages/2"], 120, "PATCH");
        const read = await app.inject({ method: "GET", url: "/api/chats/a/messages/1" });
        assert.equal(read.statusCode, 200);
        assert.equal(read.headers["ratelimit-limit"], "600");
      },
    },
    {
      name: "all package methods share the same default counter",
      run: async () => {
        resetRateLimitBucketsForTests();
        const methods = ["GET", "POST", "PATCH", "PUT", "DELETE"] as const;
        for (const [index, method] of methods.entries()) {
          const response = await app.inject({ method, url: "/api/fixture/items/1" });
          assert.equal(response.statusCode, 200, method);
          assert.equal(response.json().limit?.scope, "shared", method);
          assert.equal(response.headers["ratelimit-remaining"], String(599 - index), method);
        }
      },
    },
    {
      name: "ordinary package and Engine requests share the default, explicit package limits stay separate",
      run: async () => {
        resetRateLimitBucketsForTests();
        await check(["/api/fixture/items/1", "/api/fixture/items/2", "/api/fixture/web"], 600);
        assert.equal((await app.inject({ method: "GET", url: "/api/chats/a/messages/1" })).statusCode, 429);
        await check(["/api/fixture/limited/1", "/api/fixture/limited/2"], 3);
      },
    },
  ]);
}

async function hitsWallAt(urls: string[], max: number, method: Method = "POST") {
  for (let request = 0; request < max; request += 1) {
    const url = urls[request % urls.length]!;
    assert.equal((await app.inject({ method, url })).statusCode, 200, url);
  }
  assert.equal((await app.inject({ method, url: urls[0]! })).statusCode, 429, urls[0]);
}

// app.inject() normalizes its URL, so an absolute-form request line needs a real socket.
function rateLimitOverSocket(port: number, method: Method, target: string) {
  return new Promise<string | undefined>((resolveLimit, reject) => {
    const req = httpRequest({ host: "127.0.0.1", port, method, path: target }, (res) => {
      res.resume();
      res.on("end", () => resolveLimit(res.headers["ratelimit-limit"] as string | undefined));
    });
    req.on("error", reject);
    req.end();
  });
}

try {
  await registeredRoutes();
  await hitsWallAt(["/api/connections/a/test", "/api/connections/b/test?debug=true"], CONNECTION_TEST_RATE_LIMIT.max);
  await hitsWallAt(
    ["/api/professor-mari/quick/prompt", "/api/professor-mari/quick/proposals/p1/apply"],
    PROFESSOR_MARI_QUICK_RATE_LIMIT.max,
  );
  await hitsWallAt(["/api/capability-packages/updates/decline"], PACKAGE_UPDATE_DECLINE_RATE_LIMIT.max);
  // The update sheet, the Organizer's Update all and its Install all send one install per package, one after
  // another: a run of 21 updates left the 21st behind with 429. A run of 100 packages, twice the official
  // catalog, gets through; a scripted loop still meets the wall.
  const installUrl = (index: number) => `/api/capability-packages/agent-${index}/install`;
  for (let index = 0; index < 100; index += 1) {
    const install = await app.inject({ method: "POST", url: installUrl(index) });
    assert.equal(install.statusCode, 200, `install ${index + 1} of an update run`);
  }
  await hitsWallAt([installUrl(100)], PACKAGE_INSTALL_RATE_LIMIT.max - 100);
  const pack = await app.inject({ method: "POST", url: "/api/capability-packages/game/content-packs/cards" });
  assert.equal(pack.statusCode, 429, "pack actions share the exhausted install limit");
  await hitsWallAt(["/api/capability-packages/experience-file"], EXPERIENCE_FILE_IMPORT_RATE_LIMIT.max);
  await hitsWallAt(
    ["/api/game-tile-packs", "/api/game-tile-packs/import", "/api/game-tile-packs/builtin/fantasy"],
    GAME_TILE_PACKS_RATE_LIMIT.max,
  );
  await hitsWallAt(
    ["/api/game-worlds", "/api/game-worlds/import", "/api/game-worlds/w1/story"],
    GAME_WORLDS_RATE_LIMIT.max,
  );
  await hitsWallAt(["/login", "/login/setup?next=%2F"], LOGIN_PAGE_RATE_LIMIT.max);

  await hitsWallAt(["/api/access/pairing-codes"], ACCESS_LOGIN_RATE_LIMIT.max);
  await hitsWallAt(["/api/notices", "/api/notices/?tab=2"], MARINARA_NOTICES_RATE_LIMIT.max, "GET");
  for (const url of ["/api/notices", "/api/notices/"]) {
    assert.equal((await app.inject({ method: "HEAD", url })).statusCode, 429, `HEAD ${url} shares the GET bucket`);
  }
  await hitsWallAt(["/api/utility-sidecar/start"], UTILITY_SIDECAR_RATE_LIMIT.max);
  await hitsWallAt(["/api/sprites/c1/happy", "/api/sprites/c2/sad"], SPRITE_RENAME_RATE_LIMIT.max, "PATCH");
  await hitsWallAt(
    ["/api/global-gallery/file/a.png", "/api/global-gallery/file/b.png?w=320"],
    GLOBAL_GALLERY_FILE_RATE_LIMIT.max,
    "GET",
  );
  // The real route declares it, so that wall is the one it meets.
  const galleryRoute = await import("node:fs").then((fs) =>
    fs.readFileSync(new URL("../../../packages/server/src/routes/global-gallery.routes.ts", import.meta.url), "utf8"),
  );
  assert.match(galleryRoute, /"\/file\/:filename",\s*\{ config: \{ rateLimit: GLOBAL_GALLERY_FILE_RATE_LIMIT \} \}/u);
  await hitsWallAt(
    ["/api/gallery/c1/images/i1/regenerate", "/api/gallery/c2/images/i2/regenerate"],
    GALLERY_IMAGE_REGENERATE_RATE_LIMIT.max,
  );
  const chatGalleryRoute = await import("node:fs").then((fs) =>
    fs.readFileSync(new URL("../../../packages/server/src/routes/gallery.routes.ts", import.meta.url), "utf8"),
  );
  assert.match(
    chatGalleryRoute,
    /"\/:chatId\/images\/:imageId\/regenerate",\s*\{ config: \{ rateLimit: GALLERY_IMAGE_REGENERATE_RATE_LIMIT \} \}/u,
  );
  assert.match(
    chatGalleryRoute,
    /"\/mari-images\/assets\/:assetId\/regenerate",\s*\{ config: \{ rateLimit: GALLERY_IMAGE_REGENERATE_RATE_LIMIT \} \}/u,
  );
  const spriteRead = await app.inject({ method: "GET", url: "/api/sprites/c1/happy" });
  assert.equal(spriteRead.statusCode, 200, "the rename limit binds only the route that declares it");
  assert.equal(spriteRead.headers["ratelimit-limit"], "600");
  await checkRegisteredLimits();

  await app.listen({ port: 0, host: "127.0.0.1" });
  const { port } = app.server.address() as AddressInfo;
  const origin = `http://127.0.0.1:${port}`;
  assert.equal(await rateLimitOverSocket(port, "POST", "/api/generate"), "60");
  assert.equal(
    await rateLimitOverSocket(port, "POST", `${origin}/api/generate`),
    "60",
    "an absolute-form target hits the route's own wall",
  );
  assert.equal(
    await rateLimitOverSocket(port, "POST", `${origin}/login`),
    String(LOGIN_PAGE_RATE_LIMIT.max),
    "an absolute-form sign-in page request is throttled",
  );
} finally {
  try {
    await app.close();
  } finally {
    await store.remove();
  }
}
console.log(
  "Quick answers, bulk update decline, update runs of package installs, tile packs, the world library, the sign-in pages and routes that only declare a limit hit their own rate limits.",
);
