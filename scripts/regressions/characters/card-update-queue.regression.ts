// One update queue per card, whatever its library (#10015, one door). The character routes and the persona routes
// write the same stored card, so their read-modify-write saves must wait for each other: a save through one route
// family must not drop a change made through the other. The capability wardrobe used to take both queues nested,
// which would wait on itself once they are one; the image variant lock is keyed by the card alone for the same reason.
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const dataDir = mkdtempSync(join(tmpdir(), "marinara-card-update-queue-"));
const envKeys = ["DATA_DIR", "FILE_STORAGE_DIR", "MARINARA_FILE_STORAGE_DIR", "NODE_ENV", "MARINARA_LITE"] as const;
const previousEnv = envKeys.map((key) => [key, process.env[key]] as const);
let app: { close(): Promise<void>; ready(): Promise<unknown>; inject(options: object): Promise<any> } | null = null;

/** Resolve with the value, or fail after `ms`, so a self-waiting queue fails the run instead of hanging it. */
async function within<T>(promise: Promise<T>, ms: number, what: string): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      promise,
      new Promise<T>((_, reject) => {
        timer = setTimeout(() => reject(new Error(`${what} did not finish within ${ms} ms`)), ms);
      }),
    ]);
  } finally {
    clearTimeout(timer);
  }
}

/** Hold a lock until the returned release is called; resolves once the holder runs. */
function holder(take: (run: () => Promise<void>) => Promise<unknown>) {
  let release!: () => void;
  const gate = new Promise<void>((resolve) => (release = resolve));
  let entered!: () => void;
  const running = new Promise<void>((resolve) => (entered = resolve));
  const done = take(async () => {
    entered();
    await gate;
  });
  return { running, release, done };
}

try {
  process.env.DATA_DIR = dataDir;
  process.env.FILE_STORAGE_DIR = join(dataDir, "file-storage");
  process.env.MARINARA_FILE_STORAGE_DIR = process.env.FILE_STORAGE_DIR;
  process.env.NODE_ENV = "test";
  process.env.MARINARA_LITE = "true";

  const [
    { buildApp },
    { getDB },
    { withCardUpdateQueue, withCharacterUpdateQueue, withPersonaUpdateQueue },
    { withEntityImageVariantLock },
    { createCapabilityWardrobeHost },
  ] = await Promise.all([
    import("../../../packages/server/src/app.js"),
    import("../../../packages/server/src/db/connection.js"),
    import("../../../packages/server/src/services/storage/characters.storage.js"),
    import("../../../packages/server/src/services/image/entity-image-variants.js"),
    import("../../../packages/server/src/services/capability-packages/capability-wardrobe.service.js"),
  ]);
  app = await buildApp();
  await app.ready();
  const db = await getDB();

  // ── A writer on either queue name waits for a writer on the other ──
  {
    const order: string[] = [];
    const held = holder((run) => withPersonaUpdateQueue("card-q", run));
    await held.running;
    const waiting = withCharacterUpdateQueue("card-q", async () => {
      order.push("character write");
    });
    await new Promise((resolve) => setTimeout(resolve, 20));
    assert.deepEqual(order, [], "a character-queue write waits while the persona queue holds the card");
    order.push("persona write released");
    held.release();
    await within(Promise.all([held.done, waiting]), 2_000, "the queued writes");
    assert.deepEqual(order, ["persona write released", "character write"]);
    assert.equal(withCardUpdateQueue, withCharacterUpdateQueue, "the character queue is the card queue");
    assert.equal(withCardUpdateQueue, withPersonaUpdateQueue, "the persona queue is the card queue");
  }

  // ── The image variant lock is the card's, whichever kind asks ──
  {
    const order: string[] = [];
    const held = holder((run) => withEntityImageVariantLock("persona", "card-v", run));
    await held.running;
    const waiting = withEntityImageVariantLock("character", "card-v", async () => {
      order.push("character edit");
    });
    await new Promise((resolve) => setTimeout(resolve, 20));
    assert.deepEqual(order, [], "a character-kind variant edit waits for a persona-kind one on the same card");
    held.release();
    await within(Promise.all([held.done, waiting]), 2_000, "the variant edits");
    assert.deepEqual(order, ["character edit"]);
  }

  // ── Saves of one persona card through both route families, started together, both land ──
  const created = await app.inject({
    method: "POST",
    url: "/api/characters/personas",
    payload: { name: "Twin Door", description: "Before." },
  });
  assert.equal(created.statusCode, 200, created.body);
  const personaId = created.json().id as string;

  for (let round = 0; round < 5; round++) {
    const [flat, card] = await Promise.all([
      app.inject({
        method: "PATCH",
        url: `/api/characters/personas/${personaId}`,
        payload: { appearance: `Tall, round ${round}.` },
      }),
      app.inject({
        method: "PATCH",
        url: `/api/characters/${personaId}`,
        payload: { data: { creator_notes: `Notes, round ${round}.` } },
      }),
    ]);
    assert.equal(flat.statusCode, 200, flat.body);
    assert.equal(card.statusCode, 200, card.body);
    const stored = (await app.inject({ method: "GET", url: `/api/characters/${personaId}` })).json();
    const data = JSON.parse(stored.data);
    assert.equal(data.extensions.appearance, `Tall, round ${round}.`, "the persona-route change landed");
    assert.equal(data.creator_notes, `Notes, round ${round}.`, "the card-route change landed");
    assert.equal(stored.library, "persona", "the card stays a persona");
  }

  // ── The capability wardrobe takes the card queue once, so it can't wait on itself ──
  {
    const seeded = await app.inject({
      method: "PATCH",
      url: `/api/characters/${personaId}`,
      payload: {
        data: { extensions: { wardrobe: { items: [{ id: "coat", name: "Coat", mode: "outfit", prose: "" }] } } },
      },
    });
    assert.equal(seeded.statusCode, 200, seeded.body);
    const wardrobe = createCapabilityWardrobeHost(db, ["character-write"]);
    await within(wardrobe.setTags(personaId, "coat", ["warm"]), 5_000, "wardrobe.setTags");
    const items = await wardrobe.list(personaId);
    assert.deepEqual(items.find((item) => item.id === "coat")?.tags, ["warm"]);
  }

  console.log("card update queue regression passed");
} finally {
  await app?.close();
  for (const [key, value] of previousEnv) {
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
  rmSync(dataDir, { recursive: true, force: true });
}
