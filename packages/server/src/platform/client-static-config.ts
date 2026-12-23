import type { FastifyStaticOptions } from "@fastify/static";
import type { FastifyReply, FastifyRequest } from "fastify";
import { readFile } from "node:fs/promises";
import { basename, resolve, sep } from "node:path";
import { notFound } from "../utils/not-found.js";

const REVALIDATE_FILES = new Set(["index.html"]);
const NO_STORE_FILES = new Set(["manifest.json", "sw.js"]);
const PICTURE = /\.(?:avif|gif|ico|jpe?g|png|svg|webp)$/u;

export function createClientNotFoundHandler(clientIndex: string) {
  return async (req: FastifyRequest, reply: FastifyReply) => {
    const pathname = new URL(req.url, "http://localhost").pathname;
    const acceptsHtml = req.headers.accept?.split(",").some((range) => {
      const [type, ...parameters] = range.split(";").map((part) => part.trim().toLowerCase());
      const quality = parameters.find((parameter) => parameter.startsWith("q="))?.slice(2) ?? "1";
      return type === "text/html" && /^(?:0(?:\.\d{0,3})?|1(?:\.0{0,3})?)$/.test(quality) && Number(quality) > 0;
    });
    const destination = req.headers["sec-fetch-dest"];
    const isNavigation =
      (req.method === "GET" || req.method === "HEAD") &&
      (destination === undefined || ["document", "iframe", "frame"].includes(String(destination))) &&
      (acceptsHtml || (req.headers.accept === undefined && destination === "document"));
    reply.header("Cache-Control", "no-store");
    if (pathname === "/api" || pathname.startsWith("/api/") || pathname.startsWith("/assets/") || !isNavigation) {
      return notFound(reply, "Not Found");
    }
    reply.header("Cache-Control", "no-cache, must-revalidate");
    reply.header("Pragma", "no-cache");
    reply.header("Expires", "0");
    return reply.type("text/html; charset=utf-8").send(await readFile(clientIndex));
  };
}

export function createClientStaticOptions(clientDist: string): FastifyStaticOptions {
  const immutableAssetPrefix = `${resolve(clientDist, "assets")}${sep}`;
  const mariSpritePrefix = `${resolve(clientDist, "sprites", "mari")}${sep}`;

  return {
    root: clientDist,
    prefix: "/",
    wildcard: false,
    decorateReply: false,
    // @fastify/static applies its generated Cache-Control header after
    // setHeaders. Disable that default so the update-safe policies below win.
    cacheControl: false,
    // Send the client build's .br/.gz copies (client scripts/precompress.mjs) to browsers that accept them, else
    // the plain file. The copies get no routes of their own. The SPA fallback above reads index.html itself and
    // stays plain (a few KB).
    preCompressed: true,
    globIgnore: ["**/*.br", "**/*.gz"],
    setHeaders(res, filePath) {
      // filePath is the copy actually sent, so index.html.br must keep index.html's policy.
      const fileName = basename(filePath).replace(/\.(?:br|gz)$/u, "");

      if (REVALIDATE_FILES.has(fileName)) {
        res.header("Cache-Control", "no-cache, must-revalidate");
        res.header("Pragma", "no-cache");
        res.header("Expires", "0");
        return;
      }

      if (NO_STORE_FILES.has(fileName)) {
        res.header("Cache-Control", "no-store, no-cache, must-revalidate");
        res.header("Pragma", "no-cache");
        res.header("Expires", "0");
        return;
      }

      // Vite fingerprints every file emitted beneath dist/assets, including
      // lazy JS chunks, CSS, and fonts. Those URLs are safe to cache forever.
      // So are the addresses of Professor Mari's sprite packs that carry
      // ?v=MARI_SPRITE_VERSION (the client's lib/mari-work-animations.ts).
      const versionedSprite = filePath.startsWith(mariSpritePrefix) && "v" in (res.request.query as object);
      if (filePath.startsWith(immutableAssetPrefix) || versionedSprite) {
        res.header("Cache-Control", "public, max-age=31536000, immutable");
        return;
      }

      // Every other picture keeps its name when it is replaced (home/, tactical/, the icons). For a day after
      // its download the browser does not ask for it again, so an update's new picture shows within that day.
      if (PICTURE.test(fileName)) res.header("Cache-Control", "public, max-age=86400");
    },
  };
}
