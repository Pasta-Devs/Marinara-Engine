import {
  Component,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type ErrorInfo,
  type ReactNode,
} from "react";
import type { PresentCharacter } from "@marinara-engine/shared";
import {
  normalizeTrackerFieldLocksForState,
  normalizeTrackerHiddenFields,
  toggleTrackerFieldLock,
  type TrackerHiddenFields,
} from "@marinara-engine/shared";
import { TRACKER_PANEL_DEFAULT_BACKGROUND_COLOR, useUIStore } from "../../../stores/ui.store";
import { useChatStore } from "../../../stores/chat.store";
import { useGameStateStore } from "../../../stores/game-state.store";
import { createEmptyGameState, useGameStatePatcher } from "../../../hooks/use-game-state-patcher";
import { getCssBackgroundStyle, getCssColorFallback, isCssGradient, isOpaqueCssPaint } from "../../../lib/css-colors";
import { useRenderTimer } from "../../../lib/perf-diagnostics";
import { cn } from "../../../lib/utils";
import { closeTrackerPanel, useTrackerPanelWidenStore } from "../../../lib/tracker-panel-surface";
import { TrackerSlimRail, type TrackerSlimTarget } from "./TrackerSlimRail";
import { isOverhaulMobile, useOverhaulMobile } from "../../../stores/overhaul.store";
import { useTrackerGameState } from "../hooks/use-tracker-game-state";
import { useAddBasicHud } from "../hooks/use-add-basic-hud";
import { useTrackerFieldLockUpdater } from "../hooks/use-tracker-field-lock-updater";
import { useTrackerCardSync } from "../hooks/use-tracker-card-sync";
import { useTrackerPanelModel } from "../hooks/use-tracker-panel-model";
import { useStatIcons } from "../hooks/use-stat-icons";
import type { PersonaPortraitSaveSnapshot } from "../hooks/use-persona-portrait-save";
import type { TrackerEditMode, TrackerPanelSection } from "../tracker-panel.types";
import { EmptySection, TRACKER_SECTION_SHELL_CLASS } from "./controls/SectionControls";
import { TrackerReadabilityVeil } from "./controls/TrackerProfileChrome";
import { TrackerSectionList } from "./TrackerSectionList";
import { TrackerSkeleton } from "./TrackerSkeleton";
import { TRACKER_HEADER_PACKAGE_BUTTON_CLASS, TrackerSidebarHeader } from "./TrackerSidebarHeader";
import { TrackerLockProvider } from "./TrackerLockContext";
import { TrackerAgentActivitySection } from "./TrackerAgentActivitySection";
import { Translation, useTranslation as useUiTranslation } from "react-i18next";
import {
  partitionTrackerCapabilityPackages,
  useInstalledCapabilityPackages,
} from "../../../hooks/use-capability-packages";
import { CapabilityElement } from "../../../components/capabilities/CapabilityElement";
import { RoleplayTrackerCapability, selectRoleplayTrackerPackages } from "../../../components/chat/RoleplayHUD";
import { roleplaySheetNames } from "../../../components/chat/RoleplayRuleset";
import { parseChatMetadata } from "../../../lib/chat-display";
import { useRoleplaySheetStore } from "../../../stores/roleplay-sheet.store";
import { ScrollText } from "lucide-react";

const TRACKER_PANEL_NEUTRAL_VARS =
  "[--accent:rgb(39_39_42)] [--accent-foreground:rgb(244_244_245)] [--background:rgb(18_18_21)] [--border:rgb(63_63_70)] [--card:rgb(24_24_27)] [--foreground:rgb(244_244_245)] [--input:rgb(63_63_70)] [--muted:rgb(39_39_42)] [--muted-foreground:rgb(161_161_170)] [--popover:rgb(24_24_27)] [--popover-foreground:rgb(244_244_245)] [--primary:rgb(212_212_216)] [--primary-foreground:rgb(18_18_21)] [--ring:rgb(161_161_170)] [--secondary:rgb(39_39_42)] [--tracker-panel-card-background:color-mix(in_srgb,var(--background)_22%,transparent)] [--tracker-panel-section-background:color-mix(in_srgb,var(--card)_6%,transparent)]";
type TrackerPanelSurfaceStyle = CSSProperties & Record<`--${string}`, string>;

class TrackerPanelErrorBoundary extends Component<{ children: ReactNode; resetKey: string }, { hasError: boolean }> {
  state = { hasError: false };

  static getDerivedStateFromError() {
    return { hasError: true };
  }

  componentDidCatch(error: unknown, info: ErrorInfo) {
    console.error("[TrackerPanel]", error, info);
  }

  componentDidUpdate(previousProps: Readonly<{ children: ReactNode; resetKey: string }>) {
    if (this.state.hasError && previousProps.resetKey !== this.props.resetKey) {
      this.setState({ hasError: false });
    }
  }

  render() {
    if (this.state.hasError) {
      return (
        <Translation>
          {(t) => <EmptySection>{t("ui.trackerPanel.trackerdatasidebar.renderError")}</EmptySection>}
        </Translation>
      );
    }
    return this.props.children;
  }
}

/** Chat settings scrolled to its Agents section, where trackers are turned on (the tracker sheet steps aside on touch). */
function openTrackerAgentsSetup(chatId: string) {
  closeTrackerPanel();
  useUIStore.setState({
    chatSettingsRequest: {
      chatId,
      section: "agents",
      // Already open (docked on a computer): it still scrolls there.
      focus: true,
      mobileNav: isOverhaulMobile() ? { view: "page", page: "roleplay-agents", back: "all" } : undefined,
    },
  });
}

/** Below this width a docked panel shows the slim rail of tiles instead of its cards. */
const SLIM_RAIL_MAX_WIDTH = 150;

// New layout on phones: the panel is a sheet with one tab per kind of tracker.
type TrackerSheetTab = "scene" | "people" | "you" | "quests" | "items";
const TRACKER_SHEET_TABS: { id: TrackerSheetTab; label: string; sections: TrackerPanelSection[] }[] = [
  { id: "scene", label: "Scene", sections: ["world", "custom"] },
  { id: "people", label: "People", sections: ["characters"] },
  { id: "you", label: "You", sections: ["persona"] },
  { id: "quests", label: "Quests", sections: ["quests"] },
  { id: "items", label: "Items", sections: ["inventory"] },
];

export function TrackerDataSidebar({
  detached = false,
  fillHeight = false,
  queuePersonaPortraitSave,
  flushPersonaPortraitSave,
  onToggleDetached,
}: {
  detached?: boolean;
  fillHeight?: boolean;
  queuePersonaPortraitSave: (snapshot: PersonaPortraitSaveSnapshot) => void;
  flushPersonaPortraitSave: (personaId: string) => void;
  onToggleDetached?: () => void;
}) {
  const { t: localizeUi } = useUiTranslation();
  useRenderTimer("tracker-panel"); // [#3104 diagnostic]
  const activeChatId = useChatStore((s) => s.activeChatId);
  const basicHud = useAddBasicHud(activeChatId);
  // A Roleplay chat played by a ruleset gets a button for the first sheet (the persona's) beside the
  // package launchers, so the sheets are a click away from the trackers rather than only in Chat Settings.
  const firstSheet = useChatStore((s) => {
    if (s.activeChat?.id !== activeChatId || s.activeChat?.mode !== "roleplay") return null;
    const metadata = parseChatMetadata(s.activeChat?.metadata);
    return metadata.gameRuleset != null ? (roleplaySheetNames(metadata)[0] ?? null) : null;
  });
  const { patchField, patchPlayerStats, patchPlayerStatsMany, flushPatch } = useGameStatePatcher(
    activeChatId,
    "tracker-data-sidebar",
  );
  const trackerPanelSide = useUIStore((s) => s.trackerPanelSide);
  const trackerPanelCollapsedSections = useUIStore((s) => s.trackerPanelCollapsedSections);
  const trackerPanelSectionOrder = useUIStore((s) => s.trackerPanelSectionOrder);
  const trackerPanelUseExpressionSprites = useUIStore((s) => s.trackerPanelUseExpressionSprites);
  const trackerPanelThoughtBubbleDisplay = useUIStore((s) => s.trackerPanelThoughtBubbleDisplay);
  const trackerStatDisplayMode = useUIStore((s) => s.trackerStatDisplayMode);
  const trackerPanelDockedThoughtsAlwaysVisible = useUIStore((s) => s.trackerPanelDockedThoughtsAlwaysVisible);
  const trackerPanelSizeProfile = useUIStore((s) => s.trackerPanelSizeProfile);
  const trackerPanelBackgroundColor = useUIStore((s) => s.trackerPanelBackgroundColor);
  const trackerTemperatureUnit = useUIStore((s) => s.trackerTemperatureUnit);
  const toggleTrackerPanelSectionCollapsed = useUIStore((s) => s.toggleTrackerPanelSectionCollapsed);
  const setTrackerPanelSide = useUIStore((s) => s.setTrackerPanelSide);
  const setTrackerPanelSizeProfile = useUIStore((s) => s.setTrackerPanelSizeProfile);
  const setTrackerStatDisplayMode = useUIStore((s) => s.setTrackerStatDisplayMode);
  const { currentGameState, gameStateLoadStatus, gameStateRefreshing, retryGameState } =
    useTrackerGameState(activeChatId);
  const presentCharacters: PresentCharacter[] = Array.isArray(currentGameState?.presentCharacters)
    ? currentGameState.presentCharacters
    : [];
  const {
    activePersona,
    trackerStatIconOverrides,
    characterSpriteLookup,
    characterTrackerConfig,
    characterTrackerSettings,
    enabledAgentTypes,
    expressionSpritesEnabled,
    featuredCharacterCardKeys,
    orderedTrackerSections,
    resolveCardCharacterStatus,
    resolveSpriteCharacterId,
    spriteExpressions,
  } = useTrackerPanelModel({
    activeChatId,
    presentCharacters,
    trackerPanelSectionOrder,
    trackerPanelUseExpressionSprites,
  });
  const cardSync = useTrackerCardSync(activeChatId);
  const overhaulMobile = useOverhaulMobile();
  const sheetMode = overhaulMobile && !detached;
  const sheetTabs = useMemo(
    () => TRACKER_SHEET_TABS.filter((tab) => tab.sections.some((section) => orderedTrackerSections.includes(section))),
    [orderedTrackerSections],
  );
  const [chosenSheetTab, setSheetTab] = useState<TrackerSheetTab>("scene");
  const sheetTab = sheetTabs.find((tab) => tab.id === chosenSheetTab) ?? sheetTabs[0] ?? null;
  // Package sections and agent activity sit with the scene, the sheet's first tab.
  const showSceneExtras = !sheetMode || !sheetTab || sheetTab.id === sheetTabs[0]?.id;
  const visibleTrackerSections =
    sheetMode && sheetTab
      ? orderedTrackerSections.filter((section) => sheetTab.sections.includes(section))
      : orderedTrackerSections;
  const { data: installedCapabilities = [] } = useInstalledCapabilityPackages();
  const capabilityTrackerPackages = installedCapabilities.filter(
    (item) =>
      item.status === "active" &&
      enabledAgentTypes.has(item.id) &&
      Boolean(item.manifest.entrypoints.client) &&
      item.manifest.contributions?.slots?.includes("tracker-panel"),
  );
  const {
    memoryNag: memoryNagTrackerPackages,
    beholder: beholderTrackerPackages,
    other: otherCapabilityTrackerPackages,
  } = partitionTrackerCapabilityPackages(capabilityTrackerPackages);
  const renderCapabilityTrackerPackage = (item: (typeof capabilityTrackerPackages)[number]) => (
    <div
      key={`${item.id}-tracker-panel`}
      className={cn(TRACKER_SECTION_SHELL_CLASS, "mari-tracker-capability-section")}
    >
      <TrackerReadabilityVeil strength="strong" />
      <div className="relative z-10">
        <CapabilityElement
          packageId={item.id}
          view="tracker"
          capabilityProps={{ chatId: activeChatId, chatMode: "roleplay", detached }}
          className="block"
        />
      </div>
    </div>
  );
  // The package buttons the phone tracker strip shows, such as the one that opens Quartermaster's dock (#7280).
  // Beholder has its own window and Memory Nag its own section.
  const launcherPackages = partitionTrackerCapabilityPackages(
    selectRoleplayTrackerPackages(installedCapabilities, enabledAgentTypes),
  ).other;
  const resolveStatIcon = useStatIcons({
    activeChatId,
    trackerStatIconOverrides,
    activePersona,
    presentCharacters,
    characterProfileColorsById: characterSpriteLookup.profileColorsById,
    resolveProfileCharacterId: resolveSpriteCharacterId,
  });
  const [activeEditMode, setActiveEditMode] = useState<TrackerEditMode | null>(null);
  const deleteMode = activeEditMode === "delete";
  const addMode = activeEditMode === "add";
  const lockMode = activeEditMode === "lock";
  const hideMode = activeEditMode === "hide";
  const fieldLocks = currentGameState
    ? normalizeTrackerFieldLocksForState(currentGameState.fieldLocks, currentGameState)
    : null;
  const hiddenTrackerFields = currentGameState
    ? normalizeTrackerHiddenFields(currentGameState.hiddenTrackerFields)
    : null;
  const updateFieldLocks = useTrackerFieldLockUpdater({ chatId: activeChatId, fieldLocks, patchField });
  const updateHiddenTrackerFields = useCallback(
    (updater: (hiddenFields: TrackerHiddenFields | null | undefined) => TrackerHiddenFields) => {
      const latestState = useGameStateStore.getState().current;
      const base =
        latestState?.chatId === activeChatId
          ? normalizeTrackerHiddenFields(latestState.hiddenTrackerFields)
          : hiddenTrackerFields;
      patchField("hiddenTrackerFields", updater(base));
    },
    [activeChatId, hiddenTrackerFields, patchField],
  );
  const toggleFieldLock = useCallback(
    (key: string) => {
      updateFieldLocks((locks) => toggleTrackerFieldLock(locks, key));
    },
    [updateFieldLocks],
  );
  const hasFixedTrackerPanel = orderedTrackerSections.length > 0 || capabilityTrackerPackages.length > 0;

  // Slim rail: a docked panel squeezed under SLIM_RAIL_MAX_WIDTH shows tiles instead of cards. Editing or
  // opening a tile widens it over the chat (AppShell reads the widen store) until Done, Escape or a click
  // outside it.
  const sectionRef = useRef<HTMLElement>(null);
  const [panelWidth, setPanelWidth] = useState(0);
  const widened = useTrackerPanelWidenStore((s) => s.widened);
  const setWidened = useTrackerPanelWidenStore((s) => s.setWidened);
  const [widenReason, setWidenReason] = useState<"edit" | "peek" | null>(null);
  const [peekTarget, setPeekTarget] = useState<TrackerSlimTarget | null>(null);
  const railCapable = !sheetMode && !detached;
  useLayoutEffect(() => {
    const node = sectionRef.current;
    if (!node || !railCapable) return;
    const win = node.ownerDocument.defaultView ?? window;
    const observer = new win.ResizeObserver(([entry]) => setPanelWidth(entry?.contentRect.width ?? 0));
    observer.observe(node);
    return () => observer.disconnect();
  }, [railCapable]);
  const squeezed = railCapable && panelWidth > 0 && panelWidth < SLIM_RAIL_MAX_WIDTH;
  const slim = squeezed && !widened;
  const collapseWidened = useCallback(() => {
    setWidenReason(null);
    setPeekTarget(null);
    setWidened(false);
  }, [setWidened]);
  useEffect(
    () => () => {
      useTrackerPanelWidenStore.getState().setWidened(false);
      useTrackerPanelWidenStore.getState().setEditing(false);
    },
    [],
  );
  useEffect(() => {
    if (activeChatId) return;
    collapseWidened();
  }, [activeChatId, collapseWidened]);
  const handleEditingChange = useCallback(
    (editing: boolean) => {
      if (!detached) useTrackerPanelWidenStore.getState().setEditing(editing);
      if (editing && (squeezed || widenReason === "peek")) {
        setWidenReason("edit");
        setWidened(true);
      } else if (!editing && widenReason === "edit") {
        collapseWidened();
      }
    },
    [collapseWidened, detached, setWidened, squeezed, widenReason],
  );
  const openSlimTarget = useCallback(
    (target: TrackerSlimTarget) => {
      setPeekTarget(target);
      setWidenReason("peek");
      setWidened(true);
    },
    [setWidened],
  );
  // After widening, bring the tracker the tile stood for into view.
  useEffect(() => {
    if (!widened || !peekTarget) return;
    const frame = window.requestAnimationFrame(() => {
      const root = sectionRef.current;
      if (!root) return;
      const selector =
        peekTarget.kind === "character"
          ? `[data-tracker-character-index="${peekTarget.index}"]`
          : peekTarget.kind === "world"
            ? '[data-tracker-section="world"] > *'
            : '[data-tracker-section="agent-activity"]';
      const target = root.querySelector<HTMLElement>(selector);
      if (!target) return;
      // Land below the sticky header rather than under it.
      const headerHeight = root.querySelector<HTMLElement>(".mari-tracker-panel-header")?.offsetHeight ?? 0;
      target.style.scrollMarginTop = `${headerHeight + 4}px`;
      target.scrollIntoView({ block: "start" });
    });
    return () => window.cancelAnimationFrame(frame);
  }, [peekTarget, widened]);
  // A tile's widened view closes on a click outside the panel (its Display menu counts as inside) or Escape.
  useEffect(() => {
    if (!widened || widenReason !== "peek") return;
    const doc = sectionRef.current?.ownerDocument ?? document;
    const onPointerDown = (event: PointerEvent) => {
      const target = event.target as Element | null;
      if (!target || sectionRef.current?.contains(target)) return;
      if (target.closest?.("#tracker-panel-display-menu, [role='dialog'], [data-radix-popper-content-wrapper]")) return;
      collapseWidened();
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !event.defaultPrevented) collapseWidened();
    };
    doc.addEventListener("pointerdown", onPointerDown, true);
    doc.addEventListener("keydown", onKeyDown);
    return () => {
      doc.removeEventListener("pointerdown", onPointerDown, true);
      doc.removeEventListener("keydown", onKeyDown);
    };
  }, [collapseWidened, widenReason, widened]);
  const displayedGameState =
    currentGameState ?? (activeChatId && gameStateLoadStatus === "loaded" ? createEmptyGameState(activeChatId) : null);
  const trackerPanelHasCustomBackground =
    trackerPanelBackgroundColor.trim().toLowerCase() !== TRACKER_PANEL_DEFAULT_BACKGROUND_COLOR;
  const trackerPanelBackgroundFallback = getCssColorFallback(
    trackerPanelBackgroundColor,
    TRACKER_PANEL_DEFAULT_BACKGROUND_COLOR,
  );
  const trackerPanelSurfaceStyle: TrackerPanelSurfaceStyle | undefined = trackerPanelHasCustomBackground
    ? {
        ...getCssBackgroundStyle(trackerPanelBackgroundColor),
        "--background": trackerPanelBackgroundFallback,
        "--card": trackerPanelBackgroundFallback,
        "--muted": `color-mix(in srgb, ${trackerPanelBackgroundFallback} 82%, var(--foreground) 18%)`,
        "--popover": trackerPanelBackgroundFallback,
        "--secondary": `color-mix(in srgb, ${trackerPanelBackgroundFallback} 86%, var(--foreground) 14%)`,
        "--tracker-card-neutral-material": `color-mix(in srgb, ${trackerPanelBackgroundFallback} 90%, var(--foreground) 10%)`,
        "--tracker-card-neutral-surface-bottom": `color-mix(in srgb, ${trackerPanelBackgroundFallback} 96%, var(--foreground) 4%)`,
        "--tracker-card-neutral-surface-top": `color-mix(in srgb, ${trackerPanelBackgroundFallback} 92%, var(--foreground) 8%)`,
        "--tracker-panel-card-background": `color-mix(in srgb, ${trackerPanelBackgroundFallback} 88%, var(--foreground) 12%)`,
        "--tracker-panel-section-background": isCssGradient(trackerPanelBackgroundColor)
          ? trackerPanelBackgroundColor
          : trackerPanelBackgroundFallback,
      }
    : undefined;

  return (
    <section
      data-component="TrackerDataSidebar"
      data-tracker-size-profile={trackerPanelSizeProfile}
      ref={sectionRef}
      data-tracker-sheet={sheetMode ? "true" : undefined}
      data-tracker-slim={slim ? "true" : undefined}
      className={cn(
        "@container relative flex flex-col bg-zinc-950 text-zinc-100",
        !isOpaqueCssPaint(trackerPanelBackgroundColor) && "backdrop-blur-sm",
        TRACKER_PANEL_NEUTRAL_VARS,
        fillHeight ? "overflow-hidden" : "overflow-visible",
        fillHeight ? "h-full" : "min-h-0",
      )}
      style={trackerPanelSurfaceStyle}
    >
      <div className="pointer-events-none absolute inset-0 z-0 opacity-[0.11] [background-image:linear-gradient(color-mix(in_srgb,var(--foreground)_12%,transparent)_1px,transparent_1px),linear-gradient(90deg,color-mix(in_srgb,var(--foreground)_9%,transparent)_1px,transparent_1px)] [background-size:8px_8px]" />
      <TrackerLockProvider
        fieldLocks={fieldLocks}
        hiddenTrackerFields={hiddenTrackerFields}
        lockMode={lockMode}
        hideMode={hideMode}
        onToggleFieldLock={toggleFieldLock}
        onUpdateFieldLocks={updateFieldLocks}
        onUpdateHiddenFields={updateHiddenTrackerFields}
      >
        <TrackerSidebarHeader
          trackerPanelSide={trackerPanelSide}
          sizeProfile={trackerPanelSizeProfile}
          statDisplayMode={trackerStatDisplayMode}
          detached={detached}
          activeEditMode={activeEditMode}
          onSetEditMode={setActiveEditMode}
          onSetSide={setTrackerPanelSide}
          onSetSizeProfile={setTrackerPanelSizeProfile}
          onSetStatDisplayMode={setTrackerStatDisplayMode}
          onToggleDetached={onToggleDetached}
          onClose={closeTrackerPanel}
          cardSync={cardSync}
          onOpenStateEditor={
            activeChatId
              ? () => useUIStore.getState().openModal("game-state-editor", { chatId: activeChatId })
              : undefined
          }
          onEditingChange={handleEditingChange}
          launchers={
            activeChatId && (launcherPackages.length > 0 || firstSheet) ? (
              <>
                {firstSheet && (
                  <Translation>
                    {(localizeUi) => (
                      <button
                        type="button"
                        aria-label={localizeUi("chat.settings.ruleset.openSheetOf", { name: firstSheet })}
                        title={localizeUi("chat.settings.ruleset.openSheetOf", { name: firstSheet })}
                        onClick={() =>
                          useRoleplaySheetStore
                            .getState()
                            .show({ chatId: activeChatId, name: firstSheet, build: false })
                        }
                        className={TRACKER_HEADER_PACKAGE_BUTTON_CLASS}
                      >
                        <ScrollText size="0.875rem" aria-hidden="true" />
                      </button>
                    )}
                  </Translation>
                )}
                {launcherPackages.map((item) => (
                  <RoleplayTrackerCapability
                    key={item.id}
                    packageId={item.id}
                    chatId={activeChatId}
                    buttonClassName={TRACKER_HEADER_PACKAGE_BUTTON_CLASS}
                  />
                ))}
              </>
            ) : null
          }
        />

        {sheetMode && sheetTabs.length > 1 ? (
          <div
            role="tablist"
            aria-label={localizeUi("ui.trackerPanel.sheet.sections", { defaultValue: "Tracker sections" })}
            className="ovm-trk-tabs"
          >
            {sheetTabs.map((tab) => {
              const count = tab.id === "people" ? presentCharacters.length : 0;
              const selected = tab.id === sheetTab?.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={selected}
                  className={cn("ovm-trk-tab", selected && "is-on")}
                  onClick={() => setSheetTab(tab.id)}
                >
                  {localizeUi(`ui.trackerPanel.sheet.${tab.id}`, { defaultValue: tab.label })}
                  {count > 0 ? <small>{count}</small> : null}
                </button>
              );
            })}
          </div>
        ) : null}
        <div className={cn("relative z-10", fillHeight && "min-h-0 flex-1 overflow-y-auto")}>
          {slim && displayedGameState && hasFixedTrackerPanel ? (
            <TrackerSlimRail
              gameState={displayedGameState}
              characters={presentCharacters}
              characterPictures={characterSpriteLookup.pictureById}
              resolveSpriteCharacterId={resolveSpriteCharacterId}
              showWorld={orderedTrackerSections.includes("world")}
              showPeople={orderedTrackerSections.includes("characters")}
              showActivity={Boolean(activeChatId)}
              onOpen={openSlimTarget}
            />
          ) : null}
          {!slim &&
          displayedGameState &&
          (orderedTrackerSections.length > 0 || capabilityTrackerPackages.length > 0) ? (
            <TrackerPanelErrorBoundary
              resetKey={`${activeChatId}:${displayedGameState.id || "empty"}:${displayedGameState.createdAt}`}
            >
              <TrackerSectionList
                activeChatId={displayedGameState.chatId}
                activePersona={activePersona}
                characterSpriteLookup={characterSpriteLookup}
                characterTrackerConfig={characterTrackerConfig}
                characterTrackerSettings={characterTrackerSettings}
                currentGameState={displayedGameState}
                enabledAgentTypes={enabledAgentTypes}
                expressionSpritesEnabled={expressionSpritesEnabled}
                featuredCharacterCardKeys={featuredCharacterCardKeys}
                flushPatch={flushPatch}
                gameStateRefreshing={gameStateRefreshing}
                orderedTrackerSections={visibleTrackerSections}
                patchField={patchField}
                patchPlayerStats={patchPlayerStats}
                patchPlayerStatsMany={patchPlayerStatsMany}
                resolveCardCharacterStatus={resolveCardCharacterStatus}
                resolveSpriteCharacterId={resolveSpriteCharacterId}
                spriteExpressions={spriteExpressions}
                trackerPanelCollapsedSections={trackerPanelCollapsedSections}
                trackerPanelSide={trackerPanelSide}
                trackerPanelSizeProfile={trackerPanelSizeProfile}
                trackerPanelThoughtBubbleDisplay={trackerPanelThoughtBubbleDisplay}
                trackerStatDisplayMode={trackerStatDisplayMode}
                resolveStatIcon={resolveStatIcon}
                trackerPanelDockedThoughtsAlwaysVisible={trackerPanelDockedThoughtsAlwaysVisible}
                trackerTemperatureUnit={trackerTemperatureUnit}
                toggleTrackerPanelSectionCollapsed={toggleTrackerPanelSectionCollapsed}
                deleteMode={deleteMode}
                addMode={addMode}
                queuePersonaPortraitSave={queuePersonaPortraitSave}
                flushPersonaPortraitSave={flushPersonaPortraitSave}
                beforeCustomSections={
                  activeChatId && showSceneExtras ? memoryNagTrackerPackages.map(renderCapabilityTrackerPackage) : null
                }
                afterCustomSections={
                  activeChatId && showSceneExtras
                    ? [...otherCapabilityTrackerPackages, ...beholderTrackerPackages].map(
                        renderCapabilityTrackerPackage,
                      )
                    : null
                }
              />
            </TrackerPanelErrorBoundary>
          ) : null}

          {activeChatId && !displayedGameState
            ? [...memoryNagTrackerPackages, ...otherCapabilityTrackerPackages, ...beholderTrackerPackages].map(
                renderCapabilityTrackerPackage,
              )
            : null}

          {!activeChatId ? (
            <EmptySection>{localizeUi("ui.trackerPanel.trackerdatasidebar.selectAChatToViewTrackerData")}</EmptySection>
          ) : gameStateLoadStatus === "loading" ? (
            <TrackerSkeleton />
          ) : gameStateLoadStatus === "error" ? (
            <EmptySection>
              <span className="flex flex-wrap items-center justify-center gap-2">
                <span>{localizeUi("ui.chat.agentsuitemodal.couldNotLoadTrackerData")}</span>
                <button
                  type="button"
                  onClick={retryGameState}
                  className="rounded-sm bg-[var(--foreground)]/8 px-2 py-1 font-medium text-[var(--foreground)]/75 ring-1 ring-[var(--border)]/70 transition-colors hover:bg-[var(--foreground)]/12 hover:text-[var(--foreground)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)] active:scale-95"
                >
                  {localizeUi("capabilities.actions.tryAgain")}
                </button>
              </span>
            </EmptySection>
          ) : !hasFixedTrackerPanel ? (
            // No trackers in this chat: say how to turn them on, and go there (p7-15).
            <EmptySection className="space-y-1.5 px-3 py-3" data-tracker-empty="no-trackers">
              <p className="font-medium text-[var(--foreground)]/80">
                {localizeUi("ui.trackerPanel.trackerdatasidebar.noEnabledTrackerPanels")}
              </p>
              <span className="flex flex-wrap items-center justify-center gap-2">
                {/* One click: the scene and cast trackers, downloaded (after a yes) and on for this chat. */}
                <button
                  type="button"
                  onClick={() => void basicHud.add()}
                  disabled={basicHud.busy}
                  data-tracker-basic-hud=""
                  className="inline-flex min-h-7 items-center rounded-sm bg-[var(--primary)] px-2 pointer-coarse:min-h-11 pointer-coarse:px-3 py-1 font-medium text-[var(--primary-foreground)] transition-opacity hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)] disabled:opacity-60"
                >
                  {localizeUi(basicHud.busy ? "ui.trackerPanel.basicHud.adding" : "ui.trackerPanel.basicHud.add")}
                </button>
                <button
                  type="button"
                  onClick={() => openTrackerAgentsSetup(activeChatId)}
                  className="inline-flex min-h-7 items-center rounded-sm bg-[var(--foreground)]/8 px-2 pointer-coarse:min-h-11 pointer-coarse:px-3 py-1 font-medium text-[var(--foreground)]/80 ring-1 ring-[var(--border)]/70 transition-colors hover:bg-[var(--foreground)]/12 hover:text-[var(--foreground)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)]"
                >
                  {localizeUi("ui.trackerPanel.empty.setUp")}
                </button>
              </span>
              <p className="leading-snug">{localizeUi("ui.trackerPanel.basicHud.help")}</p>
            </EmptySection>
          ) : null}

          {activeChatId && showSceneExtras && !slim ? <TrackerAgentActivitySection chatId={activeChatId} /> : null}
        </div>
      </TrackerLockProvider>
    </section>
  );
}
