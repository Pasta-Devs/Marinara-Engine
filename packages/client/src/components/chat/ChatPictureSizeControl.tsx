import { useEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { Popover } from "../ui/Popover";
import { useUpdateChatMetadata } from "../../hooks/use-chats";
import type { ChatImage } from "../../hooks/use-gallery";
import { useTranslation } from "react-i18next";
import { CHAT_PICTURE_SIZES, CHAT_PICTURE_SIZE_LABEL_KEYS, resolveChatPictureSize } from "../../lib/chat-picture-size";
import { toastError } from "../../lib/error-text";
import { cn } from "../../lib/utils";
import { useUIStore } from "../../stores/ui.store";
import { ChatImageLightbox } from "./ChatImageLightbox";

const PICTURE = "img[data-chat-picture]";

/** What the keyboard lands on for a picture: the button around an attached one, else the picture. */
const focusTarget = (image: HTMLImageElement) => image.closest("button") ?? image;

/** A small picture next to a big one. */
function PictureSizeIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      width="18"
      height="18"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <rect x="9" y="3" width="13" height="13" rx="2" />
      <path d="m11 15 4-4 5 5" />
      <circle cx="13.5" cy="7.5" r="1" />
      <rect x="2" y="13" width="7" height="8" rx="1.5" />
      <path d="m3 19.5 2-2 3 3" />
    </svg>
  );
}

/**
 * Sizes the pictures in one chat. One floating button follows whichever picture is hovered,
 * focused or (on touch) in the tapped message, so no message renderer needs its own copy.
 */
export function ChatPictureSizeControl({
  chatId,
  chatSize,
  selecting,
  children,
}: {
  chatId: string;
  chatSize: unknown;
  /** While messages are being selected, a click on a picture only selects. */
  selecting: boolean;
  children: ReactNode;
}) {
  const { t } = useTranslation();
  const fallback = useUIStore((s) => s.chatPictureSize);
  const size = resolveChatPictureSize(chatSize, fallback);
  const updateMetadata = useUpdateChatMetadata({ serialize: true });
  const rootRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const [picture, setPicture] = useState<HTMLImageElement | null>(null);
  const [open, setOpen] = useState(false);
  const openRef = useRef(open);
  openRef.current = open;
  const menuRef = useRef<HTMLDivElement>(null);
  const selectingRef = useRef(selecting);
  selectingRef.current = selecting;
  const firstOptionRef = useRef<HTMLButtonElement>(null);
  const [rect, setRect] = useState<DOMRect | null>(null);
  const [viewed, setViewed] = useState<ChatImage | null>(null);

  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    const show = (next: HTMLImageElement | null) => {
      setPicture(next);
      setOpen(false);
    };
    const pictureAt = (target: EventTarget | null) =>
      target instanceof HTMLImageElement && target.matches(PICTURE) ? target : null;
    const view = (image: HTMLImageElement) => {
      show(null);
      setViewed({
        id: image.src,
        chatId,
        filePath: "",
        prompt: "",
        provider: "",
        model: "",
        width: image.naturalWidth || null,
        height: image.naturalHeight || null,
        createdAt: "",
        url: image.src,
      });
    };
    const onPointerOver = (event: PointerEvent) => {
      // An open size row stays put while the pointer travels to it.
      if (event.pointerType === "mouse" && !openRef.current) show(pictureAt(event.target));
    };
    const pictureFocused = (target: EventTarget | null) =>
      pictureAt(target) ??
      (target instanceof HTMLButtonElement ? target.querySelector<HTMLImageElement>(PICTURE) : null);
    const onFocusIn = (event: FocusEvent) => show(pictureFocused(event.target));
    const onClick = (event: MouseEvent) => {
      const target = event.target as Element;
      if (target.closest("button, a")) return;
      const image = pictureAt(target);
      if (image) return selectingRef.current ? undefined : view(image);
      // Touch has no hover: a tap on a message offers the button on its first picture.
      if (window.matchMedia("(pointer: coarse)").matches) {
        show(target.closest("[data-message-id]")?.querySelector<HTMLImageElement>(PICTURE) ?? null);
      }
    };
    const onKeyDown = (event: KeyboardEvent) => {
      const image = pictureFocused(event.target);
      if (!image) return;
      if (event.key === "Enter" && !image.closest("button, a")) {
        event.preventDefault(); // or the same press closes the viewer through its focused Close button
        if (selectingRef.current)
          image.click(); // selects the message
        else view(image);
      }
      if (event.key === "Tab" && !event.shiftKey && buttonRef.current) {
        event.preventDefault();
        buttonRef.current.focus();
      }
    };
    const makeFocusable = () =>
      root.querySelectorAll<HTMLImageElement>(PICTURE).forEach((image) => {
        if (!image.closest("button, a")) image.tabIndex = 0;
      });
    // A press anywhere else (another panel, the top bar) puts the button away.
    const onOutsidePress = (event: PointerEvent) => {
      const target = event.target as Node;
      if (pictureAt(target) || buttonRef.current?.contains(target) || menuRef.current?.contains(target)) return;
      show(null);
    };
    document.addEventListener("pointerdown", onOutsidePress, true);
    makeFocusable();
    const observer = new MutationObserver(makeFocusable);
    observer.observe(root, { childList: true, subtree: true });
    root.addEventListener("pointerover", onPointerOver);
    root.addEventListener("focusin", onFocusIn);
    root.addEventListener("click", onClick);
    root.addEventListener("keydown", onKeyDown);
    return () => {
      observer.disconnect();
      document.removeEventListener("pointerdown", onOutsidePress, true);
      root.removeEventListener("pointerover", onPointerOver);
      root.removeEventListener("focusin", onFocusIn);
      root.removeEventListener("click", onClick);
      root.removeEventListener("keydown", onKeyDown);
      show(null);
    };
  }, [chatId]);

  // Follow the picture while the chat scrolls or the picture changes size.
  useEffect(() => {
    if (!picture) return setRect(null);
    const place = () => setRect(picture.isConnected ? picture.getBoundingClientRect() : null);
    place();
    const resize = new ResizeObserver(place);
    resize.observe(picture);
    window.addEventListener("scroll", place, true);
    window.addEventListener("resize", place);
    return () => {
      resize.disconnect();
      window.removeEventListener("scroll", place, true);
      window.removeEventListener("resize", place);
    };
  }, [picture, size]);

  const visible = rect && rect.bottom > 120 && rect.top < window.innerHeight - 80;
  const clamp = (value: number, max: number) => Math.max(8, Math.min(value, max));

  return (
    <div ref={rootRef} className="contents" data-picture-size={size}>
      {children}
      {visible &&
        createPortal(
          <>
            <button
              ref={buttonRef}
              type="button"
              className="fixed z-40 grid h-11 w-11 place-items-center rounded-full focus-visible:outline-2 focus-visible:outline-[var(--ring)]"
              style={{ left: rect.right - 46, top: clamp(rect.bottom - 46, window.innerHeight - 130) }}
              aria-label={t("chat.pictureSize.title")}
              title={t("chat.pictureSize.title")}
              aria-expanded={open}
              onClick={() => setOpen((value) => !value)}
              onKeyDown={(event) => {
                if (event.key !== "Tab" || !picture) return;
                if (open && !event.shiftKey) {
                  event.preventDefault();
                  firstOptionRef.current?.focus();
                  return;
                }
                // Forward Tab moves on from the picture; Shift+Tab stops on it.
                if (event.shiftKey) event.preventDefault();
                focusTarget(picture).focus();
              }}
            >
              <span className="grid h-8 w-8 place-items-center rounded-full bg-black/70 text-white">
                <PictureSizeIcon />
              </span>
            </button>
            <Popover
              open={open}
              onClose={() => setOpen(false)}
              anchorRef={buttonRef}
              initialFocusRef={firstOptionRef}
              align="center"
              role="dialog"
              aria-label={t("chat.pictureSize.title")}
              className="p-1"
            >
              <div
                ref={menuRef}
                className="flex gap-0.5"
                onKeyDown={(event) => {
                  const options = event.currentTarget.querySelectorAll("button");
                  const edge = event.shiftKey ? options[0] : options[options.length - 1];
                  if (event.key !== "Tab" || event.target !== edge) return;
                  setOpen(false);
                  if (event.shiftKey) {
                    event.preventDefault();
                    buttonRef.current?.focus();
                  } else if (picture) {
                    focusTarget(picture).focus(); // the same press then moves past the picture
                  }
                }}
              >
                {CHAT_PICTURE_SIZES.map((option, index) => (
                  <button
                    key={option}
                    ref={index === 0 ? firstOptionRef : undefined}
                    type="button"
                    aria-pressed={option === size}
                    className={cn(
                      "min-h-11 min-w-16 rounded-lg px-2 text-xs focus-visible:outline-2 focus-visible:outline-[var(--ring)]",
                      option === size
                        ? "bg-[var(--primary)] font-semibold text-[var(--primary-foreground)]"
                        : "hover:bg-[var(--accent)]",
                    )}
                    onClick={() =>
                      updateMetadata.mutate(
                        { id: chatId, pictureSize: option },
                        { onError: (error) => toastError(error, t("chat.pictureSize.saveFailed")) },
                      )
                    }
                  >
                    {t(CHAT_PICTURE_SIZE_LABEL_KEYS[option])}
                  </button>
                ))}
              </div>
            </Popover>
          </>,
          document.body,
        )}
      {viewed && <ChatImageLightbox image={viewed} pinEnabled={false} onClose={() => setViewed(null)} />}
    </div>
  );
}
