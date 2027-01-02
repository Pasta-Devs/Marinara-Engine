// The server of a package made for the phone tests (#11270). A computer loads this file as it is, and
// scripts/build-package-phone-server.mjs makes the phone's from it (../phone-package.ts installs both). Between them its
// routes use what a real package's server uses: Node's built-ins, a file beside the server, zod and nanoid, values kept
// across awaits, the Engine's chat lock, the package's own files, a table of its own and the Engine's own API.
import { AsyncLocalStorage, AsyncResource } from "node:async_hooks";
import { createHash, randomUUID } from "node:crypto";
import { readdir, readFile } from "node:fs/promises";
import { homedir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { deflateSync, inflateSync } from "node:zlib";
import { nanoid } from "nanoid";
import { z } from "zod";

const here = dirname(fileURLToPath(import.meta.url));
const caller = new AsyncLocalStorage();
const askedSchema = z.object({ chatId: z.string().min(1), label: z.string(), url: z.string().optional() });
// What fileTable() makes (packages/server/src/db/file-schema.ts), which a real package bundles its own copy of.
const columns = {
  id: { kind: "file-column", key: "id", name: "id", primary: true },
  body: { kind: "file-column", key: "body", name: "body", primary: false },
};
const notes = {
  ...columns,
  [Symbol.for("marinara:file-table")]: { name: "phone_package_notes", columns, uniqueConstraints: [] },
};
const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function* threeTimes() {
  for (let time = 0; time < 3; time += 1) {
    await pause(1);
    yield time;
  }
}

export async function activate({ api, app, package: installed }) {
  /** What the handlers did, in order, over every request. */
  const events = [];
  const { persistence } = api.runtime;
  const madeAtActivation = new AsyncResource("PHONE_PACKAGE");
  // The case that runs this on a computer has no database.
  await app.db?._fileStore.registerTables([notes]);

  /** Holds the chat's lock across a timer, a request, a file's read and a loop, then writes to the chat it holds. */
  const holdLock = (chatId, url) => async () => {
    const read = [caller.getStore()];
    const step = async (what) => {
      await what;
      read.push(caller.getStore());
    };
    events.push(`${caller.getStore()} has the lock of ${chatId}`);
    await step(pause(30));
    if (url) await step(fetch(url).then((response) => response.json()));
    await step(readFile(join(here, "note.txt"), "utf8"));
    for await (const time of threeTimes()) await step(time);
    await Promise.all([step(pause(2)), step(Promise.resolve())]);
    // Without the lock this waits for the lock's own operation, which waits for it.
    await persistence.patchChatMetadata(chatId, (metadata) => ({
      phonePackage: [...(metadata.phonePackage ?? []), caller.getStore()],
    }));
    read.push(caller.getStore());
    read.push(caller.exit(() => caller.getStore() ?? "nobody"));
    events.push(`${caller.getStore()} gives back the lock of ${chatId}`);
    return read;
  };

  await api.registerRoutes(
    [
      {
        method: "GET",
        path: "/facts",
        handler: async () => ({
          version: installed.version,
          address: import.meta.url,
          beside: (await readdir(here)).sort(),
          note: await readFile(join(here, "note.txt"), "utf8"),
          uuid: randomUUID(),
          nanoid: nanoid(),
          sha256: createHash("sha256").update("phone").digest("hex"),
          parsed: askedSchema.parse({ chatId: "a", label: "b", dropped: true }),
          refused: askedSchema.safeParse({ chatId: "" }).error.issues.map((issue) => issue.path.join(".")),
          outside: caller.getStore() ?? "nobody",
          stack: new Error("here").stack,
        }),
      },
      {
        method: "POST",
        path: "/lock",
        handler: async (request) => {
          const { chatId, label, url } = askedSchema.parse(await request.json());
          return { read: await caller.run(label, () => persistence.withChatLock(chatId, holdLock(chatId, url))) };
        },
      },
      { method: "GET", path: "/events", handler: () => events },
      {
        method: "POST",
        path: "/journal",
        handler: async (request) => {
          await api.files.append("journal.txt", `${(await request.json()).line}\n`, { private: true });
          return (await api.files.readText("journal.txt")).split("\n").slice(0, -1);
        },
      },
      {
        method: "POST",
        path: "/notes",
        handler: async (request) => {
          await app.db.insert(notes).values(await request.json());
          return app.db.select().from(notes);
        },
      },
      {
        // Asks an address with fetch, or the Engine through the app it was activated with, as real packages do.
        method: "POST",
        path: "/ask",
        handler: async (request) => {
          const { url, init, inject } = await request.json();
          return caller.run("the asker", async () => {
            try {
              const answer = inject ? await app.inject(inject) : await fetch(url, init);
              const body = inject ? answer.json() : await answer.json();
              return { status: inject ? answer.statusCode : answer.status, body, after: caller.getStore() };
            } catch (error) {
              return { error: `${error.message}: ${error.cause?.message}` };
            }
          });
        },
      },
      {
        // Two jobs one caller queues and another runs later, and one made at activation.
        method: "GET",
        path: "/queue",
        handler: async () => {
          const stored = () => caller.getStore() ?? "nobody";
          const queued = await caller.run("the one who queued it", async () => {
            await pause(1);
            return { bound: AsyncResource.bind(stored), job: new AsyncResource("PHONE_PACKAGE") };
          });
          const later = async () => (await pause(1), stored());
          return caller.run("the one who runs it", async () => {
            await pause(5);
            return {
              bound: queued.bound(),
              job: await queued.job.runInAsyncScope(later),
              atActivation: await madeAtActivation.runInAsyncScope(later),
              after: stored(),
            };
          });
        },
      },
      {
        method: "POST",
        path: "/node",
        handler: async (request) => {
          const { deflated, text } = await request.json();
          const secret = join(homedir(), ".marinara-engine", "android-secret");
          return {
            inflated: inflateSync(Buffer.from(deflated, "base64")).toString("utf8"),
            deflated: deflateSync(text).toString("base64"),
            home: homedir(),
            secret: await readFile(secret, "utf8").catch((error) => error.code),
          };
        },
      },
      {
        method: "POST",
        path: "/upload",
        handler: async (request) => {
          if (!request.headers.get("content-type").startsWith("multipart/")) {
            return { bytes: (await request.arrayBuffer()).byteLength };
          }
          const file = (await request.formData()).get("file");
          return { name: file.name, bytes: (await file.arrayBuffer()).byteLength };
        },
      },
    ],
    { prefix: `/api/${installed.id}` },
  );
}
