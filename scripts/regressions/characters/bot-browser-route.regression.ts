import assert from "node:assert/strict";
import Fastify from "../../../packages/server/node_modules/fastify/fastify.js";
import { cardSitesRoutes } from "../../../packages/server/src/platform/card-sites.js";
import { botBrowserRoutes } from "../../../packages/server/src/routes/bot-browser.routes.js";

let capturedUrl: URL | null = null;
const app = Fastify();

await app.register(botBrowserRoutes, {
  prefix: "/api/bot-browser",
  fetchJson: async (url) => {
    capturedUrl = new URL(url);
    return { data: { nodes: [], count: 0 } };
  },
});

try {
  const response = await app.inject({
    method: "GET",
    url: "/api/bot-browser/chub/search?q=clockwork&page=2&nsfw=true",
  });

  assert.equal(response.statusCode, 200);
  assert.ok(capturedUrl, "Chub search route should make an outbound request");
  assert.equal(capturedUrl.hostname, "api.chub.ai");
  assert.equal(capturedUrl.pathname, "/search");
  assert.equal(capturedUrl.searchParams.get("namespace"), "characters");
  assert.equal(capturedUrl.searchParams.get("nsfw"), "true");
  assert.equal(capturedUrl.searchParams.get("nsfl"), "true");
  assert.equal(capturedUrl.searchParams.get("nsfw_only"), "false");
  assert.equal(capturedUrl.searchParams.get("chub"), "true");
  assert.equal(capturedUrl.searchParams.get("count"), "true");
} finally {
  await app.close();
}

// Requests that lack what their route needs are told so. They answered 500, which reads as the Engine failing.
const sites = Fastify();
await sites.register(cardSitesRoutes, { prefix: "/api/bot-browser" });
try {
  for (const [path, error] of [
    ["pygmalion/character", "Missing character id"],
    ["pygmalion/avatar/", "Missing asset path"],
    // A parameter sent twice reaches a route as a list.
    ...[
      ["pygmalion/search", "tagsInclude"],
      ["pygmalion/search", "tagsExclude"],
      ["pygmalion/search", "q"],
      ["pygmalion/character", "id"],
      ["datacat/recent", "tagIds"],
      ["datacat/recent", "q"],
      ["datacat/tags", "activeTagIds"],
    ].map(([route, name]) => [`${route}?${name}=1&${name}=2`, `${name} was sent more than once`]),
    ["wyvern/character/", "Missing character id"],
    ["wyvern/avatar/", "Missing image path"],
    ["wyvern/avatar/http:%2F%2F", "Invalid avatar URL"],
    ["wyvern/avatar/http:%2F%2Fimagedelivery.net%2Fa", "Invalid avatar URL"],
    ["datacat/character/", "Missing character id"],
    ["datacat/download/", "Missing character id"],
    ["datacat/avatar/", "Missing avatar path"],
    ["janny/character/", "Missing character ID"],
    ["janny/avatar/", "Missing avatar path"],
    ["chub/character/", "Missing character path"],
    ["chub/download/", "Missing character path"],
    ["chub/avatar/", "Missing avatar path"],
  ]) {
    const answer = await sites.inject({ method: "GET", url: `/api/bot-browser/${path}` });
    assert.deepEqual([answer.statusCode, answer.json()], [400, { error }], path);
  }
} finally {
  await sites.close();
}

console.log("Bot Browser route regression checks passed.");
