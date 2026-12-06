// Feature discoverability panel (Dec 2026, m-03): making a chat background again for the same place used to
// overwrite "generated-<place>.png" and delete its weather and time of day versions, so chats and saved layouts
// that showed them got a missing file. A remake now gets a name of its own and nothing earlier is removed.
import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const dataDir = mkdtempSync(join(tmpdir(), "bg-remake-"));
process.env.DATA_DIR = dataDir;
const bgDir = join(dataDir, "backgrounds");
mkdirSync(bgDir, { recursive: true });

const { latestGeneratedBackgroundPath, nextGeneratedBackgroundSlug } = await import(
  "../../../packages/server/src/services/game/game-asset-generation.js"
);

const png = Buffer.from("89504e470d0a1a0a0000000d49484452", "hex");
writeFileSync(join(bgDir, "generated-cabin.png"), png);
writeFileSync(join(bgDir, "generated-cabin--tod-night.png"), png);
// Another place whose name ends in a number is not a remake of "cabin".
writeFileSync(join(bgDir, "generated-cabin-2.png"), png);

assert.equal(nextGeneratedBackgroundSlug(bgDir, "generated-cabin"), "generated-cabin--2");
assert.equal(latestGeneratedBackgroundPath(bgDir, "generated-cabin"), join(bgDir, "generated-cabin.png"));

writeFileSync(join(bgDir, "generated-cabin--2.webp"), Buffer.from("524946460000000057454250", "hex"));
writeFileSync(join(bgDir, "generated-cabin--2--tod-night.webp"), png);
assert.equal(nextGeneratedBackgroundSlug(bgDir, "generated-cabin"), "generated-cabin--3");
assert.equal(
  latestGeneratedBackgroundPath(bgDir, "generated-cabin"),
  join(bgDir, "generated-cabin--2.webp"),
  "a later automatic pick reuses the newest picture of the place",
);
// A broken remake is skipped for reuse, and its name is never written over.
writeFileSync(join(bgDir, "generated-cabin--3.png"), "");
assert.equal(latestGeneratedBackgroundPath(bgDir, "generated-cabin"), join(bgDir, "generated-cabin--2.webp"));
assert.equal(nextGeneratedBackgroundSlug(bgDir, "generated-cabin"), "generated-cabin--4");

// The remake path no longer deletes the earlier picture's versions.
const source = readFileSync(
  new URL("../../../packages/server/src/services/game/game-asset-generation.ts", import.meta.url),
  "utf8",
);
const start = source.indexOf("export async function generateChatBackground(");
const body = source.slice(start, source.indexOf("\n}\n", start));
assert.ok(start >= 0 && body.includes("nextGeneratedBackgroundSlug(CHAT_BACKGROUND_DIR, placeSlug)"));
assert.ok(!body.includes("removeChatBackgroundVersionsOf("), "a remake keeps the earlier picture's versions");

console.log("background-remake-keeps-old: ok");
