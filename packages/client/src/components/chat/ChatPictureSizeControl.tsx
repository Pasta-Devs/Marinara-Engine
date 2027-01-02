import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type MouseEvent as ReactMouseEvent,
  type ReactNode,
} from "react";
import { createPortal } from "react-dom";
import { useQueryClient } from "@tanstack/react-query";
import { Image as ImageIcon } from "lucide-react";
import { useTranslation } from "react-i18next";
import { useUpdateChatMetadata, useUpdateMessageExtra } from "../../hooks/use-chats";
import { useContextMenu } from "../../hooks/use-context-menu";
import type { ChatImage } from "../../hooks/use-gallery";
import { matchesMediaQuery, NARROW_TOUCH_PHONE_QUERY, TOUCH_ONLY_QUERY } from "../../hooks/use-match-media";
import {
  messagePictureSizes,
  pictureKey,
  pictureSizeExtra,
  pictureSizeStyle,
  resolveChatPictureSize,
  type ChatPictureSize,
} from "../../lib/chat-picture-size";
import { toastError } from "../../lib/error-text";
import { findScrollParent } from "../../lib/panel-virtual-list";
import { removeAttachment } from "../../lib/remove-attachment";
import { cn } from "../../lib/utils";
import { useUIStore } from "../../stores/ui.store";
import { ChatImageLightbox } from "./ChatImageLightbox";
import { ChatPictureMenu } from "./ChatPictureMenu";

const PICTURE = "img[data-chat-picture]";
const HOLD_MS = 500;
const HOLD_MOVE_PX = 10;
/** Below this width the Picture options button shows its icon alone. */
const LABEL_MIN_WIDTH = 190;
/** A held arrow key moves the slider many times a second; only where it stops is saved. */
const SAVE_DELAY_MS = 250;

interface MenuPicture {
  image: HTMLImageElement;
  fromButton: boolean;
  /** Null for a picture outside a saved message, which cannot have its own size. */
  messageId: string | null;
  key: string;
}

/** A size that shows before it is saved. Without `picture` it is the chat's; null gives a picture the chat's size. */
interface DraftSize {
  size: ChatPictureSize | null;
  picture?: { messageId: string; key: string };
}

const pictureAt = (target: EventTarget | null) =>
  target instanceof HTMLImageElement && target.matches(PICTURE) ? target : null;

/** Also finds the picture of an attached one's button, which is what the keyboard lands on. */
const pictureFocused = (target: EventTarget | null) =>
  pictureAt(target) ?? (target instanceof HTMLButtonElement ? target.querySelector<HTMLImageElement>(PICTURE) : null);

/** What the keyboard lands on for a picture: the button around an attached one, else the picture. */
const focusTarget = (image: HTMLImageElement) => image.closest("button") ?? image;

/** Rows that are still being written have a placeholder id, such as `__streaming__`, that the server does not know. */
const messageIdOf = (image: Element) => {
  const id = image.closest<HTMLElement>("[data-message-id]")?.dataset.messageId;
  return id && !id.startsWith("__") ? id : null;
};
const keyOf = (image: HTMLImageElement) => pictureKey(image.getAttribute("src") ?? "");

/** The outermost box that hugs the picture: globals.css limits that one. */
function sizeBox(image: HTMLImageElement): HTMLElement {
  const button = image.closest("button");
  return button?.closest<HTMLElement>("div.inline-block") ?? button ?? image;
}

/** A long press ends in a click on the picture, which would open it. */
function swallowNextClick() {
  const swallow = (event: MouseEvent) => {
    event.preventDefault();
    event.stopPropagation();
  };
  window.addEventListener("click", swallow, { capture: true, once: true });
  window.addEventListener("pointerdown", () => window.removeEventListener("click", swallow, true), {
    capture: true,
    once: true,
  });
}

/**
 * Sizes the pictures in one chat and opens their menu: on right click, on press and hold, and from one floating button
 * that follows whichever picture is hovered, focused or (on touch) in the tapped message. No message renderer needs a
 * copy of any of it.
 */
export function ChatPictureSizeControl({
  chatId,
  chatSize,
  messages,
  selecting,
  children,
}: {
  chatId: string;
  chatSize: unknown;
  messages: readonly { id: string; activeSwipeIndex?: number; extra?: unknown }[] | undefined;
  /** While messages are being selected, a click on a picture only selects. */
  selecting: boolean;
  children: ReactNode;
}) {
  const { t } = useTranslation();
  const fallback = useUIStore((s) => s.chatPictureSize);
  const updateMetadata = useUpdateChatMetadata({ serialize: true });
  const updateExtra = useUpdateMessageExtra(chatId);
  const qc = useQueryClient();
  const rootRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const controlsRef = useRef<HTMLDivElement>(null);
  const [picture, setPicture] = useState<HTMLImageElement | null>(null);
  const [rect, setRect] = useState<DOMRect | null>(null);
  const [viewed, setViewed] = useState<ChatImage | null>(null);
  const [draft, setDraft] = useState<DraftSize | null>(null);

  // What the slider shows but has not saved.
  const unsaved = useRef<{ draft: DraftSize | null; timer: number }>({ draft: null, timer: 0 });

  const { menu, open, openAt, close, enabled } = useContextMenu<MenuPicture>({ surface: "chat", disabled: selecting });
  const target = menu?.data ?? null;

  const size = draft && !draft.picture ? draft.size! : resolveChatPictureSize(chatSize, fallback);
  const savedSizes = useMemo(() => messagePictureSizes(messages), [messages]);
  const ownSizeOf = (messageId: string | null, key: string) =>
    draft?.picture && draft.picture.messageId === messageId && draft.picture.key === key
      ? draft.size
      : (savedSizes.get(messageId ?? "")?.[key] ?? null);
  const targetOwnSize = target ? ownSizeOf(target.messageId, target.key) : null;

  const openPicture = (image: HTMLImageElement, x: number, y: number, fromButton = false) =>
    openAt(x, y, { image, fromButton, messageId: messageIdOf(image), key: keyOf(image) });

  const view = (image: HTMLImageElement) => {
    setPicture(null);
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

  const applyOwnSizes = () => {
    rootRef.current?.querySelectorAll<HTMLImageElement>(PICTURE).forEach((image) => {
      const messageId = messageIdOf(image);
      const sized = messageId !== null && (savedSizes.has(messageId) || draft?.picture?.messageId === messageId);
      const own = sized ? ownSizeOf(messageId, keyOf(image)) : null;
      const box = sizeBox(image);
      if (own === null) {
        if (!box.dataset.pictureSize) return;
        delete box.dataset.pictureSize;
        box.style.removeProperty("--chat-picture-scale");
        return;
      }
      const { name, scale } = pictureSizeStyle(own);
      box.dataset.pictureSize = name;
      box.style.setProperty("--chat-picture-scale", String(scale));
    });
  };

  // The listeners below outlive a render, so they read what changes from here.
  const live = useRef({ selecting, enabled, menuOpen: false, openPicture, view, applyOwnSizes });
  live.current = { selecting, enabled, menuOpen: menu !== null, openPicture, view, applyOwnSizes };

  // Before the browser paints, so a picture never shows at the chat's size first.
  useLayoutEffect(() => live.current.applyOwnSizes(), [savedSizes, draft]);

  const press = useRef({ timer: 0, pointerId: 0, x: 0, y: 0, touch: false });
  const openFromPress = useCallback((image: HTMLImageElement) => {
    window.clearTimeout(press.current.timer);
    if (live.current.menuOpen) return;
    swallowNextClick();
    live.current.openPicture(image, press.current.x, press.current.y);
  }, []);

  useEffect(() => {
    const root = rootRef.current;
    const unsavedSize = unsaved.current;
    if (!root) return;
    const onPointerOver = (event: PointerEvent) => {
      if (event.pointerType === "mouse") setPicture(pictureAt(event.target));
    };
    const onFocusIn = (event: FocusEvent) => setPicture(pictureFocused(event.target));
    const onClick = (event: MouseEvent) => {
      const element = event.target as Element;
      if (element.closest("button, a")) return;
      const image = pictureAt(element);
      if (image) return live.current.selecting ? undefined : live.current.view(image);
      // Touch has no hover: a tap on a message offers the button on the picture nearest to the finger.
      if (window.matchMedia("(pointer: coarse)").matches) {
        const distance = (picture: HTMLImageElement) => {
          const { top, bottom } = picture.getBoundingClientRect();
          return Math.max(top - event.clientY, event.clientY - bottom);
        };
        const pictures = element.closest("[data-message-id]")?.querySelectorAll<HTMLImageElement>(PICTURE) ?? [];
        setPicture([...pictures].sort((a, b) => distance(a) - distance(b))[0] ?? null);
      }
    };
    const onKeyDown = (event: KeyboardEvent) => {
      const image = pictureFocused(event.target);
      if (!image) return;
      if (event.key === "Enter" && !image.closest("button, a")) {
        event.preventDefault(); // or the same press closes the viewer through its focused Close button
        if (live.current.selecting)
          image.click(); // selects the message
        else live.current.view(image);
      }
      if (event.key === "Tab" && !event.shiftKey && buttonRef.current) {
        event.preventDefault();
        buttonRef.current.focus();
      }
    };
    const stopPress = () => window.clearTimeout(press.current.timer);
    // iOS sends no `contextmenu` event for a long press, so the hold is timed here.
    const onPointerDown = (event: PointerEvent) => {
      stopPress();
      const image = pictureAt(event.target);
      const { pointerId, clientX: x, clientY: y } = event;
      press.current = { timer: 0, pointerId, x, y, touch: event.pointerType === "touch" };
      if (!image || !press.current.touch || !event.isPrimary || !live.current.enabled || image.closest("a[href]"))
        return;
      press.current.timer = window.setTimeout(() => openFromPress(image), HOLD_MS);
    };
    // Only the finger that pressed ends the hold: Safari reports a resting mouse as moved when the chat scrolls under it.
    const onPointerMove = (event: PointerEvent) => {
      const { pointerId, x, y } = press.current;
      if (event.pointerId === pointerId && Math.hypot(event.clientX - x, event.clientY - y) > HOLD_MOVE_PX) stopPress();
    };
    const onPointerEnd = (event: PointerEvent) => {
      if (event.pointerId === press.current.pointerId) stopPress();
    };
    const drawPictures = () => {
      root.querySelectorAll<HTMLElement>(PICTURE).forEach((image) => {
        if (!image.closest("button, a")) image.tabIndex = 0;
      });
      live.current.applyOwnSizes();
    };
    // A press anywhere else (another panel, the top bar) puts the button away.
    const onOutsidePress = (event: PointerEvent) => {
      if (pictureAt(event.target) || buttonRef.current?.contains(event.target as Node)) return;
      setPicture(null);
    };
    document.addEventListener("pointerdown", onOutsidePress, true);
    drawPictures();
    const observer = new MutationObserver(drawPictures);
    observer.observe(root, { childList: true, subtree: true });
    root.addEventListener("pointerover", onPointerOver);
    root.addEventListener("focusin", onFocusIn);
    root.addEventListener("click", onClick);
    root.addEventListener("keydown", onKeyDown);
    root.addEventListener("pointerdown", onPointerDown);
    root.addEventListener("pointermove", onPointerMove);
    root.addEventListener("pointerup", onPointerEnd);
    root.addEventListener("pointercancel", onPointerEnd);
    return () => {
      stopPress();
      observer.disconnect();
      document.removeEventListener("pointerdown", onOutsidePress, true);
      root.removeEventListener("pointerover", onPointerOver);
      root.removeEventListener("focusin", onFocusIn);
      root.removeEventListener("click", onClick);
      root.removeEventListener("keydown", onKeyDown);
      root.removeEventListener("pointerdown", onPointerDown);
      root.removeEventListener("pointermove", onPointerMove);
      root.removeEventListener("pointerup", onPointerEnd);
      root.removeEventListener("pointercancel", onPointerEnd);
      setPicture(null);
      window.clearTimeout(unsavedSize.timer);
      unsavedSize.draft = null;
      setDraft(null);
      close();
    };
  }, [chatId, close, openFromPress]);

  // Runs before the message's own handler. `messageMenu` lets one event through to it ("Message actions…").
  const messageMenu = useRef(false);
  const onContextMenu = (event: ReactMouseEvent) => {
    const image = pictureFocused(event.target);
    if (!image || messageMenu.current || !enabled) return;
    if (press.current.touch) {
      if (image.closest("a[href]")) return;
      event.preventDefault();
      event.stopPropagation();
      openFromPress(image);
      return;
    }
    open(event, { image, fromButton: false, messageId: messageIdOf(image), key: keyOf(image) });
  };
  const openMessageMenu = (image: HTMLImageElement, clientX: number, clientY: number) => {
    messageMenu.current = true;
    image.dispatchEvent(new MouseEvent("contextmenu", { bubbles: true, cancelable: true, clientX, clientY }));
    messageMenu.current = false;
  };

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

  // While the menu is open its picture stays where it was as sizes change, and on a phone clear of the sheet.
  const placeRef = useRef<{ scroller: HTMLElement; top: number; sheetHeight: number } | null>(null);
  const targetImage = target?.image;
  useLayoutEffect(() => {
    const scroller = targetImage && findScrollParent(targetImage);
    if (!scroller) return;
    const sheetHeight = matchesMediaQuery(NARROW_TOUCH_PHONE_QUERY)
      ? (controlsRef.current?.closest<HTMLElement>(".mari-context-menu")?.offsetHeight ?? 0)
      : 0;
    const { paddingBottom, overflowAnchor } = scroller.style;
    targetImage.dataset.pictureTarget = "";
    scroller.style.overflowAnchor = "none"; // the browser would correct the scroll a second time
    // Room to scroll the newest picture above the sheet.
    if (sheetHeight) {
      scroller.style.paddingBottom = `calc(${getComputedStyle(scroller).paddingBottom} + ${sheetHeight}px)`;
    }
    placeRef.current = { scroller, top: targetImage.getBoundingClientRect().top, sheetHeight };
    return () => {
      delete targetImage.dataset.pictureTarget;
      Object.assign(scroller.style, { paddingBottom, overflowAnchor });
      placeRef.current = null;
    };
  }, [targetImage]);
  const keepInView = useCallback(() => {
    const place = placeRef.current;
    if (!place || !targetImage?.isConnected) return;
    const box = targetImage.getBoundingClientRect();
    let by = box.top - place.top;
    if (place.sheetHeight) by += Math.max(0, box.bottom - by - (window.innerHeight - place.sheetHeight - 16));
    if (by) place.scroller.scrollBy({ top: by, behavior: "instant" });
    place.top = targetImage.getBoundingClientRect().top;
  }, [targetImage]);
  useLayoutEffect(keepInView, [keepInView, size, draft]);
  useEffect(() => {
    if (!targetImage) return;
    window.addEventListener("resize", keepInView);
    return () => window.removeEventListener("resize", keepInView);
  }, [targetImage, keepInView]);

  const save = (next: DraftSize) => {
    setDraft(next);
    const callbacks = {
      onError: (error: unknown) => toastError(error, t("chat.pictureSize.saveFailed")),
      onSettled: () => setDraft((current) => (current === next ? null : current)),
    };
    if (!next.picture) {
      updateMetadata.mutate({ id: chatId, pictureSize: next.size }, callbacks);
      return;
    }
    const { messageId, key } = next.picture;
    const swipeIndex = messages?.find((message) => message.id === messageId)?.activeSwipeIndex;
    updateExtra.mutate({ messageId, extra: pictureSizeExtra(key, next.size), swipeIndex }, callbacks);
  };
  const saveRef = useRef(save);
  saveRef.current = save;
  const flush = () => {
    window.clearTimeout(unsaved.current.timer);
    const pending = unsaved.current.draft;
    unsaved.current.draft = null;
    if (pending) saveRef.current(pending);
  };
  /** The draft that gives the open menu's picture, or else the chat, this size. */
  const draftFor = (next: ChatPictureSize): DraftSize =>
    target?.messageId && targetOwnSize !== null
      ? { size: next, picture: { messageId: target.messageId, key: target.key } }
      : { size: next };

  // Only an attached picture can be removed; one in the text goes when the text is edited.
  const attachmentIndex = target?.image.dataset.attachmentIndex;

  const visible = rect && rect.bottom > 120 && rect.top < window.innerHeight - 80;
  const clamp = (value: number, max: number) => Math.max(8, Math.min(value, max));
  const { name, scale } = pictureSizeStyle(size);

  return (
    <div
      ref={rootRef}
      className="contents"
      data-picture-size={name}
      data-picture-menu={enabled}
      style={{ "--chat-picture-scale": scale } as CSSProperties}
      onContextMenuCapture={onContextMenu}
    >
      {children}
      {visible &&
        picture &&
        createPortal(
          <button
            ref={buttonRef}
            type="button"
            className={cn(
              "fixed z-40 grid h-11 min-w-11 place-items-center rounded-full focus-visible:outline-2 focus-visible:outline-[var(--ring)]",
              menu && "pointer-events-none opacity-0",
            )}
            style={{
              right: document.documentElement.clientWidth - rect.right + 4,
              top: clamp(rect.bottom - 46, window.innerHeight - 130),
            }}
            aria-label={t("chat.picture.options")}
            aria-haspopup="dialog"
            onClick={(event) => {
              const box = event.currentTarget.getBoundingClientRect();
              openPicture(picture, box.right, box.bottom, true);
            }}
            onKeyDown={(event) => {
              if (event.key !== "Tab") return;
              // Forward Tab moves on from the picture; Shift+Tab stops on it.
              if (event.shiftKey) event.preventDefault();
              focusTarget(picture).focus();
            }}
          >
            <span className="flex h-8 min-w-8 items-center justify-center gap-1.5 rounded-full bg-black/75 px-2 text-[0.8125rem] font-medium text-white">
              <ImageIcon size="1rem" aria-hidden="true" />
              {rect.width >= LABEL_MIN_WIDTH && <span className="pr-1">{t("chat.picture.options")}</span>}
            </span>
          </button>,
          document.body,
        )}
      {menu && target && (
        <ChatPictureMenu
          image={target.image}
          x={menu.x}
          y={menu.y}
          fromButton={target.fromButton}
          size={targetOwnSize ?? size}
          own={targetOwnSize !== null}
          controlsRef={controlsRef}
          onSize={(next) => {
            window.clearTimeout(unsaved.current.timer);
            unsaved.current.draft = draftFor(next);
            setDraft(unsaved.current.draft);
          }}
          onSizeCommit={() => {
            window.clearTimeout(unsaved.current.timer);
            unsaved.current.timer = window.setTimeout(flush, SAVE_DELAY_MS);
          }}
          onOwnChange={
            target.messageId
              ? (own) => {
                  flush();
                  save({ size: own ? size : null, picture: { messageId: target.messageId!, key: target.key } });
                }
              : undefined
          }
          onView={() => view(target.image)}
          onMessageActions={
            enabled && !matchesMediaQuery(TOUCH_ONLY_QUERY)
              ? () => openMessageMenu(target.image, menu.x, menu.y)
              : undefined
          }
          onRemove={
            target.messageId && attachmentIndex !== undefined
              ? () => void removeAttachment(qc, chatId, target.messageId!, Number(attachmentIndex))
              : undefined
          }
          onClose={() => {
            flush(); // Escape can close the menu in the middle of a drag
            close();
          }}
        />
      )}
      {viewed && <ChatImageLightbox image={viewed} pinEnabled={false} onClose={() => setViewed(null)} />}
    </div>
  );
}
