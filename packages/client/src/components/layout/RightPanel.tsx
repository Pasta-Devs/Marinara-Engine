// ──────────────────────────────────────────────
// Layout: Right Panel (polished with panel transitions)
// ──────────────────────────────────────────────
import { Activity, Suspense, useRef, useState } from "react";
import { X, PictureInPicture2 } from "lucide-react";
import { isFloatPanel, useUIStore } from "../../stores/ui.store";
import { floatFromSidebar, sidebarPullFor, usePanelFloatAvailable } from "./PanelFloatHost";
import { zapSidebarHome } from "../../lib/zap-home";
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

// Panels load through right-panel-panels so the top bar can preload them on hover.

export function RightPanel() {
  const { t: localizeUi } = useUiTranslation();
  const localize = useLocalizedUiText();
  const panel = useUIStore((s) => s.rightPanel);
  const panelOpen = useUIStore((s) => s.rightPanelOpen);
  const [mountedPanels] = useState(() => new Set<string>());
  const closeRightPanel = useUIStore((s) => s.closeRightPanel);
  // #10240: closed by hand (its X, Escape), it zaps into its top-bar button.
  const close = () => zapSidebarHome(panel, closeRightPanel);
  // #10004: on a computer a panel can float instead; while it does, it renders there and not here.
  const floatAvailable = usePanelFloatAvailable();
  const panelFloats = useUIStore((s) => s.panelFloats);
  const floating = (key: string) => floatAvailable && isFloatPanel(key) && panelFloats[key]?.presentation === "float";
  const sectionRef = useRef<HTMLElement>(null);
  const { onKeyDown } = usePanelKeyboardFocus({
    open: panelOpen,
    panelKey: panel,
    containerRef: sectionRef,
    toggleSelector: `[data-component="TopBar"] [data-tour="panel-${panel}"]`,
    onClose: close,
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
          "mari-right-panel-header relative flex h-12 flex-shrink-0 items-center justify-between px-4",
          isFloatPanel(panel) && floatAvailable && "cursor-grab select-none",
        )}
        onPointerDown={isFloatPanel(panel) && floatAvailable ? (event) => sidebarPullFor(panel)?.(event) : undefined}
      >
        <div className="absolute inset-x-0 bottom-0 h-px bg-[var(--border)]/30" />
        <PanelHeaderIdentity panel={panel} config={config} />
        <div className="flex min-w-0 shrink-0 items-center gap-1">
          {contributionSurface && (
            <PersonalExtensionContributionSlot surface={contributionSurface} position="header" className="max-w-28" />
          )}
          {isFloatPanel(panel) && floatAvailable && (
            <button
              type="button"
              onClick={() => floatFromSidebar(panel)}
              aria-pressed="false"
              aria-label={localizeUi("ui.layout.panelFloat.float", { panel: localize(config.title) })}
              title={localizeUi("ui.layout.panelFloat.float", { panel: localize(config.title) })}
              className="mari-chrome-control mari-chrome-control--small mari-accent-animated shrink-0 p-1.5 active:scale-90"
            >
              <PictureInPicture2 size="0.875rem" />
            </button>
          )}
          <button
            onClick={close}
            aria-label={localizeUi("ui.layout.rightpanel.closePanel")}
            className="mari-chrome-control mari-chrome-control--small mari-accent-animated shrink-0 p-1.5 active:scale-90 max-md:h-9 max-md:w-9 [@media(pointer:coarse)]:h-9 [@media(pointer:coarse)]:w-9"
          >
            <X size="0.875rem" />
          </button>
        </div>
      </div>

      {/* Content — keep visited panels mounted but hidden to avoid re-animation */}
      <div className="relative min-h-0 flex-1 overflow-hidden">
        {Object.entries(RIGHT_PANELS).map(([key, PanelComp]) => {
          if (!mountedPanels.has(key)) return null;
          if (floating(key)) return null;
          const active = key === panel && panelOpen;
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
    </section>
  );
}
