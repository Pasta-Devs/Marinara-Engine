// Touch gestures made findable: the phone and tablet tour names the main gestures (the edge swipe back included) and where the full list is; the tour's search step tells a phone,
// an upright tablet and a sideways tablet what to tap.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const en = JSON.parse(
  readFileSync(new URL("../../../packages/client/src/localization/locales/en.json", import.meta.url), "utf8"),
) as Record<string, string>;
for (const key of ["onboarding.device.gestures.body", "onboarding.device.gestures.wideBody"]) {
  assert.match(en[key]!, /left edge/u, `${key}: the edge swipe back`);
  assert.match(en[key]!, /Long-press a message/u, `${key}: holding a message`);
  assert.match(en[key]!, /Swipe a chat/u, `${key}: the chat row swipe`);
  // Phones list them in Settings › Touch gestures; tablets at the end of Settings › General.
  assert.match(en[key]!, key.endsWith("wideBody") ? /Settings › General/u : /Settings › Touch gestures/u, `${key}: where the full list is`);
}
assert.match(en["onboarding.device.gestures.body"]!, /Swipe the title/u);
for (const key of ["onboarding.overhaul.search.phoneBody", "onboarding.overhaul.search.phoneBodyKeyboard"]) {
  assert.match(en[key]!, /\*\*Tap the title\*\*/u, `${key}: tap the title to search`);
}
assert.match(en["onboarding.overhaul.search.tabletWideBody"]!, /\*\*Tap \+\*\*/u, "a sideways tablet taps");
assert.doesNotMatch(en["onboarding.overhaul.search.tabletWideBody"]!, /\bClick\b/u);
// The AIO name spelled out in its tooltip and page title; the label stays "AIO".
assert.equal(en["ui.overhaul.text.aioAllInOnePromptViewer"], "AIO: All-in-one prompt viewer");
assert.equal(en["ui.overhaul.text.aioAllInOne"], "AIO (All-in-one)");

console.log("touch gestures discoverable: ok");
