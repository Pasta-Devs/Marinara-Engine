import assert from "node:assert/strict";
import { isQuestionShaped } from "../../../packages/client/src/lib/omnibar-scope.js";

// Ctrl/⌘+J carries only question-shaped text into Mari's composer (UX-22). Half-typed searches open her empty.
assert.equal(isQuestionShaped("why is my lorebook empty"), true, "a wh-question carries");
assert.equal(isQuestionShaped("Can I use two presets?"), true, "a question mark carries");
assert.equal(isQuestionShaped("is it slow"), true, "an auxiliary question carries");
assert.equal(isQuestionShaped("lorebook"), false, "a bare search word does not carry");
assert.equal(isQuestionShaped("make eliza meaner"), false, "a request without a question shape does not carry");
assert.equal(isQuestionShaped("faq: why is it slow"), true, "the scope prefix is stripped before the check");
assert.equal(isQuestionShaped("   "), false, "blank text does not carry");

// CA-4 / ST-10 / LX-15: Ask Professor Mari (the row, Ctrl+Enter) writes the question into the draft her omnibar
// pane reads. The pane is her tab (embeddedTab), so both sides use the tab's key; a different key left her
// composer empty and the send had nothing to send.
{
  const { readFileSync } = await import("node:fs");
  const { PROFESSOR_MARI_TAB_DRAFT_KEY } = await import("../../../packages/client/src/lib/mari-composer-draft.js");
  const src = (path: string) => readFileSync(new URL(`../../../packages/client/src/${path}`, import.meta.url), "utf8");
  const omnibar = src("components/layout/GlobalOmnibar.tsx");
  const pane = src("components/layout/omnibar/OmnibarMariPane.tsx");
  const chat = src("components/chat/HomeProfessorMariChat.tsx");
  assert.ok(/\bembeddedTab\b/.test(pane), "the omnibar's Mari pane is her tab");
  assert.ok(chat.includes("embeddedTab ? PROFESSOR_MARI_TAB_DRAFT_KEY"), "her tab reads the tab draft");
  assert.ok(
    !/setInputDraft\((?!PROFESSOR_MARI_TAB_DRAFT_KEY)/.test(omnibar),
    "every omnibar handoff writes the tab draft",
  );
  assert.equal(PROFESSOR_MARI_TAB_DRAFT_KEY, "__home_professor_mari__:tab");
}
console.log("omnibar question shape: OK");
