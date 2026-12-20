import type { Dispatch, KeyboardEvent, RefObject, SetStateAction } from "react";
import { type OmnibarPane, type RankedOmnibarResult, isRichResult } from "./omnibar-result-view";
import type { ProfessorMariNavigationTarget } from "../../../lib/professor-mari-navigation";
import type { OmnibarResult } from "../../../lib/omnibar-search";
import { readChoiceOptionId } from "../../../lib/omnibar-choice-rows";
import { completeInline } from "../../../lib/inline-completion";

type OmnibarKeyHandlerInput = {
  panelRef: RefObject<HTMLDivElement | null>;
  listRef: RefObject<HTMLDivElement | null>;
  inputRef: RefObject<HTMLInputElement | null>;
  autoSelectionRef: RefObject<boolean>;
  /** True while a source (chats, characters, docs…) is still loading. */
  sourcesLoading: () => boolean;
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

/**
 * The ghost text after the query: the rest of the name of the row Enter opens, or nothing. A guess taken from a lower
 * row disagreed with Enter ("wren" showed "wren - smuggling run" while Enter opened the chat "Wren").
 * Professor Mari's row and guide titles are not names, so they give no guess.
 */
export function omnibarGhostSuffix<T extends Pick<RankedOmnibarResult, "id" | "category" | "title">>(
  query: string,
  activeResult: T | null | undefined,
): string {
  // With no row selected, Enter asks Professor Mari, so no row's name is guessed.
  const row = activeResult;
  if (!row || row.id === "ask-professor-mari" || row.category === "docs") return "";
  return completeInline(query, [row.title]);
}

/** The search field's keys (arrows, Enter, Tab, Escape) and the dialog's focus trap. */
export function createOmnibarKeyHandlers({
  panelRef,
  listRef,
  inputRef,
  autoSelectionRef,
  sourcesLoading,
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
      // Nothing ranked at all, so Enter still reaches Mari by the one door: once the list is in, so a half-loaded
      // list never sends the text to her.
      event.preventDefault();
      if (!sourcesLoading()) askMariAbout(null);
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
      // Professor Mari's row, picked by the list while sources are still loading, is not sent: the text may be a kept
      // or half-typed search, not a question, and a real hit may still arrive above it. This Enter only selects the
      // row, so it stays put as hits arrive, and the next Enter sends it on purpose.
      if (activeResult.id === "ask-professor-mari" && autoSelectionRef.current && sourcesLoading()) {
        moveSelection(activeIndex);
        return;
      }
      if (chooseChoiceOption(activeResult)) return;
      if (activeResult.control?.type === "toggle") flipToggleControl(activeResult, activeResult.control.value !== true);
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
