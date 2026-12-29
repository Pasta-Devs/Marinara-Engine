import { Activity, Suspense, useLayoutEffect, useRef, useState } from "react";
import { PHONE_LAYOUT_QUERY, useMatchMedia } from "../../hooks/use-match-media";
import { useHeaderMenu } from "./use-header-menu";
import { ChevronLeft, X } from "lucide-react";
import { isFloatPanel, useUIStore } from "../../stores/ui.store";
import { floatFromSidebar, sidebarPullFor, usePanelFloatAvailable } from "./PanelFloatHost";
import {
  FALLBACK_PANEL_CONFIG,
  PANEL_CONFIG,
  PANEL_CONTRIBUTION_SURFACES,
  PanelHeaderIdentity,
  type PanelConfig,
} from "./panel-config";
import { cn } from "../../lib/utils";
import { usePersonalExtensionContributions } from "../../lib/personal-extension-contributions";
import { PersonalExtensionContributionIcon } from "../extensions/PersonalExtensionContributionIcon";
import { PersonalExtensionContributionSlot } from "../extensions/PersonalExtensionContributionSlot";
import { RIGHT_PANELS } from "./right-panel-panels";
import { useTranslation as useUiTranslation } from "react-i18next";
import { useLocalizedUiText } from "../../localization/use-localized-ui-text";
import { usePanelKeyboardFocus } from "./use-panel-keyboard-focus";
import { PanelSlot } from "./PanelHome";
import { PanelFallback } from "./panel-fallback";
import { IconButton, Button } from "../ui/Button";

// Panels load through right-panel-panels so the top bar can preload them on hover.

export function RightPanel() {
  const { t: localizeUi } = useUiTranslation();
  const localize = useLocalizedUiText();
  const panel = useUIStore((s) => s.rightPanel);
  const panelOpen = useUIStore((s) => s.rightPanelOpen);
  const [mountedPanels] = useState(() => new Set<string>());
  const closeRightPanel = useUIStore((s) => s.closeRightPanel);
  // #10004: on a computer a panel can float instead; while it does, it renders there and not here.
  const floatAvailable = usePanelFloatAvailable();
  const phone = useMatchMedia(PHONE_LAYOUT_QUERY);
  const headerMenu = useHeaderMenu(
    floatAvailable && isFloatPanel(panel)
      ? localizeUi("ui.layout.panelFloat.float", {
          panel: localize((PANEL_CONFIG[panel] ?? FALLBACK_PANEL_CONFIG).title),
        })
      : null,
    () => isFloatPanel(panel) && floatFromSidebar(panel),
  );
  const panelFloats = useUIStore((s) => s.panelFloats);
  const floating = (key: string) => floatAvailable && isFloatPanel(key) && panelFloats[key]?.presentation === "float";
  const sectionRef = useRef<HTMLElement>(null);
  // The slot becomes inert immediately. Keep its contents drawn through the slide, even if it reverses.
  const [drawnPanel, setDrawnPanel] = useState(panelOpen ? panel : null);
  useLayoutEffect(() => {
    if (panelOpen) {
      setDrawnPanel(panel);
      return;
    }
    const slot = sectionRef.current?.closest('[data-component="SidebarSlotPanel"]');
    const slide = slot
      ?.getAnimations()
      .find((animation) => animation instanceof CSSTransition && animation.transitionProperty === "transform");
    if (!slide) {
      setDrawnPanel(null);
      return;
    }
    let cancelled = false;
    const finish = () => {
      if (!cancelled) setDrawnPanel(null);
    };
    void slide.finished.then(finish, finish);
    return () => {
      cancelled = true;
    };
  }, [panel, panelOpen]);
  const { onKeyDown } = usePanelKeyboardFocus({
    open: panelOpen,
    panelKey: panel,
    containerRef: sectionRef,
    toggleSelector: `[data-component="TopBar"] [data-tour="panel-${panel}"]`,
    onClose: closeRightPanel,
  });
  const { contributions, activePanelKey } = usePersonalExtensionContributions();

  // Remember visits only for this mounted panel, not every mobile reopen.
  mountedPanels.add(panel);

  const activeExtensionPanel = contributions.find(
    (contribution) => contribution.key === activePanelKey && contribution.kind === "panel",
  );
  const contributionSurface = PANEL_CONTRIBUTION_SURFACES[panel];
  const config: PanelConfig =
    panel === "extensions" && activeExtensionPanel
      ? {
          title: activeExtensionPanel.label,
          icon: <PersonalExtensionContributionIcon icon={activeExtensionPanel.icon} />,
        }
      : (PANEL_CONFIG[panel] ?? FALLBACK_PANEL_CONFIG);

  return (
    <section
      ref={sectionRef}
      data-component="RightPanel"
      aria-label={localize(config.title)}
      tabIndex={-1}
      onKeyDown={onKeyDown}
      className="mari-right-panel-content mari-chrome-token-scope flex h-full min-h-0 flex-col outline-none"
    >
      {/* Header - OS window style */}
      {/* A panel that can float is pulled out by its header (#10021); the Float button does the same. */}
      <div
        className={cn(
          "mari-right-panel-header relative flex h-12 flex-shrink-0 items-center justify-between px-3",
          isFloatPanel(panel) && floatAvailable && "cursor-grab select-none",
        )}
        onPointerDown={isFloatPanel(panel) && floatAvailable ? (event) => sidebarPullFor(panel)?.(event) : undefined}
        onContextMenu={headerMenu.onContextMenu}
      >
        {headerMenu.menu}
        <div className="absolute inset-x-0 bottom-0 h-px bg-[var(--border)]/30" />
        <div className="flex min-w-0 items-center gap-2">
          {phone && (
            <IconButton
              size="tool"
              onClick={closeRightPanel}
              label={localizeUi("ui.layout.rightpanel.closePanel")}
              className="-ml-2.5"
            >
              <ChevronLeft size="1.5rem" />
            </IconButton>
          )}
          <PanelHeaderIdentity panel={panel} config={config} />
        </div>
        <div className="flex min-w-0 shrink-0 items-center gap-2">
          {contributionSurface && (
            <PersonalExtensionContributionSlot surface={contributionSurface} position="header" className="max-w-28" />
          )}
          <div data-panel-actions className="flex items-center gap-2 empty:hidden" />
          {!phone && (
            <Button
              size="tool"
              onClick={closeRightPanel}
              aria-label={localizeUi("ui.layout.rightpanel.closePanel")}
              className="mari-accent-animated"
            >
              <X size="0.875rem" />
            </Button>
          )}
        </div>
      </div>

      {/* Content — keep visited panels mounted but hidden to avoid re-animation */}
      <div className="relative min-h-0 flex-1 overflow-hidden">
        {Object.entries(RIGHT_PANELS).map(([key, PanelComp]) => {
          if (!mountedPanels.has(key)) return null;
          if (floating(key)) return null;
          const active = key === panel && (panelOpen || drawnPanel === panel);
          // #10004, #10024: a panel that can float renders once (PanelHome) and only moves into this slot, so
          // floating it keeps its drafts, search and scroll.
          const panelContent = isFloatPanel(key) ? (
            <PanelSlot id={key} layout="narrow" onKeyDown={onKeyDown} />
          ) : (
            <Suspense fallback={active ? <PanelFallback /> : null}>
              <PanelComp />
            </Suspense>
          );
          return (
            <Activity key={key} mode={active ? "visible" : "hidden"}>
              <div
                data-panel-key={key}
                className={cn(
                  "absolute inset-0",
                  key === "characters"
                    ? "flex min-h-0 flex-col overflow-hidden"
                    : "overflow-y-auto [scrollbar-gutter:stable]",
                  !active && "hidden",
                )}
                aria-hidden={!active}
              >
                {active && contributionSurface && (
                  <PersonalExtensionContributionSlot
                    surface={contributionSurface}
                    position="before-content"
                    className="shrink-0 border-b border-[var(--border)]/40"
                  />
                )}
                {key === "characters" ? (
                  <div className="min-h-0 flex-1 overflow-hidden">{panelContent}</div>
                ) : (
                  panelContent
                )}
                {active && contributionSurface && (
                  <PersonalExtensionContributionSlot
                    surface={contributionSurface}
                    position="after-content"
                    className="shrink-0 border-t border-[var(--border)]/40"
                  />
                )}
              </div>
            </Activity>
          );
        })}
      </div>
      {/* Search and add sit here on phones (LibraryToolbar puts them in). */}
      {phone && <div data-panel-dock="" className="mari-panel-dock shrink-0 empty:hidden" />}
    </section>
  );
}
