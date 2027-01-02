// Two real users of the server's async context (#11270), run by scripts/regressions/server/web-core-async-context.regression.ts
// on Node and, bundled through the phone build's switch, on the stand-in:
// - db/file-table-store.ts: a transaction open across awaits and timers while another call path writes and a third
//   reads committed rows, then rolled back. The store is the real one in memory, without its disk half
//   (platform/file-table-disk.ts), which adds loads and saves and nothing the transaction keeps;
// - services/llm/base-provider.ts: withLlmInactivityTimeout's request timeout, its timer (unref, refresh) and the
//   provider activity that markLlmRequestActivity reports, for two requests at once.
// Each returns what it saw, or "timed out" when it hangs, which a transaction that lost its context does.
import { FileTableStore, type FileNativeDB } from "../../../packages/server/src/db/file-table-store.js";
import { eq } from "../../../packages/server/src/db/file-query.js";
import { customTools } from "../../../packages/server/src/db/schema/custom-tools.js";
import {
  markLlmRequestActivity,
  withLlmInactivityTimeout,
} from "../../../packages/server/src/services/llm/base-provider.js";

const pause = (ms = 0) => new Promise<void>((resolve) => setTimeout(resolve, ms));

async function within<T>(ms: number, work: Promise<T>): Promise<T | "timed out"> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      work,
      new Promise<"timed out">((resolve) => (timer = setTimeout(resolve, ms, "timed out"))),
    ]);
  } finally {
    clearTimeout(timer);
  }
}

class MemoryTableStore extends FileTableStore {
  protected async saveFileSnapshots() {}
  protected loadShardFileSync() {
    return [];
  }
  protected unitShardBytes() {
    return 0;
  }
  protected *loadRegisteredTableRows() {
    return [];
  }
}

/** The database createFileNativeDB opens, over the in-memory store. */
function openMemoryDB(): FileNativeDB {
  const store = new MemoryTableStore();
  const db = {
    select: store.select.bind(store),
    count: store.count.bind(store),
    insert: (table) => store.insert(table),
    update: (table) => store.update(table),
    delete: (table) => store.delete(table),
    transaction: (fn) => store.transaction(fn, db),
    readCommitted: (fn) => store.readCommitted(fn),
  } as FileNativeDB;
  return db;
}

const tool = (id: string) => ({ id, name: id, createdAt: "2026-12-21", updatedAt: "2026-12-21" });
const names = (rows: { id: string; name: string }[]) => rows.map((row) => `${row.id}:${row.name}`).sort();

export async function transactionWithAnotherWriter() {
  const db = openMemoryDB();
  await db.insert(customTools).values(tool("seed"));
  let opened!: () => void;
  const isOpen = new Promise<void>((resolve) => (opened = resolve));
  let queued!: () => void;
  const writerQueued = new Promise<void>((resolve) => (queued = resolve));
  let insideTransaction: string[] = [];

  const transaction = db
    .transaction(async (tx) => {
      await tx.insert(customTools).values(tool("from the transaction"));
      await pause(2);
      opened();
      await writerQueued;
      await new Promise((resolve) => setImmediate(resolve));
      await tx.update(customTools).set({ name: "renamed by the transaction" }).where(eq(customTools.id, "seed"));
      await pause(1);
      await tx.insert(customTools).values(tool("also from the transaction"));
      insideTransaction = names(await tx.select().from(customTools));
      throw new Error("rolled back");
    })
    .then(
      () => "committed",
      (error: Error) => error.message,
    );
  // Another call path: it writes while the transaction is open, so its write waits for the transaction and survives it.
  const writer = (async () => {
    await isOpen;
    const written = Promise.resolve(db.insert(customTools).values(tool("from another path"))).then(() => "written");
    queued();
    return written;
  })();
  // A third reads committed rows while the transaction is open: the transaction's rows are not committed.
  const reader = (async () => {
    await isOpen;
    return db.readCommitted(async () => {
      await pause(1);
      return names(await db.select().from(customTools));
    });
  })();
  const [transactionEnd, writerEnd, committedRead] = await Promise.all([
    within(2_000, transaction),
    within(2_000, writer),
    within(2_000, reader),
  ]);
  return {
    transactionEnd,
    writerEnd,
    committedRead,
    insideTransaction,
    after: names(await within(2_000, Promise.resolve(db.select().from(customTools)))),
  };
}

/**
 * Two requests at once: one that reports activity every 20 ms for 160 ms with a 100 ms timeout, which its activity
 * keeps alive, and one that stays silent with a 40 ms timeout, which times out first. A request that heard none of
 * its own activity would time out, and a silent one that heard the other's would time out last.
 */
export async function twoRequestTimeouts() {
  const ended: string[] = [];
  const outcome = (name: string, request: Promise<unknown>) =>
    within(
      2_000,
      request.then(
        (value) => value,
        (error: Error) => `${error.name}: ${error.message}`,
      ),
    ).finally(() => ended.push(name));
  const talking = withLlmInactivityTimeout(100, async (signal) => {
    for (let step = 0; step < 8; step += 1) {
      await pause(20);
      signal.throwIfAborted();
      markLlmRequestActivity();
    }
    return "answered";
  });
  const silent = withLlmInactivityTimeout(
    40,
    (signal) => new Promise((_resolve, reject) => signal.addEventListener("abort", () => reject(signal.reason))),
  );
  const [talked, stayedSilent] = await Promise.all([outcome("talking", talking), outcome("silent", silent)]);
  return { talked, stayedSilent, ended };
}
