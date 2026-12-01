// ──────────────────────────────────────────────
// Floating Settings (#10004)
//
// On a computer, Settings can leave the right sidebar and float like Prof. Mari's window: dragged by its header,
// resized from its edges, snapped to full screen, or docked at a side where the app makes room for it (the shared
// snap float, use-snap-float). The Float button in the sidebar's header lifts it out; Dock back returns it. Settings
// renders in one place at a time, so the sidebar leaves it out while it floats (RightPanel).
// ──────────────────────────────────────────────
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { PictureInPicture2, Settings, X } from "lucide-react";
import { useTranslation as useUiTranslation } from "react-i18next";
import { useLocalizedUiText } from "../../localization/use-localized-ui-text";
import {
  isSettingsFloatAvailable,
  MOBILE_SHELL_MEDIA_QUERY,
  SETTINGS_FLOAT_MEDIA,
  useUIStore,
} from "../../stores/ui.store";
import { FLOATING_WINDOW_Z_BASE } from "../../stores/floating-window.store";
import { PersonalExtensionContributionSlot } from "../extensions/PersonalExtensionContributionSlot";
import { FloatZonePreview } from "../ui/FloatZonePreview";
import { HelpTooltip } from "../ui/HelpTooltip";
import { floatRemPx, SnapFloatResizeHandles, useSnapFloat, type SnapFloatPlace } from "../ui/use-snap-float";
import { settingsLayoutFor, type SettingsLayout } from "../panels/settings/settings-layout";
import { SettingsSlot } from "./SettingsHome";
import { usePanelKeyboardFocus } from "./use-panel-keyboard-focus";
import type { FloatRect, FloatView } from "../../lib/snap-dock-layout";

/** Its id in the dock registry. Not in FLOAT_DOCK_ORDER: Prof. Mari keeps the screen edge, Settings sits inside her. */
export const SETTINGS_DOCK_ID = "settings";
/** Smallest window: the sidebar's own minimum width, and enough height for the tabs and a few rows. */
const LIMITS = { minWidth: 320, minHeight: 360 };
/** A first float with no sidebar to lift off from: the size of the image-settings mock's medium view. */
const START_WIDTH_REM = 54;
const START_HEIGHT_REM = 44;

const readPlace = (): SnapFloatPlace => {
  const ui = useUIStore.getState();
  return { rect: ui.settingsFloatRect, zone: ui.settingsFloatZone, dockWidth: ui.settingsFloatDockWidth };
};

function startRect(view: FloatView, remPx: number): FloatRect {
  const top = view.top ?? 0;
  const width = Math.min(START_WIDTH_REM * remPx, view.width - 24);
  const height = Math.min(START_HEIGHT_REM * remPx, view.height - top - 24);
  return { left: Math.round((view.width - width) / 2), top: Math.round(top + 12), width, height };
}

/** The right sidebar's Settings, where a first Float lifts the window off, so only its frame changes. */
export function readSidebarSettingsRect(): FloatRect | null {
  const panel = document.querySelector<HTMLElement>('[data-component="RightPanel"]');
  const rect = panel?.getBoundingClientRect();
  if (!rect || rect.width < 1 || rect.height < 1) return null;
  return { left: rect.left, top: rect.top, width: rect.width, height: rect.height };
}

/**
 * Whether Settings can float on this screen, as the store decides it (isSettingsFloatAvailable): a computer-wide
 * screen that is not in the phone shell. Follows the same changes AppShell's shell switch does.
 */
export function useSettingsFloatAvailable(): boolean {
  const panelWidth = useUIStore((s) => s.rightPanelWidth || s.sidebarWidth);
  const [available, setAvailable] = useState(isSettingsFloatAvailable);
  useEffect(() => {
    const queries = [SETTINGS_FLOAT_MEDIA, MOBILE_SHELL_MEDIA_QUERY].map((query) => window.matchMedia(query));
    const update = () => setAvailable(isSettingsFloatAvailable());
    update();
    for (const query of queries) query.addEventListener("change", update);
    window.addEventListener("resize", update);
    return () => {
      for (const query of queries) query.removeEventListener("change", update);
      window.removeEventListener("resize", update);
    };
  }, [panelWidth]);
  return available;
}

export function SettingsFloatHost() {
  const { t: localizeUi } = useUiTranslation();
  const localize = useLocalizedUiText();
  const desktop = useSettingsFloatAvailable();
  const presentation = useUIStore((s) => s.settingsPresentation);
  const open = useUIStore((s) => s.settingsFloatOpen);
  const rect = useUIStore((s) => s.settingsFloatRect);
  const zone = useUIStore((s) => s.settingsFloatZone);
  const dockWidth = useUIStore((s) => s.settingsFloatDockWidth);
  const sidebarSettings = useUIStore((s) => s.rightPanelOpen && s.rightPanel === "settings");
  const floats = desktop && presentation === "float";
  const active = floats && open;
  const hostRef = useRef<HTMLDivElement>(null);

  // Prof. Mari follows where you work (selectSettingsInView): opened, Settings is in use; a press or focus anywhere
  // else in the app hands that back. Her own window and anything outside the app shell (menus and pickers on
  // <body>, opened from Settings) change nothing.
  useEffect(() => {
    if (!active) return;
    const ui = useUIStore.getState();
    ui.setSettingsFloatInUse(true);
    const onPress = (event: Event) => {
      const target = event.target;
      if (!(target instanceof Element)) return;
      const inSettings = hostRef.current?.contains(target) ?? false;
      if (
        !inSettings &&
        (!target.closest('[data-component="AppShell"]') || target.closest('[data-component="GlobalOmnibar"]'))
      )
        return;
      useUIStore.getState().setSettingsFloatInUse(inSettings);
    };
    document.addEventListener("pointerdown", onPress, true);
    document.addEventListener("focusin", onPress, true);
    return () => {
      document.removeEventListener("pointerdown", onPress, true);
      document.removeEventListener("focusin", onPress, true);
      useUIStore.getState().setSettingsFloatInUse(false);
    };
  }, [active]);
  const sectionRef = useRef<HTMLElement>(null);
  // How much room Settings has: measured on the window's body, so it follows a drag or a resize as it happens.
  const [layout, setLayout] = useState<SettingsLayout>("narrow");
  const bodyRef = useCallback((node: HTMLDivElement | null) => {
    if (!node) return;
    const measure = (width: number) => setLayout((current) => settingsLayoutFor(width, floatRemPx(), current));
    measure(node.getBoundingClientRect().width);
    const observer = new ResizeObserver(([entry]) => {
      if (entry) measure(entry.contentRect.width);
    });
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  // Settings shows in one place. Anything that put it in the sidebar while it floats (a restored session, an older
  // path that sets the panel directly) moves it into its window; a screen too narrow to float moves it back.
  useLayoutEffect(() => {
    const ui = useUIStore.getState();
    if (floats && sidebarSettings) {
      ui.closeRightPanel();
      ui.setSettingsFloatOpen(true);
    } else if (!desktop && open) {
      ui.setSettingsFloatOpen(false);
      ui.openRightPanel("settings");
    }
  }, [desktop, floats, open, sidebarSettings]);

  const close = () => useUIStore.getState().setSettingsFloatOpen(false);
  const { onKeyDown } = usePanelKeyboardFocus({
    open: active,
    panelKey: "settings",
    containerRef: sectionRef,
    toggleSelector: '[data-component="TopBar"] [data-tour="panel-settings"]',
    onClose: close,
  });

  const float = useSnapFloat({
    dockId: SETTINGS_DOCK_ID,
    limits: LIMITS,
    active,
    hostRef,
    place: { rect, zone, dockWidth },
    readPlace,
    setPlace: (next, nextZone) => useUIStore.getState().setSettingsFloatPlace(next, nextZone),
    setDockWidth: (width) => useUIStore.getState().setSettingsFloatDockWidth(width),
    startRect,
  });

  if (!active) return null;
  const title = localize("Settings");
  const dockLabel = localizeUi("ui.layout.settingsFloat.dock");
  const closeLabel = localizeUi("ui.layout.settingsFloat.close");

  return (
    <div
      ref={hostRef}
      data-component="SettingsFloat"
      data-snap-float={zone ?? "free"}
      data-snap-float-dragging={float.dragging ? "true" : undefined}
      className="mari-snap-float"
      style={{ zIndex: FLOATING_WINDOW_Z_BASE }}
    >
      <FloatZonePreview ref={float.previewRef} className="mari-snap-float__zone-preview" />
      <section
        ref={sectionRef}
        aria-label={title}
        tabIndex={-1}
        onKeyDown={onKeyDown}
        data-presentation="float"
        className="mari-snap-float__panel mari-right-panel-content mari-chrome-token-scope flex min-h-0 flex-col outline-none"
      >
        <header
          className="mari-snap-float__header mari-right-panel-header relative flex h-12 flex-shrink-0 items-center justify-between px-4"
          onPointerDown={float.onHeaderPointerDown}
        >
          <div className="absolute inset-x-0 bottom-0 h-px bg-[var(--border)]/30" />
          <div className="flex min-w-0 items-center gap-2.5">
            <div
              data-component="RightPanelHeaderIcon"
              className="flex h-6 w-6 items-center justify-center rounded-md bg-gradient-to-br from-gray-400 to-gray-500 text-white shadow-sm"
            >
              <Settings size="0.875rem" />
            </div>
            <h2 className="mari-chrome-text-strong truncate text-sm font-semibold">{title}</h2>
            <HelpTooltip
              text={localizeUi("navigation.sidebarHelp.settings")}
              ariaLabel={localizeUi("navigation.sidebarHelp.button", { sidebar: title })}
              side="bottom"
              wide
              className="shrink-0"
              buttonClassName="justify-center"
            />
          </div>
          <div className="flex min-w-0 shrink-0 items-center gap-1">
            <PersonalExtensionContributionSlot surface="settings" position="header" className="max-w-28" />
            <button
              type="button"
              onClick={() => useUIStore.getState().setSettingsPresentation("sidebar")}
              aria-pressed="true"
              aria-label={dockLabel}
              title={dockLabel}
              className="mari-chrome-control mari-chrome-control--small mari-accent-animated shrink-0 p-1.5 active:scale-90"
            >
              <PictureInPicture2 size="0.875rem" />
            </button>
            <button
              type="button"
              onClick={close}
              aria-label={closeLabel}
              title={closeLabel}
              className="mari-chrome-control mari-chrome-control--small mari-accent-animated shrink-0 p-1.5 active:scale-90"
            >
              <X size="0.875rem" />
            </button>
          </div>
        </header>
        <div className="relative min-h-0 flex-1 overflow-hidden">
          <div
            ref={bodyRef}
            data-panel-key="settings"
            className="mari-snap-float__body absolute inset-0 overflow-y-auto [scrollbar-gutter:stable]"
          >
            <PersonalExtensionContributionSlot
              surface="settings"
              position="before-content"
              className="shrink-0 border-b border-[var(--border)]/40"
            />
            <SettingsSlot layout={layout} onKeyDown={onKeyDown} />
            <PersonalExtensionContributionSlot
              surface="settings"
              position="after-content"
              className="shrink-0 border-t border-[var(--border)]/40"
            />
          </div>
        </div>
      </section>
      <SnapFloatResizeHandles
        title={localizeUi("ui.layout.settingsFloat.resize")}
        className="mari-snap-float__frame"
        onResizePointerDown={float.onResizePointerDown}
      />
    </div>
  );
}
