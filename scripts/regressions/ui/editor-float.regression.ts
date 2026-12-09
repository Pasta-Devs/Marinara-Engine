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

  ui().setEditorPresentation("page");
  ui().revealChat();
  assert.equal(ui().lorebookDetailId, null, "a full-page editor closes");

  ui().setEditorPresentation("float");
  ui().openProfileDetail("profile");
  assert.equal(isEditorFloating(ui(), false), false, "the profile editor is not on EditorShell");
  ui().revealChat();
  assert.equal(ui().profileDetailId, null, "so it closes");
}

console.log("editor-float regression passed");
