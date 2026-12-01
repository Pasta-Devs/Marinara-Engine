// ──────────────────────────────────────────────
// Hover peek — read the tail of a chat without switching to it
// ──────────────────────────────────────────────
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useTranslation as useUiTranslation } from "react-i18next";
import { useChatMessagePeek } from "../../hooks/use-chats";
import { CHAT_FLOATING_UI_DISMISS_EVENT } from "../../lib/chat-floating-ui-events";
import { cn } from "../../lib/utils";

/** Dwell before opening, so sweeping the pointer down the list fires no requests. */
const HOVER_DELAY_MS = 500;
const PEEK_MESSAGE_COUNT = 4;

interface ChatRowPeekProps {
  /** The scroll container holding the `[data-chat-id]` rows. */
  containerRef: React.RefObject<HTMLElement | null>;
  /** Peek is suppressed for this chat — it's already on screen. */
  activeChatId: string | null;
  /** Suppressed entirely while the list is in multi-select. */
  disabled?: boolean;
}

/**
 * Rendered once per list rather than per row. Hover is tracked by delegating
 * mouseover/mouseout on the container and reading `data-chat-id`, so pointer movement
 * never re-renders the row list — only this component.
 */
export function ChatRowPeek({ containerRef, activeChatId, disabled }: ChatRowPeekProps) {
  const { t: localizeUi } = useUiTranslation();
  const [chatId, setChatId] = useState<string | null>(null);
  const [anchor, setAnchor] = useState<DOMRect | null>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  /** The row whose right-click menu opened last; no peek for it until the pointer moves on. */
  const menuRowRef = useRef<string | null>(null);
  const [pos, setPos] = useState<{ top: number; left: number; ready: boolean }>({ top: 0, left: 0, ready: false });

  const close = useCallback(() => {
    if (timerRef.current) clearTimeout(timerRef.current);
    timerRef.current = null;
    setChatId(null);
    setAnchor(null);
  }, []);

  // Touch devices have no hover; never arm the listeners there.
  const hoverCapable =
    typeof window !== "undefined" && typeof window.matchMedia === "function"
      ? window.matchMedia("(hover: hover)").matches
      : false;

  useEffect(() => {
    const container = containerRef.current;
    if (!container || !hoverCapable || disabled) return;

    const onOver = (event: MouseEvent) => {
      const target = event.target as HTMLElement | null;
      const row = target?.closest?.("[data-chat-id]") as HTMLElement | null;
      const id = row?.dataset.chatId ?? null;
      // A row's own controls (rename, tags, branches, menus) and an open rename field are for acting on the
      // chat, not reading it: pointing at them closes the peek instead of opening it over them.
      const control = target?.closest?.("button, a, input, textarea, select, [role='menuitem']") as HTMLElement | null;
      const onRowControl = Boolean(row && control && control !== row && row.contains(control));
      if (!id || id === activeChatId || onRowControl) {
        close();
        return;
      }
      // The row's right-click menu is open, or was: the peek stays away until the pointer moves to another row.
      if (id === menuRowRef.current) return;
      menuRowRef.current = null;
      if (id === chatId) return;
      // Another row: the open peek belongs to the last one, so it goes now rather than when the new one opens.
      if (chatId) {
        setChatId(null);
        setAnchor(null);
      }
      if (timerRef.current) clearTimeout(timerRef.current);
      timerRef.current = setTimeout(() => {
        setChatId(id);
        setAnchor(row!.getBoundingClientRect());
      }, HOVER_DELAY_MS);
    };

    const onLeave = () => close();
    // A right-click opens the row's menu; the peek would sit on top of it (QC panel 2, p5-14).
    const onMenu = (event: MouseEvent) => {
      const row = (event.target as HTMLElement | null)?.closest?.("[data-chat-id]") as HTMLElement | null;
      menuRowRef.current = row?.dataset.chatId ?? null;
      close();
    };

    container.addEventListener("mouseover", onOver);
    container.addEventListener("mouseleave", onLeave);
    container.addEventListener("contextmenu", onMenu);
    return () => {
      container.removeEventListener("mouseover", onOver);
      container.removeEventListener("mouseleave", onLeave);
      container.removeEventListener("contextmenu", onMenu);
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, [containerRef, hoverCapable, disabled, activeChatId, chatId, close]);

  // Close alongside every other chat popover (navigation, modals, …), and on Escape.
  useEffect(() => {
    if (!chatId) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") close();
    };
    window.addEventListener(CHAT_FLOATING_UI_DISMISS_EVENT, close);
    document.addEventListener("keydown", onKey);
    window.addEventListener("scroll", close, true);
    return () => {
      window.removeEventListener(CHAT_FLOATING_UI_DISMISS_EVENT, close);
      document.removeEventListener("keydown", onKey);
      window.removeEventListener("scroll", close, true);
    };
  }, [chatId, close]);

  const { data: messages, isLoading } = useChatMessagePeek(chatId, PEEK_MESSAGE_COUNT, Boolean(chatId));

  // Drop down from the row, as wide as the row, so it never covers the row you are pointing at or its
  // buttons; above the row when there is no room below it.
  useLayoutEffect(() => {
    if (!chatId || !anchor || !panelRef.current) {
      setPos({ top: 0, left: 0, ready: false });
      return;
    }
    const panel = panelRef.current.getBoundingClientRect();
    const pad = 8;
    const gap = 4;
    const below = anchor.bottom + gap;
    const above = anchor.top - gap - panel.height;
    const top =
      below + panel.height <= window.innerHeight - pad || above < pad
        ? Math.min(below, window.innerHeight - panel.height - pad)
        : above;
    const left = Math.max(pad, Math.min(anchor.left, window.innerWidth - panel.width - pad));
    setPos({ top: Math.max(pad, top), left, ready: true });
  }, [chatId, anchor, messages, isLoading]);

  if (!chatId || !anchor) return null;
  // An empty chat has nothing to read: a box saying "No messages yet" only covered the list.
  if (!isLoading && !messages?.length) return null;
  // The row's width (the list is a narrow sidebar), never narrower than a readable 15rem.
  const peekWidth = Math.max(anchor.width, 240);

  return createPortal(
    <div
      ref={panelRef}
      data-chat-floating-panel
      role="tooltip"
      className={cn(
        "pointer-events-none fixed z-50 rounded-xl border border-[var(--border)] bg-[var(--popover)]/95 p-3 shadow-xl backdrop-blur-sm",
        pos.ready ? "animate-fade-in-up opacity-100" : "opacity-0",
      )}
      // Until it's measured, sit beside the row and stay invisible (inline, so no theme rule can show
      // it early): a first frame at 0,0 flashed the peek in the window's top-left corner.
      style={
        pos.ready
          ? { top: pos.top, left: pos.left, width: peekWidth }
          : { top: anchor.bottom + 4, left: anchor.left, width: peekWidth, visibility: "hidden", animation: "none" }
      }
    >
      {isLoading ? (
        <p className="mari-chrome-accent-text-muted mari-accent-animated text-[0.6875rem]">
          {localizeUi("ui.layout.chatsidebar.loading")}
        </p>
      ) : (
        <div className="flex flex-col gap-2">
          {(messages ?? []).map((message) => (
            <div key={message.id} className="flex gap-2 text-[0.6875rem] leading-snug">
              {/* Speaker rail: a tinted bar reads faster down a stack than a repeated word,
                  and keeps the message text on one flush left edge. */}
              <span
                aria-hidden
                className={cn(
                  "mt-0.5 w-0.5 shrink-0 rounded-full",
                  message.role === "user" ? "bg-[var(--muted-foreground)]/40" : "bg-[var(--primary)]/60",
                )}
              />
              <div className="min-w-0">
                <span className="mari-chrome-accent-text-muted text-[0.625rem] font-medium uppercase tracking-wide">
                  {message.role === "user"
                    ? localizeUi("ui.layout.chatsidebar.peekYou")
                    : localizeUi("ui.layout.chatsidebar.peekReply")}
                </span>
                {/* The text in a clamped box (must be a block for line-clamp to apply). Emphasis stars are dropped,
                    so "*Kit pauses.*" reads as words, not markup (QC panel 2, p5-14). */}
                <p className="line-clamp-2 break-words text-[var(--foreground)] opacity-80">
                  {withoutEmphasisMarks(message.content)}
                </p>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>,
    document.body,
  );
}

/** "*Kit pauses.*" and "**now**" as plain words; a lone star (5 * 3) stays. */
function withoutEmphasisMarks(text: string): string {
  return text.replace(/(\*{1,3})(?=\S)([^*\n]*?\S)\1/g, "$2");
}
