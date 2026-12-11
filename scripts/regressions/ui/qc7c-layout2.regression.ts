// Owner's calls on QC panel 7, layout team 2: Home card actions (small f), phone setup dropdowns at touch height
// (small g), the new-chat form's last native dropdowns (small i) and the ultrawide chat panels (call 15).
// regression-layout: source-path these are stylesheet rules, class names and markup hooks, so their text is checked.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (path: string) => readFileSync(new URL(`../../../packages/client/src/${path}`, import.meta.url), "utf8");
const css = read("styles/overhaul.css");

// small f: a Home card's main action is the outlined pill ("Ask Professor Mari"), extras are text links.
const hub = read("components/chat/HomeBrowserHub.tsx");
const pill = hub.match(/const HOME_CARD_ACTION_CLASS =\s*"([^"]+)"/u)?.[1] ?? "";
assert.match(pill, /mari-chrome-control--selected/u, "the main action is the outlined pill");
assert.match(hub, /const HOME_CARD_LINK_CLASS =\s*"[^"]*hover:underline/u);
for (const [key, style] of [
  ["home.whatsNew.open", "HOME_CARD_ACTION_CLASS"],
  ["home.whatsNew.releaseNotes", "HOME_CARD_LINK_CLASS"],
  ["home.characterOfDay.startChat", "HOME_CARD_ACTION_CLASS"],
  ["home.characterOfDay.open", "HOME_CARD_LINK_CLASS"],
  ["home.characterOfDay.emptyAction", "HOME_CARD_ACTION_CLASS"],
  ["home.discovery.browse", "HOME_CARD_LINK_CLASS"],
] as const) {
  const at = hub.indexOf(`{t("${key}")}`);
  assert.ok(at > 0, key);
  // The element that holds the text names its class a few lines above it.
  const opening = hub.slice(hub.lastIndexOf("<", hub.lastIndexOf("className=", at)), at);
  assert.match(opening, new RegExp(`className=\\{(?:cn\\()?${style}\\b`, "u"), `${key} uses ${style}`);
}
assert.match(hub, /className=\{cn\(\s*HOME_CARD_ACTION_CLASS,\s*"mari-accent-animated[^}]*\}\s*data-home-professor-action/u);
assert.doesNotMatch(hub, /bg-\[var\(--home-module-accent\)\] px-2\.5/u, "no filled accent button on a card");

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
