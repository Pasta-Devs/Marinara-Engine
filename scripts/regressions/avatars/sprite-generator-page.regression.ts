// The sprite generator is a page of the Sprites tab, not a window (owner rule: no modals or popovers for settings
// or editors). Its prompt review and its model picker open inside the page too.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (path: string) => readFileSync(new URL(`../../../${path}`, import.meta.url), "utf8");
const generator = read("packages/client/src/components/ui/SpriteGenerationModal.tsx");

assert.doesNotMatch(generator, /from "\.\/Modal"|<Modal\b/u, "the generator opens no window");
assert.match(generator, /<section[\s\S]*?data-sprite-generator/u, "the generator renders as a page section");
assert.match(generator, /<ImagePromptReviewModal\s+inline\b/u, "its prompt review is a step of the page");
assert.match(generator, /<ConnectionSelect\s+inlinePicker\b/u, "its model picker opens in the page");

const review = read("packages/client/src/components/ui/ImagePromptReviewModal.tsx");
assert.match(review, /if \(inline\) \{\s*if \(!open\) return null;/u, "the review has an inline form");
const picker = read("packages/client/src/components/connections/ModelPicker.tsx");
assert.match(picker, /if \(inline\) \{[\s\S]*?data-inline-model-picker/u, "the model picker has an inline form");

// Each Sprites tab (and the 2D avatar face maker) shows the generator in the library's place.
for (const path of [
  "packages/client/src/components/characters/CharacterEditor.tsx",
  "packages/client/src/components/personas/PersonaEditor.tsx",
]) {
  assert.match(
    read(path),
    /if \(spriteGenOpen\) \{[\s\S]{0,600}<SpriteGenerationModal\s+open\b/u,
    `${path}: the generator replaces the library while open`,
  );
}
assert.match(
  read("packages/client/src/features/avatars/generation/AvatarGenerationPanel.tsx"),
  /if \(facesOpen && seed\?\.avatarUrl\) \{[\s\S]{0,400}<SpriteGenerationModal\s+open\b/u,
);

// The rule and its one-shot-window exceptions are written down where the design rules live.
assert.match(read("DESIGN.md"), /Don't\*\* open settings or editors in a modal or popover[\s\S]*background picker/u);

console.log("sprite generator page: ok");
