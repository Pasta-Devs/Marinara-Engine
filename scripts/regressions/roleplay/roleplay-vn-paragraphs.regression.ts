import assert from "node:assert/strict";
import { splitRoleplayParagraphs } from "../../../packages/client/src/lib/roleplay-vn-paragraphs";

const latestParagraph = (text: string, streaming = false) => splitRoleplayParagraphs(text, streaming).at(-1) ?? "";

assert.equal(latestParagraph(""), "");
assert.equal(latestParagraph("First line\nwrapped line.\n\nLast paragraph."), "Last paragraph.");
assert.equal(latestParagraph("First paragraph", true), "");
assert.equal(latestParagraph("First paragraph\n", true), "");
assert.equal(latestParagraph("First paragraph\n\n", true), "First paragraph");
assert.equal(latestParagraph("First\n\nUnfinished next", true), "First");
assert.equal(latestParagraph("First\n\nSecond\n\nThird", true), "Second");
assert.equal(latestParagraph("First\r\n \r\nSecond", true), "First");
assert.equal(latestParagraph("First\n\n\n\n"), "First");
assert.equal(latestParagraph("First\n\n```text\ncode\n\nmore", true), "First");
assert.equal(latestParagraph("First\n\n~~~text\ncode\n\nmore\n~~~\n\n", true), "~~~text\ncode\n\nmore\n~~~");
assert.equal(latestParagraph("**Final** paragraph", false), "**Final** paragraph");

// splitRoleplayParagraphs regressions
assert.deepEqual(splitRoleplayParagraphs(""), []);
assert.deepEqual(splitRoleplayParagraphs("First paragraph\nwrapped.\n\nSecond paragraph.\n\nThird paragraph."), [
  "First paragraph\nwrapped.",
  "Second paragraph.",
  "Third paragraph.",
]);
assert.deepEqual(splitRoleplayParagraphs("First\n\nUnfinished", true), ["First"]);
assert.deepEqual(splitRoleplayParagraphs("First\n\nSecond\n\n", true), ["First", "Second"]);
assert.deepEqual(splitRoleplayParagraphs("```ts\nconst x = 1;\n\nconst y = 2;\n```\n\nAfter code"), [
  "```ts\nconst x = 1;\n\nconst y = 2;\n```",
  "After code",
]);
console.log("Roleplay VN paragraph regression passed");
