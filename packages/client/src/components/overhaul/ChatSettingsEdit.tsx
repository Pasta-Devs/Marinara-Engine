// ──────────────────────────────────────────────
// UI overhaul: Chat settings drawer chrome (v1 frames 04-07)
//
// The drawer docks on the right under the tab bar. Edit mode lists the
// sections: drag to reorder, the eye hides or shows one (hidden settings still
// apply), and the panel itself can be resized by its left edge or floated as a
// movable, resizable window. The arrangement is kept per chat mode.
// ──────────────────────────────────────────────
import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
  type PointerEvent as ReactPointerEvent,
} from "react";
import { Check, ExternalLink, Eye, EyeOff, GripVertical, Pencil, Pin, Undo2 } from "lucide-react";
import { cn } from "../../lib/utils";
import { useMatchMedia } from "../../hooks/use-match-media";
import { getDrawerWindowId } from "../../lib/floating-window-layout";
import { CHAT_SETTINGS_WINDOW_ID, useFloatingWindowStore } from "../../stores/floating-window.store";
import { useWindowDockStore } from "../../stores/window-dock.store";
import { OvSeg } from "./LoreEntryParts";
import { useOverhaulMobile, useOverhaulStore, type OverhaulChatSettingsLayout } from "../../stores/overhaul.store";
import {
  SHARED_SIDEBAR_WIDTH_DEFAULT,
  setSharedSidebarDisplayWidth,
  sidebarScaleForFontSize,
  useUIStore,
} from "../../stores/ui.store";
import {
  isQuickPinned,
  quickSectionSelector,
  toggleQuickPin,
  useQuickPinCount,
} from "../../features/chat-settings/ChatSettingsFind";
import { useTranslation as useUiTranslation } from "react-i18next";

const MODE_LABELS: Record<string, string> = {
  roleplay: "Roleplay",
  conversation: "Conversation",
  game: "Game Mode",
};

const EMPTY_LAYOUT: OverhaulChatSettingsLayout = { order: [], hidden: [] };

function resetSharedSidebarWidth() {
  const ui = useUIStore.getState();
  ui.setSidebarWidth(SHARED_SIDEBAR_WIDTH_DEFAULT);
  ui.setRightPanelWidth(SHARED_SIDEBAR_WIDTH_DEFAULT);
}

function useLayout(mode: string) {
  return useOverhaulStore((state) => state.chatSettingsLayouts[mode]) ?? EMPTY_LAYOUT;
}

/** Pops a section out into its own window through the (hidden while editing) section's own pop-out control. */
function popOutSection(id: string) {
  const root = document.querySelector(`.ov-cs [data-chat-settings-section="${CSS.escape(id)}"]`);
  const button = root?.matches('[data-drawer-control="pop-out"]')
    ? root
    : root?.querySelector<HTMLButtonElement>('[data-drawer-control="pop-out"]');
  (button as HTMLButtonElement | null | undefined)?.click();
}

/** Order and visibility rules as one generated style sheet. */
export function OvChatSettingsStyle({ mode }: { mode: string }) {
  const layout = useLayout(mode);
  const editing = useOverhaulStore((state) => state.chatSettingsEditing);
  const revealed = useOverhaulStore((state) => state.chatSettingsRevealed);
  const savedLayout = useOverhaulStore((state) => state.chatSettingsLayouts[mode]);
  const css = useMemo(() => {
    const scope = ':root[data-overhaul="on"] .ov-cs';
    const target = (id: string) => {
      const attr = `[data-chat-settings-section="${CSS.escape(id)}"]`;
      return `${scope} .ov-cs__scroll > :is(${attr}, :not([data-ov-contents]):has(${attr})), ${scope} .ov-cs__scroll > [data-ov-contents] > ${attr}`;
    };
    const rules: string[] = [];
    layout.order.forEach((id, index) => {
      rules.push(`${target(id)} { order: ${index - 5000} !important; }`);
    });
    if (!editing) {
      // A section a search result opened shows for this visit, though Edit hides it.
      for (const id of layout.hidden) {
        if (id !== revealed) rules.push(`${target(id)} { display: none !important; }`);
      }
    }
    // Quick: on computers the Quick view shows only the pinned sections (in Edit's order). Pins also fill the phone's
    // Quick page once they differ from the built-in set (connection, preset, persona, lorebooks).
    const pinned = quickSectionSelector(savedLayout);
    const notPinned = `:not(:is(${pinned}), :has(${pinned}))`;
    rules.push(
      `${scope} .ov-cs__scroll[data-ov-cs-quick] > ${notPinned}:not([data-ov-cs-quick-foot]):not([data-ov-contents]) { display: none !important; }`,
      `${scope} .ov-cs__scroll[data-ov-cs-quick] > [data-ov-contents] > ${notPinned} { display: none !important; }`,
    );
    if (savedLayout?.quick) {
      const mobile = ':root[data-overhaul="mobile"] .ov-cs [data-ovm-cs-view="quick"]';
      // In the app's layer: an important rule there outranks an unlayered one, and the quick page's own hiding rule
      // is in it.
      rules.push(
        `@layer mari-app { ${mobile} > ${notPinned}:not(.ovm-csq) { display: none !important; } ` +
          `${mobile} > :is(${pinned}, :has(${pinned})) { display: block !important; } ` +
          `${mobile} > .ovm-csq { order: 100000 !important; } }`,
      );
    }
    return rules.join("\n");
  }, [layout, editing, revealed, savedLayout]);
  return css ? <style data-ov-chat-settings>{css}</style> : null;
}

/** Header accessory: mode, hidden count, and the Edit / Done button. */
export function OvChatSettingsHeader({ mode }: { mode: string }) {
  const { t: localizeUi } = useUiTranslation();
  const layout = useLayout(mode);
  const editing = useOverhaulStore((state) => state.chatSettingsEditing);
  const setEditing = useOverhaulStore((state) => state.setChatSettingsEditing);
  // Phones and tablets: Edit is an icon, so the title "Chat Settings" keeps its room (large text too).
  // The hidden count moves into the Edit list there. A tablet held sideways too: its docked pane is the
  // 340 px sidebar with 44 px touch controls, where the "Edit" pill cut the title to "Chat setti…" (QC panel 5).
  const touchScreen = useMatchMedia("(hover: none) and (any-pointer: coarse)");
  const compact = useOverhaulMobile() || touchScreen;
  // Leaving the chat or closing the drawer should not leave Edit mode stuck on.
  useEffect(() => () => setEditing(false), [setEditing]);
  const label = editing
    ? localizeUi("chat.settingsProfile.builder.done")
    : localizeUi("chat.settingsProfile.builder.edit");
  return (
    <span className="ov-cs__head" onPointerDown={(event) => event.stopPropagation()}>
      <span className="ov-cs__mode">{MODE_LABELS[mode] ?? mode}</span>
      {!compact && !editing && layout.hidden.length ? (
        <button type="button" className="ov-cs__hidden" onClick={() => setEditing(true)}>
          {layout.hidden.length} {localizeUi("ui.overhaul.ovchatsettingsheader.hidden")}
        </button>
      ) : null}
      {compact ? (
        <button
          type="button"
          className={cn("mari-window__control ov-cs__edit-icon", editing && "is-on")}
          data-chat-settings-control="edit"
          aria-pressed={editing}
          aria-label={label}
          title={label}
          onClick={() => setEditing(!editing)}
        >
          {editing ? <Check size="1.125rem" aria-hidden="true" /> : <Pencil size="1rem" aria-hidden="true" />}
        </button>
      ) : (
        <button
          type="button"
          className={cn("ov-edbtn", editing ? "ov-edbtn--accent" : "ov-edbtn--tint")}
          aria-pressed={editing}
          onClick={() => setEditing(!editing)}
        >
          {editing ? (
            label
          ) : (
            <>
              <Pencil size={12} /> {label}
            </>
          )}
        </button>
      )}
    </span>
  );
}

type SectionInfo = { id: string; label: string; baseOrder: number; domIndex: number; poppedOut: boolean };

function readSections(container: HTMLElement | null): SectionInfo[] {
  if (!container) return [];
  const found: SectionInfo[] = [];
  // A display:contents slot (the game's tools) holds several sections of its own.
  const children = Array.from(container.children).flatMap((child) =>
    child instanceof HTMLElement && child.dataset.ovContents !== undefined ? Array.from(child.children) : [child],
  );
  children.forEach((child, domIndex) => {
    if (!(child instanceof HTMLElement)) return;
    // A section in its own window leaves only a hidden anchor here. It stays in the list, so it can be put back.
    const anchor = child.matches("[data-drawer-anchor]")
      ? child
      : child.querySelector<HTMLElement>(":scope > [data-drawer-anchor]");
    // Some sections sit in a wrapper that carries the order; the id is on the section inside.
    const id =
      child.dataset.chatSettingsSection ??
      child.querySelector<HTMLElement>("[data-chat-settings-section]")?.dataset.chatSettingsSection ??
      anchor?.dataset.drawerAnchor;
    if (!id) return;
    const label =
      child.querySelector(".mari-drawer__title")?.textContent?.trim() ||
      anchor?.dataset.drawerTitle ||
      child.dataset.ovLabel ||
      id.replace(/-/g, " ");
    const baseOrder = Number.parseFloat(child.style.order) || 0;
    found.push({ id, label, baseOrder, domIndex, poppedOut: !!anchor });
  });
  return found;
}

/** The Edit mode list, shown in place of the sections. */
/**
 * Switch rows show only their label (v1: one line per setting). The hidden
 * description becomes the row's hover title so the help is still there.
 */
export function OvChatSettingsHelpTitles({ container }: { container: HTMLElement | null }) {
  useEffect(() => {
    if (!container) return;
    const apply = () => {
      for (const row of container.querySelectorAll<HTMLElement>(".justify-between")) {
        if (!row.querySelector('input[type="checkbox"]')) continue;
        const help = row.querySelector<HTMLElement>(":scope > span:first-child > label.block");
        const text = help?.textContent?.trim();
        if (text && row.title !== text) row.title = text;
      }
    };
    apply();
    const observer = new MutationObserver(apply);
    observer.observe(container, { childList: true, subtree: true, characterData: true });
    return () => observer.disconnect();
  }, [container]);
  return null;
}

export function OvChatSettingsEditor({
  mode,
  container,
  onProfileSlot,
}: {
  mode: string;
  container: HTMLElement | null;
  /** Where the drawer renders its settings-profile bar while editing. */
  onProfileSlot?: (element: HTMLDivElement | null) => void;
}) {
  const { t: localizeUi } = useUiTranslation();
  const layout = useLayout(mode);
  const setLayout = useOverhaulStore((state) => state.setChatSettingsLayout);
  const savedLayout = useOverhaulStore((state) => state.chatSettingsLayouts[mode]);
  const quickCount = useQuickPinCount(mode);
  const floating = useOverhaulStore((state) => state.chatSettingsFloating);
  const setFloating = useOverhaulStore((state) => state.setChatSettingsFloating);
  const dockAvailable = useWindowDockStore((state) => state.available);
  const overhaulMobile = useOverhaulMobile();
  const [sections, setSections] = useState<SectionInfo[]>(() => readSections(container));
  const [dragId, setDragId] = useState<string | null>(null);
  const [dropIndex, setDropIndex] = useState<number | null>(null);

  useEffect(() => {
    setSections(readSections(container));
    if (!container) return;
    const observer = new MutationObserver(() => setSections(readSections(container)));
    observer.observe(container, { childList: true, subtree: true });
    return () => observer.disconnect();
  }, [container]);

  // The visible order: the saved order first, then anything new in its built-in place.
  const ordered = useMemo(() => {
    const rank = new Map(layout.order.map((id, index) => [id, index]));
    return [...sections].sort((a, b) => {
      const ra = rank.get(a.id);
      const rb = rank.get(b.id);
      if (ra !== undefined && rb !== undefined) return ra - rb;
      if (ra !== undefined) return -1;
      if (rb !== undefined) return 1;
      return a.baseOrder - b.baseOrder || a.domIndex - b.domIndex;
    });
  }, [sections, layout.order]);

  const save = (next: Partial<OverhaulChatSettingsLayout>) =>
    setLayout(mode, {
      ...savedLayout,
      order: next.order ?? layout.order,
      hidden: next.hidden ?? layout.hidden,
    });

  const drop = (index: number) => {
    if (!dragId) return;
    const ids = ordered.map((section) => section.id);
    const from = ids.indexOf(dragId);
    if (from < 0) return;
    ids.splice(from, 1);
    ids.splice(index > from ? index - 1 : index, 0, dragId);
    save({ order: ids });
  };

  return (
    <div className="ov-cs-edit">
      {/* On phones and tablets the drawer is always a bottom sheet, so docking,
          floating and width don't apply. Where the window dock runs, docking is in the window's ⋯ menu (Dock on
          the left / right, Make it a window again), so Edit only says how to move or size it (QC panel 8, p2-08).
          Without the dock (split view) this switch is the only way to float it. */}
      {overhaulMobile ? null : (
        <div className="ov-cs-edit__panel">
          {dockAvailable ? null : (
            <>
              <span>{localizeUi("ui.overhaul.ovchatsettingseditor.panel")}</span>
              <OvSeg
                label={localizeUi("ui.overhaul.ovchatsettingseditor.panelPlacement")}
                value={floating ? "float" : "dock"}
                options={[
                  { value: "dock", label: localizeUi("ui.overhaul.text.docked") },
                  { value: "float", label: localizeUi("ui.overhaul.text.floating") },
                ]}
                onChange={(next) => setFloating(next === "float")}
              />
            </>
          )}
          <small>
            {floating
              ? localizeUi("ui.overhaul.ovchatsettingseditor.dragTheTitleBarToMoveItAndAny")
              : localizeUi("ui.overhaul.ovchatsettingseditor.dragTheLeftEdgeToMakeItWiderOr")}
          </small>
          {!floating ? (
            <button type="button" className="ov-ed__link" onClick={() => resetSharedSidebarWidth()}>
              {localizeUi("ui.overhaul.ovchatsettingseditor.defaultWidth")}
            </button>
          ) : null}
        </div>
      )}
      {onProfileSlot ? (
        <div className="ov-cs-edit__profile">
          <span>{localizeUi("ui.overhaul.ovchatsettingseditor.settingsProfile")}</span>
          <div ref={onProfileSlot} />
        </div>
      ) : null}
      {overhaulMobile && layout.hidden.length ? (
        <p className="ov-cs-edit__hidden-count">
          {layout.hidden.length} {localizeUi("ui.overhaul.ovchatsettingsheader.hidden")}
        </p>
      ) : null}
      <p className="ov-cs-edit__quick-count">
        <Pin size={11} className="fill-current" aria-hidden="true" />
        {localizeUi("chat.settings.quick.editCount", { count: quickCount })}
      </p>
      <ul className="ov-cs-edit__list" onDragOver={(event) => event.preventDefault()}>
        {ordered.map((section, index) => {
          const hidden = layout.hidden.includes(section.id);
          return (
            <li
              key={section.id}
              draggable
              className={cn(
                "ov-cs-edit__row",
                hidden && "is-hidden",
                dragId === section.id && "is-dragging",
                dragId && dropIndex === index && "is-drop-before",
                dragId && dropIndex === ordered.length && index === ordered.length - 1 && "is-drop-after",
              )}
              onDragStart={(event) => {
                setDragId(section.id);
                event.dataTransfer.effectAllowed = "move";
                event.dataTransfer.setData("text/plain", section.id);
              }}
              onDragOver={(event) => {
                event.preventDefault();
                const rect = event.currentTarget.getBoundingClientRect();
                setDropIndex(event.clientY > rect.top + rect.height / 2 ? index + 1 : index);
              }}
              onDrop={(event) => {
                event.preventDefault();
                if (dropIndex !== null) drop(dropIndex);
                setDragId(null);
                setDropIndex(null);
              }}
              onDragEnd={() => {
                setDragId(null);
                setDropIndex(null);
              }}
            >
              <GripVertical size={14} className="ov-cs-edit__grip" aria-hidden="true" />
              <button
                type="button"
                className="ov-cs-edit__eye"
                aria-pressed={!hidden}
                aria-label={
                  hidden
                    ? localizeUi("ui.trackerPanel.compactcharacterfield.showValue1", { value1: section.label })
                    : localizeUi("ui.trackerPanel.compactcharacterfield.hideValue1", { value1: section.label })
                }
                onClick={() =>
                  save({
                    hidden: hidden ? layout.hidden.filter((id) => id !== section.id) : [...layout.hidden, section.id],
                  })
                }
              >
                {hidden ? <EyeOff size={14} /> : <Eye size={14} />}
              </button>
              <button
                type="button"
                className={cn("ov-cs-edit__pin", isQuickPinned(savedLayout, section.id) && "is-on")}
                aria-pressed={isQuickPinned(savedLayout, section.id)}
                aria-label={localizeUi(
                  isQuickPinned(savedLayout, section.id) ? "chat.settings.quick.unpin" : "chat.settings.quick.pin",
                  { title: section.label },
                )}
                title={localizeUi(
                  isQuickPinned(savedLayout, section.id) ? "chat.settings.quick.unpin" : "chat.settings.quick.pin",
                  { title: section.label },
                )}
                onClick={() => toggleQuickPin(mode, section.id)}
              >
                <Pin size={13} className={cn(isQuickPinned(savedLayout, section.id) && "fill-current")} />
              </button>
              {section.poppedOut ? (
                <button
                  type="button"
                  className="ov-cs-edit__pop"
                  data-ov-cs-put-back={section.id}
                  title={localizeUi("ui.overhaul.ovchatsettingseditor.putValue1Back", { value1: section.label })}
                  aria-label={localizeUi("ui.overhaul.ovchatsettingseditor.putValue1Back", { value1: section.label })}
                  onClick={() =>
                    useFloatingWindowStore.getState().dockDrawer(getDrawerWindowId(CHAT_SETTINGS_WINDOW_ID, section.id))
                  }
                >
                  <Undo2 size={13} />
                </button>
              ) : overhaulMobile ? null : (
                // Phones and tablets show every section in the sheet: there is no window to pop one into.
                <button
                  type="button"
                  className="ov-cs-edit__pop"
                  title={localizeUi("ui.overhaul.ovchatsettingseditor.openValue1InItsOwnWindow", {
                    value1: section.label,
                  })}
                  aria-label={localizeUi("ui.overhaul.ovchatsettingseditor.openValue1InItsOwnWindow", {
                    value1: section.label,
                  })}
                  onClick={() => popOutSection(section.id)}
                >
                  <ExternalLink size={13} />
                </button>
              )}
              <span className="ov-cs-edit__label">{section.label}</span>
              {section.poppedOut ? (
                <small>{localizeUi("ui.overhaul.ovchatsettingseditor.inItsOwnWindow")}</small>
              ) : hidden ? (
                <small>{localizeUi("game.combat.ruleset.stance.hidden")}</small>
              ) : null}
            </li>
          );
        })}
      </ul>
    </div>
  );
}

/** Left-edge grip that resizes the docked drawer, like the Library's (owner, Dec 8: it was only there in Edit mode).
    Docked, Chat settings is the one right sidebar, so it shares the Library's width. */
export function OvChatSettingsResizeHandle() {
  const { t: localizeUi } = useUiTranslation();
  const [dragging, setDragging] = useState(false);
  const fontSize = useUIStore((state) => state.fontSize);
  const storedWidth = useUIStore((state) => state.rightPanelWidth);
  const shownWidth = Math.round(storedWidth * sidebarScaleForFontSize(fontSize));
  const onPointerDown = useCallback((event: ReactPointerEvent<HTMLDivElement>) => {
    if (event.button !== 0) return;
    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
    setDragging(true);
  }, []);
  const onPointerMove = useCallback(
    (event: ReactPointerEvent<HTMLDivElement>) => {
      if (!dragging) return;
      setSharedSidebarDisplayWidth(window.innerWidth - event.clientX);
    },
    [dragging],
  );
  const onKeyDown = (event: ReactKeyboardEvent<HTMLDivElement>) => {
    const step = event.shiftKey ? 64 : 16;
    if (event.key === "ArrowLeft") setSharedSidebarDisplayWidth(shownWidth + step);
    else if (event.key === "ArrowRight") setSharedSidebarDisplayWidth(shownWidth - step);
    else return;
    event.preventDefault();
  };
  const resetWidth = () => {
    const ui = useUIStore.getState();
    ui.setSidebarWidth(SHARED_SIDEBAR_WIDTH_DEFAULT);
    ui.setRightPanelWidth(SHARED_SIDEBAR_WIDTH_DEFAULT);
  };
  return (
    <div
      className="ov-cs__resize mari-sidebar-resize"
      role="separator"
      aria-orientation="vertical"
      aria-label={localizeUi("ui.overhaul.ovchatsettingsresizehandle.resizeChatSettings")}
      aria-valuenow={shownWidth}
      title={localizeUi("ui.layout.appshell.resizeSidebarHint")}
      tabIndex={0}
      data-dragging={dragging ? "" : undefined}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={() => setDragging(false)}
      onPointerCancel={() => setDragging(false)}
      onKeyDown={onKeyDown}
      onDoubleClick={resetWidth}
    />
  );
}
