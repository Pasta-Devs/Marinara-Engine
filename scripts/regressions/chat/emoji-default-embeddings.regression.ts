// Semantic emoji and sticker picks rank with the chat's Embeddings source when one is set: the message embeds as a
// search, the assets as documents, asset vectors are reused between messages, and a failing source falls back. A
// source that reads pictures ranks them by their pictures once read.
import assert from "node:assert/strict";
import { lstatSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { normalizeCustomEmojiSelection } from "../../../packages/shared/src/index.js";
import type { MemoryRecallEmbeddingSource } from "../../../packages/server/src/services/memory-recall.js";

const directory = mkdtempSync(join(tmpdir(), "marinara-emoji-embeddings-"));
Object.assign(process.env, { DATA_DIR: directory, MARINARA_ENV_FILE: join(directory, ".env"), LOG_LEVEL: "silent" });
const { orderEmojiNames, rankCombinedAssetNames, settleAssetPictures } =
  await import("../../../packages/server/src/routes/generate/conversation-custom-assets.js");

// A toy space: each text points along the axis of the first topic word it mentions.
const topics = ["rain", "cake", "cat"];
const vectorFor = (text: string) => topics.map((topic) => (text.toLowerCase().includes(topic) ? 1 : 0.01));

const calls: { texts: string[]; inputType?: string }[] = [];
const source: MemoryRecallEmbeddingSource = {
  spaceId: "test-space",
  label: "Test embeddings",
  async embed(texts, _signal, inputType) {
    calls.push({ texts, inputType });
    return texts.map(vectorFor);
  },
};

const names = ["happy_cake", "sleepy_cat", "rain_cloud"];
const semantic = normalizeCustomEmojiSelection({ mode: "semantic" });

const ranked = await orderEmojiNames(names, semantic, "It will rain all day", undefined, source);
assert.equal(ranked[0], "rain_cloud");
assert.deepEqual(
  calls.map((call) => call.inputType).sort(),
  ["document", "query"],
  "the message embeds as a search and the assets as documents",
);
assert.deepEqual(calls.find((call) => call.inputType === "query")!.texts, ["It will rain all day"]);

calls.length = 0;
const again = await orderEmojiNames(names, semantic, "Is there cake?", undefined, source);
assert.equal(again[0], "happy_cake");
assert.deepEqual(
  calls.map((call) => call.inputType),
  ["query"],
  "asset vectors from the first message are reused",
);

// The character's own asset still wins a close call against a shared one.
const combined = await rankCombinedAssetNames(["sleepy_cat"], ["rain_cloud"], "the cat is out", undefined, source);
assert.equal(combined![0], "sleepy_cat");

// A source that fails falls back (to the bundled embedder, or random order when it is not installed).
const failing: MemoryRecallEmbeddingSource = { label: "Broken", embed: async () => null };
const fallback = await orderEmojiNames(names, semantic, "rain", undefined, failing);
assert.deepEqual([...fallback].sort(), [...names].sort());

// Stickers whose names and descriptions say nothing are ranked by their pictures once a picture-reading model read them.
const sharp = await (async () => {
  try {
    return createRequire(new URL("../../../packages/server/package.json", import.meta.url))(
      "sharp",
    ) as typeof import("sharp");
  } catch {
    return null;
  }
})();
try {
  if (!sharp) {
    console.log("sharp is not installed here: pictures not checked");
  } else {
    const { embeddingPictureFromFile } = await import("../../../packages/server/src/services/embedding-pictures.js");
    const png = (r: number, g: number, b: number) =>
      sharp({ create: { width: 16, height: 16, channels: 3, background: { r, g, b } } })
        .png()
        .toBuffer();
    const cloud = join(directory, "sticker-a.png");
    const cake = join(directory, "sticker-b.png");
    writeFileSync(cloud, await png(30, 60, 200));
    writeFileSync(cake, await png(230, 180, 200));
    const meaning = new Map([
      [(await embeddingPictureFromFile(cloud))!, vectorFor("rain")],
      [(await embeddingPictureFromFile(cake))!, vectorFor("cake")],
    ]);
    const read: string[] = [];
    const looking: MemoryRecallEmbeddingSource = {
      ...source,
      spaceId: "test-picture-space",
      async embedPictures(documents) {
        read.push(...documents.map((document) => document.text ?? ""));
        return documents.map((document) => meaning.get(document.picture) ?? [0, 0, 0]);
      },
    };
    const pictures = new Map([
      ["sticker_1", cake],
      ["sticker_2", cloud],
    ]);
    const pick = () =>
      orderEmojiNames(["sticker_1", "sticker_2"], semantic, "It will rain all day", undefined, looking, (name) =>
        pictures.get(name),
      );
    await pick();
    await settleAssetPictures();
    assert.equal(read.length, 2, "both pictures are read in the background, with their names");
    assert.deepEqual(await pick(), ["sticker_2", "sticker_1"], "the rain cloud picture wins by what it shows");
    read.length = 0;
    await pick();
    await settleAssetPictures();
    assert.equal(read.length, 0, "a picture is read once");
    assert.deepEqual(
      await orderEmojiNames(["sticker_1", "sticker_2"], semantic, "Is there cake?", undefined, looking, (name) =>
        pictures.get(name),
      ),
      ["sticker_1", "sticker_2"],
    );

    // A sticker the source keeps turning down does not hold the others back once its wait is over, and vectors whose
    // write failed are written with the next call.
    const { EmbeddingPictureStore } = await import("../../../packages/server/src/services/embedding-picture-store.js");
    const storeFile = join(directory, "store.json");
    mkdirSync(storeFile); // a folder where the file goes: the first write fails
    const store = new EmbeddingPictureStore(storeFile, "test", "sticker-pictures");
    const refused = (await embeddingPictureFromFile(cloud))!;
    const picky: MemoryRecallEmbeddingSource = {
      ...looking,
      async embedPictures(documents) {
        // The refused picture's request fails outright, as a provider error would.
        if (documents.some((document) => document.picture === refused)) throw new Error("provider error");
        return documents.map(() => vectorFor("cake"));
      },
    };
    const items = [
      { path: cloud, text: "a" },
      { path: cake, text: "b" },
    ];
    const realNow = Date.now;
    try {
      store.warm(picky, "space", items);
      await store.settle();
      assert.equal(store.vectorFor("space", cake, "b"), null, "a turn-down stops the rest for this turn");
      Date.now = () => realNow() + 7 * 24 * 60 * 60 * 1000;
      store.warm(picky, "space", items);
      await store.settle();
      assert.ok(store.vectorFor("space", cake, "b"), "the next picture is read before the refused one again");
      rmSync(storeFile, { recursive: true });
      store.warm(picky, "space", [{ path: cake, text: "b" }]);
      await store.settle();
      assert.ok(lstatSync(storeFile, { throwIfNoEntry: false })?.isFile(), "the failed write is tried again");
    } finally {
      Date.now = realNow;
    }
  }
} finally {
  rmSync(directory, { recursive: true, force: true });
}

console.log("emoji-default-embeddings regression passed");
