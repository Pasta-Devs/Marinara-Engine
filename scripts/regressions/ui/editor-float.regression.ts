import assert from "node:assert/strict";

// #10447: the section editors (Character, Persona, Lorebook, Preset, Tool, Regex script) show as a full page or float
// over the chat. One presentation and one window place for all of them, saved on this device, and a full page until
// someone floats one.
const stored = new Map<string, string>();
Object.defineProperty(globalThis, "localStorage", {
  configurable: true,
  value: {
    getItem: (key: string) => stored.get(key) ?? null,
    setItem: (key: string, value: string) => stored.set(key, value),
    removeItem: (key: string) => stored.delete(key),
  },
});

const { useUIStore, pickPersistedUIState, normalizeEditorFloat } =
  await import("../../../packages/client/src/stores/ui.store.js");

const ui = () => useUIStore.getState();
const RECT = { left: 240, top: 80, width: 960, height: 720 };
const PAGE = { presentation: "page", rect: null, zone: null, dockWidth: null };

// A full page until floated; floating and its place are kept apart, so redocking keeps where the window was.
{
  assert.deepEqual(ui().editorFloat, PAGE, "a full page with no place yet");
  ui().setEditorPresentation("float");
  ui().setEditorFloatPlace(RECT, "right");
  ui().setEditorFloatDockWidth(431.6);
  assert.deepEqual(ui().editorFloat, { presentation: "float", rect: RECT, zone: "right", dockWidth: 432 });
  ui().setEditorPresentation("page");
  assert.deepEqual(
    ui().editorFloat,
    { presentation: "page", rect: RECT, zone: "right", dockWidth: 432 },
    "redocking keeps the window's place for the next float",
  );
  ui().setEditorFloatDockWidth(Number.NaN);
  assert.equal(ui().editorFloat.dockWidth, null, "a broken width is no width");
  assert.deepEqual(pickPersistedUIState(ui()).editorFloat, {
    presentation: "page",
    rect: RECT,
    zone: "right",
    dockWidth: null,
  });
  assert.deepEqual(ui().connectionEditorFloat.rect, null, "the connection editor keeps its own place");
}

// Loaded back: as saved; anything malformed is a full page with no place.
{
  const saved = { presentation: "float", rect: RECT, zone: "max", dockWidth: 400 };
  assert.deepEqual(normalizeEditorFloat(saved), saved);
  assert.deepEqual(normalizeEditorFloat(null), PAGE);
  assert.deepEqual(normalizeEditorFloat("float"), PAGE);
  assert.deepEqual(
    normalizeEditorFloat({ presentation: "window", rect: { left: 1 }, zone: "middle", dockWidth: -5 }),
    PAGE,
  );
  assert.deepEqual(
    normalizeEditorFloat({ rect: RECT }),
    { ...PAGE, rect: RECT },
    "an old place without a presentation",
  );
}

// Opening a chat (revealChat): a section editor floating over the chat stays and forgets where it would go back to, so
// closing it later shows the new chat; a full-page editor, or one that cannot float, closes as before.
{
  const { isEditorFloating } = await import("../../../packages/client/src/stores/ui.store.js");
  ui().closeAllDetails();
  ui().openCharacterDetail("card");
  ui().openLorebookDetail("book");
  assert.equal(ui().mainSurfaceHistory.length, 1, "the lorebook was opened from the card");

  ui().setEditorPresentation("float");
  assert.equal(isEditorFloating(ui(), false), true);
  assert.equal(isEditorFloating(ui(), true), false, "phones keep the sheet");
  ui().revealChat();
  assert.equal(ui().lorebookDetailId, "book", "the floating editor stays over the chat");
  assert.deepEqual(ui().mainSurfaceHistory, [], "and closing it goes to the chat, not back to the card");

  // A regex script opened from a preset would go back to that preset; over the next chat it goes to the chat.
  ui().openRegexDetail("script", { returnTo: { presetId: "preset" } });
  ui().revealChat();
  assert.equal(ui().regexDetailId, "script", "the floating regex editor stays");
  assert.equal(ui().regexDetailReturn, null, "and forgets the preset it would go back to");
  ui().openLorebookDetail("book");

  // A card editor opened from the full-page library keeps the library beside it; over the next chat it lets it go.
  ui().closeAllDetails();
  ui().openCharacterLibrary();
  ui().openCharacterDetail("card", { preserveCharacterLibrary: true });
  assert.equal(ui().characterLibraryOpen, true, "the library is kept beside the editor");
  ui().revealChat();
  assert.equal(ui().characterDetailId, "card", "the floating card editor stays");
  assert.equal(ui().characterLibraryOpen, false, "and closing it shows the chat, not the library");
  ui().openLorebookDetail("book");

  ui().setEditorPresentation("page");
  ui().revealChat();
  assert.equal(ui().lorebookDetailId, null, "a full-page editor closes");

  // The Agent editor (and a feature agent's page) floats too (#10454), and stays over the next chat.
  ui().setEditorPresentation("float");
  ui().openAgentDetail("prose-guardian");
  assert.equal(isEditorFloating(ui(), false), true, "the Agent editor floats");
  assert.equal(isEditorFloating(ui(), true), false, "phones keep the sheet");
  ui().revealChat();
  assert.equal(ui().agentDetailId, "prose-guardian", "the floating Agent editor stays over the chat");
  ui().closeAllDetails();

  ui().openProfileDetail("profile");
  assert.equal(isEditorFloating(ui(), false), false, "the profile editor is not on EditorShell");
  ui().revealChat();
  assert.equal(ui().profileDetailId, null, "so it closes");
}

// Stacking: the editor's window is in the panels' order, last pressed in front, like the panel windows.
{
  const { selectEditorFloatZIndex, selectFloatZIndex } =
    await import("../../../packages/client/src/stores/ui.store.js");
  const BASE = 70;
  const editorZ = () => selectEditorFloatZIndex(ui(), BASE);
  const personasZ = () => selectFloatZIndex(ui(), "personas", BASE);
  ui().raiseEditorFloat();
  ui().setFloatInUse("personas", true);
  assert.ok(personasZ() > editorZ(), "Personas opened after the editor is in front of it");
  ui().raiseEditorFloat();
  assert.ok(editorZ() > personasZ(), "pressing the editor brings it back in front");
  assert.equal(editorZ(), BASE, "at the front of the stack");
  ui().setFloatInUse("personas", false);
}

// Home (closeFloatingPanels): every free floating panel window closes and stays a window, and a library stepped aside for
// an editor Home closed comes back where it was, open: it was in the sidebar, which Home keeps.
{
  const { selectPanelAsideDone, selectPanelFloat, selectPanelFloatOpen, PANEL_FLOAT_MEDIA } =
    await import("../../../packages/client/src/stores/ui.store.js");
  // Panel windows float on a computer only.
  Object.defineProperty(globalThis, "window", {
    configurable: true,
    value: {
      innerWidth: 1440,
      innerHeight: 900,
      matchMedia: (query: string) => ({
        matches: query === PANEL_FLOAT_MEDIA,
        addEventListener() {},
        removeEventListener() {},
      }),
    },
  });
  ui().closeAllDetails();
  ui().setPanelPresentation("presets", "float");
  ui().setPanelFloatOpen("presets", true);
  ui().setPanelPresentation("lorebooks", "float");
  ui().setPanelFloatOpen("lorebooks", true);
  ui().openLorebookDetail("book");
  ui().stepPanelAside("lorebooks");
  assert.ok(ui().panelAside, "the library stepped aside for an editor");
  assert.equal(selectPanelFloat(ui(), "lorebooks").presentation, "sidebar");

  // As Home does: the editors close first, then the windows. Closing the library under its flight back left it drawn
  // but taking no clicks.
  ui().closeAllDetails();
  ui().closeFloatingPanels("lorebooks");
  assert.equal(ui().panelAside, null);
  assert.equal(selectPanelFloatOpen(ui(), "presets"), false, "free: closes");
  assert.equal(selectPanelFloatOpen(ui(), "lorebooks"), true, "stepped aside: back in its window, open");
  for (const id of ["presets", "lorebooks"] as const) {
    assert.equal(selectPanelFloat(ui(), id).presentation, "float", `${id} stays a window`);
  }
  // Its flight back already ran (use-panel-aside) before Home closed the windows: the same.
  ui().setPanelFloatOpen("presets", true);
  ui().openLorebookDetail("book");
  ui().stepPanelAside("lorebooks");
  ui().closeAllDetails();
  ui().returnPanelAside();
  ui().closeFloatingPanels("lorebooks");
  assert.equal(selectPanelFloatOpen(ui(), "lorebooks"), true, "returned first: stays open");
  assert.equal(selectPanelFloatOpen(ui(), "presets"), false, "free: closes");
  ui().setPanelFloatOpen("lorebooks", false);

  // A docked window is layout, like the sidebar: Home keeps it open and closes only the free ones.
  ui().setPanelFloatOpen("presets", true);
  ui().setPanelFloatPlace("presets", null, "right");
  ui().setPanelFloatOpen("lorebooks", true);
  ui().setPanelFloatPlace("lorebooks", null, "max");
  ui().setPanelPresentation("characters", "float");
  ui().setPanelFloatOpen("characters", true);
  ui().closeFloatingPanels();
  assert.equal(selectPanelFloatOpen(ui(), "presets"), true, "docked right: stays");
  assert.equal(selectPanelFloatOpen(ui(), "lorebooks"), true, "docked full: stays");
  assert.equal(selectPanelFloatOpen(ui(), "characters"), false, "free: closes");

  // A library that stepped aside from full screen comes back full screen.
  ui().openLorebookDetail("book");
  ui().stepPanelAside("lorebooks");
  assert.equal(ui().panelAside?.id, "lorebooks");
  // With the editor still open (docked, so Home keeps it), the library stays aside with it.
  ui().closeFloatingPanels();
  assert.equal(ui().panelAside?.id, "lorebooks", "stays aside while its editor is open");
  ui().closeAllDetails();
  ui().closeFloatingPanels("lorebooks");
  assert.equal(ui().panelAside, null);
  assert.equal(selectPanelFloatOpen(ui(), "lorebooks"), true, "stepped aside: back, open");
  assert.equal(selectPanelFloatOpen(ui(), "presets"), true, "docked right: still stays");

  // A library that stepped aside for an editor opened from another one: over the next chat, the floating editor stays,
  // and so does the library in the sidebar, until that editor closes.
  ui().setPanelFloatOpen("lorebooks", true);
  ui().openCharacterDetail("card");
  ui().openLorebookDetail("book");
  ui().stepPanelAside("lorebooks");
  assert.equal(ui().panelAside?.depth, 1);
  ui().setEditorPresentation("float");
  ui().revealChat();
  assert.equal(ui().lorebookDetailId, "book");
  assert.equal(selectPanelAsideDone(ui()), false, "the library stays aside over the next chat");
  ui().closeAllDetails();
  assert.equal(selectPanelAsideDone(ui()), true, "and comes back once the editor closes");
  ui().closeFloatingPanels();
}

console.log("editor-float regression passed");
