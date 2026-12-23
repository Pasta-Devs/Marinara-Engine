// The install route says why it refuses a package version this Engine cannot run, before downloading it: 409 with
// the same capability API message the update check uses, never the error handler's "Internal Server Error".
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { runNamedCases } from "./fixtures/named-cases.js";

const dataDir = mkdtempSync(join(tmpdir(), "marinara-capability-install-refusal-"));
process.env.DATA_DIR = dataDir;
process.env.NODE_ENV = "production";
const source = "https://raw.githubusercontent.com/Pasta-Devs/Marinara-Agents/main";
process.env.MARINARA_AGENT_CATALOG_URL = `${source}/catalog/v2/catalog.json`;
process.env.LOG_LEVEL = "silent";

const serverRequire = createRequire(new URL("../../packages/server/package.json", import.meta.url));
const fastify = serverRequire("fastify") as typeof import("fastify").default;
const { capabilityPackagesRoutes } = await import("../../packages/server/src/routes/capability-packages.routes.js");
const { AppError } = await import("../../packages/server/src/lib/app-error.js");
const { errorHandler } = await import("../../packages/server/src/middleware/error-handler.js");
const { capabilityPackageManager, findCompatibleCapabilityPackageUpdates, needsAppUpdate } =
  await import("../../packages/server/src/services/capability-packages/package-manager.service.js");
const { capabilityPackageManifestSchema, getCapabilityApiCompatibilityIssue, supportedCapabilityApi } =
  await import("../../packages/shared/src/schemas/capability-package.schema.js");

const sha = "a".repeat(64);
function entry(id: string, overrides: Record<string, unknown>) {
  return {
    manifest: capabilityPackageManifestSchema.parse({
      schemaVersion: 2,
      capabilityApi: { major: 1, minor: supportedCapabilityApi.minor },
      builtAgainst: { engineVersion: "2.5.0", engineCommit: "b".repeat(40) },
      id,
      name: id,
      version: "1.0.1",
      description: "Install refusal regression fixture.",
      engine: { min: "2.3.0", maxExclusive: "99.0.0" },
      kind: ["agent"],
      entrypoints: { client: "client.js" },
      files: [{ path: "client.js", sha256: sha, bytes: 1 }],
      permissions: [],
      restartRequired: false,
      ...overrides,
    }),
    artifact: { url: "https://invalid.example/never-download.zip", sha256: sha, bytes: 1 },
  };
}
const newerApi = entry("newer-api", { capabilityApi: { major: 1, minor: supportedCapabilityApi.minor + 1 } });
const newerEngine = entry("newer-engine", { engine: { min: "98.0.0", maxExclusive: "99.0.0" } });
const catalog = { schemaVersion: 1, generatedAt: "2026-10-20T00:00:00.000Z", packages: [newerApi, newerEngine] };

const originalCatalog = capabilityPackageManager.catalog;
const originalFetch = globalThis.fetch;
let downloads = 0;
capabilityPackageManager.catalog = async () => catalog as never;
globalThis.fetch = (async () => {
  downloads += 1;
  throw new Error("a refused package must not be downloaded");
}) as typeof fetch;

const logs: { level: number }[] = [];
const app = fastify({
  logger: {
    level: "warn",
    stream: {
      write(line: string) {
        logs.push(JSON.parse(line));
      },
    },
  },
});
app.setErrorHandler(errorHandler);
await app.register(capabilityPackagesRoutes, { prefix: "/api/capability-packages" });
try {
  const install = (id: string) =>
    app.inject({
      method: "POST",
      url: `/api/capability-packages/${id}/install`,
      payload: { expectedVersion: "1.0.1", expectedArtifactSha256: sha },
    });

  const apiMessage = getCapabilityApiCompatibilityIssue(newerApi.manifest);
  assert.equal(
    apiMessage,
    `Package requires capability API 1.${supportedCapabilityApi.minor + 1}; this Engine supports 1.${supportedCapabilityApi.minor}`,
  );
  const refusedApi = await install("newer-api");
  assert.equal(refusedApi.statusCode, 409, refusedApi.body);
  // "needs_app_update" lets the store word it for people (QC7 p6-04).
  assert.deepEqual(refusedApi.json(), { error: apiMessage, code: "needs_app_update" });

  const refusedEngine = await install("newer-engine");
  assert.equal(refusedEngine.statusCode, 409, refusedEngine.body);
  assert.deepEqual(refusedEngine.json(), {
    error: "Package requires Marinara Engine 98.0.0 to below 99.0.0",
    code: "needs_app_update",
  });
  assert.equal(downloads, 0, "the refusal comes before the download");

  // The update check refuses the same versions, so the two never disagree.
  const installed = [newerApi, newerEngine].map((item) => ({
    id: item.manifest.id,
    version: "1.0.0",
    manifest: { ...item.manifest, version: "1.0.0", capabilityApi: { major: 1, minor: 1 } },
  }));
  assert.deepEqual(findCompatibleCapabilityPackageUpdates(installed as never, catalog as never), []);

  // The catalog marks both before anyone presses Get, so the store shows "Needs app update" (QC7 p6-04); a package
  // this Engine runs is not marked.
  assert.equal(needsAppUpdate(newerApi as never), true);
  assert.equal(needsAppUpdate(newerEngine as never), true);
  assert.equal(needsAppUpdate(entry("current", {}) as never), false);

  // A failure that is not a refusal still goes through the error handler unchanged.
  capabilityPackageManager.catalog = async () => {
    throw new Error("catalog offline");
  };
  const broken = await install("newer-api");
  assert.equal(broken.statusCode, 500);
  assert.deepEqual(broken.json(), { error: "Internal Server Error" });

  const url = "/api/capability-packages/catalog";
  const offline = async () => {
    throw Object.assign(new Error("DNS lookup failed"), { code: "EAI_AGAIN" });
  };
  const fetchStatus = (status: number) => async () => new Response(null, { status });
  const unreachable = { statusCode: 503, code: "catalog_unreachable" };
  const { guardedFetch } = await import("../../packages/server/src/utils/outbound-http.js");
  const read = (response: Response, target?: string) =>
    originalCatalog(
      (url, options) =>
        guardedFetch(
          {
            resolve: async () => [{ address: "8.8.8.8", family: 4 }],
            sendsUnresolvedNames: () => false,
            open: () => ({ send: async () => response, reachedAddress: () => undefined, close: async () => {} }),
            decoders: {},
          },
          target ?? url,
          options,
        ),
      null,
      false,
    );
  await runNamedCases([
    {
      name: "the published catalog distinguishes network and temporary host failures",
      run: async () => {
        for (const fetchCatalog of [offline, fetchStatus(429), fetchStatus(500), fetchStatus(503), fetchStatus(599)]) {
          await assert.rejects(originalCatalog(fetchCatalog, null, false), (error) => {
            assert.ok(error instanceof AppError);
            assert.equal(error.statusCode, unreachable.statusCode);
            assert.equal(error.code, unreachable.code);
            return true;
          });
        }
      },
    },
    {
      name: "a catalog retry and an install share one stack-free warning per cause",
      run: async () => {
        logs.length = 0;
        capabilityPackageManager.catalog = () => originalCatalog(offline, null, false);
        for (const request of [() => app.inject({ url }), () => app.inject({ url }), () => install("newer-api")]) {
          const result = await request();
          assert.equal(result.statusCode, 503, result.body);
          assert.equal(result.json().code, unreachable.code);
        }
        assert.equal(logs.length, 1);
        assert.equal(logs[0].level, 40);
        assert.doesNotMatch(JSON.stringify(logs), /"stack"/u);
        capabilityPackageManager.catalog = () => originalCatalog(fetchStatus(429), null, false);
        assert.equal((await app.inject({ url })).statusCode, 503);
        assert.equal(logs.length, 2);
      },
    },
    {
      name: "response checks keep bad catalog bodies distinct from an unavailable host",
      run: async () => {
        const html = (status: number) => new Response("html", { status, headers: { "content-type": "text/html" } });
        for (const status of [200, 404]) await assert.rejects(read(html(status)), /content type is not allowed/u);
        await assert.rejects(read(new Response("x".repeat(2 * 1024 * 1024 + 1))), /response exceeded/u);
        for (const status of [429, 502]) await assert.rejects(read(html(status)), unreachable);
      },
    },
    {
      name: "a catalog URL refused before the request keeps its diagnostic",
      run: async () => {
        await assert.rejects(
          read(new Response(), "http://example.com/catalog.json"),
          /protocol 'http' is not allowed/u,
        );
        await assert.rejects(read(new Response(), "https://localhost/catalog.json"), /local or reserved/u);
        await assert.rejects(read(new Response(), "invalid URL"), /Invalid URL/u);
      },
    },
    {
      name: "a dropped response body keeps the catalog host's error status",
      run: async () => {
        const cause = new DOMException("read interrupted", "TimeoutError");
        const interrupted = (status: number) =>
          new Response(
            new ReadableStream({
              start(controller) {
                controller.error(cause);
              },
            }),
            {
              status,
              headers: { "content-type": "application/json" },
            },
          );
        await assert.rejects(read(interrupted(404)), { responseStatus: 404, name: "TimeoutError", cause });
        for (const status of [200, 429, 502]) await assert.rejects(read(interrupted(status)), unreachable);
      },
    },
    {
      name: "missing, malformed and off-source catalogs keep their own failures",
      run: async () => {
        await assert.rejects(originalCatalog(fetchStatus(404), null, false), /Catalog request failed with HTTP 404/u);
        await assert.rejects(
          originalCatalog(async () => new Response("{"), null, false),
          SyntaxError,
        );
        await assert.rejects(
          originalCatalog(async () => Response.json({}), null, false),
          { name: "ZodError" },
        );
        await assert.rejects(
          originalCatalog(async () => Response.json(catalog), null, false),
          /canonical Marinara-Agents artifact URL/u,
        );
      },
    },
    {
      name: "a successful read after an outage still serves the current catalog",
      run: async () => {
        const current = entry("current", {});
        current.artifact.url = `${source}/artifacts/current-1.0.1.zip`;
        const published = { ...catalog, packages: [{ ...current, category: "misc" }] };
        capabilityPackageManager.catalog = () => originalCatalog(async () => Response.json(published), null, false);
        const result = await app.inject({ url });
        assert.equal(result.statusCode, 200, result.body);
        const { provenance, ...body } = result.json();
        assert.equal(provenance.kind, "official");
        assert.deepEqual(body, published);
      },
    },
  ]);
} finally {
  capabilityPackageManager.catalog = originalCatalog;
  globalThis.fetch = originalFetch;
  await app.close();
  rmSync(dataDir, { recursive: true, force: true });
}
console.log("Refused package installs answer 409 with the capability API or Engine version they need.");
