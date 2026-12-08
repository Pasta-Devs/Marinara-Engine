import assert from "node:assert/strict";

// Closing a dirty editor's tab asks Save and close / Don't save / Keep editing. "Save and close" saves, then carries out the
// close, which moves on to the neighbouring tab. That move must go through, even though the editor was busy saving a
// moment ago: it used to stop with "Please wait for the current editor operation to finish" and leave the closed tab's
// editor on screen with no tab active.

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

const { registerEditorLeave } = await import("../../../packages/client/src/hooks/use-editor-leave-save.js");
const { requestEditorClose, deferEditorLeave } = await import("../../../packages/client/src/lib/editor-leave.js");
const { resolveActiveDialog } = await import("../../../packages/client/src/lib/app-dialogs.js");
const { useDialogStore } = await import("../../../packages/client/src/stores/dialog.store.js");
// Set after the imports, so the toast library loads without a page to add its styles to. Nothing is focused.
Object.defineProperty(globalThis, "document", { configurable: true, value: { activeElement: null } });

const settle = () => new Promise((resolve) => setTimeout(resolve, 0));
const key = "characterDetailId:A";

for (const choice of ["save", "discard"] as const) {
  let saves = 0;
  // The save mutation's busy flag is still set when the save resolves: the editor has not re-rendered yet.
  const latest = {
    current: {
      dirty: true,
      busy: false,
      t: (text: string) => text,
      save: async () => {
        saves += 1;
        latest.current = { ...latest.current, busy: true };
        return true;
      },
    },
  };
  const unregister = registerEditorLeave(key, latest, { current: undefined }, null);

  let movedTo: string | null = null;
  // The tab close: the tab goes, then the neighbouring tab opens, which routes away from this editor.
  const close = () => {
    const routedAway = deferEditorLeave({ characterDetailId: "A" }, { characterDetailId: "B" }, () => {
      movedTo = "B";
    });
    if (!routedAway) movedTo = "B";
  };
  assert.equal(requestEditorClose(key, close, true), true, "a dirty editor asks before its tab closes");
  const dialog = useDialogStore.getState().dialog;
  assert.equal(dialog?.kind, "choice");
  // Closing the tab names the save choice for what it does: "Save and close", first in the row.
  assert.equal(dialog?.kind === "choice" ? dialog.choices[0]?.label : null, "editor.leave.saveAndClose");
  resolveActiveDialog(choice);
  await settle();
  await settle();
  assert.equal(saves, choice === "save" ? 1 : 0);
  assert.equal(movedTo, "B", `"${choice}" closes the tab and shows its neighbour`);
  unregister();
}

// "Keep editing" still keeps the tab and the editor.
{
  const latest = {
    current: { dirty: true, busy: false, t: (text: string) => text, save: async () => true },
  };
  const unregister = registerEditorLeave(key, latest, { current: undefined }, null);
  let closed = false;
  requestEditorClose(key, () => {
    closed = true;
  });
  // Leaving some other way (a crumb, Back) keeps "Save and continue".
  const dialog = useDialogStore.getState().dialog;
  assert.equal(
    dialog?.kind === "choice" ? dialog.choices[0]?.label : null,
    "connections.accounts.editor.saveAndContinue",
  );
  resolveActiveDialog(null);
  await settle();
  assert.equal(closed, false, "Keep editing leaves the tab open");
  unregister();
}

// QC panel 6 p6-03: asking blurs the field being typed in (so its autosave commits); "Keep editing" puts focus back
// there, instead of leaving it to fall to the page's hidden title.
{
  const latest = {
    current: { dirty: true, busy: false, t: (text: string) => text, save: async () => true },
  };
  const unregister = registerEditorLeave(key, latest, { current: undefined }, null);
  const calls: string[] = [];
  const field = Object.assign(new FakeField(), {
    isConnected: true,
    blur: () => {
      calls.push("blur");
      (document as { activeElement: unknown }).activeElement = null;
    },
    focus: () => {
      calls.push("focus");
      (document as { activeElement: unknown }).activeElement = field;
    },
  });
  (document as { activeElement: unknown }).activeElement = field;
  requestEditorClose(key, () => {});
  assert.deepEqual(calls, ["blur"], "asking commits the field first");
  resolveActiveDialog(null);
  await settle();
  assert.deepEqual(calls, ["blur", "focus"], "Keep editing returns to the field");
  assert.equal(document.activeElement, field);
  unregister();
}
