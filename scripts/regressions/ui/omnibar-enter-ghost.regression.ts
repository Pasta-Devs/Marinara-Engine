// Ctrl+K: Enter on Professor Mari's row does not send the text while sources are still loading, and the ghost
// completion is always the rest of the row Enter opens.
import assert from "node:assert/strict";
import {
  createOmnibarKeyHandlers,
  omnibarGhostSuffix,
} from "../../../packages/client/src/components/layout/omnibar/omnibar-keyboard.js";

type Row = { id: string; title: string; category: string; control?: undefined };
const mari: Row = { id: "ask-professor-mari", title: "Ask Professor Mari", category: "action" };
const wrenChat: Row = { id: "chat:wren", title: "Wren", category: "chat" };
const wrenRun: Row = { id: "chat:wren-run", title: "Wren - smuggling run", category: "chat" };
const guide: Row = { id: "docs:settings", title: "Settings Overview", category: "docs" };

// The ghost follows the row Enter opens, and with no row selected (Enter asks Mari) it guesses nothing.
const ghost = (query: string, rows: Row[], active: Row | null = rows[0] ?? null) =>
  omnibarGhostSuffix(query, active as never);
assert.equal(ghost("wren", [wrenChat, wrenRun]), "", "Enter opens Wren: no guess past it");
assert.equal(ghost("wr", [wrenChat, wrenRun]), "en");
assert.equal(ghost("wren - s", [wrenRun, wrenChat]), "muggling run");
assert.equal(ghost("wr", [wrenChat, wrenRun], wrenRun), "en - smuggling run");
assert.equal(ghost("set", [guide]), "", "a guide title is not a name");
assert.equal(ghost("as", [mari]), "");
assert.equal(ghost("wr", [mari, wrenChat]), "", "Enter asks Mari: no guess from a lower row");
assert.equal(ghost("wr", [wrenChat, wrenRun], null), "", "no row selected: Enter asks Mari, so no guess");

function press(options: { loading: boolean; rows: Row[]; active?: Row; picked?: boolean }) {
  const calls: string[] = [];
  const autoSelectionRef = { current: !options.picked };
  const handlers = createOmnibarKeyHandlers({
    panelRef: { current: null },
    listRef: { current: null },
    inputRef: { current: null },
    autoSelectionRef,
    sourcesLoading: () => options.loading,
    pane: "results",
    query: "wren smuggling",
    inlineSuffix: "",
    results: options.rows as never,
    activeIndex: options.active ? options.rows.indexOf(options.active) : -1,
    activeResult: options.active as never,
    expandedPreviewId: null,
    expandedChoiceId: null,
    asideSettled: false,
    setQuery: () => {},
    setPane: () => {},
    setActiveResultId: (id) => calls.push(`select:${id}`),
    setExpandedPreviewId: () => {},
    setExpandedChoiceId: () => {},
    setMariChatOpen: () => {},
    focusMariReturnRow: () => {},
    onClose: () => {},
    choose: () => calls.push("choose"),
    chooseChoiceOption: () => false,
    flipToggleControl: () => {},
    navigate: async () => true,
    recordUse: () => {},
    askMariAbout: () => calls.push("ask-mari"),
    escalateAside: () => {},
    openProfessorMari: () => calls.push("open-mari"),
    resolveCurrentResult: (result) => result,
  });
  handlers.onInputKeyDown({
    key: "Enter",
    keyCode: 13,
    altKey: false,
    shiftKey: false,
    ctrlKey: false,
    metaKey: false,
    nativeEvent: { isComposing: false },
    preventDefault: () => {},
    stopPropagation: () => {},
  } as never);
  return calls;
}

assert.deepEqual(press({ loading: true, rows: [mari], active: mari }), ["select:ask-professor-mari"]);
assert.deepEqual(press({ loading: false, rows: [mari], active: mari }), ["open-mari"], "a settled list still asks her");
assert.deepEqual(press({ loading: true, rows: [mari], active: mari, picked: true }), ["open-mari"], "picked by hand");
assert.deepEqual(press({ loading: true, rows: [] }), [], "no row, still loading: nothing is sent");
assert.deepEqual(press({ loading: false, rows: [] }), ["ask-mari"]);
assert.deepEqual(press({ loading: true, rows: [wrenChat], active: wrenChat }), ["choose"], "a real row still opens");

console.log("omnibar-enter-ghost: ok");
