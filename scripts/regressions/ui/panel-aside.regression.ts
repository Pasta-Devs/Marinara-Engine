import assert from "node:assert/strict";

// #10122: a library window floating free or full screen steps into the sidebar while an editor opened from it is
// open, and goes back to its window when that editor closes: open at its place while it was still in the sidebar,
// closed if the sidebar was changed meanwhile (#10141). The sidebar then shows what it showed before, unless it was
// changed meanwhile.
const stored = new Map<string, string>();
Object.defineProperty(globalThis, "localStorage", {
  configurable: true,
  value: {
    getItem: (key: string) => stored.get(key) ?? null,
    setItem: (key: string, value: string) => stored.set(key, value),
    removeItem: (key: string) => stored.delete(key),
  },
});

const { useUIStore, selectPanelFloat, selectPanelAsideDone, pickPersistedUIState, PANEL_FLOAT_MEDIA } =
  await import("../../../packages/client/src/stores/ui.store.js");

let wide = true;
Object.defineProperty(globalThis, "window", {
  configurable: true,
  value: {
    innerWidth: 1440,
    innerHeight: 900,
    matchMedia: (query: string) => ({
      matches: query === PANEL_FLOAT_MEDIA ? wide : false,
      addEventListener() {},
      removeEventListener() {},
    }),
  },
});

const { registerEditorLeaveHandler, heldEditorLeaves, afterHeldEditorLeave } =
  await import("../../../packages/client/src/lib/editor-leave.js");

const ui = () => useUIStore.getState();
const RECT = { left: 300, top: 120, width: 900, height: 640 };

type Zone = "left" | "right" | "max" | null;
/** Characters floats as an open window in `zone`; the sidebar shows `sidebar`; no editor is open. */
function setUp(zone: Zone, sidebar: "agents" | "chats" | "closed") {
  ui().closeCharacterDetail();
  ui().closeLorebookDetail();
  useUIStore.setState({
    panelAside: null,
    mainSurfaceHistory: [],
    panelFloats: {
      characters: { ...selectPanelFloat(ui(), "characters"), presentation: "float", rect: RECT, zone },
    },
    panelFloatOpen: { characters: true },
    rightPanelOpen: sidebar === "agents",
    rightPanel: sidebar === "agents" ? "agents" : "characters",
    sidebarOpen: sidebar === "chats",
  });
}
/** What usePanelAsideReturn does on every store change. */
function settle() {
  if (selectPanelAsideDone(ui())) ui().returnPanelAside();
}
/** Opened from the window: the panel's opener opens the editor, then asks the window to step aside. */
function openFromWindow(id: string) {
  ui().openCharacterDetail(id);
  ui().stepPanelAside("characters");
  settle();
}

// Free window, sidebar on Agents: it steps in, and comes back open where it was (#10141) with Agents back.
{
  setUp(null, "agents");
  openFromWindow("c1");
  assert.equal(ui().characterDetailId, "c1");
  assert.equal(selectPanelFloat(ui(), "characters").presentation, "sidebar", "steps into the sidebar");
  assert.equal(ui().panelFloatOpen.characters, false, "its window closes");
  assert.equal(ui().rightPanelOpen, true);
  assert.equal(ui().rightPanel, "characters", "the sidebar shows its list");
  ui().openCharacterDetail("c2");
  settle();
  assert.equal(ui().rightPanel, "characters", "switching items keeps it there");
  ui().closeCharacterDetail();
  settle();
  assert.equal(ui().panelAside, null);
  assert.equal(selectPanelFloat(ui(), "characters").presentation, "float", "back to being a window");
  assert.equal(ui().panelFloatOpen.characters, true, "back open, not put away (#10141)");
  assert.deepEqual(selectPanelFloat(ui(), "characters").rect, RECT, "where it was");
  assert.equal(ui().rightPanelOpen, true);
  assert.equal(ui().rightPanel, "agents", "Agents is back in the sidebar");
}

// Sidebar closed before: it closes again. Chats before: the chat list comes back.
{
  setUp(null, "closed");
  openFromWindow("c1");
  ui().closeCharacterDetail();
  settle();
  assert.equal(ui().rightPanelOpen, false);
  assert.equal(ui().sidebarOpen, false, "the sidebar closes again");

  setUp(null, "chats");
  openFromWindow("c1");
  assert.equal(ui().sidebarOpen, false, "the list takes the sidebar from Chats");
  ui().closeCharacterDetail();
  settle();
  assert.equal(ui().rightPanelOpen, false);
  assert.equal(ui().sidebarOpen, true, "the chat list is back");
}

// Full screen steps aside too; a docked window, a narrow screen or an editor that did not open do not.
{
  setUp("max", "closed");
  openFromWindow("c1");
  assert.equal(selectPanelFloat(ui(), "characters").presentation, "sidebar", "full screen steps aside");

  for (const zone of ["left", "right"] as const) {
    setUp(zone, "agents");
    openFromWindow("c1");
    assert.equal(ui().panelAside, null, `docked ${zone}: opens as before`);
    assert.equal(ui().panelFloatOpen.characters, true);
    assert.equal(ui().rightPanel, "agents");
  }

  setUp(null, "agents");
  ui().stepPanelAside("characters");
  assert.equal(ui().panelAside, null, "no editor open: nothing moves");

  wide = false;
  setUp(null, "agents");
  openFromWindow("c1");
  assert.equal(ui().panelAside, null, "narrow screen: no floating windows to move");
  wide = true;
}

// Deeper editors keep it aside; Back past the one it opened for returns it.
{
  setUp(null, "agents");
  openFromWindow("c1");
  ui().openLorebookDetail("lb1");
  settle();
  assert.equal(ui().rightPanel, "characters", "a lorebook opened from the character keeps it aside");
  ui().closeLorebookDetail();
  settle();
  assert.equal(ui().characterDetailId, "c1", "Back returns to the character");
  assert.equal(ui().rightPanel, "characters", "still aside");
  ui().closeCharacterDetail();
  settle();
  assert.equal(ui().rightPanel, "agents", "Back past it returns it");
}

// Changed meanwhile: the sidebar keeps the change; a window floated again stays as it is.
{
  setUp(null, "closed");
  openFromWindow("c1");
  ui().openRightPanel("agents");
  ui().closeCharacterDetail();
  settle();
  assert.equal(ui().rightPanel, "agents", "another panel opened meanwhile stays");
  assert.equal(ui().rightPanelOpen, true);
  assert.equal(selectPanelFloat(ui(), "characters").presentation, "float");
  assert.equal(ui().panelFloatOpen.characters, false, "put away by the change: it stays closed");

  setUp(null, "agents");
  openFromWindow("c1");
  ui().setPanelPresentation("characters", "float");
  assert.equal(ui().panelFloatOpen.characters, true, "floated again by hand");
  ui().closeCharacterDetail();
  settle();
  assert.equal(ui().panelAside, null);
  assert.equal(ui().panelFloatOpen.characters, true, "and left open");
}

// A second library stepping aside sends the first back to its window; a reload meanwhile saves the windows, not the
// sidebar it borrowed (CodeRabbit, #10123).
{
  setUp(null, "agents");
  useUIStore.setState({
    panelFloats: {
      ...ui().panelFloats,
      personas: { ...selectPanelFloat(ui(), "personas"), presentation: "float", rect: RECT, zone: null },
    },
    panelFloatOpen: { characters: true, personas: true },
  });
  openFromWindow("c1");
  const saved = pickPersistedUIState(ui());
  assert.equal(saved.panelFloats.characters?.presentation, "float", "saved as a window while aside");
  assert.equal(saved.rightPanel, "agents", "saved with the sidebar it had");
  assert.equal(saved.rightPanelOpen, true);
  ui().openPersonaDetail("p1");
  ui().stepPanelAside("personas");
  settle();
  assert.equal(ui().panelAside?.id, "personas");
  assert.equal(selectPanelFloat(ui(), "characters").presentation, "float", "the first library is a window again");
  assert.equal(selectPanelFloat(ui(), "personas").presentation, "sidebar");
  ui().closePersonaDetail();
  settle();
  assert.equal(ui().rightPanel, "agents", "the sidebar from before the first step aside");
  ui().closeCharacterDetail();
}

// Switched away and back while editing: still on the list when the editor closes, so it comes back like any other
// time and the sidebar is cleaned up (Ylli, #10122): closed again here, as it was. A window, open, place kept.
{
  setUp(null, "closed");
  openFromWindow("c1");
  ui().openRightPanel("agents");
  ui().openRightPanel("characters");
  assert.equal(ui().panelAside?.sidebarChanged, true, "the switch is remembered");
  ui().closeCharacterDetail();
  settle();
  assert.equal(ui().rightPanelOpen, false, "the sidebar closes again, as it was before");
  assert.equal(ui().sidebarOpen, false);
  assert.equal(selectPanelFloat(ui(), "characters").presentation, "float", "a window again");
  assert.equal(ui().panelFloatOpen.characters, true, "back open");
  assert.deepEqual(selectPanelFloat(ui(), "characters").rect, RECT, "its window's place is kept");
  assert.equal(ui().panelAside, null);
}

// Connections steps aside the same way for a model's editor (#10124): a model opened from its window, another one
// picked in the sidebar list, the editor closed: its window open again where it was, Agents back in the sidebar.
{
  useUIStore.setState({
    panelAside: null,
    mainSurfaceHistory: [],
    panelFloats: {
      connections: { ...selectPanelFloat(ui(), "connections"), presentation: "float", rect: RECT, zone: null },
    },
    panelFloatOpen: { connections: true },
    rightPanelOpen: true,
    rightPanel: "agents",
    sidebarOpen: false,
  });
  ui().openConnectionDetail("m1");
  ui().stepPanelAside("connections");
  settle();
  assert.equal(selectPanelFloat(ui(), "connections").presentation, "sidebar", "Connections steps into the sidebar");
  assert.equal(ui().panelFloatOpen.connections, false, "its window closes");
  assert.equal(ui().rightPanel, "connections", "the sidebar shows its list");
  ui().openConnectionDetail("m2");
  ui().stepPanelAside("connections");
  settle();
  assert.equal(ui().connectionDetailId, "m2");
  assert.equal(ui().rightPanel, "connections", "another model picked there keeps it aside");
  ui().closeConnectionDetail();
  settle();
  assert.equal(ui().panelAside, null);
  assert.equal(selectPanelFloat(ui(), "connections").presentation, "float", "a window again");
  assert.equal(ui().panelFloatOpen.connections, true, "back open (#10141)");
  assert.deepEqual(selectPanelFloat(ui(), "connections").rect, RECT, "where it was");
  assert.equal(ui().rightPanel, "agents", "Agents is back in the sidebar");
}

// Agents steps aside the same way (#10141), for an agent's editor and for the agent catalog opened from its window.
for (const open of [() => ui().openAgentDetail("illustrator"), () => ui().openAgentCatalog()]) {
  useUIStore.setState({
    panelAside: null,
    mainSurfaceHistory: [],
    agentDetailId: null,
    agentCatalogOpen: false,
    panelFloats: { agents: { ...selectPanelFloat(ui(), "agents"), presentation: "float", rect: RECT, zone: null } },
    panelFloatOpen: { agents: true },
    rightPanelOpen: false,
    rightPanel: "characters",
    sidebarOpen: false,
  });
  open();
  ui().stepPanelAside("agents");
  settle();
  assert.equal(selectPanelFloat(ui(), "agents").presentation, "sidebar", "Agents steps into the sidebar");
  assert.equal(ui().rightPanel, "agents", "the sidebar shows its list");
  if (ui().agentDetailId) ui().closeAgentDetail();
  else ui().closeAgentCatalog();
  settle();
  assert.equal(ui().panelAside, null);
  assert.equal(ui().panelFloatOpen.agents, true, "its window is back open");
  assert.deepEqual(selectPanelFloat(ui(), "agents").rect, RECT, "where it was");
  assert.equal(ui().rightPanelOpen, false, "the sidebar closes again");
}

// An editor with unsaved changes holds the move to the next item (#10147, CodeRabbit): the window steps aside only
// once the move goes ahead (what useAsideOpener does), and stays as it is if you keep editing.
{
  setUp(null, "agents");
  ui().openCharacterDetail("c0");
  let held: (() => void) | null = null;
  const unregister = registerEditorLeaveHandler({
    key: "characterDetailId:c0",
    request: (proceed) => {
      held = proceed;
      return true;
    },
  });
  /** useAsideOpener's order: open, then step aside now or once the held move goes ahead. */
  const openFromWindowGated = (id: string) => {
    const before = heldEditorLeaves();
    ui().openCharacterDetail(id);
    if (heldEditorLeaves() !== before) afterHeldEditorLeave(() => ui().stepPanelAside("characters"));
    else ui().stepPanelAside("characters");
    settle();
  };

  openFromWindowGated("c1");
  assert.equal(ui().characterDetailId, "c0", "the dirty editor holds the move");
  assert.equal(ui().panelAside, null, "so the window does not step aside yet");
  assert.equal(ui().panelFloatOpen.characters, true);

  // Keep editing drops the held move; a second pick holds a new one, and only that one steps it aside.
  held = null;
  openFromWindowGated("c2");
  assert.equal(ui().panelAside, null);
  assert.ok(held);
  (held as () => void)();
  settle();
  assert.equal(ui().characterDetailId, "c2", "Discard or Save & close makes the move");
  assert.equal(ui().panelAside?.id, "characters", "and the window steps aside with it");
  assert.equal(ui().rightPanel, "characters");
  unregister();
  ui().closeCharacterDetail();
  settle();
  ui().closeCharacterDetail();
  settle();
}

// Resetting the appearance settings while a library is aside ends the aside: nothing puts the window back afterwards.
{
  setUp(null, "agents");
  openFromWindow("c1");
  ui().resetAppearanceSettings();
  assert.equal(ui().panelAside, null, "the reset ends the aside");
  ui().closeCharacterDetail();
  settle();
  assert.equal(selectPanelFloat(ui(), "characters").presentation, "sidebar", "the reset's presentation stays");
}

console.log("panel-aside regression passed");
