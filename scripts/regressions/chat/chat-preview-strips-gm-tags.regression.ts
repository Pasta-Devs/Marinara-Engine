// Home's Recent chats showed a Game's last line as "[bg: backgrounds:generated:net-quay] The quay is quiet…": the GM's
// command tags are engine bookkeeping the chat itself never shows (QC panel 5, M28). The preview line drops them for
// Game chats and leaves other chats' text alone.
import assert from "node:assert/strict";

const { chatPreviewText } = await import("../../../packages/shared/src/utils/game-tag-parser.js");

assert.equal(
  chatPreviewText("game", "[bg: backgrounds:generated:net-quay] The quay is quiet. [music: calm]").trim(),
  "The quay is quiet.",
);
assert.equal(chatPreviewText("game", "[bg: backgrounds:generated:net-quay]").trim(), "", "a tags-only line is empty");
assert.equal(chatPreviewText("roleplay", "[OOC: brb] hi"), "[OOC: brb] hi", "Roleplay text is left as written");

console.log("Chat previews leave out a Game's GM tags.");
