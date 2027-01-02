// #11270: the host router (packages/server/src/host-router) runs the route modules without Fastify's HTTP server, so a
// phone app's web view can answer the client's requests. Probe routes run on real Fastify, set up as app.ts sets it
// up, and on the router; status, headers and body bytes must match. Then the Engine's whole route table registers on
// the router, and real requests get the same answers from both hosts.
import assert from "node:assert/strict";
import nodeFs, { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import http from "node:http";
import { syncBuiltinESMExports } from "node:module";
import type { AddressInfo } from "node:net";
import { join } from "node:path";
import { Readable } from "node:stream";
import { fileURLToPath } from "node:url";
import { multipartReaderCases } from "../fixtures/multipart-reader-cases.js";
import { makeTempStore } from "../fixtures/temp-store.js";
import { runNamedCases } from "../fixtures/named-cases.js";

process.env.NODE_ENV = "test";
process.env.LOG_LEVEL = "silent";
process.env.MARINARA_LITE = "true";
process.env.DISABLE_REQUEST_LOGGING = "true";
process.env.AUTO_CREATE_DEFAULT_CONNECTION = "false";
const store = makeTempStore("host-router");

const { default: Fastify } = await import("../../../packages/server/node_modules/fastify/fastify.js");
const { default: multipart } = await import("../../../packages/server/node_modules/@fastify/multipart/index.js");
const { z } = await import("../../../packages/server/node_modules/zod/index.js");
const { HostRouter, HostRouterUnsupportedError, headerPairsOf, headersFromPairs } =
  await import("../../../packages/server/src/host-router/index.js");
const { errorHandler } = await import("../../../packages/server/src/middleware/error-handler.js");
const { AppError, NotAvailableOnDeviceError } = await import("../../../packages/server/src/lib/app-error.js");
const sse = await import("../../../packages/server/src/routes/generate/sse.js");
const { startFakeProvider } = await import("../fixtures/fake-provider.js");

// The probes are written against Fastify's types loosely: the same code registers on both hosts.
type Any = any;
type Answer = { status: number; headers: Record<string, string | string[]>; body: string };

const encoder = new TextEncoder();
const UPLOAD_LIMIT = 256 * 1024 * 1024;
// Headers that belong to the connection, not the answer: Node's HTTP layer adds them on Fastify only.
const CONNECTION_HEADERS = new Set(["date", "connection", "keep-alive", "transfer-encoding"]);

function normalize(status: number, entries: Iterable<[string, unknown]>, body: Uint8Array): Answer {
  const headers: Record<string, string | string[]> = {};
  for (const [name, value] of entries) {
    const key = name.toLowerCase();
    if (CONNECTION_HEADERS.has(key) || value === undefined) continue;
    if (key === "set-cookie") headers[key] = Array.isArray(value) ? value.map(String) : [String(value)];
    else headers[key] = Array.isArray(value) ? value.join(", ") : String(value);
  }
  return {
    status,
    headers: Object.fromEntries(Object.entries(headers).sort()),
    body: Buffer.from(body).toString("base64"),
  };
}

async function fromResponse(response: Response): Promise<Answer> {
  const entries: [string, unknown][] = [];
  response.headers.forEach((value, name) => {
    if (name !== "set-cookie") entries.push([name, value]);
  });
  const cookies = response.headers.getSetCookie();
  if (cookies.length > 0) entries.push(["set-cookie", cookies]);
  return normalize(response.status, entries, new Uint8Array(await response.arrayBuffer()));
}

function fromInject(response: Any): Answer {
  return normalize(response.statusCode, Object.entries(response.headers), response.rawPayload);
}

type Probe = { method?: string; url: string; headers?: Record<string, string>; body?: string | Uint8Array };

/** One request on Fastify's inject(), the router's handle() and the router's inject(). */
async function ask(fastify: Any, router: Any, probe: Probe) {
  const method = probe.method ?? "GET";
  const body = typeof probe.body === "string" ? encoder.encode(probe.body) : probe.body;
  const injectOptions = {
    method,
    url: probe.url,
    headers: probe.headers ?? {},
    payload: body ? Buffer.from(body) : undefined,
  };
  const fastifyAnswer = fromInject(await fastify.inject(injectOptions));
  // A web Request names no length for its body, as the page's requests will not: the router reads it as chunked.
  const request = new Request(`http://localhost${probe.url}`, {
    method,
    headers: { host: "localhost:80", "user-agent": "lightMyRequest", ...probe.headers },
    body: body ?? null,
  });
  const handled = await fromResponse(await router.handle(request));
  const injected = fromInject(await router.inject(injectOptions));
  return { fastifyAnswer, handled, injected };
}

function readable(answer: Answer) {
  return { ...answer, body: Buffer.from(answer.body, "base64").toString("utf8") };
}

async function same(fastify: Any, router: Any, probe: Probe, ignore: string[] = []) {
  const label = `${probe.method ?? "GET"} ${probe.url}`;
  const { fastifyAnswer, handled, injected } = await ask(fastify, router, probe).catch((error) => {
    throw new Error(`${label} failed`, { cause: error });
  });
  const strip = (answer: Answer) => {
    const headers = { ...answer.headers };
    for (const name of ignore) delete headers[name];
    return readable({ ...answer, headers });
  };
  assert.deepEqual(strip(handled), strip(fastifyAnswer), `handle(): ${label}`);
  assert.deepEqual(strip(injected), strip(fastifyAnswer), `inject(): ${label}`);
  // The text above reads well in a failure; the bytes decide, since bytes that are not UTF-8 all decode to U+FFFD.
  assert.equal(handled.body, fastifyAnswer.body, `handle() body bytes: ${label}`);
  assert.equal(injected.body, fastifyAnswer.body, `inject() body bytes: ${label}`);
  return { ...readable(fastifyAnswer), bytes: Buffer.from(fastifyAnswer.body, "base64") };
}

async function formBody(form: FormData) {
  const encoded = new Response(form);
  return { body: new Uint8Array(await encoded.arrayBuffer()), contentType: encoded.headers.get("content-type")! };
}

/** Lets a streaming probe write its next event only when the test says so. */
function stepper() {
  let release: () => void = () => undefined;
  let pending = new Promise<void>((resolve) => (release = resolve));
  return {
    wait: () => pending,
    next() {
      release();
      pending = new Promise<void>((resolve) => (release = resolve));
    },
  };
}

const streamSteps = stepper();
const lateSend = stepper();
const lifecycle: string[] = [];

// ── Probe routes: the same code on both hosts ───────────────────────────────

function probes(app: Any, options: { appErrorHandler: boolean }) {
  // app.ts's order: request id header, onRequest hooks, a cache header in an async onSend.
  app.addHook("onRequest", (_request: Any, reply: Any, done: Any) => {
    reply.header("x-root-hook", "on");
    done();
  });
  app.addHook("onSend", async (request: Any, reply: Any, payload: unknown) => {
    if (request.url.startsWith("/p/") && !reply.hasHeader("cache-control")) reply.header("Cache-Control", "no-store");
    return payload;
  });
  app.addHook("onRequestAbort", (request: Any, done: Any) => {
    lifecycle.push(`onRequestAbort ${request.url}`);
    done();
  });
  // android-local-auth's and basic-auth's form parser.
  app.addContentTypeParser(
    "application/x-www-form-urlencoded",
    { parseAs: "string" },
    (_request: Any, body: Any, done: Any) => done(null, Object.fromEntries(new URLSearchParams(body))),
  );
  if (options.appErrorHandler) app.setErrorHandler(errorHandler);
  else
    app.setNotFoundHandler((request: Any, reply: Any) =>
      reply.code(404).send({ custom: "not found", url: request.url, is404: request.is404 }),
    );

  app.register(
    async (p: Any) => {
      p.get("/", async () => ({ root: "of the prefix" }));
      p.get("/json", async () => ({ a: 1, list: [1, "x", null], nested: { ok: true }, text: "é ✓" }));
      p.get("/string", async () => "plain text é");
      p.get("/bytes", async () => Buffer.from([0, 1, 2, 255]));
      p.get("/uint8", async () => new Uint8Array([9, 8, 7]));
      p.get("/null", async () => null);
      p.get("/empty", (_request: Any, reply: Any) => {
        reply.send();
      });
      p.get("/created", async (_request: Any, reply: Any) => reply.code(201).send({ created: true }));
      p.get("/no-content", async (_request: Any, reply: Any) => reply.code(204).send({ dropped: true }));
      p.get("/vendor-json", async (_request: Any, reply: Any) => reply.type("application/vnd.api+json").send({ a: 1 }));
      p.get("/html", async (_request: Any, reply: Any) => reply.type("text/html").send("<b>hi</b>"));
      p.get("/string-json", async (_request: Any, reply: Any) => reply.type("application/json").send('{"pre":1}'));
      p.get("/headers", async (_request: Any, reply: Any) => {
        reply.header("X-Mixed-Case", "Value").header("set-cookie", "a=1").header("set-cookie", ["b=2", "c=3"]);
        reply.raw.setHeader("X-Robots-Tag", "noindex");
        reply.removeHeader("x-root-hook");
        return {
          has: reply.hasHeader("x-mixed-case"),
          got: reply.getHeader("X-MIXED-CASE"),
          raw: reply.getHeader("x-robots-tag"),
        };
      });
      // Node refuses a header it cannot send and keeps the ones set before it; the error answer goes out with those.
      p.get("/bad-header", async (_request: Any, reply: Any) => {
        reply.header("x-bad", "line\nbreak");
        return { sent: true };
      });
      p.get("/bad-header-name", async (_request: Any, reply: Any) => {
        reply.header("bad name", "value");
        return { sent: true };
      });
      // The same on a stream answer: the error answer goes out, and the stream's source is closed with the response.
      p.get("/bad-header-stream", async (request: Any, reply: Any) => {
        const tag = request.query.tag;
        const source = new Readable({
          read() {
            this.push("chunk");
          },
          destroy(error, callback) {
            lifecycle.push(`${tag} source closed`);
            callback(error);
          },
        });
        reply.header("x-bad", "line\nbreak");
        return reply.type("text/plain").send(source);
      });
      // Node's once() removes its own registration, not another registration of the same function, and runs once
      // when a listener before it emits the same event again.
      p.get("/emitter", async (_request: Any, reply: Any) => {
        let calls = 0;
        const count = () => (calls += 1);
        reply.raw.once("probe", count);
        reply.raw.on("probe", count);
        for (let index = 0; index < 3; index += 1) reply.raw.emit("probe");
        const nested: string[] = [];
        reply.raw.on("nested", () => {
          nested.push("on");
          if (nested.length === 1) reply.raw.emit("nested");
        });
        reply.raw.once("nested", () => nested.push("once"));
        reply.raw.emit("nested");
        return { calls, left: reply.raw.listenerCount("probe"), nested };
      });
      p.get("/redirect", async (_request: Any, reply: Any) => reply.redirect("/p/json"));
      p.get("/redirect-303", async (_request: Any, reply: Any) => reply.redirect("/p/json?x=1", 303));
      p.get("/items/:id", async (request: Any) => ({ params: request.params, route: request.routeOptions.url }));
      p.get("/items/static", async () => ({ static: true }));
      p.get("/files/*", async (request: Any) => ({ params: request.params }));
      p.get("/asset/:chatId/*", async (request: Any) => ({ params: request.params }));
      // fast-querystring's object reaches nothing of Object.prototype.
      p.get("/query", async (request: Any) => ({ query: request.query, bare: !("toString" in request.query) }));
      p.get("/info", { config: { rateLimit: { max: 5 } } }, async function (this: Any, request: Any) {
        return {
          ip: request.ip,
          protocol: request.protocol,
          host: request.host,
          hostname: request.hostname,
          port: request.port,
          method: request.method,
          url: request.url,
          originalUrl: request.originalUrl,
          route: {
            url: request.routeOptions.url,
            method: request.routeOptions.method,
            bodyLimit: request.routeOptions.bodyLimit,
          },
          config: request.routeOptions.config,
          is404: request.is404,
          httpVersion: request.raw.httpVersion,
          remoteAddress: request.raw.socket.remoteAddress,
          headers: { host: request.headers.host, agent: request.headers["user-agent"] },
          prefix: this.prefix,
          sameServer: request.server === this,
        };
      });
      for (const method of ["post", "put", "patch", "delete"]) {
        p[method]("/echo", async (request: Any) => ({
          body: request.body,
          type: typeof request.body,
          contentType: request.headers["content-type"] ?? null,
        }));
      }
      p.post("/limited", { bodyLimit: 16 }, async (request: Any) => ({
        body: request.body,
        limit: request.routeOptions.bodyLimit,
      }));
      // backup.routes.ts's shape: a preParsing hook that hands on a limited stream of the body.
      p.post(
        "/pre-parsing",
        {
          preParsing: async (_request: Any, _reply: Any, payload: Any) =>
            Readable.from(
              (async function* () {
                let size = 0;
                for await (const chunk of payload) {
                  size += chunk.length;
                  if (size > 8) throw Object.assign(new Error("Too much for this route"), { statusCode: 413 });
                  yield chunk;
                }
              })(),
            ),
        },
        async (request: Any) => ({ body: request.body }),
      );
      // chat-request-validation.ts's shape: a route preValidation hook that answers early.
      p.post(
        "/pre-validation",
        {
          preValidation: (request: Any, reply: Any, done: Any) => {
            if (request.body?.deny) return reply.code(403).send({ denied: true });
            done();
          },
        },
        async () => ({ passed: true }),
      );
      p.get("/throw", () => {
        throw new Error("sync boom");
      });
      p.get("/reject", async () => {
        throw new Error("async boom");
      });
      p.get("/status-error", async () => {
        throw Object.assign(new Error("conflict here"), { statusCode: 409, code: "SOME_CODE" });
      });
      p.get("/zod", async () => z.object({ a: z.string() }).parse({ a: 1 }));
      p.get("/app-error", async () => {
        throw new AppError(504, "generation_timeout", "Too slow", { seconds: 2, task: "video" } as Any);
      });
      // A platform module's web version refuses with this on a phone.
      p.get("/not-on-device", async () => {
        throw new NotAvailableOnDeviceError("Opening folders");
      });
      p.get("/error-headers", async () => {
        throw Object.assign(new Error("teapot"), { statusCode: 418, headers: { "x-error": "1" } });
      });
      p.get("/kept-status", async (_request: Any, reply: Any) => {
        reply.code(503);
        throw new Error("kept");
      });
      p.get("/send-error", async (_request: Any, reply: Any) => reply.send(new Error("sent error")));
      p.get("/send-then-throw", (_request: Any, reply: Any) => {
        reply.send({ first: true });
        throw new Error("after the reply");
      });
      p.get("/send-then-return", async (_request: Any, reply: Any) => {
        reply.send({ first: true });
        return { second: true };
      });
      p.get("/send-later", async (_request: Any, reply: Any) => {
        setTimeout(() => reply.send({ later: true }), 5);
        return reply;
      });
      p.get("/stream-then-throw", async (_request: Any, reply: Any) => {
        reply.raw.writeHead(200, { "content-type": "text/event-stream" });
        reply.raw.write("data: 1\n\n");
        await new Promise((resolve) => setTimeout(resolve, 5));
        throw new Error("mid-stream");
      });
      p.get("/node-stream", async (_request: Any, reply: Any) =>
        reply.type("text/plain").send(Readable.from(["a", "b", "c"])),
      );
      p.get("/web-stream", async (_request: Any, reply: Any) =>
        reply.type("text/plain").send(
          new ReadableStream({
            start(controller) {
              controller.enqueue(encoder.encode("web "));
              controller.enqueue(encoder.encode("stream"));
              controller.close();
            },
          }),
        ),
      );
      // A file read that fails before its first byte (a missing file) still gets an error answer.
      p.get("/failing-stream", async (_request: Any, reply: Any) =>
        reply.send(
          Readable.from(
            // eslint-disable-next-line require-yield
            (async function* () {
              throw Object.assign(new Error("missing file"), { statusCode: 404 });
            })(),
          ),
        ),
      );
      p.get(
        "/response",
        async () => new Response("from a Response", { status: 202, headers: { "x-from": "response" } }),
      );
      // import.routes.ts's and sidecar.routes.ts's shape: the route takes over reply.raw.
      p.get("/hijack", (_request: Any, reply: Any) => {
        reply.hijack();
        reply.raw.writeHead(200, { ...reply.getHeaders(), "Content-Type": "text/plain" });
        reply.raw.end("hijacked");
      });
      // The Engine's own SSE helpers (routes/generate/sse.ts).
      p.get("/sse", async (_request: Any, reply: Any) => {
        sse.startSseReply(reply, { "X-Accel-Buffering": "no" });
        sse.sendSseEvent(reply, { type: "token", data: "one" } as Any);
        sse.sendSseEvent(reply, { type: "token", data: "two" } as Any);
        sse.sendSseEvent(reply, { type: "done", data: "" } as Any);
        sse.endGenerationOutput(reply);
      });
      // A stream the test reads event by event, and may leave halfway.
      p.get("/sse-steps", async (request: Any, reply: Any) => {
        const tag = request.query.tag;
        request.raw.on("close", () => lifecycle.push(`${tag} req close`));
        reply.raw.on("close", () => lifecycle.push(`${tag} res close destroyed=${reply.raw.destroyed}`));
        request.signal.addEventListener("abort", () => lifecycle.push(`${tag} signal abort`));
        sse.startSseReply(reply);
        for (let index = 1; index <= 3; index += 1) {
          if (!sse.isSseReplyWritable(reply)) {
            lifecycle.push(`${tag} stopped before ${index}`);
            return;
          }
          sse.sendSseEvent(reply, { type: "token", data: String(index) } as Any);
          await streamSteps.wait();
        }
        sse.endGenerationOutput(reply);
        lifecycle.push(`${tag} ended`);
      });
      // game-assets' shape: the client leaves while the route opens its file, and the stream it then sends is closed.
      p.get("/late-stream", async (request: Any, reply: Any) => {
        const tag = request.query.tag;
        request.raw.on("close", () => lifecycle.push(`${tag} req close`));
        lifecycle.push(`${tag} waiting`);
        await lateSend.wait();
        lifecycle.push(`${tag} sending destroyed=${reply.raw.destroyed}`);
        const source = new Readable({
          read() {
            this.push("chunk");
          },
          destroy(error, callback) {
            lifecycle.push(`${tag} source closed`);
            callback(error);
          },
        });
        reply.type("text/plain").send(source);
      });
      // A client that leaves while its body is read: the read fails, so the handler never runs.
      p.register(async (scope: Any) => {
        scope.setErrorHandler((error: Any, request: Any, reply: Any) => {
          lifecycle.push(`${request.query.tag} error ${error.code} ${error.message} ${error.statusCode}`);
          reply.send(error);
        });
        scope.post(
          "/abort-body",
          {
            preParsing: async (request: Any, _reply: Any, payload: Any) => {
              lifecycle.push(`${request.query.tag} reading`);
              return payload;
            },
          },
          async (request: Any) => {
            lifecycle.push(`${request.query.tag} handler ${JSON.stringify(request.body)}`);
            return request.body;
          },
        );
      });
      p.post("/upload", async (request: Any) => {
        const file = await request.file();
        if (!file) return { file: null };
        const bytes = await file.toBuffer();
        return {
          fieldname: file.fieldname,
          filename: file.filename,
          mimetype: file.mimetype,
          encoding: file.encoding,
          text: bytes.toString("utf8"),
          fields: Object.keys(file.fields).sort(),
          note: file.fields.note?.value ?? null,
        };
      });
      p.post("/upload-limited", async (request: Any) => {
        const file = await request.file({ limits: { fileSize: 4 } });
        await file.toBuffer();
        return { read: true };
      });
      p.post("/parts", async (request: Any) => {
        const parts = [];
        for await (const part of request.parts()) {
          if (part.type === "file") {
            let size = 0;
            for await (const chunk of part.file) size += chunk.length;
            parts.push({
              file: part.fieldname,
              filename: part.filename,
              mimetype: part.mimetype,
              size,
              truncated: part.file.truncated,
            });
          } else {
            parts.push({ field: part.fieldname, value: part.value, truncated: part.valueTruncated });
          }
        }
        return parts;
      });
      // backup.routes.ts's limits: one file and nothing else.
      p.post("/parts-limited", async (request: Any) => {
        const names = [];
        for await (const part of request.parts({ limits: { fields: 0, parts: 1, files: 1 } })) {
          names.push(part.fieldname);
          if (part.type === "file") part.file.resume();
        }
        return names;
      });
      p.post("/is-multipart", async (request: Any) => ({ multipart: request.isMultipart() }));
      // capability-route-registration.service.ts's shape: one parser takes any body as a stream.
      p.register(async (raw: Any) => {
        raw.addContentTypeParser("*", (_request: Any, payload: Any, done: Any) => done(null, payload));
        raw.post("/raw-body", async (request: Any) => {
          const chunks = [];
          for await (const chunk of request.body) chunks.push(Buffer.from(chunk));
          return { size: Buffer.concat(chunks).length, contentType: request.headers["content-type"] ?? null };
        });
      });
    },
    { prefix: "/p" },
  );

  // Hooks, decorators and error handlers reach the routes of their own plugin and of the plugins inside it.
  app.register(
    async (outer: Any) => {
      outer.decorate("outerOnly", true);
      outer.addHook("onRequest", async (_request: Any, reply: Any) => {
        reply.header("x-outer", "1");
      });
      outer.setErrorHandler((error: Any, _request: Any, reply: Any) => {
        if (error.message === "outer handles") return reply.code(409).send({ handledBy: "outer" });
        throw error;
      });
      outer.get("/here", async function (this: Any) {
        return { outer: this.hasDecorator("outerOnly"), prefix: this.prefix };
      });
      outer.get("/handled", async () => {
        throw new Error("outer handles");
      });
      outer.get("/passed-up", async () => {
        throw Object.assign(new Error("parent handles"), { statusCode: 400 });
      });
      // A route's own error handler passes a refusal up, as routes/multiplayer.routes.ts does.
      outer.get("/refused", async () => {
        throw new NotAvailableOnDeviceError("Joining a room");
      });
      await outer.register(
        async (inner: Any) => {
          inner.addHook("onRequest", async (request: Any, reply: Any) => {
            if (request.url.endsWith("/stop")) return reply.code(401).send({ stopped: true });
          });
          inner.addHook("preHandler", async (_request: Any, reply: Any) => {
            reply.header("x-inner", "1");
          });
          inner.addHook("onSend", async (_request: Any, _reply: Any, payload: unknown) =>
            typeof payload === "string" ? payload.replace("inner", "INNER") : payload,
          );
          inner.get("/deep", async function (this: Any) {
            return { where: "inner", outer: this.hasDecorator("outerOnly"), prefix: this.prefix };
          });
          inner.get("/stop", async () => ({ reached: true }));
          inner.get("/inner-error", async () => {
            throw new Error("outer handles");
          });
        },
        { prefix: "/inner" },
      );
    },
    { prefix: "/outer" },
  );
  app.register(
    async (sibling: Any) => {
      sibling.get("/check", async function (this: Any) {
        return { sees: this.hasDecorator("outerOnly") };
      });
    },
    { prefix: "/sibling" },
  );
}

async function buildPair(appErrorHandler: boolean) {
  const fastify = Fastify({ bodyLimit: UPLOAD_LIMIT });
  await fastify.register(multipart, { limits: { fileSize: UPLOAD_LIMIT } });
  probes(fastify, { appErrorHandler });
  await fastify.ready();
  const router = new HostRouter({ bodyLimit: UPLOAD_LIMIT, multipartLimits: { fileSize: UPLOAD_LIMIT } });
  probes(router, { appErrorHandler });
  await router.ready();
  return { fastify, router };
}

const withAppHandler = await buildPair(true);
const bare = await buildPair(false);

const JSON_TYPE = { "content-type": "application/json" };

const probeCases: Probe[] = [
  { url: "/p" },
  { url: "/p/" },
  { url: "/p/json" },
  { url: "/p/string" },
  { url: "/p/bytes" },
  { url: "/p/uint8" },
  { url: "/p/null" },
  { url: "/p/empty" },
  { url: "/p/created" },
  { url: "/p/no-content" },
  { url: "/p/vendor-json" },
  { url: "/p/html" },
  { url: "/p/string-json" },
  { url: "/p/headers" },
  { url: "/p/bad-header" },
  { url: "/p/bad-header-name" },
  { url: "/p/bad-header-stream" },
  { url: "/p/emitter" },
  { url: "/p/redirect" },
  { url: "/p/redirect-303" },
  { url: "/p/items/42" },
  { url: "/p/items/static" },
  { url: "/p/items/a%2Fb%20c" },
  { url: "/p/%69tems/7" },
  { url: "/p/items/%E0%A4%A" },
  { url: `/p/items/${"x".repeat(101)}` },
  { url: "/p/items/" },
  { url: "/p/files/" },
  { url: "/p/files/a/b%20c.png" },
  { url: "/p/files" },
  { url: "/p/asset/chat-1/sub/dir/pic.webp" },
  { url: "/p/query?a=1&a=2&b=x+y&c=%zz&d=&e&%C3%A9=%C3%A9" },
  { url: "/p/info?x=1" },
  { method: "HEAD", url: "/p/json" },
  { method: "HEAD", url: "/p/node-stream" },
  { method: "HEAD", url: "/p/empty" },
  { method: "OPTIONS", url: "/p/json" },
  { url: "/p/json/" },
  { url: "/nope" },
  { method: "POST", url: "/nope", headers: JSON_TYPE, body: '{"a":1}' },
  { method: "POST", url: "/p/echo", headers: JSON_TYPE, body: '{"a":[1,2],"b":"é"}' },
  {
    method: "PUT",
    url: "/p/echo",
    headers: { "content-type": "application/json; charset=utf-8" },
    body: '{"put":true}',
  },
  { method: "PATCH", url: "/p/echo", headers: JSON_TYPE, body: "[1,2,3]" },
  { method: "DELETE", url: "/p/echo", headers: JSON_TYPE, body: '{"gone":true}' },
  { method: "DELETE", url: "/p/echo" },
  { method: "POST", url: "/p/echo" },
  { method: "POST", url: "/p/echo", headers: { "content-type": "text/plain" }, body: "some text" },
  {
    method: "POST",
    url: "/p/echo",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: "a=1&b=two",
  },
  { method: "POST", url: "/p/echo", headers: JSON_TYPE, body: "" },
  { method: "POST", url: "/p/echo", headers: JSON_TYPE, body: "{" },
  { method: "POST", url: "/p/echo", headers: JSON_TYPE, body: '{"__proto__":{"polluted":true}}' },
  { method: "POST", url: "/p/echo", headers: JSON_TYPE, body: '{"constructor":{"prototype":{"polluted":true}}}' },
  { method: "POST", url: "/p/echo", headers: { "content-type": "application/xml" }, body: "<a/>" },
  { method: "POST", url: "/p/echo", body: "no type" },
  { method: "POST", url: "/p/echo", headers: { "content-type": "nonsense" }, body: "x" },
  { method: "POST", url: "/p/limited", headers: JSON_TYPE, body: '{"a":"short"}' },
  { method: "POST", url: "/p/limited", headers: JSON_TYPE, body: '{"a":"far too long for the limit"}' },
  { method: "POST", url: "/p/pre-parsing", headers: { "content-type": "text/plain" }, body: "tiny" },
  { method: "POST", url: "/p/pre-parsing", headers: { "content-type": "text/plain" }, body: "much more than eight" },
  { method: "POST", url: "/p/pre-validation", headers: JSON_TYPE, body: '{"deny":true}' },
  { method: "POST", url: "/p/pre-validation", headers: JSON_TYPE, body: '{"deny":false}' },
  { url: "/p/throw" },
  { url: "/p/reject" },
  { url: "/p/status-error" },
  { url: "/p/zod" },
  { url: "/p/app-error" },
  { url: "/p/not-on-device" },
  { url: "/p/error-headers" },
  { url: "/p/kept-status" },
  { url: "/p/send-error" },
  { url: "/p/send-then-throw" },
  { url: "/p/send-then-return" },
  { url: "/p/send-later" },
  { url: "/p/node-stream" },
  { url: "/p/web-stream" },
  { url: "/p/failing-stream" },
  { url: "/p/response" },
  { url: "/p/hijack" },
  { url: "/p/sse" },
  {
    method: "POST",
    url: "/p/raw-body",
    headers: { "content-type": "application/octet-stream" },
    body: new Uint8Array(70_000).fill(7),
  },
  { method: "POST", url: "/p/raw-body", headers: { "content-type": "image/png" }, body: "png?" },
  { method: "POST", url: "/p/upload", headers: JSON_TYPE, body: "{}" },
  { method: "POST", url: "/p/is-multipart", headers: JSON_TYPE, body: "{}" },
  { url: "/outer/here" },
  { url: "/outer/handled" },
  { url: "/outer/passed-up" },
  { url: "/outer/refused" },
  { url: "/outer/inner/deep" },
  { url: "/outer/inner/stop" },
  { url: "/outer/inner/inner-error" },
  { url: "/sibling/check" },
];

async function multipartCases(fastify: Any, router: Any) {
  const textFile = (text: string, name: string, type?: string) => new File([text], name, type ? { type } : {});
  const upload = new FormData();
  upload.append("note", "first field");
  upload.append("card", textFile('{"name":"Card"}', "C:\\cards\\card.json", "application/json"));
  upload.append("after", "field after the file");
  let encoded = await formBody(upload);
  await same(fastify, router, {
    method: "POST",
    url: "/p/upload",
    headers: { "content-type": encoded.contentType },
    body: encoded.body,
  });
  await same(fastify, router, {
    method: "POST",
    url: "/p/parts",
    headers: { "content-type": encoded.contentType },
    body: encoded.body,
  });
  await same(fastify, router, {
    method: "POST",
    url: "/p/is-multipart",
    headers: { "content-type": encoded.contentType },
    body: encoded.body,
  });
  await same(fastify, router, {
    method: "POST",
    url: "/p/parts-limited",
    headers: { "content-type": encoded.contentType },
    body: encoded.body,
  });
  const big = new FormData();
  big.append("file", textFile("more than four bytes", "big.txt"));
  encoded = await formBody(big);
  await same(fastify, router, {
    method: "POST",
    url: "/p/upload-limited",
    headers: { "content-type": encoded.contentType },
    body: encoded.body,
  });
  await same(fastify, router, {
    method: "POST",
    url: "/p/parts-limited",
    headers: { "content-type": encoded.contentType },
    body: encoded.body,
  });
  const typed = new FormData();
  typed.append("pic", new File([new Uint8Array([137, 80, 78, 71])], "pic.PNG", { type: "Image/PNG" }));
  typed.append("pic", new File(["two"], "second.bin"));
  encoded = await formBody(typed);
  await same(fastify, router, {
    method: "POST",
    url: "/p/parts",
    headers: { "content-type": encoded.contentType },
    body: encoded.body,
  });
  const fieldsOnly = new FormData();
  fieldsOnly.append("only", "a field");
  encoded = await formBody(fieldsOnly);
  await same(fastify, router, {
    method: "POST",
    url: "/p/upload",
    headers: { "content-type": encoded.contentType },
    body: encoded.body,
  });
  const poisoned = new FormData();
  poisoned.append("__proto__", "x");
  encoded = await formBody(poisoned);
  await same(fastify, router, {
    method: "POST",
    url: "/p/parts",
    headers: { "content-type": encoded.contentType },
    body: encoded.body,
  });
}

/** Reads a stream's events one at a time, letting the route write each next one only after the last was read. */
async function readSteps(body: ReadableStream<Uint8Array>, leaveAfterFirst?: () => void) {
  const reader = body.getReader();
  const decoder = new TextDecoder();
  const seen: string[] = [];
  let text = "";
  for (;;) {
    const { done, value } = await reader.read();
    if (done) return seen;
    text += decoder.decode(value, { stream: true });
    for (let end = text.indexOf("\n\n"); end !== -1; end = text.indexOf("\n\n")) {
      seen.push(text.slice(0, end));
      text = text.slice(end + 2);
      if (leaveAfterFirst) {
        leaveAfterFirst();
        await reader.read().catch(() => undefined);
        return seen;
      }
      streamSteps.next();
    }
  }
}

async function settled(predicate: () => boolean) {
  for (let attempt = 0; attempt < 1000 && !predicate(); attempt += 1) {
    await new Promise((resolve) => setTimeout(resolve, 5));
  }
}

/**
 * The same stream read over real HTTP from Fastify and through handle() on the router: each event arrives before the
 * route writes the next, and a client that leaves mid-stream reaches the route as a closed connection.
 */
async function streamCases(fastify: Any, router: Any) {
  await fastify.listen({ host: "127.0.0.1", port: 0 });
  const origin = `http://127.0.0.1:${(fastify.server.address() as AddressInfo).port}`;
  try {
    const run = async (host: "fastify" | "router", abort: boolean) => {
      const tag = `${host}-${abort ? "abort" : "full"}`;
      const controller = new AbortController();
      const url = `/p/sse-steps?tag=${tag}`;
      const response =
        host === "fastify"
          ? await fetch(`${origin}${url}`, { signal: controller.signal })
          : await router.handle(new Request(`http://localhost${url}`, { signal: controller.signal }));
      assert.equal(response.status, 200);
      assert.equal(response.headers.get("content-type"), "text/event-stream");
      const seen = await readSteps(response.body!, abort ? () => controller.abort() : undefined);
      if (abort) {
        // Over real HTTP the server notices the closed socket a moment later; the route then writes no more.
        await settled(() => lifecycle.includes(`${tag} req close`));
        streamSteps.next();
        await settled(() => lifecycle.some((line) => line.startsWith(`${tag} stopped`)));
      } else {
        await settled(() => lifecycle.includes(`${tag} req close`));
      }
      const lines = lifecycle.filter((line) => line.startsWith(tag) || line.endsWith(`tag=${tag}`));
      return { seen, lines: lines.map((line) => line.replace(host, "host")) };
    };
    const fastifyFull = await run("fastify", false);
    const routerFull = await run("router", false);
    assert.deepEqual(routerFull, fastifyFull, "a stream read to its end");
    assert.deepEqual(fastifyFull.seen, [
      'data: {"type":"token","data":"1"}',
      'data: {"type":"token","data":"2"}',
      'data: {"type":"token","data":"3"}',
    ]);
    // An error after the stream started cannot become an error answer: the stream ends with a failure instead.
    const broken = async (response: Response) => {
      const reader = response.body!.getReader();
      let text = "";
      try {
        for (;;) {
          const { done, value } = await reader.read();
          if (done) return { status: response.status, text, failed: false };
          text += Buffer.from(value).toString("utf8");
        }
      } catch {
        return { status: response.status, text, failed: true };
      }
    };
    const fastifyBroken = await broken(await fetch(`${origin}/p/stream-then-throw`));
    assert.deepEqual(
      await broken(await router.handle(new Request("http://localhost/p/stream-then-throw"))),
      fastifyBroken,
    );
    assert.deepEqual(fastifyBroken, { status: 200, text: "data: 1\n\n", failed: true });
    await assert.rejects(fastify.inject({ url: "/p/stream-then-throw" }), { code: "ERR_HTTP_HEADERS_SENT" });
    await assert.rejects(router.inject({ url: "/p/stream-then-throw" }), { code: "ERR_HTTP_HEADERS_SENT" });
    const fastifyAbort = await run("fastify", true);
    const routerAbort = await run("router", true);
    assert.deepEqual(routerAbort.seen, fastifyAbort.seen, "the event read before leaving");
    assert.deepEqual(
      [...routerAbort.lines].sort(),
      [...fastifyAbort.lines].sort(),
      "what the route saw of the client leaving",
    );
    assert.ok(
      fastifyAbort.lines.some((line) => line.includes("onRequestAbort")),
      "Fastify ran onRequestAbort",
    );

    const linesOf = (tag: string, host: string) =>
      lifecycle
        .filter((line) => line.startsWith(tag) || line.endsWith(`tag=${tag}`))
        .map((line) => line.replace(host, "host"))
        .sort();

    // The client leaves while the route waits, then the route sends a stream: its source is closed, not left open.
    const leaveBeforeStream = async (host: "fastify" | "router") => {
      const tag = `${host}-late`;
      const url = `/p/late-stream?tag=${tag}`;
      const controller = new AbortController();
      const answer =
        host === "fastify"
          ? fetch(`${origin}${url}`, { signal: controller.signal })
          : router.handle(new Request(`http://localhost${url}`, { signal: controller.signal }));
      await settled(() => lifecycle.includes(`${tag} waiting`));
      controller.abort();
      await assert.rejects(answer);
      await settled(() => lifecycle.includes(`${tag} req close`));
      lateSend.next();
      await settled(() => lifecycle.includes(`${tag} source closed`));
      return linesOf(tag, host);
    };
    const fastifyLate = await leaveBeforeStream("fastify");
    assert.deepEqual(await leaveBeforeStream("router"), fastifyLate, "a stream sent after the client left");
    assert.ok(fastifyLate.includes("host-late source closed"), "Fastify closed the source");

    // A header Node refuses on a stream answer: the error answer is sent and the stream's source is closed.
    const badHeaderStream = async (host: "fastify" | "router") => {
      const tag = `${host}-badstream`;
      const answer = await (host === "fastify" ? fastify : router).inject({ url: `/p/bad-header-stream?tag=${tag}` });
      await settled(() => lifecycle.includes(`${tag} source closed`));
      return { status: answer.statusCode, lines: linesOf(tag, host) };
    };
    const fastifyBadStream = await badHeaderStream("fastify");
    assert.deepEqual(await badHeaderStream("router"), fastifyBadStream, "a stream answer with a bad header");
    assert.deepEqual(fastifyBadStream, { status: 500, lines: ["host-badstream source closed"] });

    // The client leaves while its body is read: Node fails the read with "aborted", and the handler never runs.
    const leaveMidBody = async (host: "fastify" | "router") => {
      const tag = `${host}-body`;
      const url = `/p/abort-body?tag=${tag}`;
      if (host === "fastify") {
        const request = http.request(`${origin}${url}`, {
          method: "POST",
          headers: { "content-type": "application/json", "transfer-encoding": "chunked" },
        });
        request.on("error", () => undefined);
        request.write('{"a":1}');
        await settled(() => lifecycle.includes(`${tag} reading`));
        request.destroy();
      } else {
        let source!: ReadableStreamDefaultController<Uint8Array>;
        const body = new ReadableStream<Uint8Array>({
          start(controller) {
            source = controller;
            controller.enqueue(encoder.encode('{"a":1}'));
          },
        });
        const controller = new AbortController();
        const answer = router.handle(
          new Request(`http://localhost${url}`, {
            method: "POST",
            headers: { "content-type": "application/json" },
            body,
            signal: controller.signal,
            duplex: "half",
          } as RequestInit),
        );
        await settled(() => lifecycle.includes(`${tag} reading`));
        controller.abort();
        await assert.rejects(answer);
        // A page's body stream may still end after the client left, unless the router has cancelled it.
        try {
          source.close();
        } catch {
          // Cancelled.
        }
      }
      await settled(
        () =>
          lifecycle.some((line) => line.startsWith(`${tag} error`) || line.startsWith(`${tag} handler`)) &&
          lifecycle.includes(`onRequestAbort ${url}`),
      );
      return linesOf(tag, host);
    };
    const fastifyBody = await leaveMidBody("fastify");
    assert.deepEqual(await leaveMidBody("router"), fastifyBody, "a client leaving while its body is read");
    assert.ok(fastifyBody.includes("host-body error ECONNRESET aborted 400"), "Fastify failed the body read");

    // A body that never starts: handle() still settles when the request's signal aborts.
    const silent = new ReadableStream<Uint8Array>({ pull: () => new Promise<void>(() => undefined) });
    const leaving = new AbortController();
    const waiting = router.handle(
      new Request("http://localhost/p/echo", {
        method: "POST",
        body: silent,
        signal: leaving.signal,
        duplex: "half",
      } as RequestInit),
    );
    leaving.abort();
    let timer: ReturnType<typeof setTimeout> | undefined;
    const outcome = await Promise.race([
      waiting.then(
        () => "answered",
        (error: Any) => error.name,
      ),
      new Promise((resolve) => (timer = setTimeout(() => resolve("still waiting"), 1000))),
    ]);
    clearTimeout(timer);
    assert.equal(outcome, "AbortError", "handle() for a body that never started");
  } finally {
    await fastify.close();
  }
}

// ── The Engine's own routes ─────────────────────────────────────────────────

const server = "../../../packages/server/src";
const [
  { buildApp },
  { registerRoutes },
  { getDB },
  { securityHeadersHook },
  { hostValidationHook },
  { ipAllowlistHook },
  { rateLimitHook, rateLimitAfterAccessHook },
  { basicAuthHook },
  { csrfProtectionHook },
  { androidLocalAuthHook, androidLocalLoginRoute },
  { compressJsonHook },
  { openCodeSessionHook },
  { runWithGenerationFallbackNotifier },
  { createReplyFallbackNotifier },
  { registerRequestLogging, RequestLogController, genRequestId },
  { isApiRequest },
  { acceptAnyBodyOnWebRoutes },
  { logger },
  { createConnectionsStorage },
] = await Promise.all([
  import(`${server}/app.js`),
  import(`${server}/routes/index.js`),
  import(`${server}/db/connection.js`),
  import(`${server}/middleware/security-headers.js`),
  import(`${server}/middleware/host-validation.js`),
  import(`${server}/middleware/ip-allowlist.js`),
  import(`${server}/middleware/rate-limit.js`),
  import(`${server}/middleware/basic-auth.js`),
  import(`${server}/middleware/csrf-protection.js`),
  import(`${server}/middleware/android-local-auth.js`),
  import(`${server}/platform/compress-json.js`),
  import(`${server}/utils/opencode-session.js`),
  import(`${server}/services/generation/fallback-notification.js`),
  import(`${server}/routes/generate/fallback-notification.js`),
  import(`${server}/lib/request-logging.js`),
  import(`${server}/utils/api-request.js`),
  import(`${server}/services/capability-packages/capability-route-registration.service.js`),
  import(`${server}/lib/logger.js`),
  import(`${server}/services/storage/connections.storage.js`),
]);

/**
 * app.ts's request pipeline on the router: the same hooks in the same order, the same error handler and routes. Left
 * out: @fastify/cors (the page's requests are same-origin), @fastify/static (reply.sendFile is refused), startup work
 * that is not request handling (seeding, migrations, packages, schedulers) and /api/health (routes/health.routes.ts,
 * which web-core-refused-callers.regression.ts runs on the router built for a phone).
 */
async function buildHostApp() {
  const uploadLimit = 256 * 1024 * 1024;
  const app = new HostRouter({
    bodyLimit: uploadLimit,
    multipartLimits: { fileSize: uploadLimit },
    logger,
    genReqId: genRequestId,
    requestIdLogLabel: "requestId",
  });
  registerRequestLogging(app as Any, new RequestLogController({ disableRequestLogging: true }));
  app.addHook("onRequest", securityHeadersHook);
  app.addHook("onRequest", hostValidationHook);
  app.decorate("db", await getDB());
  app.addHook("preHandler", openCodeSessionHook);
  app.addHook("preHandler", (_request: Any, reply: Any, done: Any) => {
    runWithGenerationFallbackNotifier(createReplyFallbackNotifier(reply), done);
  });
  app.addHook("onRequest", ipAllowlistHook);
  app.addHook("onRequest", rateLimitHook);
  app.addHook("onRequest", basicAuthHook);
  app.addHook("onRequest", csrfProtectionHook);
  app.addHook("onRequest", androidLocalAuthHook);
  app.addHook("onRequest", rateLimitAfterAccessHook);
  app.addHook("onSend", async (request: Any, reply: Any, payload: unknown) => {
    if (isApiRequest(request) && !reply.hasHeader("Cache-Control")) reply.header("Cache-Control", "no-store");
    return payload;
  });
  app.addHook("onSend", compressJsonHook);
  app.setErrorHandler(errorHandler);
  await registerRoutes(app as Any);
  await androidLocalLoginRoute(app as Any);
  acceptAnyBodyOnWebRoutes(app as Any);
  await app.ready();
  return app;
}

/** Every route registerRoutes adds, as onRoute sees it. */
async function routeTable(app: Any) {
  const routes: string[] = [];
  app.addHook("onRoute", (route: Any) => routes.push(`${route.method} ${route.url}`));
  app.decorate("db", await getDB());
  await registerRoutes(app);
  await androidLocalLoginRoute(app);
  await app.ready();
  return routes.sort();
}

/**
 * app.ts's own app, without the client: it serves packages/client/dist when the checkout has a build there, and then
 * answers a path no route has with the client's own 404. The router serves no client, so none is found here either.
 */
async function buildApiOnlyApp() {
  const clientIndex = fileURLToPath(new URL("../../../packages/client/dist/index.html", import.meta.url));
  const findsFile = existsSync;
  nodeFs.existsSync = (path) => path !== clientIndex && findsFile(path);
  syncBuiltinESMExports();
  try {
    return await buildApp();
  } finally {
    nodeFs.existsSync = findsFile;
    syncBuiltinESMExports();
  }
}

const engineFastify = (await buildApiOnlyApp()) as Any;
await engineFastify.ready();
const engineRouter = await buildHostApp();
// x-request-id is a new UUID on every request; both hosts count against one rate limit; @fastify/cors's headers are
// Fastify's alone, since the page's requests are same-origin.
const ENGINE_IGNORE = ["x-request-id", "ratelimit-remaining", "access-control-expose-headers", "vary"];

async function sameOnEngine(probe: Probe) {
  const answer = await same(engineFastify, engineRouter, probe, ENGINE_IGNORE);
  return { ...answer, json: answer.body ? JSON.parse(answer.body) : undefined };
}

/** Ids and times of new records: each host makes its own. */
function maskNew(value: Any): Any {
  if (Array.isArray(value)) return value.map(maskNew);
  if (!value || typeof value !== "object") return value;
  return Object.fromEntries(
    Object.entries(value).map(([key, item]) => [
      key,
      /^id$|Id$/u.test(key) && typeof item === "string"
        ? "<id>"
        : /At$/u.test(key) && typeof item === "string"
          ? "<time>"
          : maskNew(item),
    ]),
  );
}

/** A route that creates something answers each host with its own new record; the rest of the answer must match. */
async function createdOnBoth(probe: Probe, mask: (body: Any) => Any) {
  const { fastifyAnswer, handled } = await ask(engineFastify, engineRouter, probe);
  const shape = (answer: Answer) => {
    const text = readable(answer).body;
    const headers = { ...answer.headers };
    for (const name of [...ENGINE_IGNORE, "content-length"]) delete headers[name];
    return { status: answer.status, headers, body: mask(JSON.parse(text)) };
  };
  assert.deepEqual(shape(handled), shape(fastifyAnswer), `${probe.method} ${probe.url}`);
  return { fastify: JSON.parse(readable(fastifyAnswer).body), router: JSON.parse(readable(handled).body) };
}

const JSON_BODY = { "content-type": "application/json" };
const ENGINE_READS = [
  "/api/chats",
  "/api/chats/counts",
  "/api/chat-folders",
  "/api/chat-presets",
  "/api/characters",
  "/api/characters/personas/list",
  "/api/lorebooks",
  "/api/prompts",
  "/api/connections",
  "/api/connection-folders",
  "/api/agents",
  "/api/custom-tools",
  "/api/backgrounds",
  "/api/regex-scripts",
  "/api/custom-emojis",
  "/api/themes",
  "/api/app-settings/features",
  "/api/achievements",
  "/api/prompt-overrides",
  "/api/csrf/origin-status",
  "/api/access/status",
  "/api/ui-languages",
  "/api/capability-packages/installed",
  "/api/personal-extensions",
  "/api/game-worlds",
  "/api/admin/request-timeouts",
  // Privileged: open only to this computer (requirePrivilegedAccess).
  "/api/backup/import-profile/undo",
  "/api/nope",
  "/api/chats/no-such-chat",
];

async function engineCases() {
  for (const url of ENGINE_READS) await sameOnEngine({ url });
  // The page's own requests reach the privileged gate as this computer's; a forwarded one does not, on either host.
  const pageRequest = await engineRouter.handle(new Request("http://localhost/api/backup/import-profile/undo"));
  assert.equal(pageRequest.status, 200, await pageRequest.clone().text());
  const forwarded = await sameOnEngine({
    url: "/api/backup/import-profile/undo",
    headers: { "x-forwarded-for": "203.0.113.9" },
  });
  assert.equal(forwarded.status, 403);
  // Validation errors from zod, through app.ts's error handler.
  await sameOnEngine({ method: "POST", url: "/api/chats", headers: JSON_BODY, body: '{"name":""}' });

  // Create on one host, read back on both.
  const created = await createdOnBoth(
    { method: "POST", url: "/api/chats", headers: JSON_BODY, body: '{"name":"Host router chat","mode":"roleplay"}' },
    maskNew,
  );
  for (const id of [created.fastify.id, created.router.id]) {
    const read = await sameOnEngine({ url: `/api/chats/${id}` });
    assert.equal(read.status, 200);
    assert.equal(read.json.name, "Host router chat");
  }
  // Each host renames the other's chat; both then read the same names.
  const renamed = await ask(engineFastify, engineRouter, {
    method: "PATCH",
    url: `/api/chats/${created.router.id}`,
    headers: JSON_BODY,
    body: '{"name":"Renamed"}',
  });
  assert.equal(renamed.fastifyAnswer.status, 200);
  assert.equal(renamed.handled.status, 200);
  assert.equal((await sameOnEngine({ url: `/api/chats/${created.router.id}` })).json.name, "Renamed");
  // Deleted through the router: in Recently deleted for both (it is kept until the retention sweep).
  const deleted = await engineRouter.handle(
    new Request(`http://localhost/api/chats/${created.fastify.id}`, { method: "DELETE" }),
  );
  assert.ok(deleted.status < 300, `delete answered ${deleted.status}`);
  const afterDelete = await sameOnEngine({ url: `/api/chats/${created.fastify.id}` });
  assert.ok(afterDelete.status === 404 || afterDelete.json?.deletedAt, `deleted chat answered ${afterDelete.status}`);

  // A multipart import: a character card file through request.file().
  const card = new FormData();
  card.append(
    "file",
    new File(
      [
        JSON.stringify({
          spec: "chara_card_v2",
          spec_version: "2.0",
          data: { name: "Imported Card", description: "From a file." },
        }),
      ],
      "card.json",
      { type: "application/json" },
    ),
  );
  const encoded = await formBody(card);
  const imported = await createdOnBoth(
    {
      method: "POST",
      url: "/api/import/st-character",
      headers: { "content-type": encoded.contentType },
      body: encoded.body,
    },
    maskNew,
  );
  for (const answer of [imported.fastify, imported.router]) {
    assert.equal(answer.success, true, JSON.stringify(answer));
    const read = await sameOnEngine({ url: `/api/characters/${answer.characterId}` });
    assert.equal(read.status, 200);
    assert.match(read.body, /Imported Card/u);
  }

  // A route that calls another through app.inject(): the peek prompt forwards to the dry run.
  const connection = await createConnectionsStorage(await getDB()).create({
    name: "Host router fixture",
    provider: "custom",
    baseUrl: `${provider.origin}/v1`,
    model: "fixture",
    apiKey: "fixture",
    maxContext: 32768,
  });
  const chat = await createdOnBoth(
    {
      method: "POST",
      url: "/api/chats",
      headers: JSON_BODY,
      body: JSON.stringify({ name: "Streamed", mode: "conversation", connectionId: connection.id }),
    },
    maskNew,
  );
  await sameOnEngine({
    method: "POST",
    url: `/api/chats/${chat.router.id}/peek-prompt`,
    headers: JSON_BODY,
    body: "{}",
  });

  // A streamed route: the dry run's server-sent events, with the model answered by a local stand-in.
  const stream = await ask(engineFastify, engineRouter, {
    method: "POST",
    url: "/api/generate/dryRun",
    headers: JSON_BODY,
    body: JSON.stringify({ chatId: chat.router.id, streaming: true }),
  });
  const events = (answer: Answer) => {
    const text = readable(answer).body.replace(/"runId":"[^"]+"/gu, '"runId":"<id>"');
    const headers = { ...answer.headers };
    for (const name of ENGINE_IGNORE) delete headers[name];
    return { status: answer.status, headers, text };
  };
  assert.deepEqual(events(stream.handled), events(stream.fastifyAnswer), "the dry run's stream");
  assert.match(events(stream.fastifyAnswer).text, /Streamed reply\./u);
  assert.equal(stream.fastifyAnswer.headers["content-type"], "text/event-stream");
}

/**
 * A game music file (routes/game-assets.routes.ts), as Game Mode's music, ambience and sound effects ask for it: whole,
 * by byte range as audio and video elements ask, and conditionally as a browser's cache asks. Each request gets the
 * same answer from both hosts, and the answer is exact: a range gets its bytes with their Content-Range and
 * Content-Length, or 416 with the file's size.
 */
async function musicCases() {
  const { GAME_ASSETS_DIR } = await import(`${server}/services/game/asset-manifest.service.js`);
  // A default track, which the Fastify app's start-up copied into the data folder.
  // regression-layout: source-path it starts the real server from its source; the one file it reads is this track.
  const track = "music/travel_rest/fantasy/calm/old-tower-inn.mp3";
  const bytes = readFileSync(join(GAME_ASSETS_DIR, track));
  const size = bytes.byteLength;
  mkdirSync(join(GAME_ASSETS_DIR, "music/custom/folder.mp3"), { recursive: true });
  writeFileSync(join(GAME_ASSETS_DIR, "music/custom/empty.ogg"), "");
  const url = (path: string) => `/api/game-assets/file/${path}`;
  const onBoth = (probe: Probe) => same(engineFastify, engineRouter, probe, ENGINE_IGNORE);
  const whole = await onBoth({ url: url(track) });
  assert.equal(whole.status, 200, whole.body.slice(0, 200));
  assert.deepEqual(whole.bytes, bytes);
  assert.equal(whole.headers["content-type"], "audio/mpeg");
  assert.equal(whole.headers["content-length"], String(size));
  assert.equal(whole.headers["accept-ranges"], "bytes");
  const etag = String(whole.headers.etag);
  const lastModified = String(whole.headers["last-modified"]);
  assert.ok(etag && lastModified, "the answer has validators");

  const ranged = async (range: string, start: number, end: number, extra: Record<string, string> = {}) => {
    const answer = await onBoth({ url: url(track), headers: { range, ...extra } });
    assert.equal(answer.status, 206, `${range}: ${answer.body.slice(0, 200)}`);
    assert.equal(answer.headers["content-range"], `bytes ${start}-${end}/${size}`, range);
    assert.equal(answer.headers["content-length"], String(end - start + 1), range);
    assert.deepEqual(answer.bytes, bytes.subarray(start, end + 1), range);
  };
  await ranged("bytes=0-99", 0, 99);
  await ranged("bytes=1000-1999", 1000, 1999);
  await ranged("bytes=1000-", 1000, size - 1);
  await ranged("bytes=-500", size - 500, size - 1);
  await ranged(`bytes=${size - 10}-${size + 100}`, size - 10, size - 1);
  await ranged("bytes=0-9", 0, 9, { "if-range": etag });
  await ranged("bytes=0-9", 0, 9, { "if-range": lastModified });
  const refused = async (path: string, range: string, fileSize: number) => {
    const answer = await onBoth({ url: url(path), headers: { range } });
    assert.equal(answer.status, 416, `${range}: ${answer.body.slice(0, 200)}`);
    assert.equal(answer.headers["content-range"], `bytes */${fileSize}`, range);
    assert.equal(answer.bytes.byteLength, 0, range);
  };
  await refused(track, `bytes=${size}-`, size);
  await refused(track, "bytes=a-b", size);
  await refused(track, "bytes=-0", size);
  await refused("music/custom/empty.ogg", "bytes=0-", 0);
  // The whole file: two ranges, a range with no "-", a range of another unit, a stale If-Range.
  for (const headers of [
    { range: "bytes=0-9,20-29" },
    { range: "bytes=abc" },
    { range: "items=0-5" },
    { range: "bytes=0-9", "if-range": '"x"' },
  ]) {
    const answer = await onBoth({ url: url(track), headers });
    assert.equal(answer.status, 200, JSON.stringify(headers));
    assert.deepEqual(answer.bytes, bytes, JSON.stringify(headers));
  }
  // HEAD: the GET answer's head with its length, and no body.
  for (const headers of [{}, { range: "bytes=0-99" }]) {
    const head = await onBoth({ method: "HEAD", url: url(track), headers });
    assert.equal(head.bytes.byteLength, 0);
    assert.equal(head.headers["content-length"], headers.range ? "100" : String(size));
  }
  // A browser's cache asking again.
  for (const headers of [{ "if-none-match": etag }, { "if-modified-since": lastModified }]) {
    const answer = await onBoth({ url: url(track), headers });
    assert.equal(answer.status, 304, JSON.stringify(headers));
    assert.equal(answer.bytes.byteLength, 0);
    assert.equal(answer.headers.etag, etag);
  }
  for (const headers of [{ "if-none-match": '"x"' }, { "if-modified-since": new Date(0).toUTCString() }])
    assert.equal((await onBoth({ url: url(track), headers })).status, 200, JSON.stringify(headers));
  const empty = await onBoth({ url: url("music/custom/empty.ogg") });
  assert.equal(empty.status, 200);
  assert.equal(empty.headers["content-length"], "0");
  // No such file, and a folder with a music file's name.
  for (const path of ["music/custom/missing.mp3", "music/custom/folder.mp3"]) {
    const answer = await onBoth({ url: url(path) });
    assert.equal(answer.status, 404, `${path}: ${answer.body}`);
    assert.deepEqual(JSON.parse(answer.body), { error: "Asset not found" });
  }
}

/**
 * A track from the person's own music folder (GET /game-assets/local-music-file) answers byte ranges through the same
 * code as a game music file. WebKit asks an audio source for bytes=0-1 first and refuses one that answers 200.
 */
async function localMusicCases() {
  const folder = join(store.dir, "own-music");
  const track = join(folder, "track.wav");
  const outside = join(store.dir, "outside.wav");
  const bytes = Buffer.from(Array.from({ length: 1000 }, (_, index) => index % 251));
  mkdirSync(folder);
  writeFileSync(track, bytes);
  writeFileSync(outside, bytes);
  const chat = await engineFastify.inject({
    method: "POST",
    url: "/api/chats",
    payload: { name: "Own music", mode: "roleplay", characterIds: [] },
  });
  assert.equal(chat.statusCode, 200, chat.body);
  const saved = await engineFastify.inject({
    method: "PATCH",
    url: `/api/chats/${chat.json().id}/metadata`,
    payload: { customMusicExternalFolder: folder },
  });
  assert.equal(saved.statusCode, 200, saved.body);

  const play = (path: string, range?: string) =>
    same(
      engineFastify,
      engineRouter,
      {
        url: `/api/game-assets/local-music-file?path=${Buffer.from(path).toString("base64url")}`,
        headers: range === undefined ? {} : { range },
      },
      ENGINE_IGNORE,
    );
  for (const [range, status, contentRange, body] of [
    [undefined, 200, undefined, bytes],
    ["bytes=0-1", 206, "bytes 0-1/1000", bytes.subarray(0, 2)],
    ["bytes=100-", 206, "bytes 100-999/1000", bytes.subarray(100)],
    ["bytes=1000-", 416, "bytes */1000", Buffer.alloc(0)],
    ["bytes=abc", 200, undefined, bytes],
  ] as const) {
    const answer = await play(track, range);
    assert.equal(answer.status, status, `${range}: ${answer.body.slice(0, 200)}`);
    assert.equal(answer.headers["content-range"], contentRange, range);
    assert.equal(answer.headers["accept-ranges"], "bytes", range);
    assert.equal(answer.headers["content-type"], "audio/wav", range);
    assert.equal(answer.headers["cache-control"], "private, max-age=60", range);
    assert.deepEqual(answer.bytes, body, range);
  }
  // A range request learns no more about a file outside the folders than a plain one does.
  const refused = await play(outside, "bytes=0-1");
  assert.equal(refused.status, 404, refused.body);
  assert.deepEqual(JSON.parse(refused.body), { error: "Music file not found" });
}

// A reply that goes on for as long as the Engine takes it, until the case has seen enough. So the provider comes to rest
// only because the Engine stopped reading, whatever the sockets on both sides hold: less than 1 MB of events on macOS,
// but Linux grows them by megabytes, and a reply of a fixed length then fitted in them. Each piece of the provider's
// stream carries a field no parser reads, so the sockets hold little of the reply's text.
const FLOOD = "[flood]";
const FLOOD_LIMIT = 16 * 1024; // An Engine that does not wait gets no more than 16 MiB of text.
let flood = { pieces: 0, enough: false, ended: "" };
const floodPiece = (piece: number) =>
  Array.from({ length: 128 }, (_, word) => `${String(piece * 128 + word).padStart(7, "0")} `).join("");

/** Sends the flood as fast as the Engine takes it, as a model server does. */
async function sendFlood(response: http.ServerResponse) {
  const padding = "x".repeat(12 * 1024);
  const sent = (flood = { pieces: 0, enough: false, ended: "" });
  response.on("close", () => (sent.ended ||= "cut off"));
  const send = async (choice: object) => {
    if (response.write(`data: ${JSON.stringify({ choices: [{ index: 0, ...choice }], padding })}\n\n`)) return;
    await new Promise<void>((resolve) => {
      const go = () => {
        response.off("drain", go);
        response.off("close", go);
        resolve();
      };
      response.on("drain", go);
      response.on("close", go);
    });
  };
  for (; !sent.enough && sent.pieces < FLOOD_LIMIT && !response.destroyed; sent.pieces += 1) {
    await send({ delta: { content: floodPiece(sent.pieces) } });
  }
  if (response.destroyed) return;
  sent.ended = "finished";
  await send({ delta: {}, finish_reason: "stop" });
  response.end("data: [DONE]\n\n");
}

/**
 * A reply its reader takes more slowly than the model writes it (#11270): the Engine holds one full buffer and leaves
 * the rest at the provider. The reader here takes one piece and stops. Then it reads on and gets the whole reply, or
 * the user presses Stop, or the reader leaves; none of them waits for the limit on a reader that takes nothing.
 */
async function slowReaderCases() {
  const { RawResponse } = await import("../../../packages/server/src/host-router/raw.js");
  await engineFastify.listen({ host: "127.0.0.1", port: 0 });
  const origin = `http://127.0.0.1:${(engineFastify.server.address() as AddressInfo).port}`;
  const connection = await createConnectionsStorage(await getDB()).create({
    name: "Flood fixture",
    provider: "custom",
    baseUrl: `${provider.origin}/v1`,
    model: "fixture",
    apiKey: "fixture",
  });
  // What the Engine holds of the answer: Node counts it, and on the router it is what was written and not yet read.
  let onNode: http.ServerResponse | undefined;
  let written = 0;
  let read = 0;
  const seeResponse = (_request: unknown, response: http.ServerResponse) => (onNode = response);
  const write = RawResponse.prototype.write;
  engineFastify.server.on("request", seeResponse);
  RawResponse.prototype.write = function (chunk: unknown, ...rest: unknown[]) {
    written += Buffer.byteLength(chunk as string);
    return write.call(this, chunk, ...rest);
  };
  const within = async (what: string, condition: () => boolean | Promise<boolean>, everyMs = 20) => {
    const deadline = Date.now() + 15_000;
    while (!(await condition())) {
      assert.ok(Date.now() < deadline, `${what} within 15 s`);
      await new Promise((resolve) => setTimeout(resolve, everyMs));
    }
  };
  try {
    for (const host of ["fastify", "router"] as const) {
      // Each host keeps its own list of the generations it runs.
      const engine = host === "fastify" ? engineFastify : engineRouter;
      const ask = async (method: string, url: string, payload?: object) => {
        const answer = await engine.inject({ method, url, payload });
        assert.equal(answer.statusCode, 200, answer.body);
        return answer.json();
      };
      for (const [route, ending] of [
        ["/api/generate", "reads on"],
        ["/api/generate", "stops"],
        ["/api/generate", "leaves"],
        ["/api/generate/dryRun", "reads on"],
        ["/api/generate/raw", "reads on"],
      ] as const) {
        const label = `${host} ${route}, the reader ${ending}`;
        const chat = await ask("POST", "/api/chats", { name: label, mode: "roleplay", connectionId: connection.id });
        await ask("PATCH", `/api/chats/${chat.id}/metadata`, { enableAgents: false });
        written = read = 0;
        const leaving = new AbortController();
        const request = {
          method: "POST",
          // A connection of its own: Linux lets one that has carried a fast reply hold tens of megabytes of the next
          // one, and the Engine reads no more than 50 MiB of a provider's reply. It then ended the flood itself.
          headers: { ...JSON_BODY, connection: "close" },
          body: JSON.stringify(
            route === "/api/generate/raw"
              ? { connectionId: connection.id, messages: [{ role: "user", content: FLOOD }], streaming: true }
              : { chatId: chat.id, userMessage: FLOOD, streaming: true },
          ),
          signal: leaving.signal,
        };
        const response: Response =
          host === "fastify"
            ? await fetch(`${origin}${route}`, request)
            : await engineRouter.handle(new Request(`http://localhost${route}`, request));
        assert.equal(response.status, 200, label);
        const reader = response.body!.getReader();
        const decoder = new TextDecoder();
        let text = "";
        const take = async () => {
          const { done, value } = await reader.read();
          if (!done) read += value.byteLength;
          text += decoder.decode(value, { stream: !done });
          return !done;
        };
        while (!text.includes('"token"')) assert.ok(await take(), `${label}: the reply starts`);

        // The reader has stopped. Once the provider sends no more, everything that will pile up has.
        let still = 0;
        let last = -1;
        await within(`${label}: the provider comes to rest`, () => {
          const held = host === "fastify" ? onNode!.writableLength : written - read;
          assert.ok(held <= 128 * 1024, `${label}: the Engine holds ${held} bytes`);
          still = flood.pieces === last ? still + 1 : 0;
          last = flood.pieces;
          return still === 15;
        });
        assert.equal(flood.ended, "", `${label}: the provider has more to send (${flood.pieces} pieces sent)`);
        // A Stop has to end a reply that would go on; the other two get its end.
        flood.enough = ending !== "stops";
        const floodText = () => Array.from({ length: flood.pieces }, (_, piece) => floodPiece(piece)).join("");

        // Asked twice a second: the generate routes answer 60 requests a minute, and every case here shares them.
        const runEnds = () =>
          within(
            `${label}: the run ends`,
            async () => (await ask("GET", `/api/generate/status/${chat.id}`)).active === false,
            500,
          );
        if (ending === "reads on") {
          while (await take());
          const events = text
            .split("\n\n")
            .filter((event) => event.startsWith("data: "))
            .map((event) => JSON.parse(event.slice(6)));
          const reply = events.flatMap((event) => (event.type === "token" ? [event.data] : [])).join("");
          assert.ok(reply === floodText(), `${label}: the whole reply arrives in order (${reply.length} characters)`);
          assert.equal(events.at(-1).type, "done", label);
        } else if (ending === "stops") {
          assert.equal((await ask("POST", "/api/generate/abort", { chatId: chat.id })).aborted, true, label);
          await runEnds();
          await within(`${label}: the provider is let go`, () => flood.ended !== "");
          assert.equal(flood.ended, "cut off", label);
          while (await take());
        } else {
          // A client that goes away is not a Stop: the reply is finished and saved for it.
          leaving.abort();
          await runEnds();
          assert.equal(flood.ended, "finished", label);
          const reply = (await ask("GET", `/api/chats/${chat.id}/messages`)).at(-1);
          assert.ok(reply.content === floodText().trimEnd(), `${label}: the whole reply is saved`);
        }
      }
    }
  } finally {
    flood.enough = true;
    RawResponse.prototype.write = write;
    engineFastify.server.off("request", seeResponse);
  }
}

/** A reader that takes nothing holds a reply for a limited time; once it takes more, the next full buffer waits again. */
async function stalledReaderCases() {
  for (const app of [Fastify(), new HostRouter()] as Any[]) {
    const readOn = Promise.withResolvers<void>();
    readOn.promise.catch(() => undefined); // It may fail before the answer's head is here to wait on.
    let checked: Promise<void> | undefined;
    const check = async (reply: Any) => {
      // Longer than the sockets hold, so the buffer stays full until the reader takes it.
      const fill = () => sse.sendSseEvent(reply, { type: "token", data: "x".repeat(24 * 1024 * 1024) });
      const wait = async (limit: number) => {
        const started = performance.now();
        await sse.waitForOutputRoom(reply, undefined, limit);
        return { ms: performance.now() - started, full: reply.raw.writableNeedDrain };
      };
      assert.equal(fill(), false, "the buffer is full");
      const first = await wait(100);
      assert.ok(first.full && first.ms > 90, `it waited for the reader, then went on: ${JSON.stringify(first)}`);
      const second = await wait(60_000);
      assert.ok(second.full && second.ms < 1000, `it does not wait for that reader again: ${JSON.stringify(second)}`);
      const drained = new Promise((resolve) => reply.raw.once("drain", resolve));
      readOn.resolve();
      await drained;
      assert.equal(fill(), false, "the buffer is full again");
      const third = await wait(60_000);
      assert.equal(third.full, false, "a reader that reads again is waited for");
    };
    app.get("/stalled", async (_request: unknown, reply: Any) => {
      sse.startSseReply(reply);
      await new Promise((resolve) => setTimeout(resolve)); // The router builds its Response once the head is written.
      checked = check(reply);
      await checked.catch(readOn.reject);
      sse.endGenerationOutput(reply);
    });
    try {
      const response: Response =
        app instanceof HostRouter
          ? await app.handle(new Request("http://localhost/stalled"))
          : await fetch(`${await app.listen({ host: "127.0.0.1", port: 0 })}/stalled`);
      await readOn.promise;
      const reader = response.body!.getReader();
      while (!(await reader.read()).done);
      await checked;
    } finally {
      app.server?.closeAllConnections?.();
      await app.close();
    }
  }
}

// A reply that never ends by itself: the stand-in counts the requests it got and the ones the Engine let go of.
const ENDLESS = "[endless]";
const endless = { asked: 0, letGo: 0 };

/**
 * A dry run whose client leaves (#11270): the provider is told to stop, streamed or not. A client that left while the
 * run was still being prepared counts too.
 */
async function leavingDryRunCases() {
  const { RawResponse } = await import("../../../packages/server/src/host-router/raw.js");
  if (!engineFastify.server.listening) await engineFastify.listen({ host: "127.0.0.1", port: 0 });
  const origin = `http://127.0.0.1:${(engineFastify.server.address() as AddressInfo).port}`;
  const db = (await getDB()) as Any;
  const select = db.select;
  const connection = await createConnectionsStorage(db).create({
    name: "Endless fixture",
    provider: "custom",
    baseUrl: `${provider.origin}/v1`,
    model: "fixture",
    apiKey: "fixture",
  });
  // The Engine ends a response once its run is over, also when nobody is there to read it.
  let ended = 0;
  const countEnds = (response: Any) => {
    const end = response.end;
    response.end = function (...args: unknown[]) {
      ended += 1;
      return end.apply(this, args);
    };
    return () => (response.end = end);
  };
  const seeResponse = (_request: unknown, response: http.ServerResponse) => void countEnds(response);
  engineFastify.server.on("request", seeResponse);
  const restoreEnd = countEnds(RawResponse.prototype);
  const within = async (what: string, condition: () => boolean) => {
    const deadline = Date.now() + 15_000;
    while (!condition()) {
      assert.ok(Date.now() < deadline, `${what} within 15 s: ${JSON.stringify({ ...endless, ended })}`);
      await new Promise((resolve) => setTimeout(resolve, 10));
    }
  };
  try {
    for (const host of ["fastify", "router"] as const) {
      const engine = host === "fastify" ? engineFastify : engineRouter;
      for (const streaming of [true, false]) {
        for (const leaves of ["while the model writes", "while the run is prepared"] as const) {
          const label = `${host}, ${streaming ? "streamed" : "not streamed"}, the client leaves ${leaves}`;
          const made = await engine.inject({
            method: "POST",
            url: "/api/chats",
            payload: { name: label, mode: "roleplay", connectionId: connection.id },
          });
          assert.equal(made.statusCode, 200, made.body);
          Object.assign(endless, { asked: 0, letGo: 0 });
          const leaving = new AbortController();
          const request = {
            method: "POST",
            headers: JSON_BODY,
            body: JSON.stringify({ chatId: made.json().id, userMessage: ENDLESS, streaming }),
            signal: leaving.signal,
          };
          if (leaves === "while the run is prepared") {
            // The route's first look at the store, once it has the request.
            db.select = (...args: unknown[]) => {
              db.select = select;
              leaving.abort();
              return select.apply(db, args);
            };
          }
          ended = 0;
          const answer: Promise<Response> =
            host === "fastify"
              ? fetch(`${origin}/api/generate/dryRun`, request)
              : engineRouter.handle(new Request("http://localhost/api/generate/dryRun", request));
          const left = answer.then((response) => response.text()).catch(() => "left");
          if (leaves === "while the model writes") {
            await within(`${label}: the provider is asked`, () => endless.asked === 1);
            assert.equal(endless.letGo, 0, `${label}: a client that stays keeps its reply coming`);
            leaving.abort();
            await within(`${label}: the provider is let go`, () => endless.letGo === 1);
          }
          await within(`${label}: the run ends`, () => ended > 0);
          // On Node the provider can be asked before the Engine hears that the client left. The Engine then takes that
          // request back and ends the run, and the stand-in may read it only after that. A request of the test's own on
          // a new connection is answered after it, so from here on `asked` counts all this run sent.
          await new Promise((resolve, reject) => {
            http
              .get(provider.origin, { agent: false }, (answer) => answer.resume().on("end", resolve))
              .on("error", reject);
          });
          await within(`${label}: no request is left at the provider`, () => endless.letGo === endless.asked);
          assert.equal(await left, "left", label);
        }
      }
    }
  } finally {
    db.select = select;
    restoreEnd();
    engineFastify.server.off("request", seeResponse);
  }
}

const provider = await startFakeProvider((_request, response, body) => {
  response.writeHead(200, { "content-type": "text/event-stream" });
  if (body.includes(FLOOD)) return sendFlood(response);
  if (body.includes(ENDLESS)) {
    endless.asked += 1;
    response.on("close", () => (endless.letGo += 1));
    return response.write(`data: ${JSON.stringify({ choices: [{ index: 0, delta: { content: "On and on." } }] })}\n\n`);
  }
  response.write(`data: ${JSON.stringify({ choices: [{ index: 0, delta: { content: "Streamed reply." } }] })}\n\n`);
  response.end(
    `data: ${JSON.stringify({ choices: [{ index: 0, delta: {}, finish_reason: "stop" }] })}\n\ndata: [DONE]\n\n`,
  );
});

const uploads = await multipartReaderCases({ Fastify, multipart, HostRouter });
const cases = [
  {
    name: "probe routes answer alike with app.ts's error handler",
    run: async () => {
      for (const probe of probeCases) await same(withAppHandler.fastify, withAppHandler.router, probe);
    },
  },
  {
    name: "a feature this device does not have answers 501 with its reason and code on both hosts",
    run: async () => {
      for (const [url, feature] of [
        ["/p/not-on-device", "Opening folders"],
        ["/outer/refused", "Joining a room"],
      ]) {
        const answer = await same(withAppHandler.fastify, withAppHandler.router, { url });
        assert.equal(answer.status, 501, url);
        assert.deepEqual(JSON.parse(answer.body), {
          error: `${feature} is not available on this device.`,
          code: "ERR_NOT_AVAILABLE_ON_DEVICE",
        });
      }
    },
  },
  {
    name: "probe routes answer alike with Fastify's default error handler and a not-found handler",
    run: async () => {
      for (const probe of probeCases) await same(bare.fastify, bare.router, probe);
    },
  },
  {
    name: "an answer keeps the headers it was written with as pairs, Set-Cookie apart, for the phone's relay",
    run: async () => {
      // A Response built in a page joins a repeated name and drops Set-Cookie; the core's page reads these instead.
      const response = await withAppHandler.router.handle(new Request("http://localhost/p/headers"));
      const pairs = headerPairsOf(response) as Array<[string, string]>;
      assert.deepEqual(
        pairs.filter(([name]) => name.toLowerCase() === "set-cookie").map(([, value]) => value),
        ["a=1", "b=2", "c=3"],
      );
      assert.ok(pairs.some(([name, value]) => name.toLowerCase() === "x-mixed-case" && value === "Value"));
      await response.arrayBuffer();
    },
  },
  {
    name: "a request's headers given as pairs, as the phone's relay gives them, read as Node's HTTP server reads them",
    run: async () => {
      // Names a plain object already has, a repeated name of each kind, and one Set-Cookie. Node's parser refuses a
      // repeated Content-Length, so the names Node keeps the first of are sent twice without it.
      const lists: Array<Array<[string, string]>> = [
        [
          ["Host", "localhost"],
          ["Constructor", "a"],
          ["constructor", "b"],
          ["toString", "c"],
          ["__proto__", "d"],
          ["hasOwnProperty", "e"],
          ["Cookie", "k=1"],
          ["cookie", "j=2"],
          ["X-Two", "1"],
          ["x-two", "2"],
          ["Set-Cookie", "s=1"],
          ["set-cookie", "t=2"],
        ],
        [["Set-Cookie", "only=1"]],
        [
          "age",
          "authorization",
          "content-type",
          "etag",
          "expires",
          "from",
          "host",
          "if-modified-since",
          "if-unmodified-since",
          "last-modified",
          "location",
          "max-forwards",
          "proxy-authorization",
          "referer",
          "retry-after",
          "server",
          "user-agent",
        ].flatMap((name): Array<[string, string]> => [
          [name, "first"],
          [name, "second"],
        ]),
        // Spaces and tabs at either end of a value, as a raw field line carries them; Node's parser drops them.
        [
          ["X-Ends", "  spaced  "],
          ["X-Tabs", "\t\ttabbed\t"],
          ["X-Inside", " \t a \t b \t "],
          ["X-Blank", " \t "],
          ["Cookie", " k=1 "],
          ["Cookie", "\tj=2\t"],
          ["Set-Cookie", "  s=1\t"],
          ["User-Agent", "\t first "],
          ["User-Agent", " second"],
        ],
      ];
      const server = http.createServer((_request, response) => response.end());
      await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
      try {
        const { port } = server.address() as AddressInfo;
        for (const given of lists) {
          const pairs: Array<[string, string]> = [...given, ["Connection", "close"]];
          if (!pairs.some(([name]) => name.toLowerCase() === "host")) pairs.unshift(["Host", "localhost"]);
          const seen = await new Promise<http.IncomingHttpHeaders>((resolve, reject) => {
            server.once("request", (request: http.IncomingMessage) => resolve(request.headers));
            http
              .request({ host: "127.0.0.1", port, headers: pairs.flat() }, (response) => response.resume())
              .on("error", reject)
              .end();
          });
          const record = headersFromPairs(pairs);
          assert.deepEqual({ ...record }, { ...seen }, JSON.stringify(given));
          assert.equal(Object.getPrototypeOf(record), Object.getPrototypeOf(seen));
        }
      } finally {
        await new Promise((resolve) => server.close(resolve));
      }
      // What Node refuses in a header, a CR, LF or NUL at either end of a value included, behind spaces and tabs too.
      for (const bad of [
        ["bad name", "x"],
        ["x-test", "\r\nvalue\r\n"],
        ["x-test", " \t\r\nvalue\r\n\t "],
        ["x-test", "a\u0000b"],
        ["x-test", " a\u0000\t"],
      ]) {
        assert.throws(() => headersFromPairs([bad as [string, string]]), TypeError, JSON.stringify(bad));
      }
    },
  },
  {
    name: "multipart uploads read alike",
    run: async () => {
      await multipartCases(withAppHandler.fastify, withAppHandler.router);
      await multipartCases(bare.fastify, bare.router);
    },
  },
  ...uploads.cases,
  {
    name: "a stream arrives event by event and a client leaving mid-stream closes it",
    run: () => streamCases(bare.fastify, bare.router),
  },
  {
    name: "ready() calls share one start: plugins finish first, and a failed load fails every call",
    run: async () => {
      const tick = () => new Promise((resolve) => setTimeout(resolve, 5));
      const start = async (make: () => Any) => {
        const app = make();
        let readied = 0;
        app.register(async (late: Any) => {
          late.addHook("onReady", async () => void readied++);
          await tick();
          late.get("/late", async () => ({ late: true }));
        });
        const calls = await Promise.allSettled([app.ready(), app.ready()]);
        const answer = await app.inject({ url: "/late" });
        await app.close();
        const failing = make();
        failing.register(async () => {
          await tick();
          throw new Error("plugin failed");
        });
        const outcome = () =>
          failing.ready().then(
            () => "ready",
            (error: Any) => error.message,
          );
        const first = await outcome();
        const second = await outcome();
        await failing.close();
        return {
          calls: calls.map((call) => call.status),
          status: answer.statusCode,
          body: answer.payload,
          first,
          second,
          readied,
        };
      };
      const onFastify = await start(() => Fastify());
      assert.deepEqual(await start(() => new HostRouter()), onFastify);
      assert.deepEqual(onFastify, {
        calls: ["fulfilled", "fulfilled"],
        status: 200,
        body: '{"late":true}',
        first: "plugin failed",
        second: "plugin failed",
        readied: 1,
      });
    },
  },
  {
    name: "the Engine's whole route table registers on the router as on Fastify",
    run: async () => {
      const fastify = Fastify();
      const router = new HostRouter();
      try {
        const onFastify = await routeTable(fastify);
        const onRouter = await routeTable(router);
        assert.deepEqual(onRouter, onFastify);
        assert.ok(onRouter.length > 1000, `${onRouter.length} routes`);
        console.log(`# ${onRouter.length} routes registered on both hosts`);
      } finally {
        await Promise.allSettled([fastify.close(), router.close()]);
      }
    },
  },
  {
    name: "the Engine's routes answer real requests alike",
    run: engineCases,
  },
  {
    name: "a reply read slowly waits at the provider and not in the Engine, until it is read, stopped or left",
    run: slowReaderCases,
  },
  {
    name: "a dry run whose client leaves lets go of the provider",
    run: leavingDryRunCases,
  },
  {
    name: "a reader that takes nothing holds a reply for a limited time",
    run: stalledReaderCases,
  },
  {
    name: "a game music file answers alike, whole, by byte range, conditionally and missing, with the exact bytes",
    run: musicCases,
  },
  {
    name: "a track from the person's own music folder answers byte ranges alike, and one outside it as missing",
    run: localMusicCases,
  },
  {
    name: "unsupported calls throw an error that names them",
    run: async () => {
      const router = new HostRouter();
      const refused = (call: () => unknown, name: RegExp) =>
        assert.throws(call, (error: Any) => error instanceof HostRouterUnsupportedError && name.test(error.message));
      refused(() => router.route(), /app\.route\(\)/u);
      refused(() => router.listen(), /app\.listen\(\)/u);
      refused(() => router.addHook("onResponse", () => undefined), /onResponse/u);
      refused(() => router.get("/x/:a-:b", () => undefined), /\/x\/:a-:b/u);
      refused(() => router.get("/x", { schema: {} }, () => undefined), /route option schema/u);
      refused(() => router.decorateRequest("user"), /decorateRequest/u);
      // Without Buffer (a page), bytes handed to a route refuse toString() rather than give "104,105".
      const { hostBytes } = await import("../../../packages/server/src/host-router/bytes.js");
      const buffer = globalThis.Buffer;
      let pageBytes: Uint8Array;
      try {
        (globalThis as Any).Buffer = undefined;
        pageBytes = hostBytes(new Uint8Array([104, 105]));
      } finally {
        globalThis.Buffer = buffer;
      }
      refused(() => pageBytes.toString(), /toString\(\)/u);
      router.get("/send-file", (_request: Any, reply: Any) => reply.sendFile("x.png"));
      // Node sends any status up to 999; a web Response only 200 to 599, so the router refuses the rest where it is set.
      router.get("/status-600", (_request: Any, reply: Any) => {
        reply.raw.writeHead(600);
        reply.raw.end();
      });
      const answer = await router.inject({ url: "/send-file" });
      assert.equal(answer.statusCode, 500);
      assert.match(answer.json().message, /reply\.sendFile\(\)/u);
      const status600 = await router.inject({ url: "/status-600" });
      assert.equal(status600.statusCode, 500);
      assert.match(status600.json().message, /status of 600/u);
    },
  },
];

try {
  await runNamedCases(cases);
} finally {
  await Promise.allSettled([
    withAppHandler.fastify.close(),
    withAppHandler.router.close(),
    bare.router.close(),
    engineRouter.close(),
    provider.close(),
    uploads.close(),
  ]);
  // Last: its onClose closes the database the router shares.
  await engineFastify.close();
  await store.remove();
}
