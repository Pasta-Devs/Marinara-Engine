import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

// QC panel 3 (p7-03, p7-07, p4-17, p8-12, p8-06, p6-13, p7-13, p7-15): what screen readers hear. Source checks: these
// are attributes on components that need a browser to render.

const src = (path: string) => readFileSync(new URL(`../../../packages/client/src/${path}`, import.meta.url), "utf8");

// p7-03: the phone and tablet title is named by the chat it shows; "Search or open anything" is its description.
const topBar = src("components/overhaul/MobileTopBar.tsx");
const titleButton = topBar.slice(
  topBar.indexOf('className="ovm-title"'),
  topBar.indexOf('className="ovm-title__inner"'),
);
assert.ok(!titleButton.includes("aria-label="), "the title button has no aria-label hiding the chat's name");
assert.ok(titleButton.includes('aria-describedby="ovm-title-purpose"'));
// p7-15: inside <main> a <header> is no landmark, so the bar is the navigation.
assert.ok(topBar.includes('role="navigation"'));

// p7-07: the message actions sheet has a Close button.
assert.ok(src("components/overhaul/MobileMessageSheet.tsx").includes("ovm-sheet__close"));

// p4-17, p8-12: a settings switch with a text label carries it as its name too.
assert.ok(
  src("components/panels/settings/SettingControls.tsx").includes(
    'typeof localizedLabel === "string" && localizedLabel',
  ),
);

// p8-06: the game's dice and combat buttons have names, not only titles.
{
  const gameInput = src("components/game/GameInput.tsx");
  assert.ok(/const diceTitle =[\s\S]{0,200}"ui\.game\.gameinput\.rollDice"/u.test(gameInput));
  assert.ok(/aria-label=\{diceTitle\}/u.test(gameInput));
}
assert.ok(
  /aria-label=\{localizeUi\("ui\.game\.gamenarration\.startCombat"\)\}/u.test(src("components/game/GameNarration.tsx")),
);

// p6-13: Search as a dialog makes the page behind it inert.
assert.ok(src("components/layout/GlobalOmnibar.tsx").includes('shell.setAttribute("inert", "")'));

// p7-15: message buttons name their message; the quick-control switch's state word stays out of its name; the
// Connections title and its count are read apart; the live region exists from the start.
assert.ok(src("components/overhaul/RpMessageFooter.tsx").includes("ui.overhaul.ovrpmessagefooter.actionFor"));
const toggle = src("components/command-center/CommandCenterToggle.tsx");
assert.ok(/aria-hidden="true"[\s\S]{0,200}\{stateLabel\}/u.test(toggle), "the state word is hidden from the name");
assert.ok(src("components/overhaul/ConnectionsLanding.tsx").includes('<span className="sr-only">, </span>'));
assert.ok(src("main.tsx").includes("prepareLiveRegion()"));

// p7-13: one h1 per page (editors with a name field, Professor Mari's page); message names are level 2 under the h1.
assert.ok(src("components/overhaul/MariPage.tsx").includes('<h1 className="sr-only">'));
for (const file of ["components/chat/ChatMessage.tsx", "components/chat/ConversationMessage.tsx"])
  assert.ok(!src(file).includes("aria-level={3}"), `${file}: message names are level 2`);

console.log("screen reader names: ok");
