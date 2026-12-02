import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ComponentProps,
  type ReactNode,
} from "react";
import { X } from "lucide-react";
import { useTranslation as useUiTranslation } from "react-i18next";
import { useBackDismiss } from "../../hooks/use-back-dismiss";
import { useDialogFocusScope } from "../../hooks/use-dialog-focus-scope";
import { isBrowserExtensionUi } from "../../lib/chat-floating-ui-events";
import { isModalOverlayOpen } from "../../lib/layer-stack";
import {
  clampFloatRect,
  placeBeside,
  type FloatLimits,
  type FloatRect,
  type FloatView,
} from "../../lib/snap-dock-layout";
import { FLOATING_WINDOW_Z_BASE } from "../../stores/floating-window.store";
import { useUIStore } from "../../stores/ui.store";
import { useCardPacking } from "../ui/card-packing";
import { FloatZonePreview } from "../ui/FloatZonePreview";
import { Modal } from "../ui/Modal";
import { NEUTRAL_SURFACE_VARIABLES } from "../ui/neutral-surface-styles";
import {
  floatRemPx,
  readFloatView,
  SnapFloatResizeHandles,
  useSnapFloat,
  type SnapFloatPlace,
} from "../ui/use-snap-float";

// ──────────────────────────────────────────────
// The connection editor's floating window (#10124)
//
// On a computer the editor floats like the panels: no backdrop, moved by its header, resized at its edges, docked at
// a side or full screen. One place for every connection (ui.store connectionEditorFloat). Not a panel: no top-bar
// button, no sidebar. The shared snap float (use-snap-float) does the moving; this is only its frame.
// ──────────────────────────────────────────────

export const CONNECTION_EDITOR_DOCK_ID = "connection-editor";

const LIMITS: FloatLimits = { minWidth: 360, minHeight: 320 };
/** A first window: wide enough for two columns of sections, centred under the top bar. */
const START_WIDTH_REM = 60;
const START_HEIGHT_REM = 48;

function startRect(view: FloatView, remPx: number): FloatRect {
  const top = view.top ?? 0;
  const width = Math.max(Math.min(START_WIDTH_REM * remPx, view.width - 48), LIMITS.minWidth);
  const height = Math.max(Math.min(START_HEIGHT_REM * remPx, view.height - top - 24), LIMITS.minHeight);
  return { left: Math.round((view.width - width) / 2), top: Math.round(top + 12), width, height };
}

const readPlace = (): SnapFloatPlace => useUIStore.getState().connectionEditorFloat;

/**
 * Where the Connections window is, free or docked, while it shows (not full screen, not closing): its place as its
 * snap float wrote it on its host, so the scale of its entrance or of a press does not shift it.
 */
function connectionsWindowRect(): FloatRect | null {
  const host = document.querySelector<HTMLElement>(
    '[data-panel-float="connections"]:not([data-snap-float="max"], [data-snap-float-exiting])',
  );
  if (!host) return null;
  const [left, top, width, height] = ["left", "top", "width", "height"].map((side) =>
    parseFloat(host.style.getPropertyValue(`--mari-float-${side}`)),
  );
  return [left, top, width, height].every(Number.isFinite) && width > 0 && height > 0
    ? { left, top, width, height }
    : null;
}

/**
 * Opened over a Connections window (the usual way in: its list), it goes beside it, on the side with room, so the list
 * stays in view to pick another connection. Null when it is docked or full screen (it keeps that place), when no
 * Connections window shows, or when it does not cover it.
 */
function besideConnections({ rect, zone }: SnapFloatPlace): FloatRect | null {
  if (zone) return null;
  const other = connectionsWindowRect();
  if (!other) return null;
  const view = readFloatView();
  return placeBeside(clampFloatRect(rect ?? startRect(view, floatRemPx()), view, LIMITS), other, view, LIMITS);
}

/**
 * Over the panels' windows: it opens from Connections, and a panel raised by a press stays behind it. FloatingWindow's
 * own windows (Chat Settings) start at the same step; the one opened later is in front.
 */
const Z_INDEX = FLOATING_WINDOW_Z_BASE + 1;

/** Two columns of sections from this much room in its body: two of about the sidebar's width each. */
const COLUMNS_MIN_REM = 44;
/**
 * Its sections in reading order (card-packing, flow): down the first column, then the second. The unsaved and
 * save-error warnings span both.
 */
const PACKING = {
  gridSelector: "[data-connection-editor-body] > .mari-connection-scope",
  isCard: (child: HTMLElement) => !child.hasAttribute("data-editor-banner"),
  order: "flow",
  packedAttribute: "data-cards-packed",
} as const;

interface ConnectionEditorFloatProps {
  /** Names the window; the header shows `titleSlot`. */
  title: string;
  titleSlot: ReactNode;
  footer?: ReactNode;
  onClose: () => void;
  closeDisabled?: boolean;
  children: ReactNode;
}

/**
 * The editor's frame: its floating window where windows float (`floats`), else the dialog it always was (a sheet on
 * phones). Takes the dialog's props, so the editor reads the same either way. Every state of the editor (loading, not
 * found, open) renders through it, so switching connections keeps the one window where it is.
 */
export function ConnectionEditorShell({ floats, ...props }: ComponentProps<typeof Modal> & { floats: boolean }) {
  if (!floats) return <Modal {...props} />;
  return (
    <ConnectionEditorFloat
      title={props.title}
      titleSlot={props.titleSlot ?? null}
      footer={props.footer}
      onClose={props.onClose}
      closeDisabled={props.closeDisabled}
    >
      {props.children}
    </ConnectionEditorFloat>
  );
}

export function ConnectionEditorFloat({
  title,
  titleSlot,
  footer,
  onClose,
  closeDisabled = false,
  children,
}: ConnectionEditorFloatProps) {
  const { t: localizeUi } = useUiTranslation();
  const place = useUIStore((s) => s.connectionEditorFloat);
  const hostRef = useRef<HTMLDivElement>(null);
  const sectionRef = useRef<HTMLElement>(null);
  const bodyRef = useRef<HTMLDivElement>(null);

  // Wide enough, its sections sit in two columns (Q2 of #10124), so a wide window scrolls less. Measured on its body,
  // so it follows a resize or a dock as it happens; another connection packs its own sections afresh.
  const [columns, setColumns] = useState(false);
  useLayoutEffect(() => {
    const body = bodyRef.current;
    if (!body) return;
    const measure = () => setColumns(body.clientWidth >= COLUMNS_MIN_REM * floatRemPx());
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(body);
    return () => observer.disconnect();
  }, []);
  const connectionId = useUIStore((s) => s.connectionDetailId);
  useCardPacking(bodyRef, columns, { ...PACKING, resetKey: connectionId });

  // Beside a Connections window (besideConnections), once, when it opens: switching connections leaves it where it
  // is. For this opening only: the place it remembers stays the one you gave it (a place narrowed to fit beside would
  // shrink every later opening), until you move or resize it here.
  const [beside, setBeside] = useState(() => besideConnections(readPlace()));
  const besideRef = useRef(beside);
  const shownPlace = useMemo(() => (beside ? { ...place, rect: beside, zone: null } : place), [beside, place]);
  const readShownPlace = useCallback((): SnapFloatPlace => {
    const at = readPlace();
    return besideRef.current ? { ...at, rect: besideRef.current, zone: null } : at;
  }, []);
  const savePlace = useCallback((rect: FloatRect, zone: SnapFloatPlace["zone"]) => {
    besideRef.current = null;
    setBeside(null);
    useUIStore.getState().setConnectionEditorFloatPlace(rect, zone);
  }, []);

  const float = useSnapFloat({
    dockId: CONNECTION_EDITOR_DOCK_ID,
    limits: LIMITS,
    active: true,
    hostRef,
    place: shownPlace,
    readPlace: readShownPlace,
    setPlace: savePlace,
    setDockWidth: (width) => useUIStore.getState().setConnectionEditorFloatDockWidth(width),
    startRect,
  });

  // Focus moves into the window when it opens (the window itself: its Close is disabled while it loads or saves) and
  // back to what opened it when it closes. With no backdrop it traps nothing.
  useDialogFocusScope(true, sectionRef, sectionRef, undefined, undefined, undefined, false);

  // Escape and the back gesture close it as they closed the dialog it was: only while focus is in it, and never
  // past a dialog or menu open above it (a confirm, a picker), which takes the key first.
  const closeRef = useRef({ onClose, closeDisabled });
  closeRef.current = { onClose, closeDisabled };
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || event.isComposing || event.defaultPrevented) return;
      if (isBrowserExtensionUi(event.target) || isModalOverlayOpen()) return;
      const section = sectionRef.current;
      const inside = event.target instanceof Node && section?.contains(event.target);
      if (!inside && !section?.contains(document.activeElement)) return;
      if (!closeRef.current.closeDisabled) closeRef.current.onClose();
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, []);
  useBackDismiss(true, () => {
    if (!closeRef.current.closeDisabled) closeRef.current.onClose();
  });

  const zone = place.zone;
  return (
    <div
      ref={hostRef}
      data-component="ConnectionEditorFloat"
      data-snap-float={zone ?? "free"}
      data-snap-float-dragging={float.dragging ? "true" : undefined}
      className="mari-snap-float"
      style={{ zIndex: Z_INDEX }}
    >
      <FloatZonePreview ref={float.previewRef} className="mari-snap-float__zone-preview" />
      <section
        ref={sectionRef}
        role="dialog"
        aria-modal="false"
        aria-label={title}
        tabIndex={-1}
        className={`mari-snap-float__panel mari-editor-shell flex min-h-0 flex-col outline-none ${NEUTRAL_SURFACE_VARIABLES}`}
      >
        <header
          className="mari-snap-float__header flex h-14 shrink-0 items-center justify-between gap-2 border-b border-[var(--marinara-chat-chrome-panel-divider)] px-4"
          onPointerDown={(event) => float.onHeaderPointerDown(event)}
        >
          {titleSlot}
          <button
            type="button"
            onClick={onClose}
            disabled={closeDisabled}
            aria-label={localizeUi("ui.layout.panelFloat.close", { panel: title })}
            title={localizeUi("ui.layout.panelFloat.close", { panel: title })}
            className="mari-chrome-control mari-chrome-control--small mari-accent-animated shrink-0 p-1.5 active:scale-90 disabled:cursor-wait disabled:opacity-40"
          >
            <X size="0.875rem" />
          </button>
        </header>
        <div
          ref={bodyRef}
          data-connection-editor-body=""
          data-connection-editor-columns={columns ? "" : undefined}
          className="mari-snap-float__body min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 py-4 [scrollbar-gutter:stable]"
        >
          {children}
        </div>
        {footer && (
          <div className="flex shrink-0 items-center gap-2 border-t border-[var(--marinara-chat-chrome-panel-divider)] px-5 py-3">
            {footer}
          </div>
        )}
      </section>
      <SnapFloatResizeHandles
        title={localizeUi("ui.layout.panelFloat.resize", { panel: title })}
        className="mari-snap-float__frame"
        onResizePointerDown={float.onResizePointerDown}
      />
    </div>
  );
}
