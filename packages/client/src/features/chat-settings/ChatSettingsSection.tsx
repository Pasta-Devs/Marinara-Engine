import {
  createContext,
  startTransition,
  useContext,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
} from "react";
import { flushSync } from "react-dom";
import { createStore, useStore } from "zustand";
import { Drawer } from "../../components/ui/Drawer";
import { AgentCardAccordionContext } from "../../components/chat/AgentSettingsControls";
import { useUIStore } from "../../stores/ui.store";
import { isOverhaulActive, useOverhaulStore } from "../../stores/overhaul.store";
import { CHAT_SETTINGS_WINDOW_ID } from "../../stores/floating-window.store";
import { useHostHasDetachedDrawers } from "../../components/ui/drawer-host";
import { scheduleBackgroundPreload } from "../../lib/background-preload";
import { useMobileChatSettingsNav } from "./mobile-nav";
import {
  chatSettingsBodiesWanted,
  createSlotsApi,
  pickFirstScreenSections,
  pickMobileFirstScreenSections,
  registerOpenChatSettingsSlots,
  type MobileSlotsView,
  type SlotEntry,
  type SlotsApi,
  type SlotsState,
} from "./lib/section-slots";
import { ChatSettingsPinButton, isQuickPinned, useRegisterChatSettingsSection } from "./ChatSettingsFind";

/**
 * True where Chat settings shows every section expanded in one scrolling list (the new layout on desktop and iPad
 * landscape). Each section's body then mounts once it nears the visible part of the list, instead of all ~25 on
 * open: opening Chat settings fetched 23 things (galleries, backgrounds, tools, memories...) and drew every section
 * before the first frame. A body stays mounted once shown.
 */
export const ChatSettingsDeferBodiesContext = createContext(false);

/**
 * True where a section's own requests (useChatSettingsBodyShown) wait for its body to show. The drawer sets it (through
 * ChatSettingsSlots): on
 * computers with the bodies above; on phones and tablets upright, where a body shows only on its section's page, until
 * that page opens or the open has settled.
 */
export const ChatSettingsDeferQueriesContext = createContext(false);

/** How far past the visible list a section body starts loading, so it is usually ready before it scrolls in. */
const DEFER_MARGIN_PX = 900;

// Bodies near the view (inside the margin, not on screen) wait until the list is scrolled: on open only the
// bodies on screen mount. Every mount after open restyles the whole page (the app's :has() rules), and on an iPad
// sideways one per slice made opening Chat settings 6-7 s of stutter (panel #24). Once scrolled, the near bodies
// mount together, one low-priority render per frame, so a scroll costs one restyle, not one per section.
const nearQueue = new Set<() => void>();
let nearScheduled = false;
function flushNearQueue() {
  nearScheduled = false;
  const mounts = [...nearQueue];
  nearQueue.clear();
  if (mounts.length) startTransition(() => mounts.forEach((mount) => mount()));
}
function queueNearBody(mount: () => void) {
  nearQueue.add(mount);
  if (!nearScheduled) {
    nearScheduled = true;
    requestAnimationFrame(flushNearQueue);
  }
  return () => {
    nearQueue.delete(mount);
  };
}

/** Whether the placeholder shows in the list's visible part (or the window, outside a list). */
function inView(placeholder: HTMLElement, root: HTMLElement | null) {
  const box = placeholder.getBoundingClientRect();
  const area = root ? root.getBoundingClientRect() : { top: 0, bottom: window.innerHeight };
  return box.bottom > area.top && box.top < area.bottom;
}

/**
 * Mounts a waiting block once it is wanted: at once when it scrolls into view, and ahead of the scroll (within
 * DEFER_MARGIN_PX) once the list has moved from where it opened. Returns the clean-up.
 */
function watchPlaceholder(placeholder: HTMLElement, mount: () => void): () => void {
  if (typeof IntersectionObserver === "undefined") {
    mount();
    return () => {};
  }
  // The list's own scroller: a root margin on the window would stop at the scroller's clipped edge.
  const root = placeholder.closest<HTMLElement>(".ov-cs__scroll");
  let dequeue: (() => void) | null = null;
  let near = false;
  // The list's scroll position at open: near blocks wait until it moves.
  const openTop = root?.scrollTop ?? window.scrollY;
  const scrolled = () => (root?.scrollTop ?? window.scrollY) !== openTop;
  const queueIfNear = () => {
    if (near && scrolled()) dequeue ??= queueNearBody(mount);
  };
  const nearObserver = new IntersectionObserver(
    ([entry]) => {
      near = !!entry?.isIntersecting;
      queueIfNear();
    },
    { root, rootMargin: `${DEFER_MARGIN_PX}px 0px` },
  );
  const visible = new IntersectionObserver(
    ([entry]) => {
      if (!entry?.isIntersecting) return;
      dequeue?.();
      mount();
    },
    { root },
  );
  const scrollTarget: HTMLElement | Window = root ?? window;
  scrollTarget.addEventListener("scroll", queueIfNear, { passive: true });
  nearObserver.observe(placeholder);
  visible.observe(placeholder);
  return () => {
    scrollTarget.removeEventListener("scroll", queueIfNear);
    nearObserver.disconnect();
    visible.disconnect();
    dequeue?.();
  };
}

/**
 * How a section's slot came to render it (ChatSettingsSlots): "now" (on the first screen, or scrolled to), so its body
 * shows at once too; "later" (the rest, after Chat settings settled), so its body waits for the view as usual.
 */
const SlotRenderedContext = createContext<"now" | "later" | null>(null);

// Sections whose body has shown on a computer since the app loaded. A section's requests that only its body needs
// wait for this (useChatSettingsBodyShown), so opening Chat settings does not fetch for collapsed or unseen sections.
const bodiesShownStore = createStore<Record<string, true>>(() => ({}));

/** False until the section's body has shown, while ChatSettingsDeferQueriesContext says to wait; else true. */
export function useChatSettingsBodyShown(id: string): boolean {
  return useChatSettingsBodyShownWhen(id, useContext(ChatSettingsDeferQueriesContext));
}

/** useChatSettingsBodyShown for the drawer itself, which renders the context: `deferring` says whether bodies wait. */
export function useChatSettingsBodyShownWhen(id: string, deferring: boolean): boolean {
  const shown = useStore(bodiesShownStore, (state) => state[id] === true);
  return !deferring || shown;
}

let settleRuns = 0;

/**
 * While `deferring` (computers): false from the moment Chat settings opens until the open has settled (the background
 * queue, lib/background-preload.ts), so requests the first screen does not need wait for it. True otherwise.
 */
export function useChatSettingsOpenSettled(open: boolean, deferring: boolean): boolean {
  const [settled, setSettled] = useState(false);
  useEffect(() => {
    if (!open || !deferring) {
      setSettled(false);
      return;
    }
    let live = true;
    scheduleBackgroundPreload(
      `chat-settings-settled:${++settleRuns}`,
      () => {
        if (live) startTransition(() => setSettled(true));
      },
      0,
    );
    return () => {
      live = false;
    };
  }, [deferring, open]);
  return !deferring || settled;
}

function DeferredSectionBody({
  sectionId,
  defer: deferWanted,
  children,
}: {
  sectionId: string | undefined;
  defer: boolean;
  children: ReactNode;
}) {
  // A section its slot rendered for the view (or a jump) shows its body with it, with no measuring.
  const slotNow = useContext(SlotRenderedContext) === "now";
  const wanted = useStore(chatSettingsBodiesWanted, (state) => !!sectionId && state.has(sectionId));
  const defer = deferWanted && !slotNow && !wanted;
  const [reached, setReached] = useState(!defer);
  const show = reached || !defer;
  const placeholderRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!defer) setReached(true);
  }, [defer]);
  useEffect(() => {
    if (show && sectionId && !bodiesShownStore.getState()[sectionId]) {
      bodiesShownStore.setState({ [sectionId]: true });
    }
  }, [sectionId, show]);
  // Before the first paint: a body already on screen (a section you just expanded) shows at once, so no empty block
  // flashes. The rest wait for the observer, which loads them ahead of the scroll.
  useLayoutEffect(() => {
    if (show) return;
    const placeholder = placeholderRef.current;
    if (!placeholder) return;
    if (inView(placeholder, placeholder.closest<HTMLElement>(".ov-cs__scroll"))) {
      setReached(true);
      return;
    }
    return watchPlaceholder(placeholder, () => setReached(true));
  }, [show]);
  if (show) return <>{children}</>;
  // A still block, never a shimmer (an endless animation off screen repaints the panel every frame).
  return <div ref={placeholderRef} className="ov-cs-deferred" aria-busy="true" style={{ minHeight: "6rem" }} />;
}

// ── Section slots: on computers only the sections on the first screen render as Chat settings opens ──
//
// Every section used to render on open (header, help, pin, and the hooks and requests behind it), about 900 elements
// and two dozen requests, and each later mount restyled the whole page (the app's :has() rules): on an iPad sideways
// the first request left 2.3 s after the tap and the panel stuttered for 6-7 s (panel #24). Now the list first renders
// a light stand-in per section, picks the ones that fill the first screen (by the order the page shows them, with an
// estimated height), and renders those before the first paint. The rest render together once the tap's work has
// settled (the background queue, lib/background-preload.ts), or sooner when wanted: scrolled to, a jump (that section
// only), Tab, Edit, a popped-out section. A stand-in carries its section's id and order, so the saved arrangement,
// hidden sections and the Quick view place it like the section. Phones and tablets upright do the same, with the
// first screen being what the sheet's view shows (its Quick page, the All settings rows, or one page).

const SlotsContext = createContext<{ api: SlotsApi; active: boolean; rows: boolean } | null>(null);

/** Estimated height of a section not rendered yet: its header, plus the waiting body block while it is expanded. */
const SLOT_EXPANDED_PX = 160;
const SLOT_COLLAPSED_PX = 44;
/** The first screen reaches this far past the window's height, so a short estimate still fills it. */
const FIRST_SCREEN_EXTRA_PX = 240;
let slotBatches = 0;

/**
 * The waiting sections that fill the first screen, in the order the page shows them: the saved arrangement, else the
 * built-in order, read from the inline style of the list's child that holds each stand-in (no style or layout work).
 */
function pickFirstScreen(entries: Map<string, SlotEntry>, list: HTMLElement, mode: string, quickView: boolean) {
  const overhaul = useOverhaulStore.getState();
  const layout = overhaul.chatSettingsLayouts[mode];
  const hidden = new Set((layout?.hidden ?? []).filter((id) => id !== overhaul.chatSettingsRevealed));
  const orderOf = (element: Element | null) => {
    let child = element;
    while (child && child.parentElement !== list) child = child.parentElement;
    const value = child instanceof HTMLElement ? Number.parseFloat(child.style.order) : Number.NaN;
    return Number.isFinite(value) ? value : 0;
  };
  return pickFirstScreenSections(
    [...entries].map(([id, entry]) => ({
      id,
      estimate: entry.estimate,
      domOrder: orderOf(list.querySelector(`[data-ov-cs-slot][data-chat-settings-section="${CSS.escape(id)}"]`)),
    })),
    layout?.order ?? [],
    (id) => hidden.has(id) || (quickView && !isQuickPinned(layout, id)),
    window.innerHeight + FIRST_SCREEN_EXTRA_PX,
  );
}

/** Phones and tablets upright: the sections the sheet's current view shows (see pickMobileFirstScreenSections). */
function pickMobileFirstScreen(
  entries: Map<string, SlotEntry>,
  mode: string,
  view: MobileSlotsView,
  page: string | null,
) {
  const overhaul = useOverhaulStore.getState();
  const layout = overhaul.chatSettingsLayouts[mode];
  const hidden = new Set((layout?.hidden ?? []).filter((id) => id !== overhaul.chatSettingsRevealed));
  return pickMobileFirstScreenSections(
    [...entries.keys()],
    view,
    page,
    (id) => isQuickPinned(layout, id),
    (id) => hidden.has(id),
  );
}

/**
 * Wraps the Chat settings list (`list`, its scrolling element). `enabled`: not Edit, not a jump to one section.
 * `mobileView`: on phones and tablets upright, the sheet's view, where the first screen is what that view shows (the
 * Quick page's sections, the All settings rows, or one page) rather than what fills the window's height.
 */
export function ChatSettingsSlots({
  enabled,
  list,
  mode,
  quickView,
  mobileView = null,
  deferQueries,
  children,
}: {
  enabled: boolean;
  list: HTMLElement | null;
  mode: string;
  quickView: boolean;
  mobileView?: MobileSlotsView | null;
  /** Whether a section's own requests wait for its body (ChatSettingsDeferQueriesContext). */
  deferQueries: boolean;
  children: ReactNode;
}) {
  const [api] = useState(createSlotsApi);
  // Popped-out sections render from inside the list, so they all render while one is out.
  const poppedOut = useHostHasDetachedDrawers(CHAT_SETTINGS_WINDOW_ID);
  const active = enabled && !poppedOut;
  // A jump to one section (Find a setting, Ctrl+K) renders that section, not every waiting one.
  useEffect(() => (active ? registerOpenChatSettingsSlots(api) : undefined), [active, api]);
  const rows = mobileView !== null;
  const value = useMemo(() => ({ api, active, rows }), [api, active, rows]);
  const mobilePage = useMobileChatSettingsNav((state) => (state.view === "page" ? state.page : null));
  // Before the first paint: render the sections that fill the first screen.
  useLayoutEffect(() => {
    if (!active || !list || api.firstScreenPicked) return;
    api.firstScreenPicked = true;
    api.render(
      mobileView
        ? pickMobileFirstScreen(api.entries, mode, mobileView, mobilePage)
        : pickFirstScreen(api.entries, list, mode, quickView),
      "now",
    );
  }, [active, api, list, mode, mobilePage, mobileView, quickView]);
  // Phones and tablets upright: a page, or the All settings list, renders what it shows as it opens (a stand-in on a
  // hidden page is never seen, so it would wait for the rest).
  useLayoutEffect(() => {
    if (!active || !api.firstScreenPicked || !mobileView || mobileView === "quick") return;
    api.render(pickMobileFirstScreen(api.entries, mode, mobileView, mobilePage), "now");
  }, [active, api, mobilePage, mobileView, mode]);
  // The rest render together once the tap's work has settled, as a background task (one at a time, never under a
  // finger), as a low-priority render.
  useEffect(() => {
    if (!active) return;
    let cancelled = false;
    scheduleBackgroundPreload(
      `chat-settings-sections:${++slotBatches}`,
      () =>
        new Promise<void>((resolve) => {
          if (cancelled) return resolve();
          startTransition(() => api.render([...api.entries.keys()], "later"));
          // Resolve after the frame that shows them, so the queue's next task waits for it.
          requestAnimationFrame(() => setTimeout(resolve, 0));
        }),
      0,
    );
    return () => {
      cancelled = true;
    };
  }, [active, api]);
  // Tab walks every section: render the rest before focus moves on.
  useEffect(() => {
    if (!active) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Tab") return;
      const target = event.target as Element | null;
      if (!target?.closest?.(".ov-cs")) return;
      flushSync(() => api.render([...api.entries.keys()], "later"));
    };
    document.addEventListener("keydown", onKeyDown, true);
    return () => document.removeEventListener("keydown", onKeyDown, true);
  }, [active, api]);
  return (
    <SlotsContext.Provider value={value}>
      <ChatSettingsDeferQueriesContext.Provider value={deferQueries}>
        {children}
      </ChatSettingsDeferQueriesContext.Provider>
    </SlotsContext.Provider>
  );
}

const EMPTY_SLOTS_STORE = createStore<SlotsState>(() => ({ rendered: {} }));

interface ChatSettingsSectionProps {
  /** Stable id used to remember this section's expand/collapse state across reopens. */
  id?: string;
  label: string;
  icon?: ReactNode;
  count?: number;
  /** Short current value (a persona's name), shown on the section's row in the phone list. */
  summary?: string;
  /** Phones and tablets: the section's single control sits on its row in the list (see Drawer `mobileInline`). */
  mobileInline?: boolean;
  help?: string;
  style?: CSSProperties;
  initialOpen?: boolean;
  forceOpen?: boolean;
  contentClassName?: string;
  /** Popped out, the content fills its window (see Drawer `fill`). */
  fill?: boolean;
  /** Header buttons beside the help tip (see Drawer `actions`). */
  actions?: ReactNode;
  /** The same buttons in the title bar once the section is popped out (see Drawer `detachedHeaderControls`). */
  detachedHeaderControls?: ReactNode;
  /** Agents: the chat whose agent cards inside start folded and open one at a time (QC panel 8, V-90). */
  agentCardsOf?: string;
  children: ReactNode;
}

export function ChatSettingsSection({
  id,
  label,
  icon,
  count,
  summary,
  mobileInline,
  help,
  style,
  initialOpen = false,
  forceOpen = false,
  contentClassName,
  fill,
  actions,
  detachedHeaderControls,
  agentCardsOf,
  children,
}: ChatSettingsSectionProps) {
  const deferBodies = useContext(ChatSettingsDeferBodiesContext);
  const rememberedOpen = useUIStore((s) => (id ? s.chatSettingsExpandedSections[id] : undefined));
  const setSectionExpanded = useUIStore((s) => s.setChatSettingsSectionExpanded);
  // Remembered state wins once it exists; otherwise fall back to initialOpen.
  // The overhaul's Chat settings drawer (v1) shows sections expanded until the person collapses one.
  const defaultOpen = initialOpen || isOverhaulActive();
  const [open, setOpen] = useState(forceOpen || (rememberedOpen ?? defaultOpen));
  useEffect(() => {
    if (rememberedOpen !== undefined) setOpen(rememberedOpen);
    else if (defaultOpen) setOpen(true);
  }, [defaultOpen, rememberedOpen]);
  // Explicit navigation opens once; a later user collapse must still win.
  useEffect(() => {
    if (!forceOpen) return;
    setOpen(true);
    if (id) setSectionExpanded(id, true);
  }, [forceOpen, id, setSectionExpanded]);
  // Find a setting offers it while it is on screen (a section waiting to render counts: its title is known).
  useRegisterChatSettingsSection(id, label, help);
  const setOpenRemembered = (next: boolean) => {
    setOpen(next);
    if (id) setSectionExpanded(id, next);
  };
  // Computers: below the first screen, a light stand-in until ChatSettingsSlots renders it. A section inside another
  // one's body renders with it.
  const slots = useContext(SlotsContext);
  const outer = useContext(SlotRenderedContext);
  const gated = !!slots?.active && !!id && outer === null;
  const rendered = useStore(slots?.api.store ?? EMPTY_SLOTS_STORE, (state) =>
    id ? (state.rendered[id] ?? null) : null,
  );
  // Once rendered, a section stays (Edit or a popped-out section turn the slots off, and Tab renders the rest).
  const [kept, setKept] = useState<"now" | "later" | null>(() => (gated ? null : (outer ?? "later")));
  const want = gated ? rendered : (outer ?? "later");
  if (want && !kept) setKept(want);
  const shown = kept ?? want;
  const standInRef = useRef<HTMLDivElement>(null);
  // Phones and tablets upright show each section as a one-line row (or a page of its own), whatever its open state.
  const standInHeight = open && !slots?.rows ? SLOT_EXPANDED_PX : SLOT_COLLAPSED_PX;
  if (gated && !shown) slots.api.entries.set(id, { estimate: standInHeight });
  useEffect(() => {
    if (!slots || !id) return;
    const { entries } = slots.api;
    return () => {
      entries.delete(id);
    };
  }, [id, slots]);
  // Scrolled to (or near it, once the list moves): render it now, with its body.
  useEffect(() => {
    const standIn = standInRef.current;
    if (shown || !standIn || !slots || !id) return;
    return watchPlaceholder(standIn, () => slots.api.render([id], "now"));
  }, [id, shown, slots]);
  if (!shown && id) {
    return (
      <div
        ref={standInRef}
        data-chat-settings-section={id}
        data-ov-cs-slot=""
        aria-hidden="true"
        style={{ ...style, height: standInHeight }}
      />
    );
  }

  const drawer = (
    <Drawer
      id={id}
      title={label}
      icon={icon}
      count={count}
      rowValue={summary}
      mobileInline={mobileInline}
      help={help}
      open={open}
      onOpenChange={setOpenRemembered}
      style={style}
      bodyClassName={contentClassName}
      fill={fill}
      actions={
        id ? (
          <>
            <ChatSettingsPinButton sectionId={id} title={label} />
            {actions}
          </>
        ) : (
          actions
        )
      }
      detachedHeaderControls={detachedHeaderControls}
      rootAttributes={{ "data-chat-settings-section": id }}
    >
      <DeferredSectionBody sectionId={id} defer={deferBodies && !forceOpen}>
        {agentCardsOf ? (
          <AgentCardAccordionContext.Provider value={agentCardsOf}>{children}</AgentCardAccordionContext.Provider>
        ) : (
          children
        )}
      </DeferredSectionBody>
    </Drawer>
  );
  return outer === null && shown ? (
    <SlotRenderedContext.Provider value={shown}>{drawer}</SlotRenderedContext.Provider>
  ) : (
    drawer
  );
}
