// The phone build's card-sites.ts (#11270): the phone apps have no card browser, so /api/bot-browser answers 404 and the
// code that reads those sites is not in the bundle. The client says so where it would open the browser
// (packages/client/src/lib/card-browser.ts).
import type { FastifyInstance } from "fastify";

export async function cardSitesRoutes(_app: FastifyInstance) {}
