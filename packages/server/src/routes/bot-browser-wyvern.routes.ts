import type { FastifyInstance } from "fastify";
import { logger } from "../lib/logger.js";
import { fetchBotBrowserJson } from "../services/bot-browser/fetch-json.js";
import { resolveValidatedImage, safeFetch } from "../utils/security.js";
import { notFound } from "../utils/not-found.js";
import { parseUrl } from "../utils/parse-url.js";

const WYVERN_API_BASE = "https://api.wyvern.chat";
const WYVERN_IMAGE_BASE = "https://imagedelivery.net";

export async function botBrowserWyvernRoutes(app: FastifyInstance) {
  // Search characters on Wyvern
  app.get<{
    Querystring: {
      q?: string;
      page?: string;
      limit?: string;
      sort?: string;
      order?: string;
      tags?: string;
      rating?: string;
    };
  }>("/wyvern/search", async (req) => {
    const { q = "", page = "1", limit = "48", sort = "popular", order = "DESC", tags, rating } = req.query;

    const params = new URLSearchParams();
    params.set("limit", limit);
    params.set("page", page);

    if (tags) params.set("tags", tags);

    // Search query — when searching, omit sort so results are global
    if (q) {
      params.set("q", q);
    } else {
      params.set("sort", sort);
      params.set("order", order);
    }

    // Rating filter (SFW = "none", omit for all content)
    if (rating) params.set("rating", rating);

    const data = await fetchBotBrowserJson(`${WYVERN_API_BASE}/exploreSearch/characters?${params}`, {
      allowedHosts: ["api.wyvern.chat"],
      headers: { Accept: "application/json" },
    });
    return data;
  });

  app.get<{ Params: { id: string } }>("/wyvern/character/:id", async (req, reply) => {
    const { id } = req.params;
    if (!id) return reply.status(400).send({ error: "Missing character id" });
    const data = await fetchBotBrowserJson(`${WYVERN_API_BASE}/characters/${id}`, {
      allowedHosts: ["api.wyvern.chat"],
      maxResponseBytes: 8 * 1024 * 1024,
      headers: { Accept: "application/json" },
    });
    return data;
  });

  // Search creators on Wyvern
  app.get<{
    Querystring: { q: string; page?: string; limit?: string };
  }>("/wyvern/search-users", async (req, reply) => {
    const { q, page = "1", limit = "10" } = req.query;
    if (!q) return reply.status(400).send({ error: "Missing query" });
    const params = new URLSearchParams({ q, page, limit });
    const data = await fetchBotBrowserJson(`${WYVERN_API_BASE}/exploreSearch/users?${params}`, {
      allowedHosts: ["api.wyvern.chat"],
      headers: { Accept: "application/json" },
    });
    return data;
  });

  // Get characters by creator
  app.get<{ Params: { uid: string } }>("/wyvern/characters/user/:uid", async (req, reply) => {
    const { uid } = req.params;
    if (!uid) return reply.status(400).send({ error: "Missing user id" });
    const data = await fetchBotBrowserJson(`${WYVERN_API_BASE}/characters/user/${uid}`, {
      allowedHosts: ["api.wyvern.chat"],
      headers: { Accept: "application/json" },
    });
    return data;
  });

  // Proxy Wyvern avatar images
  app.get<{ Params: { "*": string } }>("/wyvern/avatar/*", async (req, reply) => {
    const imgPath = (req.params as Record<string, string>)["*"];
    if (!imgPath) return reply.status(400).send({ error: "Missing image path" });

    // imgPath could be a full imagedelivery.net URL or a partial path
    let url: string;
    if (imgPath.startsWith("http")) {
      url = imgPath;
    } else if (imgPath.includes("imagedelivery.net")) {
      url = `https://${imgPath}`;
    } else {
      // Assume it's an imagedelivery.net CDN ID like "Dv4koOwHQU3XnXLqtl0aVQ/uuid/public"
      url = `${WYVERN_IMAGE_BASE}/${imgPath}`;
    }

    const parsedUrl = parseUrl(url);
    if (parsedUrl?.protocol !== "https:") return reply.status(400).send({ error: "Invalid avatar URL" });
    if (parsedUrl.hostname !== "imagedelivery.net" && !parsedUrl.hostname.endsWith(".imagedelivery.net")) {
      return reply.status(400).send({ error: "Invalid avatar host" });
    }

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 15_000);
    try {
      const res = await safeFetch(parsedUrl, {
        signal: controller.signal,
        policy: { allowedProtocols: ["https:"] },
        maxResponseBytes: 10 * 1024 * 1024,
      });
      if (!res.ok) return notFound(reply, "Avatar not found");
      const buf = Buffer.from(await res.arrayBuffer());
      const image = resolveValidatedImage(buf);
      if (!image) {
        logger.warn(
          "[bot-browser] Wyvern avatar returned unsupported content type: %s",
          res.headers.get("content-type") || "(missing)",
        );
        return reply.status(415).send({ error: "Unsupported avatar content type" });
      }
      return reply.header("Content-Type", image.mimeType).header("Cache-Control", "public, max-age=86400").send(buf);
    } finally {
      clearTimeout(timeout);
    }
  });
}
