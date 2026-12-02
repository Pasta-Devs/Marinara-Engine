import assert from "node:assert/strict";

// #10124: the connection editor floats on a computer. Its place is saved on this device, one for every connection,
// and with no backdrop anything can leave it, so the editor's leave gate holds a switch to another connection until
// its unsaved-changes warning is answered.
const stored = new Map<string, string>();
Object.defineProperty(globalThis, "localStorage", {
  configurable: true,
  value: {
    getItem: (key: string) => stored.get(key) ?? null,
    setItem: (key: string, value: string) => stored.set(key, value),
    removeItem: (key: string) => stored.delete(key),
  },
});

const { useUIStore, pickPersistedUIState, normalizeConnectionEditorFloat } =
  await import("../../../packages/client/src/stores/ui.store.js");
const { leaveWithoutSaving, registerEditorLeaveHandler } =
  await import("../../../packages/client/src/lib/editor-leave.js");

const ui = () => useUIStore.getState();
const RECT = { left: 240, top: 80, width: 960, height: 720 };

// Its place: none until moved, kept as set, saved with the UI state.
{
  assert.deepEqual(ui().connectionEditorFloat, { rect: null, zone: null, dockWidth: null }, "no place yet");
  ui().setConnectionEditorFloatPlace(RECT, null);
  ui().setConnectionEditorFloatDockWidth(431.6);
  assert.deepEqual(ui().connectionEditorFloat, { rect: RECT, zone: null, dockWidth: 432 });
  ui().setConnectionEditorFloatPlace(RECT, "right");
  assert.equal(ui().connectionEditorFloat.dockWidth, 432, "moving it keeps the dock width");
  ui().setConnectionEditorFloatDockWidth(Number.NaN);
  assert.equal(ui().connectionEditorFloat.dockWidth, null, "a broken width is no width");
  assert.deepEqual(pickPersistedUIState(ui()).connectionEditorFloat, { rect: RECT, zone: "right", dockWidth: null });
}

// Loaded back: a saved place as it was; anything malformed opens where a first window does.
{
  const saved = { rect: RECT, zone: "max", dockWidth: 400 };
  assert.deepEqual(normalizeConnectionEditorFloat(saved), saved);
  assert.deepEqual(normalizeConnectionEditorFloat(null), { rect: null, zone: null, dockWidth: null });
  assert.deepEqual(normalizeConnectionEditorFloat("left"), { rect: null, zone: null, dockWidth: null });
  assert.deepEqual(
    normalizeConnectionEditorFloat({ rect: { left: 1, top: "2", width: 3, height: 4 }, zone: "middle", dockWidth: -5 }),
    { rect: null, zone: null, dockWidth: null },
  );
}

// Opened over the Connections window, it goes beside it: where it fits at its own width (the right first), else the
// side with more room, narrowed; not over it, or no room for its minimum: it stays.
{
  const { placeBeside } = await import("../../../packages/client/src/lib/snap-dock-layout.js");
  const view = { width: 1600, height: 1000, top: 51 };
  const limits = { minWidth: 360, minHeight: 320 };
  const editor = { left: 290, top: 63, width: 600, height: 816 };
  const leftList = { left: 40, top: 80, width: 500, height: 700 };
  assert.deepEqual(placeBeside(editor, leftList, view, limits), { left: 552, top: 63, width: 600, height: 816 });
  const rightList = { left: 800, top: 80, width: 560, height: 700 };
  assert.deepEqual(placeBeside(editor, rightList, view, limits), { left: 188, top: 63, width: 600, height: 816 });
  const centred = { left: 511, top: 233, width: 918, height: 748 };
  assert.deepEqual(
    placeBeside({ ...editor, width: 1020 }, centred, view, limits),
    { left: 12, top: 63, width: 487, height: 816 },
    "neither side fits it: the wider room, narrowed",
  );
  assert.equal(placeBeside(editor, { ...leftList, left: 1200, width: 300 }, view, limits), null, "not over it");
  assert.equal(
    placeBeside(editor, { left: 300, top: 80, width: 1000, height: 700 }, view, limits),
    null,
    "no room on either side: it opens on top",
  );
}

// The leave gate, registered the way the editor does: with unsaved changes, picking another connection in the list
// is held until Discard (leaveWithoutSaving) makes it; without changes it switches at once.
{
  let dirty = true;
  let held: (() => void) | null = null;
  ui().openConnectionDetail("a");
  const unregister = registerEditorLeaveHandler({
    key: "connectionDetailId:a",
    request: (proceed) => {
      if (!dirty) return false;
      held = proceed;
      return true;
    },
  });
  ui().openConnectionDetail("b");
  assert.equal(ui().connectionDetailId, "a", "held while the warning asks");
  assert.ok(held, "the switch waits for the answer");
  leaveWithoutSaving(held!);
  assert.equal(ui().connectionDetailId, "b", "Discard makes the switch");

  ui().openConnectionDetail("a");
  dirty = false;
  ui().openConnectionDetail("b");
  assert.equal(ui().connectionDetailId, "b", "no changes: it switches at once");
  unregister();
  ui().closeConnectionDetail();
}

console.log("connection-editor-float regression passed");
