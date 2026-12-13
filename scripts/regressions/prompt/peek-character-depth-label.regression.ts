// A card's depth prompt merged into the same message as a World Info @depth 4 entry read as
// "World Info @depth 4" in Peek prompt. Each block now gets its own label: the card's text "Character depth prompt",
// the lorebook entry "World Info". What is sent stays the same.
import assert from "node:assert/strict";
import { postProcessMessages } from "../../../packages/server/src/routes/generate/generate-route-utils.js";
import {
  characterDepthPeekBlocks,
  labelInjectedParts,
  readPeekPromptParts,
  worldInfoPeekBlocks,
} from "../../../packages/server/src/services/prompt/peek-injected-parts.js";
import { injectAtDepth } from "../../../packages/server/src/services/lorebook/prompt-injector.js";
import { createPromptCardTexts } from "../../../packages/server/src/services/prompt/card-text.js";

const cardNote = "Wren never admits she is lost.";
const lore = "The harbor bell rings at dusk.";
const history = [
  { role: "system" as const, content: "Main prompt.", contextKind: "prompt" as const },
  { role: "user" as const, content: "Where are we?", contextKind: "history" as const },
  { role: "assistant" as const, content: "Near the docks.", contextKind: "history" as const },
  { role: "user" as const, content: "Are you sure?", contextKind: "history" as const },
  { role: "assistant" as const, content: "Of course.", contextKind: "history" as const },
  { role: "user" as const, content: "Then lead.", contextKind: "history" as const },
];
const injected = injectAtDepth(history, [
  { content: cardNote, role: "system", depth: 4 },
  { content: lore, role: "system", depth: 4 },
]);
const merged = postProcessMessages(injected as never, { strictRoleFormatting: true });

const cardTexts = createPromptCardTexts();
cardTexts.depthPrompts.push(
  { characterId: "wren", content: cardNote, depth: 4 },
  { characterId: "wren", content: cardNote, depth: 4 },
  { characterId: "wren", content: " ", depth: 4 },
);
const depthBlocks = characterDepthPeekBlocks(cardTexts.depthPrompts);
assert.equal(depthBlocks.length, 1, "a depth prompt recorded twice (two passes) is one block; empty ones are left out");

const labelled = labelInjectedParts(merged, [...worldInfoPeekBlocks([{ content: lore, depth: 4 }]), ...depthBlocks]);
const named = labelled.flatMap(({ message, parts }) =>
  parts.map((part) => [part.label, message.content.slice(part.start, part.end)] as const),
);
assert.deepEqual(
  named.sort(),
  [
    ["characterDepth", cardNote],
    ["worldInfo", lore],
  ],
  JSON.stringify(merged),
);

// Two cards with the same depth prompt both inject it, and both copies get the heading.
{
  const twice = postProcessMessages(
    injectAtDepth(history, [
      { content: cardNote, role: "system", depth: 2 },
      { content: cardNote, role: "system", depth: 2 },
    ]) as never,
    { strictRoleFormatting: true },
  );
  const blocks = characterDepthPeekBlocks([
    { characterId: "wren", content: cardNote, depth: 2 },
    { characterId: "ash", content: cardNote, depth: 2 },
  ]);
  const parts = labelInjectedParts(twice, blocks).flatMap(({ parts }) => parts);
  assert.equal(parts.filter((part) => part.label === "characterDepth").length, 2, JSON.stringify(twice));
}

// An Individual group turn keeps only its responder's depth prompt: the others' were removed from its request.
assert.deepEqual(
  characterDepthPeekBlocks(
    [
      { characterId: "wren", content: cardNote, depth: 4 },
      { characterId: "ash", content: "Ash hums when nervous.", depth: 4 },
    ],
    "ash",
  ).map((block) => block.content),
  ["Ash hums when nervous."],
);

// A saved request keeps the new label when read back.
const content = `${cardNote}\n\n${lore}`;
assert.deepEqual(
  readPeekPromptParts([{ start: 0, end: cardNote.length, label: "characterDepth", depth: 4 }], content.length),
  [{ start: 0, end: cardNote.length, label: "characterDepth", depth: 4 }],
);

console.log("peek character depth label ok");
