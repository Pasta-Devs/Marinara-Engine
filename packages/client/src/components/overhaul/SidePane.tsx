// ──────────────────────────────────────────────
// UI overhaul: the one sidebar (right side)
//
// Chats and the Library share one sidebar on the right, with a Chats | Library
// switch at its top. Desktop shows it as the right pane (the top bar's Library
// button opens and hides it). Phones and tablets show the same sidebar as a page
// that slides over from the right (the Library button at the top right), with
// Settings, Docs and All Tabs pinned at the bottom of its Library view.
// ──────────────────────────────────────────────
import { onRovingTabsKeyDown } from "../../hooks/roving-tabs";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { CircleHelp, Layers, MessageCircle, Settings } from "lucide-react";
import { useUIStore } from "../../stores/ui.store";
import { useChatStore } from "../../stores/chat.store";
import { useOverhaulStore, type LibrarySection, type OverhaulSidePane } from "../../stores/overhaul.store";
import { useLocalizedUiText } from "../../localization/use-localized-ui-text";
import { cn } from "../../lib/utils";
import { ChatSidebar } from "../layout/ChatSidebar";
import { LibraryNav, useLibraryCountLabel, useLibraryCounts } from "./LibraryNav";
import { LIBRARY_SECTIONS, openLibrarySection } from "./library-navigation";
import { batchBackLayers } from "../../lib/back-navigation";
import { useOverlayFocus } from "../../hooks/use-overlay-focus";
import { inertOutside } from "../../lib/inert-outside";

/** The Chats | Library switch at the top of the sidebar. */
/** PH-13: the first Library > Docs of a visit opens the guide list, not a guide left open last time. */
let docsIndexShown = false;

function SidePaneSwitch() {
  const localize = useLocalizedUiText();
  const view = useOverhaulStore((s) => s.sidePane);
  const setView = useOverhaulStore((s) => s.setSidePane);
  const options: { id: OverhaulSidePane; label: string; Icon: typeof Layers; tour: string }[] = [
    { id: "chats", label: "Chats", Icon: MessageCircle, tour: "sidebar-toggle" },
    { id: "library", label: "Library", Icon: Layers, tour: "library-switch" },
  ];
  return (
    <div
      className="ov-sideswitch"
      role="tablist"
      aria-label={localize("Sidebar")}
      onKeyDown={(event) => onRovingTabsKeyDown(event)}
    >
      {options.map(({ id, label, Icon, tour }) => (
        <button
          key={id}
          type="button"
          role="tab"
          aria-selected={view === id}
          tabIndex={view === id ? 0 : -1}
          className={cn("ov-sideswitch__btn", view === id && "is-on")}
          onClick={() => setView(id)}
          data-tour={tour}
        >
          <Icon size={15} aria-hidden="true" />
          <span>{localize(label)}</span>
        </button>
      ))}
    </div>
  );
}

/** Desktop: the right pane. */
export function OverhaulSidePane() {
  const view = useOverhaulStore((s) => s.sidePane);
  const chatsKept = useKeptOnceShown(view === "chats");
  return (
    <div className="ov-sidepane" data-component="OverhaulSidePane" data-view={view}>
      <SidePaneSwitch />
      <div className="ov-sidepane__body" data-tour={view === "chats" ? "sidebar" : undefined}>
        {chatsKept ? (
          <div className="ov-sidepane__view" hidden={view !== "chats"}>
            <ChatSidebar />
          </div>
        ) : null}
        {view === "chats" ? null : <LibraryNav />}
      </div>
    </div>
  );
}

/**
 * True from the first time `shown` is true. The chat list stays mounted (hidden) once it has been seen:
 * building it again (40 rows and their pictures) each time Chats was picked took half a second on a
 * phone and longer on an iPad (Nov 14).
 */
function useKeptOnceShown(shown: boolean) {
  const [kept, setKept] = useState(shown);
  if (shown && !kept) setKept(true);
  return kept || shown;
}

/** Close the phone page, then run what a row asked for. */
function closeSidePage() {
  useOverhaulStore.getState().setMobileSidePageOpen(false);
}

/** Phones and tablets: the Library view, as today's Stack menu, rows then Settings, Docs and All Tabs. */
function MobileLibraryList() {
  const localize = useLocalizedUiText();
  const tabCount = useOverhaulStore((s) => s.tabs.length);
  // The same counts as the desktop Library pane.
  const counts = useLibraryCounts();
  const countLabel = useLibraryCountLabel();
  const pick = (run: () => void) => () => {
    closeSidePage();
    run();
  };
  // A section picked here: back from it comes back to this list (QC Nov 22). One batch, so the list page's back entry
  // is handed to the section (and one more pushed for the way back here) inside this tap, where Safari keeps it.
  const pickSection = (section: LibrarySection) => () =>
    batchBackLayers(() => {
      closeSidePage();
      useOverhaulStore.getState().setLibraryHubReturn(true);
      openLibrarySection(section);
    });
  const rows = LIBRARY_SECTIONS.filter((entry) => entry.id !== "settings");
  return (
    <div className="ovm-sidepage__library">
      <nav className="ovm-sidepage__rows" aria-label={localize("Library")} data-tour="library-nav">
        {rows.map((entry) => {
          const Icon = entry.icon;
          return (
            <button
              key={entry.id}
              type="button"
              className="ovm-stack-menu__row"
              onClick={pickSection(entry.id)}
              data-tour={`library-row-${entry.id}`}
            >
              <Icon size={20} aria-hidden="true" />
              <span>{localize(entry.label)}</span>
              {counts[entry.id] !== undefined ? (
                <small title={countLabel(entry.id, counts[entry.id])}>{counts[entry.id]}</small>
              ) : null}
            </button>
          );
        })}
      </nav>
      <div className="ovm-sidepage__dock">
        <button type="button" className="ovm-stack-menu__tile" onClick={pickSection("settings")}>
          <Settings size={22} aria-hidden="true" />
          <span>{localize("Settings")}</span>
        </button>
        <button
          type="button"
          className="ovm-stack-menu__tile"
          onClick={pick(() => {
            useUIStore.getState().closeAllDetails();
            if (!docsIndexShown) useOverhaulStore.getState().setDocsPath("main", null);
            docsIndexShown = true;
            useOverhaulStore.getState().openDocs(null);
          })}
        >
          <CircleHelp size={22} aria-hidden="true" />
          <span>{localize("Docs")}</span>
        </button>
        <button
          type="button"
          className="ovm-stack-menu__tile"
          onClick={pick(() => useOverhaulStore.getState().setAllTabsOpen(true))}
        >
          <span className="ovm-tabs-icon" aria-hidden="true">
            <span className="ovm-tabs-icon__count">{tabCount + 1}</span>
          </span>
          <span>{localize("All tabs")}</span>
        </button>
      </div>
    </div>
  );
}

/** Phones and tablets: the sidebar as a page that slides over from the right, under the top bar. */
export function MobileSidePage() {
  const localize = useLocalizedUiText();
  const open = useOverhaulStore((s) => s.mobileSidePageOpen);
  const view = useOverhaulStore((s) => s.sidePane);
  const activeChatId = useChatStore((s) => s.activeChatId);
  // With the Library on the left (Settings → Appearance → Layout) the page slides in from the left.
  const fromLeft = useUIStore((s) => s.sidebarSide === "left");
  // Opening a chat from the list (or anywhere) closes the page so the chat shows.
  const lastChat = useRef(activeChatId);
  useEffect(() => {
    if (lastChat.current === activeChatId) return;
    lastChat.current = activeChatId;
    closeSidePage();
  }, [activeChatId]);
  // The page covers everything under the top bar, so it is treated like the Message actions sheet (QC panel 6
  // p7-10): what lies behind it is inert for VoiceOver and Tab, focus moves in, Escape closes it and focus goes back
  // to the button that opened it. The top bar stays live (its Library and Home buttons close the page), so the page
  // doesn't claim aria-modal, which would hide that bar from VoiceOver. The inert effect comes first: its undo runs
  // before focus is handed back.
  const pageRef = useRef<HTMLDivElement | null>(null);
  useLayoutEffect(() => {
    const root = pageRef.current;
    if (!open || !root) return;
    const topBar = document.querySelector('[data-overhaul-topbar="mobile"]');
    return inertOutside(root, topBar ? [topBar] : []);
  }, [open]);
  useOverlayFocus(pageRef, { active: open, onEscape: closeSidePage });
  // Once opened, the page stays mounted (hidden while closed) so the chat list isn't built again on
  // every open.
  const kept = useKeptOnceShown(open);
  const chatsKept = useKeptOnceShown(open && view === "chats");
  if (!kept) return null;
  return createPortal(
    <div
      ref={pageRef}
      className={cn("ovm-sidepage", fromLeft && "ovm-sidepage--left")}
      role="dialog"
      aria-label={localize(view === "chats" ? "Chats" : "Library")}
      hidden={!open}
    >
      <SidePaneSwitch />
      <div className="ovm-sidepage__body" data-tour={open && view === "chats" ? "sidebar" : undefined}>
        {chatsKept ? (
          <div className="ov-sidepane__view" hidden={view !== "chats"}>
            <ChatSidebar />
          </div>
        ) : null}
        {view === "chats" ? null : <MobileLibraryList />}
      </div>
    </div>,
    document.body,
  );
}
