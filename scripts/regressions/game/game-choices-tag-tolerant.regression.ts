// QC7 p11-04: a Game Master's `[choices: …]` tag is read and stripped the same way, so the narration never shows it
// as raw `"A" | "B"` text, whatever stray brackets, apostrophes or curly quotes surround it.
import assert from "node:assert/strict";
import { parseGmTags, stripGmTags } from "../../../packages/client/src/lib/game-tag-parser.js";
import { stripChoicesTags } from "../../../packages/shared/src/index.js";

const cases: Array<{ text: string; choices: string[] }> = [
  { text: `The gate creaks open.\n[choices: "Enter" | "Wait" | "Leave"]`, choices: ["Enter", "Wait", "Leave"] },
  // A stray bracket and apostrophes earlier in the prose.
  {
    text: `She mutters [something] about the guard's watch. It's late.\n[choices: "Ask about the king's guard" | "Leave"]`,
    choices: ["Ask about the king's guard", "Leave"],
  },
  // Unquoted choices with an apostrophe.
  { text: `Night falls.\n[choices: Ask the king's guard | Leave]`, choices: ["Ask the king's guard", "Leave"] },
  // Curly quotes and a bracket inside a choice.
  { text: `Rain.\n[choices: “Read the [sign]” | “Run”]`, choices: ["Read the [sign]", "Run"] },
  // Never closed.
  { text: `The end of the turn.\n[choices: "Fight" | "Flee"`, choices: ["Fight", "Flee"] },
];
for (const { text, choices } of cases) {
  assert.deepEqual(parseGmTags(text).choices, choices, text);
  const stripped = stripGmTags(text);
  assert.doesNotMatch(stripped, /choices/i, `stripped: ${stripped}`);
  // What the narration formatter strips first, so even a tag left in never shows as text.
  assert.doesNotMatch(stripChoicesTags(text), /choices/i);
}
// Narration after a closed tag is kept.
assert.match(stripGmTags(`[choices: "A" | "B"]\nThe wind rises.`), /The wind rises\./u);
console.log("game choices tag: ok");

// The narration formatter strips the tag rather than showing it as a badge or text.
{
  const { narrationHtml } = await import("../../../packages/client/src/components/game/game-narration-format.ts");
  for (const { text } of cases) {
    const html = narrationHtml(text);
    assert.doesNotMatch(html, /choices/iu, html);
    assert.doesNotMatch(html, /☑/u, html);
  }
  assert.match(narrationHtml(`[choices: "A" | "B"]\nThe wind rises.`), /The wind rises\./u);
}
console.log("game narration strips choices: ok");
