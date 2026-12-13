import type { Dispatch, KeyboardEvent, RefObject, SetStateAction } from "react";
import { type OmnibarPane, type RankedOmnibarResult, isRichResult } from "./omnibar-result-view";
import type { ProfessorMariNavigationTarget } from "../../../lib/professor-mari-navigation";
import type { OmnibarResult } from "../../../lib/omnibar-search";
import { readChoiceOptionId } from "../../../lib/omnibar-choice-rows";
import { completeInline } from "../../../lib/inline-completion";

type OmnibarKeyHandlerInput = {
  /** True while the list is not yet the list for the text in the field (deferred, reconciling, loading). */
  resultsStale: () => boolean;
  /** True while a source (chats, characters, docs…) is still loading, however long it has taken. */
  sourcesLoading: () => boolean;
  /** Hold this Enter until the list catches up; GlobalOmnibar replays it then. */
  holdEnter: (withModifier: boolean) => void;
  /** Typing more drops a held Enter. */
  cancelHeldEnter: () => void;
  /** True for an Enter typed ahead of the field or pressed right after Search opened (AX9). */
  enterTooEarly: () => boolean;
  panelRef: RefObject<HTMLDivElement | null>;
  listRef: RefObject<HTMLDivElement | null>;
  inputRef: RefObject<HTMLInputElement | null>;
  autoSelectionRef: RefObject<boolean>;
  pane: OmnibarPane;
  query: string;
  inlineSuffix: string;
  results: RankedOmnibarResult[];
  activeIndex: number;
  activeResult: RankedOmnibarResult | undefined;
  expandedPreviewId: string | null;
  expandedChoiceId: string | null;
  asideSettled: boolean;
  setQuery: (query: string) => void;
  setPane: (pane: OmnibarPane) => void;
  setActiveResultId: (id: string | null) => void;
  setExpandedPreviewId: Dispatch<SetStateAction<string | null>>;
  setExpandedChoiceId: Dispatch<SetStateAction<string | null>>;
  setMariChatOpen: (open: boolean) => void;
  focusMariReturnRow: () => void;
  onClose: () => void;
  choose: (result: OmnibarResult) => void;
  chooseChoiceOption: (result: RankedOmnibarResult) => boolean;
  flipToggleControl: (result: RankedOmnibarResult, nextValue: boolean) => void;
  navigate: (target: ProfessorMariNavigationTarget) => Promise<boolean>;
  recordUse: (id: string) => void;
  askMariAbout: (result: RankedOmnibarResult | null) => void;
  escalateAside: (question?: string) => void;
  openProfessorMari: (selectedResult?: null, options?: { submitDraft?: boolean }) => void;
  resolveCurrentResult: (result: RankedOmnibarResult | null) => RankedOmnibarResult | null;
};

/** Rows whose Enter writes a setting (toggles, choices and their options) rather than going somewhere. */
export function changesSomething(result: Pick<RankedOmnibarResult, "id" | "category" | "control">): boolean {
  if (readChoiceOptionId(result.id)) return true;
  const type = (result.control as { type?: string } | undefined)?.type;
  // A preset row's toggle is "Set default", but Enter on it opens the preset.
  if (type === "toggle") return result.category !== "preset";
  return type === "choice";
}

function words(text: string): string[] {
  return text
    .toLowerCase()
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean);
}

/**
 * A settings value row ("Light" under Theme) whose value the typed words name: its label or one of its other names
 * ("light mode", "day mode") appears in the query as whole words. "light mode" names Light; "lig" or "mode" names
 * nothing, and a switch row is never a value row.
 */
export function queryNamesChoiceValue(
  result: Pick<RankedOmnibarResult, "id" | "title" | "aliases">,
  query: string,
): boolean {
  if (!readChoiceOptionId(result.id)) return false;
  const typed = words(query);
  if (typed.length === 0) return false;
  return [result.title, ...(result.aliases ?? [])].some((name) => {
    const named = words(name);
    if (named.length === 0 || named.length > typed.length) return false;
    for (let at = 0; at + named.length <= typed.length; at += 1) {
      if (named.every((word, index) => typed[at + index] === word)) return true;
    }
    return false;
  });
}

/**
 * The row selected before the user moves the selection: always the first row, the Top hit when there is one (QC panel
 * 5 p6-05: "dark" listed Dark first and selected Color scheme). Enter on a first row that would change a setting does
 * not change it unasked (QC panel 3 p6-03, feature discoverability p1-04): see autoSelectedRowWaits.
 * Professor Mari's row is only the pick when nothing else is listed (QC Nov 21 IA16, QC panel 5 p5-13); with a query,
 * the list puts a real row above her (presentCommandCenterResults).
 */
export function pickDefaultOmnibarRow<
  T extends Pick<RankedOmnibarResult, "id" | "category" | "control"> &
    Partial<Pick<RankedOmnibarResult, "title" | "aliases">> & { score?: number },
>(results: readonly T[], query = ""): T | null {
  const top = results[0];
  if (!top) return null;
  if (top.id === "ask-professor-mari" && query.trim())
    return results.find((result) => result.id !== "ask-professor-mari") ?? top;
  return top;
}

/**
 * The ghost text after the query: the rest of the name of the row Enter opens, or nothing. A guess taken from a lower
 * row disagreed with Enter ("wren" showed "wren - smuggling run" while Enter opened the chat "Wren"; QC panel 8, V-48).
 * Professor Mari's row and guide titles are not names, so they give no guess.
 */
export function omnibarGhostSuffix<T extends Pick<RankedOmnibarResult, "id" | "category" | "control" | "title">>(
  query: string,
  results: readonly T[],
  activeResult?: T | null,
): string {
  const row = activeResult ?? pickDefaultOmnibarRow(results, query);
  if (!row || row.id === "ask-professor-mari" || row.category === "docs") return "";
  return completeInline(query, [row.title]);
}

/**
 * True when Enter on the row the list selected by itself (the user has not moved the selection) must not act on it:
 * a switch or a value row that the typed words don't name. Enter then only confirms the selection, and a second Enter
 * (or an arrow press) acts. A value the query names ("light mode" -> Light) applies at once (owner call, p1-04).
 */
export function autoSelectedRowWaits(
  result: Pick<RankedOmnibarResult, "id" | "category" | "control" | "title" | "aliases">,
  query: string,
): boolean {
  const type = (result.control as { type?: string } | undefined)?.type;
  // A choice row only opens its values: nothing is written.
  if (type === "choice") return false;
  if (!changesSomething(result)) return false;
  return !queryNamesChoiceValue({ id: result.id, title: result.title ?? "", aliases: result.aliases }, query);
}

/** The search field's keys (arrows, Enter, Tab, Escape) and the dialog's focus trap. */
export function createOmnibarKeyHandlers({
  resultsStale,
  sourcesLoading,
  holdEnter,
  cancelHeldEnter,
  enterTooEarly,
  panelRef,
  listRef,
  inputRef,
  autoSelectionRef,
  pane,
  query,
  inlineSuffix,
  results,
  activeIndex,
  activeResult,
  expandedPreviewId,
  expandedChoiceId,
  asideSettled,
  setQuery,
  setPane,
  setActiveResultId,
  setExpandedPreviewId,
  setExpandedChoiceId,
  setMariChatOpen,
  focusMariReturnRow,
  onClose,
  choose,
  chooseChoiceOption,
  flipToggleControl,
  navigate,
  recordUse,
  askMariAbout,
  escalateAside,
  openProfessorMari,
  resolveCurrentResult,
}: OmnibarKeyHandlerInput) {
  const handleEscape = () => {
    if (expandedPreviewId || expandedChoiceId) {
      // One expansion, one press. Collapsing does not close the omnibar.
      setExpandedPreviewId(null);
      setExpandedChoiceId(null);
      requestAnimationFrame(() => inputRef.current?.focus());
    } else if (pane === "mari") {
      setMariChatOpen(false);
      setPane("results");
      focusMariReturnRow();
    } else onClose();
  };
  const moveSelection = (index: number) => {
    const next = results[index];
    autoSelectionRef.current = false;
    listRef.current?.setAttribute("data-keyboard-nav", "");
    setActiveResultId(next?.id ?? null);
    if (expandedPreviewId) setExpandedPreviewId(next && isRichResult(next) ? next.id : null);
  };
  const onInputKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    // An IME (Chinese, Japanese, ...) confirms its candidate with Enter, and
    // arrows move its candidate list, and Escape cancels the composition; none
    // of them belong to the result list or the dialog's own Escape handling.
    // Safari sends the Enter that confirms a candidate after the composition ends: isComposing is already
    // false then, but keyCode is 229.
    if (event.nativeEvent.isComposing || event.keyCode === 229) {
      event.stopPropagation();
      return;
    }
    if (event.key.length === 1 || event.key === "Backspace" || event.key === "Delete") cancelHeldEnter();
    // QC Nov 22 K3: Enter right after fast typing must not act on the previous text's top hit.
    // Enter and Ctrl/Cmd+Enter wait for the list, then GlobalOmnibar replays them.
    if (
      pane === "results" &&
      event.key === "Enter" &&
      !event.altKey &&
      !event.shiftKey &&
      query.trim() &&
      resultsStale()
    ) {
      event.preventDefault();
      holdEnter(event.metaKey || event.ctrlKey);
      return;
    }
    if (event.key === "Tab" && !event.shiftKey && inlineSuffix) {
      // Accept the ghost completion instead of leaving the field.
      event.preventDefault();
      setQuery(query + inlineSuffix);
      return;
    }
    if (event.key === "Escape") {
      event.preventDefault();
      handleEscape();
    } else if (pane === "results" && event.key === "ArrowDown") {
      event.preventDefault();
      moveSelection(Math.min(Math.max(activeIndex, -1) + 1, results.length - 1));
    } else if (pane === "results" && event.key === "ArrowUp") {
      event.preventDefault();
      moveSelection(Math.max(activeIndex < 0 ? 0 : activeIndex - 1, 0));
    } else if (pane === "results" && !query && event.key === "Home") {
      // With text in the field, Home/End move the caret (editable combobox); only an empty field jumps the list.
      event.preventDefault();
      moveSelection(0);
    } else if (pane === "results" && !query && event.key === "End") {
      event.preventDefault();
      moveSelection(results.length - 1);
    } else if (
      pane === "results" &&
      event.key === "Enter" &&
      (event.metaKey || event.ctrlKey) &&
      asideSettled &&
      (!activeResult || activeResult.id === "ask-professor-mari")
    ) {
      // No real row selected (the generic Ask-Mari row doesn't count), and the
      // aside is answering: ⌘↵ escalates it instead of just asking again.
      event.preventDefault();
      escalateAside();
    } else if (
      pane === "results" &&
      event.key === "Enter" &&
      (event.metaKey || event.ctrlKey) &&
      activeResult &&
      activeResult.command.availability?.status !== "requires-admin"
    ) {
      // Continue the selected result with Mari without opening the detail pane first.
      event.preventDefault();
      askMariAbout(resolveCurrentResult(activeResult));
    } else if (pane === "results" && event.key === "Enter" && !activeResult && query.trim()) {
      event.preventDefault();
      // Only switches matched: Enter selects the first one, and a second Enter flips it (QC panel 3 p6-03).
      if (results.some((result) => result.id !== "ask-professor-mari")) moveSelection(0);
      // Nothing ranked at all, so Enter still reaches Mari by the one door: once the list is in, so half-loaded
      // results never send the text to her (QC panel 8, V-48).
      else if (!sourcesLoading() && !enterTooEarly()) askMariAbout(null);
    } else if (
      pane === "results" &&
      event.key === "Enter" &&
      event.shiftKey &&
      activeResult &&
      activeResult.id.startsWith("settings-control:") &&
      activeResult.control?.type === "toggle" &&
      activeResult.target
    ) {
      // Enter flips a bound toggle in place; Shift+Enter keeps the pre-K5
      // path of navigating to the control's spot in Settings instead.
      event.preventDefault();
      void navigate(activeResult.target).then((ok) => {
        if (!ok) return;
        recordUse(activeResult.id);
        onClose();
      });
    } else if (pane === "results" && event.key === "Enter" && activeResult) {
      event.preventDefault();
      // AX9: an early Enter never changes a setting; it leaves the row selected for a fresh Enter.
      if (enterTooEarly() && changesSomething(activeResult)) return;
      // The list picked this row, not the user: a switch is not flipped by a plain Enter (QC panel 3 p6-03). This Enter
      // makes the selection the user's own; the next one acts.
      // Professor Mari's fallback row, picked by the list while it is still loading or right after Search opened, is not
      // sent: the text may be a carried or half-typed search, not a question (QC panel 8, V-48). This Enter selects it.
      if (
        activeResult.id === "ask-professor-mari" &&
        autoSelectionRef.current &&
        (sourcesLoading() || enterTooEarly())
      ) {
        moveSelection(activeIndex);
        return;
      }
      if (autoSelectionRef.current && autoSelectedRowWaits(activeResult, query)) {
        moveSelection(activeIndex);
        return;
      }
      if (chooseChoiceOption(activeResult)) return;
      // A preset row opens the preset; its "Set default preset" button is the toggle (user panel 2, N8).
      if (activeResult.category === "preset" && activeResult.control?.type === "toggle") choose(activeResult);
      else if (activeResult.control?.type === "toggle")
        flipToggleControl(activeResult, activeResult.control.value !== true);
      else if (activeResult.control?.type === "choice")
        setExpandedChoiceId((current) => (current === activeResult.id ? null : activeResult.id));
      else if (activeResult.id === "ask-professor-mari") {
        // An answer grown inside the promoted row goes along with the question.
        if (asideSettled && activeResult.group !== "continue") escalateAside();
        else openProfessorMari(null, { submitDraft: true });
      } else choose(activeResult);
    } else if (pane === "results" && event.key === "ArrowLeft" && activeResult && expandedPreviewId) {
      event.preventDefault();
      setExpandedPreviewId(null);
    } else if (
      pane === "results" &&
      event.key === "ArrowLeft" &&
      activeResult &&
      expandedChoiceId &&
      (activeResult.id === expandedChoiceId || readChoiceOptionId(activeResult.id)?.parentId === expandedChoiceId)
    ) {
      // Collapse before the generic ArrowLeft below returns focus to the input,
      // so one press does one thing.
      event.preventDefault();
      setExpandedChoiceId(null);
      setActiveResultId(expandedChoiceId);
    } else if (
      pane === "results" &&
      event.key === "ArrowRight" &&
      activeResult &&
      activeResult.control?.type === "choice"
    ) {
      event.preventDefault();
      setExpandedChoiceId(activeResult.id);
    } else if (pane === "results" && event.key === "ArrowRight" && activeResult && isRichResult(activeResult)) {
      event.preventDefault();
      setExpandedPreviewId((current) => (current === activeResult.id ? null : activeResult.id));
    }
  };
  const trapFocus = (event: KeyboardEvent<HTMLDivElement>) => {
    // The omnibar may sit over a dialog or the game setup wizard. An Escape
    // pressed inside it (also one a menu or row already handled) is its own, so
    // it must not reach their document/window listeners and close them too.
    if (event.key === "Escape" && panelRef.current?.contains(event.target as Node)) event.stopPropagation();
    if (event.defaultPrevented) return;
    // An IME cancels its composition with Escape (Mari's composer lets it through): not the dialog's Escape.
    if (event.key === "Escape" && (event.nativeEvent.isComposing || event.keyCode === 229)) return;
    if (event.key === "Escape") {
      event.preventDefault();
      handleEscape();
      return;
    }
    const focusedRow = (event.target as HTMLElement).closest<HTMLElement>("[data-command-center-result-row]");
    const focusedRowButton = focusedRow?.querySelector<HTMLElement>(":scope > button");
    if (focusedRow && event.target === focusedRowButton && pane === "results") {
      const rowId = focusedRow.dataset.resultId;
      // Hover moves the highlight without moving DOM focus, so arrows continue
      // from what is highlighted — otherwise they jump back to the focused row.
      const rowIndex = activeIndex >= 0 ? activeIndex : results.findIndex((result) => result.id === rowId);
      if (["ArrowDown", "ArrowUp", "Home", "End"].includes(event.key)) {
        event.preventDefault();
        const nextIndex =
          event.key === "Home"
            ? 0
            : event.key === "End"
              ? results.length - 1
              : event.key === "ArrowDown"
                ? Math.min(rowIndex + 1, results.length - 1)
                : Math.max(rowIndex - 1, 0);
        const next = results[nextIndex];
        if (next) {
          // Through `moveSelection`, so this path keeps the expansion in step
          // with the selection exactly as the input-focused arrows and hover do.
          moveSelection(nextIndex);
          listRef.current?.querySelector<HTMLElement>(`[data-result-id="${CSS.escape(next.id)}"] button`)?.focus();
        }
        return;
      }
      if (event.key === "ArrowLeft") {
        event.preventDefault();
        inputRef.current?.focus();
        return;
      }
      if (event.key === "ArrowRight") {
        const focusedResult = results[rowIndex];
        if (focusedResult?.control?.type === "choice") {
          event.preventDefault();
          setExpandedChoiceId(focusedResult.id);
          return;
        }
        if (focusedResult && isRichResult(focusedResult)) {
          event.preventDefault();
          setExpandedPreviewId((current) => (current === focusedResult.id ? null : focusedResult.id));
          return;
        }
      }
    }
    if (event.key !== "Tab") return;
    const focusable = Array.from(
      panelRef.current?.querySelectorAll<HTMLElement>(
        'input, textarea, select, button, [tabindex]:not([tabindex="-1"])',
      ) ?? [],
    ).filter(
      (element) =>
        !element.hasAttribute("disabled") &&
        !element.closest('[aria-hidden="true"], [inert]') &&
        element.getClientRects().length > 0,
    );
    if (focusable.length === 0) return;
    const current = focusable.indexOf(document.activeElement as HTMLElement);
    const next = event.shiftKey
      ? current <= 0
        ? focusable.length - 1
        : current - 1
      : current === focusable.length - 1
        ? 0
        : current + 1;
    event.preventDefault();
    focusable[next]?.focus();
  };
  return { onInputKeyDown, trapFocus };
}
