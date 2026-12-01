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
  selectPanelFloat,
  selectFloatInFront,
  selectFloatZIndex,
  FLOAT_PANEL_IDS,
  selectPanelFloatOpen,
  selectPanelInView,
  selectPanelInSidebar,
  selectPanelShown,
  selectSettingsInView,
  selectSettingsShown,
  PANEL_FLOAT_MEDIA,
} = await import("../../../packages/client/src/stores/ui.store.js");
const { UI_PERSISTENCE } = await import("../../../packages/client/src/lib/ui-persistence.js");

// A computer-sized screen until `wide` says otherwise; only the float's media query answers to it.
let wide = true;
Object.defineProperty(globalThis, "window", {
  configurable: true,
  value: {
    innerWidth: 1280,
    innerHeight: 800,
    matchMedia: (query: string) => ({
      matches: query === PANEL_FLOAT_MEDIA ? wide : false,
      addEventListener() {},
      removeEventListener() {},
    }),
  },
});

const ui = () => useUIStore.getState();
// #10021: Settings' place lives in the panels' record now; these read the same values the old flat fields held.
const settings = () => selectPanelFloat(ui(), "settings");
const settingsOpen = () => selectPanelFloatOpen(ui(), "settings");

// The sidebar stays the default.
assert.equal(settings().presentation, "sidebar");
ui().openRightPanel("settings");
assert.equal(ui().rightPanelOpen, true);
assert.equal(ui().rightPanel, "settings");
assert.equal(settingsOpen(), false);
assert.equal(selectSettingsShown(ui()), true, "Settings in the sidebar counts as shown");

// The first Float docks it where the sidebar was, at its width, and frees the sidebar. It has no free place yet, so
// dragged out it becomes a window of its own size instead of a full-height strip.
const sidebarRect = { left: 960, top: 0, width: 320, height: 800 };
ui().setSettingsPresentation("float", sidebarRect);
assert.equal(settings().presentation, "float");
assert.equal(settingsOpen(), true);
assert.equal(settings().zone, "right", "the sidebar was on the right");
assert.equal(settings().dockWidth, 320);
assert.equal(settings().rect, null);
assert.equal(ui().rightPanelOpen, false, "Settings shows in one place: the sidebar closes");
assert.equal(selectSettingsShown(ui()), true, "the float counts as shown");

// Prof. Mari takes the floating window for where you are only while you use it: it stays open beside your work.
ui().setSettingsFloatInUse(true);
assert.equal(selectSettingsInView(ui()), true, "in use, Settings is where you are");
ui().setSettingsFloatInUse(false);
assert.equal(selectSettingsShown(ui()), true);
assert.equal(selectSettingsInView(ui()), false, "clicked elsewhere, she follows you there");
assert.ok(!("floatInUse" in pickPersistedUIState(ui())), "in use is not saved");
// #10021: in use is one floating panel at a time, by id; the sidebar's panel counts while it shows.
ui().setFloatInUse("settings", true);
assert.equal(selectFloatInFront(ui()), "settings");
assert.equal(selectPanelInView(ui(), "settings"), true);
ui().setSettingsFloatOpen(false);
assert.equal(selectFloatInFront(ui()), null, "a closed window is not in front, whatever was pressed last");
ui().setSettingsFloatOpen(true);
ui().setFloatInUse("settings", false);
assert.equal(selectFloatInFront(ui()), null);

// The Settings icon toggles the float; the sidebar is free for another panel meanwhile.
ui().toggleRightPanel("settings");
assert.equal(settingsOpen(), false);
assert.equal(ui().rightPanelOpen, false, "closing the float leaves the sidebar alone");
assert.equal(selectSettingsShown(ui()), false);
ui().openRightPanel("characters");
ui().toggleRightPanel("settings");
assert.equal(settingsOpen(), true, "it reopens as it was closed");
assert.equal(ui().rightPanel, "characters", "another panel keeps the sidebar while Settings floats");
assert.equal(ui().rightPanelOpen, true);
ui().openRightPanel("settings");
assert.equal(ui().rightPanel, "characters", "opening Settings while it floats never puts it in the sidebar");
// Closed while Characters holds the sidebar, it reopens as the window from any way in.
ui().setSettingsFloatOpen(false);
ui().openRightPanel("settings");
assert.equal(settingsOpen(), true, "openRightPanel reopens the float");
assert.equal(ui().rightPanel, "characters");
assert.equal(ui().rightPanelOpen, true, "Characters stays in the sidebar");

// Later floats open where it was left, not at the sidebar again.
ui().setPanelFloatPlace("settings", { left: 100, top: 80, width: 900, height: 600 }, "right");
ui().setPanelFloatDockWidth("settings", 480.4);
assert.equal(settings().dockWidth, 480);
ui().setSettingsPresentation("float", sidebarRect);
assert.deepEqual(settings().rect, { left: 100, top: 80, width: 900, height: 600 });
assert.equal(settings().zone, "right");

// Narrower than a computer, Settings opens in the sidebar whatever the saved choice.
wide = false;
ui().closeRightPanel();
ui().setSettingsFloatOpen(false);
ui().openRightPanel("settings");
assert.equal(ui().rightPanel, "settings");
assert.equal(ui().rightPanelOpen, true);
assert.equal(settingsOpen(), false);
assert.equal(settings().presentation, "float", "the saved choice survives for the next wide screen");
wide = true;

// Dock back returns it to the sidebar.
ui().closeRightPanel();
ui().toggleRightPanel("settings");
assert.equal(settingsOpen(), true);
ui().setSettingsPresentation("sidebar");
assert.equal(settings().presentation, "sidebar");
assert.equal(settingsOpen(), false);
assert.equal(ui().rightPanelOpen, true);
assert.equal(ui().rightPanel, "settings");

// Reset appearance puts a floating Settings back into the sidebar, like Mari, and keeps an open one on screen.
ui().setSettingsPresentation("float", { left: 40, top: 40, width: 800, height: 600 });
assert.equal(settingsOpen(), true);
ui().resetAppearanceSettings();
assert.equal(settings().presentation, "sidebar");
assert.equal(settings().rect, null);
assert.equal(settingsOpen(), false);
assert.equal(ui().rightPanelOpen, true, "the open Settings moves into the sidebar instead of vanishing");
assert.equal(ui().rightPanel, "settings");
ui().closeRightPanel();
ui().setSettingsPresentation("float");
ui().setSettingsFloatOpen(false);
ui().resetAppearanceSettings();
assert.equal(settings().presentation, "sidebar");
assert.equal(ui().rightPanelOpen, false, "a closed float stays closed");

// #10024: several panels float. One panel per snap zone: an open panel already in the zone leaves it for its free
// place; a closed one keeps its saved zone. Pressed or opened, a window comes to the front.
const presets = () => selectPanelFloat(ui(), "presets");
const characters = () => selectPanelFloat(ui(), "characters");
const lorebooks = () => selectPanelFloat(ui(), "lorebooks");
ui().setPanelPresentation("presets", "float", { left: 300, top: 200, width: 700, height: 600 });
ui().setPanelFloatPlace("presets", { left: 300, top: 200, width: 700, height: 600 }, "right");
ui().setPanelPresentation("lorebooks", "float", { left: 40, top: 40, width: 600, height: 500 });
ui().setPanelFloatPlace("lorebooks", { left: 40, top: 40, width: 600, height: 500 }, "right");
ui().setPanelFloatOpen("lorebooks", false);
ui().setPanelPresentation("characters", "float", { left: 120, top: 80, width: 900, height: 700 });
ui().setPanelFloatPlace("characters", { left: 120, top: 80, width: 900, height: 700 }, "right");
ui().vacatePanelFloatZone("characters", "right");
assert.equal(characters().zone, "right", "the panel that showed in the zone keeps it");
assert.equal(presets().zone, null, "the open panel already there leaves it");
assert.deepEqual(presets().rect, { left: 300, top: 200, width: 700, height: 600 }, "for its own free place");
assert.equal(presets().presentation, "float", "and stays floating");
assert.equal(lorebooks().zone, "right", "a closed panel keeps its saved zone until it opens");
ui().vacatePanelFloatZone("characters", "max");
assert.equal(characters().zone, "right", "another zone leaves the others alone");

assert.equal(
  selectFloatZIndex(ui(), "characters", 70),
  70 - FLOAT_PANEL_IDS.length - 1,
  "docked, it sits below every free window (#10047)",
);
assert.ok(70 - FLOAT_PANEL_IDS.length - 1 > 50, "and still above the phone sheets and backdrops (#10065)");
useUIStore.setState((s) => ({
  panelFloats: { ...s.panelFloats, characters: { ...s.panelFloats.characters!, zone: null } },
}));
ui().setFloatInUse("presets", true);
ui().setFloatInUse("characters", true);
assert.equal(selectFloatZIndex(ui(), "characters", 70), 70, "the last one used is in front");
assert.equal(selectFloatZIndex(ui(), "presets", 70), 69, "the one before sits a step behind");
ui().setFloatInUse("presets", true);
assert.equal(selectFloatZIndex(ui(), "presets", 70), 70, "pressed again, it comes back to the front");
assert.equal(selectFloatZIndex(ui(), "characters", 70), 69);
ui().setFloatInUse("presets", false);
assert.equal(selectFloatZIndex(ui(), "presets", 70), 70, "the stacking order outlives in-use");
assert.ok(selectFloatZIndex(ui(), "personas", 70) < 69, "a window never used sits behind the used ones");
assert.ok(!("floatStack" in pickPersistedUIState(ui())), "the stacking order is not saved");
for (const id of ["presets", "characters", "lorebooks"] as const) ui().setPanelPresentation(id, "sidebar");
ui().closeRightPanel();

// The window's place belongs to this screen: saved locally, never synced; open/closed is not saved at all.
const persisted = pickPersistedUIState(ui());
const synced = pickSyncedSettings(ui()) as Record<string, unknown>;
assert.ok("panelFloats" in persisted, "the panels' places are saved on this device");
assert.ok(!("panelFloats" in synced), "they belong to this screen and must not sync");
assert.ok(!("panelFloatOpen" in persisted), "whether a float is open is not saved");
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

// #10021: a save from before the panels' record keeps Settings' place: the flat keys fill its entry, then go.
ui().resetAppearanceSettings();
stored.set(
  UI_PERSISTENCE.name,
  JSON.stringify({
    state: {
      settingsPresentation: "float",
      settingsFloatRect: { left: 120, top: 90, width: 860, height: 640 },
      settingsFloatZone: "left",
      settingsFloatDockWidth: 412,
    },
    version: UI_PERSISTENCE.version,
  }),
);
await useUIStore.persist.rehydrate();
assert.deepEqual(settings(), {
  presentation: "float",
  rect: { left: 120, top: 90, width: 860, height: 640 },
  zone: "left",
  dockWidth: 412,
});
assert.equal(settingsOpen(), false, "it reopens closed, as before");
assert.ok(!("settingsPresentation" in ui()), "the old flat keys are dropped");
// A save made after it reads the record, and a broken entry falls back field by field.
stored.set(
  UI_PERSISTENCE.name,
  JSON.stringify({
    state: { panelFloats: { settings: { presentation: "float", rect: "bad", zone: "nowhere", dockWidth: 300 } } },
    version: UI_PERSISTENCE.version,
  }),
);
await useUIStore.persist.rehydrate();
assert.deepEqual(settings(), { presentation: "float", rect: null, zone: null, dockWidth: 300 });

// #10065 (Ylli): a window put away on its top-bar button goes back to the sidebar presentation, closed, whatever it was
// before, and leaves the sidebar showing what it showed.
{
  useUIStore.getState().setPanelFloatPlace("presets", { left: 900, top: 20, width: 600, height: 500 }, null);
  useUIStore.getState().setPanelPresentation("presets", "float");
  assert.equal(useUIStore.getState().panelFloatOpen.presets, true);
  useUIStore.setState({ sidebarOpen: true, rightPanelOpen: false });
  useUIStore.getState().putPanelAway("presets");
  assert.equal(useUIStore.getState().panelFloats.presets.presentation, "sidebar");
  assert.deepEqual(
    useUIStore.getState().panelFloats.presets.rect,
    { left: 900, top: 20, width: 600, height: 500 },
    "keeps its window's place",
  );
  assert.equal(useUIStore.getState().panelFloatOpen.presets, false, "its window is closed");
  assert.equal(useUIStore.getState().rightPanelOpen, false, "not shown in the sidebar either");
  assert.equal(useUIStore.getState().sidebarOpen, true, "the sidebar keeps the chat list");
}

// #10065: Chats floats too. Its place in the sidebar is the chat list (sidebarOpen), not rightPanel.
{
  const store = () => useUIStore.getState();
  store().closeRightPanel();
  store().setSidebarOpen(true);
  assert.equal(selectPanelInSidebar(store(), "chats"), true, "the open chat list is Chats in the sidebar");
  store().setPanelPresentation("chats", "float");
  assert.equal(store().sidebarOpen, false, "floated, the sidebar's list closes");
  assert.equal(store().panelFloatOpen.chats, true, "and its window opens");
  assert.equal(selectPanelShown(store(), "chats"), true);
  store().toggleSidebar();
  assert.equal(store().panelFloatOpen.chats, false, "its top-bar button closes the window");
  assert.equal(store().sidebarOpen, false, "and leaves the sidebar alone");
  store().setSidebarOpen(true);
  assert.equal(store().panelFloatOpen.chats, true, "opening Chats opens the window");
  assert.equal(store().sidebarOpen, false);
  store().openRightPanel("characters");
  assert.equal(store().panelFloatOpen.chats, true, "a panel in the sidebar leaves the Chats window open");
  store().setPanelPresentation("chats", "sidebar");
  assert.equal(store().sidebarOpen, true, "home, it is the chat list again");
  assert.equal(store().rightPanelOpen, false, "in place of the panel");
  assert.equal(store().panelFloatOpen.chats, false);
  wide = false;
  store().setPanelPresentation("chats", "float");
  store().setPanelFloatOpen("chats", false);
  store().setSidebarOpen(false);
  store().toggleSidebar();
  assert.equal(store().sidebarOpen, true, "too narrow to float, Chats opens in the sidebar");
  wide = true;
}

console.log("settings-float regression passed");
