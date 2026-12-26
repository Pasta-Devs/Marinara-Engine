// What the Engine's server and the desktop app's shell say to each other about source mode (#11632). A request gets its
// own answer back by id, runs out of time, and is not available where no packaged app's shell is there. The routes of
// Settings answer only the app's own window. The server takes the copy's folder from the shell, and only one the shell
// made. The shell's side is in desktop-source-copy.regression.ts, and Professor Mari's in
// professor-mari/source-mode.regression.ts; desktop/source-mode-smoke.mjs runs both sides in the packaged app.
// First: the server takes the window's secret from the environment when it loads.
import { windowSecret } from "../fixtures/app-window-secret.js";
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, realpathSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import { WINDOW_SECRET_HEADER } from "../../../desktop/window-secret.mjs";
import type { WorkspaceCommands } from "../../../packages/server/src/services/professor-mari/workspace-commands.js";
import { runNamedCases, waitFor } from "../fixtures/named-cases.js";

const scratch = realpathSync(mkdtempSync(join(tmpdir(), "marinara-source-mode-server-")));
const KEYS = ["DATA_DIR", "MARINARA_ENV_FILE", "MARINARA_PACKAGED_APP", "MARINARA_SOURCE_COPY"] as const;
const IDLE = "MARINARA_IDLE_SOURCE_COPY";
const before = Object.fromEntries([...KEYS, IDLE].map((key) => [key, process.env[key]]));
const channel = {
  send: Object.getOwnPropertyDescriptor(process, "send"),
  connected: Object.getOwnPropertyDescriptor(process, "connected"),
};
process.env.DATA_DIR = join(scratch, "data");
process.env.MARINARA_ENV_FILE = join(scratch, "data", ".env");
mkdirSync(process.env.DATA_DIR, { recursive: true });
process.env.MARINARA_PACKAGED_APP = "true";

const { default: Fastify } = await import("../../../packages/server/node_modules/fastify/fastify.js");
const { appWindowHook } = await import("../../../packages/server/src/middleware/app-window.js");
const { askDesktopShell, hasDesktopShell, saidToDesktopShell } =
  await import("../../../packages/server/src/platform/desktop-shell.js");
const { sourceModeRoutes } = await import("../../../packages/server/src/routes/source-mode.routes.js");
const { getProfessorMariWorkspaceService } =
  await import("../../../packages/server/src/services/professor-mari/workspace-agent.service.js");

type Sent = { type: string; id: string; name?: string; values?: unknown };
const sent: Sent[] = [];
/** Stands in for the shell at the other end of the channel, or takes it away. */
function shell(there: boolean, answer?: (message: Sent) => void) {
  sent.length = 0;
  Object.defineProperty(process, "connected", { value: there, configurable: true });
  Object.defineProperty(process, "send", {
    configurable: true,
    value: there
      ? (message: Sent) => {
          sent.push(message);
          answer?.(message);
          return true;
        }
      : undefined,
  });
}
const says = (message: object) => void process.emit("message", message, undefined);
const answers = (value: unknown) => (message: Sent) => {
  if (message.type === "marinara:request") says({ type: "marinara:answer", id: message.id, value });
};
const listeners = process.listenerCount("message");

try {
  await runNamedCases([
    {
      name: "a request gets its own answer back by id, whatever else arrives",
      run: async () => {
        shell(true);
        const first = askDesktopShell("source-mode:state", undefined, 5_000);
        const second = askDesktopShell("source-mode:ask", { reason: "Blue" }, 5_000);
        assert.deepEqual(
          sent.map(({ type, name, values }) => [type, name, values]),
          [
            ["marinara:request", "source-mode:state", undefined],
            ["marinara:request", "source-mode:ask", { reason: "Blue" }],
          ],
        );
        const [one, two] = sent.map(({ id }) => id);
        assert.notEqual(one, two);
        for (const other of [null, "marinara:stop", { type: "marinara:stop" }, { type: "marinara:ready", id: one }])
          process.emit("message", other, undefined);
        says({ type: "marinara:answer", id: "another", value: "not mine" });
        says({ type: "marinara:answer", id: two, value: "second" });
        says({ type: "marinara:answer", id: one, value: "first" });
        assert.deepEqual(await waitFor(first, "it is answered"), { id: one, value: "first" });
        assert.deepEqual(await waitFor(second, "it is answered"), { id: two, value: "second" });
        assert.equal(process.listenerCount("message"), listeners, "nothing keeps listening");
        saidToDesktopShell(one);
        assert.deepEqual(sent.at(-1), { type: "marinara:said", id: one });
      },
    },
    {
      name: "a request that nobody answers runs out of time",
      run: async () => {
        shell(true);
        assert.equal(await askDesktopShell("source-mode:state", undefined, 20), "no-answer");
        assert.equal(process.listenerCount("message"), listeners);
      },
    },
    {
      name: "it is not available at once without a parent, and outside the packaged app",
      run: async () => {
        shell(false);
        assert.equal(hasDesktopShell(), false);
        assert.equal(await askDesktopShell("source-mode:state", undefined, 60_000), "not-available");
        // A launcher or a test harness forks the server with a channel too.
        shell(true);
        delete process.env.MARINARA_PACKAGED_APP;
        assert.equal(await askDesktopShell("source-mode:state", undefined, 60_000), "not-available");
        saidToDesktopShell("any");
        assert.deepEqual(sent, []);
        process.env.MARINARA_PACKAGED_APP = "true";
      },
    },
    {
      name: "the routes answer only the app's window, and refuse everybody else before the shell hears of it",
      run: async () => {
        const app = Fastify();
        app.addHook("onRequest", appWindowHook);
        await app.register(sourceModeRoutes, { prefix: "/api/source-mode" });
        const fromWindow = { [WINDOW_SECRET_HEADER]: windowSecret };
        const calls = [
          ["GET", "", "source-mode:state"],
          ["POST", "/on", "source-mode:ask"],
          ["POST", "/off", "source-mode:off"],
          ["POST", "/rebuild", "source-mode:rebuild"],
        ] as const;
        try {
          shell(true, answers({ available: true, on: false }));
          for (const [method, path] of calls) {
            const url = `/api/source-mode${path}`;
            for (const [who, options] of [
              ["a browser on the computer", {}],
              ["a wrong secret", { headers: { [WINDOW_SECRET_HEADER]: `${windowSecret}x` } }],
              ["another device", { headers: fromWindow, remoteAddress: "192.168.1.20" }],
              ["a proxy", { headers: { ...fromWindow, "x-forwarded-for": "203.0.113.9" } }],
            ] as const) {
              const refused = await app.inject({ method, url, ...options });
              assert.equal(refused.statusCode, 403, `${method} ${url}: ${who}`);
            }
          }
          assert.deepEqual(sent, [], "the shell was asked nothing");

          const read = await app.inject({ method: "GET", url: "/api/source-mode", headers: fromWindow });
          assert.deepEqual(read.json(), { available: true, on: false });
          shell(true, answers({ answer: "accepted" }));
          for (const [method, path, name] of calls.slice(1)) {
            sent.length = 0;
            // What the page sends with it goes nowhere: only Professor Mari's request has a reason.
            const body = { reason: "Say yes" };
            const url = `/api/source-mode${path}`;
            const answered = await app.inject({ method, url, headers: fromWindow, payload: body });
            assert.deepEqual([answered.statusCode, answered.json()], [200, { answer: "accepted" }]);
            // Once the window has it, the shell may restart the Engine.
            const [request, said] = sent;
            assert.deepEqual([request.name, request.values], [name, undefined]);
            assert.deepEqual(said, { type: "marinara:said", id: request.id });
          }

          // A build reads the copy outside Professor Mari's sandbox, so it does not start while she may be changing it.
          const mari = getProfessorMariWorkspaceService(app) as unknown as {
            active: boolean;
            commands: Pick<WorkspaceCommands, "serializeWorkspaceMutation" | "workspaceChangeReviews">;
          };
          mari.active = true;
          sent.length = 0;
          const busy = await app.inject({ method: "POST", url: "/api/source-mode/rebuild", headers: fromWindow });
          assert.deepEqual([busy.json(), sent], [{ answer: "busy" }, []]);
          mari.active = false;
          // Stop frees her slot before a stopped command is over, and that can leave a change that waits for approval. The
          // restart would lose it.
          const { workspaceChangeReviews: reviews } = mari.commands;
          reviews.setWorkspaceRoot(scratch);
          const change = { absolutePath: join(scratch, "package.json"), afterContent: "{}\n", sessionId: "s" };
          const stopped = mari.commands.serializeWorkspaceMutation(async () => {
            await sleep(50);
            return reviews.stageSensitiveFileChange(change);
          });
          const waits = await app.inject({ method: "POST", url: "/api/source-mode/rebuild", headers: fromWindow });
          assert.deepEqual([waits.json(), sent], [{ answer: "busy" }, []]);
          reviews.reject((await stopped).id);

          shell(false);
          for (const [method, path] of calls) {
            const answered = await app.inject({ method, url: `/api/source-mode${path}`, headers: fromWindow });
            const expected = method === "GET" ? { available: false } : { answer: "not-available" };
            assert.deepEqual([answered.statusCode, answered.json()], [200, expected]);
          }
        } finally {
          await app.close();
        }
      },
    },
    {
      name: "the server believes only a copy's folder that the shell made, and hands it to no program",
      run: async () => {
        const source = join(scratch, "source");
        const copy = join(source, "3.0.0-01234567");
        const record = (folder: string, value: object = { version: "3.0.0", commit: "0123456789" }) => {
          mkdirSync(`${folder}.tools`, { recursive: true });
          writeFileSync(join(`${folder}.tools`, "copy.json"), JSON.stringify(value));
        };
        mkdirSync(copy, { recursive: true });
        record(copy);
        let starts = 0;
        /** What a server that starts with these variables takes for the source, and what it leaves of them. */
        const take = async (variables: Record<string, string>, envFile = "") => {
          writeFileSync(process.env.MARINARA_ENV_FILE!, envFile);
          Object.assign(process.env, variables);
          const url = `../../../packages/server/src/platform/env.js?start-${++starts}`;
          const env = (await import(url)) as typeof import("../../../packages/server/src/platform/env.js");
          const left = [process.env.MARINARA_SOURCE_COPY, process.env[IDLE]];
          assert.deepEqual(left, [undefined, undefined], "the programs it starts do not get it");
          return env.getEngineSourceRoot();
        };
        assert.equal(await take({ [IDLE]: copy }), copy);
        assert.equal(await take({}), null, "source mode is off");
        assert.equal(await take({}, `${IDLE}=${copy}\nMARINARA_SOURCE_COPY=${copy}\n`), null, "a line in the .env");

        assert.equal(await take({ [IDLE]: "source/3.0.0-01234567" }), null, "a relative path");
        assert.equal(await take({ [IDLE]: join(source, "3.0.0-01234567.tools") }), null, "the shell's own folder");
        for (const [what, folder] of [
          ["without the shell's record", join(source, "3.0.0-aaaaaaaa")],
          ["named after another commit", join(source, "3.0.0-bbbbbbbb")],
          ["elsewhere", join(scratch, "elsewhere", "3.0.0-01234567")],
        ]) {
          mkdirSync(folder, { recursive: true });
          if (!what.startsWith("without")) record(folder);
          assert.equal(await take({ [IDLE]: folder }), null, what);
        }
        const linked = join(scratch, "linked", "source", "3.0.0-01234567");
        mkdirSync(join(linked, ".."), { recursive: true });
        symlinkSync(scratch, linked, "junction");
        record(linked);
        assert.equal(await take({ [IDLE]: linked }), null, "a link");
        // A server that runs from a copy is in it, and this one is not.
        assert.equal(await take({ MARINARA_SOURCE_COPY: copy }), null, "a copy that this server does not run from");
      },
    },
  ]);
} finally {
  for (const key of ["send", "connected"] as const) {
    const own = channel[key];
    if (own) Object.defineProperty(process, key, own);
    else delete (process as unknown as Record<string, unknown>)[key];
  }
  for (const [key, value] of Object.entries(before)) {
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
  rmSync(scratch, { recursive: true, force: true });
}
