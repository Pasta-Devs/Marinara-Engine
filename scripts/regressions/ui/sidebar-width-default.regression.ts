import assert from "node:assert/strict";
import { UI_PERSISTENCE } from "../../../packages/client/src/lib/ui-persistence.js";

// The one desktop sidebar (Library, Chats, docked Chat settings) moved from 320 px to 380 px by default: measured
// with every Chat settings drawer open, 380 is the narrowest width where no button row takes an extra line. A sidebar
// still at the old default was never resized, so it moves too; a width someone picked stays.
const stored = new Map<string, string>([
  [
    UI_PERSISTENCE.name,
    JSON.stringify({
      state: { hasCompletedOnboarding: true, sidebarWidth: 320, rightPanelWidth: 320 },
      version: 105,
    }),
  ],
]);
const originalStorage = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
Object.defineProperty(globalThis, "localStorage", {
  configurable: true,
  value: {
    getItem: (key: string) => stored.get(key) ?? null,
    setItem: (key: string, value: string) => stored.set(key, value),
    removeItem: (key: string) => stored.delete(key),
  },
});

try {
  const { useUIStore, SHARED_SIDEBAR_WIDTH_DEFAULT } = await import("../../../packages/client/src/stores/ui.store.js");
  assert.equal(SHARED_SIDEBAR_WIDTH_DEFAULT, 380);

  const state = useUIStore.getState();
  assert.equal(state.sidebarWidth, 380, "a sidebar left at the old 320 px default moves to the new default");
  assert.equal(state.rightPanelWidth, 380);

  const migrate = useUIStore.persist.getOptions().migrate;
  assert.ok(migrate, "the UI store migrates saved settings");
  const resized = (await migrate({ sidebarWidth: 344, rightPanelWidth: 344 }, 105)) as Record<string, unknown>;
  assert.equal(resized.sidebarWidth, 344, "a width someone picked stays");
  assert.equal(resized.rightPanelWidth, 344);
  const current = (await migrate({ sidebarWidth: 320, rightPanelWidth: 320 }, UI_PERSISTENCE.version)) as Record<
    string,
    unknown
  >;
  assert.equal(current.sidebarWidth, 320, "320 picked after the change is a choice, not the old default");
} finally {
  if (originalStorage) Object.defineProperty(globalThis, "localStorage", originalStorage);
  else Reflect.deleteProperty(globalThis, "localStorage");
}
