import assert from "node:assert/strict";

// Owner's call on QC panel 7 (p2-06): editors that open inside a Library section's page (Regex scripts, Connections,
// Agents) keep unsaved edits in the section's tab, like the Character editor keeps them in its own tab. Leaving the
// item (another item, another section) parks the edits without asking, pins the section tab so its pencil shows, and
// the tab reports the waiting item. A new item ("__new__") has no saved copy to restore onto, so it still asks.

const stored = new Map<string, string>();
const storage = {
  getItem: (key: string) => stored.get(key) ?? null,
  setItem: (key: string, value: string) => stored.set(key, value),
  removeItem: (key: string) => stored.delete(key),
};
class FakeElement {}
class FakeField extends FakeElement {}
Object.defineProperty(globalThis, "localStorage", { configurable: true, value: storage });
Object.defineProperty(globalThis, "HTMLElement", { configurable: true, value: FakeElement });
Object.defineProperty(globalThis, "HTMLInputElement", { configurable: true, value: FakeField });
Object.defineProperty(globalThis, "HTMLTextAreaElement", { configurable: true, value: FakeField });

const { registerEditorLeave, useParkedDraftsStore } =
  await import("../../../packages/client/src/hooks/use-editor-leave-save.js");
const { deferEditorLeave, parkedKeysForTab, sectionTabForEditorKey, tabHoldsEditors, openSectionEditorKey } =
  await import("../../../packages/client/src/lib/editor-leave.js");
const { useOverhaulStore } = await import("../../../packages/client/src/stores/overhaul.store.js");
const { useDialogStore } = await import("../../../packages/client/src/stores/dialog.store.js");
Object.defineProperty(globalThis, "document", { configurable: true, value: { activeElement: null } });

useOverhaulStore.setState({ enabled: true, tabs: [] });

const editor = (dirty: boolean) => ({
  current: { dirty, busy: false, t: (text: string) => text, save: async () => true },
});
const draft = { current: { ready: true, get: () => ({ name: "edited" }), restore: () => undefined } };

// The section tab each section editor belongs to; item editors with their own tab have none.
assert.deepEqual(sectionTabForEditorKey("regexDetailId:A"), { kind: "library", id: "regex" });
assert.deepEqual(sectionTabForEditorKey("connectionDetailId:c1"), { kind: "library", id: "connections" });
assert.deepEqual(sectionTabForEditorKey("agentDetailId:x"), { kind: "library", id: "agents" });
assert.equal(sectionTabForEditorKey("regexDetailId:__new__"), null);
assert.equal(sectionTabForEditorKey("characterDetailId:A"), null);
assert.equal(tabHoldsEditors({ kind: "library", id: "regex" }), true);
assert.equal(tabHoldsEditors({ kind: "library", id: "characters" }), false);
assert.equal(openSectionEditorKey({ kind: "library", id: "regex" }, { regexDetailId: "A" }), "regexDetailId:A");

// Switching from script A (edited) to script B: no question, A's edits wait in the Regex scripts tab.
{
  const unregister = registerEditorLeave("regexDetailId:A", editor(true), draft, null);
  let moved = false;
  const held = deferEditorLeave({ regexDetailId: "A" }, { regexDetailId: "B" }, () => {
    moved = true;
  });
  assert.equal(held, false, "the move goes ahead at once");
  assert.equal(moved, false, "deferEditorLeave leaves the move to its caller");
  assert.equal(useDialogStore.getState().dialog, null, "nothing asks");
  assert.deepEqual(useParkedDraftsStore.getState().keys, ["regexDetailId:A"]);
  assert.ok(stored.get("marinara-editor-draft:regexDetailId:A")?.includes("edited"), "the edits are kept");
  assert.ok(
    useOverhaulStore.getState().tabs.some((tab) => tab.kind === "library" && tab.id === "regex"),
    "the section tab is pinned so its pencil shows",
  );
  assert.deepEqual(parkedKeysForTab({ kind: "library", id: "regex" }, useParkedDraftsStore.getState().keys), [
    "regexDetailId:A",
  ]);
  assert.deepEqual(parkedKeysForTab({ kind: "library", id: "agents" }, useParkedDraftsStore.getState().keys), []);
  unregister();
}

// A new script has nothing to restore onto: leaving it still asks.
{
  const unregister = registerEditorLeave("regexDetailId:__new__", editor(true), draft, null);
  const held = deferEditorLeave({ regexDetailId: "__new__" }, { regexDetailId: null }, () => undefined);
  assert.equal(held, true, "the move waits for an answer");
  assert.equal(useDialogStore.getState().dialog?.kind, "choice");
  unregister();
}

console.log("section editor park: ok");
