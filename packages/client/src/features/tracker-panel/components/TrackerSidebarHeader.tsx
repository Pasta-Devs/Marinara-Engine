// ──────────────────────────────────────────────
// Tracker Panel header (owner's redesign, Dec 6)
//
// One row: the panel's name, any package launchers, then Edit, Display and Close. Display opens a labelled
// menu (dock side, size, stat style, pop out, raw data, settings, help) in place of the old rows of unlabelled
// icons. Edit swaps the row for an editing bar: Hide, Lock, Add and Delete as one labelled switch, a one-line
// hint for the chosen tool, and Done.
// ──────────────────────────────────────────────
import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { createPortal } from "react-dom";
import {
  Braces,
  CircleHelp,
  ExternalLink,
  EyeOff,
  IdCard,
  Lock,
  Pencil,
  Plus,
  Settings,
  SlidersHorizontal,
  Trash2,
  X,
} from "lucide-react";
import { TrackerPanelIcon } from "../../../components/ui/TrackerPanelIcon";
import type { TrackerPanelSide, TrackerPanelSizeProfile, TrackerStatDisplayMode } from "../../../stores/ui.store";
import { useUIStore } from "../../../stores/ui.store";
import { cn } from "../../../lib/utils";
import type { TrackerEditMode } from "../tracker-panel.types";
import { useTranslation as useUiTranslation } from "react-i18next";
import { TOUCH_ONLY_QUERY, useMatchMedia } from "../../../hooks/use-match-media";

/** Package buttons in the header look like its own icon buttons, and stay lit while their window is open. */
export const TRACKER_HEADER_PACKAGE_BUTTON_CLASS =
  "flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-[var(--muted-foreground)] transition-colors hover:bg-[var(--accent)] hover:text-[var(--foreground)] focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[var(--primary)] aria-pressed:bg-[var(--foreground)]/12 aria-pressed:text-[var(--foreground)]";

const ICON_BUTTON =
  "flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-[var(--muted-foreground)] transition-colors hover:bg-[var(--accent)] hover:text-[var(--foreground)] focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[var(--primary)] aria-expanded:bg-[var(--foreground)]/12 aria-expanded:text-[var(--foreground)] aria-pressed:bg-[var(--foreground)]/12 aria-pressed:text-[var(--foreground)]";
const SEGMENT_GROUP = "grid gap-0.5 rounded-lg bg-[var(--background)]/70 p-0.5 ring-1 ring-[var(--border)]/60";
const SEGMENT_BUTTON =
  "flex h-7 min-w-0 items-center justify-center gap-1 rounded-md px-1 text-xs font-medium text-[var(--muted-foreground)] transition-colors hover:text-[var(--foreground)] focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[var(--primary)] aria-pressed:bg-[var(--foreground)]/14 aria-pressed:text-[var(--foreground)]";
const MENU_ROW =
  "flex h-9 w-full items-center gap-2.5 rounded-md px-2.5 text-left text-[0.8125rem] font-medium text-[var(--foreground)]/90 transition-colors hover:bg-[var(--accent)] focus-visible:bg-[var(--accent)] focus-visible:outline-none";

const SIZE_PROFILES: TrackerPanelSizeProfile[] = ["compact", "standard", "expanded"];
const EDIT_MODES: { mode: TrackerEditMode; icon: ReactNode }[] = [
  { mode: "hide", icon: <EyeOff size="0.8125rem" aria-hidden="true" /> },
  { mode: "lock", icon: <Lock size="0.8125rem" aria-hidden="true" /> },
  { mode: "add", icon: <Plus size="0.8125rem" aria-hidden="true" /> },
  { mode: "delete", icon: <Trash2 size="0.8125rem" aria-hidden="true" /> },
];

/** The edit bar's hint: the picked tool's, or how to start. Hints that say "click" have a "tap" wording for touch. */
function editHintKey(mode: TrackerEditMode | null, touch: boolean): string {
  const key = mode ?? "pick";
  return `ui.trackerPanel.header.hint.${key}${touch && TOUCH_HINTS.has(key) ? "Touch" : ""}`;
}

const TOUCH_HINTS = new Set<string>(["pick", "hide", "lock"]);

export function TrackerSidebarHeader({
  trackerPanelSide,
  sizeProfile,
  statDisplayMode,
  detached,
  activeEditMode,
  onSetEditMode,
  onSetSide,
  onSetSizeProfile,
  onSetStatDisplayMode,
  onToggleDetached,
  onClose,
  onOpenStateEditor,
  cardSync,
  launchers,
  onEditingChange,
}: {
  trackerPanelSide: TrackerPanelSide;
  sizeProfile: TrackerPanelSizeProfile;
  statDisplayMode: TrackerStatDisplayMode;
  detached: boolean;
  activeEditMode: TrackerEditMode | null;
  onSetEditMode: (mode: TrackerEditMode | null) => void;
  onSetSide: (side: TrackerPanelSide) => void;
  onSetSizeProfile: (profile: TrackerPanelSizeProfile) => void;
  onSetStatDisplayMode: (mode: TrackerStatDisplayMode) => void;
  onToggleDetached?: () => void;
  onClose: () => void;
  /** Opens the State Editor on this chat's game state; the menu row is hidden without it. */
  onOpenStateEditor?: () => void;
  /** Brings the cards' bars and fields into this chat; the menu row is hidden without it. */
  cardSync?: { run: () => Promise<unknown>; busy: boolean } | null;
  /** Package buttons, such as the one that opens Quartermaster's dock. */
  launchers?: ReactNode;
  /** Told when edit mode opens or closes, so a slim panel can widen while it is open. */
  onEditingChange?: (editing: boolean) => void;
}) {
  const { t } = useUiTranslation();
  // Touch screens tap a field, so the edit hints say "tap" there (QC panel 8, p6-05).
  const touch = useMatchMedia(TOUCH_ONLY_QUERY);
  const [menuOpen, setMenuOpen] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  // Editing stays open with no tool picked, so the switch is there to choose from.
  const [editing, setEditing] = useState(activeEditMode !== null);
  const headerRef = useRef<HTMLDivElement>(null);
  const menuButtonRef = useRef<HTMLButtonElement>(null);
  const editButtonRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  // Outside the phone/tablet sheet the menu floats over the page beside its button, so a narrow docked panel
  // neither squeezes it nor pushes it off the screen. It carries the panel's colours with it.
  const [floatingMenu, setFloatingMenu] = useState<{ style: CSSProperties; host: HTMLElement } | null>(null);
  const editOn = editing || activeEditMode !== null;
  const editingChangeRef = useRef(onEditingChange);
  editingChangeRef.current = onEditingChange;
  useEffect(() => {
    editingChangeRef.current?.(editOn);
  }, [editOn]);

  // The menu closes on a click outside it or Escape. The panel can live in its own browser window, so the
  // listeners go on that window's document.
  useEffect(() => {
    if (!menuOpen) return;
    const doc = headerRef.current?.ownerDocument ?? document;
    const onPointerDown = (event: PointerEvent) => {
      if (headerRef.current?.contains(event.target as Node)) return;
      if (menuRef.current?.contains(event.target as Node)) return;
      setMenuOpen(false);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      event.preventDefault();
      setMenuOpen(false);
      menuButtonRef.current?.focus();
    };
    doc.addEventListener("pointerdown", onPointerDown, true);
    doc.addEventListener("keydown", onKeyDown);
    return () => {
      doc.removeEventListener("pointerdown", onPointerDown, true);
      doc.removeEventListener("keydown", onKeyDown);
    };
  }, [menuOpen]);

  useLayoutEffect(() => {
    if (!menuOpen) {
      setFloatingMenu(null);
      return;
    }
    const header = headerRef.current;
    const button = menuButtonRef.current;
    if (!header || !button || header.closest("[data-tracker-sheet]")) {
      setFloatingMenu(null);
      return;
    }
    const doc = header.ownerDocument;
    const win = doc.defaultView ?? window;
    const place = () => {
      const panel = header.closest<HTMLElement>("[data-component='TrackerDataSidebar']") ?? header;
      const computed = win.getComputedStyle(panel);
      const colours: Record<string, string> = {};
      for (const name of [
        "--popover",
        "--popover-foreground",
        "--foreground",
        "--muted-foreground",
        "--background",
        "--border",
        "--accent",
        "--primary",
        "--marinara-app-accent-solid",
      ]) {
        const value = computed.getPropertyValue(name);
        if (value) colours[name] = value;
      }
      const rect = button.getBoundingClientRect();
      const margin = 8;
      const width = Math.min(272, win.innerWidth - margin * 2);
      const left = Math.max(margin, Math.min(rect.right - width, win.innerWidth - margin - width));
      const top = rect.bottom + 6;
      setFloatingMenu({
        host: doc.body,
        style: {
          ...(colours as CSSProperties),
          position: "fixed",
          top,
          left,
          right: "auto",
          zIndex: 1000,
          width,
          maxHeight: Math.max(160, win.innerHeight - top - margin),
        },
      });
    };
    place();
    win.addEventListener("resize", place);
    return () => win.removeEventListener("resize", place);
  }, [menuOpen]);

  const finishEditing = () => {
    setEditing(false);
    onSetEditMode(null);
    editButtonRef.current?.focus();
  };

  const sizeLabel = (profile: TrackerPanelSizeProfile) => t(`ui.trackerPanel.header.sizes.${profile}`);

  const titleRow = (
    <div className="mari-tracker-title-row flex h-11 items-center gap-1 pl-3 pr-1.5 @max-[8rem]:gap-0 @max-[8rem]:px-0.5">
      {/* At the panel's narrowest the name goes, then the icon, so Edit, Display and Close always fit. */}
      <TrackerPanelIcon
        size="1.125rem"
        className="mari-accent-animated shrink-0 text-[var(--marinara-app-accent-solid)] @max-[8rem]:hidden"
        aria-hidden="true"
      />
      <span className="ml-1.5 min-w-0 flex-1 truncate text-[0.8125rem] font-semibold text-[var(--foreground)] @max-[8rem]:ml-0">
        <span className="@max-[11rem]:sr-only">{t("ui.panels.trackerpanelappearancedrawer.trackerPanel")}</span>
      </span>
      {launchers ? (
        <div className="flex min-w-0 items-center gap-0.5 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden [&_[data-capability-client-state]]:h-7 [&_[data-capability-client-state]]:w-7">
          {launchers}
        </div>
      ) : null}
      <button
        ref={editButtonRef}
        type="button"
        className={ICON_BUTTON}
        aria-pressed={false}
        title={t("ui.trackerPanel.header.edit")}
        aria-label={t("ui.trackerPanel.header.edit")}
        onClick={() => {
          setMenuOpen(false);
          setEditing(true);
        }}
      >
        <Pencil size="0.875rem" aria-hidden="true" />
      </button>
      <button
        ref={menuButtonRef}
        type="button"
        className={ICON_BUTTON}
        aria-expanded={menuOpen}
        aria-haspopup="true"
        aria-controls="tracker-panel-display-menu"
        title={t("ui.trackerPanel.header.display")}
        aria-label={t("ui.trackerPanel.header.display")}
        onClick={() => setMenuOpen((open) => !open)}
      >
        <SlidersHorizontal size="0.875rem" aria-hidden="true" />
      </button>
      <button
        type="button"
        className={ICON_BUTTON}
        onClick={onClose}
        title={t("ui.trackerPanel.trackersidebarheader.closeTrackerPanel")}
        aria-label={t("ui.trackerPanel.trackersidebarheader.closeTrackerPanel")}
      >
        <X size="0.9375rem" aria-hidden="true" />
      </button>
    </div>
  );

  const editBar = (
    <div
      className="@container flex flex-col gap-2 pb-2.5"
      role="group"
      aria-label={t("ui.trackerPanel.header.editing")}
    >
      <div className="flex h-11 items-center gap-2 bg-[var(--marinara-app-accent-solid)]/12 pl-3 pr-1.5">
        <Pencil size="0.875rem" className="shrink-0 text-[var(--marinara-app-accent-solid)]" aria-hidden="true" />
        <span className="min-w-0 flex-1 truncate text-[0.8125rem] font-semibold text-[var(--foreground)]">
          {t("ui.trackerPanel.header.editing")}
        </span>
        <button
          type="button"
          onClick={finishEditing}
          className="mari-tracker-done h-7 shrink-0 rounded-md bg-[var(--marinara-app-accent-solid)] px-3 text-xs font-semibold text-[var(--marinara-app-accent-contrast,#fff)] transition-opacity hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--primary)]"
        >
          {t("ui.trackerPanel.header.done")}
        </button>
      </div>
      <div className="flex flex-col gap-1.5 px-2.5">
        <div className={cn(SEGMENT_GROUP, "grid-cols-4 @max-[12rem]:grid-cols-2")}>
          {EDIT_MODES.map(({ mode, icon }) => (
            <button
              key={mode}
              type="button"
              aria-pressed={activeEditMode === mode}
              className={SEGMENT_BUTTON}
              onClick={() => onSetEditMode(activeEditMode === mode ? null : mode)}
            >
              {/* A narrow panel keeps the words and drops the icons, so no label is cut short. */}
              <span className="hidden @min-[18rem]:contents">{icon}</span>
              <span className="truncate">{t(`ui.trackerPanel.header.mode.${mode}`)}</span>
            </button>
          ))}
        </div>
        <p className="m-0 text-xs leading-snug text-[var(--muted-foreground)]" aria-live="polite">
          {t(editHintKey(activeEditMode, touch))}
        </p>
      </div>
    </div>
  );

  const menu = menuOpen ? (
    <div
      id="tracker-panel-display-menu"
      ref={menuRef}
      style={floatingMenu?.style}
      role="group"
      aria-label={t("ui.trackerPanel.header.display")}
      className="mari-tracker-display-menu absolute right-1.5 top-[2.625rem] z-40 flex max-h-[min(32rem,70vh)] w-[min(17rem,calc(100%-0.75rem))] overflow-y-auto flex-col gap-3 rounded-xl bg-[var(--popover)] p-2.5 text-[var(--popover-foreground)] shadow-[0_20px_44px_-12px_rgb(0_0_0/0.85)] ring-1 ring-[var(--border)]"
    >
      {detached ? null : (
        <div className="mari-tracker-dock-side flex flex-col gap-1.5">
          <span className="text-[0.6875rem] font-semibold text-[var(--muted-foreground)]">
            {t("ui.trackerPanel.header.dockOn")}
          </span>
          <div className={cn(SEGMENT_GROUP, "grid-cols-2")}>
            {(["left", "right"] as const).map((side) => (
              <button
                key={side}
                type="button"
                aria-pressed={trackerPanelSide === side}
                className={SEGMENT_BUTTON}
                onClick={() => onSetSide(side)}
              >
                {t(`ui.trackerPanel.header.side.${side}`)}
              </button>
            ))}
          </div>
        </div>
      )}
      <div className="flex flex-col gap-1.5">
        <span className="text-[0.6875rem] font-semibold text-[var(--muted-foreground)]">
          {t("ui.trackerPanel.header.sizeLabel")}
        </span>
        <div className={cn(SEGMENT_GROUP, "grid-cols-3")}>
          {SIZE_PROFILES.map((profile) => (
            <button
              key={profile}
              type="button"
              aria-pressed={sizeProfile === profile}
              className={SEGMENT_BUTTON}
              onClick={() => onSetSizeProfile(profile)}
            >
              <span className="truncate">{sizeLabel(profile)}</span>
            </button>
          ))}
        </div>
      </div>
      <div className="flex flex-col gap-1.5">
        <span className="text-[0.6875rem] font-semibold text-[var(--muted-foreground)]">
          {t("ui.trackerPanel.header.statsShowAs")}
        </span>
        <div className={cn(SEGMENT_GROUP, "grid-cols-2")}>
          {(["bars", "gauges"] as const).map((mode) => (
            <button
              key={mode}
              type="button"
              aria-pressed={statDisplayMode === mode}
              className={SEGMENT_BUTTON}
              onClick={() => onSetStatDisplayMode(mode)}
            >
              {t(`ui.trackerPanel.header.stats.${mode}`)}
            </button>
          ))}
        </div>
      </div>
      <div className="-mx-1 flex flex-col gap-0.5 border-t border-[var(--border)]/60 pt-2">
        {onToggleDetached ? (
          <button
            type="button"
            className={MENU_ROW}
            onClick={() => {
              setMenuOpen(false);
              onToggleDetached();
            }}
          >
            <ExternalLink size="0.875rem" className="shrink-0 text-[var(--muted-foreground)]" aria-hidden="true" />
            {t(detached ? "ui.trackerPanel.header.dockBack" : "ui.trackerPanel.header.ownWindow")}
          </button>
        ) : null}
        {cardSync ? (
          <button
            type="button"
            className={cn(MENU_ROW, "aria-disabled:cursor-not-allowed aria-disabled:opacity-50")}
            aria-disabled={cardSync.busy}
            onClick={() => {
              if (cardSync.busy) return;
              setMenuOpen(false);
              void cardSync.run();
            }}
          >
            <IdCard size="0.875rem" className="shrink-0 text-[var(--muted-foreground)]" aria-hidden="true" />
            {t("ui.trackerPanel.cardSync.action")}
          </button>
        ) : null}
        {onOpenStateEditor ? (
          <button
            type="button"
            className={MENU_ROW}
            onClick={() => {
              setMenuOpen(false);
              onOpenStateEditor();
            }}
          >
            <Braces size="0.875rem" className="shrink-0 text-[var(--muted-foreground)]" aria-hidden="true" />
            {t("ui.trackerPanel.header.rawData")}
          </button>
        ) : null}
        <button
          type="button"
          className={MENU_ROW}
          onClick={() => {
            setMenuOpen(false);
            const ui = useUIStore.getState();
            ui.setSettingsTargetControlId("tracker-panel");
            ui.openRightPanel("settings");
          }}
        >
          <Settings size="0.875rem" className="shrink-0 text-[var(--muted-foreground)]" aria-hidden="true" />
          {t("ui.trackerPanel.header.panelSettings")}
        </button>
        <button type="button" className={MENU_ROW} aria-expanded={helpOpen} onClick={() => setHelpOpen((o) => !o)}>
          <CircleHelp size="0.875rem" className="shrink-0 text-[var(--muted-foreground)]" aria-hidden="true" />
          {t("ui.trackerPanel.header.howItWorks")}
        </button>
        {helpOpen ? (
          <p className="m-0 px-2.5 pb-1 text-xs leading-relaxed text-[var(--muted-foreground)]">
            {t("navigation.sidebarHelp.trackerPanel")}
          </p>
        ) : null}
      </div>
    </div>
  ) : null;

  return (
    <div
      ref={headerRef}
      className="mari-tracker-panel-header sticky top-0 z-30 flex-shrink-0 [background:inherit] shadow-[0_1px_0_color-mix(in_srgb,var(--border)_36%,transparent)]"
      data-editing={editOn ? "" : undefined}
    >
      {editOn ? editBar : titleRow}
      {floatingMenu && menu ? createPortal(menu, floatingMenu.host) : menu}
    </div>
  );
}
