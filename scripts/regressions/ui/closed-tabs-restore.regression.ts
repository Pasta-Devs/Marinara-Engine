import assert from "node:assert/strict";

// "Close other tabs" closes the tabs one by one and remembers each where it stood at that moment. Reopening
// (Ctrl+Shift+T, the tab menu) takes the most recent first, so every tab goes back into the strip exactly as it
// was when it closed: after reopening them all, the strip, its groups and the order are the same as before.
const memory = new Map<string, string>();
Object.defineProperty(globalThis, "localStorage", {
  configurable: true,
  value: {
    getItem: (key: string) => memory.get(key) ?? null,
    setItem: (key: string, value: string) => memory.set(key, value),
    removeItem: (key: string) => memory.delete(key),
  },
});
const warn = console.warn;
console.warn = () => {};
const { useOverhaulStore } = await import("../../../packages/client/src/stores/overhaul.store.js");
type Tab = ReturnType<typeof useOverhaulStore.getState>["tabs"][number];
const store = () => useOverhaulStore.getState();
const strip = () => store().tabs.map((tab: Tab) => `${tab.id}${tab.group ? `@${tab.group}` : ""}`);

try {
  for (const keep of ["a", "k", "d", "f"]) {
    const tabs = ["a", "b", "k", "c", "d", "f"].map(
      (id, index) => ({ kind: "chat", id, ...(index >= 3 && { group: "g1" }) }) as Tab,
    );
    useOverhaulStore.setState({ tabs, tabGroups: { g1: { name: "Work" } }, closedTabs: [] });
    const before = strip();
    // As DesktopTabStrip's closeOtherTabs does.
    for (const tab of store().tabs) {
      if (tab.id === keep) continue;
      store().rememberClosedTab(tab);
      store().closeTab(tab);
    }
    assert.deepEqual(
      store().tabs.map((tab: Tab) => tab.id),
      [keep],
    );
    for (let closed = store().takeClosedTab(); closed; closed = store().takeClosedTab()) {
      store().restoreClosedTab(closed);
    }
    assert.deepEqual(strip(), before, `reopening every tab closed around "${keep}" restores the strip as it was`);
    assert.equal(store().tabGroups.g1?.name, "Work", "a group that closed with its tabs comes back under its name");
  }
  // Phones and tablets: the All Tabs Undo takes back exactly the tab it closed, even after other closes (QC panel 3, p6-10).
  useOverhaulStore.setState({ tabs: [], tabGroups: {}, closedTabs: [] });
  for (const id of ["x", "y", "z"]) store().touchTab({ kind: "chat", id } as Tab);
  const [x, y] = store().tabs;
  store().rememberClosedTab(x!);
  store().closeTab(x!);
  store().rememberClosedTab(y!);
  store().closeTab(y!);
  const undone = store().takeClosedTab("chat:x");
  assert.equal(undone?.id, "x", "the Undo takes the tab it was offered for, not the newest closed one");
  store().restoreClosedTab(undone!);
  assert.deepEqual(
    store().tabs.map((tab: Tab) => tab.id),
    ["x", "z"],
    "it goes back where it was",
  );
  assert.deepEqual(
    store().closedTabs.map((tab: Tab) => tab.id),
    ["y"],
    "the other closed tab can still be reopened",
  );
  assert.equal(store().takeClosedTab("chat:x"), null, "a second Undo does nothing");
} finally {
  console.warn = warn;
}

{
  const { readFileSync } = await import("node:fs");
  const mobile = readFileSync(
    new URL("../../../packages/client/src/components/overhaul/MobileTopBar.tsx", import.meta.url),
    "utf8",
  );
  assert.match(
    mobile,
    /closeTabAndMove\(tab, tabs, currentKey, \(\) => offerReopenClosedTab\(tab\)\)/u,
    "closing a tab in All Tabs offers Undo",
  );
}

console.log("closed tabs restore regression passed");
