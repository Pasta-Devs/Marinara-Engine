import { useState, useRef, useLayoutEffect, useEffect, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { HelpCircle, Info } from "lucide-react";
import { cn } from "../../lib/utils";
import { localizeStringNode, useLocalizedUiText } from "../../localization/use-localized-ui-text";
import { useEngineTranslation } from "../../localization/use-engine-translation";

// Only one tooltip is open at a time: opening one closes whichever was open, so
// hovering/opening a second tooltip dismisses the first instead of stacking.
let activeTooltipClose: (() => void) | null = null;

interface HelpTooltipProps {
  /** The help content to display */
  text: ReactNode;
  /** Optional visible label shown before the help icon */
  label?: string;
  /** Accessible name for the help button when "Show help" alone would not say what the help is about */
  ariaLabel?: string;
  /** Optional size of the icon (default "0.75rem") */
  size?: string | number;
  /** Preferred position */
  side?: "top" | "bottom" | "left" | "right";
  /** Extra class on the icon wrapper */
  className?: string;
  /** Extra class on the clickable help button */
  buttonClassName?: string;
  /** Use a wider tooltip panel (long explanations) */
  wide?: boolean;
  /** Increment to programmatically open the tooltip (e.g. on a mobile tap where there's
   *  no hover). Opens it pinned; changes are ignored while equal to the previous value. */
  openSignal?: number;
  /** When set, a click runs this action instead of pinning the tip open; hover and focus still show the text. */
  onActivate?: () => void;
  /** "info" shows ⓘ instead of ?, for a note on why something is unavailable rather than how it works. */
  icon?: "help" | "info";
}

export function HelpTooltip({
  text,
  label,
  ariaLabel,
  size = "0.75rem",
  side = "top",
  className,
  buttonClassName,
  wide,
  openSignal,
  onActivate,
  icon = "help",
}: HelpTooltipProps) {
  const { t: localizeUi } = useEngineTranslation();
  const localize = useLocalizedUiText();
  const localizedText = localizeStringNode(text, localize);
  const localizedLabel = label ? localize(label) : undefined;
  const [show, setShow] = useState(false);
  const [pinned, setPinned] = useState(false);
  const wrapRef = useRef<HTMLSpanElement>(null);
  const tipRef = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState<{ top: number; left: number; ready: boolean }>({ top: 0, left: 0, ready: false });

  // Stable per-instance closer registered with the module-level "active tooltip".
  const closeSelfRef = useRef<(() => void) | null>(null);
  if (!closeSelfRef.current) {
    closeSelfRef.current = () => {
      setShow(false);
      setPinned(false);
      if (activeTooltipClose === closeSelfRef.current) activeTooltipClose = null;
    };
  }
  const closeSelf = closeSelfRef.current;
  // Escape can close the tip while a question on its way out still covers the button. When the question is gone, the
  // browser reports that the mouse entered the button, although it never moved. A real enter always brings a mousemove
  // and this one does not, so after Escape the tip waits for an enter and then a mousemove. A leave does not end the
  // wait: WebKit can report the one from the question covering the button as late as after the Escape.
  const mouseWaitRef = useRef<"enter" | "move" | null>(null);
  const openSelf = () => {
    mouseWaitRef.current = null;
    if (activeTooltipClose && activeTooltipClose !== closeSelf) activeTooltipClose();
    activeTooltipClose = closeSelf;
    setShow(true);
  };

  // On unmount, release the module singleton if we still hold it — otherwise a
  // pinned tooltip whose host unmounts leaves a defunct closer that the next
  // openSelf would call (setState on an unmounted instance).
  useEffect(() => {
    return () => {
      if (activeTooltipClose === closeSelfRef.current) activeTooltipClose = null;
    };
  }, []);

  // Programmatic open (e.g. a mobile tap with no hover): open pinned when the signal changes.
  const prevSignalRef = useRef(openSignal);
  useEffect(() => {
    if (openSignal === undefined || openSignal === prevSignalRef.current) return;
    prevSignalRef.current = openSignal;
    if (openSignal > 0) {
      if (activeTooltipClose && activeTooltipClose !== closeSelf) activeTooltipClose();
      activeTooltipClose = closeSelf;
      setShow(true);
      setPinned(true);
    }
    // closeSelf is stable (ref-backed); openSignal drives this effect.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [openSignal]);

  // Compute position before paint so the tooltip never flickers
  useLayoutEffect(() => {
    if (!show || !wrapRef.current || !tipRef.current) {
      setPos({ top: 0, left: 0, ready: false });
      return;
    }
    const rect = wrapRef.current.getBoundingClientRect();
    const tip = tipRef.current.getBoundingClientRect();
    const pad = 8;
    let top: number;
    let left: number;

    if (side === "top") {
      top = rect.top - 6 - tip.height;
      left = rect.left + rect.width / 2 - tip.width / 2;
    } else if (side === "bottom") {
      top = rect.bottom + 6;
      left = rect.left + rect.width / 2 - tip.width / 2;
    } else if (side === "left") {
      top = rect.top + rect.height / 2 - tip.height / 2;
      left = rect.left - 6 - tip.width;
    } else {
      top = rect.top + rect.height / 2 - tip.height / 2;
      left = rect.right + 6;
    }

    // Clamp to viewport
    left = Math.max(pad, Math.min(left, window.innerWidth - pad - tip.width));
    top = Math.max(pad, Math.min(top, window.innerHeight - pad - tip.height));

    setPos({ top, left, ready: true });
  }, [show, side]);

  useEffect(() => {
    if (!show) return;

    const handlePointerDown = (event: PointerEvent) => {
      const target = event.target as Node;
      if (!wrapRef.current?.contains(target) && !tipRef.current?.contains(target)) {
        closeSelf();
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      // Focus can leave the button while its tip is pinned (a Settings topic takes it two frames after it opens), so
      // the pinned tip takes the key on its way down, before the panel or dialog around it. A menu above the tip
      // (`useDismiss`) listens on `window`, so it still goes first. A key pressed in another dialog, such as a question
      // opened over the tip, is that dialog's alone.
      const dialog = event.target instanceof Element ? event.target.closest('[role="dialog"]') : null;
      if (pinned && dialog && !dialog.contains(wrapRef.current)) return;
      if (pinned && !event.isComposing) {
        event.preventDefault();
        event.stopPropagation();
      }
      closeSelf();
      mouseWaitRef.current = "enter";
    };

    document.addEventListener("pointerdown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown, pinned);
    return () => {
      document.removeEventListener("pointerdown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown, pinned);
    };
  }, [show, pinned, closeSelf]);

  return (
    <span
      ref={wrapRef}
      className={cn("relative inline-flex", className)}
      onMouseLeave={() => {
        if (!pinned) closeSelf();
      }}
    >
      <button
        type="button"
        aria-label={
          ariaLabel ??
          (localizedLabel
            ? localizeUi("ui.ui.customemojitagbutton.value1Value2", {
                value1: localize("Show help"),
                value2: localizedLabel,
              })
            : localize("Show help"))
        }
        aria-expanded={show}
        className={cn(
          "mari-chrome-accent-text-muted mari-accent-animated inline-flex cursor-help items-center gap-1 rounded-full opacity-70 transition-opacity hover:text-[var(--marinara-chat-chrome-button-text-hover)] hover:opacity-100 focus-visible:opacity-100 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[var(--marinara-chat-chrome-focus-ring)]",
          buttonClassName,
        )}
        onMouseEnter={() => {
          if (mouseWaitRef.current) mouseWaitRef.current = "move";
          else openSelf();
        }}
        onMouseMove={() => {
          if (mouseWaitRef.current === "move") openSelf();
        }}
        onFocus={openSelf}
        onBlur={() => {
          if (!pinned) closeSelf();
        }}
        onPointerDown={(event) => {
          event.stopPropagation();
        }}
        onKeyDown={(event) => {
          // The open tip takes Escape first, so a surrounding window or panel stays open.
          if (event.key !== "Escape" || !show) return;
          event.preventDefault();
          closeSelf();
          mouseWaitRef.current = "enter";
        }}
        onClick={(event) => {
          event.preventDefault();
          event.stopPropagation();
          if (onActivate) {
            closeSelf();
            onActivate();
            return;
          }
          // Toggle from the rendered state: React may call a state updater twice, so opening or closing
          // inside one could reopen the tip right after a click closed it.
          if (pinned) {
            closeSelf();
            return;
          }
          // WebKit leaves focus on the panel after a tap. Give its Escape key to the pinned tip.
          event.currentTarget.focus({ preventScroll: true });
          openSelf();
          setPinned(true);
        }}
      >
        {localizedLabel && <span>{localizedLabel}</span>}
        {icon === "info" ? <Info size={size} /> : <HelpCircle size={size} />}
      </button>
      {show &&
        createPortal(
          <div
            ref={tipRef}
            className={cn(
              "mari-menu pointer-events-none fixed z-[calc(var(--mari-layer-omnibar)+1)] px-3 py-2 text-left text-[0.6875rem] leading-relaxed",
              wide ? "w-[min(22rem,calc(100vw-1.5rem))] max-w-[22rem]" : "w-56",
            )}
            style={{ top: pos.top, left: pos.left, visibility: pos.ready ? "visible" : "hidden" }}
          >
            {localizedText}
          </div>,
          document.body,
        )}
    </span>
  );
}
