// Touch gestures made findable (owner call, Dec 11): a one-time Touch gestures card on Home for each kind of touch
// device, remembered once dismissed and brought back by Settings > Replay; the phone and tablet tour names the
// main gestures (the edge swipe back included) and where the full list is; the tour's search step tells a phone,
// an upright tablet and a sideways tablet what to tap.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const stored = new Map<string, string>();
Object.defineProperty(globalThis, "window", {
  configurable: true,
  value: {
    localStorage: {
      getItem: (key: string) => stored.get(key) ?? null,
      setItem: (key: string, value: string) => stored.set(key, value),
      removeItem: (key: string) => stored.delete(key),
    },
  },
});

const walkthroughs = await import("../../../packages/client/src/lib/walkthroughs.js");
const { hasSeenTouchTips, markTouchTipsSeen, resetModeWalkthroughs, hasSeenHoldTip } = walkthroughs;

assert.equal(hasSeenTouchTips("phone"), false, "a new phone shows the card");
markTouchTipsSeen("phone");
assert.equal(hasSeenTouchTips("phone"), true, "dismissed, it stays away");
assert.equal(hasSeenTouchTips("tablet"), false, "a tablet still gets its own");
assert.equal(hasSeenHoldTip("phone"), false, "it is not the hold tip");
assert.match(stored.get("marinara-walkthroughs-seen") ?? "", /phone:tip:touch-gestures/u, "kept in this browser");
resetModeWalkthroughs("phone");
assert.equal(hasSeenTouchTips("phone"), false, "Settings > Replay brings it back");

const en = JSON.parse(
  readFileSync(new URL("../../../packages/client/src/localization/locales/en.json", import.meta.url), "utf8"),
) as Record<string, string>;
for (const key of ["onboarding.device.gestures.body", "onboarding.device.gestures.wideBody"]) {
  assert.match(en[key]!, /left edge/u, `${key}: the edge swipe back`);
  assert.match(en[key]!, /Long-press a message/u, `${key}: holding a message`);
  assert.match(en[key]!, /Swipe a chat/u, `${key}: the chat row swipe`);
  assert.match(en[key]!, /Settings › Touch gestures/u, `${key}: where the full list is`);
}
assert.match(en["onboarding.device.gestures.body"]!, /Swipe the title/u);
for (const key of ["onboarding.overhaul.search.phoneBody", "onboarding.overhaul.search.phoneBodyKeyboard"]) {
  assert.match(en[key]!, /\*\*Tap the title\*\*/u, `${key}: tap the title to search`);
}
assert.match(en["onboarding.overhaul.search.tabletWideBody"]!, /Tap \+\*\* to search/u, "a sideways tablet taps +");
assert.doesNotMatch(en["onboarding.overhaul.search.tabletWideBody"]!, /\bClick\b/u);
for (const key of [
  "home.touchTips.edgeBack",
  "home.touchTips.hold",
  "home.touchTips.replySwipe",
  "home.touchTips.all",
]) {
  assert.ok(en[key], `${key} is in the catalog`);
}
// The AIO name spelled out in its tooltip and page title; the label stays "AIO".
assert.equal(en["ui.overhaul.text.aioAllInOnePromptViewer"], "AIO: All-in-one prompt viewer");
assert.equal(en["ui.overhaul.text.aioAllInOne"], "AIO (All-in-one)");

console.log("touch gestures discoverable: ok");
