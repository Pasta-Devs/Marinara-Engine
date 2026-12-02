// Weighted Shuffle (#9675): with the `weightedShuffle` feature switch on, each Shuffle pool model is picked by its
// weight (1, 4 and 2 give 1/7, 4/7 and 2/7); off, every model has the same chance, as before. A weight that is
// missing, blank, zero or not a number counts as 1, one outside 0.001–1000 is moved inside, the API refuses values
// outside that range, and a Connection saved before weights existed loads with weight 1 (no migration).
import assert from "node:assert/strict";
import { mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  SHUFFLE_WEIGHT_MAX,
  SHUFFLE_WEIGHT_MIN,
  pickShuffleEntry,
  shuffleWeightOf,
} from "../../../packages/shared/src/index.js";
import { runNamedCases } from "../fixtures/named-cases.js";

const directory = mkdtempSync(join(tmpdir(), "marinara-shuffle-weights-"));
const previousDirectory = process.env.FILE_STORAGE_DIR;
process.env.FILE_STORAGE_DIR = directory;
process.env.LOG_LEVEL = "silent";

const { resetFeatureSettingsForTests } =
  await import("../../../packages/server/src/services/features/feature-settings.js");
const realRandom = Math.random;

const pool = [
  { id: "a", randomWeight: 1 },
  { id: "b", randomWeight: 4 },
  { id: "c", randomWeight: 2 },
];
/** How often each id is picked over an even sweep of the random number. */
const sweep = (weighted: boolean, entries: readonly { id: string; randomWeight?: unknown }[] = pool) => {
  const counts: Record<string, number> = {};
  const steps = 7000;
  for (let step = 0; step < steps; step += 1) {
    const id = pickShuffleEntry(entries, weighted, () => step / steps)!.id;
    counts[id] = (counts[id] ?? 0) + 1;
  }
  return counts;
};
/** Two pool models whose weights make a weighted pick and an even pick disagree at random() = 0.5. */
const lopsided = [
  { id: "heavy", randomWeight: 1000 },
  { id: "light", randomWeight: 1 },
];

try {
  await runNamedCases([
    {
      name: "weights: positive numbers count, invalid ones are 1, out-of-range ones move inside",
      run: () => {
        for (const [value, expected] of [
          [undefined, 1],
          [null, 1],
          ["", 1],
          ["  ", 1],
          ["abc", 1],
          [0, 1],
          [-2, 1],
          [Number.NaN, 1],
          [Number.POSITIVE_INFINITY, 1],
          [4, 4],
          ["4", 4],
          [0.5, 0.5],
          [0.0005, SHUFFLE_WEIGHT_MIN],
          [SHUFFLE_WEIGHT_MAX + 1, SHUFFLE_WEIGHT_MAX],
        ] as const) {
          assert.equal(shuffleWeightOf(value), expected, `weight of ${String(value)}`);
        }
      },
    },
    {
      name: "pick: weights 1, 4 and 2 give 1/7, 4/7 and 2/7",
      run: () => assert.deepEqual(sweep(true), { a: 1000, b: 4000, c: 2000 }),
    },
    {
      name: "pick: with the switch off the weights are ignored and the pool is even",
      run: () => assert.deepEqual(sweep(false), { a: 2334, b: 2333, c: 2333 }),
    },
    {
      name: "pick: a missing or zero weight counts as 1",
      run: () =>
        assert.deepEqual(sweep(true, [{ id: "a" }, { id: "b", randomWeight: 0 }, { id: "c", randomWeight: "2" }]), {
          a: 1750,
          b: 1750,
          c: 3500,
        }),
    },
    {
      name: "pick: the top of the range is the last model, and an empty pool picks nothing",
      run: () => {
        assert.equal(pickShuffleEntry(pool, true, () => 0.999_999_999)!.id, "c");
        assert.equal(pickShuffleEntry([], true), undefined);
        assert.equal(pickShuffleEntry([], false), undefined);
      },
    },
    {
      name: "the server pick follows the switch, which is off by default",
      run: async () => {
        const { pickFromRandomPool } = await import("../../../packages/server/src/services/connections/random-pool.js");
        Math.random = () => 0.5;
        try {
          resetFeatureSettingsForTests();
          assert.equal(pickFromRandomPool(lopsided)?.id, "light", "off by default: an even pick");
          resetFeatureSettingsForTests({ weightedShuffle: true });
          assert.equal(pickFromRandomPool(lopsided)?.id, "heavy", "on: the weight decides");
        } finally {
          Math.random = realRandom;
          resetFeatureSettingsForTests();
        }
      },
    },
    {
      name: "a real call site (a Game Mode chat on Shuffle) picks through the weighted helper",
      run: async () => {
        const { resolveGameConnection } =
          await import("../../../packages/server/src/services/game/connection.service.js");
        const connections = {
          listRandomPool: async () => lopsided,
          getWithKey: async (id: string) => ({
            id,
            provider: "openai",
            baseUrl: "http://127.0.0.1:9/v1",
            apiKey: "test",
            model: "test",
          }),
        };
        Math.random = () => 0.5;
        try {
          resetFeatureSettingsForTests({ weightedShuffle: true });
          assert.equal((await resolveGameConnection(connections as never, "random", null)).conn?.id, "heavy");
          resetFeatureSettingsForTests();
          assert.equal((await resolveGameConnection(connections as never, "random", null)).conn?.id, "light");
        } finally {
          Math.random = realRandom;
          resetFeatureSettingsForTests();
        }
      },
    },
    {
      name: "API and storage: default 1, saved weights reach the pool, bad weights are refused, older rows load with 1",
      run: async () => {
        const { createFileNativeDB } = await import("../../../packages/server/src/db/file-backed-store.js");
        const { createConnectionsStorage } =
          await import("../../../packages/server/src/services/storage/connections.storage.js");
        const { connectionsRoutes } = await import("../../../packages/server/src/routes/connections.routes.js");
        const { errorHandler } = await import("../../../packages/server/src/middleware/error-handler.js");
        const { default: Fastify } = await import("../../../packages/server/node_modules/fastify/fastify.js");
        let db: Awaited<ReturnType<typeof createFileNativeDB>> | undefined = await createFileNativeDB();
        const app = Fastify();
        try {
          // The app's handler turns a refused body (a zod error) into a 400.
          app.setErrorHandler(errorHandler);
          app.decorate("db", db);
          await app.register(connectionsRoutes, { prefix: "/api/connections" });
          await app.ready();

          const created = await app.inject({
            method: "POST",
            url: "/api/connections",
            payload: { name: "Pool model", provider: "openai", apiKey: "key", model: "gpt-test", useForRandom: true },
          });
          assert.equal(created.statusCode, 200, created.body);
          const id = (created.json() as { id: string }).id;
          const storage = createConnectionsStorage(db);
          const poolWeight = async () => (await storage.listRandomPool()).find((row) => row.id === id)?.randomWeight;
          assert.equal(await poolWeight(), 1, "a new model gets 1");

          for (const randomWeight of [0, -1, 0.0005, SHUFFLE_WEIGHT_MAX + 1, "4"]) {
            const refused = await app.inject({
              method: "PATCH",
              url: `/api/connections/${id}`,
              payload: { randomWeight },
            });
            assert.equal(refused.statusCode, 400, `weight ${String(randomWeight)} is refused`);
          }
          const saved = await app.inject({
            method: "PATCH",
            url: `/api/connections/${id}`,
            payload: { randomWeight: 2.5 },
          });
          assert.equal(saved.statusCode, 200, saved.body);
          const renamed = await app.inject({
            method: "PATCH",
            url: `/api/connections/${id}`,
            payload: { name: "Renamed" },
          });
          assert.equal(renamed.statusCode, 200, renamed.body);
          assert.equal(await poolWeight(), 2.5, "the weight reaches the pool and survives an edit that omits it");
          const copy = await storage.duplicate(id);
          assert.equal(copy?.randomWeight, 2.5, "a duplicate keeps the weight");
          assert.equal(copy?.useForRandom, "false", "a duplicate starts outside the pool");

          // A Connection saved before weights existed: strip the field from the files on disk and load again.
          await app.close();
          await db._fileStore.close();
          db = undefined;
          let stripped = 0;
          const strip = (value: unknown): unknown => {
            if (Array.isArray(value)) return value.map(strip);
            if (!value || typeof value !== "object") return value;
            const row = { ...(value as Record<string, unknown>) };
            if (row.id === id && ("random_weight" in row || "randomWeight" in row)) {
              delete row.random_weight;
              delete row.randomWeight;
              stripped += 1;
            }
            for (const key of Object.keys(row)) row[key] = strip(row[key]);
            return row;
          };
          const walk = (folder: string) => {
            for (const name of readdirSync(folder)) {
              const path = join(folder, name);
              if (statSync(path).isDirectory()) walk(path);
              else if (name.endsWith(".json")) {
                const text = readFileSync(path, "utf8");
                if (text.includes(id)) writeFileSync(path, JSON.stringify(strip(JSON.parse(text))), "utf8");
              }
            }
          };
          walk(directory);
          assert.ok(stripped > 0, "the saved row had a weight to remove");
          db = await createFileNativeDB();
          assert.equal((await createConnectionsStorage(db).getById(id))?.randomWeight, 1, "an older row loads with 1");
        } finally {
          await app.close();
          await db?._fileStore.close();
        }
      },
    },
  ]);
  console.log("shuffle-weights regression passed");
} finally {
  Math.random = realRandom;
  if (previousDirectory === undefined) delete process.env.FILE_STORAGE_DIR;
  else process.env.FILE_STORAGE_DIR = previousDirectory;
  rmSync(directory, { recursive: true, force: true });
}
