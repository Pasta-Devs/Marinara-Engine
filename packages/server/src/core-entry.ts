// The phone app's entry to the core (#11270): the module its page loads from the phone bundle
// (scripts/build-web-core.mjs). The page hands over what a phone has no other way to give the core, then starts it:
//
//   import { openDeviceFiles, provideHostHttp, ..., startCore } from "./web-core/core-entry.js";
//   provideHostSettings(settings);                           platform-web/host-settings.ts
//   provideHostHttp({ resolve, request });                   platform-web/host-http.ts
//   provideShippedFiles({ manifest, read });                 platform-web/shipped-files.ts
//   provideScriptWorker(() => new Worker(...));              platform-web/script-worker.ts
//   provideHostSecrets({ seal, open, derive });              platform-web/host-secrets.ts, the iPhone's only
//   await openDeviceFiles(backend, "/packages/server/data"); platform-web/device-files.ts
//   const core = await startCore();
//   const response = await core.handle(new Request("http://localhost/api/health"));
//
// The app's core page (mobile/core/) answers the interface's requests, which the app's relay carries to it, with
// core.handleRelayed(): the headers travel as pairs, as the app's server received them (mobile/core/relay-protocol.mjs).
//
// Nothing of the core loads with this module: startCore() loads it, after checking the hand-over, and runs the start-up
// a computer runs (core-startup.ts) on the host router in place of Fastify. Of what a computer's index.ts starts after
// that, a phone runs the ready line and the daily model list refresh (startCoreBackgroundWork). It leaves out:
// - TLS, the port and the "listening on" line, the CSRF summary, the passwordless-visitor warnings and the login setup
//   code: a phone has no port, and nothing but the app's page reaches the core;
// - the .env watcher: settings come from the app once (host-settings.ts) and cannot change while the core runs;
// - the memory monitor: a web view cannot read the process's memory (platform-web/runtime-memory.ts);
// - the freeze detector: the system pauses the app's page whenever the app leaves the screen, which would read as a
//   freeze every time;
// - the session postmortem: its web version keeps no heartbeat, since the system ends a phone app's process as a
//   matter of course and an ending found at the next start says nothing;
// - the taskbar shortcut migration: Windows only;
// - process signals, exit and crash handlers, restart and the launcher's ready message: there is no process of the
//   core's own. The app calls flush() when it pauses and close() when it ends the core;
// - the storage-blocked page: a store that cannot open rejects startCore() with its reason, for the app to show.
//
// Who the caller is: only the app's own page can call handle(), with no network between them, so every such request is
// this device's own: handle() gives the core a direct request from 127.0.0.1 to localhost, whatever the Request's URL,
// host or forwarding headers say, so the privileged gate and the other "is it this computer" checks answer yes as they
// do for a browser on a computer.
//
// handleRelayed() carries what reached the app's server on 127.0.0.1, which any page or app on the phone could try. Its
// Host, Origin, Referer, Cookie, Sec-Fetch-Site and forwarding headers reach the core as they were received, and the
// core runs the checks a computer runs on its port, in app.ts's order: the Host check, the address allowlist, the login
// and the cross-site check. Both kinds of request go through them. Left out are CORS (no other origin is ever let in),
// the rate limits (one person on their own phone) and the Termux app's sign-in. A package's server that calls the
// Engine's own address on a computer (http://127.0.0.1:<PORT>) is answered here by the same function, with the headers
// it sent (platform-web/engine-own-api.ts).
import type { Incoming } from "./host-router/index.js";
import type { DeviceFileBackend, DeviceFileEntry, DeviceFileStats } from "./platform-web/device-files.js";
import {
  deviceFilesRoot,
  deviceFilesShipped,
  deviceFileStats,
  flushDeviceFiles,
  openDeviceFiles,
} from "./platform-web/device-files.js";
import { provideHostHttp, readHostHttp, type HostHttp } from "./platform-web/host-http.js";
import { provideHostSecrets, type HostSecrets } from "./platform-web/host-secrets.js";
import { provideHostSettings, readHostSettings, type HostSettings } from "./platform-web/host-settings.js";
import { provideScriptWorker, type ScriptWorker } from "./platform-web/script-worker.js";
import { provideShippedFiles, type ShippedFiles, type ShippedManifest } from "./platform-web/shipped-files.js";

export {
  deviceFileStats,
  flushDeviceFiles,
  openDeviceFiles,
  provideHostHttp,
  provideHostSecrets,
  provideHostSettings,
  provideScriptWorker,
  provideShippedFiles,
};
export type {
  DeviceFileBackend,
  DeviceFileEntry,
  DeviceFileStats,
  HostHttp,
  HostSecrets,
  HostSettings,
  ScriptWorker,
  ShippedFiles,
  ShippedManifest,
};

/**
 * A request the app's relay carries to the core's page from the interface's page (mobile/core/relay-protocol.mjs),
 * with its headers as they travelled.
 */
export interface RelayedRequest {
  method: string;
  /** The path and query the interface asked for, such as "/api/chats?limit=20". */
  path: string;
  /** Every header as received, a repeated name as separate pairs, Cookie and Content-Length included. */
  headers: ReadonlyArray<readonly [string, string]>;
  /** The body as it arrives, or null when the request has none. */
  body: ReadableStream<Uint8Array> | null;
  /** Aborts when the interface leaves: the route sees its client go, as on a computer. */
  signal: AbortSignal;
}

/** The core's answer to a relayed request, once its head is written. */
export interface RelayedAnswer {
  status: number;
  statusText: string;
  /** Every header the core wrote, a repeated name as separate pairs, Set-Cookie included. */
  headers: Array<[string, string]>;
  /** The body as the core sends it, or null. */
  body: ReadableStream<Uint8Array> | null;
}

/** The started core, as the app's page uses it. */
export interface Core {
  /**
   * The core's answer to one of the page's requests. A streamed answer's body arrives as the core sends it. Rejects once
   * close() has begun, unless that close() failed with the core still open.
   */
  handle(request: Request): Promise<Response>;
  /**
   * handle() for a request the app's relay carries from the interface. A page's Request drops Origin, Referer, Cookie,
   * Sec-Fetch-Site and Content-Length and its Response drops Set-Cookie, so this one takes and gives the headers as
   * pairs, and the core's checks read them as the app's server received them. One without a Host is addressed to
   * localhost. A body without Content-Length reaches the routes as a chunked one. Rejects as handle() does, and with a
   * TypeError for a header name or value HTTP does not allow.
   */
  handleRelayed(request: RelayedRequest): Promise<RelayedAnswer>;
  /**
   * Resolves once every pending save is written to the app's storage. Call it when the phone pauses the app. Rejects
   * with what the storage refused, the store's save and the file changes since the last flush() (both at once in an
   * AggregateError); the store tries its save again at the next one.
   */
  flush(): Promise<void>;
  /**
   * Stops the background work and takes no new request, nor one still waiting on its body, waits a few seconds at most
   * for the answers still open (a streamed reply) and then ends those, saves what is pending and closes the store. The
   * core answers nothing after. When the storage refuses the store's save, it rejects with the core still open and its
   * background work running again, and the next close() tries again.
   * A file change the storage refused since the last flush() is lost, an onClose hook that threw cannot run again, and a
   * save a stop step made is lost when the storage refuses the store's last save: each rejects it with the core closed
   * (a refused file change and either of the others at once in an AggregateError), and so does every later call.
   * The named stop steps in the core's own onClose hook (core-startup.ts) are not among them: as on a computer, that
   * hook logs a step that fails and still closes the store, so close() resolves.
   */
  close(): Promise<void>;
}

/** The address of a request that names none: this device's own. */
const THIS_DEVICE = "http://localhost";

let started = false;

/** Runs every step, whatever the ones before it did, then rejects with what failed: one error, or all of them. */
async function allOf(message: string, steps: Array<() => Promise<unknown>>): Promise<void> {
  const failures: unknown[] = [];
  for (const step of steps) await step().catch((error: unknown) => void failures.push(error));
  if (failures.length > 1) throw new AggregateError(failures, message);
  if (failures.length) throw failures[0];
}

/** Starts the core, once per page, after the hand-over. Rejects with the reason when the start-up fails. */
export async function startCore(): Promise<Core> {
  if (started) throw new Error("The core was already started on this page");
  readHostSettings();
  try {
    readHostHttp();
  } catch {
    throw new Error(
      "The core was started before the phone host handed over its HTTP: call provideHostHttp() from " +
        "platform-web/host-http.ts first",
    );
  }
  if (deviceFilesRoot() === null) {
    throw new Error(
      "The core was started before the phone's files were opened: await openDeviceFiles() from " +
        "platform-web/device-files.ts first",
    );
  }
  // Without them the core has no default preset to start on, and a first start would seed half of what it should.
  if (!deviceFilesShipped()) {
    throw new Error(
      "The phone's files were opened before the phone host handed over the files the Engine ships with: call " +
        "provideShippedFiles() from platform-web/shipped-files.ts before openDeviceFiles()",
    );
  }
  started = true;
  return bootCore();
}

async function bootCore(): Promise<Core> {
  // The logger loads first, as in index.ts: entered through config/runtime-config.ts, their import cycle would read
  // LOG_LEVEL before platform-web/env.ts puts the host's settings in place.
  const { logger } = await import("./lib/logger.js");
  const { startup } = await import("./lib/startup-timeline.js");
  try {
    const [
      { getDataDir },
      { resolve },
      { flushDB, getFileStoreStats },
      { ipAllowlistHook, PROXY_FORWARDING_HEADERS },
      { phoneSecurityHeadersHook },
      { hostValidationHook },
      { basicAuthHook },
      { csrfProtectionHook },
      router,
      core,
      { registerHealthRoute },
      { SHUTDOWN_CONNECTION_DEADLINE_MS },
      { provideEngineApi },
    ] = await Promise.all([
      import("./config/runtime-config.js"),
      import("./platform/host-path.js"),
      import("./db/connection.js"),
      import("./middleware/ip-allowlist.js"),
      import("./middleware/security-headers.js"),
      import("./middleware/host-validation.js"),
      import("./middleware/basic-auth.js"),
      import("./middleware/csrf-protection.js"),
      import("./host-router/index.js"),
      import("./core-startup.js"),
      import("./routes/health.routes.js"),
      import("./lib/shutdown-steps.js"),
      import("./platform-web/engine-own-api.js"),
    ]);
    const dataDir = resolve(getDataDir());
    if (deviceFilesRoot() !== dataDir) {
      throw new Error(
        `The phone's files were opened at ${deviceFilesRoot()}, but the core's data folder is ${dataDir}: open them ` +
          "at the folder DATA_DIR names in the host's settings, /packages/server/data when it names none",
      );
    }

    await core.logCoreStorage();
    const app = new router.HostRouter({
      bodyLimit: core.MAX_UPLOAD_BYTES,
      multipartLimits: { fileSize: core.MAX_UPLOAD_BYTES },
      logger,
    });
    // The host router has Fastify's instance shape for what the start-up uses.
    const host = app as unknown as Parameters<typeof core.openCore>[0];
    await startup.phase("app.build", async () => {
      const start = core.beginCoreStart();
      // The checks and their order are app.ts's.
      host.addHook("onRequest", phoneSecurityHeadersHook);
      host.addHook("onRequest", hostValidationHook);
      await core.openCore(host, start);
      host.addHook("onRequest", ipAllowlistHook);
      host.addHook("onRequest", basicAuthHook);
      host.addHook("onRequest", csrfProtectionHook);
      await core.registerCoreRoutes(host);
      await core.startCoreServices(host, start);
      registerHealthRoute(host);
      await app.ready();
    });
    core.logCoreReady();
    let stopBackgroundWork = core.startCoreBackgroundWork(host);

    // What a request of the page's own could say about where it came from; the core is told it came from this device.
    const callerHeaders = new Set<string>([
      "host",
      ":authority",
      "origin",
      "referer",
      "sec-fetch-site",
      ...PROXY_FORWARDING_HEADERS,
    ]);
    // The answers still open, from the request to the end of the body the page reads (a streamed reply's ends once the
    // core has saved it). close() waits for them as a computer's close waits for open connections, and as long
    // (SHUTDOWN_CONNECTION_DEADLINE_MS), then ends those still open as a computer severs its connections
    // (platform/shutdown-deadline.ts): through each one's signal, which the route takes as its client leaving.
    const open = new Map<Promise<void>, (reason: Error) => void>();
    // The router's answer, and its body as the page reads it.
    const answered = async (
      incoming: Incoming,
    ): Promise<{ response: Response; body: ReadableStream<Uint8Array> | null }> => {
      const leave = new AbortController();
      const page = incoming.signal;
      const pageLeft = () => leave.abort(page?.reason);
      if (page?.aborted) pageLeft();
      else page?.addEventListener("abort", pageLeft, { once: true });
      let finish!: () => void;
      const done = new Promise<void>((resolve) => (finish = resolve));
      open.set(done, (reason) => {
        leave.abort(reason);
        // Ended now: a page that has stopped reading would never let the body below see the end.
        finish();
      });
      void done.then(() => {
        open.delete(done);
        page?.removeEventListener("abort", pageLeft);
      });
      let response: Response;
      try {
        response = await app.dispatch({ ...incoming, signal: leave.signal });
      } catch (error) {
        finish();
        throw error;
      }
      if (!response.body) {
        finish();
        return { response, body: null };
      }
      const reader = response.body.getReader();
      const body = new ReadableStream<Uint8Array>({
        async pull(controller) {
          try {
            const { done: ended, value } = await reader.read();
            if (ended) {
              controller.close();
              finish();
            } else controller.enqueue(value);
          } catch (error) {
            controller.error(error);
            finish();
          }
        },
        async cancel(reason) {
          finish();
          await reader.cancel(reason);
        },
      });
      return { response, body };
    };
    const { host: thisDevice } = new URL(THIS_DEVICE);
    const loopback = { remoteAddress: "127.0.0.1", localAddress: "127.0.0.1" };
    const answersEnded = async () => {
      let timer: ReturnType<typeof setTimeout> | undefined;
      const ended = await Promise.race([
        Promise.allSettled([...open.keys()]).then(() => true),
        new Promise<false>((resolve) => (timer = setTimeout(() => resolve(false), SHUTDOWN_CONNECTION_DEADLINE_MS))),
      ]);
      clearTimeout(timer);
      if (ended) return;
      logger.warn(
        "[shutdown] %d answer(s) still open after %d ms; ending them so the core can close",
        open.size,
        SHUTDOWN_CONNECTION_DEADLINE_MS,
      );
      const reason = new Error("The core closed before this answer ended");
      for (const end of open.values()) end(reason);
    };

    let closing: Promise<void> | undefined;
    // Set once the store starts to close: a failure after that cannot be tried again.
    let stopped = false;
    const closingError = () => new Error("The core is closing or has closed");
    const refuseWhileClosing = () => {
      if (closing) throw closingError();
    };
    // Aborted as close() begins: it ends the wait for a request's body, which would be refused once it came.
    let closeBegan = new AbortController();
    const running: Core = {
      async handle(request) {
        // Before the body is read, which can wait on the page, and again as the answer is counted, so close() either
        // waits for it or it is refused.
        refuseWhileClosing();
        const incoming = await router.incomingFrom(request, AbortSignal.any([request.signal, closeBegan.signal]));
        refuseWhileClosing();
        // The path as the page wrote it, "//" at its start included, always at this device's address.
        const url = new URL(THIS_DEVICE);
        url.pathname = incoming.url.pathname;
        url.search = incoming.url.search;
        const headers: Incoming["headers"] = { host: thisDevice };
        for (const [name, value] of Object.entries(incoming.headers)) {
          if (!callerHeaders.has(name)) headers[name] = value;
        }
        const { response, body } = await answered({ ...incoming, url, headers, ...loopback });
        return new Response(body, {
          status: response.status,
          statusText: response.statusText,
          headers: response.headers,
        });
      },
      async handleRelayed(request) {
        refuseWhileClosing();
        const headers = router.headersFromPairs(request.headers);
        headers.host ??= thisDevice;
        if (request.body && headers["content-length"] === undefined) headers["transfer-encoding"] ??= "chunked";
        // The path as the interface wrote it, "//" at its start included, always at this device's address.
        const url = new URL(THIS_DEVICE);
        const query = request.path.indexOf("?");
        url.pathname = query < 0 ? request.path : request.path.slice(0, query);
        url.search = query < 0 ? "" : request.path.slice(query);
        const method = request.method.toUpperCase();
        const { response, body } = await answered({
          method,
          url,
          headers,
          body: request.body,
          signal: request.signal,
          ...loopback,
        });
        return {
          status: response.status,
          statusText: response.statusText,
          headers: router.headerPairsOf(response),
          body,
        };
      },
      // The file queue is drained and what the storage refused reported even when the store's save is refused.
      flush: () => allOf("The storage refused the store's save and a file change", [flushDB, flushDeviceFiles]),
      close() {
        closing ??= (async () => {
          closeBegan.abort(closingError());
          stopBackgroundWork();
          await answersEnded();
          // Saved before the store closes, which only logs a failed save: one the storage refuses rejects close()
          // with the core still open, and the next close() tries again.
          await flushDB();
          stopped = true;
          provideEngineApi(undefined);
          // The file queue is drained and what the storage refused reported even when a stop step fails.
          await allOf("The core could not close cleanly, and the storage refused a file change", [
            async () => {
              await app.close();
              // What the stop steps saved goes in the store's last save, which closeDB() only logs when the storage
              // refuses it, as a computer logs it and exits; the store is then left open.
              if (getFileStoreStats()) {
                throw new Error("The storage refused the store's last save as it closed; the log has its error");
              }
            },
            flushDeviceFiles,
          ]);
        })().catch((error: unknown) => {
          if (!stopped) {
            // The core stays open, and its background work runs again.
            stopBackgroundWork = core.startCoreBackgroundWork(host);
            closeBegan = new AbortController();
            closing = undefined;
          }
          throw error;
        });
        return closing;
      },
    };
    // From here on a package's own requests to the Engine's address are answered, as on a computer that now listens.
    provideEngineApi(running.handleRelayed);
    return running;
  } catch (err) {
    const stage = startup.stageOf(err);
    logger.error(
      { err, event: "startup.failed", stage },
      "[startup] Unhandled error during server bootstrap (in %s)",
      stage ?? "unknown step",
    );
    throw err;
  }
}
