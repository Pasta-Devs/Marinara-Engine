// Pins how a computer's buildApp() starts: the start-up phases in order, and every route's hooks per type in the order
// Fastify runs them (it runs the hooks of one type in the order they were added). The start-up is shared with the phone
// build (core-startup.ts), so a step or a hook moving between app.ts and the shared start-up must leave both unchanged.
// The hook lists come from Fastify's own route table (printRoutes with includeHooks), so they show what a request
// meets. Not covered here: onClose order (robustness-shutdown-safety covers the stop steps) and the log lines.
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { COMPUTER_STARTUP_PHASES } from "../fixtures/core-startup-phases.js";
import { runNamedCases } from "../fixtures/named-cases.js";

const dataDir = mkdtempSync(join(tmpdir(), "marinara-startup-sequence-"));
process.on("exit", () => rmSync(dataDir, { recursive: true, force: true }));
process.env.DATA_DIR = dataDir;
process.env.FILE_STORAGE_DIR = join(dataDir, "storage");
process.env.NODE_ENV = "test";
process.env.MARINARA_ENV_FILE = join(dataDir, ".env");
for (const key of ["ADMIN_SECRET", "BASIC_AUTH_USER", "BASIC_AUTH_PASS", "AUTO_CREATE_DEFAULT_CONNECTION"]) {
  delete process.env[key];
}

const { buildApp } = await import("../../../packages/server/src/app.js");
const { startup } = await import("../../../packages/server/src/lib/startup-timeline.js");

const app = await buildApp();
await app.ready();

// The app-wide hooks of each type, in the order every route meets them. A route or a plugin can add its own after them
// (the profile import's body limit in preParsing, Fastify's HEAD handler at the end of onSend).
const APP_WIDE_HOOKS: Record<string, string[]> = {
  onRequest: [
    "anonymous()", // request logging (lib/request-logging.ts)
    "appWindowHook()", // before anything reads the headers: it takes the desktop app's window secret off them
    "securityHeadersHook()",
    "hostValidationHook()",
    "handleCors()",
    "anonymous()", // @fastify/multipart
    "ipAllowlistHook()",
    "rateLimitHook()",
    "basicAuthHook()",
    "csrfProtectionHook()",
    "androidLocalAuthHook()",
    "rateLimitAfterAccessHook()",
    "capabilityRouteHandover()",
  ],
  preParsing: [],
  preValidation: ["anonymous()"], // request logging
  // The chat session, then the fallback notifier: both the core's.
  preHandler: ["openCodeSessionHook()", "anonymous()"],
  // The core's no-store header, then the computer's compression.
  onSend: ["anonymous()", "compressJsonHook()"],
  onResponse: ["anonymous()"], // @fastify/multipart
  onRequestAbort: ["anonymous()"], // request logging
};

/** Every route's hook lists as Fastify's route table prints them: [method and path, type, names]. */
function routeHooks(table: string): Array<[string, string, string[]]> {
  const found: Array<[string, string, string[]]> = [];
  let route = "";
  for (const line of table.split("\n")) {
    const hooks = /• \((\w+)\) (\[.*\])/u.exec(line);
    if (hooks) found.push([route, hooks[1], JSON.parse(hooks[2]) as string[]]);
    else if (line.trim()) route = line.replace(/^[│├└─ ]+/u, "");
  }
  return found;
}

await runNamedCases([
  {
    name: "the start-up phases run in the same order",
    run: () => {
      const phases = startup.phases();
      assert.deepEqual(
        phases.map((phase) => phase.stage),
        [...COMPUTER_STARTUP_PHASES],
      );
      assert.deepEqual(
        phases.filter((phase) => phase.outcome !== "ok"),
        [],
      );
    },
  },
  {
    name: "every route meets the app-wide hooks per type in the same order",
    run: () => {
      const found = routeHooks(app.printRoutes({ includeHooks: true, commonPrefix: false }));
      assert.ok(found.length > 1000, `the route table lists ${found.length} hook lists`);
      for (const [route, type, names] of found) {
        const appWide = APP_WIDE_HOOKS[type];
        assert.ok(appWide, `${route}: unexpected ${type} hooks ${JSON.stringify(names)}`);
        assert.deepEqual(names.slice(0, appWide.length), appWide, `${route}: ${type} hooks`);
      }
      // With a client build the static files' "/" route is the tree's root, and the routes under it print without it.
      const health = found.filter(([route]) => route.replace(/^\/?/u, "/") === "/api/health (GET)");
      assert.deepEqual(
        Object.fromEntries(health.map(([, type, names]) => [type, names])),
        Object.fromEntries(Object.entries(APP_WIDE_HOOKS).filter(([, names]) => names.length > 0)),
        "GET /api/health carries only the app-wide hooks",
      );
    },
  },
  {
    name: "a request passes the chain and gets the core's no-store header",
    run: async () => {
      const response = await app.inject({ method: "GET", url: "/api/health" });
      assert.equal(response.statusCode, 200);
      assert.equal(response.headers["cache-control"], "no-store");
      assert.equal(response.json().status, "ok");
    },
  },
]);

await app.close();
