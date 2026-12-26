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
  /** What the help is about: the button is named "Help: {topic}" (QC panel 3 AX14). Found from the text
   *  around the button when not given, so 25 buttons on one page are not all "Show help". */
  topic?: string;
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

const TOPIC_MAX = 60;

/** Text a reader sees in `node`, leaving out the help button itself, pickers' option lists and hidden text. */
function visibleLabelText(node: HTMLElement, skip: HTMLElement): string {
  let text = "";
  const walker = document.createTreeWalker(node, NodeFilter.SHOW_TEXT, {
    acceptNode: (textNode) =>
      // A value shown beside the label (".tabular-nums": "100%", "16px") is not part of what the help is about.
      textNode.parentElement?.closest("select, textarea, output, .tabular-nums, [aria-hidden='true'], script, style") ||
      skip.contains(textNode)
        ? NodeFilter.FILTER_REJECT
        : NodeFilter.FILTER_ACCEPT,
  });
  while (walker.nextNode()) text += ` ${walker.currentNode.nodeValue ?? ""}`;
  // A count after the label ("Alternate greetings (0)") is a value too.
  return text
    .replace(/\s+/gu, " ")
    .replace(/\s*\(\s*\d+\s*\)\s*$/u, "")
    .trim();
}

/** The nearest text around a help button (its row's label or section title), cut to a short name. */
export function findHelpTopic(wrap: HTMLElement | null): string | null {
  if (!wrap || typeof document === "undefined") return null;
  let node = wrap.parentElement;
  for (let depth = 0; node && depth < 4; depth += 1, node = node.parentElement) {
    if (node.matches("[role='dialog'], main, body, .mari-window")) return null;
    // The span that keeps a label's last word on the ? icon's line holds only that word; the label is its parent.
    if (node.matches("[data-help-label-tail]")) continue;
    const text = visibleLabelText(node, wrap);
    if (!text) continue;
    if (text.length <= TOPIC_MAX) return text;
    return `${text.slice(0, TOPIC_MAX).replace(/\s+\S*$/u, "")}…`;
  }
  return null;
}

export function HelpTooltip({
  text,
  label,
  ariaLabel,
  topic,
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
  const pinnedRef = useRef(false);
  useLayoutEffect(() => {
    pinnedRef.current = pinned;
  }, [pinned]);
  const wrapRef = useRef<HTMLSpanElement>(null);
  const [nearbyTopic, setNearbyTopic] = useState<string | null>(null);
  useLayoutEffect(() => {
    if (ariaLabel || label || topic) return;
    setNearbyTopic(findHelpTopic(wrapRef.current));
  }, [ariaLabel, label, topic]);
  const helpTopic = topic ? localize(topic) : nearbyTopic;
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
  const openSelf = () => {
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

    // Captured on the window, before any page, panel or dialog handler: one that stops Escape from bubbling left a
    // click-pinned tip on screen (QC panel 8, p3-19). A pinned tip takes the Escape; a hover tip just closes with it.
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || event.isComposing) return;
      // A key pressed in another dialog, such as a question opened over the tip, is that dialog's alone.
      const dialog = event.target instanceof Element ? event.target.closest('[role="dialog"]') : null;
      if (pinnedRef.current && dialog && !dialog.contains(wrapRef.current)) return;
      if (pinnedRef.current) {
        event.preventDefault();
        event.stopPropagation();
      }
      closeSelf();
    };

    // The tip is fixed on screen: when the page under it scrolls, it closes rather than staying over other fields
    // (QC p4-14). Scrolling the tip's own text keeps it, and so does a scroll the opening tap itself set off.
    const openedAt = performance.now();
    const handleScroll = (event: Event) => {
      if (performance.now() - openedAt < 250) return;
      const target = event.target;
      if (target instanceof Node && tipRef.current?.contains(target)) return;
      closeSelf();
    };

    document.addEventListener("pointerdown", handlePointerDown);
    window.addEventListener("keydown", handleKeyDown, true);
    document.addEventListener("scroll", handleScroll, { capture: true, passive: true });
    window.addEventListener("resize", closeSelf);
    return () => {
      document.removeEventListener("pointerdown", handlePointerDown);
      window.removeEventListener("keydown", handleKeyDown, true);
      document.removeEventListener("scroll", handleScroll, { capture: true });
      window.removeEventListener("resize", closeSelf);
    };
  }, [show, closeSelf]);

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
            : helpTopic
              ? localizeUi("ui.help.showFor", { topic: helpTopic })
              : localize("Show help"))
        }
        aria-expanded={show}
        data-help-button=""
        className={cn(
          "mari-hit-24 mari-chrome-accent-text-muted mari-accent-animated inline-flex cursor-help items-center gap-1 rounded-full opacity-70 transition-opacity hover:text-[var(--marinara-chat-chrome-button-text-hover)] hover:opacity-100 focus-visible:opacity-100 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[var(--marinara-chat-chrome-focus-ring)]",
          buttonClassName,
        )}
        // A mouse that moves onto the icon, not one that is merely there: after a tap or click that opens a new page,
        // the browser reports the pointer entering whatever now sits under it, and the tip opened by itself over the
        // controls (QC panel Dec 1, p5-27). Touch opens it with a tap (onClick below).
        onPointerMove={(event) => {
          if (event.pointerType === "mouse" && !show) openSelf();
        }}
        onFocus={(event) => {
          // Focus that follows a press is the press's business (the click pins it); keyboard focus shows it.
          if (event.currentTarget.matches(":focus-visible")) openSelf();
        }}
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
