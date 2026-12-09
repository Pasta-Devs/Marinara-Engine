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

  ui().setEditorPresentation("float");
  ui().openProfileDetail("profile");
  assert.equal(isEditorFloating(ui(), false), false, "the profile editor is not on EditorShell");
  ui().revealChat();
  assert.equal(ui().profileDetailId, null, "so it closes");
}

// Stacking: the editor's window is in the panels' order, last pressed in front, like the panel windows.
{
  const { EDITOR_FLOAT_ID, MARI_FLOAT_ID, selectFloatWindowZIndex, selectFloatZIndex } =
    await import("../../../packages/client/src/stores/ui.store.js");
  const BASE = 70;
  const editorZ = () => selectFloatWindowZIndex(ui(), EDITOR_FLOAT_ID, BASE);
  const mariZ = () => selectFloatWindowZIndex(ui(), MARI_FLOAT_ID, BASE);
  const personasZ = () => selectFloatZIndex(ui(), "personas", BASE);
  ui().raiseFloatWindow(EDITOR_FLOAT_ID);
  ui().setFloatInUse("personas", true);
  assert.ok(personasZ() > editorZ(), "Personas opened after the editor is in front of it");
  ui().raiseFloatWindow(EDITOR_FLOAT_ID);
  assert.ok(editorZ() > personasZ(), "pressing the editor brings it back in front");
  assert.equal(editorZ(), BASE, "at the front of the stack");
  // Prof. Mari's free window joins the same order: pressed, she covers the editor; pressing the editor covers her.
  ui().raiseFloatWindow(MARI_FLOAT_ID);
  assert.ok(mariZ() > editorZ() && mariZ() > personasZ(), "Mari pressed last is in front");
  ui().raiseFloatWindow(EDITOR_FLOAT_ID);
  assert.ok(editorZ() > mariZ(), "the editor pressed again covers her");
  ui().setFloatInUse("personas", false);
}

// Home (closeFloatingPanels): every floating panel window closes and stays a window, and a library stepped aside for an
// editor goes back to being its closed window instead of staying in the sidebar.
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

  // As Home does: the editors close first, then the windows.
  ui().closeAllDetails();
  ui().closeFloatingPanels();
  assert.equal(ui().panelAside, null);
  for (const id of ["presets", "lorebooks"] as const) {
    assert.equal(selectPanelFloatOpen(ui(), id), false, `${id} closed`);
    assert.equal(selectPanelFloat(ui(), id).presentation, "float", `${id} stays a window`);
  }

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

  // A library that stepped aside from full screen is not a docked window at Home: it comes back closed.
  ui().openLorebookDetail("book");
  ui().stepPanelAside("lorebooks");
  assert.equal(ui().panelAside?.id, "lorebooks");
  // With the editor still open (docked, so Home keeps it), the library stays aside with it.
  ui().closeFloatingPanels();
  assert.equal(ui().panelAside?.id, "lorebooks", "stays aside while its editor is open");
  ui().closeAllDetails();
  ui().closeFloatingPanels();
  assert.equal(ui().panelAside, null);
  assert.equal(selectPanelFloatOpen(ui(), "lorebooks"), false, "stepped aside: closes");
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
