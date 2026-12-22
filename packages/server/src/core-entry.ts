// The phone app's entry to the core (#11270): the module its page loads from the phone bundle
// (scripts/build-web-core.mjs). The page hands over what a phone has no other way to give the core, then starts it:
//
//   import { openDeviceFiles, provideHostHttp, provideHostSettings, startCore } from "./web-core/core-entry.js";
//   provideHostSettings(settings);                           platform-web/host-settings.ts
//   provideHostHttp({ resolve, request });                   platform-web/host-http.ts
//   await openDeviceFiles(backend, "/packages/server/data"); platform-web/device-files.ts
//   const core = await startCore();
//   const response = await core.handle(new Request("http://localhost/api/health"));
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
// Who the caller is: only the app's own page can call handle(), with no network between them. So the checks that guard
// a computer's port (the login gates, the address allowlist, CSRF, rate limits) are not run, as app.ts leaves them to
// the network host, and every request is this device's own: handle() gives the core a direct request from 127.0.0.1 to
// localhost, whatever the Request's URL, host or forwarding headers say, so the privileged gate and the other "is it
// this computer" checks answer yes as they do for a browser on a computer. The Engine's login screen has no part here.
import type { DeviceFileBackend, DeviceFileEntry, DeviceFileStats } from "./platform-web/device-files.js";
import { deviceFilesRoot, deviceFileStats, flushDeviceFiles, openDeviceFiles } from "./platform-web/device-files.js";
import { provideHostHttp, readHostHttp, type HostHttp } from "./platform-web/host-http.js";
import { provideHostSettings, readHostSettings, type HostSettings } from "./platform-web/host-settings.js";

export { deviceFileStats, flushDeviceFiles, openDeviceFiles, provideHostHttp, provideHostSettings };
export type { DeviceFileBackend, DeviceFileEntry, DeviceFileStats, HostHttp, HostSettings };

/** The started core, as the app's page uses it. */
export interface Core {
  /** The core's answer to one of the page's requests. A streamed answer's body arrives as the core sends it. */
  handle(request: Request): Promise<Response>;
  /** Resolves once every pending save is written to the app's storage. Call it when the phone pauses the app. */
  flush(): Promise<void>;
  /**
   * Stops the background work, waits a few seconds at most for answers still being read (a streamed reply), saves what
   * is pending and closes the store. The core answers nothing after. Rejects, leaving the core open, when the storage
   * refuses the save; call it again to retry.
   */
  close(): Promise<void>;
}

/** The address every request reaches the core at: this device's own. */
const THIS_DEVICE = "http://localhost";

let started = false;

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
      { flushDB },
      { PROXY_FORWARDING_HEADERS },
      router,
      core,
      { registerHealthRoute },
      { SHUTDOWN_CONNECTION_DEADLINE_MS },
    ] = await Promise.all([
      import("./config/runtime-config.js"),
      import("./platform/host-path.js"),
      import("./db/connection.js"),
      import("./middleware/ip-allowlist.js"),
      import("./host-router/index.js"),
      import("./core-startup.js"),
      import("./routes/health.routes.js"),
      import("./lib/shutdown-steps.js"),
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
      await core.openCore(host, start);
      await core.registerCoreRoutes(host);
      await core.startCoreServices(host, start);
      registerHealthRoute(host);
      await app.ready();
    });
    core.logCoreReady();
    const stopBackgroundWork = core.startCoreBackgroundWork(host);

    // What a request could say about where it came from; the core is told it came from this device.
    const callerHeaders = new Set<string>([
      "host",
      ":authority",
      "origin",
      "referer",
      "sec-fetch-site",
      ...PROXY_FORWARDING_HEADERS,
    ]);
    // The answers still being read, as a streamed reply is until the core has saved it. close() waits for them as a
    // computer's close waits for open connections, and as long (SHUTDOWN_CONNECTION_DEADLINE_MS).
    const answering = new Set<Promise<void>>();
    const followed = (response: Response): Response => {
      if (!response.body) return response;
      const reader = response.body.getReader();
      let finish!: () => void;
      const done = new Promise<void>((resolve) => (finish = resolve));
      answering.add(done);
      void done.then(() => answering.delete(done));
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
      return new Response(body, {
        status: response.status,
        statusText: response.statusText,
        headers: response.headers,
      });
    };
    const answersEnded = async () => {
      let timer: ReturnType<typeof setTimeout> | undefined;
      await Promise.race([
        Promise.allSettled([...answering]),
        new Promise((resolve) => (timer = setTimeout(resolve, SHUTDOWN_CONNECTION_DEADLINE_MS))),
      ]);
      clearTimeout(timer);
    };

    let closing: Promise<void> | undefined;
    return {
      async handle(request) {
        const incoming = await router.incomingFrom(request);
        // The path as the page wrote it, "//" at its start included, always at this device's address.
        const url = new URL(THIS_DEVICE);
        url.pathname = incoming.url.pathname;
        url.search = incoming.url.search;
        const headers: Record<string, string | string[]> = { host: url.host };
        for (const [name, value] of Object.entries(incoming.headers)) {
          if (!callerHeaders.has(name)) headers[name] = value;
        }
        return followed(
          await app.dispatch({ ...incoming, url, headers, remoteAddress: "127.0.0.1", localAddress: "127.0.0.1" }),
        );
      },
      async flush() {
        await flushDB();
        await flushDeviceFiles();
      },
      close() {
        closing ??= (async () => {
          stopBackgroundWork();
          await answersEnded();
          // Saved before the store closes, which only logs a failed save: one the storage refuses rejects close()
          // with the core still open, and the next close() tries again.
          await flushDB();
          await app.close();
          await flushDeviceFiles();
        })().catch((error: unknown) => {
          closing = undefined;
          throw error;
        });
        return closing;
      },
    };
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
