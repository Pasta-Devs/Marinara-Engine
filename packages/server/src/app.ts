// The computer's app: Fastify, and what serves the network around the core's start-up (core-startup.ts), which the
// phone app runs on the host router (core-entry.ts). index.ts listens with what this returns.
import Fastify, { type FastifyBaseLogger } from "fastify";
import { holdInjectUntilRegistered } from "./lib/fastify-inject-gate.js";
import cors from "@fastify/cors";
import multipart from "@fastify/multipart";
import fastifyStatic from "@fastify/static";
import {
  addCoreReplyHooks,
  beginCoreStart,
  MAX_UPLOAD_BYTES,
  openCore,
  registerCoreRoutes,
  startCoreServices,
} from "./core-startup.js";
import { capabilityModuleRuntime } from "./services/capability-packages/capability-module-runtime.service.js";
import { capabilityRouteHandover } from "./services/capability-packages/capability-package-gates.js";
import { setCapabilityRouteHost } from "./services/capability-packages/capability-route-registration.service.js";
import { appWindowHook } from "./middleware/app-window.js";
import { ipAllowlistHook } from "./middleware/ip-allowlist.js";
import { basicAuthHook } from "./middleware/basic-auth.js";
import { csrfProtectionHook } from "./middleware/csrf-protection.js";
import { DEFAULT_API_RATE_LIMIT, rateLimitAfterAccessHook, rateLimitHook } from "./middleware/rate-limit.js";
import { securityHeadersHook } from "./middleware/security-headers.js";
import { compressJsonHook } from "./platform/compress-json.js";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { isRequestLoggingDisabled } from "./config/runtime-config.js";
import { corsDelegate } from "./config/cors-config.js";
import { pathExists } from "./platform/files.js";
import { createClientNotFoundHandler, createClientStaticOptions } from "./platform/client-static-config.js";
import { hostValidationHook } from "./middleware/host-validation.js";
import { androidLocalAuthHook, androidLocalLoginRoute } from "./middleware/android-local-auth.js";
import { followLogLevel, logger, prettyLogs, protectTerminalLogger } from "./lib/logger.js";
import { genRequestId, registerRequestLogging, RequestLogController } from "./lib/request-logging.js";
import { registerHealthRoute } from "./routes/health.routes.js";

export async function buildApp(https?: { cert: Buffer; key: Buffer }) {
  const core = beginCoreStart();
  const logController = new RequestLogController({ disableRequestLogging: isRequestLoggingDisabled() });
  const app = Fastify({
    // Restart has its own bounded fallback; normal shutdown must not interrupt active generations.
    forceCloseConnections: false,
    // Request lines go through the shared logger (lib/logger.ts), so they carry the
    // same bootId, serializers and context fields as every other server line.
    loggerInstance: logger as FastifyBaseLogger,
    logController,
    genReqId: genRequestId,
    bodyLimit: MAX_UPLOAD_BYTES, // General-route default; transfer routes opt into streamed or unbounded imports.
    ...(https && { https }),
  });
  // app.log shares the shared logger's stream, which logger.ts already protects; this
  // is a no-op then and only matters if Fastify is ever given its own stream again.
  protectTerminalLogger(app.log, prettyLogs);
  // Hold internal inject() calls until every route, hook and package is registered (see fastify-inject-gate.ts).
  const releaseInjectGate = holdInjectUntilRegistered(app);
  const stopFollowingLogLevel = followLogLevel(app.log);
  app.addHook("onClose", async () => stopFollowingLogLevel());
  // requestId on every line of a request, echoed as x-request-id.
  registerRequestLogging(app, logController);

  // Before anything else reads a request's headers: the desktop app's window sends its secret in one.
  app.addHook("onRequest", appWindowHook);

  // Runs before host validation so its 421 refusals also carry the security headers.
  app.addHook("onRequest", securityHeadersHook);

  // Reject attacker-controlled DNS names before CORS or loopback trust can
  // treat a rebound browser request as same-origin local traffic.
  app.addHook("onRequest", hostValidationHook);

  // Plugins
  // CORS uses a per-request delegator so the trusted set is re-read each request (CORS_ORIGINS
  // hot-reloads without a restart) AND so same-origin requests (Origin matches the request's Host
  // header) are auto-allowed regardless of configuration. @fastify/cors expects the delegator to be
  // returned from a factory function passed as the plugin options. See cors-config.ts.
  await app.register(cors, () => corsDelegate);

  await app.register(multipart, {
    limits: {
      fileSize: MAX_UPLOAD_BYTES,
    },
  });

  await openCore(app, core);

  app.addHook("onRequest", ipAllowlistHook);

  // Lightweight API abuse throttling
  app.addHook("onRequest", rateLimitHook);

  // HTTP Basic Auth
  app.addHook("onRequest", basicAuthHook);

  // CSRF / Origin protection for unsafe requests
  app.addHook("onRequest", csrfProtectionHook);

  // APK-managed Termux installs use a per-install secret so unrelated Android
  // apps cannot inherit the server's ordinary loopback trust.
  app.addHook("onRequest", androidLocalAuthHook);
  app.addHook("onRequest", rateLimitAfterAccessHook);

  // Last, so only an admitted request reaches a package: package routes live on their own instances.
  app.addHook("onRequest", capabilityRouteHandover);
  // Before close() waits for open requests: nothing further loads, and held requests are answered.
  app.addHook("preClose", async () => capabilityModuleRuntime.beginStop());

  // Compress API JSON (never SSE or file streams)
  app.addHook("onSend", compressJsonHook);

  // API file routes use reply.sendFile even when the client build is absent.
  // Decorate once without exposing a static route; production assets register below.
  await app.register(fastifyStatic, { serve: false });

  await registerCoreRoutes(app, androidLocalLoginRoute);
  // One per package activation: set up like the Engine in everything but the onRequest checks, which have
  // already run when a request is handed over.
  const createPackageApp = async () => {
    const packageApp = Fastify({
      forceCloseConnections: false,
      loggerInstance: logger as FastifyBaseLogger,
      logController: new RequestLogController({ disableRequestLogging: true }),
      genReqId: genRequestId,
      bodyLimit: MAX_UPLOAD_BYTES,
    });
    registerRequestLogging(packageApp, new RequestLogController({ disableRequestLogging: true }));
    // A route's own limit is only known here. The Engine's hooks counted the request against its shared rules.
    packageApp.addHook("onRequest", (request, reply, done) => {
      const limit = request.routeOptions.config?.rateLimit;
      if (!limit || limit === DEFAULT_API_RATE_LIMIT) return done();
      if (limit.scope === "afterAccess") return rateLimitAfterAccessHook(request, reply, done);
      if (limit.scope === "shared") return done();
      return rateLimitHook(request, reply, done);
    });
    await packageApp.register(multipart, { limits: { fileSize: MAX_UPLOAD_BYTES } });
    for (const name of ["db", "activeGenerations", "activeAgentRuns", "multiplayer"] as const) {
      const shared = app as unknown as Record<string, unknown>;
      if (app.hasDecorator(name)) packageApp.decorate(name, shared[name] as never);
    }
    addCoreReplyHooks(packageApp);
    packageApp.addHook("onSend", compressJsonHook);
    await packageApp.register(fastifyStatic, { serve: false });
    // A package's inject() reaches the whole app, not only its own routes.
    (packageApp as unknown as { inject: unknown }).inject = (...args: unknown[]) =>
      (app.inject as (...args: unknown[]) => unknown)(...args);
    setCapabilityRouteHost(packageApp, app);
    return packageApp;
  };
  await startCoreServices(app, core, { createPackageApp });

  // Serve client build in production
  const __dirname = dirname(fileURLToPath(import.meta.url));
  const clientDist = resolve(__dirname, "..", "..", "client", "dist");
  const clientIndex = resolve(clientDist, "index.html");
  if (pathExists(clientIndex)) {
    await app.register(fastifyStatic, createClientStaticOptions(clientDist));

    // Only navigation falls back to HTML; missing modules must remain a 404.
    app.setNotFoundHandler(createClientNotFoundHandler(clientIndex));
  } else {
    app.log.warn(
      "Client build entry not found at %s; serving API only. Run `pnpm build` to build the frontend.",
      clientIndex,
    );
  }

  registerHealthRoute(app);

  releaseInjectGate();
  return app;
}
