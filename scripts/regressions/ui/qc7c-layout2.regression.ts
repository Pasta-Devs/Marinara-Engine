// Owner's calls on QC panel 7, layout team 2: phone setup dropdowns at touch height (small g) and the new-chat
// form's last native dropdowns (small i).
// regression-layout: source-path these are stylesheet rules, class names and markup hooks, so their text is checked.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (path: string) => readFileSync(new URL(`../../../packages/client/src/${path}`, import.meta.url), "utf8");
const css = read("styles/overhaul.css");

// small g: on a phone or a touch screen the setup page's dropdowns (Model and Preset too) are 2.75rem, past the
// 2.25rem outlined-field rule that used to win on specificity.
const outlined = css.indexOf(":root[data-overhaul]\n  [data-setup-page]");
const touch = css.indexOf(':root[data-overhaul="mobile"]\n  [data-setup-page]');
assert.ok(outlined > 0 && touch > outlined, "the touch rule comes after the outlined-field rule");
assert.match(css.slice(touch, touch + 700), /:not\(#ov-x\):not\(#ov-y\) \{\s*min-height: 2\.75rem;/u);
assert.match(css.slice(touch, touch + 700), /\[data-marinara-touch-device="true"\]\s*\[data-setup-page\]/u);

// small i: the new-chat form has no native <select> left (Replies, Display style, long multi-pick story choices).
assert.equal((read("components/chat/ChatSetupWizard.tsx").match(/<select\b/gu) ?? []).length, 0);
assert.equal((read("components/presets/ChoiceOptionsField.tsx").match(/<select\b/gu) ?? []).length, 0);

console.log("qc7c layout2: ok");
