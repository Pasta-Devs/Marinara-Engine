// ──────────────────────────────────────────────
// UI overhaul, phones and tablets: the top bar, the Stack menu and All Tabs
//
// Home on the left; Chat settings, All Tabs and the Library on the right. The
// Library button opens the one sidebar (Chats | Library) as a slide-over page. The bottom of the screen stays free for the
// message composer. Tabs are not shown in the bar; they live in a
// Safari-style All Tabs viewer, opened from the Stack menu.
// ──────────────────────────────────────────────
import { TrackersButton, trackersButtonShown } from "./TrackersButton";
import { scrollBehavior } from "../../lib/reduced-motion";
import { toggleChatSettings as toggleChatSettingsWindow } from "../../lib/chat-settings-close";
import { Fragment, useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useTranslation } from "react-i18next";
import { ArrowUp, Check, Home, Layers, MessageCircle, Plus, Search, Settings2, X } from "lucide-react";
import { PancakeIcon } from "../../lib/pancake-icon";
import type { Chat } from "@marinara-engine/shared";
import { useUIStore } from "../../stores/ui.store";
import { useChatStore } from "../../stores/chat.store";
import { CHAT_SETTINGS_WINDOW_ID, useFloatingWindowStore } from "../../stores/floating-window.store";
import { overhaulTabKey, useOverhaulStore, type OverhaulTab } from "../../stores/overhaul.store";
import { useChats } from "../../hooks/use-chats";
import { useLocalizedUiText } from "../../localization/use-localized-ui-text";
import { cn } from "../../lib/utils";
import { preloadChatSettingsDrawer } from "../chat/ChatCommonOverlays";
import {
  ChatSettingsSummary,
  TabIcon,
  useTabPicture,
  TabLabel,
  TabPresence,
  TabDraftDot,
  activateTab,
  closeTabAndMove,
  goHome,
  offerReopenClosedTab,
  openPromptViewerTab,
  useCurrentTab,
  useTabBookkeeping,
  usePublishTopBarHeight,
  DocumentTitle,
  GamePaneToggle,
  useGamePaneToggleShown,
  useTabLabelText,
} from "./OverhaulTopBar";
import { useOverlayFocus } from "../../hooks/use-overlay-focus";
import { inertOutside } from "../../lib/inert-outside";
import { useNavigationKeys } from "./use-navigation-keys";
import { useTabScrollMemory } from "./use-tab-scroll-memory";
import { MobileSidePage } from "./SidePane";
import { useHorizontalSwipe, type SwipeDirection } from "./use-horizontal-swipe";
import { pressMobileLibraryButton } from "./library-navigation";

/** Leave the Chats list or a mobile side panel before showing something else in the main area. */
function closeMobilePanels() {
  const ui = useUIStore.getState();
  // Professor Mari's full-screen sheet too, keeping her thread and what was typed (QC panel 4 #23c).
  ui.closeOmnibarKeepingDraft();
  ui.setSidebarOpen(false);
  if (ui.rightPanelOpen) ui.closeRightPanel();
  // The Chats / Library page too: swiping to another tab left it open over the new tab (Nov 14).
  const overhaul = useOverhaulStore.getState();
  if (overhaul.mobileSidePageOpen) overhaul.setMobileSidePageOpen(false);
}

function useWideEnoughForLabel() {
  const query = "(min-width: 600px)";
  const [wide, setWide] = useState(() => typeof window !== "undefined" && window.matchMedia(query).matches);
  useEffect(() => {
    const mq = window.matchMedia(query);
    const update = () => setWide(mq.matches);
    mq.addEventListener("change", update);
    return () => mq.removeEventListener("change", update);
  }, []);
  return wide;
}

/** One tab as a card in the All Tabs grid. */
function TabCard({
  tab,
  chats,
  on,
  query,
  onClose,
}: {
  tab: OverhaulTab | null;
  chats: Chat[];
  on: boolean;
  query: string;
  onClose?: () => void;
}) {
  const localize = useLocalizedUiText();
  const ref = useRef<HTMLDivElement | null>(null);
  const [hidden, setHidden] = useState(false);
  // Opening All Tabs shows the current tab's whole card, its name (and draft ring) included (AC6).
  const shownOnce = useRef(false);
  useLayoutEffect(() => {
    if (shownOnce.current || !on) return;
    shownOnce.current = true;
    ref.current?.scrollIntoView({ block: "nearest" });
  }, [on]);
  useLayoutEffect(() => {
    const text = ref.current?.querySelector(".ovm-tabcard__label")?.textContent ?? "";
    setHidden(Boolean(query) && !text.toLowerCase().includes(query.toLowerCase()));
  });
  const picture = useTabPicture(tab, chats);
  const [pictureFailed, setPictureFailed] = useState(false);
  const kindLabel = tab
    ? localize(
        tab.kind === "chat"
          ? (() => {
              const mode = chats.find((chat) => chat.id === tab.id)?.mode;
              return mode === "conversation" ? "Conversation" : mode === "game" ? "Game" : "Roleplay";
            })()
          : tab.kind === "character"
            ? "Character"
            : tab.kind === "persona"
              ? "Persona"
              : tab.kind === "lorebook"
                ? "Lorebook"
                : tab.kind === "preset"
                  ? "Preset"
                  : tab.kind === "mari"
                    ? "Professor Mari"
                    : tab.kind === "schedules"
                      ? "Schedules"
                      : tab.kind === "prompt-viewer"
                        ? "AIO"
                        : tab.kind === "app"
                          ? "App"
                          : "Library",
      )
    : localize("Home");
  return (
    <div ref={ref} className={cn("ovm-tabcard", on && "is-on")} hidden={hidden}>
      <button
        type="button"
        className="ovm-tabcard__main"
        aria-current={on ? "page" : undefined}
        onClick={() => {
          useOverhaulStore.getState().setAllTabsOpen(false);
          closeMobilePanels();
          if (tab) activateTab(tab);
          else goHome();
        }}
      >
        <span className={cn("ovm-tabcard__thumb", picture && !pictureFailed && "has-pic")} aria-hidden="true">
          {picture && !pictureFailed ? (
            <img className="ovm-tabcard__pic" src={picture} alt="" onError={() => setPictureFailed(true)} />
          ) : tab ? (
            <span className="ovm-tabcard__glyph">
              <TabIcon tab={tab} chats={chats} code={false} />
            </span>
          ) : (
            <img className="ovm-tabcard__logo" src="/icon-192.png" alt="" />
          )}
          <span className="ovm-tabcard__kind">{kindLabel}</span>
          {tab ? <TabPresence tab={tab} chats={chats} /> : null}
        </span>
        <span className="ovm-tabcard__label">
          {tab ? (
            <>
              <TabLabel tab={tab} chats={chats} />
              <TabDraftDot tab={tab} current={on} />
            </>
          ) : (
            <span className="ov-tab__label">
              <Home size={14} aria-hidden="true" /> {localize("Home")}
            </span>
          )}
        </span>
      </button>
      {tab && onClose ? <TabCardClose tab={tab} chats={chats} onClose={onClose} /> : null}
    </div>
  );
}

/** A card's ✕, named after its tab like the desktop strip's ("Close Wren - smuggling run"), QC panel 6 p7-03. */
function TabCardClose({ tab, chats, onClose }: { tab: OverhaulTab; chats: Chat[]; onClose: () => void }) {
  const { t } = useTranslation();
  const label = t("ui.tabs.closeNamed", { name: useTabLabelText(tab, chats) });
  return (
    <button type="button" className="ovm-tabcard__close" aria-label={label} onClick={onClose}>
      <X size={16} />
    </button>
  );
}

/** Safari's All Tabs: every open tab as a card, + for a new one, Done to go back. */
function AllTabsViewer({ chats, current }: { chats: Chat[]; current: OverhaulTab | null }) {
  const localize = useLocalizedUiText();
  const tabs = useOverhaulStore((s) => s.tabs);
  const tabGroups = useOverhaulStore((s) => s.tabGroups);
  const setOpen = useOverhaulStore((s) => s.setAllTabsOpen);
  const [query, setQuery] = useState("");
  const currentKey = current ? overhaulTabKey(current) : null;
  // A modal grid (QC panel 6 p7-03): the page behind is inert, focus moves to the current tab's card and stays in
  // the grid, Escape closes it and focus goes back to the All tabs button. The inert effect comes first: its undo
  // runs before focus is handed back.
  const rootRef = useRef<HTMLDivElement | null>(null);
  useLayoutEffect(() => (rootRef.current ? inertOutside(rootRef.current) : undefined), []);
  useOverlayFocus(rootRef, { onEscape: () => setOpen(false), initialFocus: ".ovm-tabcard.is-on .ovm-tabcard__main" });
  const count = tabs.length + 1;
  return createPortal(
    <div ref={rootRef} className="ovm-alltabs" role="dialog" aria-modal="true" aria-label={localize("All tabs")}>
      <header className="ovm-alltabs__head">
        {count} {localize(count === 1 ? "Tab" : "Tabs")}
      </header>
      <div className="ovm-alltabs__grid">
        <TabCard tab={null} chats={chats} on={current === null} query={query} />
        {tabs.map((tab, index) => {
          const key = overhaulTabKey(tab);
          // A tab group (made on a computer) gets a heading across the grid, over its tabs, which sit together.
          const group = tab.group ? tabGroups[tab.group] : undefined;
          const startsGroup = group && tabs[index - 1]?.group !== tab.group;
          const card = (
            <TabCard
              key={key}
              tab={tab}
              chats={chats}
              on={key === currentKey}
              query={query}
              onClose={() => closeTabAndMove(tab, tabs, currentKey, () => offerReopenClosedTab(tab))}
            />
          );
          // …and the tabs after a group are set apart from it again by a line.
          const endsGroup = !tab.group && Boolean(tabs[index - 1]?.group);
          if (query.trim()) return card;
          if (endsGroup)
            return (
              <Fragment key={key}>
                <div className="ovm-alltabs__group ovm-alltabs__group--end" aria-hidden="true" />
                {card}
              </Fragment>
            );
          if (!startsGroup) return card;
          const size = tabs.filter((other) => other.group === tab.group).length;
          return (
            <Fragment key={key}>
              <div className="ovm-alltabs__group">
                <Layers size={15} aria-hidden="true" />
                <span className="ovm-alltabs__group-name">{group.name}</span>
                <span className="ov-tab__count">{size}</span>
              </div>
              {card}
            </Fragment>
          );
        })}
      </div>
      <footer className="ovm-alltabs__foot">
        {/* Icon buttons with a word under them: a bare "+" read as a mystery and the pancake as a sticker (QC panel 7,
            p6-10). In the top bar's order on a computer: "New tab" (Search there), then AIO; no Settings here
            (owner, Dec 12: Settings stays in the Library). "New tab" opens Search, where anything you pick opens in a tab. */}
        <button
          type="button"
          className="ovm-alltabs__tool"
          aria-label={localize("New tab: search or open anything")}
          onClick={() => {
            setOpen(false);
            useUIStore.getState().setOmnibarOpen(true);
          }}
        >
          <span className="ovm-round" aria-hidden="true">
            <Plus size={24} />
          </span>
          <span className="ovm-alltabs__cap" aria-hidden="true">
            {localize("New tab")}
          </span>
        </button>
        <button
          type="button"
          className={cn("ovm-alltabs__tool", currentKey === "prompt-viewer:main" && "is-on")}
          aria-label={localize("AIO: All-in-one prompt viewer")}
          aria-pressed={currentKey === "prompt-viewer:main"}
          onClick={() => {
            setOpen(false);
            closeMobilePanels();
            openPromptViewerTab();
          }}
        >
          <span className="ovm-round" aria-hidden="true">
            <PancakeIcon size={22} />
          </span>
          <span className="ovm-alltabs__cap" aria-hidden="true">
            {localize("AIO")}
          </span>
        </button>
        <label className="ovm-alltabs__search">
          <Search size={18} aria-hidden="true" />
          <input
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder={localize("Search tabs")}
            aria-label={localize("Search tabs")}
          />
        </label>
        <button
          type="button"
          className="ovm-round ovm-round--accent"
          aria-label={localize("Done")}
          onClick={() => setOpen(false)}
        >
          <Check size={24} />
        </button>
      </footer>
    </div>,
    document.body,
  );
}

export function OverhaulMobileTopBar() {
  // An iPad held upright with a keyboard gets the same tab and Back keys as one held sideways (QC panel 3 p6-11).
  useNavigationKeys(closeMobilePanels);
  const barRef = useRef<HTMLElement | null>(null);
  usePublishTopBarHeight(barRef);
  const localize = useLocalizedUiText();
  const { t } = useTranslation();
  const { data: chats = [] } = useChats();
  const current = useCurrentTab();
  // A phone's title shows the chat mode's symbol without its CO / RP / GM code, so the chat's name keeps the room
  // (QC panel 3 p7-04, p8-07); screen readers still hear the mode. A tablet has room for the code.
  const roomForModeCode = useWideEnoughForLabel();
  const currentKey = current ? overhaulTabKey(current) : null;
  useTabScrollMemory(current && current.kind !== "chat" ? currentKey : null);
  useTabBookkeeping(current, chats);
  const sidebarOpen = useUIStore((s) => s.sidebarOpen);
  // Settings → Appearance → Layout "Library side": on the left, the Library button sits beside the logo and its
  // page slides in from the left, as on a computer (owner, Dec 6: consistency, left-handed use).
  const libraryLeft = useUIStore((s) => s.sidebarSide === "left");
  const rightPanelOpen = useUIStore((s) => s.rightPanelOpen);
  const activeChatId = useChatStore((s) => s.activeChatId);
  const chatSettingsOpen = useFloatingWindowStore((s) => s.open[CHAT_SETTINGS_WINDOW_ID] === true);
  const allTabsOpen = useOverhaulStore((s) => s.allTabsOpen);
  const tabCount = useOverhaulStore((s) => s.tabs.length);
  const swipeGestures = useUIStore((s) => s.swipeGestures);
  // Browse online covers the Characters or Lorebooks page: the bar names it, and the page has its own Back.
  const botBrowserOpen = useUIStore((s) => s.botBrowserOpen);
  // The Chats / Library page covers the whole screen under the bar: the bar names it, not the page beneath
  // (QC panel 6, p9-10: "Settings" over the chat list).
  const sidePageOpen = useOverhaulStore((s) => s.mobileSidePageOpen);
  const sidePane = useOverhaulStore((s) => s.sidePane);
  const browsingOnline = botBrowserOpen && !sidebarOpen;
  // Swiping the title moves through the open tabs in strip order (Home sits before the first).
  const tabSteps = (direction: SwipeDirection) => {
    const tabs = useOverhaulStore.getState().tabs;
    const index = currentKey ? tabs.findIndex((tab) => overhaulTabKey(tab) === currentKey) : -1;
    return { tabs, next: direction === "left" ? index + 1 : index - 1 };
  };
  // The whole bar takes the swipe (panel 3, PT5; round 2, AC5); only the title inside it moves, clipped
  // to its box so it never slides over the icons (PP9).
  const titleSwipe = useHorizontalSwipe({
    enabled: swipeGestures && !sidebarOpen && tabCount > 0,
    maxFollow: 48,
    moveTarget: (el) => el.querySelector<HTMLElement>(".ovm-title__inner"),
    canSwipe: (direction) => {
      const { tabs, next } = tabSteps(direction);
      return next >= -1 && next < tabs.length;
    },
    onSwipe: (direction) => {
      const { tabs, next } = tabSteps(direction);
      closeMobilePanels();
      if (next < 0) goHome();
      else if (tabs[next]) activateTab(tabs[next]);
    },
  });

  const activeChat = activeChatId ? chats.find((chat) => chat.id === activeChatId) : undefined;
  const gamePaneToggleShown = useGamePaneToggleShown(activeChat);
  const chatOnScreen = current?.kind === "chat" && activeChat && !sidebarOpen && !rightPanelOpen;
  const titleShowsHome = !sidebarOpen && !browsingOnline && !current;
  const modeLabel = activeChat
    ? localize(activeChat.mode === "conversation" ? "Conversation" : activeChat.mode === "game" ? "Game" : "Roleplay")
    : "";

  const toggleChatSettings = (button: HTMLButtonElement) => {
    void preloadChatSettingsDrawer();
    toggleChatSettingsWindow(button);
  };

  return (
    <header
      ref={barRef}
      data-component="TopBar"
      data-mari-part="top-bar"
      data-overhaul-topbar="mobile"
      className="ovm-topbar"
      // The bar sits inside <main> here, where a <header> is no landmark: it is the page's navigation (QC panel 3 p7-15).
      role="navigation"
      aria-label={localize("Top bar")}
      // The whole bar takes the tab swipe, its icons included (a tap still taps them): it used to stop at
      // the Chat settings button (keyboard QC round 2, AC5).
      {...titleSwipe}
    >
      <DocumentTitle tab={current} chats={chats} />
      {/* Three columns with equal sides, so the title sits in the true centre. */}
      <div className="ovm-topbar__side">
        {/* Home stays one tap away on Browse online too; the page has its own Back (new-user panel PH-11). */}
        <button
          type="button"
          className={cn("ovm-icon-btn ovm-logo-btn", !current && !sidebarOpen && !browsingOnline && "is-on")}
          aria-label={localize("Home")}
          title={localize("Home")}
          onClick={() => {
            closeMobilePanels();
            goHome();
          }}
        >
          {/* The logo is the Home button, as on a computer (owner, Dec 6). */}
          <img
            className="ovm-logo-btn__mark"
            src="/favicon.png"
            srcSet="/favicon.png 1x, /icon-192.png 3x"
            alt=""
            aria-hidden="true"
          />
        </button>
        {libraryLeft ? <MobileLibraryButton /> : null}
      </div>
      <button
        type="button"
        className="ovm-title"
        onClick={() => useUIStore.getState().setOmnibarOpen(true)}
        // Named by what it shows (the chat, its mode and model), so VoiceOver says which chat this is and Voice
        // Control finds it by its visible name; what it does is its description (QC panel 3 p7-03). On Home it
        // would read "Home" like the logo beside it, so there it says what it does first (QC panel 6 p7-11).
        aria-label={titleShowsHome ? localize("Search or open anything, Home") : undefined}
        aria-describedby={titleShowsHome ? undefined : "ovm-title-purpose"}
        data-tour="omnibar-button"
      >
        <span id="ovm-title-purpose" hidden>
          {localize("Search or open anything")}
        </span>
        <span className="ovm-title__inner">
          {sidebarOpen || sidePageOpen ? (
            <span className="ovm-title__text">
              <b>{localize(sidebarOpen || sidePane === "chats" ? "Chats" : "Library")}</b>
            </span>
          ) : browsingOnline ? (
            <span className="ovm-title__text">
              <b>{localize("Browse online")}</b>
            </span>
          ) : current?.kind === "chat" && activeChat ? (
            <>
              <TabIcon tab={current} chats={chats} code={roomForModeCode ? true : "spoken"} />
              <span className="sr-only">, </span>
              <span className="ovm-title__text">
                <TabLabel tab={current} chats={chats} />
                {/* The summary brings its own ", " for screen readers, only when it has a model to read. */}
                <ChatSettingsSummary chat={activeChat} fallback={modeLabel} modelOnly />
              </span>
            </>
          ) : current ? (
            <>
              <TabIcon tab={current} chats={chats} />
              <span className="ovm-title__text">
                <TabLabel tab={current} chats={chats} />
              </span>
            </>
          ) : (
            // The logo lives in the Home button now, so the title is just the word (owner, Dec 6).
            <span className="ovm-title__text">
              <b>{localize("Home")}</b>
            </span>
          )}
        </span>
      </button>
      <div className="ovm-topbar__side ovm-topbar__side--end">
        {chatOnScreen ? (
          <button
            type="button"
            className={cn("ovm-icon-btn", chatSettingsOpen && "is-on")}
            aria-expanded={chatSettingsOpen}
            aria-label={localize("Chat settings")}
            title={localize("Chat settings")}
            data-window-opener={CHAT_SETTINGS_WINDOW_ID}
            onClick={(event) => toggleChatSettings(event.currentTarget)}
          >
            <Settings2 size={22} />
          </button>
        ) : null}
        {/* Roleplay with agents on: Trackers, in the place Game chats keep their pane button (owner call 10). */}
        {chatOnScreen && activeChat && trackersButtonShown(activeChat) ? (
          <TrackersButton chatId={activeChat.id} touch showLabel={false} />
        ) : null}
        {/* Party, Inventory, Journal, Map and Sessions, as on a computer; the pane opens over the scene. */}
        {chatOnScreen && gamePaneToggleShown ? <GamePaneToggle touch /> : null}
        {/* Safari's tabs button: the open-tab count, one tap to All Tabs. */}
        <button
          type="button"
          className={cn("ovm-icon-btn", allTabsOpen && "is-on")}
          // The count is drawn, not spoken: the name carries it (QC panel 6 p7-11).
          aria-label={t("ui.overhaul.mobile.allTabsCount", { count: tabCount + 1 })}
          title={localize("All tabs")}
          onClick={() => {
            useUIStore.getState().closeOmnibarKeepingDraft();
            useOverhaulStore.getState().setAllTabsOpen(!allTabsOpen);
          }}
          data-tour="tab-strip"
        >
          <span className="ovm-tabs-icon" aria-hidden="true">
            <span className="ovm-tabs-icon__count">{tabCount + 1}</span>
          </span>
        </button>
        {libraryLeft ? null : <MobileLibraryButton />}
      </div>
      {allTabsOpen ? <AllTabsViewer chats={chats} current={current} /> : null}
      <MobileSidePage />
      <JumpToTop viewKey={currentKey} />
    </header>
  );
}

/**
 * The Library (Stack) button. It sits top-right on every phone screen, the chat list included, so that
 * corner always means Library (panel 3, PV7: "+ New" there made chats by accident).
 */
export function MobileLibraryButton({ tour = true }: { tour?: boolean }) {
  const localize = useLocalizedUiText();
  const open = useOverhaulStore((s) => s.mobileSidePageOpen);
  // On while the page shows, on Chats too, and named for the view it shows; pressed, it closes the page (Dec 11).
  const chatsShown = useOverhaulStore((s) => s.mobileSidePageOpen && s.sidePane === "chats");
  const name = localize(chatsShown ? "Chats" : "Library");
  const wide = useWideEnoughForLabel();
  return (
    <button
      type="button"
      className={cn("ovm-stack-btn", open && "is-on", wide && "has-label")}
      aria-expanded={open}
      aria-label={name}
      title={name}
      onClick={pressMobileLibraryButton}
      data-tour={tour ? "panel-buttons" : undefined}
    >
      {chatsShown ? <MessageCircle size={22} aria-hidden="true" /> : <Layers size={22} aria-hidden="true" />}
      {wide ? <span>{name}</span> : null}
    </button>
  );
}

/** The Home row for the top line of the Chats list (between the title and its + and close buttons). */
export function MobileChatsHomeButton() {
  const localize = useLocalizedUiText();
  return (
    <button
      type="button"
      className="ovm-chats-home"
      onClick={() => {
        closeMobilePanels();
        goHome();
      }}
    >
      <Home size={18} aria-hidden="true" />
      <span>{localize("Home")}</span>
    </button>
  );
}

/** Library pages, editors, Settings and Docs: the scroll areas that get a jump-to-top button. */
const JUMP_SCROLLERS =
  ".ov-gallery, .ov-settings, .ov-ed, .ov-lv, .ov-docs__reader, .ov-docs__nav, .ov-libpage, .mari-editor-content";
const JUMP_MIN_SCROLL = 240;

/**
 * Bottom-right button that appears on a Library page once the reader is well down it and scrolls back
 * up (the moment they are looking for the top). Scrolling down or reaching the top hides it.
 */
/** Kept-alive tabs stay in the page while hidden, so being connected is not enough: the page must be what the user sees. */
function jumpTargetOnScreen(el: HTMLElement) {
  if (!el.isConnected || el.getClientRects().length === 0) return false;
  if (el.checkVisibility && !el.checkVisibility({ visibilityProperty: true, opacityProperty: true })) return false;
  const r = el.getBoundingClientRect();
  const x = Math.min(Math.max(r.left + r.width / 2, 0), window.innerWidth - 1);
  const y = Math.min(Math.max(r.top + Math.min(r.height / 2, 80), 0), window.innerHeight - 1);
  const hit = document.elementFromPoint(x, y);
  return !!hit && (el.contains(hit) || hit.closest(".ovm-jump-top") !== null);
}

function JumpToTop({ viewKey }: { viewKey: string | null }) {
  const localize = useLocalizedUiText();
  const [target, setTarget] = useState<HTMLElement | null>(null);
  const last = useRef(new WeakMap<HTMLElement, number>());
  // It belongs to the page it was scrolled on: another tab (a chat, where it sat on Send) never shows it (AC10).
  useEffect(() => setTarget(null), [viewKey]);
  // A page can scroll on its way out (tab scroll memory, unmount), so a shown button keeps checking that its page is
  // still the one on screen and goes away when it is not.
  useEffect(() => {
    if (!target) return;
    const timer = window.setInterval(() => {
      if (!jumpTargetOnScreen(target)) setTarget(null);
    }, 400);
    return () => window.clearInterval(timer);
  }, [target]);
  useEffect(() => {
    const onScroll = (event: Event) => {
      const el = event.target;
      if (!(el instanceof HTMLElement) || !el.matches(JUMP_SCROLLERS) || !jumpTargetOnScreen(el)) return;
      const top = el.scrollTop;
      const previous = last.current.get(el) ?? top;
      last.current.set(el, top);
      if (top < JUMP_MIN_SCROLL || top > previous + 2) setTarget(null);
      else if (top < previous - 2) setTarget(el);
    };
    document.addEventListener("scroll", onScroll, { capture: true, passive: true });
    return () => document.removeEventListener("scroll", onScroll, { capture: true });
  }, []);
  if (!target || !jumpTargetOnScreen(target)) return null;
  return createPortal(
    <button
      type="button"
      className="ovm-jump-top"
      aria-label={localize("Jump to top")}
      title={localize("Jump to top")}
      onClick={() => {
        target.scrollTo({ top: 0, behavior: scrollBehavior() });
        setTarget(null);
      }}
    >
      <ArrowUp size={22} aria-hidden="true" />
    </button>,
    document.body,
  );
}
