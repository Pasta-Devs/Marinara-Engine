// ──────────────────────────────────────────────
// Chat settings: Find a setting, and the sections pinned to Quick
//
// Sections register their id, title and help while they are on screen, so search only offers what this chat shows.
// Results take the list's place; picking one opens the section (its page on phones and tablets), scrolls to the
// setting and marks it. Searching and pinning never change a chat value. The same catalog answers Ctrl+K while a
// chat is open (lib/omnibar-chat-settings-rows.ts), from the sections this mode showed last time.
//
// Quick is Edit's arrangement: pins live in the chat mode's layout (`quick`), fill the phone's Quick page and the
// Quick view on computers, and follow Edit's order.
// ──────────────────────────────────────────────
import { scrollBehavior } from "../../lib/reduced-motion";
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent } from "react";
import { useTranslation } from "react-i18next";
import { ChevronRight, CornerDownLeft, Info, Pin, Search, SlidersHorizontal } from "lucide-react";
import { create } from "zustand";
import { SearchInput } from "../../components/ui/SearchInput";
import type { BuiltInAgentManifest, StampedCapabilityCatalog } from "@marinara-engine/shared";
import { capabilityPackageKeys } from "../../hooks/use-capability-packages";
import { parseChatMetadata } from "../../lib/chat-display";
import { requestChatAgentSetup } from "../../lib/chat-resource-drag";
import { getDrawerWindowId } from "../../lib/floating-window-layout";
import { queryClient } from "../../lib/query-client";
import { useChatStore } from "../../stores/chat.store";
import { useUIStore } from "../../stores/ui.store";
import { cn } from "../../lib/utils";
import {
  CHAT_SETTINGS_WINDOW_ID,
  isPhoneWindowLayout,
  useFloatingWindowStore,
} from "../../stores/floating-window.store";
import {
  isOverhaulMobile,
  useOverhaulMobile,
  useOverhaulStore,
  type OverhaulChatSettingsLayout,
} from "../../stores/overhaul.store";
import {
  CHAT_SETTINGS_KNOWN_SECTIONS_KEY,
  CHAT_SETUP_FIND_ID,
  readStoredKnownChatSettingsSections,
  searchChatSettings,
  type ChatSettingsFindResult,
  type ChatSettingsFindSection,
  type ChatSettingsMode,
} from "./chat-settings-find-catalog";
import { useMobileChatSettingsNav } from "./mobile-nav";
import type { MobileQuickSwitch } from "./MobileChatSettingsNav";
import { renderChatSettingsSlotSections, showChatSettingsBodies } from "./lib/section-slots";
import { missingChatAgent } from "./missing-agent";
import { useChat } from "../../hooks/use-chats";
import { IS_LITE_BUILD } from "../../lib/build-flags";

const useChatSettingsSectionRegistry = create<{
  sections: ChatSettingsFindSection[];
  /** The chat mode Chat settings shows now. */
  mode: ChatSettingsMode | null;
  /** The sections each mode showed last time, for Ctrl+K while Chat settings is closed. */
  known: Record<string, ChatSettingsFindSection[]>;
  register: (section: ChatSettingsFindSection) => void;
  unregister: (id: string) => void;
}>()((set) => ({
  sections: [],
  mode: null,
  known: readStoredKnownChatSettingsSections(),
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

/** A Chat settings section calls this so search can offer it while it is on screen. */
export function useRegisterChatSettingsSection(id: string | undefined, title: string, help?: string) {
  useEffect(() => {
    if (!id) return;
    const registry = useChatSettingsSectionRegistry.getState();
    registry.register({ id, title, help });
    return () => registry.unregister(id);
  }, [id, title, help]);
}

/** Chat settings tells the registry its mode, and keeps that mode's sections for Ctrl+K. */
export function useRememberChatSettingsSections(mode: ChatSettingsMode) {
  const sections = useChatSettingsSectionRegistry((state) => state.sections);
  useEffect(() => {
    useChatSettingsSectionRegistry.setState({ mode });
    return () => useChatSettingsSectionRegistry.setState({ mode: null });
  }, [mode]);
  useEffect(() => {
    // A section mounts a moment after the panel; keep the fuller list, not the first frame's.
    const handle = window.setTimeout(() => {
      if (sections.length < 3) return;
      const known = { ...useChatSettingsSectionRegistry.getState().known, [mode]: inPageOrder(sections) };
      useChatSettingsSectionRegistry.setState({ known });
      try {
        localStorage.setItem(CHAT_SETTINGS_KNOWN_SECTIONS_KEY, JSON.stringify(known));
      } catch {
        /* private mode: Ctrl+K just offers less */
      }
    }, 800);
    return () => window.clearTimeout(handle);
  }, [mode, sections]);
}

/** The sections a mode showed last time (Ctrl+K). */
export function readKnownChatSettingsSections(mode: string): readonly ChatSettingsFindSection[] {
  return useChatSettingsSectionRegistry.getState().known[mode] ?? [];
}

// ── Quick pins ──

/** The built-in Quick set, used until a mode's pins are changed (the phone's Quick page before pins). */
export function isDefaultQuickSection(id: string) {
  return id === "connection" || id === "prompt-preset" || id === "lorebooks" || id.endsWith("-persona");
}

const EMPTY_LAYOUT: OverhaulChatSettingsLayout = { order: [], hidden: [] };

export function isQuickPinned(layout: OverhaulChatSettingsLayout | undefined, id: string) {
  return layout?.quick ? layout.quick.includes(id) : isDefaultQuickSection(id);
}

/** CSS selector for the sections in Quick, for the generated style sheet. */
export function quickSectionSelector(layout: OverhaulChatSettingsLayout | undefined) {
  if (!layout?.quick)
    return [
      '[data-chat-settings-section="connection"]',
      '[data-chat-settings-section="prompt-preset"]',
      '[data-chat-settings-section="lorebooks"]',
      '[data-chat-settings-section$="-persona"]',
    ].join(", ");
  if (!layout.quick.length) return "[data-ov-cs-none]";
  return layout.quick.map((id) => `[data-chat-settings-section="${CSS.escape(id)}"]`).join(", ");
}

/** Pins a section to the mode's Quick, or takes it off. The first change starts from the built-in set. */
export function toggleQuickPin(mode: string, id: string) {
  const overhaul = useOverhaulStore.getState();
  const layout = overhaul.chatSettingsLayouts[mode] ?? EMPTY_LAYOUT;
  const current =
    layout.quick ??
    useChatSettingsSectionRegistry
      .getState()
      .sections.map((section) => section.id)
      .filter(isDefaultQuickSection);
  const quick = current.includes(id) ? current.filter((entry) => entry !== id) : [...current, id];
  overhaul.setChatSettingsLayout(mode, { ...layout, quick });
}

/** Whether a section is in Quick for the mode Chat settings shows now. */
export function useQuickPinned(id: string) {
  const mode = useChatSettingsSectionRegistry((state) => state.mode);
  const layout = useOverhaulStore((state) => (mode ? state.chatSettingsLayouts[mode] : undefined));
  return { mode, pinned: isQuickPinned(layout, id) };
}

/** How many sections this mode keeps in Quick. */
export function useQuickPinCount(mode: string) {
  const layout = useOverhaulStore((state) => state.chatSettingsLayouts[mode]);
  const sections = useChatSettingsSectionRegistry((state) => state.sections);
  return layout?.quick ? layout.quick.length : sections.filter((section) => isDefaultQuickSection(section.id)).length;
}

/** The section count, for "All settings · 24 sections". */
export function useChatSettingsSectionCount() {
  return useChatSettingsSectionRegistry((state) => state.sections.length);
}

/**
 * The pin in a section's header (the new layout only). It shows on hover or keyboard focus, and always while the
 * section is pinned, in a quiet colour, so it never competes with the help and fold buttons.
 */
export function ChatSettingsPinButton({ sectionId, title }: { sectionId: string; title: string }) {
  const { t } = useTranslation();
  const enabled = useOverhaulStore((state) => state.enabled);
  const { mode, pinned } = useQuickPinned(sectionId);
  if (!enabled || !mode) return null;
  const label = t(pinned ? "chat.settings.quick.unpin" : "chat.settings.quick.pin", { title });
  return (
    <button
      type="button"
      data-drawer-control="quick-pin"
      data-pinned={pinned ? "true" : undefined}
      aria-pressed={pinned}
      aria-label={label}
      title={label}
      className="ov-cs-pin"
      onClick={(event) => {
        event.stopPropagation();
        toggleQuickPin(mode, sectionId);
      }}
    >
      <Pin size="0.75rem" className={cn(pinned && "fill-current")} aria-hidden="true" />
    </button>
  );
}

// ── The jump ──

const FOUND_ATTRIBUTE = "data-chat-settings-found";
const FOUND_MS = 2000;
const NOTE_MS = 10000;

/** A section, never the light stand-in of one still waiting to render (ChatSettingsSlots). */
function sectionSelector(id: string) {
  return `[data-chat-settings-section="${CSS.escape(id)}"]:not([data-ov-cs-slot])`;
}

/**
 * The section where it is shown: docked in Chat settings, as a page on phones, or in its own window (a popped-out
 * section, a chat control). A window shrunk to a bubble carries the same attributes, but the bubble is not the section.
 */
function findShownSection(id: string) {
  return (
    Array.from(document.querySelectorAll<HTMLElement>(sectionSelector(id))).find(
      (element) => !element.classList.contains("mari-window-bubble") && element.getClientRects().length > 0,
    ) ?? null
  );
}

/** Any copy of the section, shown or not (a search result reads its values while the list is hidden). */
function findAnySection(id: string) {
  return (
    Array.from(document.querySelectorAll<HTMLElement>(sectionSelector(id))).find(
      (element) => !element.classList.contains("mari-window-bubble"),
    ) ?? null
  );
}

/** Sections in the order the page shows them, so results read top to bottom. */
function inPageOrder(sections: readonly ChatSettingsFindSection[]) {
  const position = new Map(
    Array.from(document.querySelectorAll<HTMLElement>(".ov-cs [data-chat-settings-section]")).map((element, index) => [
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

/** Waits for content that renders after a click (a section body, a page, a panel that is still opening). */
async function waitFor<T>(find: () => T | null, frames = 60): Promise<T | null> {
  for (let frame = 0; frame < frames; frame += 1) {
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

/** The control a label names: a switch row's label points at its switch; a control found by its own name is it. */
function controlFor(label: HTMLElement): HTMLElement | null {
  if (label.matches(FOCUSABLE)) return label;
  if (label instanceof HTMLLabelElement && label.htmlFor) return document.getElementById(label.htmlFor);
  const own = label.closest<HTMLElement>("button, [role='switch']");
  if (own) return own;
  // The overhaul's switch rows: the label and its switch share a row.
  const row = label.closest<HTMLElement>(".justify-between, .ov-ltoggle, label");
  return row?.querySelector<HTMLElement>("[role='switch'], input[type='checkbox']") ?? null;
}

/** On, Off, or the chosen value, read from the control on screen; null when there is nothing simple to show. */
function readControlValue(control: HTMLElement | null, t: (key: string) => string): string | null {
  if (!control) return null;
  const checked =
    control.getAttribute("aria-checked") ??
    (control instanceof HTMLInputElement && control.type === "checkbox" ? String(control.checked) : null);
  if (checked === "true") return t("chat.settings.find.on");
  if (checked === "false") return t("chat.settings.find.off");
  if (control instanceof HTMLSelectElement) return control.selectedOptions[0]?.textContent?.trim() || null;
  return null;
}

/** The setting's row: its rounded card, else the field around a plain label (the label and its input). */
function settingRow(label: HTMLElement, scope: Element) {
  const row = label.closest<HTMLElement>(".justify-between, .rounded-md, .rounded-lg, .rounded-xl");
  if (row && scope.contains(row) && row !== scope) return row;
  const field = label.parentElement;
  return field && field !== scope && scope.contains(field) && !label.matches(FOCUSABLE) ? field : label;
}

/** Where the section list scrolls (computers), or null where each section is a page of its own. */
function sectionList(root: HTMLElement): HTMLElement | null {
  let view = root.parentElement;
  while (view && !/(auto|scroll)/.test(getComputedStyle(view).overflowY)) view = view.parentElement;
  return view;
}

/**
 * The sections the list shows above this one, and a screen's worth below it (by place, since a saved arrangement
 * reorders them with CSS): what can move it, or sit beside it, once it is scrolled to.
 */
function sectionsAround(root: HTMLElement): string[] {
  const list = sectionList(root);
  if (!list) return [];
  const top = root.getBoundingClientRect().top + list.clientHeight;
  const ids = new Set<string>();
  for (const element of list.querySelectorAll<HTMLElement>("[data-chat-settings-section]")) {
    const id = element.dataset.chatSettingsSection;
    if (!id || element === root || root.contains(element) || element.getClientRects().length === 0) continue;
    if (element.getBoundingClientRect().top < top) ids.add(id);
  }
  return [...ids];
}

/** Whether a section around this one (sectionsAround) is still a stand-in or waits to draw its body. */
function pendingAround(root: HTMLElement) {
  const list = sectionList(root);
  if (!list) return false;
  const top = root.getBoundingClientRect().top + list.clientHeight;
  return Array.from(list.querySelectorAll<HTMLElement>("[data-ov-cs-slot], .ov-cs-deferred")).some(
    (element) => !root.contains(element) && element.getBoundingClientRect().top < top,
  );
}

function openToggle(toggle: HTMLElement | null | undefined) {
  if (toggle?.getAttribute("aria-expanded") === "false") toggle.click();
}

let noteCleanup: (() => void) | null = null;

/**
 * A one-line note under what was found ("Character recollections shows when …"), gone on the next press. With an
 * action, the note carries a button that does what the note says is missing ("Add Expression Engine").
 */
function showNote(after: HTMLElement, text: string, action?: { label: string; run: () => void }) {
  noteCleanup?.();
  const note = document.createElement("div");
  note.className = "ov-cs-found-note";
  note.setAttribute("role", "status");
  const line = document.createElement("span");
  line.textContent = text;
  note.append(line);
  if (action) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "ov-cs-found-note__action";
    button.textContent = action.label;
    button.addEventListener("click", () => {
      remove();
      action.run();
    });
    note.append(button);
  }
  after.insertAdjacentElement("afterend", note);
  let timer = 0;
  const remove = (event?: Event) => {
    // The note's own button acts first, then takes the note away.
    if (event?.target instanceof Node && action && note.contains(event.target)) return;
    window.clearTimeout(timer);
    document.removeEventListener("click", remove, true);
    note.remove();
    if (noteCleanup === remove) noteCleanup = null;
  };
  timer = window.setTimeout(remove, action ? NOTE_MS * 2 : NOTE_MS);
  // After this frame, so the press that picked the result does not take it away. On the click, not the press: the
  // note going shortens a page sized to its content (tablets), which would move the control being pressed.
  requestAnimationFrame(() => document.addEventListener("click", remove, true));
  noteCleanup = remove;
}

/**
 * Sections above the target render their bodies as they near the view, so the first scroll can land short and the
 * target slides out again (QC panel 6: the first Enter on "branches" left Chat Branches off screen). Re-scrolls,
 * without animation, while the target sits outside its scroll box, for about a second or until the user scrolls,
 * taps or types.
 */
function followUntilSettled(element: HTMLElement, block: ScrollLogicalPosition) {
  let stopped = false;
  const stop = () => {
    stopped = true;
    for (const type of ["wheel", "touchstart", "pointerdown", "keydown"] as const)
      window.removeEventListener(type, stop, true);
  };
  for (const type of ["wheel", "touchstart", "pointerdown", "keydown"] as const)
    window.addEventListener(type, stop, { capture: true, passive: true });
  let frames = 0;
  const check = () => {
    if (stopped || !element.isConnected) return stop();
    frames += 1;
    // Let a smooth scroll run first, then correct.
    if (frames > 20 && frames % 6 === 0) {
      const box = element.getBoundingClientRect();
      let view: HTMLElement | null = element.parentElement;
      while (view && !/(auto|scroll)/.test(getComputedStyle(view).overflowY)) view = view.parentElement;
      const area = view ? view.getBoundingClientRect() : { top: 0, bottom: window.innerHeight };
      if (box.top < area.top - 1 || box.top > area.bottom - 24) element.scrollIntoView({ block, behavior: "auto" });
    }
    if (frames < 72) requestAnimationFrame(check);
    else stop();
  };
  requestAnimationFrame(check);
}

/**
 * Scrolls to what was found, marks it for a moment and moves the keyboard there: its control, else the first control
 * in it (a select beside a plain label), else its window. Focus only moves while the user has not moved on.
 */
function markFound(
  element: HTMLElement,
  focusTarget: HTMLElement | null,
  mayFocus: boolean,
  block: ScrollLogicalPosition = "center",
) {
  // A section opens at its top, so what is in it reads from the start; a single control stays centred (panel 4 #52).
  element.scrollIntoView({ block, behavior: scrollBehavior() });
  followUntilSettled(element, block);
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

export type ChatSettingsJumpTarget = Pick<ChatSettingsFindResult, "sectionId" | "setting">;

/**
 * Opens what a result points at: the section (its page on phones and tablets, its window if it is popped out), then
 * the agent card, then scrolls to the setting and marks it. A setting a switch hides lands on that switch, with a
 * note. A jump that a newer one overtook while it waited, or whose section closed meanwhile, stops there.
 * `opening`: Chat settings is still opening (from Ctrl+K), so the first wait is longer.
 */
export async function jumpToChatSettings(
  result: ChatSettingsJumpTarget,
  t: (key: string, options?: Record<string, unknown>) => string,
  { mode, opening = false }: { mode?: string | null; opening?: boolean } = {},
) {
  const jump = ++latestJump;
  const startFocus = document.activeElement;
  const mayFocus = () => {
    const active = document.activeElement;
    return !active || active === document.body || active === startFocus || !!active.closest(".ov-cs-find");
  };
  const { sectionId, setting } = result;
  if (sectionId === CHAT_SETUP_FIND_ID) {
    await jumpToChatSetup(jump);
    return;
  }
  // A section still waiting to render renders now, with its body; the others keep waiting (a jump used to render them
  // all, with every request behind them).
  renderChatSettingsSlotSections([sectionId]);
  const overhaul = useOverhaulStore.getState();
  const layoutMode = mode ?? useChatSettingsSectionRegistry.getState().mode;
  const layout = layoutMode ? overhaul.chatSettingsLayouts[layoutMode] : undefined;
  // A section hidden in Edit shows for this visit; a section Quick leaves out brings back the whole list.
  if (layout?.hidden.includes(sectionId)) overhaul.setChatSettingsRevealed(sectionId);
  if (overhaul.chatSettingsView === "quick" && !isQuickPinned(layout, sectionId)) overhaul.setChatSettingsView("all");
  // Phones and tablets show one section per page.
  const nav = useMobileChatSettingsNav.getState();
  if (isOverhaulMobile() && nav.view !== "off" && sectionId !== "connection") nav.showPage(sectionId);

  const windows = useFloatingWindowStore.getState();
  if (!opening && !findShownSection(sectionId)) {
    // Popped out: its window may be shrunk to a bubble. A chat control in its own window opens there, from its bubble
    // as a tap would. A phone shows one sheet at a time, so Chat settings steps aside first, as popping out does.
    const drawerWindow = getDrawerWindowId(CHAT_SETTINGS_WINDOW_ID, sectionId);
    const bubble = document.querySelector<HTMLElement>(`.mari-window-bubble${sectionSelector(sectionId)}`);
    const inOwnWindow = windows.detached[drawerWindow] || !!bubble || sectionId.startsWith("control:");
    if (inOwnWindow && isPhoneWindowLayout()) windows.dismissWindow(CHAT_SETTINGS_WINDOW_ID, { force: true });
    if (windows.detached[drawerWindow]) windows.openWindow(drawerWindow, null, { focus: false });
    else if (bubble) bubble.click();
    else if (sectionId.startsWith("control:")) windows.openWindow(sectionId);
  }
  const root = await waitFor(() => findShownSection(sectionId), opening ? 150 : 60);
  const stale = () => jump !== latestJump || !root?.isConnected;
  if (!root || stale()) return;
  // In its own window, which may sit behind Chat settings: bring it forward.
  const windowId = root.closest<HTMLElement>(".mari-window")?.dataset.window;
  if (windowId && windowId !== CHAT_SETTINGS_WINDOW_ID) windows.bringToFront(windowId);
  const header = root.querySelector<HTMLElement>(":scope > .mari-drawer__header");
  const sectionToggle = header?.querySelector<HTMLElement>("[data-drawer-toggle]") ?? null;
  openToggle(sectionToggle);
  // Computers load a section's body as it nears the view. The sections above (and the screen below) draw theirs
  // first, so the section lands where it stays: drawn as the list went past them, they pushed it off screen for a
  // moment (QC panel 6).
  const around = sectionsAround(root);
  if (around.length) {
    renderChatSettingsSlotSections(around, true);
    showChatSettingsBodies(around);
    await waitFor(() => (pendingAround(root) ? null : true), 30);
    showChatSettingsBodies(null);
    if (stale()) return;
  }
  root.scrollIntoView({ block: "start" });
  const gone = () =>
    stale() || root.getClientRects().length === 0 || sectionToggle?.getAttribute("aria-expanded") === "false";
  if (!setting) {
    markFound(header ?? root, sectionToggle, mayFocus(), "start");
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
  // The setting belongs to an agent this chat has not added: say which, and offer to add it (or get it first).
  const missingAgent = setting.card && scope === (body ?? root) ? findMissingAgent(sectionId, setting.card) : null;
  if (missingAgent) {
    markFound(header ?? root, sectionToggle, mayFocus(), "start");
    const chatId = useChatStore.getState().activeChatId;
    showNote(
      header ?? root,
      t(missingAgent.installed ? "chat.settings.find.agentNotAdded" : "chat.settings.find.agentNotInstalled", {
        setting: setting.label,
        agent: missingAgent.name,
      }),
      missingAgent.installed
        ? chatId
          ? {
              label: t("chat.settings.find.addAgent", { agent: missingAgent.name }),
              run: () => requestChatAgentSetup(chatId, [missingAgent.id]),
            }
          : undefined
        : {
            label: t("chat.settings.find.getAgent", { agent: missingAgent.name }),
            run: () => useUIStore.getState().openAgentDetail(missingAgent.id),
          },
    );
    return;
  }
  // Not on screen: a switch that is off may be hiding it, or this chat does not use it now. A switch inside the card
  // comes first: the Commands card's own Commands switch shows its commands, and its title reads the same.
  const switchInCard =
    setting.shownBy && scope !== (body ?? root)
      ? scope.querySelector<HTMLElement>(`[role='switch'][aria-label="${CSS.escape(setting.shownBy)}"]`)
      : null;
  const shownBy = switchInCard ?? (setting.shownBy ? findLabel(body ?? root, setting.shownBy) : null);
  const shownBySwitch = switchInCard ?? (shownBy ? controlFor(shownBy) : null);
  if (shownBy && shownBySwitch?.getAttribute("aria-checked") === "false") {
    const row = settingRow(shownBy, switchInCard ? scope : (body ?? root));
    markFound(row, shownBySwitch, mayFocus());
    showNote(row, t("chat.settings.find.turnOn", { switch: setting.shownBy, setting: setting.label }));
    return;
  }
  markFound(header ?? root, sectionToggle, mayFocus(), "start");
  // A story choice exists only while the chat's prompt preset asks it (QC panel 7 p8-06: "Reply length" landed on a
  // Prompt preset of None with no word about why).
  if (setting.card === "story-choices") {
    showNote(header ?? root, t("chat.settings.find.needsStoryChoices", { setting: setting.label }));
    return;
  }
  showNote(header ?? root, t("chat.settings.find.notShown", { setting: setting.label }));
}

/**
 * Chat setup: its picker is at the top of Edit, so Edit opens and the picker gets the keyboard. The Find field goes away
 * with Edit, so the keyboard always moves: it was the user's own pick.
 */
async function jumpToChatSetup(jump: number) {
  useOverhaulStore.getState().setChatSettingsEditing(true);
  const picker = await waitFor(() => document.querySelector<HTMLElement>(".ov-cs .ov-cs-edit__profile"));
  if (!picker || jump !== latestJump) return;
  const control =
    picker.querySelector<HTMLElement>(FORM_CONTROL) ?? picker.querySelector<HTMLElement>(FOCUSABLE) ?? null;
  markFound(picker, control, true, "start");
}

/**
 * The agent an agent card belongs to, when the card is not in an Agents section because the chat has not added it:
 * its name, and whether it is installed (else it has to be got from Library › Agents first). Null for a card that is
 * not an agent (Trackers control) or one the Engine does not know.
 */
function findMissingAgent(sectionId: string, card: string) {
  return missingChatAgent(
    sectionId,
    card,
    parseChatMetadata(useChatStore.getState().activeChat?.metadata).activeAgentIds,
    queryClient.getQueryData<BuiltInAgentManifest[]>(capabilityPackageKeys.agents()),
    queryClient.getQueryData<StampedCapabilityCatalog>(capabilityPackageKeys.catalog()),
  );
}

// ── Find a setting ──

/** The line under a result: where it lives, and the switch that shows it. */
export function describeChatSettingsResult(
  result: ChatSettingsFindResult,
  t: (key: string, options?: Record<string, unknown>) => string,
) {
  const where = result.path.length > 0 ? result.path.join(" › ") : t("chat.settings.find.section");
  return result.setting?.shownBy ? t("chat.settings.find.shownWhen", { where, switch: result.setting.shownBy }) : where;
}

type ResultState = { value: string | null; hidden: boolean };

/** Reads each result's current value from the sections on screen (a closed or unloaded section shows none). */
function readResultStates(results: readonly ChatSettingsFindResult[], t: (key: string) => string) {
  const states = new Map<string, ResultState>();
  for (const result of results) {
    const section = findAnySection(result.sectionId);
    if (!section || !result.setting) continue;
    const label = findLabel(section, result.setting.label);
    if (label) {
      states.set(result.key, { value: readControlValue(controlFor(label), t), hidden: false });
      continue;
    }
    const shownBy = result.setting.shownBy ? findLabel(section, result.setting.shownBy) : null;
    const off = shownBy ? controlFor(shownBy)?.getAttribute("aria-checked") === "false" : false;
    if (off) states.set(result.key, { value: null, hidden: true });
  }
  return states;
}

/**
 * The search field, the Quick | All switch on computers, and, while there is text, the results in the list's place.
 * Rendered above the list; the list stays mounted (hidden) so its sections keep registering.
 */
export function OvChatSettingsFind({
  mode,
  chatSetup = false,
  connectedChatId,
}: {
  mode: ChatSettingsMode;
  chatSetup?: boolean;
  connectedChatId?: string | null;
}) {
  const { t } = useTranslation();
  const linkedGame = useChat(connectedChatId ?? null).data?.mode === "game";
  const sections = useChatSettingsSectionRegistry((state) => state.sections);
  const overhaulMobile = useOverhaulMobile();
  const view = useOverhaulStore((state) => state.chatSettingsView);
  const setView = useOverhaulStore((state) => state.setChatSettingsView);
  const hidden = useOverhaulStore((state) => state.chatSettingsLayouts[mode]?.hidden);
  const [query, setQuery] = useState("");
  // The search a result was opened from: it stays in the field (selected on focus, so typing replaces it), without
  // its results, which would cover what was found.
  const [opened, setOpened] = useState<string | null>(null);
  const [selected, setSelected] = useState(0);
  const [states, setStates] = useState<Map<string, ResultState>>(new Map());
  const barRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const searching = query.trim() !== "" && query !== opened;

  const results = useMemo(
    () =>
      searching
        ? searchChatSettings(query, inPageOrder(sections), (key) => t(key), {
            mode,
            linkedGame,
            lite: IS_LITE_BUILD,
            chatSetup,
          })
        : [],
    [chatSetup, linkedGame, mode, query, searching, sections, t],
  );
  const sectionResults = results.filter((result) => !result.setting);
  const settingResults = results.filter((result) => !!result.setting);
  const ordered = [...sectionResults, ...settingResults];

  useEffect(() => setSelected(0), [query]);
  // The list makes way for the results (CSS on the window), and comes back as it was.
  useLayoutEffect(() => {
    const root = barRef.current?.closest<HTMLElement>(".ov-cs");
    if (!root) return;
    root.toggleAttribute("data-ov-cs-searching", searching);
    return () => root.removeAttribute("data-ov-cs-searching");
  }, [searching]);
  // Results show the current value of the settings already on screen, and none for the rest: a search no longer
  // renders every section (and fetches what each needs) just to show On or Off beside a result.
  useLayoutEffect(() => {
    if (searching) setStates(readResultStates(results, (key) => t(key)));
  }, [results, searching, t]);
  // "/" while Chat settings has the keyboard (not in a text field) goes to the search field.
  useEffect(() => {
    const root = barRef.current?.closest<HTMLElement>(".ov-cs");
    if (!root) return;
    const onKey = (event: globalThis.KeyboardEvent) => {
      if (event.key !== "/" || event.ctrlKey || event.metaKey || event.altKey) return;
      const target = event.target as HTMLElement | null;
      if (target?.isContentEditable || target?.closest("input, textarea, select")) return;
      event.preventDefault();
      inputRef.current?.focus();
    };
    root.addEventListener("keydown", onKey);
    return () => root.removeEventListener("keydown", onKey);
  }, []);

  const open = (result: ChatSettingsFindResult) => {
    // The picked row goes away with the results: the keyboard waits in the field, so the jump can still move it to the
    // setting. Left on the removed row, it fell to the page's title first (QC panel 8, p7-25).
    if (listRef.current?.contains(document.activeElement)) inputRef.current?.focus({ preventScroll: true });
    setOpened(query);
    void jumpToChatSettings(result, t, { mode });
  };
  const focusRow = (index: number) => {
    const rows = listRef.current?.querySelectorAll<HTMLButtonElement>("[data-chat-settings-result]");
    if (!rows?.length) return;
    if (index < 0) {
      inputRef.current?.focus();
      return;
    }
    const next = Math.min(index, rows.length - 1);
    setSelected(next);
    rows[next]?.focus();
  };
  const onRowKey = (event: KeyboardEvent<HTMLButtonElement>, index: number) => {
    if (event.key === "ArrowDown") focusRow(index + 1);
    else if (event.key === "ArrowUp") focusRow(index - 1);
    else if (event.key === "Escape") {
      setQuery("");
      inputRef.current?.focus();
    } else return;
    event.preventDefault();
    event.stopPropagation();
  };

  const row = (result: ChatSettingsFindResult, index: number) => {
    const state = states.get(result.key);
    const hiddenInEdit = !result.setting && hidden?.includes(result.sectionId);
    return (
      <button
        key={result.key}
        type="button"
        role="option"
        aria-selected={index === selected}
        data-chat-settings-result={result.sectionId}
        className={cn("ov-cs-find__row", index === selected && "is-selected")}
        onClick={() => open(result)}
        onFocus={() => setSelected(index)}
        onMouseEnter={() => setSelected(index)}
        onKeyDown={(event) => onRowKey(event, index)}
      >
        <span className="ov-cs-find__icon" aria-hidden="true">
          {result.setting ? <SlidersHorizontal size="0.875rem" /> : <ChevronRight size="0.875rem" />}
        </span>
        <span className="ov-cs-find__text">
          <span className="ov-cs-find__label">{result.label}</span>
          <span className="ov-cs-find__path">{describeChatSettingsResult(result, t)}</span>
        </span>
        <span className="ov-cs-find__value">
          {state?.hidden ? (
            <span className="ov-cs-find__tag">{t("chat.settings.find.hidden")}</span>
          ) : hiddenInEdit ? (
            <span className="ov-cs-find__tag">{t("chat.settings.find.hiddenInEdit")}</span>
          ) : state?.value ? (
            <span>{state.value}</span>
          ) : null}
          {index === selected && !overhaulMobile ? <CornerDownLeft size="0.75rem" aria-hidden="true" /> : null}
        </span>
      </button>
    );
  };

  return (
    <>
      <div ref={barRef} className="ov-cs-find" data-chat-settings-find>
        <SearchInput
          inputRef={inputRef}
          value={query}
          onChange={(next) => {
            setOpened(null);
            setQuery(next);
          }}
          onFocus={(event) => {
            if (opened !== null) event.currentTarget.select();
          }}
          label={t("chat.settings.find.label")}
          placeholder={t("chat.settings.find.placeholder")}
          size={overhaulMobile ? "default" : "compact"}
          resultCount={searching ? results.length : undefined}
          className="ov-cs-find__field"
          role="combobox"
          aria-expanded={searching}
          aria-controls="ov-cs-find-results"
          onKeyDown={(event) => {
            if (event.nativeEvent.isComposing || event.keyCode === 229) return;
            if (!searching) return;
            if (event.key === "ArrowDown") {
              event.preventDefault();
              focusRow(0);
            } else if (event.key === "Enter" && ordered[selected]) {
              event.preventDefault();
              open(ordered[selected]!);
            }
          }}
        />
        {overhaulMobile ? null : (
          <div className="ov-seg ov-cs-find__view" role="radiogroup" aria-label={t("chat.settings.quick.viewLabel")}>
            {(["quick", "all"] as const).map((option) => (
              <button
                key={option}
                type="button"
                role="radio"
                aria-checked={view === option}
                className={cn(view === option && "is-on")}
                onClick={() => setView(option)}
              >
                {t(option === "quick" ? "chat.settings.quick.view" : "chat.settings.quick.all")}
              </button>
            ))}
          </div>
        )}
      </div>
      {searching ? (
        <div
          ref={listRef}
          id="ov-cs-find-results"
          role="listbox"
          aria-label={t("chat.settings.find.results")}
          className="ov-cs-find__results"
        >
          {ordered.length === 0 ? (
            <p className="ov-cs-find__empty">
              <Search size="0.875rem" aria-hidden="true" /> {t("chat.settings.find.noResults")}
            </p>
          ) : (
            <>
              {sectionResults.length > 0 ? (
                <div role="group" aria-label={t("chat.settings.find.sections")}>
                  <div className="ov-cs-find__group" aria-hidden="true">
                    {t("chat.settings.find.sections")}
                  </div>
                  {sectionResults.map((result, index) => row(result, index))}
                </div>
              ) : null}
              {settingResults.length > 0 ? (
                <div role="group" aria-label={t("chat.settings.find.settings")}>
                  <div className="ov-cs-find__group" aria-hidden="true">
                    {t("chat.settings.find.settings")}
                  </div>
                  {settingResults.map((result, index) => row(result, sectionResults.length + index))}
                </div>
              ) : null}
            </>
          )}
        </div>
      ) : null}
      {searching && !overhaulMobile ? (
        <div className="ov-cs-find__keys" aria-hidden="true">
          <span>{t("chat.settings.find.keysMove")}</span>
          <span>{t("chat.settings.find.keysOpen")}</span>
          <span>{t("chat.settings.find.keysClear")}</span>
          <span className="ov-cs-find__keys-end">{t("chat.settings.find.alsoCtrlK")}</span>
        </div>
      ) : null}
    </>
  );
}

/** Computers, Quick view: the row under the pinned sections that goes back to all of them. */
export function OvChatSettingsQuickFooter({ mode, switches = [] }: { mode: string; switches?: MobileQuickSwitch[] }) {
  const { t } = useTranslation();
  const count = useChatSettingsSectionCount();
  const pinCount = useQuickPinCount(mode);
  const setView = useOverhaulStore((state) => state.setChatSettingsView);
  return (
    <div className="ov-cs-quick-foot" data-ov-cs-quick-foot>
      {pinCount === 0 ? (
        <p className="ov-cs-quick-foot__empty">
          <Info size="0.8125rem" aria-hidden="true" /> {t("chat.settings.quick.empty")}
        </p>
      ) : null}
      {/* The same switches as the phone's Quick page (Agents, Trackers, Translate). */}
      {switches.length > 0 ? (
        <div className="ov-cs-quick-switches" data-ov-cs-quick-switches>
          {switches.map((item) => (
            <button
              key={item.id}
              type="button"
              role="switch"
              aria-checked={item.on}
              disabled={item.disabled}
              data-ov-cs-quick-switch={item.id}
              className={cn("ov-cs-quick-switch", item.on && "is-on")}
              onClick={item.onToggle}
            >
              <span className="ov-cs-quick-switch__track" aria-hidden="true">
                <span className="ov-cs-quick-switch__thumb" />
              </span>
              <span>{item.label}</span>
            </button>
          ))}
        </div>
      ) : null}
      <button type="button" className="ov-cs-quick-foot__all" onClick={() => setView("all")}>
        <span>{t("chat.settings.quick.allSettings")}</span>
        <span className="ov-cs-quick-foot__meta">
          {t("chat.settings.quick.sectionCount", { count })}
          <ChevronRight size="0.875rem" aria-hidden="true" />
        </span>
      </button>
    </div>
  );
}
