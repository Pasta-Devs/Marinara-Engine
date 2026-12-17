import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

// Back / Forward between places, the tab keys, the edge swipe and pull to refresh (new layout QoL batch, Nov 27),
// and the Settings › Shortcuts lists: every label they show exists in en.json.

const { placeKey, recordPlace, placeKeyStep, tabKeyAction, tabKeyTarget } =
  await import("../../../packages/client/src/lib/navigation-keys.js");
const { edgeSwipeCommits, EDGE_COMMIT_PX } = await import("../../../packages/client/src/lib/edge-swipe-back.js");
const { pullRefreshDistance, PULL_REFRESH_COMMIT_PX } =
  await import("../../../packages/client/src/hooks/use-pull-to-refresh.js");
const { KEYBOARD_SHORTCUT_GROUPS, shortcutGroupsFor, shortcutKeysFor } =
  await import("../../../packages/client/src/lib/keyboard-shortcuts.js");
const { TOUCH_GESTURES } = await import("../../../packages/client/src/lib/touch-gestures.js");

type Tab = { kind: "chat" | "character" | "library"; id: string };
const chat = (id: string): Tab => ({ kind: "chat", id });
const card = (id: string): Tab => ({ kind: "character", id });

// ── Places: a browser-like history ──
{
  let h = { entries: [] as (Tab | null)[], index: -1 };
  const visit = (place: Tab | null) => (h = recordPlace(h.entries, h.index, place));
  visit(null);
  visit(chat("a"));
  visit(card("wren"));
  visit(card("wren")); // the same page again records nothing
  assert.deepEqual(h.entries.map(placeKey), ["home", "chat:a", "character:wren"]);
  assert.equal(h.index, 2);
  // Back twice, then a new visit drops what was ahead.
  h = { ...h, index: 0 };
  visit({ kind: "library", id: "lorebooks" });
  assert.deepEqual(h.entries.map(placeKey), ["home", "library:lorebooks"]);
  assert.equal(h.index, 1);
  // The history keeps the newest 50.
  for (let n = 0; n < 80; n += 1) visit(chat(String(n)));
  assert.equal(h.entries.length, 50);
  assert.equal(h.index, 49);
  assert.equal(placeKey(h.entries[49]!), "chat:79");
}

// ── Back / Forward keys ──
{
  const key = (k: string, mods: Partial<Record<"altKey" | "ctrlKey" | "metaKey" | "shiftKey", boolean>> = {}) => ({
    key: k,
    altKey: false,
    ctrlKey: false,
    metaKey: false,
    shiftKey: false,
    ...mods,
  });
  assert.equal(placeKeyStep(key("ArrowLeft", { altKey: true }), false), -1);
  assert.equal(placeKeyStep(key("ArrowRight", { altKey: true }), false), 1);
  // Alt+Shift+← is the previous tab, not Back.
  assert.equal(placeKeyStep(key("ArrowLeft", { altKey: true, shiftKey: true }), false), 0);
  assert.equal(placeKeyStep(key("ArrowLeft"), false), 0);
  assert.equal(placeKeyStep(key("[", { metaKey: true }), true), -1);
  assert.equal(placeKeyStep(key("]", { metaKey: true }), true), 1);
  // ⌘[ off Apple is not ours (Windows key).
  assert.equal(placeKeyStep(key("[", { metaKey: true }), false), 0);
}

// ── Tab keys ──
{
  const ev = (
    key: string,
    code: string,
    mods: Partial<Record<"altKey" | "ctrlKey" | "metaKey" | "shiftKey", boolean>>,
  ) => ({
    key,
    code,
    altKey: false,
    ctrlKey: false,
    metaKey: false,
    shiftKey: false,
    ...mods,
  });
  assert.deepEqual(tabKeyAction(ev("PageUp", "PageUp", { altKey: true })), { kind: "step", step: -1 });
  assert.deepEqual(tabKeyAction(ev("PageDown", "PageDown", { altKey: true })), { kind: "step", step: 1 });
  assert.deepEqual(tabKeyAction(ev("ArrowRight", "ArrowRight", { altKey: true, shiftKey: true })), {
    kind: "step",
    step: 1,
  });
  // Alt+Shift+1 types "!" on most layouts: read from the key's position.
  assert.deepEqual(tabKeyAction(ev("!", "Digit1", { altKey: true, shiftKey: true })), { kind: "jump", position: 1 });
  assert.deepEqual(tabKeyAction(ev("(", "Digit9", { altKey: true, shiftKey: true })), {
    kind: "jump",
    position: "last",
  });
  // Plain Alt+digit stays the browser's (Linux tab switching).
  assert.equal(tabKeyAction(ev("1", "Digit1", { altKey: true })), null);
  // Option+W types ∑ on a Mac: still the close key.
  assert.deepEqual(tabKeyAction(ev("∑", "KeyW", { altKey: true })), { kind: "close" });
  assert.equal(tabKeyAction(ev("w", "KeyW", { ctrlKey: true })), null);
  assert.equal(tabKeyAction(ev("ArrowLeft", "ArrowLeft", { altKey: true })), null);

  const tabs = [chat("a"), card("wren"), chat("b")];
  assert.equal(placeKey(tabKeyTarget(tabs, "chat:a", { kind: "step", step: 1 })), "character:wren");
  assert.equal(placeKey(tabKeyTarget(tabs, "chat:a", { kind: "step", step: -1 })), "chat:b");
  assert.equal(placeKey(tabKeyTarget(tabs, "chat:b", { kind: "step", step: 1 })), "chat:a");
  // From Home (or a Library page, which has no tab), a step starts at an end.
  assert.equal(placeKey(tabKeyTarget(tabs, null, { kind: "step", step: 1 })), "chat:a");
  assert.equal(placeKey(tabKeyTarget(tabs, "library:presets", { kind: "step", step: -1 })), "chat:b");
  assert.equal(placeKey(tabKeyTarget(tabs, null, { kind: "jump", position: 2 })), "character:wren");
  assert.equal(tabKeyTarget(tabs, null, { kind: "jump", position: 5 }), null);
  assert.equal(placeKey(tabKeyTarget(tabs, null, { kind: "jump", position: "last" })), "chat:b");
  assert.equal(tabKeyTarget([], null, { kind: "step", step: 1 }), null);
}

// ── Edge swipe and pull to refresh thresholds ──
assert.equal(edgeSwipeCommits(EDGE_COMMIT_PX, 1000), true);
assert.equal(edgeSwipeCommits(EDGE_COMMIT_PX - 1, 1000), false);
assert.equal(edgeSwipeCommits(40, 50), true, "a quick flick commits a shorter swipe");
assert.equal(edgeSwipeCommits(20, 10), false, "a twitch at the edge is not a swipe");
assert.equal(pullRefreshDistance(-30), 0);
assert.equal(pullRefreshDistance(PULL_REFRESH_COMMIT_PX * 2), PULL_REFRESH_COMMIT_PX);
assert.equal(pullRefreshDistance(10_000), 96);

// ── The lists on Settings › Shortcuts ──
{
  const en = JSON.parse(
    readFileSync(new URL("../../../packages/client/src/localization/locales/en.json", import.meta.url), "utf8"),
  ) as Record<string, string>;
  for (const group of KEYBOARD_SHORTCUT_GROUPS) {
    assert.ok(en[group.titleKey], `missing ${group.titleKey}`);
    for (const shortcut of group.shortcuts) {
      assert.ok(en[shortcut.labelKey], `missing ${shortcut.labelKey}`);
      if (shortcut.overhaulLabelKey) assert.ok(en[shortcut.overhaulLabelKey], `missing ${shortcut.overhaulLabelKey}`);
    }
  }
  for (const gesture of TOUCH_GESTURES) {
    assert.ok(en[gesture.gestureKey], `missing ${gesture.gestureKey}`);
    assert.ok(en[gesture.labelKey], `missing ${gesture.labelKey}`);
  }
  // QC panel 5 p6-16 / p6-17: Escape stops a reply and is listed; the two Up Arrow rows read differently and both
  // dim with the Up Arrow setting they need.
  const composer = KEYBOARD_SHORTCUT_GROUPS.find((group) => group.id === "composer")!.shortcuts;
  assert.ok(
    composer.some((shortcut) => shortcut.labelKey === "shortcuts.composer.stop" && shortcut.keys[0]![0] === "Esc"),
  );
  const upRows = composer.filter((shortcut) => shortcut.labelKey.startsWith("shortcuts.composer.edit"));
  assert.equal(upRows.length, 2);
  assert.notEqual(en[upRows[0]!.labelKey], en[upRows[1]!.labelKey]);
  for (const row of upRows) {
    assert.equal(row.requiresSetting, "editLastMessageOnArrowUp");
    assert.ok(!/\(Up Arrow/.test(en[row.labelKey]!), "no unexplained setting name in brackets");
  }
  // The classic layout's "?" window leaves out the new layout's tab and Back keys.
  assert.ok(!shortcutGroupsFor(false).some((group) => group.id === "navigation"));
  assert.equal(shortcutGroupsFor(true)[0]!.id, "navigation");
  const back = shortcutGroupsFor(true)[0]!.shortcuts[0]!;
  assert.deepEqual(shortcutKeysFor(back, true)[0], ["Mod", "["]);
  assert.deepEqual(shortcutKeysFor(back, false)[0], ["Alt", "←"]);
  // The guide lists every keyboard group.
  const guide = readFileSync(new URL("../../../docs/home/shortcuts-and-gestures.md", import.meta.url), "utf8");
  for (const heading of ["## Going back and forward", "### Moving around", "## Touch gestures"])
    assert.ok(guide.includes(heading), `guide lacks ${heading}`);
}

// ── The desktop tab strip: which tabs fit (QC Nov 28, panel 7 H1/H2) ──
{
  const { countFitting, fitTabStrip } = await import("../../../packages/client/src/lib/tab-strip-fit.js");
  const sizes = [100, 100, 100, 100, 100, 100];
  assert.equal(countFitting(sizes, 2, 408), 4);
  assert.equal(countFitting(sizes, 2, 405), 3);
  // The tab on screen fits in its own place: nothing moves.
  assert.deepEqual(fitTabStrip(sizes, 2, 408, 1), { shown: 4, promoted: false });
  // It is in the overflow: it shows after the first three, and the fourth gives way (the order itself is untouched).
  assert.deepEqual(fitTabStrip(sizes, 2, 408, 5), { shown: 3, promoted: true });
  // A wider tab on screen pushes out as many as it needs.
  assert.deepEqual(fitTabStrip([100, 100, 100, 100, 250], 2, 408, 4), { shown: 1, promoted: true });
  // Nothing fits at all: it stays in the overflow menu rather than going round in circles.
  assert.deepEqual(fitTabStrip(sizes, 2, 50, 3), { shown: 0, promoted: false });
}

// ── The desktop tab strip keeps each tab's width; only the next one in line narrows into the room left (tester, Dec 17) ──
{
  const { fitTabStripWithFill } = await import("../../../packages/client/src/lib/tab-strip-fit.js");
  const sizes = [100, 100, 240, 100, 100];
  const narrowest = [100, 100, 130, 100, 100];
  // Room for two and a narrowed third: the third narrows, nothing else changes, the last two overflow.
  assert.deepEqual(fitTabStripWithFill(sizes, narrowest, 2, 340, 0), { shown: 3, promoted: false, fill: true });
  // Not room for the third even narrowed: it overflows whole and leaves the gap.
  assert.deepEqual(fitTabStripWithFill(sizes, narrowest, 2, 300, 0), { shown: 2, promoted: false, fill: false });
  // A short tab never narrows (its narrowest is its own width).
  assert.deepEqual(fitTabStripWithFill([100, 100, 100], [100, 100, 100], 2, 290, 0), { shown: 2, promoted: false, fill: false });
  // With the tab on screen shown out of its place, the one before it narrows into the room between.
  assert.deepEqual(fitTabStripWithFill(sizes, narrowest, 2, 450, 4), { shown: 3, promoted: true, fill: true });
  // A very narrow window: the first tab narrows rather than going to the overflow menu.
  assert.deepEqual(fitTabStripWithFill([240, 100], [130, 100], 2, 150, 0), { shown: 1, promoted: false, fill: true });
}

// ── QC panel 3: keys while typing, the upright tablet, messages, focus on a new page ──
{
  const { navigationKeyPlan, placeTakesTyping } = await import("../../../packages/client/src/lib/navigation-keys.js");
  const press = (key: string, code: string, mods: Partial<Record<"altKey" | "shiftKey" | "metaKey", boolean>>) => ({
    key,
    code,
    altKey: false,
    ctrlKey: false,
    metaKey: false,
    shiftKey: false,
    ...mods,
  });
  const desk = { apple: false, typing: false, placeHistory: true, backLayers: 0 };
  const nextTab = press("ArrowRight", "ArrowRight", { altKey: true, shiftKey: true });
  // p6-02: the tab keys work from the message box (off a Mac, where Option types symbols).
  assert.deepEqual(navigationKeyPlan(nextTab, { ...desk, typing: true }), {
    kind: "tab",
    action: { kind: "step", step: 1 },
  });
  assert.equal(navigationKeyPlan(nextTab, { ...desk, typing: true, apple: true }), null, "on a Mac they wait");
  const back = press("ArrowLeft", "ArrowLeft", { altKey: true });
  assert.deepEqual(navigationKeyPlan(back, desk), { kind: "place", step: -1 });
  assert.equal(navigationKeyPlan(back, { ...desk, typing: true, apple: true }), null, "⌥← moves by word in a box");
  // p6-11: the phone layout (an upright iPad) has the same tab keys, and its Back closes what is on top.
  const phone = { ...desk, placeHistory: false };
  assert.deepEqual(navigationKeyPlan(back, { ...phone, backLayers: 1 }), { kind: "close-layer" }, "Back pops a layer");
  assert.equal(navigationKeyPlan(back, phone), null, "with nothing open it does nothing");
  assert.equal(
    navigationKeyPlan(press("ArrowRight", "ArrowRight", { altKey: true }), { ...phone, backLayers: 1 }),
    null,
  );
  assert.equal(navigationKeyPlan(nextTab, phone)?.kind, "tab");
  const { tabKeyAction: action } = await import("../../../packages/client/src/lib/navigation-keys.js");
  assert.deepEqual(action({ key: "@", code: "Digit2", altKey: true, shiftKey: true, ctrlKey: false, metaKey: false }), {
    kind: "jump",
    position: 2,
  });
  // QC panel 5 p6-04: Alt+Shift+Page Up / Page Down move the tab; a grouped tab stays in its group, and a loose tab
  // steps over a whole group.
  const { tabMoveIndex } = await import("../../../packages/client/src/lib/navigation-keys.js");
  const pageKey = (key: string, shiftKey: boolean) =>
    action({ key, code: key, altKey: true, shiftKey, ctrlKey: false, metaKey: false });
  assert.deepEqual(pageKey("PageUp", true), { kind: "move", step: -1 });
  assert.deepEqual(pageKey("PageDown", true), { kind: "move", step: 1 });
  assert.deepEqual(pageKey("PageDown", false), { kind: "step", step: 1 });
  const strip = [
    { kind: "chat", id: "a" },
    { kind: "chat", id: "b", group: "g" },
    { kind: "chat", id: "c", group: "g" },
    { kind: "chat", id: "d" },
  ] as never[];
  const { useOverhaulStore } = await import("../../../packages/client/src/stores/overhaul.store.js");
  const moved = (key: string, step: -1 | 1) => {
    useOverhaulStore.setState({ tabs: [...strip] });
    const index = tabMoveIndex(useOverhaulStore.getState().tabs, key, step);
    if (index === null) return null;
    useOverhaulStore.getState().moveTab(key, index);
    return useOverhaulStore
      .getState()
      .tabs.map((tab) => tab.id)
      .join("");
  };
  assert.equal(moved("chat:a", -1), null, "the first tab can't go further left");
  assert.equal(moved("chat:a", 1), "bcad", "a loose tab steps over the whole group");
  assert.equal(moved("chat:d", -1), "adbc", "and back over it the other way");
  assert.equal(moved("chat:b", 1), "acbd", "a grouped tab moves inside its group");
  assert.equal(moved("chat:c", 1), null, "but not out of it");
  assert.equal(moved("chat:d", 1), null, "the last tab can't go further right");
  // QC panel 5 p6-02: a side of a split view passes the window's keys up instead of opening its own Search.
  const { splitPaneForwardsKey } = await import("../../../packages/client/src/lib/navigation-keys.js");
  const keyOf = (key: string, extra: Record<string, unknown> = {}) =>
    ({
      key,
      code: `Key${key.toUpperCase()}`,
      altKey: false,
      ctrlKey: false,
      metaKey: false,
      shiftKey: false,
      ...extra,
    }) as never;
  const pc = { apple: false, typing: false };
  assert.equal(splitPaneForwardsKey(keyOf("k", { ctrlKey: true }), pc), true, "Ctrl+K goes to the window");
  assert.equal(splitPaneForwardsKey(keyOf("j", { ctrlKey: true }), pc), true, "Ctrl+J too");
  assert.equal(splitPaneForwardsKey(keyOf("k", { metaKey: true }), { apple: true, typing: true }), true, "⌘K on a Mac");
  assert.equal(
    splitPaneForwardsKey(keyOf("w", { altKey: true, code: "KeyW" }), pc),
    true,
    "Alt+W closes the window's tab",
  );
  assert.equal(splitPaneForwardsKey(keyOf("PageDown", { altKey: true, code: "PageDown" }), pc), true, "Alt+Page Down");
  assert.equal(splitPaneForwardsKey(keyOf("ArrowLeft", { altKey: true, code: "ArrowLeft" }), pc), true, "Back");
  assert.equal(
    splitPaneForwardsKey(keyOf("ArrowLeft", { altKey: true, code: "ArrowLeft" }), { apple: true, typing: true }),
    false,
    "on a Mac, Option+arrows in a box stay the box's",
  );
  assert.equal(splitPaneForwardsKey(keyOf("a"), { apple: false, typing: true }), false, "typing stays in the side");
  assert.equal(splitPaneForwardsKey(keyOf("Escape", { code: "Escape" }), pc), false, "Escape stays in the side");
  // p6-06: moving between messages and regenerating.
  const { messageKeyStep, isRegenerateKey, messageStepTarget } =
    await import("../../../packages/client/src/lib/message-keys.js");
  const key = (k: string, extra: Partial<KeyboardEvent> = {}) =>
    ({ key: k, altKey: false, ctrlKey: false, metaKey: false, shiftKey: false, ...extra }) as KeyboardEvent;
  assert.equal(messageKeyStep(key("ArrowUp")), -1);
  assert.equal(messageKeyStep(key("ArrowDown")), 1);
  assert.equal(messageKeyStep(key("End")), "last");
  assert.equal(messageKeyStep(key("ArrowUp", { shiftKey: true })), null, "Shift+↑ keeps selecting text");
  assert.equal(messageStepTarget(5, 0, -1), null, "↑ on the first message lets the page scroll");
  assert.equal(messageStepTarget(5, 2, 1), 3);
  assert.equal(messageStepTarget(5, 2, "first"), 0);
  assert.ok(isRegenerateKey({ ...key("®", { altKey: true }), code: "KeyR" } as KeyboardEvent), "⌥R by position");
  assert.ok(!isRegenerateKey({ ...key("r", { altKey: true, ctrlKey: true }), code: "KeyR" } as KeyboardEvent));
  const shortcuts = KEYBOARD_SHORTCUT_GROUPS.flatMap((group) => group.shortcuts.map((shortcut) => shortcut.labelKey));
  for (const label of ["shortcuts.messages.move", "shortcuts.messages.firstLast", "shortcuts.messages.regenerate"])
    assert.ok(shortcuts.includes(label), `Shortcuts page lists ${label}`);
  // p6-05 / p7-08 / p6-12: a page that opens takes the focus; from the keyboard a chat's (or Mari's) message box does.
  assert.equal(placeTakesTyping(chat("a")), true);
  assert.equal(placeTakesTyping({ kind: "mari", id: "mari" } as never), true);
  assert.equal(placeTakesTyping(card("wren")), false);
  assert.equal(placeTakesTyping(null), false, "Home takes its heading");
  const en = JSON.parse(
    readFileSync(new URL("../../../packages/client/src/localization/locales/en.json", import.meta.url), "utf8"),
  ) as Record<string, string>;
  assert.ok(en["ui.overhaul.oveditorhead.editingHeading"], "an editor's page heading names it");
}

console.log("navigation keys: ok");
