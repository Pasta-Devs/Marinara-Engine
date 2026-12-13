// QC panel 4, touch fixes: tap sizes keyed on the device (a `touch:` variant instead of the pointer media query),
// the WebKit harness applying the app's touch CSS, the Hold-a-message tip never over the Message actions sheet, the
// phone tour's card off the rows it names, two Reduce motion switches with two meanings, the iOS "file is ready"
// toast bound to its page, and the smaller pieces (Game controls, presence badge, This device tags, Settings tabs).
// regression-layout: source-path the touch rules are stylesheet and class-name text, so that text is what is checked.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { execFileSync } from "node:child_process";

const root = new URL("../../../", import.meta.url);
const read = (path: string) => readFileSync(new URL(path, root), "utf8");
const client = (path: string) => read(`packages/client/src/${path}`);

// ── #10: the touch variant, and size rules keyed on the device ──
const globals = client("styles/globals.css");
assert.match(
  globals,
  /@custom-variant touch \(&:where\(:root\[data-marinara-touch-device="true"\] \*\)\);/u,
  "touch: matches under the device attribute main.tsx sets",
);
// What is left on the pointer media query only reveals hover actions; sizes moved to touch:.
const coarse = execFileSync(
  "git",
  ["grep", "-h", "-o", "-E", String.raw`\[@media\(pointer:coarse\)\]:[^ "'\`]+`, "--", "packages/client/src"],
  { cwd: new URL(".", root), encoding: "utf8" },
)
  .split("\n")
  .filter(Boolean)
  .map((match) => match.replace("[@media(pointer:coarse)]:", ""));
const sizeUtility = /^(!?min-[hw]-|[hw]-\d|p-\d|text-\[0|text-base|after:|-?inset|gap-\d)/u;
assert.deepEqual(
  coarse.filter((utility) => sizeUtility.test(utility)),
  [],
  "no tap size is keyed on the pointer media query; what is left there only reveals hover actions",
);
for (const block of ["mari-connection-scope .mari-editor-navigation-tabs .mari-editor-tab", "mari-remote-image-load"])
  assert.ok(globals.includes(`:root[data-marinara-touch-device="true"] .${block}`), `${block}: touch size by device`);
const mari = client("styles/mari.css");
assert.match(mari, /:root\[data-marinara-touch-device="true"\] \.mari-row \{\s*min-height: 2\.75rem;/u);
assert.match(mari, /:root\[data-marinara-touch-device="true"\] \.mari-btn::after,/u);
assert.doesNotMatch(mari, /@media \(pointer: coarse\) \{\s*\.mari-row \{/u);

const gameInput = client("components/game/GameInput.tsx");
assert.match(gameInput, /mari-chat-dice-control ov-hit-y [^"]*touch:min-h-11 touch:px-3/u, "dice chips: 44px on touch");
assert.match(gameInput, /aria-label=\{t\("game\.input\.rollCustom"\)\}/u, "the custom roll's send has a name");
assert.match(gameInput, /aria-label=\{localizeUi\("ui\.game\.gameinput\.clearDestination"\)\}/u);
assert.equal(gameInput.match(/ov-hit-y touch:-mr-2\.5 touch:min-w-11/gu)?.length, 2, "both ✕: 44x44 on touch");
assert.match(
  client("styles/overhaul.css"),
  /\.ov-tag\[data-ov-tag\] > button:not\(#ov-hit\)::after \{\s*content: "";\s*position: absolute;\s*inset: min\(0px, calc\(\(100% - 2\.75rem\) \/ 2\)\);/u,
  "a tag's ×: 44x44",
);

// ── The WebKit harness rewrites touch media features in CSS and JS, and measures hit areas ──
const { rewriteTouchMedia } = await import("../../perf/webkit-qc.mjs");
assert.equal(
  rewriteTouchMedia(
    "@media (pointer: coarse){a{}}@media (hover:hover){b{}}@media (hover: none) and (any-pointer:coarse){c{}}",
  ),
  "@media (min-width:0px){a{}}@media (max-width:0px){b{}}@media (min-width:0px) and (min-width:0px){c{}}",
);
assert.equal(rewriteTouchMedia("(pointer: fine)"), "(max-width:0px)");
assert.equal(
  rewriteTouchMedia("if (hover) combatant.hover = true;"),
  "if (hover) combatant.hover = true;",
  "plain code that reads (hover) is left alone",
);
assert.equal(rewriteTouchMedia("@media (hover) { a {} }"), "@media (max-width:0px) { a {} }");
assert.equal(rewriteTouchMedia(`matchMedia("(hover)")`), `matchMedia("(max-width:0px)")`);
assert.match(read("scripts/perf/webkit-qc.mjs"), /async hitBox\(target/u, "tap areas by hit-testing");

// ── #11: the Message actions sheet covers the chat, and finding it retires the tip ──
assert.match(client("lib/first-run-queue.ts"), /s\.messageSheetOpen > 0/u);
const sheet = client("components/overhaul/MobileMessageSheet.tsx");
assert.match(sheet, /changeMessageSheetOpen\(1\);\s*markHoldTipSeen\(\);/u);
assert.match(client("components/overhaul/HoldMessageTip.tsx"), /querySelector\('\[aria-modal="true"\]'\)\) return;/u);

// ── #41: the phone tour card takes the tallest free band between the rows it lights ──
const { phoneTourCardBand, isPageSizedTourTarget } =
  await import("../../../packages/client/src/lib/tour-phone-placement.js");
// Characters, Personas (rows 1-2) and Connections (row 8) of the phone's Library list, under a 56px top bar.
const rows = [
  { top: 120, bottom: 170 },
  { top: 172, bottom: 222 },
  { top: 484, bottom: 534 },
];
assert.deepEqual(phoneTourCardBand(rows, 60, 804), { top: 542, maxHeight: 262 }, "under Connections: the tallest");
assert.deepEqual(phoneTourCardBand(rows.slice(0, 2), 60, 804), { top: 230, maxHeight: 574 });
assert.deepEqual(phoneTourCardBand([], 60, 804), { top: 60, maxHeight: 744 });
assert.deepEqual(phoneTourCardBand([{ top: 0, bottom: 900 }], 60, 804), { top: 60, maxHeight: 0 }, "no room");
// QC panel 6, p1-15: a band too short for the card's text lets it grow (to 60% of the screen), down over the bottom
// bar first, instead of scrolling the text in a slit.
const { fitPhoneTourCard } = await import("../../../packages/client/src/lib/tour-phone-placement.js");
assert.deepEqual(fitPhoneTourCard({ top: 490, maxHeight: 223 }, 200, 60, 800, 812), { top: 490, maxHeight: 223 });
assert.deepEqual(fitPhoneTourCard({ top: 490, maxHeight: 223 }, 288, 60, 800, 812), { top: 490, maxHeight: 288 });
assert.deepEqual(fitPhoneTourCard({ top: 600, maxHeight: 150 }, 288, 60, 800, 812), { top: 512, maxHeight: 288 });
assert.deepEqual(
  fitPhoneTourCard({ top: 490, maxHeight: 223 }, 900, 60, 800, 812),
  { top: 313, maxHeight: 487 },
  "60% of the screen at most",
);
assert.deepEqual(fitPhoneTourCard({ top: 490, maxHeight: 223 }, 0, 60, 800, 812), { top: 490, maxHeight: 223 });
assert.equal(isPageSizedTourTarget(500, 812), true);
assert.equal(isPageSizedTourTarget(44, 812), false);
const tour = client("components/onboarding/OnboardingTutorial.tsx");
assert.match(
  tour,
  /phoneFocusTargets: \["library-row-characters", "library-row-personas", "library-row-connections"\]/u,
);
assert.match(client("components/overhaul/SidePane.tsx"), /data-tour=\{`library-row-\$\{entry\.id\}`\}/u);
assert.match(
  tour,
  /let nextRects = \[\s*\.\.\.new Set\(\[\s*currentStep\.target,/u,
  "each lit target once: the Chats step names sidebar-toggle twice on a phone, and two rings with one key outlived the step",
);
// The tour is modal: everything outside its layer goes inert, including a sheet it opens later, and the layer is a
// top layer that such a sheet leaves live (QC panel 7, p6-01 / p10-01; inertOutside's behaviour is pinned in
// ui/inert-outside-keep).
assert.match(tour, /return inertOutsideLive\(layer(?:, [A-Z_]+)?\);/u, "the tour is modal");
assert.match(tour, /data-top-layer=\{blocking \? "" : undefined\}/u, "and stays live above the sheets it opens");
assert.match(tour, /const paused = omnibarOpen \|\|/u, "a chat or Search opened pauses it");
const en = JSON.parse(client("localization/locales/en.json")) as Record<string, string>;
assert.doesNotMatch(en["onboarding.overhaul.search.phoneBody"]!, /\{\{mod\}\}/u, "no ⌘+K on a phone");
assert.match(en["onboarding.overhaul.search.phoneBodyKeyboard"]!, /\{\{mod\}\}\+K/u);

// ── #38: Reduce ambient effects and Reduce motion ──
const { a11yReduceMotionFromPersisted, ambientEffectsReduced } =
  await import("../../../packages/client/src/lib/reduced-motion.js");
assert.equal(a11yReduceMotionFromPersisted({ reduceAmbientEffects: true }), true, "the old shared switch keeps both");
assert.equal(a11yReduceMotionFromPersisted({ reduceAmbientEffects: false }), false);
assert.equal(a11yReduceMotionFromPersisted({ reduceAmbientEffects: true, a11yReduceMotion: false }), false);
assert.equal(ambientEffectsReduced(false, true, false), true, "Reduce motion turns ambient effects down");
assert.equal(ambientEffectsReduced(true, false, false), true);
assert.equal(ambientEffectsReduced(false, false, false), false);
assert.equal(en["settings.controls.reduceAmbientEffects.label"], "Reduce ambient effects");
assert.equal(en["theming.a11y.reduceMotion"], "Reduce motion");
assert.match(client("App.tsx"), /reduceMotion,\s*backdropStrength/u, "transitions follow Reduce motion only");

// ── #40: the iOS file toast belongs to its page ──
const download = client("lib/file-download.ts");
assert.match(download, /void dismissOnPlaceChange\(id, duration\);/u);
assert.match(download, /const duration = 60_000;/u);

// ── #27, #45, #31, #36, #23 ──
const presence = client("components/chat/ConversationPresenceScheduleSection.tsx");
assert.match(presence, /"chat\.presence\.schedule\.pendingBadge"/u);
assert.match(
  presence,
  /scheduleActive\s*\?\s*"bg-\[color-mix\(in_srgb,var\(--mari-status-online\)/u,
  "green only once made",
);
assert.equal(en["chat.presence.schedule.pendingBadge"], "Not made yet");
const settingsPanel = client("components/panels/SettingsPanel.tsx");
assert.ok((settingsPanel.match(/<DeviceScopeTag \/>/gu)?.length ?? 0) >= 2, "Display size and Chat font size");
assert.match(
  client("styles/overhaul.css"),
  /\.ov-settings__scroll > \.ov-settings__tabs \{\s*position: sticky;\s*top: 0;/u,
  "only Settings' tab strip stays pinned",
);
assert.match(
  client("components/overhaul/SettingsPage.tsx"),
  /<div className="ov-settings__scroll" ref=\{setScrollEl\}>/u,
);
assert.match(client("components/chat/QuickSwitcherMobile.tsx"), /<PersonaChipAvatar/u, "the persona's picture");
assert.match(client("components/overhaul/library-navigation.ts"), /ui\.closeOmnibarKeepingDraft\(\);/u);
assert.match(
  client("components/modals/ImportCharacterModal.tsx"),
  /summary\.scrollIntoView\(\{ block: "nearest" \}\);/u,
);
assert.match(client("components/characters/CharacterEditor.tsx"), /phoneOneRow=\{phoneEditor\}/u);
const phoneCss = client("styles/overhaul-mobile.css");
assert.match(
  phoneCss,
  /\.ov-edhead--one\s+:is\(\[data-ov-chat-trigger\], \.ov-savebtn\):not\(#ovm-x\):not\(#ovm-y\):not\(#ovm-z\) \{/u,
  "header icons outrank PV9's Save",
);
// QC panel 6, p3-09: the phone's tags wrap onto two rows with "+N more" (one sideways line ran off the edge).
assert.doesNotMatch(
  phoneCss,
  /\.ov-rail__tags:not\(#ovm-x\):not\(#ovm-y\) \{\s*flex-wrap: nowrap;/u,
  "tags: they wrap on phones, as on an upright tablet",
);
assert.match(
  phoneCss,
  /@media \(max-width: 767px\) \{\s*:root\[data-overhaul="mobile"\] \.ov-settings__scroll > \.ov-settings__tabs \{\s*top: -1rem;/u,
  "Settings' pinned tab strip sticks at the scroller's top edge, over its 1rem padding",
);
assert.match(
  client("components/overhaul/SettingsPage.tsx"),
  /if \(tabTop\.current\.tab !== tab\.id\) \{/u,
  "a new tab keeps the strip in place: the place is read before the swap shortens the page",
);
// A tablet scrolls the page around `.ov-settings__scroll`: the place is kept, and a jump lands under the strip, there.
const settingsPage = client("components/overhaul/SettingsPage.tsx");
assert.match(settingsPage, /function settingsPageScroller\(scrollEl: HTMLElement\): HTMLElement \{/u);
assert.match(settingsPage, /const scroller = settingsPageScroller\(scrollEl\);\s*const top = tabTop\.current\.top;/u);
assert.match(
  settingsPage,
  /:scope > \.ov-settings__scroll > \.ov-settings__tabs/u,
  "a tablet jump allows for the strip",
);
// Fix round 2, Medium 1: a phone section page's sticky title bar counts as pinned, so the first Settings search jump
// lands below it, not under it.
assert.match(settingsPage, /const pinned = pinnedHeight\(scroller\);/u);
assert.match(
  settingsPage,
  /querySelector<HTMLElement>\("\.ovm-drill-page__head"\);\s*return head && head\.offsetParent !== null && getComputedStyle\(head\)\.position === "sticky"/u,
);
// Fix round 2, Medium 2: a window with an opaque background skips the backdrop blur (an upright iPad redrew it on
// every frame of the first Chat settings open).
const { isOpaqueColor } = await import("../../../packages/client/src/lib/opaque-color.js");
for (const opaque of ["rgb(255, 255, 255)", "color(srgb 1 1 1)", "rgba(0, 0, 0, 1)", "oklch(0.2 0.01 250 / 100%)"])
  assert.equal(isOpaqueColor(opaque), true, opaque);
for (const seeThrough of ["rgba(0, 0, 0, 0.8)", "color(srgb 1 1 1 / 0.9)", "transparent", "", "oklch(0.2 0 0 / 50%)"])
  assert.equal(isOpaqueColor(seeThrough), false, seeThrough);
assert.match(client("components/ui/FloatingWindow.tsx"), /toggleAttribute\("data-opaque-bg", isOpaqueColor\(/u);
assert.match(
  read("packages/client/src/styles/globals.css"),
  /\.mari-window\[data-opaque-bg\] \{\s*-webkit-backdrop-filter: none;\s*backdrop-filter: none;/u,
);
// Fix round 2, Low 8: phone Chat settings keeps its small buttons at its labels' size (Memory Recall's "Access memories").
const mobileCss = client("styles/overhaul-mobile.css");
assert.match(
  mobileCss,
  /:root\[data-overhaul="mobile"\] \.ov-cs \.mari-drawer__body \.mari-chrome-control--small:not\(#ovm-x\) \{\s*font-size: max\(0\.6875rem, var\(--mari-min-ui-text, 0px\)\) !important;/u,
);
// Low 9: on a phone the game's text box takes its own row above the buttons (forced stacking under 640 px; the
// stacking itself is driven by hooks/use-composer-stack.ts and checked in chat/composer-placeholder.regression.ts).
assert.match(gameInput, /useComposerStack\(inputBarRef, inputRef, phoneComposer\)/u);
assert.match(gameInput, /useMatchMedia\("\(max-width: 639px\)"\)/u);
// Low 11: wrapped tag rows sit a ×'s tap height (2.75rem) apart: 2rem chips and a 0.75rem row gap.
assert.match(
  mobileCss,
  /\.ov-rail__tags:not\(#ovm-x\) \{\s*align-items: center;[\s\S]{0,260}gap: 0\.75rem 0\.375rem;/u,
);

console.log("panel 4 touch regressions passed");
