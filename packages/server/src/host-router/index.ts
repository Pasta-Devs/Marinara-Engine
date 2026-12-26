// The host router: the Engine's route modules answering web Requests without Fastify's HTTP server, for hosts that
// have no Node (a phone app's web view). Node keeps using Fastify; the phone's entry (core-entry.ts) runs the core on it.
export { HostRouter, headersFromPairs, incomingFrom, type Incoming } from "./router.js";
export { HostRouterUnsupportedError } from "./errors.js";
export { headerPairsOf } from "./raw.js";
