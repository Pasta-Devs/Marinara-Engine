// Ctrl+K, QC panel 8 (V-48): Enter on Professor Mari's fallback row does not send the text while the list is still
// loading (or right after Search opened); and the ghost completion is always the rest of the row Enter opens.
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

// The ghost follows the row Enter opens.
assert.equal(omnibarGhostSuffix("wren", [wrenChat, wrenRun] as never), "", "Enter opens Wren: no guess past it");
assert.equal(omnibarGhostSuffix("wr", [wrenChat, wrenRun] as never), "en");
assert.equal(omnibarGhostSuffix("wren - s", [wrenRun, wrenChat] as never), "muggling run");
assert.equal(omnibarGhostSuffix("wr", [wrenChat, wrenRun] as never, wrenRun as never), "en - smuggling run");
assert.equal(omnibarGhostSuffix("set", [guide] as never), "", "a guide title is not a name");
assert.equal(omnibarGhostSuffix("as", [mari] as never), "");

function press(options: { loading: boolean; early?: boolean; rows: Row[]; active?: Row }) {
  const calls: string[] = [];
  const autoSelectionRef = { current: true };
  const handlers = createOmnibarKeyHandlers({
    resultsStale: () => false,
    sourcesLoading: () => options.loading,
    holdEnter: () => calls.push("hold"),
    cancelHeldEnter: () => {},
    enterTooEarly: () => options.early ?? false,
    panelRef: { current: null },
    listRef: { current: null },
    inputRef: { current: null },
    autoSelectionRef,
    pane: "results",
    query: "aWren - smuggling",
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
assert.deepEqual(press({ loading: false, early: true, rows: [mari], active: mari }), ["select:ask-professor-mari"]);
assert.deepEqual(press({ loading: false, rows: [mari], active: mari }), ["open-mari"], "a settled list still asks her");
assert.deepEqual(press({ loading: true, rows: [] }), [], "no row, still loading: nothing is sent");
assert.deepEqual(press({ loading: false, rows: [] }), ["ask-mari"]);
assert.deepEqual(press({ loading: true, rows: [wrenChat], active: wrenChat }), ["choose"], "a real row still opens");

console.log("omnibar-enter-ghost-qc8: ok");
