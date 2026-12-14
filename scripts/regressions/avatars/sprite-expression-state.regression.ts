// Sprites on the stage: the transition each display mode uses, the expression each character shows and which turn
// sets it, and the lowest opacity a sprite can have.
import assert from "node:assert/strict";
import {
  SPRITE_DISPLAY_OPACITY_MIN,
  SPRITE_DISPLAY_OPACITY_PERCENT_MIN,
  SPRITE_DISPLAY_SCALE_MAX,
  SPRITE_DISPLAY_SCALE_MIN,
  normalizeSpriteDisplayValue,
} from "../../../packages/client/src/components/chat/sprite-display-modes.js";
import { resolveSpriteFigure } from "../../../packages/client/src/components/chat/sprite-display-expression.js";
import { keepSpriteOnStage } from "../../../packages/client/src/components/chat/sprite-placement.js";
import { resolveSpriteTransition } from "../../../packages/client/src/lib/sprite-transition.js";
import {
  resolveLatestSpriteExpressionTurn,
  resolveSpriteExpressionState,
} from "../../../packages/client/src/lib/sprite-expression-state.js";

assert.equal(resolveSpriteTransition("full-body", "none"), "crossfade");
assert.equal(resolveSpriteTransition("full-body", "shake"), "shake");
assert.equal(resolveSpriteTransition("expressions", "none"), "none");
assert.deepEqual(
  resolveSpriteExpressionState([{ extra: { spriteExpressions: { "character-a": "happy" } } }, { extra: {} }]),
  { "character-a": "happy" },
);
assert.deepEqual(
  resolveSpriteExpressionState(
    [
      { extra: { spriteExpressions: { "character-a": "happy" } } },
      { extra: { spriteExpressions: { persona: "excited" } } },
      { extra: JSON.stringify({ spriteExpressions: { "character-c": "angry" } }) },
    ],
    { "character-b": "thinking" },
  ),
  {
    "character-a": "happy",
    "character-b": "thinking",
    "character-c": "angry",
    persona: "excited",
  },
);
assert.deepEqual(
  resolveSpriteExpressionState([
    { extra: { spriteExpressions: { "character-a": "happy" } } },
    { extra: { spriteExpressions: { "character-a": "neutral" } } },
  ]),
  { "character-a": "neutral" },
);
const completedExpressionMessages = [
  { id: "completed", role: "assistant", extra: { expressionSpriteIds: ["character-a", "persona"] } },
  { id: "user", role: "user", extra: {} },
  { id: "pending", role: "assistant", extra: {} },
];
assert.deepEqual(resolveLatestSpriteExpressionTurn(completedExpressionMessages), {
  characterIds: ["character-a", "persona"],
  messageId: "completed",
  messageIndex: 0,
});
assert.deepEqual(
  resolveLatestSpriteExpressionTurn([
    ...completedExpressionMessages,
    {
      id: "empty",
      role: "assistant",
      extra: JSON.stringify({ expressionSpriteIds: [], spriteExpressions: { "character-a": "happy" } }),
    },
  ]),
  { characterIds: [], messageId: "empty", messageIndex: 3 },
  "a completed empty result is distinct from a pending or failed expression turn",
);
assert.deepEqual(
  resolveLatestSpriteExpressionTurn([
    { id: "legacy-persona", role: "user", extra: { spriteExpressions: { persona: "happy" } } },
    { id: "legacy", role: "assistant", extra: { spriteExpressions: { "character-b": "neutral" } } },
  ]),
  { characterIds: ["character-b", "persona"], messageId: "legacy", messageIndex: 1 },
  "legacy expression turns retain both character and persona owners",
);
assert.equal(resolveLatestSpriteExpressionTurn([{ id: "pending", role: "assistant", extra: {} }]), undefined);
assert.deepEqual(
  resolveLatestSpriteExpressionTurn([
    completedExpressionMessages[0]!,
    { id: "user", role: "user", extra: { spriteExpressions: { persona: "happy" } } },
    { id: "regenerating", role: "assistant", extra: {} },
  ]),
  { characterIds: ["character-a", "persona"], messageId: "completed", messageIndex: 0 },
  "a retained persona appearance alone does not prove the pending assistant's expressions completed",
);
assert.deepEqual(
  resolveLatestSpriteExpressionTurn([
    { id: "persona-only", role: "assistant", extra: { expressionSpriteIds: ["persona"] } },
  ]),
  { characterIds: ["persona"], messageId: "persona-only", messageIndex: 0 },
  "the completion marker identifies persona-only turns without relying on retained user appearances",
);
assert.equal(resolveLatestSpriteExpressionTurn(undefined), undefined);
assert.equal(SPRITE_DISPLAY_OPACITY_MIN, 0, "sprite opacity must support a fully transparent endpoint");
assert.equal(SPRITE_DISPLAY_OPACITY_PERCENT_MIN, 0, "sprite opacity controls must expose zero percent");

// One figure per character: the body stands, the face rides above it, and a character with one family shows it.
{
  const sprites = [
    { expression: "happy", url: "face-happy" },
    { expression: "sad", url: "face-sad" },
    { expression: "full_happy", url: "body-happy" },
    { expression: "full_sad", url: "body-sad" },
  ];
  const both = resolveSpriteFigure(sprites, "sad", ["expressions", "full-body"]);
  assert.equal(both?.renderMode, "full-body");
  assert.equal(both?.sprite.url, "body-sad");
  assert.equal(both?.face?.url, "face-sad");
  const facesOnly = resolveSpriteFigure(sprites.slice(0, 2), "happy", ["expressions", "full-body"]);
  assert.deepEqual(
    { mode: facesOnly?.renderMode, url: facesOnly?.sprite.url, face: facesOnly?.face },
    { mode: "expressions", url: "face-happy", face: null },
  );
  assert.equal(resolveSpriteFigure(sprites, "happy", ["full-body"])?.face, null);
  assert.equal(resolveSpriteFigure([], "happy", ["expressions", "full-body"]), null);
}

// A figure stays on the stage: 206 px wide on a 375 px phone may not be centred at 18 %.
assert.ok(Math.abs(keepSpriteOnStage(18, 206, 375) - 27.47) < 0.01);
assert.ok(Math.abs(keepSpriteOnStage(95, 206, 375) - 72.53) < 0.01);
assert.equal(keepSpriteOnStage(40, 206, 375), 40);
assert.equal(keepSpriteOnStage(10, 500, 375), 50);
assert.equal(keepSpriteOnStage(10, 200, 0), 10);
// Chat Settings, the add-agent window and the chat read a saved sprite size the same way.
const spriteScale = (value: unknown) =>
  normalizeSpriteDisplayValue(value, 0.9, SPRITE_DISPLAY_SCALE_MIN, SPRITE_DISPLAY_SCALE_MAX);
assert.equal(spriteScale(1.25), 1.25);
assert.equal(spriteScale("1.5"), 1.5, "a size saved as text is read as its number");
assert.equal(spriteScale(9), SPRITE_DISPLAY_SCALE_MAX);
assert.equal(spriteScale(0), SPRITE_DISPLAY_SCALE_MIN);
assert.equal(spriteScale("large"), 0.9, "a size that is not a number falls back");
assert.equal(spriteScale(undefined), 0.9);
