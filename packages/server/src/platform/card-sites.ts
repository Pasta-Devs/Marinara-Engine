// The sites the card browser searches: ChubAI, JannyAI, Pygmalion, Wyvern and DataCat, all under /api/bot-browser. The
// phone build registers none of them (platform-web/card-sites.ts).
import type { FastifyInstance } from "fastify";
import { botBrowserRoutes } from "../routes/bot-browser.routes.js";
import { botBrowserDatacatRoutes } from "../routes/bot-browser-datacat.routes.js";
import { botBrowserJannyRoutes } from "../routes/bot-browser-janny.routes.js";
import { botBrowserPygmalionRoutes } from "../routes/bot-browser-pygmalion.routes.js";
import { botBrowserWyvernRoutes } from "../routes/bot-browser-wyvern.routes.js";

export async function cardSitesRoutes(app: FastifyInstance) {
  await app.register(botBrowserRoutes);
  await app.register(botBrowserJannyRoutes);
  await app.register(botBrowserPygmalionRoutes);
  await app.register(botBrowserWyvernRoutes);
  await app.register(botBrowserDatacatRoutes);
}
