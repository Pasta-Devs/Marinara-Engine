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

const {
  useUIStore,
  pickPersistedUIState,
  pickSyncedSettings,
  selectSettingsInView,
  selectSettingsShown,
  SETTINGS_FLOAT_MEDIA,
} = await import("../../../packages/client/src/stores/ui.store.js");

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

// The first Float docks it where the sidebar was, at its width, and frees the sidebar. It has no free place yet, so
// dragged out it becomes a window of its own size instead of a full-height strip.
const sidebarRect = { left: 960, top: 0, width: 320, height: 800 };
ui().setSettingsPresentation("float", sidebarRect);
assert.equal(ui().settingsPresentation, "float");
assert.equal(ui().settingsFloatOpen, true);
assert.equal(ui().settingsFloatZone, "right", "the sidebar was on the right");
assert.equal(ui().settingsFloatDockWidth, 320);
assert.equal(ui().settingsFloatRect, null);
assert.equal(ui().rightPanelOpen, false, "Settings shows in one place: the sidebar closes");
assert.equal(selectSettingsShown(ui()), true, "the float counts as shown");

// Prof. Mari takes the floating window for where you are only while you use it: it stays open beside your work.
ui().setSettingsFloatInUse(true);
assert.equal(selectSettingsInView(ui()), true, "in use, Settings is where you are");
ui().setSettingsFloatInUse(false);
assert.equal(selectSettingsShown(ui()), true);
assert.equal(selectSettingsInView(ui()), false, "clicked elsewhere, she follows you there");
assert.ok(!("settingsFloatInUse" in pickPersistedUIState(ui())), "in use is not saved");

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
// Closed while Characters holds the sidebar, it reopens as the window from any way in.
ui().setSettingsFloatOpen(false);
ui().openRightPanel("settings");
assert.equal(ui().settingsFloatOpen, true, "openRightPanel reopens the float");
assert.equal(ui().rightPanel, "characters");
assert.equal(ui().rightPanelOpen, true, "Characters stays in the sidebar");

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
// A float that fell back to the sidebar on a narrow screen is not restored as the sidebar.
ui().setSettingsPresentation("float");
wide = false;
ui().openRightPanel("settings");
assert.equal(ui().rightPanelOpen, true);
assert.equal(pickPersistedUIState(ui()).rightPanelOpen, false, "Settings comes back as the window, not docked");
wide = true;
ui().closeRightPanel();
ui().openRightPanel("characters");
assert.equal(pickPersistedUIState(ui()).rightPanelOpen, true, "other panels still reopen");

console.log("settings-float regression passed");
