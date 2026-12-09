import { useEffect, useMemo, useRef, type ReactNode, type RefObject } from "react";
import { PictureInPicture2, X } from "lucide-react";
import { useTranslation } from "react-i18next";
import { requestCloseAllSurfaces, requestCloseTopSurface } from "../../lib/back-layers";
import { editorLeaveKey, hasEditorLeaveHandler } from "../../lib/editor-leave";
import { panelButtonSelector } from "../../lib/panel-button-selector";
import { type FloatLimits, type FloatRect, type FloatView } from "../../lib/snap-dock-layout";
import { cn } from "../../lib/utils";
import { shownElement, zapPictureInto, zapReducedMotion } from "../../lib/zap-home";
import { FLOATING_WINDOW_Z_BASE } from "../../stores/floating-window.store";
import {
  EDITOR_FLOAT_ID,
  isFloatableEditorOpen,
  selectEditorFloatZIndex,
  useUIStore,
  type FloatPanelId,
  type UIState,
} from "../../stores/ui.store";
import { EditorFloatContext, type EditorFloatControls } from "../ui/editor-float-context";
import { FALLBACK_PANEL_CONFIG, PANEL_CONFIG } from "./panel-config";
import { FloatZonePreview } from "../ui/FloatZonePreview";
import { useFloatWindowDismiss } from "../ui/use-float-window-dismiss";
import { SnapFloatResizeHandles, useSnapFloat, type SnapFloatPlace } from "../ui/use-snap-float";

// ──────────────────────────────────────────────
// The section editors' floating window (#10447)
//
// Character, Persona, Lorebook, Preset, Tool and Regex script (the editors on EditorShell) show as a full page or
// float over the chat on a computer, one window for all of them (ui.store editorFloat). The editor stays at one place
// in the React tree either way: this host keeps the same elements and only changes their classes, so floating or
// docking it back never remounts the editor or drops its unsaved edits. The shared snap float (use-snap-float) does
// the moving, like the panels' windows (PanelFloatHost) and the connection editor's (ConnectionEditorFloat).
// ──────────────────────────────────────────────

export const EDITOR_FLOAT_DOCK_ID = EDITOR_FLOAT_ID;

/** The narrow editor (section switcher, drawer and bottom dock) still fits; editor-shell.css switches at 56rem. */
const LIMITS: FloatLimits = { minWidth: 360, minHeight: 360 };
/** A first window: wide enough for the side panel of sections (56rem), centred under the top bar. */
const START_WIDTH_REM = 60;
const START_HEIGHT_REM = 48;

function startRect(view: FloatView, remPx: number): FloatRect {
  const top = view.top ?? 0;
  const width = Math.max(Math.min(START_WIDTH_REM * remPx, view.width - 48), LIMITS.minWidth);
  const height = Math.max(Math.min(START_HEIGHT_REM * remPx, view.height - top - 24), LIMITS.minHeight);
  return { left: Math.round((view.width - width) / 2), top: Math.round(top + 12), width, height };
}

const readPlace = (): SnapFloatPlace => useUIStore.getState().editorFloat;

interface EditorFloatHostProps {
  /** Floating over the chat now; otherwise the full page it always was. */
  floating: boolean;
  /** Where it can float at all (a computer; phones keep the sheet): the header shows Float and tears off. */
  canFloat: boolean;
  children: ReactNode;
}

const floatEditor = () => useUIStore.getState().setEditorPresentation("float");

/** The window's title: which editor it is, singular beside its panel's plural (Personas → Persona). */
const KIND_LABEL_KEYS = {
  character: "ui.layout.editorFloat.kind.character",
  persona: "ui.layout.editorFloat.kind.persona",
  lorebook: "ui.layout.editorFloat.kind.lorebook",
  preset: "ui.layout.editorFloat.kind.preset",
  tool: "ui.layout.editorFloat.kind.tool",
  regex: "ui.layout.editorFloat.kind.regex",
  agent: "ui.layout.editorFloat.kind.agent",
} as const;

function editorKind(s: UIState): keyof typeof KIND_LABEL_KEYS {
  if (s.agentDetailId) return "agent";
  if (s.personaDetailId) return "persona";
  if (s.lorebookDetailId) return "lorebook";
  if (s.presetDetailId) return "preset";
  if (s.toolDetailId) return "tool";
  if (s.regexDetailId) return "regex";
  return "character";
}

/**
 * The panel each editor opens from: its window goes home to that panel's top-bar button. Functions and regex scripts are
 * listed in Presets, and agents (feature agents too) in Agents.
 */
function homePanel(s: UIState): FloatPanelId | null {
  if (s.characterDetailId) return "characters";
  if (s.personaDetailId) return "personas";
  if (s.lorebookDetailId) return "lorebooks";
  if (s.presetDetailId || s.toolDetailId || s.regexDetailId) return "presets";
  if (s.agentDetailId) return "agents";
  return null;
}

/** Dropped on its button, the editor closes and the next one opens as a full page again. */
const goHome = () =>
  void requestCloseAllSurfaces().then((closed) => {
    if (closed) useUIStore.getState().setEditorPresentation("page");
  });

/**
 * Closed by hand while it floats (its X, or Escape on its last step), the window zaps into its panel's top-bar button,
 * like the panel windows (#10240). The close may wait for a save or a question, so the picture is taken in the store
 * update that takes the last editor away, while the window is still drawn; kept editing, nothing zaps.
 */
let stopPendingClose: (() => void) | null = null;

function closeIntoHome(windowRef: RefObject<HTMLElement | null>, close: () => Promise<boolean>) {
  // A held save that fails never settles its close: the next try takes over, so one close zaps once.
  stopPendingClose?.();
  const home = homePanel(useUIStore.getState());
  const unsubscribe = useUIStore.subscribe((state) => {
    if (isFloatableEditorOpen(state)) return;
    stop();
    const element = windowRef.current;
    const button = home ? shownElement(panelButtonSelector(home)) : null;
    if (!element?.offsetWidth || !button || zapReducedMotion()) return;
    const layer = element.closest<HTMLElement>('[data-component="AppShell"]') ?? document.body;
    zapPictureInto(element, button, () => {}, { layer });
  });
  const stop = () => {
    unsubscribe();
    if (stopPendingClose === stop) stopPendingClose = null;
  };
  stopPendingClose = stop;
  void close().finally(stop);
}

export function EditorFloatHost({ floating, canFloat, children }: EditorFloatHostProps) {
  const { t: localizeUi } = useTranslation();
  const place = useUIStore((s) => s.editorFloat);
  const hostRef = useRef<HTMLDivElement>(null);
  const sectionRef = useRef<HTMLElement>(null);
  const home = useUIStore(homePanel);
  const kind = useUIStore(editorKind);
  const identity = (home && PANEL_CONFIG[home]) || FALLBACK_PANEL_CONFIG;
  // Unsaved changes a drop would have to ask about: no way home by dragging, so the window never collapses into its
  // button only to come back when Keep editing is chosen. Close asks instead. An editor that saves itself on leaving
  // (a leave handler) goes home as usual.
  const leaveAsks = useUIStore((s) => s.editorDirty && !hasEditorLeaveHandler(s));

  const float = useSnapFloat({
    dockId: EDITOR_FLOAT_DOCK_ID,
    limits: LIMITS,
    active: floating,
    hostRef,
    place,
    readPlace,
    setPlace: (rect, zone) => useUIStore.getState().setEditorFloatPlace(rect, zone),
    setDockWidth: (width) => useUIStore.getState().setEditorFloatDockWidth(width),
    startRect,
    // Its header pulls the full-page editor out into its window, like a panel out of the sidebar (#10021).
    tearOff: {
      enabled: canFloat && !floating,
      panelRef: sectionRef,
      onTear: (origin) => {
        const ui = useUIStore.getState();
        ui.setEditorFloatPlace(origin, null);
        ui.setEditorPresentation("float");
      },
      // Let go near where it tore from, in the same press: back to the full page.
      onReattach: () => useUIStore.getState().setEditorPresentation("page"),
    },
    homeBeacon: home && !leaveAsks ? { selector: panelButtonSelector(home), onDrop: goHome } : undefined,
  });
  // The header's press goes to the hook's latest handler; the controls change only when floating does.
  const pressRef = useRef(float.onHeaderPointerDown);
  pressRef.current = float.onHeaderPointerDown;
  const kindLabel = localizeUi(KIND_LABEL_KEYS[kind]);
  const controls = useMemo<EditorFloatControls>(
    () => ({
      floating,
      canFloat: canFloat && !floating,
      float: floatEditor,
      floatLabel: localizeUi("ui.layout.editorFloat.float", { editor: kindLabel }),
      onHeaderPointerDown: (event) => void pressRef.current(event),
    }),
    [floating, canFloat, kindLabel],
  );

  // Escape and the back gesture take one step back, as the editor's own Back does, through its unsaved-changes guard.
  useFloatWindowDismiss(floating, sectionRef, () => closeIntoHome(sectionRef, requestCloseTopSurface));

  // Last pressed in front, like the panels' windows: floated, opened on another item, or pressed, it comes up; a panel
  // window opened or pressed after it goes over it (#10447).
  const raise = useUIStore((s) => s.raiseEditorFloat);
  const zIndex = useUIStore((s) => selectEditorFloatZIndex(s, FLOATING_WINDOW_Z_BASE));
  const editorKey = useUIStore(editorLeaveKey);
  useEffect(() => {
    if (floating) raise();
  }, [floating, editorKey, raise]);

  const labels = {
    kind: kindLabel,
    redock: localizeUi("ui.layout.editorFloat.redock"),
    close: localizeUi("ui.layout.editorFloat.close"),
    resize: localizeUi("ui.layout.editorFloat.resize"),
  };

  return (
    <div
      ref={hostRef}
      data-component="EditorFloatHost"
      data-editor-presentation={floating ? "float" : "page"}
      data-snap-float={floating ? (place.zone ?? "free") : undefined}
      data-snap-float-dragging={floating && float.dragging ? "true" : undefined}
      className={cn("mari-editor-float-host", floating ? "mari-snap-float" : "flex min-h-0 flex-1 flex-col")}
      style={floating ? { zIndex } : undefined}
      onPointerDownCapture={floating ? raise : undefined}
      onFocusCapture={floating ? raise : undefined}
    >
      {floating && <FloatZonePreview ref={float.previewRef} className="mari-snap-float__zone-preview" />}
      <section
        ref={sectionRef}
        role={floating ? "dialog" : undefined}
        aria-modal={floating ? "false" : undefined}
        aria-label={floating ? labels.kind : undefined}
        tabIndex={floating ? -1 : undefined}
        // Its own container, so EditorShell's narrow layout follows the window's width, not the main pane's.
        className={cn(
          "mari-editor-float-panel @container flex min-h-0 flex-1 flex-col outline-none",
          floating && "mari-snap-float__panel mari-editor-float-panel--floating",
        )}
      >
        {floating && (
          // The panel windows' header: same height and buttons, its panel's icon and the editor's singular name.
          <header
            className="mari-snap-float__header mari-right-panel-header relative flex h-12 flex-shrink-0 items-center justify-between gap-2 px-4"
            onPointerDown={(event) => float.onHeaderPointerDown(event)}
          >
            <div className="absolute inset-x-0 bottom-0 h-px bg-[var(--border)]/30" />
            <div className="flex min-w-0 items-center gap-2.5">
              <div
                className={cn(
                  // Theme tokens, the same colours as the panel's header (every editor's home panel has one).
                  "mari-panel-gradient-surface flex h-6 w-6 shrink-0 items-center justify-center rounded-md shadow-sm",
                  home && "mari-panel-gradient--" + home,
                )}
              >
                {identity.icon}
              </div>
              <h2 className="mari-chrome-text-strong truncate text-sm font-semibold">{labels.kind}</h2>
            </div>
            <div className="flex shrink-0 items-center gap-1">
              <button
                type="button"
                onClick={() => useUIStore.getState().setEditorPresentation("page")}
                aria-pressed="true"
                aria-label={labels.redock}
                title={labels.redock}
                className="mari-chrome-control mari-chrome-control--small mari-accent-animated shrink-0 p-1.5 active:scale-90"
              >
                <PictureInPicture2 size="0.875rem" />
              </button>
              <button
                type="button"
                onClick={() => closeIntoHome(sectionRef, requestCloseAllSurfaces)}
                aria-label={labels.close}
                title={labels.close}
                className="mari-chrome-control mari-chrome-control--small mari-accent-animated shrink-0 p-1.5 active:scale-90"
              >
                <X size="0.875rem" />
              </button>
            </div>
          </header>
        )}
        <div className="mari-editor-float-body flex min-h-0 flex-1 flex-col overflow-hidden">
          <EditorFloatContext.Provider value={controls}>{children}</EditorFloatContext.Provider>
        </div>
      </section>
      {floating && (
        <SnapFloatResizeHandles
          title={labels.resize}
          className="mari-snap-float__frame"
          onResizePointerDown={float.onResizePointerDown}
        />
      )}
    </div>
  );
}
