// Feature discoverability panel (Dec 2026, m-03): making a chat background again for the same place used to
// overwrite "generated-<place>.png" and delete its weather and time of day versions, so chats and saved layouts
// that showed them got a missing file. A remake now gets a name of its own and nothing earlier is removed.
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { existsSync, mkdtempSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const dataDir = mkdtempSync(join(tmpdir(), "bg-remake-"));
process.env.DATA_DIR = dataDir;
process.env.LOG_LEVEL = "silent";
process.env.IMAGE_LOCAL_URLS_ENABLED = "true"; // The generator reaches the local provider fixture.
const bgDir = join(dataDir, "backgrounds");
mkdirSync(bgDir, { recursive: true });

const { generateChatBackground, latestGeneratedBackgroundPath, nextGeneratedBackgroundSlug } =
  await import("../../../packages/server/src/services/game/game-asset-generation.js");

const png = Buffer.from("89504e470d0a1a0a0000000d49484452", "hex");
writeFileSync(join(bgDir, "generated-cabin.png"), png);
writeFileSync(join(bgDir, "generated-cabin--tod-night.png"), png);
// Another place whose name ends in a number is not a remake of "cabin".
writeFileSync(join(bgDir, "generated-cabin-2.png"), png);

assert.equal(nextGeneratedBackgroundSlug(bgDir, "generated-cabin"), "generated-cabin--2");
assert.equal(await latestGeneratedBackgroundPath(bgDir, "generated-cabin"), join(bgDir, "generated-cabin.png"));

writeFileSync(join(bgDir, "generated-cabin--2.webp"), Buffer.from("524946460000000057454250", "hex"));
writeFileSync(join(bgDir, "generated-cabin--2--tod-night.webp"), png);
assert.equal(nextGeneratedBackgroundSlug(bgDir, "generated-cabin"), "generated-cabin--3");
assert.equal(
  await latestGeneratedBackgroundPath(bgDir, "generated-cabin"),
  join(bgDir, "generated-cabin--2.webp"),
  "a later automatic pick reuses the newest picture of the place",
);
// A broken remake is skipped for reuse, and its name is never written over.
writeFileSync(join(bgDir, "generated-cabin--3.png"), "");
assert.equal(await latestGeneratedBackgroundPath(bgDir, "generated-cabin"), join(bgDir, "generated-cabin--2.webp"));
assert.equal(nextGeneratedBackgroundSlug(bgDir, "generated-cabin"), "generated-cabin--4");

// The Illustrator's library pick for the place prefers the newest remake whatever order the folder lists them in.
const { matchLibraryBackgroundForPlace } =
  await import("../../../packages/server/src/services/generation/illustrator-background-reuse.js");
const original = { filename: "generated-cabin.png" };
const remake = { filename: "generated-cabin--2.webp" };
assert.equal(matchLibraryBackgroundForPlace("The cabin", [original, remake]), remake.filename);
assert.equal(matchLibraryBackgroundForPlace("The cabin", [remake, original]), remake.filename);
// A remake that failed to save (generated-cabin--3.png above is empty) is left out of the library, so it never wins.
const { readBackgroundLibrary } =
  await import("../../../packages/server/src/services/generation/illustrator-background-reuse.js");
const library = await readBackgroundLibrary(bgDir);
assert.ok(!library.some((item) => item.filename === "generated-cabin--3.png"));
assert.equal(matchLibraryBackgroundForPlace("The cabin", library), "generated-cabin--2.webp");
// A forced remake through the real generator writes the next name and leaves the earlier picture and its versions.
{
  const { getSharp } = await import("../../../packages/server/src/services/image/sharp-runtime.js");
  const sharp = await getSharp();
  const picture = await sharp({ create: { width: 32, height: 32, channels: 3, background: "#3a6" } })
    .png()
    .toBuffer();
  const provider = createServer(async (request, response) => {
    for await (const _chunk of request);
    response.setHeader("content-type", "application/json");
    response.end(JSON.stringify({ data: [{ b64_json: picture.toString("base64") }] }));
  });
  await new Promise<void>((resolve) => provider.listen(0, "127.0.0.1", resolve));
  const address = provider.address();
  assert.ok(address && typeof address !== "string");
  try {
    const before = readdirSync(bgDir).filter((file) => file.startsWith("generated-cabin"));
    const earlier = new Map(before.map((file) => [file, readFileSync(join(bgDir, file))]));
    const filename = await generateChatBackground({
      chatId: "remake",
      imgSource: "openai",
      imgModel: "gpt-image-1",
      imgBaseUrl: `http://127.0.0.1:${address.port}/v1`,
      imgApiKey: "fixture-key",
      size: { width: 32, height: 32 },
      locationSlug: "cabin",
      sceneDescription: "a cabin",
      force: true,
    });
    assert.match(String(filename), /^generated-cabin--4\.(?:png|webp)$/u, "the remake gets a name of its own");
    assert.ok(existsSync(join(bgDir, String(filename))));
    for (const [file, bytes] of earlier) {
      assert.ok(existsSync(join(bgDir, file)), `${file} is kept`);
      assert.deepEqual(readFileSync(join(bgDir, file)), bytes, `${file} is not written over`);
    }
    assert.equal(
      await generateChatBackground({
        chatId: "remake",
        imgSource: "openai",
        imgModel: "gpt-image-1",
        imgBaseUrl: `http://127.0.0.1:${address.port}/v1`,
        imgApiKey: "fixture-key",
        locationSlug: "cabin",
        sceneDescription: "a cabin",
      }),
      filename,
      "a later lookup without force finds the remake",
    );
  } finally {
    await new Promise<void>((resolve) => provider.close(() => resolve()));
  }
}

console.log("background-remake-keeps-old: ok");
