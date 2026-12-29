import { GripVertical, X } from "lucide-react";
import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
} from "react";
import { cn } from "../../lib/utils";
import { useUIStore } from "../../stores/ui.store";

// The music players' neutral colours (`--marinara-music-player-*`), shared by the top-bar pill and the floating widget.
export const MUSIC_PLAYER_SHELL_BORDER_CLASS = "border-[var(--marinara-music-player-shell-border)]";
export const MUSIC_PLAYER_SHELL_BG_CLASS = "bg-[var(--marinara-music-player-shell-bg)]";
export const MUSIC_PLAYER_BORDER_CLASS = "border-[var(--marinara-music-player-button-border)]";
export const MUSIC_PLAYER_BUTTON_BG_CLASS = "bg-[var(--marinara-music-player-button-bg)]";
export const MUSIC_PLAYER_TILE_BG_CLASS = "bg-[var(--marinara-music-player-tile-bg)]";
export const MUSIC_PLAYER_TILE_RING_CLASS = "ring-[var(--marinara-music-player-tile-ring)]";
export const MUSIC_PLAYER_TEXT_CLASS = "text-[var(--marinara-music-player-text)]";
export const MUSIC_PLAYER_MUTED_CLASS = "text-[var(--marinara-music-player-muted)]";
export const MUSIC_PLAYER_ICON_CLASS = "text-[var(--marinara-music-player-icon)]";
export const MUSIC_PLAYER_ICON_HOVER_CLASS =
  "hover:bg-[var(--marinara-music-player-button-bg-hover)] hover:text-[var(--marinara-music-player-icon-hover)]";
export const MUSIC_PLAYER_ACTION_BG_CLASS = "bg-[var(--marinara-music-player-action-bg)]";
export const MUSIC_PLAYER_ACTION_TEXT_CLASS = "text-[var(--marinara-music-player-action-text)]";
export const MUSIC_PLAYER_PROGRESS_BG_CLASS = "bg-[var(--marinara-music-player-progress-bg)]";

const MOBILE_WIDGET_COLLAPSED_SIZE = 48;
const MOBILE_WIDGET_EXPANDED_MAX_WIDTH = 320;
const MOBILE_WIDGET_EXPANDED_HORIZONTAL_GUTTER = 24;
const MOBILE_WIDGET_EXPANDED_HEIGHT = 132;
const MOBILE_WIDGET_VIEWPORT_PADDING = 8;

type WidgetPosition = { x: number; y: number };
type WidgetViewport = { w: number; h: number };

function clampMobilePosition(x: number, y: number, collapsed: boolean) {
  if (typeof window === "undefined") return { x, y };
  const width = collapsed
    ? MOBILE_WIDGET_COLLAPSED_SIZE
    : Math.min(MOBILE_WIDGET_EXPANDED_MAX_WIDTH, window.innerWidth - MOBILE_WIDGET_EXPANDED_HORIZONTAL_GUTTER);
  const height = collapsed ? MOBILE_WIDGET_COLLAPSED_SIZE : MOBILE_WIDGET_EXPANDED_HEIGHT;
  return {
    x: Math.max(
      MOBILE_WIDGET_VIEWPORT_PADDING,
      Math.min(window.innerWidth - width - MOBILE_WIDGET_VIEWPORT_PADDING, x),
    ),
    y: Math.max(
      MOBILE_WIDGET_VIEWPORT_PADDING,
      Math.min(window.innerHeight - height - MOBILE_WIDGET_VIEWPORT_PADDING, y),
    ),
  };
}

/**
 * Where the widget sits. With a followed viewport (Spotify) the collapsed bubble's top is kept inside the window as
 * well; without one (YouTube, custom music) the window is read when the widget moves and a collapsed bubble keeps the
 * top it was dropped at.
 */
function getMobileWidgetStyle(
  position: WidgetPosition,
  collapsed: boolean,
  viewport: WidgetViewport | null,
): Pick<CSSProperties, "left" | "top"> {
  if (typeof window === "undefined") return { left: position.x, top: position.y };
  const width = viewport?.w ?? window.innerWidth;
  const height = viewport?.h ?? window.innerHeight;
  const left = Math.max(
    MOBILE_WIDGET_VIEWPORT_PADDING,
    Math.min(width - MOBILE_WIDGET_COLLAPSED_SIZE - MOBILE_WIDGET_VIEWPORT_PADDING, position.x),
  );
  if (collapsed && !viewport) return { left, top: position.y };
  return {
    left,
    top: Math.max(
      MOBILE_WIDGET_VIEWPORT_PADDING,
      Math.min(
        height -
          (collapsed ? MOBILE_WIDGET_COLLAPSED_SIZE : MOBILE_WIDGET_EXPANDED_HEIGHT) -
          MOBILE_WIDGET_VIEWPORT_PADDING,
        position.y,
      ),
    ),
  };
}

/** The expanded panel's width, shifted left when the widget sits on the right half so the panel stays on screen. */
function getMobileExpandedPanelStyle(position: WidgetPosition, viewportWidth?: number): CSSProperties {
  if (typeof window === "undefined") return {};
  const availableWidth = viewportWidth ?? window.innerWidth;

  const width = Math.min(MOBILE_WIDGET_EXPANDED_MAX_WIDTH, availableWidth - MOBILE_WIDGET_EXPANDED_HORIZONTAL_GUTTER);
  const opensLeft =
    position.x + width > availableWidth - MOBILE_WIDGET_VIEWPORT_PADDING ||
    position.x + MOBILE_WIDGET_COLLAPSED_SIZE / 2 > availableWidth / 2;
  const preferredLeft = opensLeft ? position.x + MOBILE_WIDGET_COLLAPSED_SIZE - width : position.x;
  const clampedLeft = Math.max(
    MOBILE_WIDGET_VIEWPORT_PADDING,
    Math.min(availableWidth - width - MOBILE_WIDGET_VIEWPORT_PADDING, preferredLeft),
  );

  return {
    width,
    transform: `translateX(${Math.round(clampedLeft - position.x)}px)`,
  };
}

const stopPointer = (event: ReactPointerEvent<HTMLElement>) => event.stopPropagation();

interface MobileMusicWidgetProps {
  "data-component"?: string;
  /** Classes for the fixed shell, such as `md:hidden` on the phone-only widgets. */
  className?: string;
  /**
   * Place the widget again when the window is resized, and keep the collapsed bubble's top inside it (Spotify's).
   * Without it the widget is placed when it moves or expands.
   */
  followViewport?: boolean;
  /** What the round collapsed bubble shows, and classes for the bubble. */
  collapsedIcon: ReactNode;
  collapsedClassName?: string;
  /** The collapsed bubble's name for screen readers and keyboards ("Custom music: Track"). */
  collapsedLabel?: string;
  /** The expanded panel's header text, and the collapse button's tooltip. */
  label: ReactNode;
  collapseTitle: string;
  /** Fade the collapse button's hover colours in; Spotify's switch at once. */
  collapseButtonTransition?: boolean;
  /** The player's own controls, shown in the expanded panel above its volume row. */
  children: ReactNode;
  volumeControls: ReactNode;
}

/**
 * The floating music widget the three players share on phones (and Spotify's on a crowded desktop top bar): a bubble
 * that drags anywhere inside the window, and expands on a tap into a panel with the player's own controls.
 */
export function MobileMusicWidget({
  "data-component": dataComponent,
  className,
  followViewport = false,
  collapsedIcon,
  collapsedClassName,
  collapsedLabel,
  label,
  collapseTitle,
  collapseButtonTransition = true,
  children,
  volumeControls,
}: MobileMusicWidgetProps) {
  // spotifyMobileWidget* is the one floating-widget slot the three players share, not Spotify's alone: each reads and
  // writes the same collapsed state and position, saved with the UI settings.
  const collapsed = useUIStore((s) => s.spotifyMobileWidgetCollapsed);
  const setCollapsed = useUIStore((s) => s.setSpotifyMobileWidgetCollapsed);
  const position = useUIStore((s) => s.spotifyMobileWidgetPosition);
  const setPosition = useUIStore((s) => s.setSpotifyMobileWidgetPosition);
  const dragRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    originX: number;
    originY: number;
  } | null>(null);
  const [viewport, setViewport] = useState<WidgetViewport>(() => ({
    w: typeof window === "undefined" ? 0 : window.innerWidth,
    h: typeof window === "undefined" ? 0 : window.innerHeight,
  }));

  useEffect(() => {
    if (!followViewport || typeof window === "undefined") return;
    let frame = 0;
    const updateViewport = () => {
      if (frame) cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        frame = 0;
        setViewport({ w: window.innerWidth, h: window.innerHeight });
      });
    };
    updateViewport();
    window.addEventListener("resize", updateViewport);
    window.addEventListener("orientationchange", updateViewport);
    return () => {
      if (frame) cancelAnimationFrame(frame);
      window.removeEventListener("resize", updateViewport);
      window.removeEventListener("orientationchange", updateViewport);
    };
  }, [followViewport]);

  const followedViewport = followViewport ? viewport : null;
  const widgetStyle = useMemo(
    () => getMobileWidgetStyle(position, collapsed, followedViewport),
    [collapsed, followedViewport, position],
  );
  const expandedPanelStyle = useMemo(
    () => getMobileExpandedPanelStyle(position, followedViewport?.w),
    [followedViewport, position],
  );

  const startDrag = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (event.target instanceof Element && event.target.closest("button,a,input,textarea,select,[role='button']")) {
      return;
    }
    event.preventDefault();
    dragRef.current = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      originX: position.x,
      originY: position.y,
    };
    try {
      event.currentTarget.setPointerCapture(event.pointerId);
    } catch {
      // Some mobile browsers deny capture if the pointer was already cancelled.
    }
  };

  const moveDrag = (event: ReactPointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    event.preventDefault();
    setPosition(
      clampMobilePosition(
        drag.originX + event.clientX - drag.startX,
        drag.originY + event.clientY - drag.startY,
        collapsed,
      ),
    );
  };

  const endDrag = (event: ReactPointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    const moved = Math.abs(event.clientX - drag.startX) + Math.abs(event.clientY - drag.startY);
    dragRef.current = null;
    try {
      if (event.currentTarget.hasPointerCapture(event.pointerId)) {
        event.currentTarget.releasePointerCapture(event.pointerId);
      }
    } catch {
      // Ignore browsers that already released capture.
    }
    // A press that barely moved is a tap: it opens the collapsed bubble.
    if (moved < 6 && collapsed) setCollapsed(false);
  };

  return (
    <div
      data-component={dataComponent}
      className={cn("fixed z-[45] touch-none select-none", className)}
      style={widgetStyle}
      onPointerDown={startDrag}
      onPointerMove={moveDrag}
      onPointerUp={endDrag}
      onPointerCancel={endDrag}
    >
      {collapsed ? (
        <div
          role="button"
          tabIndex={0}
          aria-label={collapsedLabel}
          onKeyDown={(event) => {
            if (event.key === "Enter" || event.key === " ") {
              event.preventDefault();
              setCollapsed(false);
            }
          }}
          className={cn(
            "flex h-12 w-12 items-center justify-center rounded-full border shadow-lg backdrop-blur-xl",
            MUSIC_PLAYER_SHELL_BORDER_CLASS,
            MUSIC_PLAYER_SHELL_BG_CLASS,
            collapsedClassName,
          )}
        >
          {collapsedIcon}
        </div>
      ) : (
        <div
          className={cn(
            "rounded-xl border p-2 shadow-2xl backdrop-blur-xl",
            MUSIC_PLAYER_SHELL_BORDER_CLASS,
            MUSIC_PLAYER_SHELL_BG_CLASS,
          )}
          style={expandedPanelStyle}
        >
          <div className="mb-1 flex items-center gap-1">
            <GripVertical size="0.875rem" className={MUSIC_PLAYER_ICON_CLASS} />
            <span className={cn("flex-1 truncate text-[0.625rem] font-medium", MUSIC_PLAYER_ICON_CLASS)}>{label}</span>
            <button
              type="button"
              onPointerDown={stopPointer}
              onPointerMove={stopPointer}
              onPointerUp={stopPointer}
              onPointerCancel={stopPointer}
              onClick={(event) => {
                event.stopPropagation();
                setCollapsed(true);
              }}
              className={cn(
                "rounded-full p-1",
                collapseButtonTransition && "transition-colors",
                MUSIC_PLAYER_ICON_CLASS,
                MUSIC_PLAYER_ICON_HOVER_CLASS,
              )}
              title={collapseTitle}
            >
              <X size="0.875rem" />
            </button>
          </div>
          <div className="flex items-center gap-2">{children}</div>
          {volumeControls && <div className="mt-2">{volumeControls}</div>}
        </div>
      )}
    </div>
  );
}
