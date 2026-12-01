import assert from "node:assert/strict";

// #10004: Settings can float like Prof. Mari's window on a computer. Every way into Settings goes through
// openRightPanel / toggleRightPanel, so the store routes "settings" to the float there, and only there.
const stored = new Map<string, string>();
Object.defineProperty(globalThis, "localStorage", {
  configurable: true,
  value: {
    getItem: (key: string) => stored.get(key) ?? null,
    setItem: (key: string, value: string) => stored.set(key, value),
    removeItem: (key: string) => stored.delete(key),
  },
});

const { useUIStore, pickPersistedUIState, pickSyncedSettings, selectSettingsShown, SETTINGS_FLOAT_MEDIA } =
  await import("../../../packages/client/src/stores/ui.store.js");

// A computer-sized screen until `wide` says otherwise; only the float's media query answers to it.
let wide = true;
Object.defineProperty(globalThis, "window", {
  configurable: true,
  value: {
    innerWidth: 1280,
    innerHeight: 800,
    matchMedia: (query: string) => ({
      matches: query === SETTINGS_FLOAT_MEDIA ? wide : false,
      addEventListener() {},
      removeEventListener() {},
    }),
  },
});

const ui = () => useUIStore.getState();

// The sidebar stays the default.
assert.equal(ui().settingsPresentation, "sidebar");
ui().openRightPanel("settings");
assert.equal(ui().rightPanelOpen, true);
assert.equal(ui().rightPanel, "settings");
assert.equal(ui().settingsFloatOpen, false);
assert.equal(selectSettingsShown(ui()), true, "Settings in the sidebar counts as shown");

// Float lifts it out where the sidebar was, and frees the sidebar.
const sidebarRect = { left: 960, top: 0, width: 320, height: 800 };
ui().setSettingsPresentation("float", sidebarRect);
assert.equal(ui().settingsPresentation, "float");
assert.equal(ui().settingsFloatOpen, true);
assert.deepEqual(ui().settingsFloatRect, sidebarRect, "the first float starts at the sidebar's own rect");
assert.equal(ui().settingsFloatZone, null);
assert.equal(ui().rightPanelOpen, false, "Settings shows in one place: the sidebar closes");
assert.equal(selectSettingsShown(ui()), true, "the float counts as shown");

// The Settings icon toggles the float; the sidebar is free for another panel meanwhile.
ui().toggleRightPanel("settings");
assert.equal(ui().settingsFloatOpen, false);
assert.equal(ui().rightPanelOpen, false, "closing the float leaves the sidebar alone");
assert.equal(selectSettingsShown(ui()), false);
ui().openRightPanel("characters");
ui().toggleRightPanel("settings");
assert.equal(ui().settingsFloatOpen, true, "it reopens as it was closed");
assert.equal(ui().rightPanel, "characters", "another panel keeps the sidebar while Settings floats");
assert.equal(ui().rightPanelOpen, true);
ui().openRightPanel("settings");
assert.equal(ui().rightPanel, "characters", "opening Settings while it floats never puts it in the sidebar");

// Later floats open where it was left, not at the sidebar again.
ui().setSettingsFloatPlace({ left: 100, top: 80, width: 900, height: 600 }, "right");
ui().setSettingsFloatDockWidth(480.4);
assert.equal(ui().settingsFloatDockWidth, 480);
ui().setSettingsPresentation("float", sidebarRect);
assert.deepEqual(ui().settingsFloatRect, { left: 100, top: 80, width: 900, height: 600 });
assert.equal(ui().settingsFloatZone, "right");

// Narrower than a computer, Settings opens in the sidebar whatever the saved choice.
wide = false;
ui().closeRightPanel();
ui().setSettingsFloatOpen(false);
ui().openRightPanel("settings");
assert.equal(ui().rightPanel, "settings");
assert.equal(ui().rightPanelOpen, true);
assert.equal(ui().settingsFloatOpen, false);
assert.equal(ui().settingsPresentation, "float", "the saved choice survives for the next wide screen");
wide = true;

// Dock back returns it to the sidebar.
ui().closeRightPanel();
ui().toggleRightPanel("settings");
assert.equal(ui().settingsFloatOpen, true);
ui().setSettingsPresentation("sidebar");
assert.equal(ui().settingsPresentation, "sidebar");
assert.equal(ui().settingsFloatOpen, false);
assert.equal(ui().rightPanelOpen, true);
assert.equal(ui().rightPanel, "settings");

// Reset appearance puts a floating Settings back into the sidebar, like Mari, and keeps an open one on screen.
ui().setSettingsPresentation("float", { left: 40, top: 40, width: 800, height: 600 });
assert.equal(ui().settingsFloatOpen, true);
ui().resetAppearanceSettings();
assert.equal(ui().settingsPresentation, "sidebar");
assert.equal(ui().settingsFloatRect, null);
assert.equal(ui().settingsFloatOpen, false);
assert.equal(ui().rightPanelOpen, true, "the open Settings moves into the sidebar instead of vanishing");
assert.equal(ui().rightPanel, "settings");
ui().closeRightPanel();
ui().setSettingsPresentation("float");
ui().setSettingsFloatOpen(false);
ui().resetAppearanceSettings();
assert.equal(ui().settingsPresentation, "sidebar");
assert.equal(ui().rightPanelOpen, false, "a closed float stays closed");

// The window's place belongs to this screen: saved locally, never synced; open/closed is not saved at all.
const persisted = pickPersistedUIState(ui());
const synced = pickSyncedSettings(ui()) as Record<string, unknown>;
for (const key of ["settingsPresentation", "settingsFloatRect", "settingsFloatZone", "settingsFloatDockWidth"]) {
  assert.ok(key in persisted, `${key} is saved on this device`);
  assert.ok(!(key in synced), `${key} belongs to this screen and must not sync`);
}
assert.ok(!("settingsFloatOpen" in persisted), "whether the float is open is not saved");

console.log("settings-float regression passed");
