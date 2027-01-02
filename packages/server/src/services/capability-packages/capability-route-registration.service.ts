import type {
  FastifyContextConfig,
  FastifyInstance,
  FastifyPluginAsync,
  FastifyReply,
  FastifyRequest,
  RouteHandlerMethod,
  RouteShorthandOptions,
} from "fastify";
import type { InjectOptions } from "fastify";
import type { InstalledCapabilityPackage } from "@marinara-engine/shared";
import { DEFAULT_API_RATE_LIMIT } from "../../middleware/rate-limit.js";
import { requirePrivilegedAccess } from "../../middleware/privileged-gate.js";
import { notFound } from "../../utils/not-found.js";
import { readableStreamFrom } from "../../utils/readable-stream-from.js";
import { safeCompareString } from "../../platform/safe-compare.js";

type Cleanup = () => void;
type RouteMethod = "DELETE" | "GET" | "PATCH" | "POST" | "PUT";
type RouteDefinition = {
  method: RouteMethod;
  path: string;
  options: Record<string, unknown>;
  handler: RouteHandlerMethod;
};
type RouteSlot = {
  packageId: string;
  active: boolean;
  handler: RouteHandlerMethod;
  internalRouteState: InternalRouteState;
  registrations: number;
};
type PreparedRoute = RouteDefinition & { key: string; path: string; existing?: RouteSlot };
type InternalRouteState = { packageId: string; active: boolean; registrations: number; token: string };
type ContentTypeParser = Parameters<FastifyInstance["addContentTypeParser"]>;

const slotsByApp = new WeakMap<FastifyInstance, Map<string, RouteSlot>>();
const internalRoutesByApp = new WeakMap<FastifyInstance, Map<string, InternalRouteState>>();
const INTERNAL_ROUTE_HEADER = "x-marinara-internal-route";
/** The route handlers registerCapabilityWebRoutes made, which take a body of any type. */
const webRouteHandlers = new WeakSet<RouteHandlerMethod>();
/** Requests whose body acceptAnyBodyOnWebRoutes let through, unread, for a web route. */
const anyBodyRequests = new WeakSet<FastifyRequest>();
/**
 * The handlers of live GET web routes marked `media`, which take the access the Engine's own media file routes take.
 * A registration's cleanup takes its handlers out, even when the route keeps one of them.
 */
const mediaRouteHandlers = new WeakSet<RouteHandlerMethod>();
/** Requests that skipped the package gate because their route was a media route when they arrived. */
const mediaRequests = new WeakSet<FastifyRequest>();
// Fastify's hasContentTypeParser("*") never finds the catch-all, so the apps that have it are kept here.
const appsTakingAnyBody = new WeakSet<FastifyInstance>();

/** The package instances behind each listening app that answer requests now, by package id. */
const openRoutesByApp = new WeakMap<FastifyInstance, Map<string, FastifyInstance>>();
/** A package instance that has started: like a listening app, it takes no new route or parser. */
const startedApps = new WeakSet<FastifyInstance>();
/** The listening app a package instance serves behind. */
const mainApps = new WeakMap<FastifyInstance, FastifyInstance>();

export function setCapabilityRouteHost(packageApp: FastifyInstance, main: FastifyInstance) {
  mainApps.set(packageApp, main);
}

export function openCapabilityRoutes(main: FastifyInstance, packageId: string, packageApp: FastifyInstance) {
  const open = openRoutesByApp.get(main) ?? new Map<string, FastifyInstance>();
  openRoutesByApp.set(main, open.set(packageId, packageApp));
  startedApps.add(packageApp);
}

export function closeCapabilityRoutes(main: FastifyInstance, packageId: string, packageApp?: FastifyInstance) {
  const open = openRoutesByApp.get(main);
  if (packageApp && open?.get(packageId) === packageApp) open.delete(packageId);
}

/** The package instance that has a route for this request. /api/<package id> belongs to that package alone. */
export function capabilityRouteOwner(request: FastifyRequest, isPackageId: boolean): FastifyInstance | undefined {
  const open = openRoutesByApp.get(request.server);
  if (!open) return undefined;
  const own = open.get(apiSegment(request.url));
  const candidates = own ? [own] : isPackageId ? [] : [...open.values()];
  return candidates.find((app) => app.findRoute({ method: request.method as RouteMethod, url: request.url }));
}

export function apiSegment(url: string): string {
  return url.split("?", 1)[0]!.split("/")[2] ?? "";
}

function routeKey(method: RouteMethod, path: string) {
  return `${method} ${path}`;
}

function carriesInternalRouteToken(request: FastifyRequest, state: InternalRouteState) {
  const provided = request.headers[INTERNAL_ROUTE_HEADER];
  if (!state.active || typeof provided !== "string") return false;
  return safeCompareString(provided, state.token);
}

/**
 * The live package route Fastify matched, if any. request.server is the Fastify instance the route was registered
 * on, which is its slotsByApp key.
 */
function activeSlotFor(request: FastifyRequest) {
  const url = request.routeOptions.url;
  const slot = url ? slotsByApp.get(request.server)?.get(routeKey(request.method as RouteMethod, url)) : undefined;
  return slot?.active ? slot : undefined;
}

/**
 * Whether the request is a runCapabilityInternalRoute call to an active package route: the route
 * Fastify matched belongs to a live registration, and the header carries that registration's token.
 */
export function isCapabilityInternalRouteRequest(request: FastifyRequest): boolean {
  if (request.is404) {
    // The Engine's access hooks run before the request is handed to the package that has the route.
    const own = openRoutesByApp.get(request.server)?.get(apiSegment(request.url));
    return [...((own && internalRoutesByApp.get(own)) ?? [])].some(
      ([prefix, state]) => request.url.startsWith(prefix) && carriesInternalRouteToken(request, state),
    );
  }
  const slot = activeSlotFor(request);
  return !!slot && carriesInternalRouteToken(request, slot.internalRouteState);
}

function normalizeRoute(method: RouteMethod, path: string, optionsOrHandler: unknown, maybeHandler?: unknown) {
  const handler = (typeof optionsOrHandler === "function" ? optionsOrHandler : maybeHandler) as RouteHandlerMethod;
  if (typeof handler !== "function") throw new Error(`Capability route ${method} ${path} has no handler`);
  return {
    method,
    path,
    options:
      typeof optionsOrHandler === "object" && optionsOrHandler ? (optionsOrHandler as Record<string, unknown>) : {},
    handler,
  } satisfies RouteDefinition;
}

function createRouteCollector(definitions: RouteDefinition[]) {
  const register = (method: RouteMethod) => (path: string, optionsOrHandler: unknown, handler?: unknown) => {
    definitions.push(normalizeRoute(method, path, optionsOrHandler, handler));
  };
  return {
    delete: register("DELETE"),
    get: register("GET"),
    patch: register("PATCH"),
    post: register("POST"),
    put: register("PUT"),
  };
}

function createCapabilityRouteApi(definitions: RouteDefinition[], parsers: ContentTypeParser[]) {
  return Object.assign(createRouteCollector(definitions), {
    addContentTypeParser: (...args: ContentTypeParser) => {
      parsers.push(args);
    },
  });
}

export async function registerCapabilityPrivilegedRoutes(
  app: FastifyInstance,
  installed: InstalledCapabilityPackage,
  routes: FastifyPluginAsync,
  options: { prefix: string },
): Promise<Cleanup> {
  if (!installed.manifest.permissions.includes("routes")) {
    throw new Error(`Capability package ${installed.id} must declare the routes permission`);
  }
  const packagePrefix = `/api/${installed.id}`;
  if (options.prefix !== packagePrefix && !options.prefix.startsWith(`${packagePrefix}/`)) {
    throw new Error(`Capability package ${installed.id} route prefix must be under ${packagePrefix}`);
  }

  const definitions: RouteDefinition[] = [];
  const parsers: ContentTypeParser[] = [];
  await routes(createCapabilityRouteApi(definitions, parsers) as unknown as FastifyInstance, {});
  const slots = slotsByApp.get(app) ?? new Map<string, RouteSlot>();
  slotsByApp.set(app, slots);
  const internalRoutes = internalRoutesByApp.get(app) ?? new Map<string, InternalRouteState>();
  internalRoutesByApp.set(app, internalRoutes);
  const prepared: PreparedRoute[] = definitions.map((definition) => {
    const suffix =
      definition.path === "/" ? "" : definition.path.startsWith("/") ? definition.path : `/${definition.path}`;
    const path = `${options.prefix}${suffix}`;
    const key = routeKey(definition.method, path);
    const existing = slots.get(key);
    if (existing && existing.packageId !== installed.id) {
      throw new Error(`Capability route ${key} is already registered by ${existing.packageId}`);
    }
    const engine = mainApps.get(app) ?? app;
    if (
      !existing &&
      (app.hasRoute({ method: definition.method, url: path }) ||
        engine.hasRoute({ method: definition.method, url: path }))
    ) {
      throw new Error(`Capability route ${key} conflicts with an Engine route`);
    }
    return { ...definition, key, path, existing };
  });
  const duplicate = prepared.find(
    (definition, index) => prepared.findIndex((candidate) => candidate.key === definition.key) !== index,
  );
  if (duplicate) {
    throw new Error(`Capability package ${installed.id} registered duplicate route ${duplicate.key}`);
  }
  const closed = app.server.listening || startedApps.has(app);
  if (closed && prepared.some((definition) => !definition.existing)) {
    throw new Error(
      `Capability package ${installed.id} must be restarted before new privileged routes can be activated`,
    );
  }
  if (closed && parsers.length > 0) {
    throw new Error(
      `Capability package ${installed.id} must be restarted before new content type parsers can be activated`,
    );
  }

  const ownedSlots: RouteSlot[] = [];
  const internalRouteState = internalRoutes.get(options.prefix) ?? {
    packageId: installed.id,
    active: false,
    registrations: 0,
    token: crypto.randomUUID(),
  };
  const previousSlots = new Map<
    RouteSlot,
    Pick<RouteSlot, "active" | "handler" | "internalRouteState" | "registrations">
  >();
  const appliedParsers: ContentTypeParser[] = [];
  try {
    for (const parser of parsers) {
      app.addContentTypeParser(...parser);
      appliedParsers.push(parser);
    }
    internalRouteState.registrations += 1;
    internalRouteState.active = true;
    internalRoutes.set(options.prefix, internalRouteState);
    for (const definition of prepared) {
      if (definition.existing) {
        previousSlots.set(definition.existing, {
          active: definition.existing.active,
          handler: definition.existing.handler,
          internalRouteState: definition.existing.internalRouteState,
          registrations: definition.existing.registrations,
        });
        definition.existing.active = true;
        definition.existing.handler = definition.handler;
        definition.existing.internalRouteState = internalRouteState;
        definition.existing.registrations += 1;
        ownedSlots.push(definition.existing);
        continue;
      }
      const slot: RouteSlot = {
        packageId: installed.id,
        active: true,
        handler: definition.handler,
        internalRouteState,
        registrations: 1,
      };
      slots.set(definition.key, slot);
      ownedSlots.push(slot);
      // Fastify keeps a route's first options, so a route a Fastify plugin made keeps that plugin's hooks and never skips
      // the gate as a media route, until the Engine restarts. A web route's first options hold only its bodyLimit.
      const madeByWebRoute = webRouteHandlers.has(definition.handler);
      // Installing a package needs admin rights, so its routes are trusted code:
      // a browser signed in with the login may use them without the admin secret.
      const passesGate = (request: FastifyRequest, reply: FastifyReply) =>
        requirePrivilegedAccess(request, reply, {
          feature: `${installed.manifest.name} package routes`,
          signedIn: true,
        });
      const onRequest = async (request: FastifyRequest, reply: FastifyReply) => {
        if (!slot.active) return notFound(reply, "Capability routes are not active");
        if (carriesInternalRouteToken(request, slot.internalRouteState)) return;
        // Capability API 1.869: <video>, <audio> and <img> send neither the admin secret nor the CSRF header, so a
        // media file route gets only the checks every request passes in app.ts, as /api/avatars/file does.
        if (madeByWebRoute && mediaRouteHandlers.has(slot.handler)) {
          mediaRequests.add(request);
          return;
        }
        if (!passesGate(request, reply)) return reply;
      };
      // Preserve package settings. A separate default bucket for each endpoint would multiply the IP allowance.
      const config = definition.options.config as FastifyContextConfig | undefined;
      const { handler: _ignored, ...optionsForRoute } = definition.options;
      const routeOptions: RouteShorthandOptions = {
        ...optionsForRoute,
        config: { ...config, rateLimit: config?.rateLimit ?? DEFAULT_API_RATE_LIMIT },
        onRequest,
      };
      const dispatch: RouteHandlerMethod = (request, reply) => {
        // A Fastify route that replaced the web route after the body was let through never gets that body.
        if (anyBodyRequests.has(request) && !webRouteHandlers.has(slot.handler)) throw unsupportedMediaType();
        // A route that stopped being a media route after the request skipped the gate gets the gate now.
        if (mediaRequests.has(request) && !mediaRouteHandlers.has(slot.handler) && !passesGate(request, reply)) {
          return reply;
        }
        return slot.handler.call(app, request, reply);
      };
      switch (definition.method) {
        case "DELETE":
          app.delete(definition.path, routeOptions, dispatch);
          break;
        case "GET":
          app.get(definition.path, routeOptions, dispatch);
          break;
        case "PATCH":
          app.patch(definition.path, routeOptions, dispatch);
          break;
        case "POST":
          app.post(definition.path, routeOptions, dispatch);
          break;
        case "PUT":
          app.put(definition.path, routeOptions, dispatch);
          break;
      }
    }
  } catch (error) {
    if (!app.server.listening) {
      for (const parser of appliedParsers) {
        app.removeContentTypeParser(parser[0]);
      }
    }
    internalRouteState.registrations = Math.max(0, internalRouteState.registrations - 1);
    internalRouteState.active = internalRouteState.registrations > 0;
    for (const slot of ownedSlots) {
      const previous = previousSlots.get(slot);
      if (previous) Object.assign(slot, previous);
      else {
        slot.registrations = Math.max(0, slot.registrations - 1);
        if (slot.registrations === 0) slot.active = false;
      }
    }
    throw error;
  }

  return () => {
    for (const slot of ownedSlots) {
      slot.registrations = Math.max(0, slot.registrations - 1);
      if (slot.registrations === 0) slot.active = false;
    }
    if (!app.server.listening) {
      for (const parser of appliedParsers) app.removeContentTypeParser(parser[0]);
    }
    if (internalRoutes.get(options.prefix) === internalRouteState) {
      internalRouteState.registrations = Math.max(0, internalRouteState.registrations - 1);
      internalRouteState.active = internalRouteState.registrations > 0;
    }
  };
}

/** A package route on standard Request and Response (Capability API 1.866). `path` takes `:name` parameters. */
export type CapabilityWebRoute = {
  method: RouteMethod;
  path: string;
  /** The largest request body in bytes; the Engine's own limit when left out. */
  bodyLimit?: number;
  /**
   * Capability API 1.869. A GET route that sends a file a page loads with <video>, <audio> or <img>: it takes the access
   * the Engine's own media file routes take, so any device that may open the app may load it, instead of the package
   * routes' admin check. Only `true` turns it on; any other method with it is refused.
   */
  media?: boolean;
  /** Returns a Response, or since 1.868 any other value, which the Engine sends as JSON (`undefined` as an empty 200). */
  handler(
    request: Request,
    context: {
      params: Record<string, string>;
      /** Capability API 1.868. The query string; a name given more than once holds an array of its values. */
      query: Record<string, string | string[]>;
      /** Capability API 1.868. A JSON body parsed or a text/plain body's text; undefined for any other body. */
      body: unknown;
    },
  ): unknown;
};

const ROUTE_METHODS: readonly RouteMethod[] = ["DELETE", "GET", "PATCH", "POST", "PUT"];

function requestTooLarge() {
  return Object.assign(new Error("Request body is too large"), {
    statusCode: 413,
    code: "FST_ERR_CTP_BODY_TOO_LARGE",
  });
}

/** Fastify's answer for a body no parser takes. */
function unsupportedMediaType() {
  return Object.assign(new Error("Unsupported Media Type"), {
    statusCode: 415,
    code: "FST_ERR_CTP_INVALID_MEDIA_TYPE",
  });
}

/**
 * Capability API 1.868: a body of a type the Engine has no parser for, such as Slurp's application/zip backups, reaches a
 * web route unread and streams in within the route's limit. Any other route keeps Fastify's 415 answer, and a request
 * no route matches keeps its 404. The Engine adds the parser before any package activates, because Fastify takes none
 * once it has started and a package may move its routes onto web routes while it runs.
 */
export function acceptAnyBodyOnWebRoutes(app: FastifyInstance) {
  if (appsTakingAnyBody.has(app)) return;
  app.addContentTypeParser("*", (request, payload, done) => {
    // A request no route matches goes on to its 404 answer, as Fastify sends it when no parser fits.
    if (request.is404) return done(null, undefined);
    const slot = activeSlotFor(request);
    if (!slot || !webRouteHandlers.has(slot.handler)) return done(unsupportedMediaType(), undefined);
    anyBodyRequests.add(request);
    done(null, payload);
  });
  appsTakingAnyBody.add(app);
}

const isStream = (body: unknown): body is AsyncIterable<Uint8Array> =>
  !!body && typeof (body as AsyncIterable<Uint8Array>)[Symbol.asyncIterator] === "function";

/**
 * The body Fastify already read, or the stream within `limit` when its parser reads nothing: multipart, and a type
 * only acceptAnyBodyOnWebRoutes takes.
 */
function webRequestBody(request: FastifyRequest, limit: number): string | Uint8Array | ReadableStream | null {
  if (request.method === "GET" || request.method === "HEAD") return null;
  const body: unknown = request.body;
  const multipart = body === undefined && !!(request as { isMultipart?: () => boolean }).isMultipart?.();
  if (multipart || isStream(body)) {
    let received = 0;
    return readableStreamFrom(multipart ? request.raw : (body as AsyncIterable<Uint8Array>)).pipeThrough(
      new TransformStream<Uint8Array, Uint8Array>({
        transform(chunk, controller) {
          received += chunk.byteLength;
          if (received > limit) controller.error(requestTooLarge());
          else controller.enqueue(chunk);
        },
      }),
    );
  }
  if (body === undefined) return null;
  if (body instanceof Uint8Array) return body;
  // Fastify's JSON parser turns the JSON text "\"hi\"" into the string hi, which goes on as JSON again.
  if (typeof body === "string" && !/^\s*application\/json\s*(?:;|$)/iu.test(request.headers["content-type"] ?? "")) {
    return body;
  }
  return JSON.stringify(body);
}

function toWebRequest(request: FastifyRequest, reply: FastifyReply, bodyLimit: number): Request {
  const headers = new Headers();
  for (const [name, value] of Object.entries(request.headers)) {
    // The internal route token stays with the Engine; HTTP/2 pseudo-headers are not headers.
    if (value === undefined || name.startsWith(":") || name === INTERNAL_ROUTE_HEADER) continue;
    for (const item of Array.isArray(value) ? value : [value]) headers.append(name, item);
  }
  const body = webRequestBody(request, bodyLimit);
  // A parsed JSON body is sent on as new text, whose length may differ.
  if (typeof body === "string" && body !== request.body) headers.delete("content-length");
  let base = "http://localhost";
  try {
    base = new URL(`${request.protocol}://${request.host}`).origin;
  } catch {
    // An unusable Host header leaves the request its path and query.
  }
  // The handler's signal aborts when the client goes away before the answer is sent.
  const abort = new AbortController();
  reply.raw.once("close", () => {
    if (!reply.raw.writableFinished) abort.abort();
  });
  return new Request(new URL(request.url, base), {
    method: request.method,
    headers,
    body,
    signal: abort.signal,
    duplex: "half",
  } as RequestInit);
}

/**
 * Registers routes written on standard Request and Response through registerCapabilityPrivilegedRoutes, so they get
 * the same `routes` permission, /api/<package id> prefix, sign-in and admin checks (a media route takes the Engine's
 * media file access instead), CSRF check, body limits and error handling. A JSON answer is sent as bytes so the Engine
 * compresses it; any other body streams.
 */
export async function registerCapabilityWebRoutes(
  app: FastifyInstance,
  installed: InstalledCapabilityPackage,
  routes: readonly CapabilityWebRoute[],
  options: { prefix: string },
): Promise<Cleanup> {
  if (routes.length > 0) {
    try {
      acceptAnyBodyOnWebRoutes(app);
    } catch (error) {
      if ((error as { code?: unknown }).code !== "FST_ERR_CTP_INSTANCE_ALREADY_STARTED") throw error;
      throw new Error(
        `Capability package ${installed.id} must be restarted before new content type parsers can be activated`,
      );
    }
  }
  const mediaHandlers: RouteHandlerMethod[] = [];
  const endMedia = () => {
    for (const handler of mediaHandlers) mediaRouteHandlers.delete(handler);
  };
  const cleanup = await registerCapabilityPrivilegedRoutes(
    app,
    installed,
    async (collector) => {
      for (const route of routes) {
        if (!ROUTE_METHODS.includes(route.method) || typeof route.handler !== "function") {
          throw new Error(`Capability package ${installed.id} route ${route.method} ${route.path} is not a route`);
        }
        if (route.media === true && route.method !== "GET") {
          throw new Error(
            `Capability package ${installed.id} route ${route.method} ${route.path} cannot be a media route`,
          );
        }
        const register = collector[route.method.toLowerCase() as Lowercase<RouteMethod>] as unknown as (
          path: string,
          options: Record<string, unknown>,
          handler: RouteHandlerMethod,
        ) => void;
        const handler: RouteHandlerMethod = async (request, reply) => {
          const params = { ...(request.params as Record<string, string>) };
          const query = { ...(request.query as Record<string, string | string[]>) };
          const body = request.body instanceof Uint8Array || isStream(request.body) ? undefined : request.body;
          // A package that replaces its routes while the Engine runs keeps the Fastify route, and with it the first
          // registration's bodyLimit, so a streamed body is held to the limit this route declares.
          const limit = route.bodyLimit ?? request.server.initialConfig.bodyLimit ?? 0;
          const answer = await route.handler(toWebRequest(request, reply, limit), { params, query, body });
          const response =
            answer instanceof Response ? answer : answer === undefined ? new Response(null) : Response.json(answer);
          const json = !!response.body && /^application\/json\b/iu.test(response.headers.get("content-type") ?? "");
          if (!json && request.method !== "HEAD") return response;
          reply.code(response.status);
          for (const [name, value] of response.headers) reply.header(name, value);
          if (json) return reply.send(new Uint8Array(await response.arrayBuffer()));
          // Fastify's HEAD route measures the payload before it unwraps a Response, and answers 500 (#11068). Given a
          // stream it cancels it and adds no Content-Length, so the answer keeps the Response's own headers.
          return reply.send(response.body ?? new ReadableStream());
        };
        webRouteHandlers.add(handler);
        if (route.media === true) {
          mediaRouteHandlers.add(handler);
          mediaHandlers.push(handler);
        }
        register(route.path, route.bodyLimit === undefined ? {} : { bodyLimit: route.bodyLimit }, handler);
      }
    },
    options,
  ).catch((error: unknown) => {
    endMedia();
    throw error;
  });
  return () => {
    endMedia();
    cleanup();
  };
}

export async function runCapabilityInternalRoute(
  app: FastifyInstance,
  packageId: string,
  options: InjectOptions | string,
) {
  const url = typeof options === "string" ? options : options.url;
  if (typeof url !== "string") {
    throw new Error(`Internal route must remain under /api/${packageId}`);
  }
  const pathname = new URL(url, "http://marinara.internal").pathname;
  if (pathname !== `/api/${packageId}` && !pathname.startsWith(`/api/${packageId}/`)) {
    throw new Error(`Internal route must remain under /api/${packageId}`);
  }
  const internalRoutes = internalRoutesByApp.get(app);
  const state = [...(internalRoutes?.entries() ?? [])]
    .filter(
      ([prefix, candidate]) =>
        candidate.active &&
        candidate.packageId === packageId &&
        (pathname === prefix || pathname.startsWith(`${prefix}/`)),
    )
    .sort(([left], [right]) => right.length - left.length)[0]?.[1];
  if (!state?.active || state.packageId !== packageId) {
    throw new Error(`Capability package ${packageId} has no active internal route registration`);
  }
  const request = typeof options === "string" ? { url: options } : options;
  return app.inject({
    ...request,
    headers: { ...request.headers, [INTERNAL_ROUTE_HEADER]: state.token },
  });
}
