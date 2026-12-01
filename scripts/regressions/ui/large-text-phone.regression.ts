import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

// QC panel 3 (p7-04, p8-07): a phone at Extra large text. Source checks: the layout needs a browser at 26 px.

const read = (path: string) => readFileSync(new URL(`../../../packages/client/src/${path}`, import.meta.url), "utf8");
const mobileCss = read("styles/overhaul-mobile.css");
const css = read("styles/overhaul.css");

// The top bar's buttons stop growing at 48 px, so the chat's name keeps room.
assert.ok(/\.ovm-topbar \.ovm-icon-btn,[\s\S]{0,120}width: min\(2\.75rem, 48px\)/u.test(mobileCss));
// The phone title shows the mode's symbol without the CO / RP / GM code; screen readers still hear the mode.
const topBar = read("components/overhaul/MobileTopBar.tsx");
assert.ok(topBar.includes('code={roomForModeCode ? true : "spoken"}'));
const tabBar = read("components/overhaul/OverhaulTopBar.tsx");
assert.ok(/code === true \? \([\s\S]{0,80}ov-tab__mode-code/u.test(tabBar), "the code is shown only when asked for");
assert.ok(/\{code \? \([\s\S]{0,400}<span className="sr-only">\{t\(CHAT_MODE_KIND_KEYS/u.test(tabBar));

// Home's mode chips wrap with whole names when even their bare labels are cut.
const hub = read("components/chat/HomeBrowserHub.tsx");
assert.ok(hub.includes('row.setAttribute("data-wrap", "")'));
assert.ok(/\.ov-home-modes\[data-wrap\] \{\s*flex-wrap: wrap !important;/u.test(mobileCss));

// Recent chats: a narrow row (in rem, so large text) shows the mode's symbol and gives the name two lines.
assert.ok(read("components/chat/RecentChats.tsx").includes("ov-recent__mode-word"));
assert.ok(/\.ov-recent li \{\s*container-type: inline-size;/u.test(css));
assert.ok(/@container \(max-width: 15rem\) \{[\s\S]{0,600}\.ov-recent__mode-word \{/u.test(css));

console.log("large text on a phone: ok");
