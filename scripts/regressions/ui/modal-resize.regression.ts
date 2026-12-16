import assert from "node:assert/strict";

// #10903: a question dialog (Configure Preset Variables, Create your persona) resizes from its edges and corners on a
// computer. It stays centred, so it grows on both sides, and its size is remembered on this device per dialog.
const stored = new Map<string, string>();
Object.defineProperty(globalThis, "localStorage", {
  configurable: true,
  value: {
    getItem: (key: string) => stored.get(key) ?? null,
    setItem: (key: string, value: string) => stored.set(key, value),
    removeItem: (key: string) => stored.delete(key),
  },
});

const { useUIStore, pickPersistedUIState } = await import("../../../packages/client/src/stores/ui.store.js");
const { useModalSizesStore, normalizeModalSizes } =
  await import("../../../packages/client/src/stores/modal-sizes.store.js");
const { MODAL_RESIZE_MIN, resizeCenteredModal, resizedModalSize } =
  await import("../../../packages/client/src/lib/modal-resize.js");
const { flowColumns } = await import("../../../packages/client/src/components/ui/card-packing.js");

const START = { width: 800, height: 600 };
const ROOM = { width: 1500, height: 900 };

// Centred: the grabbed edge follows the pointer, so each side moves by the pointer's travel.
{
  assert.deepEqual(resizeCenteredModal(START, "e", 50, 0, ROOM), { width: 900, height: 600 });
  assert.deepEqual(resizeCenteredModal(START, "w", 50, 0, ROOM), { width: 700, height: 600 }, "w grows to the left");
  assert.deepEqual(resizeCenteredModal(START, "s", 0, 40, ROOM), { width: 800, height: 680 });
  assert.deepEqual(resizeCenteredModal(START, "n", 0, 40, ROOM), { width: 800, height: 520 }, "n grows upward");
  assert.deepEqual(resizeCenteredModal(START, "se", 10, 10, ROOM), { width: 820, height: 620 });
  assert.deepEqual(resizeCenteredModal(START, "nw", 10, 10, ROOM), { width: 780, height: 580 });
  assert.deepEqual(resizeCenteredModal(START, "e", 0, 500, ROOM), START, "a side edge leaves the height alone");
}

// Held between the minimum and the room it has.
{
  assert.deepEqual(resizeCenteredModal(START, "se", -1000, -1000, ROOM), MODAL_RESIZE_MIN);
  assert.deepEqual(resizeCenteredModal(START, "se", 1000, 1000, ROOM), ROOM);
  assert.deepEqual(
    resizeCenteredModal(START, "se", 1000, 1000, { width: 100, height: 100 }),
    MODAL_RESIZE_MIN,
    "a screen smaller than the minimum still gets the minimum",
  );
}

// Saved: only the sides the grabbed edge changed, so a side edge leaves the height to the content.
{
  const next = { width: 900, height: 640 };
  assert.deepEqual(resizedModalSize(undefined, "e", next), { width: 900 });
  assert.deepEqual(resizedModalSize(undefined, "s", next), { height: 640 });
  assert.deepEqual(resizedModalSize(undefined, "nw", next), next);
  assert.deepEqual(resizedModalSize({ height: 500 }, "w", next), { width: 900, height: 500 }, "keeps the saved height");
}

// Remembered per dialog under its own storage key, apart from the UI snapshot (#10904): a resize writes only the
// sizes, so an out-of-date tab cannot put its older UI settings back by resizing. null forgets a size.
{
  const sizes = () => useModalSizesStore.getState();
  assert.deepEqual(sizes().sizes, {}, "no size until resized");
  const uiBefore = stored.get("marinara-engine-ui");
  sizes().setModalSize("preset-choices", { width: 900, height: 700 });
  sizes().setModalSize("persona-questions", { width: 1000 });
  assert.deepEqual(JSON.parse(stored.get("marinara-engine-modal-sizes") ?? "{}").state?.sizes, {
    "preset-choices": { width: 900, height: 700 },
    "persona-questions": { width: 1000 },
  });
  assert.equal(stored.get("marinara-engine-ui"), uiBefore, "a resize leaves the UI snapshot alone");
  assert.ok(!("modalSizes" in pickPersistedUIState(useUIStore.getState())), "not part of the UI snapshot");
  sizes().setModalSize("preset-choices", null);
  assert.deepEqual(sizes().sizes, { "persona-questions": { width: 1000 } });
  useUIStore.getState().resetAppearanceSettings();
  assert.deepEqual(sizes().sizes, {}, "Reset appearance forgets them");
}

// A full or blocked storage keeps the size in memory and never stops the caller (a reset, the end of a drag).
{
  const setItem = globalThis.localStorage.setItem;
  globalThis.localStorage.setItem = () => {
    throw new Error("QuotaExceededError");
  };
  try {
    useModalSizesStore.getState().setModalSize("preset-choices", { width: 950 });
    assert.deepEqual(useModalSizesStore.getState().sizes, { "preset-choices": { width: 950 } });
    useModalSizesStore.getState().clearModalSizes();
    assert.deepEqual(useModalSizesStore.getState().sizes, {});
  } finally {
    globalThis.localStorage.setItem = setItem;
  }
}

// Loaded back: a size as it was stored; a malformed one is dropped, so that dialog opens at its default size.
{
  assert.deepEqual(normalizeModalSizes(undefined), {});
  assert.deepEqual(normalizeModalSizes("nope"), {});
  assert.deepEqual(
    normalizeModalSizes({
      good: { width: 900.4, height: 700.6 },
      widthOnly: { width: 900 },
      nan: { width: Number.NaN, height: 600 },
      text: { width: "900", height: 0 },
      empty: null,
    }),
    { good: { width: 900, height: 701 }, widthOnly: { width: 900 }, nan: { height: 600 } },
    "a broken side is dropped, a good one kept",
  );
}

// Two columns in reading order: a lone question stays in the first column instead of leaving it empty (#10904).
{
  assert.deepEqual(flowColumns([]), []);
  assert.deepEqual(flowColumns([120]), [0], "a lone card goes in the first column");
  assert.deepEqual(flowColumns([100, 100]), [0, 1]);
  assert.deepEqual(flowColumns([50, 50, 100]), [0, 0, 1], "the split that keeps the columns most even");
  assert.deepEqual(flowColumns([300, 50, 50]), [0, 1, 1]);
}

console.log("modal-resize regression passed");
