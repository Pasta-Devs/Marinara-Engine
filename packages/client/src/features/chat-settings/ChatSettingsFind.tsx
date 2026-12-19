// Chat Settings search and Quick Access (#9955)
//
// Sections register their id, title and help while they are on screen, so search and Quick Access only offer what
// this chat shows. A jump opens the section (and the agent card) with its own toggle, scrolls to the setting and
// marks it for a moment. Searching and pinning never change a chat value.
import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from "react";
import { useTranslation } from "react-i18next";
import { ArrowLeft, ArrowRight, Pin, X } from "lucide-react";
import { toast } from "sonner";
import { create } from "zustand";
import { SearchInput } from "../../components/ui/SearchInput";
import { getDrawerWindowId } from "../../lib/floating-window-layout";
import { cn } from "../../lib/utils";
import {
  CHAT_SETTINGS_WINDOW_ID,
  isPhoneWindowLayout,
  useFloatingWindowStore,
} from "../../stores/floating-window.store";
import { useUIStore } from "../../stores/ui.store";
import {
  searchChatSettings,
  type ChatSettingsFindResult,
  type ChatSettingsFindSection,
  type ChatSettingsMode,
} from "./chat-settings-find-catalog";
import { useChat } from "../../hooks/use-chats";
import { REDUCED_MOTION_QUERY, matchesMediaQuery } from "../../hooks/use-match-media";
import { IS_LITE_BUILD } from "../../lib/build-flags";

const useChatSettingsSectionRegistry = create<{
  sections: ChatSettingsFindSection[];
  register: (section: ChatSettingsFindSection) => void;
  unregister: (id: string) => void;
}>()((set) => ({
  sections: [],
  register: (section) =>
    set((state) => {
      const index = state.sections.findIndex((entry) => entry.id === section.id);
      if (index < 0) return { sections: [...state.sections, section] };
      const current = state.sections[index]!;
      if (current.title === section.title && current.help === section.help) return state;
      const sections = [...state.sections];
      sections[index] = section;
      return { sections };
    }),
  unregister: (id) => set((state) => ({ sections: state.sections.filter((entry) => entry.id !== id) })),
}));

/** A Chat Settings section calls this so search and Quick Access can offer it while it is on screen. */
export function useRegisterChatSettingsSection(id: string | undefined, title: string, help?: string) {
  useEffect(() => {
    if (!id) return;
    const registry = useChatSettingsSectionRegistry.getState();
    registry.register({ id, title, help });
    return () => registry.unregister(id);
  }, [id, title, help]);
}

const FOUND_ATTRIBUTE = "data-chat-settings-found";
const FOUND_MS = 2000;

function sectionSelector(id: string) {
  return `[data-chat-settings-section="${CSS.escape(id)}"]`;
}

/**
 * The section where it is shown: docked in Chat Settings, or in its own window (a popped-out drawer, a chat control).
 * A window shrunk to a bubble carries the same attributes, but the bubble is not the section.
 */
function findShownSection(id: string) {
  return (
    Array.from(document.querySelectorAll<HTMLElement>(sectionSelector(id))).find(
      (element) => !element.classList.contains("mari-window-bubble") && element.getClientRects().length > 0,
    ) ?? null
  );
}

/** Sections in the order the page shows them, so results read top to bottom. */
function inPageOrder(sections: readonly ChatSettingsFindSection[]) {
  const position = new Map(
    Array.from(document.querySelectorAll<HTMLElement>("[data-chat-settings-section]")).map((element, index) => [
      element.dataset.chatSettingsSection,
      index,
    ]),
  );
  return [...sections].sort(
    (a, b) => (position.get(a.id) ?? Number.MAX_SAFE_INTEGER) - (position.get(b.id) ?? Number.MAX_SAFE_INTEGER),
  );
}

function nextFrame() {
  return new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
}

/** Waits up to about a second for content that renders after a click (a section body, a lazy panel). */
async function waitFor<T>(find: () => T | null): Promise<T | null> {
  for (let frame = 0; frame < 60; frame += 1) {
    const found = find();
    if (found) return found;
    await nextFrame();
  }
  return find();
}

/** The element showing `text`: its text, or the aria-label of an icon button or group that has no text. */
function findLabel(scope: Element, text: string): HTMLElement | null {
  const walker = document.createTreeWalker(scope, NodeFilter.SHOW_TEXT);
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    if (node.textContent?.trim() === text) return node.parentElement;
  }
  return (
    Array.from(scope.querySelectorAll<HTMLElement>("[aria-label]")).find(
      (element) => element.getAttribute("aria-label") === text,
    ) ?? null
  );
}

const FOCUSABLE = "button:not(:disabled), [role='switch'], select, input, textarea, [tabindex]:not([tabindex='-1'])";
/** What a setting's row is for, ahead of the help tips and small buttons beside its label. */
const FORM_CONTROL = "[role='switch'], [role='combobox'], select, input:not([type='hidden']), textarea";

/** The control a label names: a SettingsSwitch label points at its switch; a control found by its own name is it. */
function controlFor(label: HTMLElement): HTMLElement | null {
  if (label.matches(FOCUSABLE)) return label;
  if (label instanceof HTMLLabelElement && label.htmlFor) return document.getElementById(label.htmlFor);
  return label.closest<HTMLElement>("button, [role='switch']");
}

/** The setting's row: its rounded card, else the field around a plain label (the label and its input). */
function settingRow(label: HTMLElement, scope: Element) {
  const row = label.closest<HTMLElement>(".rounded-md, .rounded-lg, .rounded-xl");
  if (row && scope.contains(row)) return row;
  const field = label.parentElement;
  return field && field !== scope && scope.contains(field) && !label.matches(FOCUSABLE) ? field : label;
}

function openToggle(toggle: HTMLElement | null | undefined) {
  if (toggle?.getAttribute("aria-expanded") === "false") toggle.click();
}

/**
 * Scrolls to what was found, marks it for a moment and moves the keyboard there: its control, else the first control
 * in it (a select beside a plain label), else its window. Focus only moves while the user has not moved on.
 */
function markFound(element: HTMLElement, focusTarget: HTMLElement | null, mayFocus: boolean) {
  const reduceMotion = matchesMediaQuery(REDUCED_MOTION_QUERY);
  element.scrollIntoView({ block: "center", behavior: reduceMotion ? "auto" : "smooth" });
  if (mayFocus) {
    const target =
      focusTarget ??
      (element.matches(FOCUSABLE) ? element : null) ??
      element.querySelector<HTMLElement>(FORM_CONTROL) ??
      element.querySelector<HTMLElement>(FOCUSABLE) ??
      element.closest<HTMLElement>(".mari-window");
    target?.focus({ preventScroll: true });
  }
  element.setAttribute(FOUND_ATTRIBUTE, "");
  window.setTimeout(() => element.removeAttribute(FOUND_ATTRIBUTE), FOUND_MS);
}

/** Counts jumps, so only the latest one acts once its waits end. */
let latestJump = 0;

/**
 * Opens what a result points at: the section (its window first if it is popped out), then the agent card, then
 * scrolls to the setting and marks it. A setting this chat does not show lands on what shows it, with a note.
 * A jump that a newer one overtook while it waited, or whose section closed meanwhile, stops there: it never
 * scrolls, focuses or shows a note. It moves the keyboard only while focus is where the jump left it.
 */
export async function jumpToChatSettings(
  result: Pick<ChatSettingsFindResult, "sectionId" | "setting">,
  t: (key: string, options?: Record<string, unknown>) => string,
) {
  const jump = ++latestJump;
  const startFocus = document.activeElement;
  const mayFocus = () => {
    const active = document.activeElement;
    return !active || active === document.body || active === startFocus;
  };
  const { sectionId, setting } = result;
  const windows = useFloatingWindowStore.getState();
  if (!findShownSection(sectionId)) {
    // Popped out: its window may be shrunk to a bubble. A chat control that lives in its own window opens there,
    // from its bubble as a tap would (a window never opened has no saved place for openWindow to restore), or from
    // the phone's chat tools menu. A phone shows one sheet at a time, so Chat Settings steps aside first, as a
    // section popping out does.
    const drawerWindow = getDrawerWindowId(CHAT_SETTINGS_WINDOW_ID, sectionId);
    const bubble = document.querySelector<HTMLElement>(`.mari-window-bubble${sectionSelector(sectionId)}`);
    const inOwnWindow = windows.detached[drawerWindow] || !!bubble || sectionId.startsWith("control:");
    if (inOwnWindow && isPhoneWindowLayout()) windows.dismissWindow(CHAT_SETTINGS_WINDOW_ID, { force: true });
    if (windows.detached[drawerWindow]) windows.openWindow(drawerWindow, null, { focus: false });
    else if (bubble) bubble.click();
    else if (sectionId.startsWith("control:")) windows.openWindow(sectionId);
  }
  const root = await waitFor(() => findShownSection(sectionId));
  const stale = () => jump !== latestJump || !root?.isConnected;
  if (!root || stale()) return;
  // In its own window, which may sit behind Chat Settings: bring it forward.
  const windowId = root.closest<HTMLElement>(".mari-window")?.dataset.window;
  if (windowId && windowId !== CHAT_SETTINGS_WINDOW_ID) windows.bringToFront(windowId);
  const header = root.querySelector<HTMLElement>(":scope > .mari-drawer__header");
  const sectionToggle = header?.querySelector<HTMLElement>("[data-drawer-toggle]") ?? null;
  openToggle(sectionToggle);
  // Once its body is there, a section the user folded or hid meanwhile ends the jump too.
  const gone = () =>
    stale() || root.getClientRects().length === 0 || sectionToggle?.getAttribute("aria-expanded") === "false";
  if (!setting) {
    markFound(header ?? root, sectionToggle, mayFocus());
    return;
  }

  const body = await waitFor(() => root.querySelector<HTMLElement>(":scope > .mari-drawer__body"));
  if (gone()) return;
  let scope: HTMLElement = body ?? root;
  if (setting.card) {
    const card = await waitFor(() =>
      scope.querySelector<HTMLElement>(`[id$="-${CSS.escape(setting.card!)}"], [id$=":${CSS.escape(setting.card!)}"]`),
    );
    if (gone()) return;
    if (card) {
      openToggle(card.querySelector<HTMLElement>("button[aria-expanded]"));
      scope = card;
    }
  }

  const label = await waitFor(() => findLabel(scope, setting.label));
  if (gone()) return;
  if (label) {
    markFound(settingRow(label, scope), controlFor(label), mayFocus());
    return;
  }
  // Not on screen: a switch that is off may be hiding it, or this chat does not use it now.
  const shownBy = setting.shownBy ? findLabel(body ?? root, setting.shownBy) : null;
  const shownBySwitch = shownBy ? controlFor(shownBy) : null;
  if (shownBy && shownBySwitch?.getAttribute("aria-checked") === "false") {
    markFound(settingRow(shownBy, body ?? root), shownBySwitch, mayFocus());
    toast(t("chat.settings.find.turnOn", { switch: setting.shownBy, setting: setting.label }));
    return;
  }
  markFound(header ?? root, sectionToggle, mayFocus());
  toast(t("chat.settings.find.notShown", { setting: setting.label }));
}

/** The header button that pins a section to Quick Access, or unpins it. */
export function ChatSettingsPinButton({ sectionId, title }: { sectionId: string; title: string }) {
  const { t } = useTranslation();
  const pinned = useUIStore((state) => state.chatSettingsQuickAccess.includes(sectionId));
  const toggle = useUIStore((state) => state.toggleChatSettingsQuickAccess);
  const label = t(pinned ? "chat.settings.quickAccess.unpin" : "chat.settings.quickAccess.pin", { title });
  return (
    <button
      type="button"
      data-drawer-control="quick-access"
      aria-pressed={pinned}
      aria-label={label}
      title={label}
      className={cn(
        "inline-flex h-5 w-5 items-center justify-center rounded-md focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[var(--marinara-chat-chrome-focus-ring)] max-md:-my-2 max-md:h-11 max-md:w-11",
        pinned ? "text-[var(--primary)]" : "text-[var(--mari-drawer-icon-color,var(--muted-foreground))]",
      )}
      onClick={() => toggle(sectionId)}
    >
      <Pin size="0.75rem" className={cn(pinned && "fill-current")} />
    </button>
  );
}

const CHIP_CLASS = "mari-chrome-control inline-flex max-w-full items-center rounded-full text-[0.6875rem] font-medium";
const CHIP_ICON_BUTTON_CLASS =
  "inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[var(--muted-foreground)] hover:bg-[var(--accent)] hover:text-[var(--foreground)] focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[var(--marinara-chat-chrome-focus-ring)] disabled:opacity-30 max-md:h-9 max-md:w-9";

/** The search field and, under it, the sections pinned to Quick Access. */
export function ChatSettingsFind({
  mode,
  connectedChatId,
}: {
  mode: ChatSettingsMode;
  connectedChatId: string | null | undefined;
}) {
  const { t } = useTranslation();
  const linkedGame = useChat(connectedChatId ?? null).data?.mode === "game";
  const sections = useChatSettingsSectionRegistry((state) => state.sections);
  const pinnedIds = useUIStore((state) => state.chatSettingsQuickAccess);
  const toggleQuickAccess = useUIStore((state) => state.toggleChatSettingsQuickAccess);
  const swapQuickAccess = useUIStore((state) => state.swapChatSettingsQuickAccess);
  const [query, setQuery] = useState("");
  const [editing, setEditing] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const resultsRef = useRef<HTMLUListElement>(null);
  const quickAccessRef = useRef<HTMLDivElement>(null);
  const searching = query.trim() !== "";

  const results = useMemo(
    () =>
      searching
        ? searchChatSettings(query, inPageOrder(sections), (key) => t(key), { mode, linkedGame, lite: IS_LITE_BUILD })
        : [],
    [linkedGame, mode, query, searching, sections, t],
  );
  // Only the pinned sections this chat shows, in the pinned order.
  const quickAccess = pinnedIds.flatMap((id) => sections.find((section) => section.id === id) ?? []);
  const editingQuickAccess = editing && quickAccess.length > 0;

  // Moving or removing a chip re-renders the row, which drops focus; put it back on the next useful button.
  const refocusAfter = (...targets: string[]) =>
    requestAnimationFrame(() => {
      for (const target of targets) {
        const button = quickAccessRef.current?.querySelector<HTMLButtonElement>(
          `[data-quick-access-action="${target}"]`,
        );
        if (button && !button.disabled) {
          button.focus();
          return;
        }
      }
    });
  const move = (id: string, direction: "earlier" | "later", neighbour: string) => {
    swapQuickAccess(id, neighbour);
    refocusAfter(`${id}:${direction}`, `${id}:${direction === "earlier" ? "later" : "earlier"}`);
  };
  const remove = (index: number) => {
    const next = quickAccess[index + 1] ?? quickAccess[index - 1];
    toggleQuickAccess(quickAccess[index]!.id);
    // The last chip gone, the row (and its Edit button) gives way to the hint: the keyboard goes to the search field.
    if (next) refocusAfter(`${next.id}:remove`);
    else requestAnimationFrame(() => inputRef.current?.focus());
  };

  const open = (result: Pick<ChatSettingsFindResult, "sectionId" | "setting">) => {
    setQuery("");
    void jumpToChatSettings(result, t);
  };
  const focusResult = (index: number) => {
    const buttons = resultsRef.current?.querySelectorAll<HTMLButtonElement>("button");
    if (!buttons?.length) return;
    if (index < 0) inputRef.current?.focus();
    else buttons[Math.min(index, buttons.length - 1)]?.focus();
  };
  const handleResultKeyDown = (event: KeyboardEvent<HTMLButtonElement>, index: number) => {
    if (event.key === "ArrowDown") focusResult(index + 1);
    else if (event.key === "ArrowUp") focusResult(index - 1);
    else if (event.key === "Escape") {
      setQuery("");
      inputRef.current?.focus();
    } else return;
    event.preventDefault();
    event.stopPropagation();
  };

  return (
    <div data-chat-settings-find className="shrink-0 space-y-2 border-b border-[var(--border)] px-4 py-2.5">
      <SearchInput
        inputRef={inputRef}
        value={query}
        onChange={setQuery}
        label={t("chat.settings.find.label")}
        placeholder={t("chat.settings.find.placeholder")}
        size="compact"
        resultCount={searching ? results.length : undefined}
        onKeyDown={(event) => {
          if (event.nativeEvent.isComposing || event.keyCode === 229) return;
          if (event.key !== "ArrowDown" || !searching) return;
          event.preventDefault();
          focusResult(0);
        }}
      />
      {searching ? (
        results.length > 0 ? (
          <ul
            ref={resultsRef}
            aria-label={t("chat.settings.find.results")}
            className="max-h-72 space-y-0.5 overflow-y-auto overscroll-contain"
          >
            {results.map((result, index) => (
              <li key={result.key}>
                <button
                  type="button"
                  data-chat-settings-result={result.sectionId}
                  className="flex w-full min-w-0 flex-col items-start rounded-md px-2 py-1.5 text-left hover:bg-[var(--accent)] focus-visible:bg-[var(--accent)] focus-visible:outline-none max-md:min-h-11"
                  onClick={() => open(result)}
                  onKeyDown={(event) => handleResultKeyDown(event, index)}
                >
                  <span className="w-full truncate text-xs font-medium">{result.label}</span>
                  <span className="w-full truncate text-[0.625rem] text-[var(--muted-foreground)]">
                    {result.path.length > 0 ? result.path.join(" › ") : t("chat.settings.find.section")}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <p className="px-1 text-[0.6875rem] text-[var(--muted-foreground)]">{t("chat.settings.find.noResults")}</p>
        )
      ) : quickAccess.length > 0 ? (
        <div
          ref={quickAccessRef}
          role="group"
          aria-label={t("chat.settings.quickAccess.label")}
          className="flex items-start gap-2"
        >
          <ul className="flex min-w-0 flex-1 flex-wrap gap-1.5">
            {quickAccess.map((section, index) => (
              <li key={section.id} className={cn(CHIP_CLASS, editingQuickAccess && "pr-1")}>
                <button
                  type="button"
                  data-quick-access={section.id}
                  className="min-h-7 min-w-0 truncate rounded-full px-2.5 py-1 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[var(--marinara-chat-chrome-focus-ring)] max-md:min-h-11 [@media(pointer:coarse)]:min-h-11"
                  onClick={() => open({ sectionId: section.id })}
                >
                  {section.title}
                </button>
                {editingQuickAccess && (
                  <>
                    <button
                      type="button"
                      data-quick-access-action={`${section.id}:earlier`}
                      className={CHIP_ICON_BUTTON_CLASS}
                      disabled={index === 0}
                      aria-label={t("chat.settings.quickAccess.moveEarlier", { title: section.title })}
                      title={t("chat.settings.quickAccess.moveEarlier", { title: section.title })}
                      // With the neighbour shown here: a pin this chat hides keeps its place between them.
                      onClick={() => move(section.id, "earlier", quickAccess[index - 1]!.id)}
                    >
                      <ArrowLeft size="0.75rem" />
                    </button>
                    <button
                      type="button"
                      data-quick-access-action={`${section.id}:later`}
                      className={CHIP_ICON_BUTTON_CLASS}
                      disabled={index === quickAccess.length - 1}
                      aria-label={t("chat.settings.quickAccess.moveLater", { title: section.title })}
                      title={t("chat.settings.quickAccess.moveLater", { title: section.title })}
                      onClick={() => move(section.id, "later", quickAccess[index + 1]!.id)}
                    >
                      <ArrowRight size="0.75rem" />
                    </button>
                    <button
                      type="button"
                      data-quick-access-action={`${section.id}:remove`}
                      className={CHIP_ICON_BUTTON_CLASS}
                      aria-label={t("chat.settings.quickAccess.unpin", { title: section.title })}
                      title={t("chat.settings.quickAccess.unpin", { title: section.title })}
                      onClick={() => remove(index)}
                    >
                      <X size="0.75rem" />
                    </button>
                  </>
                )}
              </li>
            ))}
          </ul>
          <button
            type="button"
            data-quick-access-action="edit"
            aria-pressed={editingQuickAccess}
            className="shrink-0 rounded-md px-2 py-1 text-[0.6875rem] font-medium text-[var(--muted-foreground)] hover:bg-[var(--accent)] hover:text-[var(--foreground)] focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[var(--marinara-chat-chrome-focus-ring)] max-md:min-h-11"
            onClick={() => setEditing((current) => !current)}
          >
            {t(editingQuickAccess ? "chat.settings.quickAccess.done" : "chat.settings.quickAccess.edit")}
          </button>
        </div>
      ) : (
        <p className="flex items-center gap-1.5 px-1 text-[0.6875rem] text-[var(--muted-foreground)]">
          <Pin size="0.6875rem" aria-hidden="true" className="shrink-0" />
          {t("chat.settings.quickAccess.empty")}
        </p>
      )}
    </div>
  );
}
